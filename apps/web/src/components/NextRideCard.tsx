import { fmt, midStops, rideDistance, routeLabel, type RideWithRsvps } from '@role/core';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMemberMap } from '../lib/queries';
import { WeatherLine } from './RideExtras';
import { Faces, Photo } from './ui';

/**
 * O cartão do próximo rolê, igual onde ele aparecer (Clube, Perfil):
 * capa com "em X dias", data, título, rota e quem confirmou.
 * `footer` recebe ações (confirmar presença, link da família) abaixo do cartão.
 */
export function NextRideCard({ ride, clubId, footer, action }: { ride: RideWithRsvps; clubId: string; footer?: ReactNode; action?: ReactNode }) {
  const { map } = useMemberMap(clubId);
  const now = new Date();
  const going = ride.rsvps.filter((x) => x.status === 'vou');
  return (
    <div className="card r18">
      <Link className="lift" to={`/roles/${ride.id}`} style={{ display: 'block', color: 'inherit' }}>
        <div style={{ position: 'relative', height: 160 }}>
          <Photo url={ride.coverUrl} position="50% 55%" style={{ position: 'absolute', inset: 0 }} />
          <span className="chip white" style={{ position: 'absolute', left: 12, top: 12 }}>{fmt.relativeDays(ride.startsAt, now)}</span>
        </div>
        <div className="stack" style={{ padding: '14px 16px 0', gap: 4 }}>
          <span className="kicker">{fmt.rideKicker(ride.startsAt)}</span>
          <span style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.01em' }}>{ride.title}</span>
          <span className="muted" style={{ fontSize: 15 }}>
            {routeLabel(ride)} · {fmt.km(rideDistance(ride))} · {fmt.plural(midStops(ride).length, 'parada', 'paradas')}
          </span>
          <WeatherLine ride={ride} />
        </div>
      </Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px 16px' }}>
            <Faces size={26} people={going.slice(0, 4).map((r) => ({ name: map.get(r.userId)?.profile.name ?? '?', url: map.get(r.userId)?.profile.avatarUrl ?? null }))} />
            <span className="muted" style={{ fontSize: 14 }}>{fmt.plural(going.length, 'confirmado', 'confirmados')}</span>
        {action && <span style={{ marginLeft: 'auto' }}>{action}</span>}
      </div>
      {footer && <div className="stack gap-10" style={{ padding: '0 16px 16px' }}>{footer}</div>}
    </div>
  );
}
