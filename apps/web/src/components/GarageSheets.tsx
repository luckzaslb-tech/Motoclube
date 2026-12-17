import {
  WEEKDAY_INITIALS,
  WEEKDAY_NAMES,
  commuteEstimate,
  daysText,
  moneyShort,
  toYmd,
  type Commute,
  DOC_KINDS,
  MAINT_ITEMS,
  fmt,
  intervalFor,
  litersText,
  maintLabel,
  money,
  parseMoney,
  type DocKind,
  type EntryKind,
  type MaintItem,
  type MaintStatus,
  type Moto,
  type MotoDoc,
  type MotoEntry
} from '@role/core';
import { useRef, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { ITEM_ICON, KIND_LABEL, STATE_COLOR, STATE_LABEL, remainingText, shortDate, today } from '../lib/garage';
import { enableReminders, notificationState } from '../lib/notify';
import { useAnswerCommute, useCommuteLogs, useRefreshGarage } from '../lib/queries';
import { scanDocPhoto } from '../lib/scanDoc';
import { useMe } from '../lib/session';
import { Icon } from './Icon';
import { ErrorNote, Sheet, Switch } from './ui';

const digits = (s: string, max: number) => s.replace(/\D/g, '').slice(0, max);
const decimal = (s: string) => s.replace(/[^\d,.]/g, '').replace('.', ',').slice(0, 6);

/** Salvar/remover com estado de "ocupado" e erro; fecha a folha ao terminar. */
function useAction(onDone: () => void) {
  const { me, clubId } = useMe();
  const refresh = useRefreshGarage(me, clubId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
      onDone();
    } catch (e) {
      // Erros do zod vêm como lista; mostra só a primeira mensagem.
      const issues = (e as { issues?: Array<{ message: string }> }).issues;
      setError(issues?.[0] ? new Error(issues[0].message) : e);
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function Field({ label, children, unit }: { label: string; children: ReactNode; unit?: string }) {
  return (
    <label className="row" style={{ height: 52 }}>
      <span className="row-title" style={{ width: 104, flexShrink: 0 }}>{label}</span>
      {children}
      {unit && <span className="value">{unit}</span>}
    </label>
  );
}

const inputStyle = { textAlign: 'left' as const, color: 'var(--label)' };

function DeleteRow({ label, busy, onConfirm }: { label: string; busy: boolean; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <div className="card r16">
      <button className="row" disabled={busy} style={{ color: 'var(--red)' }} onClick={() => (armed ? onConfirm() : setArmed(true))}>
        <Icon name="trash" size={18} />
        <span className="grow">{armed ? 'Toque de novo para apagar' : label}</span>
      </button>
    </div>
  );
}

/** Abastecimento, manutenção ou gasto. */
export function EntrySheet({
  moto,
  kind,
  entry,
  presetItems,
  odometerKm,
  onClose
}: {
  moto: Moto;
  kind: EntryKind;
  entry?: MotoEntry | null;
  presetItems?: MaintItem[];
  odometerKm: number | null;
  onClose: () => void;
}) {
  const { busy, error, run } = useAction(onClose);
  const [date, setDate] = useState(entry?.date ?? today());
  const [odo, setOdo] = useState(entry?.odometerKm != null ? String(entry.odometerKm) : '');
  const [cost, setCost] = useState(entry?.costCents != null ? (entry.costCents / 100).toFixed(2).replace('.', ',') : '');
  const [liters, setLiters] = useState(entry?.liters != null ? litersText(entry.liters).replace(/\./g, '') : '');
  const [full, setFull] = useState(entry?.fullTank ?? true);
  const [items, setItems] = useState<MaintItem[]>(entry?.items ?? presetItems ?? []);
  const [note, setNote] = useState(entry?.note ?? '');

  const costCents = parseMoney(cost);
  const litersN = liters ? Number(liters.replace(',', '.')) : null;
  const perLiter = costCents && litersN ? money(Math.round(costCents / litersN)) : null;
  const toggle = (i: MaintItem) => setItems((xs) => (xs.includes(i) ? xs.filter((x) => x !== i) : [...xs, i]));

  const save = () =>
    run(() =>
      api.saveEntry({
        id: entry?.id ?? null,
        motoId: moto.id,
        kind,
        date,
        odometerKm: odo ? Number(odo) : null,
        costCents,
        liters: kind === 'abastecimento' ? litersN : null,
        fullTank: kind === 'abastecimento' && full,
        items: kind === 'manutencao' ? items : [],
        note: note.trim() || null
      })
    );

  return (
    <Sheet title={`${entry ? 'Editar' : kind === 'manutencao' ? 'Nova' : 'Novo'} ${KIND_LABEL[kind].toLowerCase()}`} onClose={onClose}>
      {kind === 'manutencao' && (
        <div className="stack gap-8">
          <span className="caption tight" style={{ margin: '0 16px' }}>O que foi feito</span>
          <div className="chip-pick" role="group" aria-label="Itens da manutenção">
            {MAINT_ITEMS.map((d) => (
              <button key={d.item} type="button" role="checkbox" aria-checked={items.includes(d.item)} className="chip tap" onClick={() => toggle(d.item)}>
                <Icon name={ITEM_ICON[d.item]} size={15} />
                {d.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card r16">
        {kind === 'gasto' && (
          <Field label="Com o quê">
            <input className="inline-input grow" style={inputStyle} value={note} maxLength={200} placeholder="Capacete, bolsa, lavagem…" onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
        <Field label="Data">
          <input className="inline-input grow" style={inputStyle} type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {kind === 'abastecimento' && (
          <Field label="Litros" unit="L">
            <input className="inline-input grow" style={inputStyle} inputMode="decimal" value={liters} placeholder="16,5" onChange={(e) => setLiters(decimal(e.target.value))} />
          </Field>
        )}
        <Field label="Valor" unit={perLiter ? `${perLiter}/L` : undefined}>
          <span className="muted" style={{ marginRight: -6 }}>R$</span>
          <input className="inline-input grow" style={inputStyle} inputMode="decimal" value={cost} placeholder="0,00" onChange={(e) => setCost(e.target.value.replace(/[^\d,.]/g, '').slice(0, 10))} />
        </Field>
        <Field label="Odômetro" unit="km">
          <input className="inline-input grow" style={inputStyle} inputMode="numeric" value={odo} placeholder={odometerKm != null ? String(odometerKm) : '31200'} onChange={(e) => setOdo(digits(e.target.value, 7))} />
        </Field>
        {kind === 'abastecimento' && (
          <div className="row" style={{ minHeight: 56 }}>
            <label htmlFor="full-tank" className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
              <span className="row-title">Completei o tanque</span>
              <span className="row-sub">O consumo é calculado de tanque cheio a tanque cheio.</span>
            </label>
            <Switch id="full-tank" checked={full} onChange={setFull} />
          </div>
        )}
        {kind === 'manutencao' && (
          <Field label="Onde / obs.">
            <input className="inline-input grow" style={inputStyle} value={note} maxLength={200} placeholder="Opcional" onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
      </div>
      {kind !== 'gasto' && !odo && <p className="footnote" style={{ margin: '-6px 16px 0' }}>Com o odômetro, o app sabe quando é a próxima troca e calcula o consumo.</p>}

      <ErrorNote error={error} />
      <button className="btn block lg" disabled={busy} onClick={save}>
        {busy ? 'Salvando…' : 'Salvar'}
      </button>
      {entry && <DeleteRow label="Apagar registro" busy={busy} onConfirm={() => run(() => api.deleteEntry(entry.id))} />}
    </Sheet>
  );
}

/** Detalhe de um item de manutenção: situação, última troca e intervalo ajustável. */
export function ItemSheet({ moto, status, onClose, onRegister }: { moto: Moto; status: MaintStatus; onClose: () => void; onRegister: () => void }) {
  const { busy, error, run } = useAction(onClose);
  const iv = intervalFor(status.item, moto.plan);
  const [km, setKm] = useState(iv.km != null ? String(iv.km) : '');
  const [months, setMonths] = useState(iv.months != null ? String(iv.months) : '');
  const changed = (km ? Number(km) : null) !== iv.km || (months ? Number(months) : null) !== iv.months;
  const pct = status.health != null ? Math.round(status.health * 100) : null;

  const saveInterval = () =>
    run(() =>
      api.saveMoto({
        ...moto,
        plan: { ...(moto.plan ?? {}), [status.item]: { km: km ? Number(km) : null, months: months ? Number(months) : null } }
      })
    );

  return (
    <Sheet title={maintLabel(status.item)} onClose={onClose}>
      <div className="card r16 p16 stack gap-10">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="icon-tile lg" style={{ background: STATE_COLOR[status.state] }}>
            <Icon name={ITEM_ICON[status.item]} size={22} strokeWidth={2} />
          </span>
          <span className="stack grow" style={{ gap: 1 }}>
            <span style={{ fontSize: 17, fontWeight: 700 }}>{remainingText(status)}</span>
            <span className="row-sub" style={{ color: STATE_COLOR[status.state], fontWeight: 600 }}>{STATE_LABEL[status.state]}</span>
          </span>
        </div>
        {pct != null && (
          <div className="xp" aria-hidden="true"><span style={{ width: `${Math.max(pct, 2)}%`, background: STATE_COLOR[status.state] }} /></div>
        )}
        <span className="muted" style={{ fontSize: 14 }}>
          {status.last
            ? `Última vez em ${shortDate(status.last.date)}${status.last.odometerKm != null ? ` com ${fmt.number(status.last.odometerKm)} km` : ''}.`
            : 'Ainda sem registro. Registre a última vez que fez, mesmo que tenha sido há um tempo.'}
        </span>
      </div>

      <button className="btn block lg" onClick={onRegister}>
        <Icon name="check" size={18} />
        {status.last ? 'Fiz agora' : 'Registrar a última vez'}
      </button>

      <div className="stack gap-8">
        <span className="caption tight" style={{ margin: '0 16px' }}>Intervalo na sua moto</span>
        <div className="card r16">
          <Field label="A cada" unit="km">
            <input className="inline-input grow" style={inputStyle} inputMode="numeric" value={km} placeholder="Sem limite" onChange={(e) => setKm(digits(e.target.value, 6))} />
          </Field>
          <Field label="Ou a cada" unit="meses">
            <input className="inline-input grow" style={inputStyle} inputMode="numeric" value={months} placeholder="Sem limite" onChange={(e) => setMonths(digits(e.target.value, 3))} />
          </Field>
        </div>
        <p className="footnote" style={{ margin: '0 16px' }}>Vale o que vencer primeiro. Confira no manual da sua moto.</p>
      </div>
      <ErrorNote error={error} />
      {changed && (
        <button className="btn fill tinted block" disabled={busy} onClick={saveInterval}>
          {busy ? 'Salvando…' : 'Salvar intervalo'}
        </button>
      )}
    </Sheet>
  );
}

/** IPVA, licenciamento, seguro, CNH ou outro documento com vencimento. */
export function DocSheet({ moto, doc, docs = [], onClose }: { moto: Moto | null; doc?: MotoDoc | null; docs?: MotoDoc[]; onClose: () => void }) {
  const { busy, error, run } = useAction(onClose);
  const [kind, setKind] = useState<DocKind>(doc?.kind ?? 'ipva');
  const [title, setTitle] = useState(doc?.title ?? '');
  const [due, setDue] = useState(doc?.dueDate ?? '');
  const [note, setNote] = useState(doc?.note ?? '');
  const fileRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState<number | null>(null);
  const [scanMsg, setScanMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const scan = async (file: File) => {
    setScanning(0);
    setScanMsg(null);
    try {
      const r = await scanDocPhoto(file, setScanning);
      if (r.kind) setKind(r.kind);
      if (r.dueDate) setDue(r.dueDate);
      if (r.note && !note.trim()) setNote(r.note);
      const label = r.kind ? DOC_KINDS.find(([k]) => k === r.kind)?.[1] : null;
      if (!r.kind && !r.dueDate) setScanMsg({ ok: false, text: 'Não consegui ler o documento. Tente de novo com boa luz, sem reflexo e com ele inteiro na foto.' });
      else if (!r.dueDate) setScanMsg({ ok: false, text: `Li ${label ?? 'o documento'}, mas não achei o vencimento. Escolha a data abaixo.` });
      else setScanMsg({ ok: true, text: `Preenchido pela foto${label ? `: ${label}` : ''}, vence ${shortDate(r.dueDate)}. Confira antes de salvar.` });
    } catch {
      setScanMsg({ ok: false, text: 'Não deu para ler a foto agora. Confira a internet (na primeira vez o leitor é baixado) e tente de novo.' });
    } finally {
      setScanning(null);
    }
  };
  // Documento novo de um tipo que já existe (renovou o seguro, pagou o IPVA do ano
  // seguinte): atualiza o que já está lá em vez de criar um segundo.
  const same =
    !doc && kind !== 'outro' ? docs.find((d) => d.kind === kind && (kind === 'cnh' || d.motoId === (moto?.id ?? null))) : undefined;
  const kindLabel = DOC_KINDS.find(([k]) => k === kind)?.[1] ?? 'Documento';
  const save = () =>
    run(() =>
      api.saveDoc({
        id: doc?.id ?? same?.id ?? null,
        motoId: kind === 'cnh' ? null : (doc?.motoId ?? moto?.id ?? null),
        kind,
        title: title.trim() || null,
        dueDate: due,
        note: note.trim() || same?.note || null
      })
    );
  return (
    <Sheet title={doc ? 'Editar documento' : 'Novo documento'} onClose={onClose}>
      <button type="button" className="btn fill tinted block" disabled={busy || scanning != null} onClick={() => fileRef.current?.click()}>
        <Icon name="camera" size={20} />
        {scanning != null ? `Lendo o documento… ${scanning}%` : doc ? 'Escanear o documento novo' : 'Escanear foto do documento'}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (f) void scan(f);
        }}
      />
      <p className="footnote" role="status" style={{ margin: '-6px 16px 0', ...(scanMsg && !scanMsg.ok ? { color: STATE_COLOR.perto } : {}) }}>
        {scanMsg?.text ?? 'Tire uma foto da CNH, do CRLV, da guia do IPVA ou da apólice e o app preenche. A foto fica só no seu celular.'}
      </p>
      <div className="chip-pick" role="radiogroup" aria-label="Tipo de documento">
        {DOC_KINDS.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className="chip tap" onClick={() => setKind(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="card r16">
        {kind === 'outro' && (
          <Field label="Nome">
            <input className="inline-input grow" style={inputStyle} value={title} maxLength={40} placeholder="Vistoria, garantia…" onChange={(e) => setTitle(e.target.value)} />
          </Field>
        )}
        <Field label="Vence em">
          <input className="inline-input grow" style={inputStyle} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field label="Obs.">
          <input className="inline-input grow" style={inputStyle} value={note} maxLength={200} placeholder="Opcional" onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <p className="footnote" style={{ margin: '-6px 16px 0' }}>
        {kind === 'cnh' ? 'A CNH é sua, vale para todas as motos.' : moto ? `Da ${moto.nickname ?? moto.model}.` : ''} O app avisa 30 dias antes.
      </p>
      {same && (
        <p className="footnote" role="status" style={{ margin: '-6px 16px 0', color: STATE_COLOR.perto }}>
          {kind === 'cnh' ? 'Você já tem' : `A ${moto?.nickname ?? moto?.model ?? 'moto'} já tem`} {kindLabel} com vencimento em{' '}
          {shortDate(same.dueDate)}. Ao salvar, o vencimento muda para a data nova.
        </p>
      )}
      <ErrorNote error={error} />
      <button className="btn block lg" disabled={busy || !due} onClick={save}>
        {busy ? 'Salvando…' : same ? `Atualizar ${kindLabel}` : 'Salvar'}
      </button>
      {doc && <DeleteRow label="Apagar documento" busy={busy} onConfirm={() => run(() => api.deleteDoc(doc.id))} />}
    </Sheet>
  );
}

/** Atualizar só o odômetro da moto. */
export function OdoSheet({ moto, odometerKm, onClose }: { moto: Moto; odometerKm: number | null; onClose: () => void }) {
  const { busy, error, run } = useAction(onClose);
  const [odo, setOdo] = useState(odometerKm != null ? String(odometerKm) : '');
  const value = odo ? Number(odo) : null;
  const lower = value != null && odometerKm != null && value < odometerKm;
  return (
    <Sheet title="Atualizar km" onClose={onClose}>
      <input className="field code" style={{ letterSpacing: '0.04em' }} inputMode="numeric" aria-label="Odômetro em km" value={odo} autoFocus onChange={(e) => setOdo(digits(e.target.value, 7))} />
      <p className="footnote center" style={{ margin: '-4px 16px 0' }}>
        {lower ? 'Menor que o último registro. Confira o número.' : 'O que está no painel agora. Os avisos de manutenção usam esse número.'}
      </p>
      <ErrorNote error={error} />
      <button className="btn block lg" disabled={busy || value == null || lower} onClick={() => run(() => api.saveMoto({ ...moto, odometerKm: value }))}>
        {busy ? 'Salvando…' : 'Salvar'}
      </button>
    </Sheet>
  );
}

/** Trajeto fixo: o caminho de todo dia. Fica fora de ranking; só soma no odômetro quando confirmado. */
export function CommuteSheet({ moto, commute, entries, onClose, onHistory }: { moto: Moto; commute?: Commute | null; entries: MotoEntry[]; onClose: () => void; onHistory?: () => void }) {
  const { busy, error, run } = useAction(onClose);
  const [name, setName] = useState(commute?.name ?? 'Casa → Trabalho');
  // Na folha a pessoa pensa em "só a ida"; guardamos o dia inteiro.
  const [roundTrip, setRoundTrip] = useState(commute ? commute.kmPerDay % 2 === 0 : true);
  const [km, setKm] = useState(commute ? String(roundTrip ? commute.kmPerDay / 2 : commute.kmPerDay) : '');
  const [days, setDays] = useState<number[]>(commute?.days ?? [1, 2, 3, 4, 5]);
  const [remindAt, setRemindAt] = useState(commute?.remindAt ?? '18:30');
  const [active, setActive] = useState(commute?.active ?? true);
  const [notif, setNotif] = useState(() => notificationState());
  const kmPerDay = km ? Number(km) * (roundTrip ? 2 : 1) : 0;
  const est = commuteEstimate({ motoId: moto.id, kmPerDay, days }, entries);
  const toggleDay = (d: number) => setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d]));
  const save = () =>
    run(async () => {
      await api.saveCommute({ id: commute?.id ?? null, motoId: moto.id, name, kmPerDay, days, remindAt, active });
      if (notif === 'default' || notif === 'granted') await enableReminders();
    });

  return (
    <Sheet title={commute ? 'Editar trajeto' : 'Trajeto fixo'} onClose={onClose}>
      <p className="footnote" style={{ margin: '-4px 16px 0' }}>
        O caminho que você faz sempre, como ir ao trabalho. No fim do dia o app pergunta se você rodou e soma os km no odômetro da {moto.nickname ?? moto.model}.
      </p>
      {commute && onHistory && (
        <div className="card r16">
          <button className="row" style={{ height: 52 }} onClick={onHistory}>
            <Icon name="calendar" size={18} />
            <span className="grow row-title">Ver dias do trajeto</span>
            <Icon name="chevron" size={16} />
          </button>
        </div>
      )}
      <div className="card r16">
        <Field label="Nome">
          <input className="inline-input grow" style={inputStyle} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={roundTrip ? 'Km da ida' : 'Km no dia'} unit="km">
          <input className="inline-input grow" style={inputStyle} inputMode="numeric" value={km} placeholder="50" autoFocus={!commute} onChange={(e) => setKm(digits(e.target.value, 4))} />
        </Field>
        <div className="row" style={{ minHeight: 56 }}>
          <label htmlFor="round-trip" className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
            <span className="row-title">Ida e volta</span>
            <span className="row-sub">{kmPerDay ? `${fmt.number(kmPerDay)} km por dia` : 'Conta a volta também'}</span>
          </label>
          <Switch id="round-trip" checked={roundTrip} onChange={setRoundTrip} />
        </div>
      </div>

      <div className="stack" style={{ gap: 8 }}>
        <span className="caption" style={{ padding: '0 16px', margin: 0 }}>Dias · {days.length ? daysText(days) : 'nenhum'}</span>
        <div className="weekdays" role="group" aria-label="Dias da semana">
          {WEEKDAY_INITIALS.map((l, d) => (
            <button key={d} type="button" className="tap" aria-pressed={days.includes(d)} aria-label={WEEKDAY_NAMES[d]} onClick={() => toggleDay(d)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="card r16">
        <Field label="Perguntar às">
          <input className="inline-input grow" style={inputStyle} type="time" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} />
        </Field>
        {commute && (
          <div className="row" style={{ minHeight: 52 }}>
            <label htmlFor="commute-on" className="grow row-title">Trajeto ativo</label>
            <Switch id="commute-on" checked={active} onChange={setActive} />
          </div>
        )}
      </div>

      {kmPerDay > 0 && days.length > 0 && (
        <div className="commute-est">
          <span>
            <b>{fmt.number(est.kmPerMonth)} km</b>
            <small>por mês</small>
          </span>
          <span>
            <b>{est.costPerMonthCents != null ? moneyShort(est.costPerMonthCents) : '—'}</b>
            <small>{est.costPerDayCents != null ? `${money(est.costPerDayCents)} por dia` : 'registre abastecimentos'}</small>
          </span>
        </div>
      )}
      <p className="footnote" style={{ margin: '-4px 16px 0' }}>
        Estimativa com o consumo e o último preço do litro da moto. Não entra no ranking nem no nível do clube.
        {notif === 'denied' && ' As notificações estão bloqueadas neste aparelho; a pergunta aparece na Garagem.'}
      </p>
      <ErrorNote error={error} />
      <button className="btn block lg" disabled={busy || !name.trim() || kmPerDay < 1 || days.length === 0} onClick={() => save().then(() => setNotif(notificationState()))}>
        {busy ? 'Salvando…' : 'Salvar trajeto'}
      </button>
      {commute && <DeleteRow label="Apagar trajeto" busy={busy} onConfirm={() => run(() => api.deleteCommute(commute.id))} />}
    </Sheet>
  );
}

/**
 * Histórico do trajeto: as últimas semanas num calendário. Tocar num dia
 * passado do trajeto alterna entre "fiz" e "não fiz" (e acerta o odômetro).
 */
export function CommuteHistorySheet({ commute, onClose }: { commute: Commute; onClose: () => void }) {
  const { me } = useMe();
  const logs = useCommuteLogs(me);
  const answer = useAnswerCommute(me);
  const refresh = useRefreshGarage(me);
  const byDate = new Map((logs.data ?? []).filter((l) => l.commuteId === commute.id).map((l) => [l.date, l]));
  const now = new Date();
  const todayYmd = toYmd(now);
  // 5 semanas, de domingo a sábado, terminando nesta.
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - 28);
  const cells = Array.from({ length: 35 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const monthPrefix = todayYmd.slice(0, 7);
  const monthLogs = [...byDate.values()].filter((l) => l.date.startsWith(monthPrefix));
  const doneDays = monthLogs.filter((l) => l.done).length;
  const km = monthLogs.reduce((s, l) => s + l.km, 0);

  const toggle = (ymd: string) => {
    const cur = byDate.get(ymd);
    answer.mutate({ commuteId: commute.id, date: ymd, done: !cur?.done }, { onSuccess: () => void refresh() });
  };

  return (
    <Sheet title={commute.name} onClose={onClose}>
      <div className="commute-est">
        <span>
          <b>{doneDays} {doneDays === 1 ? 'dia' : 'dias'}</b>
          <small>feitos este mês</small>
        </span>
        <span>
          <b>{fmt.number(km)} km</b>
          <small>somados no odômetro</small>
        </span>
      </div>
      <div className="dcal card r16" role="grid" aria-label="Dias do trajeto">
        {WEEKDAY_INITIALS.map((l, i) => (
          <span key={`h${i}`} className="dcal-h" aria-hidden="true">{l}</span>
        ))}
        {cells.map((d) => {
          const ymd = toYmd(d);
          const scheduled = commute.days.includes(d.getDay()) && ymd >= commute.startsOn;
          const past = ymd <= todayYmd;
          const log = byDate.get(ymd);
          const state = !scheduled ? 'off' : !past ? 'future' : log ? (log.done ? 'done' : 'skip') : 'open';
          const label = `${d.getDate()}/${d.getMonth() + 1}: ${{ off: 'sem trajeto', future: 'ainda não chegou', done: 'fez', skip: 'não fez', open: 'sem resposta' }[state]}`;
          const tappable = state === 'done' || state === 'skip' || state === 'open';
          return (
            <button
              key={ymd}
              type="button"
              className={`dcal-d ${state} ${ymd === todayYmd ? 'today' : ''}`}
              disabled={!tappable || answer.isPending}
              aria-label={label}
              onClick={() => toggle(ymd)}
            >
              <span>{d.getDate()}</span>
              {state === 'done' && <Icon name="check" size={11} strokeWidth={3} />}
              {state === 'skip' && <Icon name="close" size={10} strokeWidth={3} />}
            </button>
          );
        })}
      </div>
      <div className="dcal-legend" aria-hidden="true">
        <span><i className="done" />Fiz</span>
        <span><i className="skip" />Não fiz</span>
        <span><i className="open" />Sem resposta</span>
      </div>
      <p className="footnote" style={{ margin: '-4px 16px 0' }}>Toque num dia para trocar a resposta. O odômetro é acertado junto.</p>
      <button className="btn fill block" onClick={onClose}>Fechar</button>
    </Sheet>
  );
}