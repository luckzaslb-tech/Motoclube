-- Rachar a conta do rolê: quem pagou divide, cada um paga direto por Pix e o app
-- só registra. Rode depois de 20261221000000_ficha_relatorios_amigos.sql.
--
-- Só quem está na conta (pagou ou divide) enxerga valores e chave Pix; nem a
-- diretoria vê as contas dos outros. Tudo é gravado pelas funções abaixo.
begin;

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  payer_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 40),
  pix_key text check (char_length(pix_key) <= 77),
  total_cents bigint not null check (total_cents > 0),
  reminded_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists bills_ride_idx on public.bills (ride_id);
create index if not exists bills_payer_idx on public.bills (payer_id);

create table if not exists public.bill_shares (
  bill_id uuid not null references public.bills (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  people int not null default 1 check (people between 1 and 20),
  amount_cents int not null check (amount_cents between 1 and 10000000),
  status text not null default 'aberto' check (status in ('aberto', 'informado', 'confirmado')),
  updated_at timestamptz not null default now(),
  primary key (bill_id, user_id)
);
create index if not exists bill_shares_user_idx on public.bill_shares (user_id);

alter table public.bills enable row level security;
alter table public.bill_shares enable row level security;

-- security definer: as duas tabelas se consultam sem uma política chamar a outra.
create or replace function public.in_bill(p_bill uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from bills b where b.id = p_bill and b.payer_id = auth.uid())
      or exists (select 1 from bill_shares s where s.bill_id = p_bill and s.user_id = auth.uid())
$$;
revoke execute on function public.in_bill(uuid) from public, anon;
grant execute on function public.in_bill(uuid) to authenticated;

drop policy if exists bills_select on public.bills;
create policy bills_select on public.bills for select to authenticated using (public.in_bill(id));
drop policy if exists bills_delete on public.bills;
create policy bills_delete on public.bills for delete to authenticated using (payer_id = auth.uid());
drop policy if exists bill_shares_select on public.bill_shares;
create policy bill_shares_select on public.bill_shares for select to authenticated using (public.in_bill(bill_id));

revoke all on public.bills, public.bill_shares from anon, authenticated;
grant select, delete on public.bills to authenticated;
grant select on public.bill_shares to authenticated;

-- Avisos das contas: tipo próprio, que cada pessoa desliga em Perfil → Ajustes.
alter table public.notify_prefs add column if not exists bills boolean not null default true;

create or replace function public.enqueue_push(p_users uuid[], p_kind text, p_title text, p_body text, p_url text, p_tag text)
returns void
language sql security definer set search_path = public as $$
  insert into push_outbox (user_id, title, body, url, tag)
  select u, left(p_title, 120), left(coalesce(p_body, ''), 240), coalesce(p_url, '/'), p_tag
  from (select distinct unnest(p_users) as u) x
  where u is not null
    and u is distinct from auth.uid()
    and exists (select 1 from push_subscriptions s where s.user_id = u)
    and coalesce((
      select case p_kind when 'rides' then n.rides when 'club' then n.club when 'bills' then n.bills else true end
      from notify_prefs n where n.user_id = u
    ), true);
$$;
revoke execute on function public.enqueue_push(uuid[], text, text, text, text, text) from public, anon, authenticated;

create or replace function public.br_money(p_cents bigint) returns text
language sql immutable set search_path = public as $$
  select 'R$ ' || (p_cents / 100)::text || ',' || lpad((p_cents % 100)::text, 2, '0')
$$;

create or replace function public.first_name(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(split_part((select name from profiles where id = p_user), ' ', 1), ''), 'Alguém')
$$;
revoke execute on function public.first_name(uuid) from public, anon, authenticated;

-- Cria a conta. Quem chama é quem pagou: a parte dele já nasce confirmada.
create or replace function public.create_bill(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_ride rides;
  v_bill uuid;
  s record;
begin
  select * into v_ride from rides where id = (p->>'rideId')::uuid;
  if v_me is null or not found or not can_see_ride(v_ride.id) then raise exception 'Rolê não encontrado.'; end if;
  if jsonb_typeof(p->'shares') is distinct from 'array' or jsonb_array_length(p->'shares') not between 1 and 200 then
    raise exception 'Escolha quem divide a conta.';
  end if;
  if not exists (select 1 from jsonb_array_elements(p->'shares') x where (x->>'userId')::uuid <> v_me) then
    raise exception 'Escolha pelo menos mais uma pessoa.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p->'shares') x
    where (x->>'userId')::uuid <> v_ride.created_by
      and not exists (select 1 from rsvps v where v.ride_id = v_ride.id and v.user_id = (x->>'userId')::uuid)
      and not exists (select 1 from memberships m where m.club_id = v_ride.club_id and m.user_id = (x->>'userId')::uuid and m.status = 'ativo')
  ) then
    raise exception 'Tem gente na conta que não é deste rolê.';
  end if;

  insert into bills (ride_id, payer_id, title, pix_key, total_cents)
  values (v_ride.id, v_me, trim(p->>'title'), nullif(trim(p->>'pixKey'), ''),
    (select sum((x->>'amountCents')::bigint) from jsonb_array_elements(p->'shares') x))
  returning id into v_bill;

  insert into bill_shares (bill_id, user_id, people, amount_cents, status)
  select v_bill, (x->>'userId')::uuid, (x->>'people')::int, (x->>'amountCents')::int,
    case when (x->>'userId')::uuid = v_me then 'confirmado' else 'aberto' end
  from jsonb_array_elements(p->'shares') x;

  for s in select user_id, amount_cents from bill_shares where bill_id = v_bill and user_id <> v_me loop
    perform enqueue_push(array[s.user_id], 'bills',
      trim(p->>'title') || ': sua parte é ' || br_money(s.amount_cents),
      first_name(v_me) || ' pagou a conta. Toque para copiar o Pix.',
      '/roles/' || v_ride.id || '/contas/' || v_bill, 'conta-' || v_bill);
  end loop;
  return v_bill;
end $$;

-- "Já paguei", ou desfazer enquanto quem recebe não confirmou.
create or replace function public.inform_bill(p_bill uuid, p_paid boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_bill bills;
  v_old text;
begin
  select status into v_old from bill_shares where bill_id = p_bill and user_id = auth.uid() for update;
  if not found then raise exception 'Você não está nesta conta.'; end if;
  if v_old = 'confirmado' then return; end if;
  update bill_shares set status = case when p_paid then 'informado' else 'aberto' end, updated_at = now()
  where bill_id = p_bill and user_id = auth.uid();
  if p_paid and v_old = 'aberto' then
    select * into v_bill from bills where id = p_bill;
    perform enqueue_push(array[v_bill.payer_id], 'bills',
      first_name(auth.uid()) || ' pagou: ' || v_bill.title,
      'Confira o Pix e confirme.',
      '/roles/' || v_bill.ride_id || '/contas/' || v_bill.id, 'conta-' || v_bill.id || '-' || auth.uid());
  end if;
end $$;

-- Quem recebe confirma (ou desmarca) a parte de alguém.
create or replace function public.set_bill_paid(p_bill uuid, p_user uuid, p_paid boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from bills where id = p_bill and payer_id = auth.uid()) then
    raise exception 'Só quem pagou a conta pode fazer isso.';
  end if;
  update bill_shares set status = case when p_paid then 'confirmado' else 'aberto' end, updated_at = now()
  where bill_id = p_bill and user_id = p_user and user_id <> auth.uid();
  if not found then raise exception 'Pessoa não encontrada nesta conta.'; end if;
end $$;

-- Lembra quem ainda não pagou, no máximo a cada 12 h.
create or replace function public.remind_bill(p_bill uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_bill bills;
  s record;
  n int := 0;
begin
  select * into v_bill from bills where id = p_bill and payer_id = auth.uid() for update;
  if not found then raise exception 'Só quem pagou a conta pode fazer isso.'; end if;
  if v_bill.reminded_at > now() - interval '12 hours' then
    raise exception 'Você já lembrou o pessoal hoje. Espere um pouco para mandar outro aviso.';
  end if;
  for s in select user_id, amount_cents from bill_shares where bill_id = p_bill and status = 'aberto' loop
    perform enqueue_push(array[s.user_id], 'bills',
      'Falta sua parte: ' || v_bill.title,
      br_money(s.amount_cents) || ' para ' || first_name(auth.uid()) || '. Toque para copiar o Pix.',
      '/roles/' || v_bill.ride_id || '/contas/' || v_bill.id, 'conta-' || v_bill.id);
    n := n + 1;
  end loop;
  if n > 0 then update bills set reminded_at = now() where id = p_bill; end if;
  return n;
end $$;

revoke execute on function public.create_bill(jsonb) from public, anon;
revoke execute on function public.inform_bill(uuid, boolean) from public, anon;
revoke execute on function public.set_bill_paid(uuid, uuid, boolean) from public, anon;
revoke execute on function public.remind_bill(uuid) from public, anon;
grant execute on function public.create_bill(jsonb) to authenticated;
grant execute on function public.inform_bill(uuid, boolean) to authenticated;
grant execute on function public.set_bill_paid(uuid, uuid, boolean) to authenticated;
grant execute on function public.remind_bill(uuid) to authenticated;

commit;
