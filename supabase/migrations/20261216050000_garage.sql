-- Rolê: Minha garagem.
-- Apelido, estilo, cor e plano de manutenção da moto; o diário da moto
-- (abastecimentos, manutenções, gastos) e os documentos com vencimento.
-- Diário e documentos são privados: só o dono lê e escreve.
-- Saúde, consumo, nível e conquistas são calculados no app.

alter table public.motos
  add column nickname text check (char_length(nickname) <= 30),
  add column style text check (style in ('trail', 'bigtrail', 'naked', 'esportiva', 'custom', 'touring', 'scooter')),
  add column color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  -- {"oleo": {"km": 5000, "months": 6}, ...}; o que faltar usa o padrão do app.
  add column plan jsonb;

create table public.moto_entries (
  id uuid primary key default gen_random_uuid(),
  moto_id uuid not null references public.motos (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('abastecimento', 'manutencao', 'gasto')),
  date date not null,
  odometer_km int check (odometer_km >= 0),
  cost_cents int check (cost_cents >= 0),
  liters numeric(6, 2) check (liters > 0),
  full_tank boolean not null default false,
  items text[] not null default '{}' check (items <@ array['oleo', 'corrente', 'relacao', 'pneus', 'freio', 'revisao']),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index moto_entries_user_idx on public.moto_entries (user_id, date desc);
create index moto_entries_moto_idx on public.moto_entries (moto_id);

create table public.moto_docs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  moto_id uuid references public.motos (id) on delete cascade,
  kind text not null check (kind in ('ipva', 'licenciamento', 'seguro', 'cnh', 'outro')),
  title text check (char_length(title) <= 40),
  due_date date not null,
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index moto_docs_user_idx on public.moto_docs (user_id, due_date);

alter table public.moto_entries enable row level security;
alter table public.moto_docs enable row level security;

-- Só o dono, e só com motos dele.
create policy moto_entries_own on public.moto_entries for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from motos m where m.id = moto_id and m.user_id = auth.uid()));
create policy moto_docs_own on public.moto_docs for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (moto_id is null or exists (select 1 from motos m where m.id = moto_id and m.user_id = auth.uid())));

-- Registro com odômetro maior que o da moto atualiza a moto.
create function public.moto_entries_odometer() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.odometer_km is not null then
    update motos set odometer_km = new.odometer_km
    where id = new.moto_id and user_id = new.user_id and (odometer_km is null or odometer_km < new.odometer_km);
  end if;
  return new;
end;
$$;
create trigger moto_entries_odometer after insert or update of odometer_km on public.moto_entries
  for each row execute function public.moto_entries_odometer();

-- As duas funções rodam com as permissões de quem chama (RLS de motos vale):
-- cada piloto só mexe nas próprias motos.

create function public.set_primary_moto(p_moto uuid) returns void
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from motos where id = p_moto and user_id = auth.uid()) then
    raise exception 'Moto não encontrada.';
  end if;
  update motos set is_primary = (id = p_moto) where user_id = auth.uid();
end;
$$;

create function public.delete_moto(p_moto uuid) returns void
language plpgsql set search_path = public as $$
declare
  was_primary boolean;
begin
  delete from motos where id = p_moto and user_id = auth.uid() returning is_primary into was_primary;
  if not found then
    raise exception 'Moto não encontrada.';
  end if;
  if was_primary then
    update motos set is_primary = true
    where id = (select id from motos where user_id = auth.uid() order by created_at limit 1);
  end if;
end;
$$;

revoke execute on function public.set_primary_moto(uuid) from public, anon;
revoke execute on function public.delete_moto(uuid) from public, anon;
grant execute on function public.set_primary_moto(uuid) to authenticated;
grant execute on function public.delete_moto(uuid) to authenticated;
