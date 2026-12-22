import { billStatus, billTask, brl as money, fmt, type Bill, type RideWithRsvps } from '@role/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useMemberMap, useRidePeople } from '../lib/queries';
import { Icon } from './Icon';
import { Chevron } from './ui';

export const useBills = (me: string, rideId?: string) => useQuery({ queryKey: ['bills', me, rideId ?? 'todas'], queryFn: () => api.listBills(rideId), enabled: !!me });

export const useRefreshBills = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['bills'] });
};

export type Person = { userId: string; name: string; url: string | null };

/** Quem pode entrar na conta: os membros do clube, ou quem está no rolê entre amigos. */
export function useBillPeople(ride: RideWithRsvps | null | undefined) {
  const club = useMemberMap(ride?.clubId ?? '', !!ride?.clubId);
  const friends = useRidePeople(ride?.id ?? '', !!ride && !ride.clubId);
  const src = ride?.clubId ? (club.data ?? []) : friends.list;
  const list: Person[] = src.map((m) => ({ userId: m.userId, name: m.profile.name, url: m.profile.avatarUrl }));
  const map = new Map(list.map((p) => [p.userId, p]));
  return { list, loading: ride?.clubId ? club.isLoading : friends.isLoading, person: (id: string): Person => map.get(id) ?? { userId: id, name: 'Saiu do grupo', url: null } };
}

// O valor nunca quebra entre o R$ e o número.
const brl = (cents: number) => money(cents).replace(' ', '\u00a0');

const mine = (b: Bill, me: string) => b.shares.find((s) => s.userId === me);

/** O que a conta é para mim, em uma linha. */
const summary = (b: Bill, me: string) => {
  const st = billStatus(b);
  if (b.payerId === me) {
    if (st.done) return 'Todos pagaram';
    return `${st.paid} de ${st.debtors.length} pagaram, ${st.debtors.length - st.paid === 1 ? 'falta' : 'faltam'} ${brl(st.openCents)}`;
  }
  const s = mine(b, me)!;
  return s.status === 'confirmado' ? `Sua parte de ${brl(s.amountCents)} está paga` : s.status === 'informado' ? 'Você pagou, falta confirmar' : `Sua parte: ${brl(s.amountCents)}`;
};

export function BillRow({ bill, me }: { bill: Bill; me: string }) {
  const task = billTask(bill, me);
  const st = billStatus(bill);
  const settled = bill.payerId === me ? st.done : mine(bill, me)?.status === 'confirmado';
  return (
    <Link className="row" to={`/roles/${bill.rideId}/contas/${bill.id}`} style={{ minHeight: 64 }}>
      <span className="icon-tile">
        <Icon name={settled ? 'check' : 'coin'} size={18} color={settled ? 'var(--go)' : undefined} />
      </span>
      <span className="grow stack" style={{ gap: 1, padding: '10px 0' }}>
        <span className="row-title" style={{ fontWeight: 600 }}>{bill.title}</span>
        <span className="row-sub">{summary(bill, me)}</span>
      </span>
      {task && <span className="act" style={{ fontWeight: 600 }}>{task === 'pagar' ? 'Pagar' : 'Confirmar'}</span>}
      <Chevron />
    </Link>
  );
}

/** As contas de um rolê e o botão para rachar outra. */
export function RideBills({ rideId, me }: { rideId: string; me: string }) {
  const bills = useBills(me, rideId).data ?? [];
  return (
    <section aria-label="Contas do rolê" className="card r18">
      <h2 style={{ fontSize: 17, padding: '16px 16px 6px' }}>Contas do rolê</h2>
      {bills.map((b) => (
        <BillRow key={b.id} bill={b} me={me} />
      ))}
      <Link className="row" to={`/roles/${rideId}/contas/nova`} style={{ minHeight: 56, fontWeight: 600 }}>
        <Icon name="plus" size={18} />
        <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
          Rachar uma conta
          {bills.length === 0 && <span className="row-sub" style={{ fontWeight: 400 }}>Você pagou o almoço? Cada um recebe a parte dele com o Pix.</span>}
        </span>
      </Link>
    </section>
  );
}

/** Só aparece quando há algo para eu fazer: pagar a minha parte ou confirmar quem pagou. */
export function PendingBills({ me }: { me: string }) {
  const bills = (useBills(me).data ?? []).filter((b) => billTask(b, me));
  if (!bills.length) return null;
  return (
    <section className="card r16" aria-label="Contas para acertar" style={{ marginTop: 12 }}>
      <h2 style={{ fontSize: 16, padding: '14px 16px 2px' }}>{fmt.plural(bills.length, 'conta para acertar', 'contas para acertar')}</h2>
      {bills.slice(0, 3).map((b) => (
        <BillRow key={b.id} bill={b} me={me} />
      ))}
    </section>
  );
}
