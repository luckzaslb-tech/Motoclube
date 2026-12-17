import {
  commuteDayLabel,
  commuteEstimate,
  commuteKmInMonth,
  daysText,
  type Commute,
  type CommuteLog,
  docLabel,
  docStatus,
  fmt,
  fuelStats,
  litersText,
  maintenanceStatus,
  maintLabel,
  money,
  moneyShort,
  spendSummary,
  styleLabel,
  type EntryKind,
  type MaintItem,
  type MaintStatus,
  type Moto,
  type MotoDoc,
  type MotoEntry
} from '@role/core';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CommuteHistorySheet, CommuteSheet, DocSheet, EntrySheet, ItemSheet, OdoSheet } from '../components/GarageSheets';
import { Icon } from '../components/Icon';
import { MotoSheet } from '../components/MotoSheet';
import { Chevron, NavBar, Photo, Segmented } from '../components/ui';
import { ITEM_ICON, KIND_COLOR, KIND_ICON, KIND_LABEL, STATE_COLOR, STATE_LABEL, dueText, remainingText, shortDate } from '../lib/garage';
import { useAnswerCommute, useCommuteLogs, useCommutes, useDocs, useEntries, useMotos, usePendingCommutes } from '../lib/queries';
import { useMe } from '../lib/session';
import { badgeKeys, LevelRing, useGarageStats, useNewBadges } from './Conquistas';

type Open =
  | { t: 'moto'; moto: Moto | null }
  | { t: 'entry'; kind: EntryKind; entry?: MotoEntry; items?: MaintItem[] }
  | { t: 'item'; status: MaintStatus }
  | { t: 'doc'; doc?: MotoDoc }
  | { t: 'odo' }
  | { t: 'commute'; commute?: Commute }
  | { t: 'commuteHistory'; commute: Commute };

export function Garagem() {
  const { me } = useMe();
  const motos = useMotos(me);
  const entries = useEntries(me);
  const docs = useDocs(me);
  const commutes = useCommutes(me);
  const commuteLogs = useCommuteLogs(me);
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
    <div className="page">
      <NavBar title="Garagem" />
      <h1 className="large-title">Garagem</h1>

      <CommutePrompt me={me} motos={garage} />

      {garage.length > 0 && (
        <div className="hscroll moto-picker" role="tablist" aria-label="Suas motos">
          {garage.map((m) => (
            <button key={m.id} role="tab" aria-selected={m.id === moto?.id} className="chip tap" onClick={() => setSelId(m.id)}>
              <span className="dot" style={{ background: m.color ?? 'var(--label3)', width: 9, height: 9 }} />
              {m.nickname ?? m.model}
            </button>
          ))}
          <button className="chip tap add-chip" onClick={() => setOpen({ t: 'moto', moto: null })} aria-label="Adicionar moto">
            <Icon name="plus" size={14} />
            Moto
          </button>
        </div>
      )}

      {moto && entries.data && docs.data ? (
        <MotoView key={moto.id} moto={moto} entries={entries.data} docs={docs.data} commutes={commutes.data ?? []} commuteLogs={commuteLogs.data ?? []} setOpen={setOpen} />
      ) : (
        <div className="moto-rail-skeleton inset" />
      )}

      <LevelRow />

      {open?.t === 'moto' && <MotoSheet moto={open.moto} count={garage.length} onClose={close} onCreated={setSelId} />}
      {moto && open?.t === 'entry' && (
        <EntrySheet moto={moto} kind={open.kind} entry={open.entry} presetItems={open.items} odometerKm={maintenanceStatus(moto, entries.data ?? []).odometerKm} onClose={close} />
      )}
      {moto && open?.t === 'item' && (
        <ItemSheet moto={moto} status={open.status} onClose={close} onRegister={() => setOpen({ t: 'entry', kind: 'manutencao', items: [open.status.item] })} />
      )}
      {open?.t === 'doc' && <DocSheet moto={moto} doc={open.doc} docs={docs.data ?? []} onClose={close} />}
      {moto && open?.t === 'commute' && <CommuteSheet moto={moto} commute={open.commute} entries={entries.data ?? []} onClose={close} onHistory={open.commute ? () => setOpen({ t: 'commuteHistory', commute: open.commute! }) : undefined} />}
      {open?.t === 'commuteHistory' && <CommuteHistorySheet commute={open.commute} onClose={close} />}
      {moto && open?.t === 'odo' && <OdoSheet moto={moto} odometerKm={maintenanceStatus(moto, entries.data ?? []).odometerKm} onClose={close} />}
    </div>
  );
}

