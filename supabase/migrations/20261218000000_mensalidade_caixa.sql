-- Mensalidade e caixa do clube. O app só registra: o dinheiro passa pelo Pix
-- do clube. Rode depois de 20261217000000_membros_e_correcoes.sql.

alter table public.clubs
  add column if not exists dues_cents int check (dues_cents is null or dues_cents between 1 and 10000000),
  add column if not exists dues_day int not null default 10 check (dues_day between 1 and 28),
  add column if not exists pix_key text check (char_length(pix_key) <= 140);

-- Uma linha por pessoa por mês ("YYYY-MM"). O membro informa; a diretoria confirma.
create table if not exists public.dues_payments (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount_cents int not null check (amount_cents between 0 and 10000000),
  status text not null check (status in ('informado', 'confirmado')),
  informed_at timestamptz,
  confirmed_at timestamptz,
  confirmed_by uuid references public.profiles (id) on delete set null,
  primary key (club_id, user_id, month)
);
create index if not exists dues_month_idx on public.dues_payments (club_id, month);

-- Entradas e saídas fora as mensalidades (camisetas, patches, gasolina do apoio...).
create table if not exists public.cash_entries (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  kind text not null check (kind in ('entrada', 'saida')),
  amount_cents int not null check (amount_cents between 1 and 10000000),
  description text not null check (char_length(description) between 2 and 120),
  date date not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists cash_club_idx on public.cash_entries (club_id, date desc);

alter table public.dues_payments enable row level security;
alter table public.cash_entries enable row level security;

-- Quem pagou: a pessoa vê o dela; a diretoria vê de todos.
drop policy if exists dues_select on public.dues_payments;
create policy dues_select on public.dues_payments for select using (
  (user_id = auth.uid() and public.is_member(club_id)) or public.is_director(club_id)
);
-- Lançamentos do caixa: todo membro vê (transparência); só a diretoria lança e apaga.
drop policy if exists cash_select on public.cash_entries;
drop policy if exists cash_insert on public.cash_entries;
drop policy if exists cash_delete on public.cash_entries;
create policy cash_select on public.cash_entries for select using (public.is_member(club_id));
create policy cash_insert on public.cash_entries for insert with check (public.is_director(club_id) and created_by = auth.uid());
create policy cash_delete on public.cash_entries for delete using (public.is_director(club_id));

grant select on public.dues_payments to authenticated;
grant select, insert, delete on public.cash_entries to authenticated;

-- O membro avisa que pagou o mês (com o valor atual da mensalidade).
create or replace function public.inform_dues(p_club uuid, p_month text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_amount int;
begin
  if not public.is_member(p_club) then raise exception 'Só membros do clube podem fazer isso.'; end if;
  select dues_cents into v_amount from clubs where id = p_club;
  if v_amount is null then raise exception 'O clube ainda não definiu a mensalidade.'; end if;
  insert into dues_payments (club_id, user_id, month, amount_cents, status, informed_at)
  values (p_club, auth.uid(), p_month, v_amount, 'informado', now())
  on conflict (club_id, user_id, month) do nothing;
end $$;

-- A diretoria marca (ou desmarca) o mês de alguém como pago.
create or replace function public.set_dues_paid(p_club uuid, p_user uuid, p_month text, p_paid boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_amount int;
begin
  if not public.is_director(p_club) then raise exception 'Só diretores podem fazer isso.'; end if;
  if not exists (select 1 from memberships where club_id = p_club and user_id = p_user and status = 'ativo') then
    raise exception 'Membro não encontrado.';
  end if;
  if not p_paid then
    delete from dues_payments where club_id = p_club and user_id = p_user and month = p_month;
    return;
  end if;
  select coalesce(
    (select amount_cents from dues_payments where club_id = p_club and user_id = p_user and month = p_month),
    (select dues_cents from clubs where id = p_club)
  ) into v_amount;
  if v_amount is null then raise exception 'Defina o valor da mensalidade primeiro.'; end if;
  insert into dues_payments (club_id, user_id, month, amount_cents, status, confirmed_at, confirmed_by)
  values (p_club, p_user, p_month, v_amount, 'confirmado', now(), auth.uid())
  on conflict (club_id, user_id, month) do update
    set status = 'confirmado', confirmed_at = now(), confirmed_by = auth.uid();
end $$;

-- Saldo do caixa para qualquer membro, sem mostrar quem pagou.
create or replace function public.club_cash(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_dues bigint;
  v_in bigint;
  v_out bigint;
begin
  if not public.is_member(p_club) then raise exception 'Só membros do clube podem fazer isso.'; end if;
  select coalesce(sum(amount_cents), 0) into v_dues from dues_payments where club_id = p_club and status = 'confirmado';
  select coalesce(sum(amount_cents) filter (where kind = 'entrada'), 0), coalesce(sum(amount_cents) filter (where kind = 'saida'), 0)
    into v_in, v_out from cash_entries where club_id = p_club;
  return jsonb_build_object('dues', v_dues, 'in', v_in, 'out', v_out, 'balance', v_dues + v_in - v_out);
end $$;

revoke execute on function public.inform_dues(uuid, text) from public, anon;
grant execute on function public.inform_dues(uuid, text) to authenticated;
revoke execute on function public.set_dues_paid(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.set_dues_paid(uuid, uuid, text, boolean) to authenticated;
revoke execute on function public.club_cash(uuid) from public, anon;
grant execute on function public.club_cash(uuid) to authenticated;
