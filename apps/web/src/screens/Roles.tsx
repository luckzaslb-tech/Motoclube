import { attended, destination, fmt, isCancelled, isFinished, midStops, origin, rideDistance, shortPlace, type RideWithRsvps, type RsvpStatus } from '@role/core';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Faces, NavBar, Photo, Segmented, Skeleton } from '../components/ui';
import { useMemberMap, usePosts, useRides, useRsvp } from '../lib/queries';
import { useClub } from '../lib/session';

const going = (r: RideWithRsvps) => r.rsvps.filter((x) => x.status === 'vou');
const statusOf = (r: RideWithRsvps, me: string) => r.rsvps.find((x) => x.userId === me)?.status;
const ROAD: Record<RideWithRsvps['roadType'], string> = { asfalto: 'Asfalto', terra: 'Terra', misto: 'Misto' };

/** "Petrópolis → Tiradentes" (ou só o destino). */
function RouteLine({ ride, light }: { ride: RideWithRsvps; light?: boolean }) {
  const o = origin(ride)?.name;
  const d = destination(ride)?.name;
  return (
    <span className={`route-line ${light ? 'light' : ''}`}>
      {o && <span className="ellipsis">{shortPlace(o)}</span>}
      {o && d && <span className="route-glyph" aria-label="até"><i /><b /><i /></span>}
      {d && <span className="ellipsis">{shortPlace(d)}</span>}
    </span>
  );
}

export function Roles() {
  const { club, clubId, me } = useClub();
  const [tab, setTab] = useState<'next' | 'past'>('next');
  const rides = useRides(clubId);
  const now = new Date();
  const all = rides.data ?? [];
  // Cancelado que ainda não passou da data fica na agenda, marcado; depois vai para os anteriores.
  const cancelledAhead = (r: RideWithRsvps) => isCancelled(r) && Date.parse(r.endsAt) > now.getTime();
  const upcoming = all.filter((r) => !isFinished(r, now) && !isCancelled(r));
  const agenda = all.filter((r) => (!isFinished(r, now) || cancelledAhead(r)));
  const past = all.filter((r) => isFinished(r, now) && !cancelledAhead(r)).reverse();

  return (
    <div className="page">
      <NavBar
        title="Rolês"
        right={
          <Link className="circle-btn tap create-btn" data-tour="criar-role" to="/roles/novo" aria-label="Criar rolê" style={{ marginRight: 6 }}>
            <Icon name="plus" size={18} strokeWidth={2.6} />
          </Link>
        }
      />
      <h1 className="large-title">Rolês</h1>
      <p className="large-sub">{club.club.name}</p>
      <div className="pad" style={{ marginBottom: 16 }}>
        <Segmented label="Filtrar rolês" value={tab} onChange={setTab} options={[['next', `Próximos · ${upcoming.length}`], ['past', 'Anteriores']]} />
      </div>

      {rides.isLoading && <Skeleton inset rows={3} />}
      {tab === 'next' && rides.isSuccess && <Upcoming rides={agenda} me={me} clubId={clubId} />}
      {tab === 'next' && rides.isSuccess && (
        <Link className="card inset row lift" to="/amigos" style={{ marginTop: 16, minHeight: 60, color: 'inherit' }}>
          <span className="icon-tile" style={{ background: 'var(--maybe)' }}>
            <Icon name="addPerson" size={18} />
          </span>
          <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
            <span className="row-title">Rolês com os amigos</span>
            <span className="row-sub">Fora do clube, com quem você chamar pelo link</span>
          </span>
          <Icon name="chevron" size={8} style={{ width: 8, height: 14, color: 'var(--label3)' }} />
        </Link>
      )}
      {tab === 'past' && rides.isSuccess && <Past rides={past} me={me} clubId={clubId} />}
    </div>
  );
}

/* ----------------------------- Próximos ----------------------------- */

