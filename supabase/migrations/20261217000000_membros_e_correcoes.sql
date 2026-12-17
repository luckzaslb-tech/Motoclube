-- Membros (cargos, tirar, sair), apagar conta e corrigir o que cada um fez
-- (post, comentário, check-in). Rode depois de 20261216000000_editar_cancelar.sql.

-- Mudanças em membros passam só pelas funções abaixo, que conferem o cargo de
-- quem pede. Antes, a regra de update deixava um diretor mudar qualquer cargo,
-- inclusive o próprio para presidente.
drop policy if exists memberships_update on public.memberships;
drop policy if exists memberships_delete on public.memberships;

alter table public.posts add column if not exists edited_at timestamptz;
alter table public.comments add column if not exists edited_at timestamptz;

create or replace function public.my_role(p_club uuid) returns public.member_role
language sql stable security definer set search_path = public as $$
  select role from memberships where club_id = p_club and user_id = auth.uid() and status = 'ativo'
$$;

-- Quem sai do clube deixa de constar nos rolês que ainda não aconteceram.
create or replace function public.drop_from_upcoming(p_club uuid, p_user uuid) returns void
language sql security definer set search_path = public as $$
  delete from rsvps where user_id = p_user and ride_id in (select id from rides where club_id = p_club and ends_at > now() and closed_at is null);
  delete from family_links where user_id = p_user and ride_id in (select id from rides where club_id = p_club and ends_at > now());
$$;
revoke execute on function public.drop_from_upcoming(uuid, uuid) from public, anon, authenticated;

