import { describe, expect, it } from 'vitest';
import { googleMapsUrl, nextStop, wazeUrl } from './navigation';
import { isRoundTrip, routeLabel, turnaround } from './rides';
import type { Stop } from './types';

const stop = (id: string, kind: Stop['kind'], position: number, name: string, km: number, lat?: number, lon?: number): Stop => ({
  id,
  kind,
  position,
  name,
  km,
  time: '7:00',
  stayMin: null,
  photoUrl: null,
  lat: lat ?? null,
  lon: lon ?? null
});

const rio = stop('a', 'saida', 0, 'Praça Saens Peña, Rio de Janeiro', 0, -22.924, -43.232);
const petropolis = stop('b', 'parada', 1, 'Petrópolis, RJ', 68, -22.505, -43.178);
const itaipava = stop('c', 'parada', 2, 'Itaipava, RJ', 85, -22.386, -43.139);
const volta = stop('d', 'chegada', 3, 'Praça Saens Peña, Rio de Janeiro', 170, -22.9241, -43.2321);

describe('bate e volta', () => {
  it('reconhece pela chegada no mesmo lugar da saída', () => {
    expect(isRoundTrip({ stops: [rio, petropolis, itaipava, volta] })).toBe(true);
    expect(isRoundTrip({ stops: [rio, petropolis, { ...itaipava, kind: 'chegada' }] })).toBe(false);
  });

  it('sem coordenadas, compara o nome', () => {
    const semGps = [rio, petropolis, volta].map((s) => ({ ...s, lat: null, lon: null }));
    expect(isRoundTrip({ stops: semGps })).toBe(true);
  });

  it('o resumo diz até onde vai e que volta', () => {
    expect(turnaround({ stops: [rio, petropolis, itaipava, volta] })?.name).toBe('Itaipava, RJ');
    expect(routeLabel({ stops: [rio, petropolis, itaipava, volta] })).toBe('Rio de Janeiro a Itaipava, ida e volta');
    expect(routeLabel({ stops: [rio, { ...itaipava, kind: 'chegada' }] })).toBe('Rio de Janeiro a Itaipava');
  });
});

describe('navegação', () => {
  it('Google Maps com saída, chegada e paradas no meio', () => {
    const url = new URL(googleMapsUrl([volta, itaipava, rio, petropolis])!);
    expect(url.searchParams.get('origin')).toBe('-22.924000,-43.232000');
    expect(url.searchParams.get('destination')).toBe('-22.924100,-43.232100');
    expect(url.searchParams.get('waypoints')).toBe('-22.505000,-43.178000|-22.386000,-43.139000');
  });

  it('sem coordenadas, usa o nome do lugar', () => {
    const url = new URL(wazeUrl({ name: 'Café em Areal', lat: null, lon: null }));
    expect(url.searchParams.get('q')).toBe('Café em Areal');
    expect(new URL(wazeUrl(petropolis)).searchParams.get('ll')).toBe('-22.505000,-43.178000');
  });

  it('próxima parada: encontro antes da saída, a seguinte depois de um check-in', () => {
    const ride = { stops: [rio, petropolis, itaipava, volta], startsAt: '2026-12-20T10:00:00Z' };
    expect(nextStop(ride, [], new Date('2026-12-20T09:00:00Z'))?.id).toBe('a');
    expect(nextStop(ride, [], new Date('2026-12-20T10:30:00Z'))?.id).toBe('b');
    expect(nextStop(ride, [{ stopId: 'b' }], new Date('2026-12-20T11:30:00Z'))?.id).toBe('c');
    expect(nextStop(ride, [{ stopId: 'd' }])?.id).toBe('d');
  });
});