function Upcoming({ rides, me, clubId }: { rides: RideWithRsvps[]; me: string; clubId: string }) {
  const hero = rides.find((r) => !isCancelled(r));
  const rest = rides.filter((r) => r !== hero);
  if (!hero && rest.length === 0) {
    return (
      <div className="enter card inset empty">
        <span className="add-plus"><Icon name="roles" size={24} /></span>
        <strong>Nenhum rolê marcado</strong>
        Crie o próximo e o clube todo fica sabendo.
        <Link className="btn pill" to="/roles/novo" style={{ marginTop: 6 }}>
          <Icon name="plus" size={16} />
          Criar rolê
        </Link>
      </div>
    );
  }
  return (
    <div className="enter stack">
      {hero && <HeroRide ride={hero} me={me} clubId={clubId} />}
      {rest.length > 0 && (
        <>
          <h2 className="caption">Na agenda</h2>
          <ol className="agenda inset" aria-label="Próximos rolês">
            {rest.map((r, i) => {
              const prev = rest[i - 1];
              const newMonth = !prev || new Date(prev.startsAt).getMonth() !== new Date(r.startsAt).getMonth();
              return <AgendaItem key={r.id} ride={r} me={me} showMonth={newMonth} last={i === rest.length - 1} />;
            })}
          </ol>
        </>
      )}
    </div>
  );
}

function HeroRide({ ride, me, clubId }: { ride: RideWithRsvps; me: string; clubId: string }) {
  const { map } = useMemberMap(clubId);
  const rsvp = useRsvp(ride.id, clubId);
  const mine: RsvpStatus | undefined = rsvp.isPending ? rsvp.variables : statusOf(ride, me);
  const confirmed = mine === 'vou';
  const people = going(ride).filter((r) => r.userId !== me);
  const count = people.length + (confirmed ? 1 : 0);
  const stops = midStops(ride).length;

  return (
    <div className="card inset hero-ride">
      <Link to={`/roles/${ride.id}`} className="hero-photo" aria-label={`Abrir ${ride.title}`}>
        <Photo url={ride.coverUrl} position="50% 55%" style={{ position: 'absolute', inset: 0 }} />
        <span className="gradient-bottom" style={{ height: 120 }} />
        <span className="chip white" style={{ position: 'absolute', left: 12, top: 12 }}>
          <Icon name="clock" size={13} />
          {fmt.relativeDays(ride.startsAt)}
        </span>
        <span className="hero-title">
          <span className="hero-kicker">{fmt.rideKicker(ride.startsAt)}</span>
          <span className="hero-name">{ride.title}</span>
        </span>
      </Link>
      <div className="stack gap-12" style={{ padding: '14px 16px 16px' }}>
        <RouteLine ride={ride} />
        <div className="ride-facts">
          <span><b>{fmt.number(rideDistance(ride))}</b> km</span>
          <span><b>{stops}</b> {stops === 1 ? 'parada' : 'paradas'}</span>
          <span><b>{ROAD[ride.roadType]}</b></span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="grow" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <Faces size={28} people={people.slice(0, 4).map((r) => ({ name: map.get(r.userId)?.profile.name ?? '?', url: map.get(r.userId)?.profile.avatarUrl ?? null }))} />
            <span className="muted" style={{ fontSize: 14 }}>{count} {count === 1 ? 'vai' : 'vão'}</span>
          </span>
          <button
            key={String(confirmed)}
            className={`btn md ${confirmed ? 'going pop' : ''}`}
            style={{ padding: '0 18px' }}
            aria-pressed={confirmed}
            onClick={() => rsvp.mutate(confirmed ? 'talvez' : 'vou')}
          >
            {confirmed && <Icon name="check" size={17} />}
            {confirmed ? 'Você vai' : 'Vou'}
          </button>
        </div>
      </div>
    </div>
  );
}

