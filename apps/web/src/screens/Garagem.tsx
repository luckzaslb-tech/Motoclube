import {
  beforeRide,
  csvMoney,
  dailyKm,
  daysUntilDue,
  docLabel,
  docStatus,
  fmt,
  fuelStats,
  isCancelled,
  isFinished,
  litersText,
  maintenanceStatus,
  maintLabel,
  money,
  moneyShort,
  rideDistance,
  spendByMonth,
  spendSummary,
  styleLabel,
  toCsv,
  toYmd,
  type Commute,
  type EntryKind,
  type MaintItem,
  type MaintStatus,
  type Moto,
  type MotoDoc,
  type MotoEntry
} from '@role/core';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DocSheet, EntrySheet, ItemSheet, OdoSheet } from '../components/GarageSheets';
import { Icon, type IconName } from '../components/Icon';
import { Cluster } from '../components/MotoCluster';
import { MotoSheet } from '../components/MotoSheet';
import { Chevron, ErrorNote, NavBar, Photo, Segmented } from '../components/ui';
import { downloadCsv, slug } from '../lib/download';
import { ITEM_ICON, KIND_COLOR, KIND_ICON, KIND_LABEL, STATE_COLOR, STATE_LABEL, dueText, remainingText, shortDate } from '../lib/garage';
import { useCommutes, useDocs, useEntries, useMotos, usePendingCommutes, useRides } from '../lib/queries';
import { useMe } from '../lib/session';
import { badgeKeys, LevelRing, useGarageStats, useNewBadges } from './Conquistas';

type Open =
  | { t: 'moto'; moto: Moto | null }
  | { t: 'entry'; kind: EntryKind; entry?: MotoEntry; items?: MaintItem[] }
  | { t: 'item'; status: MaintStatus }
  | { t: 'doc'; doc?: MotoDoc }
  | { t: 'odo' };

export function Garagem() {
  const { me } = useMe();
  const motos = useMotos(me);
  const entries = useEntries(me);
  const docs = useDocs(me);
  const commutes = useCommutes(me);
  const garage = useMemo(() => [...(motos.data ?? [])].sort((a, b) => Number(b.primary) - Number(a.primary)), [motos.data]);
  const [selId, setSelId] = useState<string | null>(null);
  const moto = garage.find((m) => m.id === selId) ?? garage[0] ?? null;
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);

  if (motos.isSuccess && !moto) {
    return (
      <div className="page">
        <NavBar title="Garagem" />
        <h1 className="large-title">Garagem</h1>
        <div className="enter card inset empty-garage">
          <span className="add-plus" style={{ width: 64, height: 64 }}><Icon name="garagem" size={34} strokeWidth={1.8} /></span>
          <strong>Cadastre sua moto</strong>
          <span>A garagem avisa quando trocar o óleo, lubrificar a corrente e pagar o IPVA, e mostra quanto a moto faz por litro e quanto você gasta com ela.</span>
          <button className="btn block" onClick={() => setOpen({ t: 'moto', moto: null })}>Cadastrar moto</button>
        </div>
        {open?.t === 'moto' && <MotoSheet moto={null} count={0} onClose={close} onCreated={setSelId} />}
      </div>
    );
  }

  return (
    <div className="page flush">
      <NavBar
        over
        threshold={280}
        title={moto ? moto.nickname ?? moto.model : 'Garagem'}
        right={
          moto && (
            <button className="circle-btn tap" aria-label={`Editar ${moto.nickname ?? moto.model}`} style={{ marginRight: 4 }} onClick={() => setOpen({ t: 'moto', moto })}>
              <Icon name="edit" size={17} />
            </button>
          )
        }
      />
      {moto && entries.data && docs.data ? (
        <MotoView key={moto.id} moto={moto} garage={garage} onSelect={setSelId} entries={entries.data} docs={docs.data} commutes={commutes.data ?? []} setOpen={setOpen} />
      ) : (
        <span className="skel moto-skel" role="status" aria-label="Carregando" />
      )}
      <div className="pad"><ErrorNote error={motos.error ?? entries.error ?? docs.error} /></div>

      <LevelRow />

      {open?.t === 'moto' && <MotoSheet moto={open.moto} count={garage.length} onClose={close} onCreated={setSelId} />}
      {moto && open?.t === 'entry' && (
        <EntrySheet moto={moto} kind={open.kind} entry={open.entry} presetItems={open.items} odometerKm={maintenanceStatus(moto, entries.data ?? []).odometerKm} onClose={close} />
      )}
      {moto && open?.t === 'item' && (
        <ItemSheet moto={moto} status={open.status} onClose={close} onRegister={() => setOpen({ t: 'entry', kind: 'manutencao', items: [open.status.item] })} />
      )}
      {open?.t === 'doc' && <DocSheet moto={moto} doc={open.doc} docs={docs.data ?? []} onClose={close} />}
      {moto && open?.t === 'odo' && <OdoSheet moto={moto} odometerKm={maintenanceStatus(moto, entries.data ?? []).odometerKm} onClose={close} />}
    </div>
  );
}

