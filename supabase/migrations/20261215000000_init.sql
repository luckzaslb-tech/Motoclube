-- Rolê v1: esquema inicial.
-- Regras de acesso ficam no banco (RLS). A página da família e a prévia do
-- convite são as únicas leituras públicas, feitas por funções que devolvem só
-- o necessário.

create extension if not exists pgcrypto;

-- Perfis --------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  city text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.motos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  model text not null,
  year int,
  odometer_km int,
  photo_url text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index motos_user_idx on public.motos (user_id);

-- Cria o perfil quando a conta é criada (e-mail ou Google).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Clubes --------------------------------------------------------------------

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  initials text not null,
  city text,
  founded_year int,
  description text,
  cover_url text,
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{4,8}$'),
  approve_joins boolean not null default true,
  rides_members_only boolean not null default true,
  family_links boolean not null default true,
  plan_name text not null default 'Clube · até 50 membros',
  plan_renews_at timestamptz,
  created_at timestamptz not null default now()
);

create type public.member_role as enum ('presidente', 'diretor', 'membro');
create type public.member_status as enum ('pendente', 'ativo');

create table public.memberships (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'membro',
  status public.member_status not null default 'pendente',
  joined_at timestamptz not null default now(),
  note text,
  primary key (club_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create function public.is_member(p_club uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships
    where club_id = p_club and user_id = auth.uid() and status = 'ativo'
  )
$$;

create function public.is_director(p_club uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships
    where club_id = p_club and user_id = auth.uid() and status = 'ativo' and role in ('presidente', 'diretor')
  )
$$;

-- Rolês ---------------------------------------------------------------------

create type public.road_type as enum ('asfalto', 'terra', 'misto');
create type public.stop_kind as enum ('saida', 'parada', 'chegada');
create type public.rsvp_status as enum ('vou', 'talvez', 'nao');

create table public.rides (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 60),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  cover_url text,
  created_by uuid not null references public.profiles (id),
  note text,
  road_type public.road_type not null default 'asfalto',
  checkins_enabled boolean not null default true,
  family_link_enabled boolean not null default true,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create index rides_club_idx on public.rides (club_id, starts_at);

create table public.ride_stops (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  position int not null,
  kind public.stop_kind not null,
  name text not null,
  km int not null check (km >= 0),
  time text not null check (time ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$'),
  stay_min int,
  photo_url text,
  unique (ride_id, position)
);

create table public.rsvps (
  ride_id uuid not null references public.rides (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.rsvp_status not null,
  attended boolean,
  updated_at timestamptz not null default now(),
  primary key (ride_id, user_id)
);

create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  stop_id uuid not null references public.ride_stops (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  unique (ride_id, stop_id, user_id)
);

create function public.ride_club(p_ride uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select club_id from rides where id = p_ride
$$;

create function public.can_manage_ride(p_ride uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from rides r
    where r.id = p_ride
      and public.is_member(r.club_id)
      and (r.created_by = auth.uid() or public.is_director(r.club_id))
  )
$$;

-- Só quem organiza corrige presença; ninguém muda o RSVP de outra pessoa.
create function public.guard_rsvp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.attended is distinct from old.attended and not public.can_manage_ride(new.ride_id) then
    raise exception 'Só quem organizou ou um diretor corrige a presença.';
  end if;
  if new.status is distinct from old.status and new.user_id <> auth.uid() then
    raise exception 'Cada piloto responde por si.';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger rsvps_guard before update on public.rsvps
  for each row execute function public.guard_rsvp();

-- Feed ----------------------------------------------------------------------

create type public.post_kind as enum ('foto', 'role', 'checkin');

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind public.post_kind not null,
  ride_id uuid references public.rides (id) on delete set null,
  stop_id uuid references public.ride_stops (id) on delete set null,
  title text,
  text text,
  place text,
  photos text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index posts_club_idx on public.posts (club_id, created_at desc);

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);
create index comments_post_idx on public.comments (post_id, created_at);

create function public.post_club(p_post uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select club_id from posts where id = p_post
$$;

-- Família -------------------------------------------------------------------

create table public.family_links (
  token text primary key default encode(gen_random_bytes(18), 'hex'),
  ride_id uuid not null references public.rides (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (ride_id, user_id)
);

-- RLS -----------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.motos enable row level security;
alter table public.clubs enable row level security;
alter table public.memberships enable row level security;
alter table public.rides enable row level security;
alter table public.ride_stops enable row level security;
alter table public.rsvps enable row level security;
alter table public.checkins enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.comments enable row level security;
alter table public.family_links enable row level security;

-- Perfis: você vê o seu e o de quem divide clube com você (inclui quem pediu para entrar).
create policy profiles_select on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from memberships m
    where m.user_id = profiles.id and (public.is_member(m.club_id))
  )
);
create policy profiles_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy motos_select on public.motos for select using (
  user_id = auth.uid() or exists (
    select 1 from memberships m where m.user_id = motos.user_id and public.is_member(m.club_id)
  )
);
create policy motos_write on public.motos for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Clubes: membros leem; diretores editam. Entrar é pela função join_club.
create policy clubs_select on public.clubs for select using (
  public.is_member(id) or exists (select 1 from memberships m where m.club_id = clubs.id and m.user_id = auth.uid())
);
create policy clubs_update on public.clubs for update using (public.is_director(id)) with check (public.is_director(id));

create policy memberships_select on public.memberships for select using (
  user_id = auth.uid() or public.is_member(club_id)
);
-- Diretores aprovam (update) e recusam (delete). Ninguém se promove sozinho.
create policy memberships_update on public.memberships for update using (public.is_director(club_id)) with check (public.is_director(club_id));
create policy memberships_delete on public.memberships for delete using (public.is_director(club_id) or user_id = auth.uid());

create policy rides_select on public.rides for select using (public.is_member(club_id));
create policy rides_update on public.rides for update using (public.can_manage_ride(id)) with check (public.can_manage_ride(id));
create policy rides_delete on public.rides for delete using (public.can_manage_ride(id));

create policy stops_select on public.ride_stops for select using (public.is_member(public.ride_club(ride_id)));

create policy rsvps_select on public.rsvps for select using (public.is_member(public.ride_club(ride_id)));
create policy rsvps_insert on public.rsvps for insert with check (
  user_id = auth.uid() and attended is null and public.is_member(public.ride_club(ride_id))
);
-- O próprio piloto muda o status; quem organiza corrige a presença (attended).
create policy rsvps_update_own on public.rsvps for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy rsvps_update_manager on public.rsvps for update using (public.can_manage_ride(ride_id)) with check (public.can_manage_ride(ride_id));
create policy rsvps_insert_manager on public.rsvps for insert with check (public.can_manage_ride(ride_id));

create policy checkins_select on public.checkins for select using (public.is_member(public.ride_club(ride_id)));

create policy posts_select on public.posts for select using (public.is_member(club_id));
create policy posts_insert on public.posts for insert with check (
  author_id = auth.uid() and kind in ('foto', 'role') and public.is_member(club_id)
);
create policy posts_delete on public.posts for delete using (author_id = auth.uid() or public.is_director(club_id));

create policy likes_select on public.post_likes for select using (public.is_member(public.post_club(post_id)));
create policy likes_insert on public.post_likes for insert with check (user_id = auth.uid() and public.is_member(public.post_club(post_id)));
create policy likes_delete on public.post_likes for delete using (user_id = auth.uid());

create policy comments_select on public.comments for select using (public.is_member(public.post_club(post_id)));
create policy comments_insert on public.comments for insert with check (author_id = auth.uid() and public.is_member(public.post_club(post_id)));
create policy comments_delete on public.comments for delete using (author_id = auth.uid() or public.is_director(public.post_club(post_id)));

create policy family_links_select on public.family_links for select using (user_id = auth.uid());

-- Funções ---------------------------------------------------------------------

-- Prévia do convite, para quem ainda não é membro (também sem conta).
create function public.invite_preview(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'club', jsonb_build_object(
      'id', c.id, 'name', c.name, 'initials', c.initials, 'city', c.city,
      'foundedYear', c.founded_year, 'description', c.description, 'coverUrl', c.cover_url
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

create function public.join_club(p_code text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_club clubs;
  v_status member_status;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro.'; end if;
  select * into v_club from clubs where invite_code = upper(trim(p_code));
  if not found then raise exception 'Esse código não é de nenhum clube.'; end if;
  select status into v_status from memberships where club_id = v_club.id and user_id = auth.uid();
  if found then return jsonb_build_object('clubId', v_club.id, 'status', v_status); end if;
  v_status := case when v_club.approve_joins then 'pendente' else 'ativo' end;
  insert into memberships (club_id, user_id, role, status, note)
  values (v_club.id, auth.uid(), 'membro', v_status, coalesce(p_note, 'Pediu pelo link'));
  return jsonb_build_object('clubId', v_club.id, 'status', v_status);
end $$;

-- Cria clube novo; quem cria vira presidente.
create function public.create_club(p_name text, p_city text, p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro.'; end if;
  insert into clubs (name, initials, city, invite_code)
  values (
    trim(p_name),
    coalesce(upper((
      select string_agg(left(w, 1), '') from (
        select w from regexp_split_to_table(trim(p_name), '\s+') w
        where upper(w) not in ('MC', 'M.C.', 'DA', 'DE', 'DO', 'DOS', 'DAS') limit 2
      ) x
    )), '?'),
    p_city,
    upper(p_code)
  )
  returning id into v_id;
  insert into memberships (club_id, user_id, role, status) values (v_id, auth.uid(), 'presidente', 'ativo');
  return v_id;
end $$;

-- Cria o rolê com as paradas numa transação. Quem cria já entra como "vou".
create function public.create_ride(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_club uuid := (p ->> 'clubId')::uuid;
  v_start timestamptz := (p ->> 'startsAt')::timestamptz;
  v_end timestamptz := (p ->> 'endsAt')::timestamptz;
  s jsonb;
  i int := 0;
begin
  if not public.is_member(v_club) then raise exception 'Só membros do clube podem criar rolês.'; end if;
  insert into rides (club_id, title, starts_at, ends_at, cover_url, created_by, note, road_type, checkins_enabled, family_link_enabled)
  values (
    v_club, p ->> 'title', v_start, v_end, p ->> 'coverUrl', auth.uid(), p ->> 'note',
    coalesce((p ->> 'roadType')::road_type, 'asfalto'),
    coalesce((p ->> 'checkinsEnabled')::boolean, true),
    coalesce((p ->> 'familyLinkEnabled')::boolean, true)
  ) returning id into v_id;
  for s in select * from jsonb_array_elements(p -> 'stops') loop
    insert into ride_stops (ride_id, position, kind, name, km, time, stay_min, photo_url)
    values (v_id, i, (s ->> 'kind')::stop_kind, s ->> 'name', (s ->> 'km')::int, s ->> 'time', (s ->> 'stayMin')::int, s ->> 'photoUrl');
    i := i + 1;
  end loop;
  insert into rsvps (ride_id, user_id, status) values (v_id, auth.uid(), 'vou');
  return v_id;
end $$;

-- Check-in manual ("Cheguei"). Também publica no feed.
create function public.checkin(p_ride uuid, p_stop uuid) returns checkins
language plpgsql security definer set search_path = public as $$
declare
  v_ride rides;
  v_stop ride_stops;
  v_row checkins;
begin
  select * into v_ride from rides where id = p_ride;
  if not found or not public.is_member(v_ride.club_id) then raise exception 'Rolê não encontrado.'; end if;
  if not v_ride.checkins_enabled then raise exception 'Check-in desligado neste rolê.'; end if;
  if v_ride.closed_at is not null or now() < v_ride.starts_at - interval '2 hours' or now() >= v_ride.ends_at then
    raise exception 'O check-in só vale durante o rolê.';
  end if;
  select * into v_stop from ride_stops where id = p_stop and ride_id = p_ride;
  if not found then raise exception 'Parada não encontrada.'; end if;
  select * into v_row from checkins where ride_id = p_ride and stop_id = p_stop and user_id = auth.uid();
  if found then return v_row; end if;
  insert into checkins (ride_id, stop_id, user_id) values (p_ride, p_stop, auth.uid()) returning * into v_row;
  insert into posts (club_id, author_id, kind, ride_id, stop_id, place)
  values (v_ride.club_id, auth.uid(), 'checkin', p_ride, p_stop, v_stop.name);
  return v_row;
end $$;

-- Link da família: um por piloto por rolê, expira no fim do rolê.
create function public.family_link(p_ride uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_ride rides;
  v_token text;
begin
  select * into v_ride from rides where id = p_ride;
  if not found or not public.is_member(v_ride.club_id) then raise exception 'Rolê não encontrado.'; end if;
  if not v_ride.family_link_enabled or not (select family_links from clubs where id = v_ride.club_id) then
    raise exception 'O link para a família está desligado neste rolê.';
  end if;
  insert into family_links (ride_id, user_id, expires_at)
  values (p_ride, auth.uid(), v_ride.ends_at)
  on conflict (ride_id, user_id) do update set expires_at = excluded.expires_at
  returning token into v_token;
  return v_token;
end $$;

-- Página pública da família: só o primeiro nome, o roteiro e os check-ins do piloto.
create function public.family_view(p_token text) returns jsonb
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
    -- Link vencido: nada do roteiro sai daqui.
    return jsonb_build_object('expired', true, 'riderName', split_part(v_rider.name, ' ', 1), 'rideTitle', v_ride.title);
  end if;
  return jsonb_build_object(
    'expired', false,
    'expiresAt', v_link.expires_at,
    'riderName', v_rider.name,
    'riderAvatar', v_rider.avatar_url,
    'clubName', (select name from clubs where id = v_ride.club_id),
    'ride', jsonb_build_object(
      'id', v_ride.id, 'title', v_ride.title, 'startsAt', v_ride.starts_at, 'endsAt', v_ride.ends_at, 'closedAt', v_ride.closed_at
    ),
    'stops', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'position', s.position, 'name', s.name, 'km', s.km, 'time', s.time) order by s.position)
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

-- Créditos de km: um por piloto por rolê concluído em que ele foi.
create view public.km_credits with (security_invoker = true) as
select
  r.club_id,
  v.user_id,
  r.id as ride_id,
  (select coalesce(max(s.km), 0) from ride_stops s where s.ride_id = r.id) as km,
  r.starts_at as date
from rides r
join rsvps v on v.ride_id = r.id
where (r.closed_at is not null or r.ends_at <= now())
  and coalesce(v.attended, v.status = 'vou');

-- Acesso da API às tabelas. Projetos novos do Supabase podem vir sem o grant
-- automático; quem vê o quê continua decidido pelo RLS acima.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant execute on function public.invite_preview(text) to anon, authenticated;
grant execute on function public.family_view(text) to anon, authenticated;
revoke execute on function public.join_club(text, text) from anon;
revoke execute on function public.create_club(text, text, text) from anon;
revoke execute on function public.create_ride(jsonb) from anon;
revoke execute on function public.checkin(uuid, uuid) from anon;
revoke execute on function public.family_link(uuid) from anon;

-- Fotos -----------------------------------------------------------------------
-- Bucket público para leitura (as URLs são longas e aleatórias); cada um só grava na própria pasta.

insert into storage.buckets (id, name, public) values ('photos', 'photos', true)
on conflict (id) do nothing;

create policy photos_insert on storage.objects for insert to authenticated
with check (bucket_id = 'photos' and (storage.foldername(name))[2] = auth.uid()::text);

create policy photos_delete on storage.objects for delete to authenticated
using (bucket_id = 'photos' and (storage.foldername(name))[2] = auth.uid()::text);