function AgendaItem({ ride, me, showMonth, last }: { ride: RideWithRsvps; me: string; showMonth: boolean; last: boolean }) {
  const d = new Date(ride.startsAt);
  const mine = statusOf(ride, me);
  const n = going(ride).length;
  return (
    <li className="agenda-item">
      <span className="agenda-date" aria-hidden="true">
        <span className="agenda-mon">{showMonth ? fmt.calendarBadge(ride.startsAt).mon : ''}</span>
        <span className="agenda-day">{d.getDate()}</span>
        <span className="agenda-wd">{fmt.weekdayShort(ride.startsAt)}</span>
      </span>
      <span className={`agenda-rail ${last ? 'last' : ''}`} aria-hidden="true">
        <span className={`agenda-dot ${mine === 'vou' ? 'going' : mine === 'talvez' ? 'maybe' : ''}`}>{mine === 'vou' && <Icon name="check" size={10} strokeWidth={3.2} />}</span>
      </span>
      <Link className="agenda-card card lift" to={`/roles/${ride.id}`}>
        <Photo url={ride.coverUrl} position="50% 55%" style={{ width: 64, height: 64, borderRadius: 12, flexShrink: 0 }} />
        <span className="grow stack" style={{ gap: 2, minWidth: 0 }}>
          <span className="agenda-title ellipsis">{ride.title}</span>
          {destination(ride) && <span className="muted ellipsis" style={{ fontSize: 14 }}>até {shortPlace(destination(ride)!.name)}</span>}
          <span className="muted" style={{ fontSize: 13 }}>
            {fmt.time(ride.startsAt)} · {fmt.km(rideDistance(ride))} · {n} {n === 1 ? 'vai' : 'vão'}
          </span>
        </span>
        {isCancelled(ride) ? (
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--red)' }}>Cancelado</span>
        ) : mine && (
          <span className={`status-tag ${mine}`}>{mine === 'vou' ? 'Vou' : mine === 'talvez' ? 'Talvez' : 'Não vou'}</span>
        )}
      </Link>
    </li>
  );
}

/* ----------------------------- Anteriores ----------------------------- */

const MONTH_INITIAL = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const PAGE = 12;

