import { billStatus, brl, fmt, pixCode, pixText, type BillShare } from '@role/core';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useBillPeople, useBills, useRefreshBills } from '../components/Bills';
import { Icon } from '../components/Icon';
import { Placa } from '../components/Placa';
import { ActionSheet, ConfirmSheet } from '../components/Sheets';
import { Avatar, BackLink, ErrorNote, NavBar, Skeleton, useToast } from '../components/ui';
import { api } from '../lib/api';
import { useProfile, useRide } from '../lib/queries';
import { useMe } from '../lib/session';
import { copy } from '../lib/share';

/** Uma conta do rolê: quem deve paga por aqui, quem pagou confirma. */
export function Conta() {
  const { id = '', billId = '' } = useParams();
  const { me } = useMe();
  const nav = useNavigate();
  const ride = useRide(id);
  const bills = useBills(me, id);
  const people = useBillPeople(ride.data);
  const refresh = useRefreshBills();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [undo, setUndo] = useState<BillShare | null>(null);
  const [deleting, setDeleting] = useState(false);
  const b = bills.data?.find((x) => x.id === billId);
  const payer = useProfile(b?.payerId ?? me);

  const top = <NavBar solid title="Conta" left={<BackLink to={`/roles/${id}`} label="Rolê" />} />;
  if (bills.isLoading || ride.isLoading || people.loading) return <div className="page no-tabs">{top}<Skeleton inset rows={4} /></div>;
  if (!b) {
    return (
      <div className="page no-tabs">
        {top}
        <div className="empty">
          <strong>{bills.isError ? 'Não deu para abrir a conta' : 'Conta não encontrada'}</strong>
          {bills.isError ? 'Confira a internet e tente de novo.' : 'Quem criou pode ter apagado, ou você não está nela.'}
        </div>
      </div>
    );
  }

  const st = billStatus(b);
  const iPaid = b.payerId === me;
  const mine = b.shares.find((s) => s.userId === me);
  const payerPerson = people.person(b.payerId);
  const payerName = fmt.firstName(payerPerson.name);
  const act = async (fn: () => Promise<unknown>, msg?: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
      if (msg) toast.show(msg);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const copied = async (text: string, msg: string) => toast.show((await copy(text)) ? msg : 'Não deu para copiar. Segure a chave para copiar.');
  // Quem recebe vê primeiro o que espera por ele.
  const order = { informado: 0, aberto: 1, confirmado: 2 };
  const rows = [...b.shares].sort((x, y) => (iPaid ? 0 : Number(y.userId === me) - Number(x.userId === me)) || order[x.status] - order[y.status] || people.person(x.userId).name.localeCompare(people.person(y.userId).name));

  return (
    <div className="page no-tabs">
      {top}
      {toast.node}
      <div className="enter pad stack gap-12" style={{ paddingTop: 12 }}>
        <Placa
          label={`${b.title}: ${brl(b.totalCents)}`}
          rows={[
            { name: b.title, km: iPaid || !mine ? null : brl(b.totalCents) },
            iPaid || !mine ? { name: 'Total', km: brl(b.totalCents) } : { name: 'Sua parte', km: brl(mine.amountCents) }
          ]}
          foot={
            <>
              <span>{st.done ? 'Todos pagaram' : `${st.paid} de ${st.debtors.length} pagaram`}</span>
              {!st.done && <span>{iPaid ? `Falta receber ${brl(st.openCents)}` : `Pago por ${payerName}`}</span>}
            </>
          }
        />

        {!iPaid && mine?.status === 'aberto' && (
          <section className="card r18 p16 stack gap-12" aria-label="Pagar sua parte">
            <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Avatar name={payerPerson.name} url={payerPerson.url} size={44} />
              <span className="stack" style={{ gap: 1 }}>
                <span style={{ fontSize: 17, fontWeight: 600 }}>Pagar {brl(mine.amountCents)} para {payerName}</span>
                <span className="muted" style={{ fontSize: 14, overflowWrap: 'anywhere' }}>{b.pixKey ? `Pix ${pixText(b.pixKey)}` : 'Sem chave Pix: combine com quem pagou.'}</span>
              </span>
            </span>
            {b.pixKey && (
              <>
                <button className="btn lg" onClick={() => void copied(pixCode({ key: b.pixKey!, name: payerPerson.name, city: payer.data?.city, amountCents: mine.amountCents }), 'Pix copiado. Cole no app do banco')}>
                  Copiar Pix de {brl(mine.amountCents)}
                </button>
                <p className="muted" style={{ fontSize: 14, margin: 0 }}>No app do banco, escolha Pix copia e cola. Confira o nome de {payerName} antes de pagar.</p>
                <button className="link-btn tap" onClick={() => void copied(b.pixKey!, 'Chave copiada')}>Copiar só a chave</button>
              </>
            )}
            <button className={`btn lg ${b.pixKey ? 'fill' : ''}`} disabled={busy} onClick={() => void act(() => api.informBillPaid(b.id, true), `${payerName} vai confirmar`)}>Já paguei</button>
          </section>
        )}
        {!iPaid && mine && mine.status !== 'aberto' && (
          <section className="card r18 ready" style={{ margin: 0 }} role="status">
            <Icon name={mine.status === 'confirmado' ? 'check' : 'clock'} size={22} color={mine.status === 'confirmado' ? 'var(--go)' : 'var(--maybe)'} />
            <span className="grow">
              <b>{mine.status === 'confirmado' ? 'Sua parte está paga' : 'Você avisou que pagou'}</b>
              {mine.status === 'confirmado' ? `${payerName} confirmou.` : `Falta ${payerName} confirmar.`}
            </span>
            {mine.status === 'informado' && <button className="link-btn tap" disabled={busy} onClick={() => void act(() => api.informBillPaid(b.id, false))}>Desfazer</button>}
          </section>
        )}

        {iPaid && st.waiting.length > 0 && (
          <button className="btn lg" disabled={busy} onClick={() => void act(async () => {
            const n = await api.remindBill(b.id);
            toast.show(api.mode === 'demo' ? 'No demo o aviso não sai do aparelho' : `Aviso enviado para ${fmt.plural(n, 'pessoa', 'pessoas')}`);
          })}>
            <Icon name="bell" size={18} />
            Lembrar quem falta ({st.waiting.length})
          </button>
        )}
        <ErrorNote error={error} />

        <section className="card r18" aria-label="Quem divide">
          <h2 style={{ fontSize: 17, padding: '16px 16px 6px' }}>Quem divide</h2>
          {rows.map((s) => {
            const p = people.person(s.userId);
            const paidBill = s.userId === b.payerId;
            return (
              <div key={s.userId} className="row" style={{ minHeight: 60 }}>
                <Avatar name={p.name} url={p.url} size={34} />
                <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                  <span className="row-title">{s.userId === me ? 'Você' : p.name}</span>
                  <span className="row-sub">{brl(s.amountCents)}{s.people > 1 ? `, ${s.people} pessoas` : ''}</span>
                </span>
                {paidBill ? (
                  <span className="row-sub">Pagou a conta</span>
                ) : s.status === 'confirmado' ? (
                  iPaid ? (
                    <button className="link-btn tap" style={{ color: 'var(--go)' }} aria-label={`${p.name}: pago. Tocar para desmarcar`} onClick={() => setUndo(s)}><Icon name="check" size={16} /> Pago</button>
                  ) : (
                    <span style={{ display: 'flex', gap: 4, alignItems: 'center', color: 'var(--go)', fontWeight: 600, fontSize: 15 }}><Icon name="check" size={16} />Pago</span>
                  )
                ) : iPaid ? (
                  <button className={s.status === 'informado' ? 'btn sm' : 'link-btn tap'} disabled={busy} aria-label={`${s.status === 'informado' ? 'Confirmar' : 'Marcar pago'}: ${p.name}`} onClick={() => void act(() => api.setBillPaid(b.id, s.userId, true), `${fmt.firstName(p.name)} pagou`)}>
                    {s.status === 'informado' ? 'Confirmar' : 'Marcar pago'}
                  </button>
                ) : (
                  <span className="row-sub">{s.status === 'informado' ? 'Falta confirmar' : 'Falta pagar'}</span>
                )}
              </div>
            );
          })}
        </section>

        {iPaid && !b.pixKey && <p className="footnote" style={{ margin: 0 }}>Esta conta está sem chave Pix. Passe a sua para o grupo ou crie a conta de novo com ela.</p>}
        <p className="footnote" style={{ margin: 0 }}>O app só registra: o dinheiro vai direto para {iPaid ? 'você' : payerName}. Só quem está na conta vê esta página.</p>
        {iPaid && (
          <button className="btn fill" style={{ color: 'var(--red)' }} onClick={() => setDeleting(true)}>
            <Icon name="trash" size={18} />
            Apagar conta
          </button>
        )}
        <Link className="link-btn tap" to={`/roles/${id}`} style={{ alignSelf: 'center' }}>{ride.data?.title ?? 'Ver o rolê'}</Link>
      </div>

      {undo && (
        <ActionSheet
          title={people.person(undo.userId).name}
          onClose={() => setUndo(null)}
          actions={[{ label: 'Desmarcar pagamento', danger: true, onClick: () => { const s = undo; setUndo(null); void act(() => api.setBillPaid(b.id, s.userId, false)); } }]}
        />
      )}
      {deleting && (
        <ConfirmSheet
          title="Apagar conta"
          confirm="Apagar conta"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await api.deleteBill(b.id);
            nav(`/roles/${id}`, { replace: true });
            await refresh();
          }}
        >
          {b.title} some para todo mundo, com o registro de quem já pagou ({st.paid} de {st.debtors.length}). Isso não devolve nenhum Pix e não dá para desfazer.
        </ConfirmSheet>
      )}
    </div>
  );
}
