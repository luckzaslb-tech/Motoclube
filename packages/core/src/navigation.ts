// Links para seguir o rolê num app de navegação.
// Google Maps leva a rota inteira com as paradas; o Waze só navega até um ponto por vez.

import { sortStops } from './rides';
import type { Checkin, Ride, Stop } from './types';

/** O Google Maps aceita até 9 paradas no meio do caminho num link. */
export const MAPS_MAX_WAYPOINTS = 9;

const where = (s: Pick<Stop, 'name' | 'lat' | 'lon'>): string =>
  s.lat != null && s.lon != null ? `${s.lat.toFixed(6)},${s.lon.toFixed(6)}` : s.name;

/** Rota inteira no Google Maps, da saída à chegada, passando pelas paradas (até 9). */
export const googleMapsUrl = (stops: Stop[]): string | null => {
  const s = sortStops(stops);
  const first = s[0];
  const last = s[s.length - 1];
  if (!first || !last || s.length < 2) return null;
  const params = new URLSearchParams({ api: '1', origin: where(first), destination: where(last), travelmode: 'driving' });
  const mids = s.slice(1, -1).slice(0, MAPS_MAX_WAYPOINTS);
  if (mids.length) params.set('waypoints', mids.map(where).join('|'));
  return `https://www.google.com/maps/dir/?${params}`;
};

/** Waze navegando até uma parada. */
export const wazeUrl = (stop: Pick<Stop, 'name' | 'lat' | 'lon'>): string => {
  const params = new URLSearchParams({ navigate: 'yes' });
  if (stop.lat != null && stop.lon != null) params.set('ll', `${stop.lat.toFixed(6)},${stop.lon.toFixed(6)}`);
  else params.set('q', stop.name);
  return `https://waze.com/ul?${params}`;
};

/**
 * Para onde o piloto vai agora: antes da saída, o ponto de encontro; depois de
 * um check-in, a parada seguinte; já na estrada sem check-in, a primeira parada.
 */
export const nextStop = (ride: Pick<Ride, 'stops' | 'startsAt'>, myCheckins: Array<Pick<Checkin, 'stopId'>>, now = new Date()): Stop | undefined => {
  const s = sortStops(ride.stops);
  const done = new Set(myCheckins.map((c) => c.stopId));
  let last = -1;
  s.forEach((x, i) => {
    if (done.has(x.id)) last = i;
  });
  if (last >= 0) return s[last + 1] ?? s[s.length - 1];
  return now.getTime() < Date.parse(ride.startsAt) ? s[0] : (s[1] ?? s[0]);
};
