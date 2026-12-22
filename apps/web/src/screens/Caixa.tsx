import { addMonths, brl, duesState, fmt, monthKey, monthLabel, parseBrl, type CashEntry, type DuesState, type Member } from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Icon } from '../components/Icon';
import { ActionSheet, ConfirmSheet } from '../components/Sheets';
import { Avatar, BackLink, ErrorNote, Loading, NavBar, Segmented, Sheet, useToast } from '../components/ui';
import { api } from '../lib/api';
import { useCash, useCashSummary, useDues, useMembers } from '../lib/queries';
import { useClub } from '../lib/session';

const STATE: Record<DuesState, { label: string; color: string; bg: string }> = {
  pago: { label: 'Pago', color: 'var(--go)', bg: 'rgba(52,199,89,0.14)' },
  informado: { label: 'Avisou que pagou', color: '#B25000', bg: 'rgba(255,149,0,0.16)' },
  aberto: { label: 'Em aberto', color: 'var(--label2)', bg: 'var(--fill)' },
  atrasado: { label: 'Atrasada', color: 'var(--red)', bg: 'rgba(255,59,48,0.12)' }
};
const ORDER: DuesState[] = ['informado', 'atrasado', 'aberto', 'pago'];

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const shortDate = (ymd: string) => {
  const [y = 0, m = 1, d = 1] = ymd.split('-').map(Number);
  return fmt.dayLabel(new Date(y, m - 1, d, 12).toISOString());
};

