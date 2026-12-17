-- Lembrete do trajeto fixo por push (com o app fechado) e cor do escudo do clube.

-- 1. Cor do escudo: diretores escolhem no Painel (a política clubs_update já cobre).
alter table public.clubs
  add column badge_color text check (badge_color is null or badge_color ~ '^#[0-9A-Fa-f]{6}$');

-- O convite mostra o escudo com a cor do clube.
create or replace function public.invite_preview(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'club', jsonb_build_object(
      'id', c.id, 'name', c.name, 'initials', c.initials, 'city', c.city,
      'foundedYear', c.founded_year, 'description', c.description, 'coverUrl', c.cover_url, 'badgeColor', c.badge_color
    ),
    'memberCount', (select count(*) from memberships m where m.club_id = c.id and m.status = 'ativo'),
    'memberPreview', coalesce((
      select jsonb_agg(jsonb_build_object('firstName', split_part(p.name, ' ', 1), 'avatarUrl', p.avatar_url))
      from (
        select p.* from memberships m join profiles p on p.id = m.user_id
        where m.club_id = c.id and m.status = 'ativo' and p.avatar_url is not null
        order by m.joined_at limit 4
      ) p
    ), '[]'::jsonb),
    'nextRide', (
      select jsonb_build_object('title', r.title, 'startsAt', r.starts_at)
      from rides r where r.club_id = c.id and r.ends_at > now() and r.closed_at is null
      order by r.starts_at limit 1
    ),
    'inviter', (
      select jsonb_build_object('name', p.name, 'avatarUrl', p.avatar_url)
      from memberships m join profiles p on p.id = m.user_id
      where m.club_id = c.id and m.role = 'presidente' and m.status = 'ativo' limit 1
    )
  )
  from clubs c where c.invite_code = upper(trim(p_code))
$$;

-- 2. Trajeto: fuso de quem cadastrou e o último dia em que o push saiu.
alter table public.commutes
  add column tz text not null default 'America/Sao_Paulo',
  add column last_notified_on date;

-- 3. Aparelhos inscritos para receber push. Um registro por navegador.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy push_subscriptions_owner on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 4. Quem precisa do lembrete agora. Usada pela Edge Function commute-reminders
--    (com a service role). Considera o fuso de cada trajeto.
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
    and exists (select 1 from public.push_subscriptions s where s.user_id = c.user_id);
$$;

revoke all on function public.due_commute_reminders() from public, anon, authenticated;
grant execute on function public.due_commute_reminders() to service_role;

-- 5. Agendamento: rodar a função a cada 10 minutos. Precisa das extensões
--    pg_cron e pg_net e de dois segredos no Vault (project_url e service_role_key).
--    Rode à mão no SQL Editor depois de publicar a função:
--
--    select cron.schedule(
--      'commute-reminders',
--      '*/10 * * * *',
--      $cron$
--      select net.http_post(
--        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/commute-reminders',
--        headers := jsonb_build_object(
--          'Content-Type', 'application/json',
--          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
--        ),
--        body := '{}'::jsonb
--      );
--      $cron$
--    );
