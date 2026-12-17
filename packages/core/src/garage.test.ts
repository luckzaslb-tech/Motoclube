import { describe, expect, it } from 'vitest';
import { garageStats, levelFor } from './garage';
import type { KmCredit, Moto, Ride } from './types';

const ride = (id: string, km: number, extra: Partial<Ride> = {}): Ride => ({
  id,
  clubId: 'c',
  title: id,
  startsAt: new Date(2026, 5, 6, 8, 0).toISOString(),
  endsAt: new Date(2026, 5, 6, 18, 0).toISOString(),
  coverUrl: null,
  createdBy: 'x',
  note: null,
  roadType: 'asfalto',
  checkinsEnabled: true,
  familyLinkEnabled: true,
  closedAt: null,
  stops: [
    { id: `${id}-a`, kind: 'saida', position: 0, name: 'A', km: 0, time: '8:00', stayMin: null, photoUrl: null },
    { id: `${id}-b`, kind: 'chegada', position: 1, name: 'B', km, time: '18:00', stayMin: null, photoUrl: null }
  ],
  ...extra
});
const credit = (r: Ride, userId = 'me'): KmCredit => ({ userId, rideId: r.id, km: r.stops[1]?.km ?? 0, date: r.startsAt });
const moto = (extra: Partial<Moto> = {}): Moto => ({
  id: 'm1', userId: 'me', model: 'CB 500X', nickname: null, style: null, color: null, year: null, odometerKm: null, photoUrl: null, primary: true, plan: null, ...extra
});
const badge = (s: ReturnType<typeof garageStats>, id: string) => s.badges.find((b) => b.id === id);

describe('levelFor', () => {
  it('começa no nível 1 sem km', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, title: 'Novato', fromKm: 0, toKm: 300, progress: 0 });
  });
  it('sobe de nível exatamente no limite', () => {
    expect(levelFor(299).level).toBe(1);
    expect(levelFor(300).level).toBe(2);
  });
  it('mede o progresso até o próximo nível', () => {
    expect(levelFor(650).progress).toBeCloseTo(0.5);
  });
  it('para no último nível com progresso cheio', () => {
    expect(levelFor(1_000_000)).toMatchObject({ level: 8, toKm: null, progress: 1 });
  });
});

describe('garageStats', () => {
  it('soma só os km e rolês do próprio piloto', () => {
    const a = ride('a', 200);
    const b = ride('b', 150);
    const s = garageStats([credit(a), credit(b), credit(a, 'outro')], 'me', [a, b], []);
    expect(s).toMatchObject({ km: 350, rides: 2 });
    expect(s.level.level).toBe(2);
  });

  it('desbloqueia conquistas pelo tipo de rolê', () => {
    const terra = ride('t', 320, { roadType: 'terra', startsAt: new Date(2026, 5, 6, 6, 30).toISOString() });
    const viagem = ride('v', 100, { endsAt: new Date(2026, 5, 7, 18, 0).toISOString() });
    const s = garageStats([credit(terra), credit(viagem)], 'me', [terra, viagem], []);
    expect(badge(s, 'pe-na-terra')).toMatchObject({ tier: 1, tierId: 'bronze', next: 3 });
    expect(badge(s, 'madrugador')?.unlocked).toBe(true);
    expect(badge(s, 'role-longo')).toMatchObject({ tier: 2, tierId: 'prata', next: 500 });
    expect(badge(s, 'viagem')?.unlocked).toBe(true);
    expect(badge(s, 'roles')).toMatchObject({ tier: 1, current: 2, next: 5, progress: 0.25 });
  });

  it('sobe de grau a cada meta e para na esmeralda', () => {
    const rides = Array.from({ length: 100 }, (_, i) => ride(`r${i}`, 10));
    const s = garageStats(rides.map((r) => credit(r)), 'me', rides, []);
    expect(badge(s, 'roles')).toMatchObject({ tier: 5, tierId: 'esmeralda', next: null, progress: 1 });
    const few = garageStats(rides.slice(0, 15).map((r) => credit(r)), 'me', rides, []);
    expect(badge(few, 'roles')).toMatchObject({ tier: 3, tierId: 'ouro', next: 40 });
  });

  it('não conta rolê de asfalto às 8h como terra nem madrugada', () => {
    const r = ride('r', 50);
    const s = garageStats([credit(r)], 'me', [r], []);
    expect(badge(s, 'pe-na-terra')?.unlocked).toBe(false);
    expect(badge(s, 'madrugador')?.unlocked).toBe(false);
  });

  it('conquistas da garagem vêm das motos', () => {
    const s = garageStats([], 'me', [], [
      moto({ photoUrl: 'x.jpg', year: 2020, odometerKm: 120_000 }),
      moto({ id: 'm2', primary: false })
    ]);
    expect(badge(s, 'moto-completa')).toMatchObject({ tier: 3, current: 3 });
    expect(badge(s, 'colecionador')).toMatchObject({ tier: 2, tierId: 'prata' });
    expect(badge(s, 'painel')).toMatchObject({ tier: 4, tierId: 'diamante', current: 120_000, next: 200_000 });
  });
});
