-- Rachar a conta (migração 20261223000000). Rode depois do stub e de todas as
-- migrações, num banco só de teste. Qualquer "FALHOU" para a execução.
\set ON_ERROR_STOP on
grant usage on schema public, auth to anon, authenticated;
grant select on profiles, rides, rsvps, memberships to authenticated;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001','a@x.com','{"full_name":"Marcos Lima"}'),
 ('00000000-0000-0000-0000-000000000002','b@x.com','{"full_name":"Juliana"}'),
 ('00000000-0000-0000-0000-000000000003','c@x.com','{"full_name":"Pedro"}'),
 ('00000000-0000-0000-0000-000000000004','d@x.com','{"full_name":"De Fora"}');
insert into push_subscriptions (user_id, endpoint, p256dh, auth)
  select id, 'e' || right(id::text, 1), 'k', 'a' from auth.users;
-- Rolê entre amigos: Marcos organizou; Juliana e Pedro estão nele.
insert into rides (id, club_id, title, starts_at, ends_at, created_by)
  values ('10000000-0000-0000-0000-000000000001', null, 'Lumiar', now() - interval '5 h', now() - interval '1 h', '00000000-0000-0000-0000-000000000001');
insert into rsvps (ride_id, user_id, status) select '10000000-0000-0000-0000-000000000001', id, 'vou' from auth.users where right(id::text, 1) in ('1', '2', '3');
delete from push_outbox;
create table t (k text primary key, v uuid);
grant all on t to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
insert into t select 'conta', create_bill('{"rideId":"10000000-0000-0000-0000-000000000001","title":"Almoço","pixKey":"a@x.com","shares":[{"userId":"00000000-0000-0000-0000-000000000001","people":1,"amountCents":7000},{"userId":"00000000-0000-0000-0000-000000000002","people":2,"amountCents":14005}]}');
do $$ begin
  perform create_bill('{"rideId":"10000000-0000-0000-0000-000000000001","title":"Golpe","shares":[{"userId":"00000000-0000-0000-0000-000000000004","people":1,"amountCents":100}]}');
  raise exception 'FALHOU: aceitou gente de fora';
exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end $$;
do $$ begin
  insert into bill_shares (bill_id, user_id, amount_cents) select v, '00000000-0000-0000-0000-000000000003', 1 from t;
  raise exception 'FALHOU: gravou direto na tabela';
exception when insufficient_privilege then null; end $$;

-- Pedro está no rolê, mas não na conta: não vê nada.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ begin
  if (select count(*) from bills) + (select count(*) from bill_shares) > 0 then raise exception 'FALHOU: Pedro viu a conta'; end if;
end $$;

-- Juliana vê, avisa que pagou e não consegue confirmar nem apagar.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ begin
  if (select total_cents from bills) is distinct from 21005 then raise exception 'FALHOU: total'; end if;
  perform inform_bill((select v from t), true);
  delete from bills;
  if (select count(*) from bills) <> 1 then raise exception 'FALHOU: apagou conta dos outros'; end if;
  begin
    perform set_bill_paid((select v from t), '00000000-0000-0000-0000-000000000002', true);
    raise exception 'FALHOU: confirmou a própria parte';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ begin
  if remind_bill((select v from t)) <> 0 then raise exception 'FALHOU: lembrou quem já avisou'; end if;
  perform set_bill_paid((select v from t), '00000000-0000-0000-0000-000000000002', false);
  if remind_bill((select v from t)) <> 1 then raise exception 'FALHOU: não lembrou'; end if;
  begin
    perform remind_bill((select v from t));
    raise exception 'FALHOU: lembrou duas vezes seguidas';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  perform set_bill_paid((select v from t), '00000000-0000-0000-0000-000000000002', true);
end $$;
reset role;
-- Esperado: Juliana 2 (parte "R$ 140,05" e lembrete), Marcos 1 ("Juliana pagou").
select user_id, title, body, url from push_outbox order by id;
