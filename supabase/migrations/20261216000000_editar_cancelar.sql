-- Rolê v1.1: coordenadas das paradas, editar e cancelar rolê.

-- Coordenadas ----------------------------------------------------------------
-- Vêm da busca de lugar ao montar o rolê. Servem para recalcular a rota ao
-- editar e, depois, para o mapa de verdade.
alter table public.ride_stops
  add column lat double precision check (lat between -90 and 90),
  add column lon double precision check (lon between -180 and 180);

-- Cancelar ---------------------------------------------------------------------
-- Rolê cancelado também fica encerrado (closed_at): check-in, página da família
-- e prévia do convite já tratam encerrado como fim. O km não conta (view abaixo).
alter table public.rides
  add column cancelled_at timestamptz,
  add column cancel_reason text check (char_length(cancel_reason) <= 300);

-- Aviso no feed: rolê cancelado ou remarcado. Só as funções abaixo publicam.
alter type public.post_kind add value if not exists 'aviso';

-- Criar: agora guarda as coordenadas -----------------------------------------------
create or replace function public.create_ride(p jsonb) returns uuid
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
    insert into ride_stops (ride_id, position, kind, name, km, time, stay_min, photo_url, lat, lon)
    values (v_id, i, (s ->> 'kind')::stop_kind, s ->> 'name', (s ->> 'km')::int, s ->> 'time', (s ->> 'stayMin')::int,
      s ->> 'photoUrl', (s ->> 'lat')::double precision, (s ->> 'lon')::double precision);
    i := i + 1;
  end loop;
  insert into rsvps (ride_id, user_id, status) values (v_id, auth.uid(), 'vou');
  return v_id;
end $$;

-- Editar --------------------------------------------------------------------------
-- Quem organizou ou um diretor muda o rolê antes de ele terminar. As paradas que
-- vêm com id continuam as mesmas (e guardam os check-ins); as sem id entram; as que
-- não vieram saem. Se "notice" vier, vira um aviso no feed (ex.: data nova).
create function public.update_ride(p_ride uuid, p jsonb) returns void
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
  -- Abre espaço nas posições antes de reordenar (position é única por rolê).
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

  -- Os links da família vencem no novo fim do rolê.
  update family_links set expires_at = v_end where ride_id = p_ride;

  if nullif(trim(p ->> 'notice'), '') is not null then
    insert into posts (club_id, author_id, kind, ride_id, title, text)
    values (v_ride.club_id, auth.uid(), 'aviso', p_ride, 'Rolê remarcado: ' || (p ->> 'title'), left(trim(p ->> 'notice'), 300));
  end if;
end $$;

-- Cancelar ------------------------------------------------------------------------
create function public.cancel_ride(p_ride uuid, p_reason text default null) returns void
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
  insert into posts (club_id, author_id, kind, ride_id, title, text)
  values (v_ride.club_id, auth.uid(), 'aviso', p_ride, 'Rolê cancelado: ' || v_ride.title, v_reason);
end $$;

revoke execute on function public.update_ride(uuid, jsonb) from anon;
revoke execute on function public.cancel_ride(uuid, text) from anon;

-- Rolê cancelado não dá km --------------------------------------------------------
create or replace view public.km_credits with (security_invoker = true) as
select
  r.club_id,
  v.user_id,
  r.id as ride_id,
  (select coalesce(max(s.km), 0) from ride_stops s where s.ride_id = r.id) as km,
  r.starts_at as date
from rides r
join rsvps v on v.ride_id = r.id
where (r.closed_at is not null or r.ends_at <= now())
  and r.cancelled_at is null
  and coalesce(v.attended, v.status = 'vou');
