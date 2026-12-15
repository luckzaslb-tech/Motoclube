import { describe, expect, it } from 'vitest';
import { memberStats, ranking } from './ranking';
import { attended, kmCredits, rideWindow, addMinutes } from './rides';
import type { Ride, RsvpRow } from './types';

const ride = (id: string, km: number, endsAt: string, extra: Partial<Ride> = {}): Ride => ({
  id,
  clubId: 'c',
  title: id,
  startsAt: endsAt,
  endsAt,
  coverUrl: null,
  createdBy: 'a',
  note: null,
  roadType: 'asfalto',
  checkinsEnabled: true,
  familyLinkEnabled: true,
  closedAt: null,
  stops: [
    { id: `${id}-0`, kind: 'saida', position: 0, name: 'A', km: 0, time: '7:00', stayMin: null, photoUrl: null },
    { id: `${id}-1`, kind: 'chegada', position: 1, name: 'B', km, time: '9:00', stayMin: null, photoUrl: null }
  ],
  ...extra
});
const rsvp = (rideId: string, userId: string, status: RsvpRow['status'], att: boolean | null = null): RsvpRow => ({
  rideId,
  userId,
  status,
  attended: att,
  updatedAt: ''
});

describe('km pelo "vou"', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  const rides = [
    ride('passado', 100, '2026-12-01T12:00:00Z'),
    ride('futuro', 300, '2026-12-20T12:00:00Z'),
    ride('encerrado', 50, '2026-12-20T12:00:00Z', { closedAt: '2026-12-14T00:00:00Z' })
  ];

  it('conta só rolês concluídos em que o piloto foi', () => {
    const credits = kmCredits(rides, [
      rsvp('passado', 'ana', 'vou'),
      rsvp('passado', 'beto', 'talvez'),
      rsvp('futuro', 'ana', 'vou'),
      rsvp('encerrado', 'beto', 'vou')
    ], now);
    expect(credits.map((c) => [c.userId, c.km])).toEqual([['ana', 100], ['beto', 50]]);
  });

  it('a correção do organizador vale mais que o RSVP', () => {
    expect(attended(rsvp('x', 'a', 'vou', false))).toBe(false);
    expect(attended(rsvp('x', 'a', 'nao', true))).toBe(true);
    expect(attended(rsvp('x', 'a', 'talvez'))).toBe(false);
  });
});

describe('ranking', () => {
  const credits = [
    { userId: 'ana', rideId: '1', km: 100, date: '2026-12-01T10:00:00' },
    { userId: 'beto', rideId: '1', km: 100, date: '2026-12-01T10:00:00' },
    { userId: 'caio', rideId: '2', km: 300, date: '2026-11-01T10:00:00' },
    { userId: 'ana', rideId: '3', km: 80, date: '2025-12-01T10:00:00' }
  ];

  it('filtra pelo mês e empata posições', () => {
    const rows = ranking(credits, { year: 2026, month: 11 }, ['ana', 'beto', 'caio', 'dani']);
    expect(rows.map((r) => [r.userId, r.km, r.position])).toEqual([
      ['ana', 100, 1],
      ['beto', 100, 1],
      ['caio', 0, 3],
      ['dani', 0, 3]
    ]);
  });

  it('resume o ano do piloto', () => {
    expect(memberStats(credits, 'ana', 2026, ['ana', 'beto', 'caio'])).toEqual({ kmYear: 100, ridesYear: 1, positionYear: 2 });
    expect(memberStats(credits, 'dani', 2026, ['dani'])).toEqual({ kmYear: 0, ridesYear: 0, positionYear: null });
  });
});

describe('horários', () => {
  it('soma minutos', () => {
    expect(addMinutes('7:00', 445)).toBe('14:25');
    expect(addMinutes('23:30', 45)).toBe('0:15');
  });

  it('rolê de vários dias termina no último dia', () => {
    const w = rideWindow({ date: '2026-12-19', days: 2, stops: [{ time: '7:00' }, { time: '12:30' }] });
    const start = new Date(w.startsAt);
    const end = new Date(w.endsAt);
    expect(start.getDate()).toBe(19);
    expect(start.getHours()).toBe(7);
    expect(end.getDate()).toBe(20);
    expect(end.getHours()).toBe(12);
  });
});