create or replace function public.approve_member(p_club uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_director(p_club) then raise exception 'Só diretores aprovam quem entra.'; end if;
  update memberships set status = 'ativo', joined_at = now()
  where club_id = p_club and user_id = p_user and status = 'pendente';
end $$;

-- Tira alguém do clube (ou recusa um pedido). Presidente tira qualquer um;
-- diretor tira membros e recusa pedidos. O presidente não sai por aqui.
create or replace function public.remove_member(p_club uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me public.member_role := public.my_role(p_club);
  v_target memberships;
begin
  select * into v_target from memberships where club_id = p_club and user_id = p_user;
  if not found then return; end if;
  if p_user = auth.uid() then raise exception 'Para sair do clube, use Sair do clube no perfil.'; end if;
  if v_me is null or v_me = 'membro' then raise exception 'Só diretores tiram alguém do clube.'; end if;
  if v_target.status = 'ativo' then
    if v_target.role = 'presidente' then raise exception 'O presidente não pode ser tirado do clube.'; end if;
    if v_target.role = 'diretor' and v_me <> 'presidente' then raise exception 'Só o presidente tira um diretor.'; end if;
  end if;
  delete from memberships where club_id = p_club and user_id = p_user;
  perform public.drop_from_upcoming(p_club, p_user);
end $$;

-- Promove a diretor ou volta a membro. Só o presidente.
create or replace function public.set_member_role(p_club uuid, p_user uuid, p_role public.member_role) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role(p_club) is distinct from 'presidente' then raise exception 'Só o presidente muda cargos.'; end if;
  if p_role = 'presidente' then raise exception 'Para passar a presidência, use Passar a presidência.'; end if;
  if p_user = auth.uid() then raise exception 'O presidente não muda o próprio cargo.'; end if;
  update memberships set role = p_role where club_id = p_club and user_id = p_user and status = 'ativo';
  if not found then raise exception 'Membro não encontrado.'; end if;
end $$;

-- Passa a presidência: quem recebe vira presidente e quem passa vira diretor.
create or replace function public.transfer_presidency(p_club uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role(p_club) is distinct from 'presidente' then raise exception 'Só o presidente passa a presidência.'; end if;
  if p_user = auth.uid() then raise exception 'Escolha outro membro.'; end if;
  update memberships set role = 'presidente' where club_id = p_club and user_id = p_user and status = 'ativo';
  if not found then raise exception 'Membro não encontrado.'; end if;
  update memberships set role = 'diretor' where club_id = p_club and user_id = auth.uid();
end $$;

-- Sair do clube. O presidente passa a presidência antes; se ele for o único
-- membro, o clube é apagado junto.
create or replace function public.leave_club(p_club uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_role public.member_role;
  v_others int;
begin
  select role into v_role from memberships where club_id = p_club and user_id = auth.uid();
  if not found then return; end if;
  if v_role = 'presidente' then
    select count(*) into v_others from memberships where club_id = p_club and status = 'ativo' and user_id <> auth.uid();
    if v_others > 0 then raise exception 'Passe a presidência para outro membro antes de sair.'; end if;
    delete from clubs where id = p_club;
    return;
  end if;
  delete from memberships where club_id = p_club and user_id = auth.uid();
  perform public.drop_from_upcoming(p_club, auth.uid());
end $$;

-- Apaga a conta e tudo o que é da pessoa. Rolês que ela organizou em clubes
-- que continuam passam para o presidente do clube.
create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  v_uid uuid := auth.uid();
  v_club record;
begin
  if v_uid is null then raise exception 'Entre na sua conta primeiro.'; end if;
  for v_club in
    select m.club_id, c.name,
      (select count(*) from memberships o where o.club_id = m.club_id and o.status = 'ativo' and o.user_id <> v_uid) as others
    from memberships m join clubs c on c.id = m.club_id
    where m.user_id = v_uid and m.role = 'presidente'
  loop
    if v_club.others > 0 then
      raise exception 'Passe a presidência do % para outro membro antes de apagar a conta.', v_club.name;
    end if;
    delete from clubs where id = v_club.club_id;
  end loop;
  update rides r set created_by = p.user_id
  from memberships p
  where r.created_by = v_uid and p.club_id = r.club_id and p.role = 'presidente' and p.user_id <> v_uid;
  delete from rides where created_by = v_uid;
  delete from auth.users where id = v_uid;
end $$;

-- Desfaz um check-in feito sem querer (e tira o aviso dele do feed).
create or replace function public.undo_checkin(p_ride uuid, p_stop uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_ride rides;
begin
  select * into v_ride from rides where id = p_ride;
  if not found or not public.is_member(v_ride.club_id) then raise exception 'Rolê não encontrado.'; end if;
  if v_ride.closed_at is not null or now() >= v_ride.ends_at then raise exception 'O rolê já terminou.'; end if;
  delete from checkins where ride_id = p_ride and stop_id = p_stop and user_id = auth.uid();
  delete from posts where ride_id = p_ride and stop_id = p_stop and author_id = auth.uid() and kind = 'checkin';
end $$;

-- Editar o texto do próprio post (foto ou relato de rolê) e do próprio comentário.
create or replace function public.edit_post(p_post uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(coalesce(p_text, '')) > 1000 then raise exception 'Texto muito longo.'; end if;
  update posts set text = nullif(btrim(p_text), ''), edited_at = now()
  where id = p_post and author_id = auth.uid() and kind in ('foto', 'role') and public.is_member(club_id);
  if not found then raise exception 'Só quem publicou edita o post.'; end if;
end $$;

create or replace function public.edit_comment(p_comment uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(p_text, ''))) not between 1 and 500 then raise exception 'O comentário precisa ter de 1 a 500 letras.'; end if;
  update comments set text = btrim(p_text), edited_at = now()
  where id = p_comment and author_id = auth.uid() and public.is_member(public.post_club(post_id));
  if not found then raise exception 'Só quem escreveu edita o comentário.'; end if;
end $$;

-- Por padrão o Postgres libera funções novas para todos (public); aqui só quem entrou.
revoke execute on function public.approve_member(uuid, uuid) from public, anon;
grant execute on function public.approve_member(uuid, uuid) to authenticated;
revoke execute on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
revoke execute on function public.set_member_role(uuid, uuid, public.member_role) from public, anon;
grant execute on function public.set_member_role(uuid, uuid, public.member_role) to authenticated;
revoke execute on function public.transfer_presidency(uuid, uuid) from public, anon;
grant execute on function public.transfer_presidency(uuid, uuid) to authenticated;
revoke execute on function public.leave_club(uuid) from public, anon;
grant execute on function public.leave_club(uuid) to authenticated;
revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
revoke execute on function public.undo_checkin(uuid, uuid) from public, anon;
grant execute on function public.undo_checkin(uuid, uuid) to authenticated;
revoke execute on function public.edit_post(uuid, text) from public, anon;
grant execute on function public.edit_post(uuid, text) to authenticated;
revoke execute on function public.edit_comment(uuid, text) from public, anon;
grant execute on function public.edit_comment(uuid, text) to authenticated;
