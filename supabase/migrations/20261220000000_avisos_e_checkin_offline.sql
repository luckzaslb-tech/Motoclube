-- Avisos do clube por push e check-in feito sem sinal.
-- Rode depois de 20261219000000_family_view_coords.sql.
--
-- Avisos: o banco põe cada aviso numa fila (push_outbox), um por pessoa, e a
-- Edge Function club-push manda os pushes a cada minuto (agendamento no fim).
--   - rolê novo, remarcado ou cancelado: membros do clube (menos quem mudou e
--     quem marcou "Não vou");
--   - lembrete 2 h antes da saída: quem marcou Vou ou Talvez;
--   - pedido para entrar e "Já paguei": diretoria;
--   - pedido aprovado: a própria pessoa.
-- Cada pessoa liga e desliga os tipos em Perfil → Ajustes (notify_prefs).

-- 1. Preferências --------------------------------------------------------------
-- Sem linha = tudo ligado. rides: avisos de rolê; club: pedidos e mensalidade
-- (só faz diferença para a diretoria); commute: lembrete do trajeto fixo.
create table if not exists public.notify_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rides boolean not null default true,
  club boolean not null default true,
  commute boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.notify_prefs enable row level security;
drop policy if exists notify_prefs_owner on public.notify_prefs;
create policy notify_prefs_owner on public.notify_prefs
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, update, delete on public.notify_prefs to authenticated;

-- 2. Fila de avisos ---------------------------------------------------------------
-- Sem política nenhuma: só a service role (a Edge Function) lê e marca.
create table if not exists public.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text not null default '',
  url text not null default '/',
  tag text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz
);
create index if not exists push_outbox_pending_idx on public.push_outbox (id) where sent_at is null;
alter table public.push_outbox enable row level security;
revoke all on public.push_outbox from anon, authenticated;

-- Lembrete da saída: marca o rolê para não repetir. Volta a null se a data mudar.
alter table public.rides add column if not exists reminded_at timestamptz;

-- Data e hora em Brasília para o texto do aviso ("21/12 às 08:00").
create or replace function public.br_when(p timestamptz) returns text
language sql stable set search_path = public as $$
  select to_char(p at time zone 'America/Sao_Paulo', 'DD/MM') || ' às ' || to_char(p at time zone 'America/Sao_Paulo', 'HH24:MI')
$$;

-- Põe um aviso na fila para cada pessoa da lista que tem aparelho inscrito e não
-- desligou esse tipo. Quem causou o aviso (auth.uid()) não recebe.
-- p_kind: 'rides', 'club' ou 'always' (não dá para desligar).
create or replace function public.enqueue_push(p_users uuid[], p_kind text, p_title text, p_body text, p_url text, p_tag text)
returns void
language sql security definer set search_path = public as $$
  insert into push_outbox (user_id, title, body, url, tag)
  select u, left(p_title, 120), left(coalesce(p_body, ''), 240), coalesce(p_url, '/'), p_tag
  from (select distinct unnest(p_users) as u) x
  where u is not null
    and u is distinct from auth.uid()
    and exists (select 1 from push_subscriptions s where s.user_id = u)
    and coalesce((
      select case p_kind when 'rides' then n.rides when 'club' then n.club else true end
      from notify_prefs n where n.user_id = u
    ), true);
$$;
revoke execute on function public.enqueue_push(uuid[], text, text, text, text, text) from public, anon, authenticated;

-- Membros ativos do clube que não marcaram "Não vou" no rolê.
create or replace function public.ride_audience(p_ride uuid, p_club uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(m.user_id), '{}')
  from memberships m
  where m.club_id = p_club and m.status = 'ativo'
    and not exists (select 1 from rsvps v where v.ride_id = p_ride and v.user_id = m.user_id and v.status = 'nao')
$$;
revoke execute on function public.ride_audience(uuid, uuid) from public, anon, authenticated;

create or replace function public.club_directors(p_club uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(user_id), '{}') from memberships
  where club_id = p_club and status = 'ativo' and role in ('presidente', 'diretor')
$$;
revoke execute on function public.club_directors(uuid) from public, anon, authenticated;

-- 3. Gatilhos ------------------------------------------------------------------------

