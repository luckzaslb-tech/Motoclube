-- Ficha de emergência, carteirinha, relatórios da diretoria e rolê entre amigos.
-- Rode depois de 20261220000000_avisos_e_checkin_offline.sql.

-- 1. Mensalidade: primeiro mês cobrado ------------------------------------------
-- O relatório de inadimplência conta os meses a partir daqui (ou do mês em que
-- a pessoa entrou, o que vier depois). Fica gravado na primeira vez que o clube
-- define um valor.
alter table public.clubs
  add column if not exists dues_since text check (dues_since ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');

update public.clubs c set dues_since = coalesce(
  (select min(month) from public.dues_payments p where p.club_id = c.id),
  to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM')
)
where c.dues_cents is not null and c.dues_since is null;

create or replace function public.clubs_dues_since() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.dues_cents is not null and new.dues_since is null then
    new.dues_since := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM');
  end if;
  return new;
end $$;
drop trigger if exists clubs_dues_since on public.clubs;
create trigger clubs_dues_since before insert or update of dues_cents on public.clubs
  for each row execute function public.clubs_dues_since();

-- 2. Ficha de emergência -----------------------------------------------------------
-- Só a pessoa lê e grava a própria ficha direto. A diretoria e quem organiza um
-- rolê leem pelas funções abaixo, que conferem quem pede.
create table if not exists public.medical_cards (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  blood_type text check (blood_type in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  health text check (char_length(health) <= 300),
  emergency_name text check (char_length(emergency_name) <= 60),
  emergency_phone text check (emergency_phone ~ '^[0-9]{10,11}$'),
  birth_date date check (birth_date between '1900-01-01' and current_date),
  health_plan text check (char_length(health_plan) <= 60),
  updated_at timestamptz not null default now()
);
alter table public.medical_cards enable row level security;
drop policy if exists medical_cards_owner on public.medical_cards;
create policy medical_cards_owner on public.medical_cards
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, update, delete on public.medical_cards to authenticated;

-- Ficha de uma pessoa no formato do app, com o vencimento da CNH da garagem.
create or replace function public.member_card_json(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'userId', p.id,
    'name', p.name,
    'avatarUrl', p.avatar_url,
    'card', (select to_jsonb(c) from medical_cards c where c.user_id = p.id),
    'cnhDue', (select max(d.due_date) from moto_docs d where d.user_id = p.id and d.kind = 'cnh')
  )
  from profiles p where p.id = p_user
$$;
revoke execute on function public.member_card_json(uuid) from public, anon, authenticated;

-- Diretoria: fichas dos membros ativos.
create or replace function public.club_medical_cards(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_director(p_club) then raise exception 'Só a diretoria vê as fichas dos membros.'; end if;
  return coalesce((
    select jsonb_agg(public.member_card_json(m.user_id) order by p.name)
    from memberships m join profiles p on p.id = m.user_id
    where m.club_id = p_club and m.status = 'ativo'
  ), '[]'::jsonb);
end $$;

-- Quem organiza o rolê (ou a diretoria do clube): fichas de quem marcou Vou.
-- Fica definida mais abaixo, depois de can_manage_ride passar a valer para rolê sem clube.

-- 3. Carteirinha -------------------------------------------------------------------
-- Cada membro tem um código por clube. O QR da carteirinha abre a página
-- pública que diz se a pessoa é mesmo do clube, e mais nada.
alter table public.memberships
  add column if not exists card_token text not null default encode(gen_random_bytes(12), 'hex');
create unique index if not exists memberships_card_token_idx on public.memberships (card_token);

create or replace function public.member_card_token(p_club uuid) returns text
language sql stable security definer set search_path = public as $$
  select card_token from memberships where club_id = p_club and user_id = auth.uid() and status = 'ativo'
$$;

create or replace function public.check_member_card(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'firstName', split_part(p.name, ' ', 1),
    'avatarUrl', p.avatar_url,
    'clubName', c.name,
    'clubInitials', c.initials,
    'badgeColor', c.badge_color,
    'role', m.role,
    'memberSince', m.joined_at,
    'active', m.status = 'ativo'
  )
  from memberships m
  join profiles p on p.id = m.user_id
  join clubs c on c.id = m.club_id
  where m.card_token = p_token
$$;

-- 4. Rolê entre amigos ---------------------------------------------------------------
-- Rolê sem clube (club_id null). Quem vê: quem organizou e quem entrou pelo link
-- (tem uma resposta no rolê). Não tem feed nem ranking de clube.
alter table public.rides alter column club_id drop not null;
alter table public.rides add column if not exists invite_token text unique;

create or replace function public.can_see_ride(p_ride uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from rides r
    where r.id = p_ride
      and case
        when r.club_id is not null then public.is_member(r.club_id)
        else r.created_by = auth.uid() or exists (select 1 from rsvps v where v.ride_id = r.id and v.user_id = auth.uid())
      end
  )
$$;

create or replace function public.can_manage_ride(p_ride uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from rides r
    where r.id = p_ride
      and case
        when r.club_id is not null then public.is_member(r.club_id) and (r.created_by = auth.uid() or public.is_director(r.club_id))
        else r.created_by = auth.uid()
      end
  )
$$;

drop policy if exists rides_select on public.rides;
create policy rides_select on public.rides for select using (public.can_see_ride(id));
drop policy if exists stops_select on public.ride_stops;
create policy stops_select on public.ride_stops for select using (public.can_see_ride(ride_id));
drop policy if exists rsvps_select on public.rsvps;
create policy rsvps_select on public.rsvps for select using (public.can_see_ride(ride_id));
drop policy if exists rsvps_insert on public.rsvps;
create policy rsvps_insert on public.rsvps for insert with check (
  user_id = auth.uid() and attended is null and public.can_see_ride(ride_id)
);
drop policy if exists checkins_select on public.checkins;
create policy checkins_select on public.checkins for select using (public.can_see_ride(ride_id));

create or replace function public.ride_medical_cards(p_ride uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_ride(p_ride) then raise exception 'Só quem organizou o rolê vê as fichas.'; end if;
  return coalesce((
    select jsonb_agg(public.member_card_json(v.user_id) order by p.name)
    from rsvps v join profiles p on p.id = v.user_id
    where v.ride_id = p_ride and v.status = 'vou'
  ), '[]'::jsonb);
end $$;

-- Nomes e fotos de quem está no rolê (fora de um clube não há lista de membros).
create or replace function public.ride_people(p_ride uuid) returns setof public.profiles
language sql stable security definer set search_path = public as $$
  select p.* from profiles p
  where public.can_see_ride(p_ride)
    and (p.id = (select created_by from rides where id = p_ride)
      or exists (select 1 from rsvps v where v.ride_id = p_ride and v.user_id = p.id))
$$;

-- Criar: clube opcional. Sem clube, o rolê ganha o código do convite.
create or replace function public.create_ride(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_club uuid := nullif(p ->> 'clubId', '')::uuid;
  v_start timestamptz := (p ->> 'startsAt')::timestamptz;
  v_end timestamptz := (p ->> 'endsAt')::timestamptz;
  s jsonb;
  i int := 0;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro.'; end if;
  if v_club is not null and not public.is_member(v_club) then raise exception 'Só membros do clube podem criar rolês.'; end if;
  insert into rides (club_id, title, starts_at, ends_at, cover_url, created_by, note, road_type, checkins_enabled, family_link_enabled, invite_token)
  values (
    v_club, p ->> 'title', v_start, v_end, p ->> 'coverUrl', auth.uid(), p ->> 'note',
    coalesce((p ->> 'roadType')::road_type, 'asfalto'),
    coalesce((p ->> 'checkinsEnabled')::boolean, true),
    coalesce((p ->> 'familyLinkEnabled')::boolean, true),
    case when v_club is null then encode(gen_random_bytes(9), 'hex') end
  ) returning id into v_id;
  for s in select * from jsonb_array_elements(p -> 'stops') loop
    insert into ride_stops (ride_id, position, kind, name, km, time, stay_min, photo_url, lat, lon)
    values (v_id, i, (s ->> 'kind')::stop_kind, s ->> 'name', (s ->> 'km')::int, s ->> 'time', (s ->> 'stayMin')::int,
      s ->> 'photoUrl', (s ->> 'lat')::double precision, (s ->> 'lon')::double precision);
    i := i + 1;
  end loop;
  insert into rsvps (ride_id, user_id, status) values (v_id, auth.uid(), 'vou');
  return v_id;
end $$;

-- Editar: igual a antes; o aviso no feed só existe em rolê de clube.
create or replace function public.update_ride(p_ride uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_ride rides;
  v_end timestamptz := (p ->> 'endsAt')::timestamptz;
  v_keep uuid[];
  s jsonb;
  i int := 0;
begin
  select * into v_ride from rides where id = p_ride for update;
  if not found or not public.can_manage_ride(p_ride) then
    raise exception 'Só quem organizou o rolê ou um diretor pode editar.';
  end if;
  if v_ride.closed_at is not null or v_ride.ends_at <= now() then
    raise exception 'Esse rolê já terminou ou foi cancelado.';
  end if;

  update rides set
    title = p ->> 'title',
    starts_at = (p ->> 'startsAt')::timestamptz,
    ends_at = v_end,
    cover_url = p ->> 'coverUrl',
    note = p ->> 'note',
    road_type = coalesce((p ->> 'roadType')::road_type, road_type),
    checkins_enabled = coalesce((p ->> 'checkinsEnabled')::boolean, checkins_enabled),
    family_link_enabled = coalesce((p ->> 'familyLinkEnabled')::boolean, family_link_enabled)
  where id = p_ride;

  select coalesce(array_agg((x ->> 'id')::uuid), '{}') into v_keep
  from jsonb_array_elements(p -> 'stops') x where nullif(x ->> 'id', '') is not null;
  delete from ride_stops where ride_id = p_ride and not (id = any (v_keep));
  update ride_stops set position = position + 1000 where ride_id = p_ride;

  for s in select * from jsonb_array_elements(p -> 'stops') loop
    if nullif(s ->> 'id', '') is not null then
      update ride_stops set
        position = i, kind = (s ->> 'kind')::stop_kind, name = s ->> 'name', km = (s ->> 'km')::int,
        time = s ->> 'time', stay_min = (s ->> 'stayMin')::int, photo_url = s ->> 'photoUrl',
        lat = (s ->> 'lat')::double precision, lon = (s ->> 'lon')::double precision
      where id = (s ->> 'id')::uuid and ride_id = p_ride;
      if not found then raise exception 'Parada não encontrada neste rolê.'; end if;
    else
      insert into ride_stops (ride_id, position, kind, name, km, time, stay_min, photo_url, lat, lon)
      values (p_ride, i, (s ->> 'kind')::stop_kind, s ->> 'name', (s ->> 'km')::int, s ->> 'time', (s ->> 'stayMin')::int,
        s ->> 'photoUrl', (s ->> 'lat')::double precision, (s ->> 'lon')::double precision);
    end if;
    i := i + 1;
  end loop;

  update family_links set expires_at = v_end where ride_id = p_ride;

  if v_ride.club_id is not null and nullif(trim(p ->> 'notice'), '') is not null then
    insert into posts (club_id, author_id, kind, ride_id, title, text)
    values (v_ride.club_id, auth.uid(), 'aviso', p_ride, 'Rolê remarcado: ' || (p ->> 'title'), left(trim(p ->> 'notice'), 300));
  end if;
end $$;

create or replace function public.cancel_ride(p_ride uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_ride rides;
  v_reason text := nullif(left(trim(coalesce(p_reason, '')), 300), '');
begin
  select * into v_ride from rides where id = p_ride for update;
  if not found or not public.can_manage_ride(p_ride) then
    raise exception 'Só quem organizou o rolê ou um diretor pode cancelar.';
  end if;
  if v_ride.closed_at is not null or v_ride.ends_at <= now() then
    raise exception 'Esse rolê já terminou ou foi cancelado.';
  end if;
  update rides set cancelled_at = now(), closed_at = now(), cancel_reason = v_reason where id = p_ride;
  if v_ride.club_id is not null then
    insert into posts (club_id, author_id, kind, ride_id, title, text)
    values (v_ride.club_id, auth.uid(), 'aviso', p_ride, 'Rolê cancelado: ' || v_ride.title, v_reason);
  end if;
end $$;

-- Check-in: quem vê o rolê faz; o aviso no feed só em rolê de clube.
create or replace function public.checkin(p_ride uuid, p_stop uuid, p_at timestamptz default null) returns checkins
language plpgsql security definer set search_path = public as $$
declare
  v_ride rides;
  v_stop ride_stops;
  v_row checkins;
  v_at timestamptz := coalesce(p_at, now());
begin
  select * into v_ride from rides where id = p_ride;
  if not found or not public.can_see_ride(p_ride) then raise exception 'Rolê não encontrado.'; end if;
  if not v_ride.checkins_enabled then raise exception 'Check-in desligado neste rolê.'; end if;
  if v_ride.cancelled_at is not null then raise exception 'Esse rolê foi cancelado.'; end if;
  if v_at > now() + interval '2 minutes' or v_at < now() - interval '24 hours' then
    raise exception 'A hora do check-in não confere.';
  end if;
  if v_at > now() then v_at := now(); end if;
  if v_at < v_ride.starts_at - interval '2 hours' or v_at >= coalesce(least(v_ride.closed_at, v_ride.ends_at), v_ride.ends_at) then
    raise exception 'O check-in só vale durante o rolê.';
  end if;
  select * into v_stop from ride_stops where id = p_stop and ride_id = p_ride;
  if not found then raise exception 'Parada não encontrada.'; end if;
  select * into v_row from checkins where ride_id = p_ride and stop_id = p_stop and user_id = auth.uid();
  if found then return v_row; end if;
  insert into checkins (ride_id, stop_id, user_id, at) values (p_ride, p_stop, auth.uid(), v_at) returning * into v_row;
  if v_ride.club_id is not null then
    insert into posts (club_id, author_id, kind, ride_id, stop_id, place, created_at)
    values (v_ride.club_id, auth.uid(), 'checkin', p_ride, p_stop, v_stop.name, v_at);
  end if;
  return v_row;
end $$;

create or replace function public.undo_checkin(p_ride uuid, p_stop uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_ride rides;
begin
  select * into v_ride from rides where id = p_ride;
  if not found or not public.can_see_ride(p_ride) then raise exception 'Rolê não encontrado.'; end if;
  if v_ride.closed_at is not null or now() >= v_ride.ends_at then raise exception 'O rolê já terminou.'; end if;
  delete from checkins where ride_id = p_ride and stop_id = p_stop and user_id = auth.uid();
  delete from posts where ride_id = p_ride and stop_id = p_stop and author_id = auth.uid() and kind = 'checkin';
end $$;

-- Link da família: em rolê sem clube vale só o interruptor do próprio rolê.
create or replace function public.family_link(p_ride uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_ride rides;
  v_token text;
begin
  select * into v_ride from rides where id = p_ride;
  if not found or not public.can_see_ride(p_ride) then raise exception 'Rolê não encontrado.'; end if;
  if not v_ride.family_link_enabled
    or (v_ride.club_id is not null and not (select family_links from clubs where id = v_ride.club_id)) then
    raise exception 'O link para a família está desligado neste rolê.';
  end if;
  insert into family_links (ride_id, user_id, expires_at)
  values (p_ride, auth.uid(), v_ride.ends_at)
  on conflict (ride_id, user_id) do update set expires_at = excluded.expires_at
  returning token into v_token;
  return v_token;
end $$;

create or replace function public.family_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_link family_links;
  v_ride rides;
  v_rider profiles;
begin
  select * into v_link from family_links where token = p_token;
  if not found then return null; end if;
  select * into v_ride from rides where id = v_link.ride_id;
  select * into v_rider from profiles where id = v_link.user_id;
  if now() >= least(v_link.expires_at, v_ride.ends_at) or v_ride.closed_at is not null then
    return jsonb_build_object('expired', true, 'riderName', split_part(v_rider.name, ' ', 1), 'rideTitle', v_ride.title);
  end if;
  return jsonb_build_object(
    'expired', false,
    'expiresAt', v_link.expires_at,
    'riderName', v_rider.name,
    'riderAvatar', v_rider.avatar_url,
    'clubName', coalesce((select name from clubs where id = v_ride.club_id), 'Rolê entre amigos'),
    'ride', jsonb_build_object(
      'id', v_ride.id, 'title', v_ride.title, 'startsAt', v_ride.starts_at, 'endsAt', v_ride.ends_at, 'closedAt', v_ride.closed_at
    ),
    'stops', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'position', s.position, 'name', s.name, 'km', s.km, 'time', s.time, 'lat', s.lat, 'lon', s.lon) order by s.position)
      from ride_stops s where s.ride_id = v_ride.id
    ), '[]'::jsonb),
    'checkins', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'stopId', c.stop_id, 'at', c.at))
      from checkins c where c.ride_id = v_ride.id and c.user_id = v_link.user_id
    ), '[]'::jsonb),
    'companions', jsonb_build_object(
      'count', (select count(*) from rsvps r where r.ride_id = v_ride.id and r.status = 'vou' and r.user_id <> v_link.user_id),
      'avatars', coalesce((
        select jsonb_agg(a) from (
          select p.avatar_url a from rsvps r join profiles p on p.id = r.user_id
          where r.ride_id = v_ride.id and r.status = 'vou' and r.user_id <> v_link.user_id and p.avatar_url is not null
          limit 3
        ) x
      ), '[]'::jsonb)
    )
  );
end $$;

-- Avisos de rolê sem clube vão para quem está nele (menos quem marcou Não vou).
create or replace function public.ride_audience(p_ride uuid, p_club uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(u), '{}') from (
    select m.user_id u from memberships m
    where p_club is not null and m.club_id = p_club and m.status = 'ativo'
      and not exists (select 1 from rsvps v where v.ride_id = p_ride and v.user_id = m.user_id and v.status = 'nao')
    union
    select v.user_id from rsvps v
    where p_club is null and v.ride_id = p_ride and v.status <> 'nao'
  ) x
$$;
revoke execute on function public.ride_audience(uuid, uuid) from public, anon, authenticated;

-- Prévia do convite do rolê, também para quem não tem conta.
create or replace function public.friend_ride_preview(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'rideId', r.id,
    'title', r.title,
    'startsAt', r.starts_at,
    'stops', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'position', s.position, 'name', s.name, 'km', s.km, 'time', s.time, 'lat', s.lat, 'lon', s.lon) order by s.position)
      from ride_stops s where s.ride_id = r.id
    ), '[]'::jsonb),
    'km', (select coalesce(max(s.km), 0) from ride_stops s where s.ride_id = r.id),
    'coverUrl', r.cover_url,
    'organizer', (select jsonb_build_object('firstName', split_part(p.name, ' ', 1), 'avatarUrl', p.avatar_url) from profiles p where p.id = r.created_by),
    'going', (select count(*) from rsvps v where v.ride_id = r.id and v.status = 'vou'),
    'finished', r.closed_at is not null or r.ends_at <= now()
  )
  from rides r where r.club_id is null and r.invite_token = p_token
