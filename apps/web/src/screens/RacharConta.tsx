import { attended, brl, fmt, isFinished, normalizePix, parseBrl, pixKindOf, pixText, splitBill, type PixKind, type RideWithRsvps, type SplitPart } from '@role/core';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useBillPeople, useRefreshBills, type Person } from '../components/Bills';
import { Icon } from '../components/Icon';
import { Avatar, ErrorNote, Loading, NavBar, Segmented, Sheet } from '../components/ui';
import { api } from '../lib/api';
import { useRide } from '../lib/queries';
import { useMe } from '../lib/session';

const TITLES = ['Almoço', 'Jantar', 'Café', 'Pedágio', 'Pousada'];
const PIX: Array<[PixKind, string, string]> = [
  ['celular', 'Celular', '(24) 99999-0000'],
  ['cpf', 'CPF/CNPJ', 'Só os números'],
  ['email', 'E-mail', 'voce@email.com'],
  ['aleatoria', 'Aleatória', 'A chave que o banco gerou']
];

// A chave fica só neste aparelho, para não digitar de novo na próxima conta.
const PIX_KEY = (me: string) => `role.pix.${me}`;
const savedPix = (me: string) => {
  try {
    return localStorage.getItem(PIX_KEY(me)) ?? '';
  } catch {
    return '';
  }
};

export function RacharConta() {
  const { id = '' } = useParams();
  const ride = useRide(id);
  const people = useBillPeople(ride.data);
  if (ride.isLoading || people.loading) return <Loading />;
  if (!ride.data) {
    return (
      <div className="page no-tabs">
        <NavBar solid title="Rachar a conta" left={<Link className="nav-link" to="/roles">Voltar</Link>} />
        <div className="empty"><strong>Rolê não encontrado</strong></div>
      </div>
    );
  }
  return <Form ride={ride.data} people={people.list} />;
}

