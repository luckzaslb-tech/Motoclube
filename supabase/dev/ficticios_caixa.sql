-- Mensalidade e caixa de exemplo no seu clube (rode depois de ficticios.sql e
-- da migração 20261218000000_mensalidade_caixa.sql). Define R$ 50 com
-- vencimento no dia 10 (se o clube ainda não cobra), marca os pagamentos dos
-- membros fictícios nos últimos meses e lança algumas entradas e saídas.
-- A chave Pix fica em branco: ponha a do clube no app.

do $$
declare
  v_club uuid;
  v_dir uuid;
  v_month text;
  v_back int;
  r record;
  i int;
begin
  select m.club_id into v_club
  from public.memberships m join auth.users u on u.id = m.user_id
  where m.role = 'presidente' and u.email not like '%@ficticio.invalid'
  order by m.joined_at limit 1;
  if v_club is null then raise exception 'Nenhum clube encontrado.'; end if;

  update public.clubs set dues_cents = coalesce(dues_cents, 5000), dues_day = 10 where id = v_club;

  for v_back in 0..3 loop
    v_month := to_char(date_trunc('month', now()) - make_interval(months => v_back), 'YYYY-MM');
    i := 0;
    for r in
      select m.user_id from public.memberships m join auth.users u on u.id = m.user_id
      where m.club_id = v_club and m.status = 'ativo' and u.email like '%@ficticio.invalid'
      order by u.email
    loop
      i := i + 1;
      -- Mês atual: metade confirmada, dois avisaram, o resto em aberto. Mês passado: um atrasado.
      if v_back = 0 and i % 2 = 0 then
        if i in (2, 6) then
          insert into public.dues_payments (club_id, user_id, month, amount_cents, status, informed_at)
          values (v_club, r.user_id, v_month, 5000, 'informado', now()) on conflict do nothing;
        end if;
        continue;
      end if;
      if v_back = 1 and i = 5 then continue; end if;
      insert into public.dues_payments (club_id, user_id, month, amount_cents, status, informed_at, confirmed_at)
      values (v_club, r.user_id, v_month, 5000, 'confirmado', (v_month || '-08')::timestamptz, (v_month || '-08')::timestamptz)
      on conflict do nothing;
    end loop;
  end loop;

  select m.user_id into v_dir from public.memberships m join auth.users u on u.id = m.user_id
  where m.club_id = v_club and m.role = 'diretor' and u.email like '%@ficticio.invalid' order by u.email limit 1;
  if not exists (select 1 from public.cash_entries where club_id = v_club) then
    insert into public.cash_entries (club_id, kind, amount_cents, description, date, created_by) values
      (v_club, 'entrada', 96000, 'Venda de camisetas do clube', current_date - 40, v_dir),
      (v_club, 'saida', 45000, 'Patches bordados (30 un.)', current_date - 33, v_dir),
      (v_club, 'saida', 18000, 'Gasolina do carro de apoio', current_date - 12, v_dir),
      (v_club, 'saida', 32000, 'Churrasco de aniversário do clube', current_date - 5, v_dir);
  end if;
end $$;