$$;

-- Entra no rolê pelo link, já como "vou". Quem organizou recebe um aviso.
create or replace function public.join_friend_ride(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_ride rides;
  v_name text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro.'; end if;
  select * into v_ride from rides where club_id is null and invite_token = p_token;
  if not found then raise exception 'Esse convite não é de nenhum rolê.'; end if;
  if v_ride.cancelled_at is not null then raise exception 'Esse rolê foi cancelado.'; end if;
  if v_ride.closed_at is not null or v_ride.ends_at <= now() then raise exception 'Esse rolê já terminou.'; end if;
  insert into rsvps (ride_id, user_id, status) values (v_ride.id, auth.uid(), 'vou')
  on conflict (ride_id, user_id) do nothing;
  if found then
    select name into v_name from profiles where id = auth.uid();
    perform enqueue_push(array[v_ride.created_by], 'rides',
      coalesce(nullif(split_part(v_name, ' ', 1), ''), 'Alguém') || ' vai no ' || v_ride.title,
      'Entrou pelo seu convite.', '/amigos/' || v_ride.id, 'role-' || v_ride.id);
  end if;
  return v_ride.id;
end $$;

-- 5. Permissões das funções novas ---------------------------------------------------------
revoke execute on function public.club_medical_cards(uuid) from public, anon;
grant execute on function public.club_medical_cards(uuid) to authenticated;
revoke execute on function public.ride_medical_cards(uuid) from public, anon;
grant execute on function public.ride_medical_cards(uuid) to authenticated;
revoke execute on function public.member_card_token(uuid) from public, anon;
grant execute on function public.member_card_token(uuid) to authenticated;
grant execute on function public.check_member_card(text) to anon, authenticated;
revoke execute on function public.ride_people(uuid) from public, anon;
grant execute on function public.ride_people(uuid) to authenticated;
grant execute on function public.friend_ride_preview(text) to anon, authenticated;
revoke execute on function public.join_friend_ride(text) from public, anon;
grant execute on function public.join_friend_ride(text) to authenticated;
revoke execute on function public.create_ride(jsonb) from public, anon;
grant execute on function public.create_ride(jsonb) to authenticated;
revoke execute on function public.checkin(uuid, uuid, timestamptz) from public, anon;
grant execute on function public.checkin(uuid, uuid, timestamptz) to authenticated;