function Form({ ride, people }: { ride: RideWithRsvps; people: Person[] }) {
  const { me } = useMe();
  const nav = useNavigate();
  const refresh = useRefreshBills();
  const [mode, setMode] = useState<'total' | 'cada'>('total');
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [parts, setParts] = useState<SplitPart[]>(() => {
    // Depois do rolê, quem foi; antes ou durante, quem confirmou. Quem pagou sempre entra.
    const done = isFinished(ride, new Date());
    const went = new Set(ride.rsvps.filter((r) => (done ? attended(r) : r.status === 'vou')).map((r) => r.userId));
    went.add(me);
    return people.filter((p) => went.has(p.userId)).map((p) => ({ userId: p.userId, people: 1, fixedCents: null }));
  });
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const start = savedPix(me);
  const [kind, setKind] = useState<PixKind>(start ? pixKindOf(start) : 'celular');
  const [pix, setPix] = useState(start ? pixText(start) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const cents = parseBrl(amount) ?? 0;
  const inBill = new Map(parts.map((p) => [p.userId, p]));
  const result = splitBill(mode, cents, parts);
  const value = new Map(result.shares.map((s) => [s.userId, s.amountCents]));
  // Você primeiro, depois quem está na conta; a ordem não muda ao marcar e desmarcar.
  const [order] = useState(() => [...people].sort((a, b) => Number(b.userId === me) - Number(a.userId === me) || Number(inBill.has(b.userId)) - Number(inBill.has(a.userId)) || a.name.localeCompare(b.name)));
  const [firstIn] = useState(() => new Set(inBill.keys()));
  const visible = order.filter((p) => showAll || firstIn.has(p.userId) || inBill.has(p.userId));
  const count = parts.reduce((s, p) => s + p.people, 0);
  const key = pix.trim() ? normalizePix(kind, pix) : null;
  const badPix = !!pix.trim() && !key;

  const missing = !cents
    ? mode === 'total' ? 'Digite o total da conta.' : 'Digite o valor de cada um.'
    : title.trim().length < 2
      ? 'Diga do que foi a conta.'
      : !parts.some((p) => p.userId !== me)
        ? 'Escolha quem divide com você.'
        : result.diffCents > 0
          ? `Falta dividir ${brl(result.diffCents)}.`
          : result.diffCents < 0
            ? `Os valores passaram ${brl(-result.diffCents)} do total.`
            : result.shares.some((s) => s.amountCents < 1)
              ? 'Tem gente com valor zero. Tire da conta ou mude o valor.'
              : badPix
                ? 'Confira a chave Pix.'
                : null;

  const set = (userId: string, change: Partial<SplitPart>) => setParts((ps) => ps.map((p) => (p.userId === userId ? { ...p, ...change } : p)));
  const toggle = (userId: string) => setParts((ps) => (ps.some((p) => p.userId === userId) ? ps.filter((p) => p.userId !== userId) : [...ps, { userId, people: 1, fixedCents: null }]));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const b = await api.createBill({ rideId: ride.id, title, pixKey: key, shares: result.shares });
      try {
        if (key) localStorage.setItem(PIX_KEY(me), key);
      } catch {
        /* sem espaço ou bloqueado: só não lembra da próxima vez */
      }
      await refresh();
      nav(`/roles/${ride.id}/contas/${b.id}`, { replace: true });
    } catch (e) {
      const issues = (e as { issues?: Array<{ message: string }> }).issues;
      setError(issues?.[0] ? new Error(issues[0].message) : e);
      setBusy(false);
    }
  };

  return (
    <div className="page with-bottom">
      <NavBar solid title="Rachar a conta" left={<Link className="nav-link tap" to={`/roles/${ride.id}`}>Cancelar</Link>} />
      <div className="stack gap-12 pad" style={{ paddingTop: 12 }}>
        <Segmented label="Como dividir" value={mode} onChange={setMode} options={[['total', 'Total da conta'], ['cada', 'Valor de cada um']]} />
        <label className="card bill-amount">
          <span className="visually-hidden">{mode === 'total' ? 'Total da conta em reais' : 'Valor de cada pessoa em reais'}</span>
          <span aria-hidden="true">R$</span>
          <input inputMode="decimal" value={amount} placeholder="0,00" autoComplete="off" onChange={(e) => setAmount(e.target.value.replace(/[^\d,.]/g, '').slice(0, 10))} />
        </label>

        <section className="stack gap-10" aria-label="Do que foi">
          <label className="caption" htmlFor="conta-nome" style={{ margin: '12px 0 0' }}>Do que foi</label>
          <input id="conta-nome" className="field" value={title} maxLength={40} placeholder="Almoço em Itaipava" onChange={(e) => setTitle(e.target.value)} />
          <div className="chip-pick" role="group" aria-label="Sugestões">
            {TITLES.map((t) => (
              <button key={t} className="chip tap" onClick={() => setTitle(t)}>{t}</button>
            ))}
          </div>
        </section>

        <div className="caption-row" style={{ marginBottom: -4 }}>
          <h2 className="caption" style={{ margin: '12px 0 0' }}>Quem divide</h2>
          <span className="caption-side" style={{ margin: '12px 0 0' }}>{fmt.plural(count, 'pessoa', 'pessoas')}</span>
        </div>
        <section className="card" aria-label="Quem divide">
          {visible.map((p) => {
            const part = inBill.get(p.userId);
            const name = p.userId === me ? 'Você' : p.name;
            return (
              <div key={p.userId} className="row bill-row">
                <button className="bill-pick" role="checkbox" aria-checked={!!part} aria-label={`${name} divide a conta`} onClick={() => toggle(p.userId)}>
                  <span className="tick">{part && <Icon name="check" size={14} strokeWidth={3} />}</span>
                  <Avatar name={p.name} url={p.url} size={34} />
                  <span style={{ opacity: part ? 1 : 0.6 }}>{name}</span>
                </button>
                {part && (
                  <>
                    <button className="bill-value" aria-label={`Mudar o valor de ${name}`} onClick={() => setEditing(p)}>
                      {brl(value.get(p.userId) ?? 0)}
                      {part.fixedCents != null && <small>à parte</small>}
                    </button>
                    <span className="bill-people" role="group" aria-label={`Quantas pessoas com ${name}`}>
                      <button aria-label="Menos uma pessoa" disabled={part.people < 2} onClick={() => set(p.userId, { people: part.people - 1 })}><Icon name="minusSmall" size={14} /></button>
                      <b>{part.people}</b>
                      <button aria-label="Mais uma pessoa" disabled={part.people > 19} onClick={() => set(p.userId, { people: part.people + 1 })}><Icon name="plusSmall" size={14} /></button>
                    </span>
                  </>
                )}
              </div>
            );
          })}
          {visible.length < order.length && (
            <button className="row" style={{ minHeight: 54, fontWeight: 600 }} onClick={() => setShowAll(true)}>
              <Icon name="addPerson" size={20} />
              <span className="grow">Colocar mais gente ({order.length - visible.length})</span>
            </button>
          )}
        </section>
        <p className="footnote" style={{ margin: 0 }}>Levou alguém na garupa? Aumente o número. Toque no valor para cobrar diferente.</p>

        <section className="stack gap-10" aria-label="Sua chave Pix">
          <label className="caption" htmlFor="conta-pix" style={{ margin: '12px 0 0' }}>Sua chave Pix</label>
          <div className="chip-pick" role="radiogroup" aria-label="Tipo da chave">
            {PIX.map(([k, label]) => (
              <button key={k} role="radio" aria-checked={k === kind} className="chip tap" onClick={() => { setKind(k); if (k !== kind) setPix(''); }}>{label}</button>
            ))}
          </div>
          <input id="conta-pix" className="field" value={pix} maxLength={77} autoComplete="off" autoCapitalize="none" inputMode={kind === 'celular' ? 'tel' : kind === 'cpf' ? 'numeric' : kind === 'email' ? 'email' : 'text'} placeholder={PIX.find(([k]) => k === kind)![2]} aria-invalid={badPix} onChange={(e) => setPix(e.target.value)} />
          <p className="footnote" style={{ margin: 0 }}>Só quem está na conta vê a chave. Ela fica lembrada neste aparelho.</p>
        </section>
      </div>

      <div className="bottom-bar">
        <ErrorNote error={error} />
        <span className="center" role="status" style={{ fontSize: 15 }}>
          {missing ?? (
            <>
              <b>{brl(result.eachCents)} por pessoa</b>
              {mode === 'cada' || parts.some((p) => p.fixedCents != null) ? `, total ${brl(result.totalCents)}` : ''}
              {!key ? ', sem Pix' : ''}
            </>
          )}
        </span>
        <button className="btn lg" disabled={busy || !!missing} onClick={() => void save()}>{busy ? 'Enviando…' : 'Mandar para o pessoal'}</button>
      </div>

      {editing && (
        <ValueSheet
          name={editing.userId === me ? 'Você' : editing.name}
          initial={inBill.get(editing.userId)?.fixedCents ?? null}
          onClose={() => setEditing(null)}
          onSave={(v) => {
            set(editing.userId, { fixedCents: v });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

/** Valor combinado à parte: quem só tomou água, quem pediu outro prato. */
function ValueSheet({ name, initial, onSave, onClose }: { name: string; initial: number | null; onSave: (v: number | null) => void; onClose: () => void }) {
  const [text, setText] = useState(initial == null ? '' : (initial / 100).toFixed(2).replace('.', ','));
  const v = parseBrl(text);
  return (
    <Sheet title={name} onClose={onClose}>
      <label className="stack gap-8" style={{ fontSize: 15 }}>
        Quanto {name === 'Você' ? 'você' : fmt.firstName(name)} paga no total
        <input className="field" inputMode="decimal" autoFocus value={text} placeholder="0,00" onChange={(e) => setText(e.target.value.replace(/[^\d,.]/g, '').slice(0, 10))} />
      </label>
      <button className="btn lg" disabled={!v} onClick={() => onSave(v)}>Usar este valor</button>
      {initial != null && <button className="link-btn tap" onClick={() => onSave(null)}>Voltar para a divisão igual</button>}
    </Sheet>
  );
}
