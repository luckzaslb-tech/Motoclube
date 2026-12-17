import { fmt, isCancelled, isFinished, kmCredits, midStops, rideDistance, attended, type RideWithRsvps } from '@role/core';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { CalBadge, Chevron, Faces, Loading, NavBar, Photo, Segmented } from '../components/ui';
import { useMemberMap, usePosts, useRides } from '../lib/queries';
import { useClub } from '../lib/session';

export function Roles() {
  const { club, clubId, me } = useClub();
  const [tab, setTab] = useState<'next' | 'past'>('next');
  const rides = useRides(clubId);
  const posts = usePosts(clubId);
  const { map } = useMemberMap(clubId);
  const now = new Date();

  const all = rides.data ?? [];
  const upcoming = all.filter((r) => !isFinished(r, now));
  const cancelledAhead = (r: RideWithRsvps) => isCancelled(r) && Date.parse(r.endsAt) > now.getTime();
  const past = all.filter((r) => isFinished(r, now) && !cancelledAhead(r)).reverse();
  const [hero, ...active] = upcoming;
  const rest = [...active, ...all.filter(cancelledAhead)].sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const going = (r: RideWithRsvps) => r.rsvps.filter((x) => x.status === 'vou');
  const myStatus = (r: RideWithRsvps) => r.rsvps.find((x) => x.userId === me)?.status;

  const byMonth = new Map<string, RideWithRsvps[]>();
  for (const r of rest) {
    const k = fmt.monthTitle(r.startsAt);
    byMonth.set(k, [...(byMonth.get(k) ?? []), r]);
  }

  // Números do ano (aba Anteriores)
  const year = now.getFullYear();
  const pastYear = past.filter((r) => new Date(r.startsAt).getFullYear() === year && !isCancelled(r));
  const credits = kmCredits(pastYear, pastYear.flatMap((r) => r.rsvps), now);
  const clubKm = pastYear.reduce((n, r) => n + rideDistance(r), 0);
  const avg = pastYear.length ? Math.round(credits.length / pastYear.length) : 0;
  const photosOf = (rideId: string) => (posts.data ?? []).filter((p) => p.rideId === rideId).reduce((n, p) => n + p.photos.length, 0);

  return (
    <div className="page">
      <NavBar
        title="Rolês"
        right={
          <Link className="btn pill" to="/roles/novo" style={{ marginRight: 4, padding: '0 14px 0 10px' }}>
            <Icon name="plus" size={16} />
            Criar
          </Link>
        }
      />
      <h1 className="large-title">Rolês</h1>
      <p className="large-sub">{club.club.name}</p>
      <div className="pad" style={{ marginBottom: 18 }}>
        <Segmented label="Filtrar rolês" value={tab} onChange={setTab} options={[['next', 'Próximos'], ['past', 'Anteriores']]} />
      </div>

      {rides.isLoading && <Loading />}

      {tab === 'next' && !rides.isLoading && (
        <div className="enter stack">
          {!hero && (
            <div className="card inset empty">
              <strong>Nenhum rolê marcado</strong>
              Crie o próximo e o clube todo fica sabendo.
            </div>
          )}
          {hero && (
            <Link className="lift inset" to={`/roles/${hero.id}`} style={{ height: 300, borderRadius: 22, overflow: 'hidden', position: 'relative', color: '#fff' }}>
              <Photo url={hero.coverUrl} position="50% 55%" style={{ position: 'absolute', inset: 0 }} />
              <div className="gradient-bottom" style={{ height: 190, background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.66))' }} />
              <StatusChip status={myStatus(hero)} />
              <div className="stack" style={{ position: 'absolute', left: 18, right: 18, bottom: 18, gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600, letterSpacing: '0.02em', color: 'rgba(255,255,255,0.88)' }}>{fmt.rideKicker(hero.startsAt)}</span>
                <span style={{ fontSize: 30, lineHeight: 1.08, fontWeight: 700, letterSpacing: '-0.025em' }}>{hero.title}</span>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                  <span style={{ fontSize: 15, color: 'rgba(255,255,255,0.9)' }}>
                    {fmt.km(rideDistance(hero))} · {fmt.plural(midStops(hero).length, 'parada', 'paradas')}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: 'rgba(255,255,255,0.9)' }}>
                    <Faces
                      size={24}
                      overlap={7}
                      border="#fff"
                      people={going(hero).slice(0, 3).map((r) => ({ name: map.get(r.userId)?.profile.name ?? '?', url: map.get(r.userId)?.profile.avatarUrl ?? null }))}
                    />
                    {going(hero).length} {going(hero).length === 1 ? 'vai' : 'vão'}
                  </span>
                </div>
              </div>
            </Link>
          )}
          {[...byMonth.entries()].map(([month, items]) => (
            <section key={month}>
              <h2 className="caption" style={{ marginTop: 26 }}>{month}</h2>
              <div className="card r16 inset">
                {items.map((r) => (
                  <Link key={r.id} className="list-item" to={`/roles/${r.id}`}>
                    <CalBadge iso={r.startsAt} />
                    <span className="body">
                      <span className="grow stack" style={{ gap: 2 }}>
                        <span style={{ fontSize: 16, fontWeight: 600 }}>{r.title}</span>
                        <span className="muted" style={{ fontSize: 14 }}>
                          {fmt.weekdayShort(r.startsAt)} · {fmt.time(r.startsAt)} · {fmt.km(rideDistance(r))}
                        </span>
                      </span>
                      {isCancelled(r) ? (
                        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--red)' }}>Cancelado</span>
                      ) : (
                        <span className="muted" style={{ fontSize: 14 }}>{going(r).length} {going(r).length === 1 ? 'vai' : 'vão'}</span>
                      )}
                      <Chevron />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {tab === 'past' && !rides.isLoading && (
        <div className="enter stack gap-12">
          <div className="stats inset">
            <Stat v={String(pastYear.length)} k={`rolês em ${year}`} />
            <Stat v={fmt.number(clubKm)} k="km do clube" />
            <Stat v={String(avg)} k="por rolê" />
          </div>
          {past.length === 0 && <div className="card inset empty">Os rolês que já aconteceram aparecem aqui.</div>}
          {past.slice(0, 40).map((r) => {
            const riders = r.rsvps.filter(attended).length;
            const ph = photosOf(r.id);
            return (
              <Link key={r.id} className="lift inset card r16" to={`/roles/${r.id}`} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: 10 }}>
                <Photo url={r.coverUrl} style={{ width: 72, height: 72, borderRadius: 12, flexShrink: 0 }} />
                <span className="grow stack" style={{ gap: 3 }}>
                  <span className="muted" style={{ fontSize: 13 }}>{fmt.dayLabel(r.startsAt)}</span>
                  <span style={{ fontSize: 16, fontWeight: 600 }}>{r.title}</span>
                  <span className="muted" style={{ fontSize: 14 }}>
                    {isCancelled(r) ? (
                      <span style={{ color: 'var(--red)', fontWeight: 600 }}>Cancelado</span>
                    ) : (
                      [fmt.km(rideDistance(r)), fmt.plural(riders, 'piloto', 'pilotos'), ph ? fmt.plural(ph, 'foto', 'fotos') : null].filter(Boolean).join(' · ')
                    )}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Stat({ v, k }: { v: string; k: string }) {
  return (
    <div className="stat" style={{ borderRadius: 14 }}>
      <span className="v" style={{ fontSize: 22 }}>{v}</span>
      <span className="k">{k}</span>
    </div>
  );
}

function StatusChip({ status }: { status?: string }) {
  if (!status) return null;
  const [text, color] = status === 'vou' ? ['Você vai', 'var(--go)'] : status === 'talvez' ? ['Você marcou talvez', 'var(--maybe)'] : ['Você não vai', '#8E8E93'];
  return (
    <span className="chip white" style={{ position: 'absolute', left: 14, top: 14, height: 28, padding: '0 12px', borderRadius: 14 }}>
      <span className="dot" style={{ background: color }} />
      {text}
    </span>
  );
}
