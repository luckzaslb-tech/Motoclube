\set ON_ERROR_STOP 1
grant usage on schema public, auth to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant execute on all functions in schema public, auth to authenticated;
grant execute on function auth.uid() to anon;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001','marcos@x.com','{"full_name":"Marcos Lima"}'),
 ('00000000-0000-0000-0000-000000000002','ju@x.com','{}'),
 ('00000000-0000-0000-0000-000000000003','fora@x.com','{}');
select name from profiles order by id;

-- Marcos cria o clube
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select create_club('Lobos da Serra MC','Petrópolis, RJ','LOBOS7') as club \gset
select create_ride(jsonb_build_object('clubId', :'club', 'title','Estrada Real','startsAt', now() - interval '1 hour','endsAt', now() + interval '8 hours',
  'stops', jsonb_build_array(jsonb_build_object('kind','saida','name','Petrópolis','km',0,'time','7:00'), jsonb_build_object('kind','parada','name','Areal','km',52,'time','8:00'), jsonb_build_object('kind','chegada','name','Tiradentes','km',310,'time','16:00')))) as ride \gset

-- Juliana entra pelo código: fica pendente e não vê nada
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select join_club('lobos7');
select count(*) as rides_vistos_pendente from rides;
select (invite_preview('LOBOS7')->>'memberCount') as membros_na_previa;

-- Marcos aprova
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
update memberships set status='ativo' where user_id='00000000-0000-0000-0000-000000000002';

-- Juliana confirma, faz check-in, gera link da família
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select count(*) as rides_vistos_ativa from rides;
insert into rsvps (ride_id,user_id,status) values (:'ride','00000000-0000-0000-0000-000000000002','vou');
select id as stop from ride_stops where ride_id=:'ride' and position=1 \gset
select (checkin(:'ride', :'stop')).id is not null as checkin_ok;
select kind, place from posts;
select family_link(:'ride') as token \gset
-- Juliana tenta marcar a própria presença (não pode)
\set ON_ERROR_STOP 0
update rsvps set attended=true where user_id='00000000-0000-0000-0000-000000000002';
-- Juliana tenta se promover (não pode: RLS filtra a linha)
update memberships set role='presidente' where user_id='00000000-0000-0000-0000-000000000002';
\set ON_ERROR_STOP 1
select role from memberships where user_id='00000000-0000-0000-0000-000000000002';

-- Quem é de fora não vê nada
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select count(*) as fora_rides from rides; select count(*) as fora_posts from posts; select count(*) as fora_profiles from profiles;

-- Família (anon)
reset role; set role anon; select set_config('request.jwt.claim.sub','',false);
select f->>'riderName' as rider, jsonb_array_length(f->'checkins') as checkins, f->'companions'->>'count' as outros from (select family_view(:'token') f) x;

-- Fim do rolê: km contam
reset role;
update rides set ends_at = now() - interval '1 minute', starts_at = now() - interval '10 hours' where id=:'ride';
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select user_id, km from km_credits order by user_id;
reset role; set role anon;
select family_view(:'token')->>'expired' as expirado;
