-- Avisos por push e check-in sem sinal (migração 20261220000000).
-- Rode depois do stub e de todas as migrações, num banco só de teste.
-- Cada bloco mostra quem recebeu o aviso; os "do" falham se o banco deixar passar o que não devia.
grant usage on schema public, auth to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant execute on all functions in schema public, auth to authenticated;
grant execute on function auth.uid() to anon;
revoke all on push_outbox from anon, authenticated;
revoke execute on function claim_push_outbox(int), enqueue_ride_reminders(), enqueue_push(uuid[],text,text,text,text,text) from authenticated;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001','marcos@x.com','{"full_name":"Marcos Lima"}'),
 ('00000000-0000-0000-0000-000000000002','ju@x.com','{"full_name":"Juliana"}'),
 ('00000000-0000-0000-0000-000000000003','pedro@x.com','{"full_name":"Pedro"}');
-- todos têm aparelho; Pedro desliga avisos de rolê
insert into push_subscriptions (user_id, endpoint, p256dh, auth) values
 ('00000000-0000-0000-0000-000000000001','e1','k','a'),('00000000-0000-0000-0000-000000000002','e2','k','a'),('00000000-0000-0000-0000-000000000003','e3','k','a');
insert into notify_prefs (user_id, rides) values ('00000000-0000-0000-0000-000000000003', false);
create table t (k text primary key, v text);
grant all on t to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
insert into t select 'club', create_club('Lobos da Serra MC','Petrópolis','LOBOS7')::text;
update clubs set approve_joins = true;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select join_club('lobos7');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select join_club('lobos7');
reset role;
select 'A pedidos -> marcos' as caso, user_id, title from push_outbox order by id;
delete from push_outbox;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select approve_member((select v from t where k='club')::uuid, '00000000-0000-0000-0000-000000000002');
select approve_member((select v from t where k='club')::uuid, '00000000-0000-0000-0000-000000000003');
reset role;
select 'B aprovados' as caso, user_id, title from push_outbox order by id;
delete from push_outbox;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
insert into t select 'ride', create_ride(jsonb_build_object('clubId', (select v from t where k='club'), 'title','Estrada Real','startsAt', now() + interval '5 hours','endsAt', now() + interval '12 hours',
  'stops', jsonb_build_array(jsonb_build_object('kind','saida','name','Petrópolis','km',0,'time','7:00'), jsonb_build_object('kind','chegada','name','Tiradentes','km',310,'time','16:00'))))::text;
reset role;
select 'C rolê novo: só juliana (pedro desligou, marcos criou)' as caso, user_id, title, body from push_outbox order by id;
delete from push_outbox;

-- juliana diz não vou; remarcar não avisa ela
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
insert into rsvps (ride_id,user_id,status) values ((select v from t where k='ride')::uuid,'00000000-0000-0000-0000-000000000002','nao');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
update rides set starts_at = starts_at + interval '1 hour' where id = (select v from t where k='ride')::uuid;
reset role;
select 'D remarcado: ninguém' as caso, count(*) from push_outbox;

-- juliana muda pra vou, lembrete; antes, fazemos o rolê parecer criado há tempo e saindo em 1h
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
update rsvps set status='vou' where user_id='00000000-0000-0000-0000-000000000002';
update rides set created_at = now() - interval '1 day', starts_at = now() + interval '1 hour';
delete from push_outbox;
select 'E reminders' as caso, enqueue_ride_reminders() as n, enqueue_ride_reminders() as n2;
select 'E lembrete' as caso, user_id, title, body from push_outbox order by id;
select 'F claim' as caso, count(*) from claim_push_outbox(10);
select 'F claim de novo (vazio)' as caso, count(*) from claim_push_outbox(10);
delete from push_outbox;

-- mensalidade
update clubs set dues_cents = 5000;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select inform_dues((select v from t where k='club')::uuid, '2026-12');
reset role;
select 'G pagou -> marcos' as caso, user_id, title, body from push_outbox order by id;

-- check-in: rolê ao vivo agora
update rides set starts_at = now() - interval '3 hours', ends_at = now() - interval '10 minutes';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select 'H checkin atrasado (feito há 1h, rolê já acabou)' as caso, (checkin((select v from t where k='ride')::uuid, (select id from ride_stops where position=0), now() - interval '1 hour')).at < now() - interval '50 minutes' as ok;
do $$ begin
  perform checkin((select v from t where k='ride')::uuid, (select id from ride_stops where position=1), null);
  raise exception 'devia falhar 1';
exception when others then
  if sqlerrm like 'devia falhar%' then raise; end if;
  raise notice 'I sem hora depois do fim: recusado (%).', sqlerrm;
end $$;
do $$ begin
  perform checkin((select v from t where k='ride')::uuid, (select id from ride_stops where position=1), now() - interval '7 hours');
  raise exception 'devia falhar 3';
exception when others then
  if sqlerrm like 'devia falhar%' then raise; end if;
  raise notice 'J hora antes do rolê: recusado (%).', sqlerrm;
end $$;
select 'K post com a hora do check-in' as caso, kind, created_at < now() - interval '50 minutes' as ok from posts;
do $$ begin
  perform 1 from push_outbox;
  raise exception 'devia falhar 5';
exception when others then
  if sqlerrm like 'devia falhar%' then raise; end if;
  raise notice 'L fila bloqueada para authenticated (%).', sqlerrm;
end $$;
do $$ begin
  perform claim_push_outbox(1);
  raise exception 'devia falhar 7';
exception when others then
  if sqlerrm like 'devia falhar%' then raise; end if;
  raise notice 'M claim bloqueado (%).', sqlerrm;
end $$;