function MotoView({ moto, garage, onSelect, entries, docs, commutes, setOpen }: { moto: Moto; garage: Moto[]; onSelect: (id: string) => void; entries: MotoEntry[]; docs: MotoDoc[]; commutes: Commute[]; setOpen: (o: Open) => void }) {
  const { me, clubId } = useMe();
  const [allUrgent, setAllUrgent] = useState(false);
  const [allHistory, setAllHistory] = useState(false);
  const [tab, setTab] = useState<'cuidados' | 'gastos' | 'historico'>('cuidados');
  const care = maintenanceStatus(moto, entries);
  const fuel = fuelStats(moto.id, entries);
  const spend = spendSummary(moto.id, entries);
  const myDocs = docs
    .filter((d) => d.motoId === moto.id || d.motoId === null)
    .map((d) => ({ doc: d, ...docStatus(d) }))
    .sort((a, b) => a.days - b.days);
  const history = entries.filter((e) => e.motoId === moto.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const shown = allHistory ? history : history.slice(0, 10);

  // Mais urgente primeiro: atrasado, em breve, em dia, sem registro.
  const RANK = { atrasado: 0, perto: 1, ok: 2, 'sem-registro': 3 } as const;
  const careItems = [...care.items].sort((a, b) => RANK[a.state] - RANK[b.state] || (a.health ?? 1) - (b.health ?? 1));
  const urgent = [
    ...care.items
      .filter((i) => i.state === 'atrasado' || i.state === 'perto')
      .map((i) => ({ key: i.item as string, state: i.state, title: i.label, text: remainingText(i), icon: ITEM_ICON[i.item], open: { t: 'item', status: i } as Open })),
    ...myDocs
      .filter((d) => d.state !== 'ok')
      .map((d) => ({ key: d.doc.id, state: d.state, title: docLabel(d.doc), text: dueText(d.days), icon: 'doc' as IconName, open: { t: 'doc', doc: d.doc } as Open }))
  ].sort((a, b) => Number(b.state === 'atrasado') - Number(a.state === 'atrasado'));

  const perDay = dailyKm(moto, entries, commutes);
  const months = spendByMonth(moto.id, entries);
  const topMonth = Math.max(...months.map((m) => m.cents), 1);
  /** Quando o item vence no ritmo em que a moto roda: "11 jan". */
  const when = (i: MaintStatus) => {
    const d = daysUntilDue(i, perDay);
    if (d == null) return null;
    if (d < 0) return 'Agora';
    const t = new Date();
    return shortDate(toYmd(new Date(t.getFullYear(), t.getMonth(), t.getDate() + d)));
  };
  const exportCsv = () =>
    void downloadCsv(
      `historico-${slug(moto.nickname ?? moto.model)}.csv`,
      toCsv([
        ['Data', 'Tipo', 'Descrição', 'Odômetro', 'Litros', 'Valor'],
        ...history.map((e) => [e.date.split('-').reverse().join('/'), KIND_LABEL[e.kind], entryTitle(e), e.odometerKm, e.liters != null ? litersText(e.liters) : null, e.costCents != null ? csvMoney(e.costCents) : null])
      ])
    );
  const style = styleLabel(moto.style);
  const yearTotal = spend.yearCents || 1;

  return (
    <div className="enter stack">
      <MotoHero moto={moto} garage={garage} onSelect={onSelect} onAdd={() => setOpen({ t: 'moto', moto: null })} onPhoto={() => setOpen({ t: 'moto', moto })} sub={[moto.nickname ? moto.model : null, moto.year, style].filter(Boolean).join(', ')} />

      <Cluster
        odometerKm={care.odometerKm}
        score={care.score}
        onOdometer={() => setOpen({ t: 'odo' })}
        readouts={[
          ['Consumo', fuel.avgKmL != null ? fuel.avgKmL.toFixed(1).replace('.', ',') : '—', 'km/l'],
          ['Custo', spend.perKmCents != null ? money(Math.round(spend.perKmCents)) : '—', 'por km'],
          ['Ritmo', perDay != null ? fmt.number(perDay) : '—', 'km por dia']
        ]}
      />

      {/* O que fazer agora: cada linha já abre o registro. */}
      {urgent.length > 0 ? (
        <section className="card inset alerts" aria-label="Precisa de cuidado">
          <h2 className="alerts-head" style={{ margin: 0 }}>{urgent.length === 1 ? '1 coisa pede cuidado' : `${urgent.length} coisas pedem cuidado`}</h2>
          {(allUrgent ? urgent : urgent.slice(0, 3)).map((u) => (
            <button key={u.key} className="row" onClick={() => setOpen(u.open)}>
              <span className="icon-tile" style={{ background: STATE_COLOR[u.state] }}><Icon name={u.icon} size={17} strokeWidth={2} /></span>
              <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                <span className="row-title" style={{ fontWeight: 600 }}>{u.title}</span>
                <span className="row-sub">{u.text}</span>
              </span>
              <span className="act">Resolver</span>
              <Chevron />
            </button>
          ))}
          {!allUrgent && urgent.length > 3 && (
            <button className="row" style={{ minHeight: 48, fontWeight: 600 }} onClick={() => setAllUrgent(true)}>
              {urgent.length === 4 ? 'Ver mais 1' : `Ver mais ${urgent.length - 3}`}
            </button>
          )}
        </section>
      ) : (
        care.score != null && (
          <div className="card inset ready" role="status">
            <Icon name="check" size={22} strokeWidth={2.6} color="var(--go)" />
            <span><b>Tudo em dia</b>Nada atrasado nem perto de vencer.</span>
          </div>
        )
      )}

      <RideReady me={me} clubId={clubId} items={care.items} />

      {/* Registrar */}
      <div className="card inset quick">
        <QuickBtn icon="fuel" label="Abastecer" onClick={() => setOpen({ t: 'entry', kind: 'abastecimento' })} />
        <QuickBtn icon="wrench" label="Manutenção" onClick={() => setOpen({ t: 'entry', kind: 'manutencao' })} />
        <QuickBtn icon="coin" label="Gasto" onClick={() => setOpen({ t: 'entry', kind: 'gasto' })} />
        <QuickBtn icon="doc" label="Documento" onClick={() => setOpen({ t: 'doc' })} />
      </div>

      <div className="inset" style={{ marginTop: 18 }}>
        <Segmented label="Seções da garagem" value={tab} onChange={setTab} options={[['cuidados', 'Cuidados'], ['gastos', 'Gastos'], ['historico', 'Histórico']]} />
      </div>

      {tab === 'cuidados' && (
      <div key="cuidados" className="fade stack">
      {/* Manutenção */}
      <div className="caption-row">
        <h2 className="caption">Manutenção</h2>
        {perDay != null && <span className="caption-side">Previsão a {fmt.number(perDay)} km por dia</span>}
      </div>
      <div className="card inset">
        {careItems.map((i) => (
          <button key={i.item} className="row" style={{ minHeight: 60 }} onClick={() => setOpen({ t: 'item', status: i })}>
            <span className="icon-tile" style={i.state === 'atrasado' || i.state === 'perto' ? { background: STATE_COLOR[i.state] } : undefined}>
              <Icon name={ITEM_ICON[i.item]} size={17} strokeWidth={2} />
            </span>
            <span className="grow stack" style={{ gap: 1, padding: '9px 0', minWidth: 0 }}>
              <span className="row-title">{i.label}</span>
              <span className="row-sub ellipsis">{remainingText(i)}</span>
            </span>
            {i.health != null ? (
              <span className="due">
                {when(i)}
                <span className="care-bar" aria-label={STATE_LABEL[i.state]}>
                  <span style={{ width: `${Math.max(i.health * 100, 4)}%`, background: STATE_COLOR[i.state] }} />
                </span>
              </span>
            ) : (
              <span style={{ fontSize: 15, fontWeight: 600 }}>Registrar</span>
            )}
          </button>
        ))}
      </div>

      {/* Documentos */}
      <h2 className="caption">Documentos</h2>
      <div className="card inset">
        {myDocs.map(({ doc, days, state }) => (
          <button key={doc.id} className="row" style={{ minHeight: 56 }} onClick={() => setOpen({ t: 'doc', doc })}>
            <span className="icon-tile" style={state === 'ok' ? undefined : { background: STATE_COLOR[state] }}><Icon name="doc" size={17} strokeWidth={2} /></span>
            <span className="grow stack" style={{ gap: 1, padding: '8px 0' }}>
              <span className="row-title">{docLabel(doc)}</span>
              <span className="row-sub" style={state !== 'ok' ? { color: STATE_COLOR[state] } : undefined}>{dueText(days)}, {shortDate(doc.dueDate)}</span>
            </span>
            <Chevron />
          </button>
        ))}
        <button className="row" style={{ height: 50, color: 'var(--tint)' }} onClick={() => setOpen({ t: 'doc' })}>
          <Icon name="plus" size={16} />
          <span className="grow" style={{ fontWeight: 600 }}>{myDocs.length ? 'Adicionar documento' : 'Adicionar IPVA, licenciamento, seguro ou CNH'}</span>
        </button>
      </div>

      <CommuteRow me={me} commutes={commutes.filter((c) => c.motoId === moto.id)} />
      </div>
      )}

      {tab === 'gastos' && (      <div key="gastos" className="fade stack">
      {/* Consumo e gastos */}
      <h2 className="caption">Consumo e gastos</h2>
      <div className="stats inset">
        <div className="stat">
          <span className="k">Média</span>
          <span className="v">{fuel.avgKmL != null ? fuel.avgKmL.toFixed(1).replace('.', ',') : '—'} <small>km/l</small></span>
        </div>
        <div className="stat">
          <span className="k">Este mês</span>
          <span className="v">{moneyShort(spend.monthCents)}</span>
        </div>
        <div className="stat">
          <span className="k">Por km</span>
          <span className="v">{spend.perKmCents != null ? money(Math.round(spend.perKmCents)) : '—'}</span>
        </div>
      </div>
      {months.some((m) => m.cents > 0) && (
        <div className="card inset p16 stack gap-12" style={{ marginTop: 12 }}>
          <span style={{ fontWeight: 600 }}>Últimos 6 meses</span>
          <div className="month-bars" role="img" aria-label={months.map((m) => `${m.month}: ${moneyShort(m.cents)}`).join(', ')}>
            {months.map((m, i) => (
              <span key={m.month} className={i === months.length - 1 ? 'now' : ''}>
                {m.cents > 0 ? moneyShort(m.cents).replace(/\s/g, '\u00a0') : ''}
                <i style={{ height: `${(m.cents / topMonth) * 68}%` }} />
                {fmt.monthName(Number(m.month.slice(5)) - 1).slice(0, 3)}
              </span>
            ))}
          </div>
        </div>
      )}
      {spend.yearCents > 0 && (
        <div className="card inset p16 stack gap-10" style={{ marginTop: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontWeight: 600 }}>No ano</span>
            <span style={{ fontSize: 17, fontWeight: 700 }}>{money(spend.yearCents)}</span>
          </div>
          <div className="split-bar" aria-hidden="true">
            {(['abastecimento', 'manutencao', 'gasto'] as const).map((k) => spend.byKind[k] > 0 && <span key={k} style={{ flex: spend.byKind[k] / yearTotal, background: KIND_COLOR[k] }} />)}
          </div>
          <div className="legend">
            {(['abastecimento', 'manutencao', 'gasto'] as const).map((k) => (
              <span key={k}>
                <span className="dot" style={{ background: KIND_COLOR[k] }} />
                {k === 'abastecimento' ? 'Combustível' : k === 'manutencao' ? 'Manutenção' : 'Outros'} <b>{money(spend.byKind[k])}</b>
              </span>
            ))}
          </div>
        </div>
      )}
      {fuel.avgKmL == null && <p className="footnote">A média aparece depois de dois abastecimentos de tanque cheio com o odômetro.</p>}

      </div>
      )}

      {tab === 'historico' && (
      <div key="historico" className="fade stack">
      {/* Histórico */}
      <div className="caption-row">
        <h2 className="caption">Histórico</h2>
        {history.length > 0 && <button className="link-btn tap caption-side" style={{ height: 44, margin: '12px 16px 0', color: 'var(--label)' }} onClick={exportCsv}>Baixar planilha</button>}
      </div>
      {history.length === 0 ? (
        <div className="card inset empty" style={{ padding: 22 }}>Os abastecimentos, manutenções e gastos que você registrar aparecem aqui.</div>
      ) : (
        <div className="card inset">
          {shown.map((e) => (
            <button key={e.id} className="row" style={{ minHeight: 58 }} onClick={() => setOpen({ t: 'entry', kind: e.kind, entry: e })}>
              <span className="icon-tile"><Icon name={KIND_ICON[e.kind]} size={17} strokeWidth={2} /></span>
              <span className="grow stack" style={{ gap: 1, padding: '8px 0', minWidth: 0 }}>
                <span className="row-title ellipsis">{entryTitle(e)}</span>
                <span className="row-sub ellipsis">{[shortDate(e.date), e.odometerKm != null ? `${fmt.number(e.odometerKm)} km` : null, e.kind === 'abastecimento' && e.liters ? `${litersText(e.liters)} L` : null].filter(Boolean).join(' · ')}</span>
              </span>
              {e.costCents != null && e.costCents > 0 && <span className="value" style={{ color: 'var(--label)', fontWeight: 600 }}>{money(e.costCents)}</span>}
            </button>
          ))}
          {history.length > 10 && (
            <button className="row" style={{ height: 48, color: 'var(--tint)', fontWeight: 600 }} onClick={() => setAllHistory(!allHistory)}>
              <span className="grow">{allHistory ? 'Mostrar menos' : `Ver tudo (${history.length})`}</span>
            </button>
          )}
        </div>
      )}
      </div>
      )}
    </div>
  );
}

/** ["a", "b", "c"] → "a, b e c" */
const listText = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);

