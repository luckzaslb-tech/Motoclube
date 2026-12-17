import { straightKm } from './geo';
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

type Place = Pick<Stop, 'name' | 'lat' | 'lon'>;
const located = (s: Place): s is Place & { lat: number; lon: number } => s.lat != null && s.lon != null;

/** Mesmo lugar: até 500 m de distância, ou o mesmo nome quando falta coordenada. */
export const samePlace = (a: Place, b: Place): boolean =>
  located(a) && located(b) ? straightKm(a, b) < 0.5 : a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

/** Bate e volta: a chegada é o mesmo lugar da saída. */
export const isRoundTrip = (ride: Pick<Ride, 'stops'>): boolean => {
  const s = sortStops(ride.stops);
  const o = s[0];
  const d = s[s.length - 1];
  return s.length >= 3 && o?.kind === 'saida' && d?.kind === 'chegada' && samePlace(o, d);
};

/** Até onde o bate e volta vai: a parada mais longe da saída (ou a última, sem coordenadas). */
export const turnaround = (ride: Pick<Ride, 'stops'>): Stop | undefined => {
  const s = sortStops(ride.stops);
  const o = s[0];
  const mids = s.filter((x) => x.kind === 'parada');
  if (o && located(o) && mids.length && mids.every(located)) {
    return mids.reduce((far, x) => (straightKm(o, x as Place & { lat: number; lon: number }) > straightKm(o, far as Place & { lat: number; lon: number }) ? x : far));
  }
  return mids[mids.length - 1];
};

/** "Petrópolis a Tiradentes"; "Rio de Janeiro a Itaipava, ida e volta" */
export const routeLabel = (ride: Pick<Ride, 'stops'>): string => {
  const o = origin(ride)?.name;
  const turn = isRoundTrip(ride) ? turnaround(ride)?.name : undefined;
  if (o && turn) return `${shortPlace(o)} a ${shortPlace(turn)}, ida e volta`;
  const d = destination(ride)?.name;
  if (o && d) return `${shortPlace(o)} a ${shortPlace(d)}`;
  return d ?? o ?? '';
};

/** "Posto na BR-040, Petrópolis" → "Petrópolis"; "Tiradentes, MG" → "Tiradentes" */
export const shortPlace = (name: string): string => {
  const parts = name.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length > 1 && /^[A-Z]{2}$/.test(parts[parts.length - 1] ?? '')) parts.pop();
  return parts[parts.length - 1] ?? name.trim();
};

export const isCancelled = (ride: Pick<Ride, 'cancelledAt'>): boolean => !!ride.cancelledAt;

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
    if (!ride || !isFinished(ride, now) || isCancelled(ride) || !attended(r)) continue;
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
