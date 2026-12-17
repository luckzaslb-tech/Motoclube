-- Apaga tudo o que supabase/dev/ficticios.sql criou: os membros fictícios
-- (e-mail @ficticio.invalid), os rolês que eles organizaram e, junto, as paradas,
-- presenças, check-ins, posts, curtidas e comentários deles.
-- O seu clube, a sua conta e o que você criou ficam. A capa e a descrição que
-- o script pôs no clube, se estavam vazias, também ficam.

delete from public.cash_entries
where created_by in (select id from auth.users where email like '%@ficticio.invalid');

delete from public.rides
where created_by in (select id from auth.users where email like '%@ficticio.invalid');

delete from auth.users where email like '%@ficticio.invalid';

select
  (select count(*) from auth.users) as contas,
  (select count(*) from public.rides) as roles,
  (select count(*) from public.posts) as posts;