const entryTitle = (e: MotoEntry) =>
  e.kind === 'manutencao' ? (e.items.length ? e.items.map(maintLabel).join(', ') : (e.note ?? KIND_LABEL.manutencao)) : e.kind === 'gasto' ? (e.note ?? 'Gasto') : e.fullTank ? 'Tanque cheio' : 'Abastecimento';

/** Foto de ponta a ponta. Arrastar para o lado troca de moto. */
function MotoHero({ moto, garage, sub, onSelect, onAdd, onPhoto }: { moto: Moto; garage: Moto[]; sub: string; onSelect: (id: string) => void; onAdd: () => void; onPhoto: () => void }) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const move = (dx: number, dy: number) => {
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const next = garage[garage.findIndex((m) => m.id === moto.id) + (dx < 0 ? 1 : -1)];
    if (next) onSelect(next.id);
  };
  return (
    <header
      className="moto-hero"
      style={{ ['--moto' as string]: moto.color ?? '#34393C' }}
      onTouchStart={(e) => (from.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY })}
      onTouchEnd={(e) => {
        // Arrastar a lista de motos rola a lista, não troca a moto.
        if (from.current && !(e.target as Element).closest('.moto-picker')) move(e.changedTouches[0]!.clientX - from.current.x, e.changedTouches[0]!.clientY - from.current.y);
        from.current = null;
      }}
    >
      {moto.photoUrl ? (
        <Photo url={moto.photoUrl} label={`Foto da ${moto.model}`} position="50% 60%" style={{ position: 'absolute', inset: 0 }} />
      ) : (
        <span className="moto-art" aria-hidden="true"><Icon name="garagem" size={84} strokeWidth={1.2} color="rgba(255,255,255,0.85)" /></span>
      )}
      <span className="gradient-top" style={{ height: 110 }} />
      <span className="gradient-bottom" style={{ height: 230, background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.78))' }} />
      {!moto.photoUrl && (
        <button className="btn sm photo-add" onClick={onPhoto}><Icon name="camera" size={16} />Pôr foto</button>
      )}
      <div className="moto-hero-in">
        <h1>{moto.nickname ?? moto.model}</h1>
        <p>{sub}</p>
        <div className="moto-picker" role="tablist" aria-label="Suas motos">
          {garage.length > 1 && garage.map((m) => (
            <button key={m.id} role="tab" aria-selected={m.id === moto.id} onClick={() => onSelect(m.id)}>{m.nickname ?? m.model}</button>
          ))}
          <button onClick={onAdd} aria-label="Adicionar moto"><Icon name="plus" size={15} />Moto</button>
        </div>
      </div>
    </header>
  );
}

