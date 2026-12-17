import { firstName } from './format';
import { destination, isFinished, origin, sortStops } from './rides';
import type { Checkin, FamilyView, Ride } from './types';

export interface FamilyRaw {
  ride: Ride;
  riderName: string;
  riderAvatar: string | null;
  clubName: string;
  /** Check-ins só do piloto dono do link. */
  checkins: Checkin[];
  companions: { count: number; avatars: string[] };
  expiresAt: string;
}

/** Monta a página da família a partir dos dados mínimos do rolê. Usado pelo demo e pelo Supabase. */
export const buildFamilyView = (raw: FamilyRaw, now = new Date()): FamilyView => {
  const { ride } = raw;
  const stops = sortStops(ride.stops);
  const byStop = new Map(raw.checkins.map((c) => [c.stopId, c.at]));
  const last = [...raw.checkins].sort((a, b) => b.at.localeCompare(a.at))[0];
  const arrived = stops.some((s) => s.kind === 'chegada' && byStop.has(s.id));
  const expired = now.getTime() >= new Date(raw.expiresAt).getTime() || isFinished(ride, now);
  const started = now.getTime() >= new Date(ride.startsAt).getTime() || raw.checkins.length > 0;

  let state: FamilyView['state'] = 'antes';
  if (expired) state = 'expirado';
  else if (arrived) state = 'chegou';
  else if (started) state = 'na-estrada';

  return {
    state,
    rider: { firstName: firstName(raw.riderName), avatarUrl: raw.riderAvatar },
    ride: {
      title: ride.title,
      startsAt: ride.startsAt,
      endsAt: ride.endsAt,
      origin: origin(ride)?.name ?? '',
      destination: destination(ride)?.name ?? ''
    },
    clubName: raw.clubName,
    stops: stops.map((s) => ({ id: s.id, kind: s.kind, name: s.name, km: s.km, time: s.time, lat: s.lat ?? null, lon: s.lon ?? null, checkedAt: byStop.get(s.id) ?? null })),
    companions: raw.companions,
    lastUpdate: last?.at ?? null
  };
};