function Past({ rides, me, clubId }: { rides: RideWithRsvps[]; me: string; clubId: string }) {
  const posts = usePosts(clubId);
  const [mineOnly, setMineOnly] = useState<'all' | 'mine'>('all');
  const [limit, setLimit] = useState(PAGE);
  const now = new Date();
  const year = now.getFullYear();

  const wentTo = (r: RideWithRsvps) => r.rsvps.some((x) => x.userId === me && attended(x));
  const photosOf = (rideId: string) => (posts.data ?? []).filter((p) => p.rideId === rideId).reduce((n, p) => n + p.photos.length, 0);

  const inYear = rides.filter((r) => new Date(r.startsAt).getFullYear() === year && !isCancelled(r));
  const yearKm = inYear.reduce((n, r) => n + rideDistance(r), 0);
  const riders = inYear.reduce((n, r) => n + r.rsvps.filter(attended).length, 0);
  const avgRiders = inYear.length ? Math.round(riders / inYear.length) : 0;
  const mineCount = rides.filter(wentTo).length;

  const list = mineOnly === 'mine' ? rides.filter(wentTo) : rides;
  const shown = list.slice(0, limit);
  const groups: Array<[string, RideWithRsvps[]]> = [];
  for (const r of shown) {
    const k = fmt.monthTitle(r.startsAt);
    const g = groups[groups.length - 1];
    if (g && g[0] === k) g[1].push(r);
    else groups.push([k, [r]]);
  }

  return (
    <div className="enter stack">
      <YearCard year={year} rides={inYear} km={yearKm} avgRiders={avgRiders} />

      <div className="pad" style={{ marginTop: 20 }}>
        <Segmented label="Quais rolês" value={mineOnly} onChange={(v) => { setMineOnly(v); setLimit(PAGE); }} options={[['all', 'Todos'], ['mine', `Que eu fui · ${mineCount}`]]} />
      </div>

      {list.length === 0 && (
        <div className="card inset empty" style={{ marginTop: 12 }}>
          {mineOnly === 'mine' ? 'Os rolês em que você for aparecem aqui.' : 'Os rolês que já aconteceram aparecem aqui.'}
        </div>
      )}

      {groups.map(([month, items]) => (
        <section key={month}>
          <h2 className="caption">{month}</h2>
          <div className="card inset">
            {items.map((r) => {
              const ph = photosOf(r.id);
              const n = r.rsvps.filter(attended).length;
              return (
                <Link key={r.id} className="list-item past-item" to={`/roles/${r.id}`}>
                  {r.coverUrl ? (
                    <Photo url={r.coverUrl} style={{ width: 52, height: 52, borderRadius: 12, flexShrink: 0, alignSelf: 'center' }} />
                  ) : (
                    <span className="km-tile" aria-hidden="true">
                      <b>{fmt.number(rideDistance(r))}</b>
                      km
                    </span>
                  )}
                  <span className="body">
                    <span className="grow stack" style={{ gap: 2, minWidth: 0 }}>
                      <span className="ellipsis" style={{ fontSize: 16, fontWeight: 600 }}>{r.title}</span>
                      <span className="muted ellipsis" style={{ fontSize: 13 }}>
                        {isCancelled(r) ? (
                          <>
                            {fmt.dayLabel(r.startsAt)} · <span style={{ color: 'var(--red)', fontWeight: 600 }}>Cancelado</span>
                          </>
                        ) : (
                          [fmt.dayLabel(r.startsAt), fmt.km(rideDistance(r)), fmt.plural(n, 'piloto', 'pilotos'), ph ? fmt.plural(ph, 'foto', 'fotos') : null].filter(Boolean).join(' · ')
                        )}
                      </span>
                    </span>
                    {wentTo(r) && (
                      <span className="went-check" title="Você foi" aria-label="Você foi">
                        <Icon name="check" size={12} strokeWidth={3.2} />
                      </span>
                    )}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}

      {list.length > limit && (
        <button className="btn fill tinted inset" style={{ marginTop: 16 }} onClick={() => setLimit(limit + PAGE)}>
          Mostrar mais {Math.min(PAGE, list.length - limit)}
        </button>
      )}
    </div>
  );
}

/** Resumo do ano: km do clube em destaque e km por mês em barras. Tocar numa barra mostra o mês. */
function YearCard({ year, rides, km, avgRiders }: { year: number; rides: RideWithRsvps[]; km: number; avgRiders: number }) {
  const byMonth = Array.from({ length: 12 }, (_, m) => rides.filter((r) => new Date(r.startsAt).getMonth() === m));
  const kmByMonth = byMonth.map((rs) => rs.reduce((n, r) => n + rideDistance(r), 0));
  const max = Math.max(1, ...kmByMonth);
  const best = kmByMonth.indexOf(Math.max(...kmByMonth));
  const [sel, setSel] = useState<number | null>(null);
  const nowMonth = new Date().getMonth();

  const focus = sel ?? null;
  return (
    <div className="card inset p16 year-card">
      <span className="kicker">Em {year}</span>
      <div className="year-head" aria-live="polite">
        {focus === null ? (
          <>
            <span className="year-km">{fmt.number(km)} <small>km</small></span>
            <span className="muted" style={{ fontSize: 14 }}>
              {fmt.plural(rides.length, 'rolê', 'rolês')} · média de {fmt.plural(avgRiders, 'piloto', 'pilotos')}
            </span>
          </>
        ) : (
          <>
            <span className="year-km">{fmt.number(kmByMonth[focus] ?? 0)} <small>km</small></span>
            <span className="muted" style={{ fontSize: 14 }}>
              {fmt.monthName(focus)} · {fmt.plural(byMonth[focus]?.length ?? 0, 'rolê', 'rolês')}
            </span>
          </>
        )}
      </div>

      <div className="bars" role="group" aria-label={`Quilômetros por mês em ${year}`}>
        {kmByMonth.map((v, m) => (
          <button
            key={m}
            type="button"
            className={`bar ${sel === m ? 'sel' : ''} ${m > nowMonth ? 'future' : ''}`}
            aria-label={`${fmt.monthName(m)}: ${fmt.km(v)}`}
            aria-pressed={sel === m}
            onClick={() => setSel(sel === m ? null : m)}
            onMouseEnter={() => setSel(m)}
            onMouseLeave={() => setSel(null)}
          >
            <span className="bar-track">
              {m === best && v > 0 && sel === null && <span className="bar-label">{fmt.number(v)}</span>}
              <span className="bar-fill" style={{ height: v ? `${Math.max((v / max) * 84, 4)}%` : 0, animationDelay: `${m * 30}ms` }} />
            </span>
            <span className="bar-m">{MONTH_INITIAL[m]}</span>
          </button>
        ))}
      </div>
      <table className="visually-hidden">
        <caption>Quilômetros do clube por mês em {year}</caption>
        <tbody>
          {kmByMonth.map((v, m) => (
            <tr key={m}><th scope="row">{fmt.monthName(m)}</th><td>{fmt.km(v)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