/** A moto aguenta o próximo rolê? Cruza os km dele com o que falta para cada cuidado. */
function RideReady({ me, clubId, items }: { me: string; clubId: string | null; items: MaintStatus[] }) {
  const rides = useRides(clubId);
  const now = new Date();
  const ride = (rides.data ?? []).find((r) => !isFinished(r, now) && !isCancelled(r) && r.rsvps.find((x) => x.userId === me)?.status !== 'nao');
  if (!ride || !items.some((i) => i.state !== 'sem-registro')) return null;
  const km = rideDistance(ride);
  const todo = beforeRide(items, km, Math.ceil((Date.parse(ride.endsAt) - now.getTime()) / 86_400_000));
  return (
    <Link className="card inset ready" to={`/roles/${ride.id}`}>
      <Icon name={todo.length ? 'wrench' : 'check'} size={22} strokeWidth={2.2} color={todo.length ? 'var(--maybe)' : 'var(--go)'} />
      <span className="grow">
        <b>{todo.length ? `Antes de ${ride.title}` : `Pronta para ${ride.title}`}</b>
        {todo.length ? `${listText(todo.map((i) => i.label))}: vence antes de completar os ${fmt.number(km)} km.` : `Nada vence nos ${fmt.number(km)} km do rolê.`}
      </span>
      <Chevron />
    </Link>
  );
}

