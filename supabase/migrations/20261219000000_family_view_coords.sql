-- Página da família: as paradas levam as coordenadas, para o mapa de verdade.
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

grant execute on function public.family_view(text) to anon, authenticated;
