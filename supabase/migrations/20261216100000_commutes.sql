-- Trajeto fixo (casa-trabalho). Privado do piloto e fora de qualquer ranking:
-- não gera km_credits; só soma no odômetro da moto quando a pessoa confirma.

create table public.commutes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  moto_id uuid not null references public.motos (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  km_per_day integer not null check (km_per_day between 1 and 2000),
  days smallint[] not null check (cardinality(days) between 1 and 7 and days <@ array[0,1,2,3,4,5,6]::smallint[]),
  remind_at time not null default '18:30',
  active boolean not null default true,
  starts_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index commutes_user_idx on public.commutes (user_id);

create table public.commute_logs (
  id uuid primary key default gen_random_uuid(),
  commute_id uuid not null references public.commutes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  done boolean not null,
  -- O que foi somado ao odômetro, para desfazer certo se a resposta mudar.
  km integer not null default 0 check (km >= 0),
  created_at timestamptz not null default now(),
  unique (commute_id, date)
);
create index commute_logs_user_idx on public.commute_logs (user_id, date desc);

alter table public.commutes enable row level security;
alter table public.commute_logs enable row level security;

create policy commutes_owner on public.commutes
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.motos m where m.id = moto_id and m.user_id = auth.uid())
  );

-- Logs só mudam pela função answer_commute; o dono só lê.
create policy commute_logs_owner_read on public.commute_logs
  for select to authenticated
  using (user_id = auth.uid());

-- Grava a resposta do dia e acerta o odômetro da moto na mesma transação.
create or replace function public.answer_commute(p_commute uuid, p_date date, p_done boolean)
returns public.commute_logs
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.commutes;
  prev integer := 0;
  add_km integer;
  result public.commute_logs;
begin
  select * into c from public.commutes where id = p_commute and user_id = auth.uid();
  if not found then
    raise exception 'Trajeto não encontrado' using errcode = 'P0002';
  end if;
  if p_date > current_date or p_date < c.starts_on then
    raise exception 'Data fora do trajeto' using errcode = '22023';
  end if;

  select km into prev from public.commute_logs where commute_id = p_commute and date = p_date for update;
  prev := coalesce(prev, 0);
  add_km := case when p_done then c.km_per_day else 0 end;

  update public.motos
     set odometer_km = greatest(0, odometer_km - prev + add_km)
   where id = c.moto_id and user_id = auth.uid() and odometer_km is not null;

  insert into public.commute_logs (commute_id, user_id, date, done, km)
  values (p_commute, auth.uid(), p_date, p_done, add_km)
  on conflict (commute_id, date) do update set done = excluded.done, km = excluded.km
  returning * into result;

  return result;
end;
$$;

revoke all on function public.answer_commute(uuid, date, boolean) from public;
grant execute on function public.answer_commute(uuid, date, boolean) to authenticated;