function CommuteRow({ me, commutes }: { me: string; commutes: Commute[] }) {
  const ids = new Set(commutes.map((c) => c.id));
  const pending = usePendingCommutes(me).filter((p) => ids.has(p.commute.id)).length;
  return (
    <>
      <h2 className="caption">Trajetos com ela</h2>
      <Link className="card inset row" to={commutes.length ? '/trajetos' : '/trajetos/novo'} style={{ minHeight: 60 }}>
        <span className="icon-tile"><Icon name="road" size={17} strokeWidth={2} /></span>
        <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
          <span className="row-title">{commutes.length ? listText(commutes.map((c) => c.name)) : 'Criar trajeto do dia a dia'}</span>
          <span className="row-sub">{pending ? `${fmt.plural(pending, 'dia', 'dias')} para confirmar` : 'Confirme o dia e os km vão para o odômetro'}</span>
        </span>
        <Chevron />
      </Link>
    </>
  );
}

function QuickBtn({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick}>
      <Icon name={icon} size={25} strokeWidth={1.8} />
      {label}
    </button>
  );
}

/** Atalho discreto para nível e conquistas, no fim da garagem. */
function LevelRow() {
  const { stats, ready, me } = useGarageStats();
  const unlocked = stats.badges.filter((b) => b.unlocked);
  const fresh = useNewBadges(me, badgeKeys(stats.badges), ready, false);
  return (
    <>
      <h2 className="caption">Conquistas</h2>
      <Link to="/garagem/conquistas" className="card inset row" style={{ minHeight: 72, width: 'auto' }}>
        <LevelRing level={stats.level.level} progress={stats.level.progress} size={46} />
        <span className="grow stack" style={{ gap: 1 }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>Nível {stats.level.level}, {stats.level.title}</span>
          <span className="row-sub">{unlocked.length} de {stats.badges.length} medalhas</span>
        </span>
        {fresh.size > 0 && <span className="new-tag static">{fresh.size} {fresh.size === 1 ? 'nova' : 'novas'}</span>}
        <Chevron />
      </Link>
    </>
  );
}