-- Rolê novo.
create or replace function public.push_ride_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ends_at > now() and new.closed_at is null then
    perform enqueue_push(ride_audience(new.id, new.club_id), 'rides',
      'Rolê novo: ' || new.title,
      br_when(new.starts_at) || '. Toque para confirmar presença.',
      '/roles/' || new.id, 'role-' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists rides_push_created on public.rides;
create trigger rides_push_created after insert on public.rides
  for each row execute function public.push_ride_created();

-- Data nova volta o lembrete da saída para "não mandado".
create or replace function public.ride_reset_reminder() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.starts_at is distinct from old.starts_at then new.reminded_at := null; end if;
  return new;
end $$;
drop trigger if exists rides_reset_reminder on public.rides;
create trigger rides_reset_reminder before update on public.rides
  for each row execute function public.ride_reset_reminder();

-- Remarcado ou cancelado.
create or replace function public.push_ride_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.cancelled_at is not null and old.cancelled_at is null then
    perform enqueue_push(ride_audience(new.id, new.club_id), 'rides',
      'Rolê cancelado: ' || new.title,
      coalesce(new.cancel_reason, 'O rolê de ' || br_when(old.starts_at) || ' não vai mais acontecer.'),
      '/roles/' || new.id, 'role-' || new.id);
  elsif new.starts_at is distinct from old.starts_at and new.closed_at is null and new.ends_at > now() then
    perform enqueue_push(ride_audience(new.id, new.club_id), 'rides',
      'Rolê remarcado: ' || new.title,
      'Agora é ' || br_when(new.starts_at) || '. Antes era ' || br_when(old.starts_at) || '.',
      '/roles/' || new.id, 'role-' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists rides_push_changed on public.rides;
create trigger rides_push_changed after update on public.rides
  for each row execute function public.push_ride_changed();

-- Pedido para entrar (diretoria) e pedido aprovado (a pessoa).
create or replace function public.push_membership() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_club text := (select name from clubs where id = new.club_id);
  v_name text := (select name from profiles where id = new.user_id);
begin
  if tg_op = 'INSERT' and new.status = 'pendente' then
    perform enqueue_push(club_directors(new.club_id), 'club',
      'Pedido para entrar no ' || v_club,
      coalesce(nullif(v_name, ''), 'Alguém') || ' quer entrar no clube. Toque para aprovar ou recusar.',
      '/clube/membros', 'pedido-' || new.club_id);
  elsif tg_op = 'UPDATE' and old.status = 'pendente' and new.status = 'ativo' then
    perform enqueue_push(array[new.user_id], 'always',
      'Você entrou no ' || v_club || '!',
      'Seu pedido foi aprovado. Veja os próximos rolês do clube.',
      '/clube', 'aprovado-' || new.club_id);
  end if;
  return new;
end $$;
drop trigger if exists memberships_push on public.memberships;
create trigger memberships_push after insert or update of status on public.memberships
  for each row execute function public.push_membership();

-- "Já paguei" (diretoria).
create or replace function public.push_dues_informed() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_name text := (select name from profiles where id = new.user_id);
begin
  if new.status = 'informado' then
    perform enqueue_push(club_directors(new.club_id), 'club',
      coalesce(nullif(v_name, ''), 'Um membro') || ' pagou a mensalidade',
      'Mês ' || substr(new.month, 6, 2) || '/' || substr(new.month, 1, 4) || '. Confira o Pix e confirme no Caixa.',
      '/caixa', 'mensalidade-' || new.club_id || '-' || new.user_id);
  end if;
  return new;
end $$;
drop trigger if exists dues_push_informed on public.dues_payments;
create trigger dues_push_informed after insert on public.dues_payments
  for each row execute function public.push_dues_informed();

-- 4. Usadas pela Edge Function (service role) -----------------------------------------

-- Lembrete 2 h antes da saída, para quem vai ou talvez. Rolê criado em cima da
-- hora (menos de 3 h antes) não ganha lembrete: o aviso de rolê novo já bastou.
create or replace function public.enqueue_ride_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare
  r rides;
  n int := 0;
  v_start text;
begin
  for r in
    select * from rides
    where closed_at is null and reminded_at is null
      and starts_at > now() and starts_at <= now() + interval '2 hours'
      and created_at < starts_at - interval '3 hours'
    for update skip locked
  loop
    select name into v_start from ride_stops where ride_id = r.id order by position limit 1;
    perform enqueue_push(
      (select coalesce(array_agg(user_id), '{}') from rsvps where ride_id = r.id and status in ('vou', 'talvez')),
      'rides',
      'Hoje tem rolê: ' || r.title,
      'Saída às ' || to_char(r.starts_at at time zone 'America/Sao_Paulo', 'HH24:MI') || coalesce(' de ' || v_start, '') || '. Boa estrada!',
      '/roles/' || r.id, 'role-' || r.id);
    update rides set reminded_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Pega os avisos a mandar e marca como pegos (dois envios ao mesmo tempo não
-- pegam o mesmo). Aviso pego e não confirmado em 5 min volta para a fila; aviso
-- com mais de 12 h não sai mais; enviados somem depois de 7 dias.
create or replace function public.claim_push_outbox(p_limit int default 300)
returns table (id bigint, user_id uuid, title text, body text, url text, tag text)
language plpgsql security definer set search_path = public as $$
begin
  delete from push_outbox o where o.created_at < now() - interval '7 days';
  return query
  with picked as (
    select o.id from push_outbox o
    where o.sent_at is null
      and (o.claimed_at is null or o.claimed_at < now() - interval '5 minutes')
      and o.created_at > now() - interval '12 hours'
    order by o.id
    limit p_limit
    for update skip locked
  )
  update push_outbox o set claimed_at = now()
  from picked
  where o.id = picked.id
  returning o.id, o.user_id, o.title, o.body, o.url, o.tag;
end $$;

revoke all on function public.enqueue_ride_reminders() from public, anon, authenticated;
revoke all on function public.claim_push_outbox(int) from public, anon, authenticated;
grant execute on function public.enqueue_ride_reminders() to service_role;
grant execute on function public.claim_push_outbox(int) to service_role;
grant select, update, delete on public.push_outbox to service_role;

-- O lembrete do trajeto respeita a preferência "commute".
create or replace function public.due_commute_reminders()
returns table (commute_id uuid, user_id uuid, name text, km_per_day integer, local_date date)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.user_id, c.name, c.km_per_day, (now() at time zone c.tz)::date
  from public.commutes c
  where c.active
    and extract(dow from (now() at time zone c.tz))::smallint = any (c.days)
    and (now() at time zone c.tz)::time >= c.remind_at
    and (now() at time zone c.tz)::date >= c.starts_on
    and (c.last_notified_on is null or c.last_notified_on < (now() at time zone c.tz)::date)
    and not exists (
      select 1 from public.commute_logs l
      where l.commute_id = c.id and l.date = (now() at time zone c.tz)::date
    )
    and exists (select 1 from public.push_subscriptions s where s.user_id = c.user_id)
    and coalesce((select n.commute from public.notify_prefs n where n.user_id = c.user_id), true);
$$;
revoke all on function public.due_commute_reminders() from public, anon, authenticated;
grant execute on function public.due_commute_reminders() to service_role;

-- 5. Check-in sem sinal ------------------------------------------------------------------
-- O app guarda o "Cheguei" feito sem internet e manda quando o sinal volta, com
-- a hora em que o piloto tocou (p_at). A hora vale se estiver dentro do rolê,
-- não estiver no futuro e tiver no máximo 24 h. Assim um check-in feito na serra
-- conta mesmo se o sinal só voltar depois do fim do rolê.
drop function if exists public.checkin(uuid, uuid);
create or replace function public.checkin(p_ride uuid, p_stop uuid, p_at timestamptz default null) returns checkins
language plpgsql security definer set search_path = public as $$
declare
  v_ride rides;
  v_stop ride_stops;
  v_row checkins;
  v_at timestamptz := coalesce(p_at, now());
begin
  select * into v_ride from rides where id = p_ride;
  if not found or not public.is_member(v_ride.club_id) then raise exception 'Rolê não encontrado.'; end if;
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
  insert into posts (club_id, author_id, kind, ride_id, stop_id, place, created_at)
  values (v_ride.club_id, auth.uid(), 'checkin', p_ride, p_stop, v_stop.name, v_at);
  return v_row;
end $$;
revoke execute on function public.checkin(uuid, uuid, timestamptz) from public, anon;
grant execute on function public.checkin(uuid, uuid, timestamptz) to authenticated;

-- 6. Agendamento ----------------------------------------------------------------------------
-- Depois de publicar a função (supabase functions deploy club-push), rode à mão
-- no SQL Editor. Usa os mesmos segredos do Vault do lembrete do trajeto.
--
--    select cron.schedule(
--      'club-push',
--      '* * * * *',
--      $cron$
--      select net.http_post(
--        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/club-push',
--        headers := jsonb_build_object(
--          'Content-Type', 'application/json',
--          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
--        ),
--        body := '{}'::jsonb
--      );
--      $cron$
--    );