function MotoView({ moto, entries, docs, commutes, commuteLogs, setOpen }: { moto: Moto; entries: MotoEntry[]; docs: MotoDoc[]; commutes: Commute[]; commuteLogs: CommuteLog[]; setOpen: (o: Open) => void }) {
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
    ...care.items.filter((i) => i.state === 'atrasado' || i.state === 'perto').map((i) => ({ state: i.state, title: i.label })),
    ...myDocs.filter((d) => d.state !== 'ok').map((d) => ({ state: d.state, title: docLabel(d.doc) }))
  ];
  const late = urgent.filter((u) => u.state === 'atrasado').length;

  const myCommutes = commutes.filter((c) => c.motoId === moto.id);
  const ids = new Set(myCommutes.map((c) => c.id));
  const commuteKm = commuteKmInMonth(commuteLogs.filter((l) => ids.has(l.commuteId)));
  const style = styleLabel(moto.style);
  const yearTotal = spend.yearCents || 1;

  return (
    <div className="enter stack">
      {/* Moto */}
      <div className="card inset moto-hero" style={{ ['--moto' as string]: moto.color ?? '#1C1C1E' }}>
        <span className="moto-top" style={{ height: 150 }}>
          {moto.photoUrl ? (
            <Photo url={moto.photoUrl} label={`Foto da ${moto.model}`} position="50% 62%" style={{ position: 'absolute', inset: 0 }} />
          ) : (
            <span className="moto-art" aria-hidden="true"><Icon name="garagem" size={80} strokeWidth={1.3} color="rgba(255,255,255,0.9)" /></span>
          )}
          <span className="gradient-bottom" style={{ height: 90 }} />
          <span className="moto-hero-name">
            <span>{moto.nickname ?? moto.model}</span>
            <small>{[moto.nickname ? moto.model : null, moto.year, style].filter(Boolean).join(' · ')}</small>
          </span>
          <button className="chip white tap moto-edit" onClick={() => setOpen({ t: 'moto', moto })}>
            <Icon name="edit" size={13} />
            Editar
          </button>
        </span>
        <span className="moto-hero-body">
          <button className="odo-btn tap" onClick={() => setOpen({ t: 'odo' })} aria-label="Atualizar odômetro">
            <span className="odo-k">Odômetro</span>
            <span className="odo-big">{care.odometerKm != null ? fmt.number(care.odometerKm) : '—'} <small>km</small></span>
            <span className="kicker" style={{ fontSize: 12 }}>Atualizar</span>
          </button>
          <span className="health" style={{ ['--h' as string]: healthColor(care.score) }}>
            <HealthRing score={care.score} />
            <span className="stack" style={{ gap: 0 }}>
              <span className="odo-k">Saúde</span>
              <span style={{ fontSize: 15, fontWeight: 700 }}>{care.score == null ? 'Sem dados' : care.score >= 70 ? 'Boa' : care.score >= 40 ? 'Atenção' : 'Precisa de cuidado'}</span>
            </span>
          </span>
        </span>
      </div>

      {/* Ações rápidas */}
      <div className="quick inset">
        <QuickBtn icon="fuel" label="Abastecer" color={KIND_COLOR.abastecimento} onClick={() => setOpen({ t: 'entry', kind: 'abastecimento' })} />
        <QuickBtn icon="wrench" label="Manutenção" color={KIND_COLOR.manutencao} onClick={() => setOpen({ t: 'entry', kind: 'manutencao' })} />
        <QuickBtn icon="coin" label="Gasto" color={KIND_COLOR.gasto} onClick={() => setOpen({ t: 'entry', kind: 'gasto' })} />
        <QuickBtn icon="doc" label="Documento" color="#64748B" onClick={() => setOpen({ t: 'doc' })} />
      </div>

      {/* Atenção: um resumo só; os itens ficam no topo das listas abaixo. */}
      {urgent.length > 0 ? (
        <div className={`attention inset ${late ? 'late' : ''}`} role="status">
          <Icon name="alert" size={20} strokeWidth={2.2} />
          <span>
            <b>{urgent.length === 1 ? '1 coisa pede atenção' : `${urgent.length} coisas pedem atenção`}</b>
            <br />
            {listText(urgent.map((u) => u.title))}
          </span>
        </div>
      ) : (
        care.score != null && (
          <div className="attention inset ok" role="status">
            <Icon name="check" size={20} strokeWidth={2.4} />
            <span><b>Tudo em dia</b><br />Nada atrasado nem perto de vencer.</span>
          </div>
        )
      )}

      <div className="inset" style={{ marginTop: 18 }}>
        <Segmented label="Seções da garagem" value={tab} onChange={setTab} options={[['cuidados', 'Cuidados'], ['gastos', 'Gastos'], ['historico', 'Histórico']]} />
      </div>

      {tab === 'cuidados' && (
      <div key="cuidados" className="fade stack">
      {/* Manutenção */}
      <div className="caption-row">
        <h2 className="caption">Manutenção</h2>
        {care.score != null && <span className="caption-side">Saúde {care.score}%</span>}
      </div>
      <div className="card inset">
        {careItems.map((i) => (
          <button key={i.item} className="row" style={{ minHeight: 60 }} onClick={() => setOpen({ t: 'item', status: i })}>
            <span className="icon-tile" style={{ background: i.state === 'sem-registro' ? 'var(--fill)' : STATE_COLOR[i.state], color: i.state === 'sem-registro' ? 'var(--label3)' : '#fff' }}>
              <Icon name={ITEM_ICON[i.item]} size={17} strokeWidth={2} />
            </span>
            <span className="grow stack" style={{ gap: 1, padding: '9px 0', minWidth: 0 }}>
              <span className="row-title">{i.label}</span>
              <span className="row-sub ellipsis">{remainingText(i)}</span>
            </span>
            {i.health != null ? (
              <span className="care-bar" aria-label={STATE_LABEL[i.state]}>
                <span style={{ width: `${Math.max(i.health * 100, 4)}%`, background: STATE_COLOR[i.state] }} />
              </span>
            ) : (
              <span className="value" style={{ fontSize: 14 }}>—</span>
            )}
          </button>
        ))}
      </div>

      {/* Documentos */}
      <h2 className="caption">Documentos</h2>
      <div className="card inset">
        {myDocs.map(({ doc, days, state }) => (
          <button key={doc.id} className="row" style={{ minHeight: 56 }} onClick={() => setOpen({ t: 'doc', doc })}>
            <span className="icon-tile" style={{ background: state === 'ok' ? '#64748B' : STATE_COLOR[state] }}><Icon name="doc" size={17} strokeWidth={2} /></span>
            <span className="grow stack" style={{ gap: 1, padding: '8px 0' }}>
              <span className="row-title">{docLabel(doc)}</span>
              <span className="row-sub" style={state !== 'ok' ? { color: STATE_COLOR[state] } : undefined}>{dueText(days)} · {shortDate(doc.dueDate)}</span>
            </span>
            <Chevron />
          </button>
        ))}
        <button className="row" style={{ height: 50, color: 'var(--tint)' }} onClick={() => setOpen({ t: 'doc' })}>
          <Icon name="plus" size={16} />
          <span className="grow" style={{ fontWeight: 600 }}>{myDocs.length ? 'Adicionar documento' : 'Adicionar IPVA, licenciamento, seguro ou CNH'}</span>
        </button>
      </div>

      {/* Trajeto fixo */}
      <div className="caption-row">
        <h2 className="caption">Trajeto fixo</h2>
        {commuteKm > 0 && <span className="caption-side">{fmt.number(commuteKm)} km este mês</span>}
      </div>
      <div className="card inset">
        {myCommutes.map((c) => {
          const est = commuteEstimate(c, entries);
          return (
            <button key={c.id} className="row" style={{ minHeight: 60 }} onClick={() => setOpen({ t: 'commute', commute: c })}>
              <span className="icon-tile" style={{ background: c.active ? '#475569' : 'var(--fill)', color: c.active ? '#fff' : 'var(--label3)' }}>
                <Icon name="road" size={17} strokeWidth={2} />
              </span>
              <span className="grow stack" style={{ gap: 1, padding: '9px 0', minWidth: 0 }}>
                <span className="row-title ellipsis">{c.name}</span>
                <span className="row-sub ellipsis">
                  {c.active
                    ? [`${fmt.number(c.kmPerDay)} km/dia`, daysText(c.days), est.costPerMonthCents != null ? `~${moneyShort(est.costPerMonthCents)}/mês` : null].filter(Boolean).join(' · ')
                    : 'Pausado'}
                </span>
              </span>
              <Chevron />
            </button>
          );
        })}
        <button className="row" style={{ height: 50, color: 'var(--tint)' }} onClick={() => setOpen({ t: 'commute' })}>
          <Icon name="plus" size={16} />
          <span className="grow" style={{ fontWeight: 600 }}>{myCommutes.length ? 'Adicionar outro trajeto' : 'Cadastrar trajeto do dia a dia'}</span>
        </button>
      </div>
      <p className="footnote">Os km confirmados vão para o odômetro e contam na manutenção. Não entram no ranking nem no nível do clube.</p>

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
      <h2 className="caption">Histórico</h2>
      {history.length === 0 ? (
        <div className="card inset empty" style={{ padding: 22 }}>Os abastecimentos, manutenções e gastos que você registrar aparecem aqui.</div>
      ) : (
        <div className="card inset">
          {shown.map((e) => (
            <button key={e.id} className="row" style={{ minHeight: 58 }} onClick={() => setOpen({ t: 'entry', kind: e.kind, entry: e })}>
              <span className="icon-tile" style={{ background: KIND_COLOR[e.kind] }}><Icon name={KIND_ICON[e.kind]} size={17} strokeWidth={2} /></span>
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

const healthColor = (score: number | null) => (score == null ? 'var(--label3)' : score >= 70 ? 'var(--go)' : score >= 40 ? 'var(--maybe)' : 'var(--red)');

function HealthRing({ score }: { score: number | null }) {
  const size = 40;
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx={20} cy={20} r={r} fill="none" stroke="var(--fill)" strokeWidth={4.5} />
      {score != null && (
        <circle className="ring-fg" cx={20} cy={20} r={r} fill="none" stroke="var(--h)" strokeWidth={4.5} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} transform="rotate(-90 20 20)" style={{ ['--c' as string]: c }} />
      )}
      <text x={20} y={24} textAnchor="middle" fontSize={11} fontWeight={700} fill="currentColor">{score ?? '–'}</text>
    </svg>
  );
}

function QuickBtn({ icon, label, color, onClick }: { icon: 'fuel' | 'wrench' | 'coin' | 'doc'; label: string; color: string; onClick: () => void }) {
  return (
    <button className="quick-btn lift" onClick={onClick}>
      <span className="quick-ico" style={{ background: color }}><Icon name={icon} size={20} strokeWidth={2} /></span>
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
          <span style={{ fontSize: 16, fontWeight: 600 }}>Nível {stats.level.level} · {stats.level.title}</span>
          <span className="row-sub">{unlocked.length} de {stats.badges.length} medalhas</span>
        </span>
        {fresh.size > 0 && <span className="new-tag static">{fresh.size} {fresh.size === 1 ? 'nova' : 'novas'}</span>}
        <Chevron />
      </Link>
    </>
  );
}

/** "Fez o trajeto hoje?": uma pergunta por vez, a mais recente primeiro. */
function CommutePrompt({ me, motos }: { me: string; motos: Moto[] }) {
  const pending = usePendingCommutes(me);
  const answer = useAnswerCommute(me);
  const [done, setDone] = useState<string | null>(null);
  const first = pending[0];
  if (!first) {
    return done ? (
      <div className="commute-ask inset done fade" role="status">
        <Icon name="check" size={18} strokeWidth={2.4} />
        <span>{done}</span>
      </div>
    ) : null;
  }
  const { commute: c, date } = first;
  const moto = motos.find((m) => m.id === c.motoId);
  const when = commuteDayLabel(date);
  const reply = (yes: boolean) =>
    answer.mutate(
      { commuteId: c.id, date, done: yes },
      { onSuccess: () => setDone(yes ? `${fmt.number(c.kmPerDay)} km somados no odômetro${moto ? ` da ${moto.nickname ?? moto.model}` : ''}.` : 'Anotado: sem trajeto nesse dia.') }
    );
  return (
    <div key={`${c.id}${date}`} className="commute-ask inset fade" role="group" aria-label="Confirmar trajeto">
      <span className="commute-ask-head">
        <span className="icon-tile" style={{ background: '#475569' }}><Icon name="road" size={17} strokeWidth={2} /></span>
        <span className="grow stack" style={{ gap: 1, minWidth: 0 }}>
          <b>Fez o trajeto {when}?</b>
          <span className="row-sub ellipsis">
            {c.name} · {fmt.number(c.kmPerDay)} km{moto ? ` · ${moto.nickname ?? moto.model}` : ''}
          </span>
        </span>
      </span>
      <span className="commute-ask-actions">
        <button className="btn md fill" disabled={answer.isPending} onClick={() => reply(false)}>Não fiz</button>
        <button className="btn md" disabled={answer.isPending} onClick={() => reply(true)}>
          <Icon name="check" size={16} />
          Fiz
        </button>
      </span>
      {pending.length > 1 && <span className="commute-ask-more">Mais {pending.length - 1} {pending.length === 2 ? 'dia' : 'dias'} sem resposta</span>}
    </div>
  );
}