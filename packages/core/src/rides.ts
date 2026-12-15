import type { KmCredit, Ride, RsvpRow, Stop } from './types';

export const rideDistance = (ride: Pick<Ride, 'stops'>): number =>
  ride.stops.reduce((max, s) => Math.max(max, s.km), 0);

export const midStops = (ride: Pick<Ride, 'stops'>): Stop[] =>
  sortStops(ride.stops).filter((s) => s.kind === 'parada');

export const sortStops = (stops: Stop[]): Stop[] =>
  [...stops].sort((a, b) => a.position - b.position || a.km - b.km);

export const origin = (ride: Pick<Ride, 'stops'>): Stop | undefined =>
  ride.stops.find((s) => s.kind === 'saida');

export const destination = (ride: Pick<Ride, 'stops'>): Stop | undefined =>
  ride.stops.find((s) => s.kind === 'chegada');

/** "Petrópolis a Tiradentes" */
export const routeLabel = (ride: Pick<Ride, 'stops'>): string => {
  const o = origin(ride)?.name;
  const d = destination(ride)?.name;
  if (o && d) return `${shortPlace(o)} a ${shortPlace(d)}`;
  return d ?? o ?? '';
};

/** "Posto na BR-040, Petrópolis" → "Petrópolis" */
export const shortPlace = (name: string): string => {
  const parts = name.split(',');
  return (parts[parts.length - 1] ?? name).trim();
};

export const isFinished = (ride: Pick<Ride, 'endsAt' | 'closedAt'>, now = new Date()): boolean =>
  !!ride.closedAt || new Date(ride.endsAt).getTime() <= now.getTime();

/** Janela em que o check-in manual ("Cheguei") fica disponível: 2h antes da saída até o fim. */
export const isLive = (ride: Pick<Ride, 'startsAt' | 'endsAt' | 'closedAt'>, now = new Date()): boolean => {
  if (ride.closedAt) return false;
  const t = now.getTime();
  return t >= new Date(ride.startsAt).getTime() - 2 * 3600_000 && t < new Date(ride.endsAt).getTime();
};

/** Quem conta como "foi": presença corrigida pelo organizador, senão o "vou". */
export const attended = (r: Pick<RsvpRow, 'status' | 'attended'>): boolean =>
  r.attended ?? r.status === 'vou';

/** Quilômetros de cada piloto: soma da distância dos rolês concluídos em que ele foi. */
export const kmCredits = (rides: Ride[], rsvps: RsvpRow[], now = new Date()): KmCredit[] => {
  const byId = new Map(rides.map((r) => [r.id, r]));
  const out: KmCredit[] = [];
  for (const r of rsvps) {
    const ride = byId.get(r.rideId);
    if (!ride || !isFinished(ride, now) || !attended(r)) continue;
    out.push({ userId: r.userId, rideId: ride.id, km: rideDistance(ride), date: ride.startsAt });
  }
  return out;
};

/** Soma minutos a um "HH:MM". */
export const addMinutes = (hhmm: string, minutes: number): string => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** Combina a data (YYYY-MM-DD) com um "HH:MM" local e devolve ISO. */
export const combineDateTime = (date: string, hhmm: string): string => {
  const [y, mo, d] = date.split('-').map(Number);
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return new Date(y ?? 1970, (mo ?? 1) - 1, d ?? 1, h, m).toISOString();
};

/** Saída e fim previsto de um rolê novo: data + horário da saída; último dia + horário da chegada. */
export const rideWindow = (v: { date: string; days: number; stops: Array<{ time: string }> }): { startsAt: string; endsAt: string } => {
  const [y = 1970, mo = 1, d = 1] = v.date.split('-').map(Number);
  const [sh = 7, sm = 0] = (v.stops[0]?.time ?? '7:00').split(':').map(Number);
  const [eh = 18, em = 0] = (v.stops[v.stops.length - 1]?.time ?? '18:00').split(':').map(Number);
  const start = new Date(y, mo - 1, d, sh, sm);
  const end = new Date(y, mo - 1, d + v.days - 1, eh, em);
  if (end <= start) end.setDate(end.getDate() + 1);
  return { startsAt: start.toISOString(), endsAt: end.toISOString() };
};