/** Mensalidade e caixa. Todo membro vê o saldo e a própria mensalidade; a diretoria vê quem pagou e lança. */
export function Caixa() {
  const { club: membership, clubId, me, isDirector } = useClub();
  const club = membership.club;
  const qc = useQueryClient();
  const toast = useToast();
  const now = new Date();
  const current = monthKey(now);
  const [month, setMonth] = useState(current);
  const [sheet, setSheet] = useState<'config' | 'lancar' | null>(null);
  const [picked, setPicked] = useState<CashEntry | null>(null);
  const [deleting, setDeleting] = useState<CashEntry | null>(null);
  const [undo, setUndo] = useState<Member | null>(null);
  const [error, setError] = useState<unknown>(null);
  const members = useMembers(clubId);
  const dues = useDues(clubId);
  const cash = useCash(clubId);
  const summary = useCashSummary(clubId);
  const settings = club.dues;
  const charging = settings.amountCents != null;

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['dues', clubId] }),
      qc.invalidateQueries({ queryKey: ['cash', clubId] }),
      qc.invalidateQueries({ queryKey: ['cash-summary', clubId] })
    ]);
  const run = async (fn: () => Promise<unknown>, msg?: string) => {
    setError(null);
    try {
      await fn();
      await refresh();
      if (msg) toast.show(msg);
    } catch (e) {
      setError(e);
    }
  };

  const payments = dues.data ?? [];
  const payOf = (userId: string, m: string) => payments.find((p) => p.userId === userId && p.month === m);
  const mine = payOf(me, current);
  const myState = duesState(mine, current, settings.dueDay, now);

  // Quem entrou depois do mês olhado não entra na conta daquele mês.
  const rows = (members.data ?? [])
    .filter((m) => monthKey(new Date(m.joinedAt)) <= month)
    .map((m) => ({ m, p: payOf(m.userId, month), state: duesState(payOf(m.userId, month), month, settings.dueDay, now) }))
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.m.profile.name.localeCompare(b.m.profile.name));
  const paid = rows.filter((r) => r.state === 'pago');
  const received = paid.reduce((s, r) => s + (r.p?.amountCents ?? 0), 0);

  if (members.isLoading || summary.isLoading) return <Loading />;
  const s = summary.data;

  return (
    <div className="page no-tabs">
      {toast.node}
      <NavBar title="Caixa" left={<BackLink to="/clube" label="Clube" />} />
      <h1 className="large-title">Caixa do clube</h1>
      <p className="large-sub" style={{ marginBottom: 16 }}>{club.name}</p>

      <div className="enter pad stack">
        <section aria-label="Saldo" className="card r18 p16 stack" style={{ gap: 12 }}>
          <span className="stack" style={{ gap: 2 }}>
            <span className="muted" style={{ fontSize: 14 }}>Saldo em caixa</span>
            <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em', color: (s?.balanceCents ?? 0) < 0 ? 'var(--red)' : 'var(--label)' }}>{brl(s?.balanceCents ?? 0)}</span>
          </span>
          <div className="stats" style={{ gap: 0, borderTop: '0.5px solid var(--sep)', margin: '0 -16px -16px' }}>
            <Mini k="Mensalidades" v={brl(s?.duesCents ?? 0)} />
            <Mini k="Outras entradas" v={brl(s?.inCents ?? 0)} border />
            <Mini k="Saídas" v={brl(s?.outCents ?? 0)} border />
          </div>
        </section>

        <h2 className="caption" style={{ margin: '24px 16px 8px' }}>Sua mensalidade</h2>
        {charging ? (
          <section className="card r16 p16 stack" style={{ gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="grow stack" style={{ gap: 2 }}>
                <span style={{ fontSize: 17, fontWeight: 700 }}>
                  {monthLabel(current, now.getFullYear()).replace(/^./, (c) => c.toUpperCase())} · {brl(mine?.amountCents ?? settings.amountCents ?? 0)}
                </span>
                <span className="muted" style={{ fontSize: 14 }}>
                  {myState === 'pago'
                    ? 'Confirmada pela diretoria. Valeu!'
                    : myState === 'informado'
                      ? 'Você avisou que pagou. Falta a diretoria confirmar.'
                      : `Vence dia ${settings.dueDay}.`}
                </span>
              </span>
              <StateChip state={myState} />
            </div>
            {(myState === 'aberto' || myState === 'atrasado') && (
              <>
                {settings.pixKey && (
                  <button
                    className="row"
                    style={{ background: 'var(--fill)', borderRadius: 12, minHeight: 52, padding: '0 12px' }}
                    onClick={async () => {
                      await navigator.clipboard?.writeText(settings.pixKey ?? '').catch(() => undefined);
                      toast.show('Chave Pix copiada');
                    }}
                  >
                    <span className="grow stack" style={{ gap: 0, textAlign: 'left', minWidth: 0 }}>
                      <span className="muted" style={{ fontSize: 12 }}>Chave Pix do clube</span>
                      <span style={{ fontSize: 16, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{settings.pixKey}</span>
                    </span>
                    <span style={{ color: 'var(--tint)', fontWeight: 600, fontSize: 15 }}>Copiar</span>
                  </button>
                )}
                {!settings.pixKey && (
                  <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                    {isDirector ? 'Cadastre a chave Pix do clube em Mensalidade, no fim desta tela, para os membros pagarem por aqui.' : 'A diretoria ainda não cadastrou a chave Pix do clube. Pergunte como pagar.'}
                  </p>
                )}
                <button className="btn" style={{ height: 50 }} onClick={() => run(() => api.informDuesPaid(clubId, current), 'A diretoria vai confirmar')}>
                  Já paguei
                </button>
              </>
            )}
            <MyHistory
              states={[-3, -2, -1]
                .map((n) => addMonths(current, n))
                .filter((m) => m >= monthKey(new Date(membership.joinedAt)))
                .map((m) => ({ m, state: duesState(payOf(me, m), m, settings.dueDay, now) }))}
              year={now.getFullYear()}
            />
          </section>
        ) : (
          <div className="card r16 p16 stack" style={{ gap: 10 }}>
            <span style={{ fontSize: 16 }}>O clube ainda não cobra mensalidade.</span>
            {isDirector && (
              <button className="btn" style={{ height: 46 }} onClick={() => setSheet('config')}>
                Definir mensalidade
              </button>
            )}
          </div>
        )}
        <ErrorNote error={error} />

        {isDirector && charging && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', margin: '24px 8px 8px 16px' }}>
              <h2 className="caption grow" style={{ margin: 0 }}>Mensalidades</h2>
              <button className="close-btn tap" aria-label="Mês anterior" onClick={() => setMonth((m) => addMonths(m, -1))} style={{ width: 32, height: 32 }}>
                <Icon name="back" size={12} />
              </button>
              <span style={{ minWidth: 118, textAlign: 'center', fontSize: 15, fontWeight: 600 }}>{monthLabel(month, now.getFullYear()).replace(/^./, (c) => c.toUpperCase())}</span>
              <button className="close-btn tap" aria-label="Próximo mês" disabled={month >= current} onClick={() => setMonth((m) => addMonths(m, 1))} style={{ width: 32, height: 32, opacity: month >= current ? 0.35 : 1 }}>
                <Icon name="chevron" size={12} />
              </button>
            </div>
            <div className="card r16">
              <div style={{ padding: '12px 16px', borderBottom: '0.5px solid var(--sep)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
                  <span>
                    <strong>{paid.length}</strong> de {rows.length} pagaram
                  </span>
                  <span style={{ fontWeight: 600 }}>{brl(received)}</span>
                </div>
                <div style={{ height: 6, borderRadius: 3, background: 'var(--fill)', marginTop: 8, overflow: 'hidden' }}>
                  <div style={{ width: `${rows.length ? (paid.length / rows.length) * 100 : 0}%`, height: '100%', background: 'var(--go)', borderRadius: 3, transition: 'width .3s' }} />
                </div>
              </div>
              {rows.map(({ m, p, state }) => (
                <div key={m.userId} className="list-item">
                  <Avatar name={m.profile.name} url={m.profile.avatarUrl} size={34} style={{ alignSelf: 'center' }} />
                  <span className="body" style={{ padding: '9px 12px 9px 0' }}>
                    <span className="grow stack" style={{ gap: 1, minWidth: 0 }}>
                      <span style={{ fontSize: 16 }}>{m.userId === me ? 'Você' : m.profile.name}</span>
                      <span style={{ fontSize: 13, color: state === 'pago' ? 'var(--label2)' : STATE[state].color }}>
                        {state === 'pago' ? (p?.confirmedAt ? `Confirmado ${fmt.dayLabel(p.confirmedAt).toLowerCase()}` : 'Confirmado') : STATE[state].label}
                      </span>
                    </span>
                    {state === 'pago' ? (
                      <button className="tap" aria-label={`Desfazer pagamento de ${m.profile.name}`} onClick={() => setUndo(m)} style={{ border: 0, background: 'none', color: 'var(--go)', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600, fontSize: 15 }}>
                        <Icon name="check" size={16} /> Pago
                      </button>
                    ) : (
                      <button className={state === 'informado' ? 'btn pill' : 'link-btn tap'} style={{ fontSize: 15 }} aria-label={`${state === 'informado' ? 'Confirmar' : 'Marcar pago'}: ${m.profile.name}`} onClick={() => run(() => api.setDuesPaid(clubId, m.userId, month, true))}>
                        {state === 'informado' ? 'Confirmar' : 'Marcar pago'}
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
            <p className="footnote" style={{ margin: '8px 16px 0' }}>
              Só a diretoria vê quem pagou. Os membros veem o saldo e os lançamentos do caixa.
            </p>
          </>
        )}

        <div style={{ display: 'flex', alignItems: 'center', margin: '24px 16px 8px' }}>
          <h2 className="caption grow" style={{ margin: 0 }}>Lançamentos</h2>
          {isDirector && (
            <button className="link-btn tap" style={{ height: 28, fontSize: 15 }} onClick={() => setSheet('lancar')}>
              + Lançar
            </button>
          )}
        </div>
        <div className="card r16">
          {(cash.data ?? []).map((e) => {
            const body = (
              <>
                <span className="icon-tile" style={{ background: e.kind === 'entrada' ? 'var(--go)' : 'var(--red)', fontSize: 18, fontWeight: 700 }}>
                  {e.kind === 'entrada' ? '+' : '−'}
                </span>
                <span className="grow stack" style={{ gap: 1, padding: '9px 0', textAlign: 'left', minWidth: 0 }}>
                  <span className="row-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.description}</span>
                  <span className="row-sub">{shortDate(e.date)}</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 600, color: e.kind === 'entrada' ? 'var(--go)' : 'var(--label)', whiteSpace: 'nowrap' }}>
                  {e.kind === 'entrada' ? '+' : '−'} {brl(e.amountCents)}
                </span>
              </>
            );
            return isDirector ? (
              <button key={e.id} className="row" style={{ minHeight: 56 }} onClick={() => setPicked(e)}>
                {body}
              </button>
            ) : (
              <div key={e.id} className="row" style={{ minHeight: 56 }}>
                {body}
              </div>
            );
          })}
          {(cash.data ?? []).length === 0 && <p className="muted" style={{ padding: 16, fontSize: 15 }}>Nenhum lançamento ainda. As mensalidades entram no saldo sozinhas.</p>}
        </div>

        {isDirector && (
          <div className="card r16" style={{ marginTop: 24 }}>
            <button className="row" onClick={() => setSheet('config')}>
              <span className="icon-tile">
                <Icon name="sliders" size={18} />
              </span>
              <span className="grow stack" style={{ gap: 1, padding: '9px 0', textAlign: 'left' }}>
                <span className="row-title">Mensalidade</span>
                <span className="row-sub">{charging ? `${brl(settings.amountCents ?? 0)} · vence dia ${settings.dueDay}${settings.pixKey ? ' · Pix cadastrado' : ' · sem chave Pix'}` : 'Não cobra'}</span>
              </span>
              <span style={{ color: 'var(--tint)', fontSize: 15 }}>Mudar</span>
            </button>
          </div>
        )}
        <p className="footnote" style={{ margin: '8px 16px 0' }}>O app só registra. O dinheiro vai direto para o Pix do clube.</p>
      </div>

      {sheet === 'config' && (
        <DuesSheet
          initial={settings}
          onClose={() => setSheet(null)}
          onSave={async (v) => {
            await api.updateDues(clubId, v);
            await qc.invalidateQueries({ queryKey: ['memberships'] });
            toast.show('Mensalidade atualizada');
          }}
        />
      )}
      {sheet === 'lancar' && (
        <EntrySheet
          onClose={() => setSheet(null)}
          onSave={async (v) => {
            await api.addCashEntry({ clubId, ...v });
            await refresh();
            toast.show(v.kind === 'entrada' ? 'Entrada lançada' : 'Saída lançada');
          }}
        />
      )}
      {picked && (
        <ActionSheet
          title={picked.description}
          onClose={() => setPicked(null)}
          actions={[{ label: 'Apagar lançamento', danger: true, onClick: () => { setDeleting(picked); setPicked(null); } }]}
        />
      )}
      {deleting && (
        <ConfirmSheet title="Apagar lançamento" confirm="Apagar" onClose={() => setDeleting(null)} onConfirm={async () => { await api.deleteCashEntry(deleting.id); await refresh(); }}>
          {deleting.kind === 'entrada' ? 'A entrada' : 'A saída'} de {brl(deleting.amountCents)} ({deleting.description}) sai do caixa e o saldo é refeito.
        </ConfirmSheet>
      )}
      {undo && (
        <ConfirmSheet title="Desfazer pagamento" confirm="Desfazer" onClose={() => setUndo(null)} onConfirm={async () => { await api.setDuesPaid(clubId, undo.userId, month, false); await refresh(); }}>
          A mensalidade de {monthLabel(month, now.getFullYear())} de {fmt.firstName(undo.profile.name)} volta para em aberto e o valor sai do saldo.
        </ConfirmSheet>
      )}
    </div>
  );
}

function StateChip({ state }: { state: DuesState }) {
  const s = STATE[state];
  return (
    <span className="chip" style={{ background: s.bg, color: s.color, fontWeight: 700, flexShrink: 0 }}>
      {state === 'pago' && <Icon name="check" size={13} />} {state === 'informado' ? 'Avisado' : s.label}
    </span>
  );
}

function MyHistory({ states, year }: { states: Array<{ m: string; state: DuesState }>; year: number }) {
  if (!states.length) return null;
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {states.map(({ m, state }) => (
        <span key={m} style={{ fontSize: 12.5, padding: '4px 9px', borderRadius: 8, background: STATE[state].bg, color: STATE[state].color, fontWeight: 600 }}>
          {monthLabel(m, year).slice(0, 3)} · {state === 'pago' ? 'pago' : state === 'informado' ? 'avisado' : state === 'atrasado' ? 'atrasada' : 'em aberto'}
        </span>
      ))}
    </div>
  );
}

function Mini({ k, v, border }: { k: string; v: string; border?: boolean }) {
  return (
    <span className="stack" style={{ padding: '10px 16px', gap: 1, borderLeft: border ? '0.5px solid var(--sep)' : undefined }}>
      <span className="muted" style={{ fontSize: 12 }}>{k}</span>
      <span style={{ fontSize: 15, fontWeight: 700 }}>{v}</span>
    </span>
  );
}

const money = (cents: number | null) => (cents == null ? '' : (cents / 100).toFixed(2).replace('.', ','));

function DuesSheet({
  initial,
  onSave,
  onClose
}: {
  initial: { amountCents: number | null; dueDay: number; pixKey: string | null };
  onSave: (v: { amountCents: number | null; dueDay: number; pixKey: string | null }) => Promise<unknown>;
  onClose: () => void;
}) {
  const [charge, setCharge] = useState(initial.amountCents != null);
  const [amount, setAmount] = useState(money(initial.amountCents ?? 5000));
  const [day, setDay] = useState(initial.dueDay);
  const [pix, setPix] = useState(initial.pixKey ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const cents = parseBrl(amount);
  const ok = !charge || (cents != null && cents > 0);
  return (
    <Sheet title="Mensalidade" onClose={onClose}>
      <Segmented label="Cobrar mensalidade" value={charge ? 'sim' : 'nao'} onChange={(v) => setCharge(v === 'sim')} options={[['sim', 'Cobrar'], ['nao', 'Não cobrar']]} />
      {charge && (
        <div className="card r16" style={{ background: 'var(--fill)' }}>
          <label className="row" style={{ height: 52 }}>
            <span className="grow row-title">Valor</span>
            <span className="value">R$</span>
            <input className="inline-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d,.]/g, ''))} style={{ width: 90 }} />
          </label>
          <label className="row" style={{ height: 52 }}>
            <span className="grow row-title">Vence todo dia</span>
            <select className="inline-input" value={day} onChange={(e) => setDay(Number(e.target.value))}>
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="row" style={{ height: 52 }}>
            <span className="row-title" style={{ width: 90 }}>Chave Pix</span>
            <input className="inline-input grow" style={{ textAlign: 'left', color: 'var(--label)' }} value={pix} maxLength={140} placeholder="CNPJ, e-mail, celular…" onChange={(e) => setPix(e.target.value)} />
          </label>
        </div>
      )}
      <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>
        {charge ? 'Os membros veem o valor, o vencimento e a chave Pix para pagar. Quem já pagou um mês continua com o valor daquele mês.' : 'Sem mensalidade, o caixa continua com as entradas e saídas que a diretoria lançar.'}
      </p>
      <ErrorNote error={error} />
      <button
        className="btn"
        style={{ height: 52 }}
        disabled={busy || !ok}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await onSave({ amountCents: charge ? cents : null, dueDay: day, pixKey: pix.trim() || null });
            onClose();
          } catch (e) {
            setError(e);
            setBusy(false);
          }
        }}
      >
        {busy ? 'Salvando…' : 'Salvar'}
      </button>
    </Sheet>
  );
}

function EntrySheet({ onSave, onClose }: { onSave: (v: { kind: 'entrada' | 'saida'; amountCents: number; description: string; date: string }) => Promise<unknown>; onClose: () => void }) {
  const [kind, setKind] = useState<'entrada' | 'saida'>('saida');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const cents = parseBrl(amount);
  const ok = cents != null && cents > 0 && description.trim().length >= 2 && !!date;
  return (
    <Sheet title="Lançar no caixa" onClose={onClose}>
      <Segmented label="Tipo de lançamento" value={kind} onChange={setKind} options={[['saida', 'Saída'], ['entrada', 'Entrada']]} />
      <div className="card r16" style={{ background: 'var(--fill)' }}>
        <label className="row" style={{ height: 52 }}>
          <span className="grow row-title">Valor</span>
          <span className="value">R$</span>
          <input className="inline-input" inputMode="decimal" autoFocus placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d,.]/g, ''))} style={{ width: 100 }} />
        </label>
        <label className="row" style={{ height: 52 }}>
          <span className="row-title" style={{ width: 90 }}>O quê</span>
          <input
            className="inline-input grow"
            style={{ textAlign: 'left', color: 'var(--label)' }}
            maxLength={120}
            value={description}
            placeholder={kind === 'saida' ? 'Patches, gasolina do apoio…' : 'Venda de camisetas…'}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label className="row" style={{ height: 52 }}>
          <span className="grow row-title">Data</span>
          <input className="inline-input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <ErrorNote error={error} />
      <button
        className="btn"
        style={{ height: 52, background: kind === 'saida' ? 'var(--red)' : 'var(--go)' }}
        disabled={busy || !ok}
        onClick={async () => {
          if (cents == null) return;
          setBusy(true);
          setError(null);
          try {
            await onSave({ kind, amountCents: cents, description: description.trim(), date });
            onClose();
          } catch (e) {
            setError(e);
            setBusy(false);
          }
        }}
      >
        {busy ? 'Lançando…' : kind === 'saida' ? `Lançar saída${cents ? ` de ${brl(cents)}` : ''}` : `Lançar entrada${cents ? ` de ${brl(cents)}` : ''}`}
      </button>
    </Sheet>
  );
}
