-- Trajetos com mapa: os lugares da ida, volta, hora de sair e tempo de estrada.
-- Também permite trajeto sem dia fixo (academia, casa da mãe), que a pessoa marca quando roda.
-- Os lugares podem ser a casa e o trabalho da pessoa: continuam privados pela
-- política commutes_owner (só o dono lê e escreve).

begin;

alter table public.commutes
  add column if not exists stops jsonb not null default '[]'::jsonb,
  add column if not exists round_trip boolean not null default true,
  add column if not exists depart_at time,
  add column if not exists minutes integer;

alter table public.commutes
  drop constraint if exists commutes_stops_check,
  drop constraint if exists commutes_minutes_check,
  drop constraint if exists commutes_days_check;

alter table public.commutes
  add constraint commutes_stops_check check (jsonb_typeof(stops) = 'array' and jsonb_array_length(stops) <= 8),
  add constraint commutes_minutes_check check (minutes is null or minutes between 0 and 6000),
  add constraint commutes_days_check check (cardinality(days) <= 7 and days <@ array[0,1,2,3,4,5,6]::smallint[]);

commit;
