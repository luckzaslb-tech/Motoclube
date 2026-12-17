import { describe, expect, it } from 'vitest';
import { careAlerts, docStatus, fuelStats, maintenanceStatus, money, parseMoney, spendSummary } from './care';
import type { Moto, MotoDoc, MotoEntry } from './types';

const NOW = new Date(2026, 11, 16, 10, 0);
const moto = (extra: Partial<Moto> = {}): Moto => ({
  id: 'm1', userId: 'me', model: 'CB 500X', nickname: null, style: null, color: null, year: 2022, odometerKm: 30000, photoUrl: null, primary: true, plan: null, ...extra
});
let n = 0;
const entry = (e: Partial<MotoEntry>): MotoEntry => ({
  id: `e${++n}`, motoId: 'm1', userId: 'me', kind: 'manutencao', date: '2026-12-01', odometerKm: null, costCents: null, liters: null, fullTank: false, items: [], note: null, createdAt: '', ...e
});
const item = (s: ReturnType<typeof maintenanceStatus>, id: string) => s.items.find((i) => i.item === id);

describe('maintenanceStatus', () => {
  it('item sem registro fica "sem-registro" e fora da nota', () => {
    const s = maintenanceStatus(moto(), [], NOW);
    expect(item(s, 'oleo')?.state).toBe('sem-registro');
    expect(s.score).toBeNull();
  });

  it('conta os km que faltam pelo último registro', () => {
    const s = maintenanceStatus(moto(), [entry({ items: ['oleo'], odometerKm: 27000, date: '2026-11-01' })], NOW);
    expect(item(s, 'oleo')).toMatchObject({ remainingKm: 2000, state: 'ok' });
  });

  it('fica "perto" com 15% ou menos do intervalo', () => {
    const s = maintenanceStatus(moto(), [entry({ items: ['oleo'], odometerKm: 25700, date: '2026-12-01' })], NOW);
    expect(item(s, 'oleo')).toMatchObject({ remainingKm: 700, state: 'perto' });
    const s2 = maintenanceStatus(moto(), [entry({ items: ['oleo'], odometerKm: 25800, date: '2026-12-01' })], NOW);
    expect(item(s2, 'oleo')).toMatchObject({ remainingKm: 800, state: 'ok' });
  });

  it('atrasa pela data mesmo com km sobrando', () => {
    const s = maintenanceStatus(moto(), [entry({ items: ['oleo'], odometerKm: 29500, date: '2026-05-01' })], NOW);
    expect(item(s, 'oleo')?.state).toBe('atrasado');
    expect(item(s, 'oleo')?.remainingDays).toBeLessThan(0);
  });

  it('usa o intervalo que o piloto ajustou', () => {
    const m = moto({ plan: { oleo: { km: 10000, months: null } } });
    const s = maintenanceStatus(m, [entry({ items: ['oleo'], odometerKm: 25000, date: '2025-01-01' })], NOW);
    expect(item(s, 'oleo')).toMatchObject({ remainingKm: 5000, remainingDays: null, state: 'ok' });
  });

  it('o odômetro atual é o maior entre a moto e os registros', () => {
    const s = maintenanceStatus(moto({ odometerKm: 30000 }), [
      entry({ items: ['corrente'], odometerKm: 30000 }),
      entry({ kind: 'abastecimento', odometerKm: 31200, liters: 10, fullTank: true })
    ], NOW);
    expect(s.odometerKm).toBe(31200);
    expect(item(s, 'corrente')).toMatchObject({ remainingKm: -200, state: 'atrasado' });
  });

  it('o registro mais recente vale', () => {
    const s = maintenanceStatus(moto(), [
      entry({ items: ['oleo'], odometerKm: 20000, date: '2026-01-01' }),
      entry({ items: ['oleo', 'freio'], odometerKm: 29000, date: '2026-12-01' })
    ], NOW);
    expect(item(s, 'oleo')?.remainingKm).toBe(4000);
    expect(item(s, 'freio')?.last?.odometerKm).toBe(29000);
  });
});

describe('nota de saúde', () => {
  it('moto em dia no meio dos intervalos tem 100%', () => {
    const s = maintenanceStatus(moto(), [entry({ items: ['oleo', 'freio'], odometerKm: 28000, date: '2026-11-01' })], NOW);
    expect(s.score).toBe(100);
  });
  it('em breve pesa 0,6 e atrasado 0', () => {
    const s = maintenanceStatus(moto(), [
      entry({ items: ['freio'], odometerKm: 28000, date: '2026-11-01' }),
      entry({ items: ['oleo'], odometerKm: 25700, date: '2026-12-01' }),
      entry({ items: ['corrente'], odometerKm: 28000, date: '2026-12-01' })
    ], NOW);
    expect(s.score).toBe(Math.round((1 + 0.6 + 0) / 3 * 100));
  });
});

describe('fuelStats', () => {
  it('calcula de tanque cheio a tanque cheio, somando os parciais', () => {
    const s = fuelStats('m1', [
      entry({ kind: 'abastecimento', odometerKm: 1000, liters: 15, fullTank: true }),
      entry({ kind: 'abastecimento', odometerKm: 1150, liters: 5, fullTank: false }),
      entry({ kind: 'abastecimento', odometerKm: 1400, liters: 15, fullTank: true }),
      entry({ kind: 'abastecimento', odometerKm: 1700, liters: 12, fullTank: true })
    ]);
    // 400 km / 20 L = 20; 300 km / 12 L = 25; média ponderada 700 / 32
    expect(s.lastKmL).toBeCloseTo(25);
    expect(s.avgKmL).toBeCloseTo(700 / 32);
    expect(s.fills).toBe(4);
  });

  it('sem dois tanques cheios não tem média', () => {
    const s = fuelStats('m1', [entry({ kind: 'abastecimento', odometerKm: 1000, liters: 15, fullTank: true })]);
    expect(s.avgKmL).toBeNull();
  });
});

describe('spendSummary', () => {
  it('soma mês e ano por tipo', () => {
    const s = spendSummary('m1', [
      entry({ kind: 'abastecimento', date: '2026-12-02', costCents: 10000, odometerKm: 30000 }),
      entry({ kind: 'manutencao', date: '2026-06-02', costCents: 50000, odometerKm: 25000 }),
      entry({ kind: 'gasto', date: '2025-12-02', costCents: 99900 })
    ], NOW);
    expect(s).toMatchObject({ monthCents: 10000, yearCents: 60000, byKind: { abastecimento: 10000, manutencao: 50000, gasto: 0 } });
    expect(s.perKmCents).toBeCloseTo(60000 / 5000);
  });
});

describe('documentos', () => {
  const doc = (dueDate: string): MotoDoc => ({ id: 'd', userId: 'me', motoId: null, kind: 'cnh', title: null, dueDate, note: null });
  it('vencido, perto e ok', () => {
    expect(docStatus(doc('2026-12-10'), NOW)).toMatchObject({ days: -6, state: 'atrasado' });
    expect(docStatus(doc('2027-01-10'), NOW)).toMatchObject({ days: 25, state: 'perto' });
    expect(docStatus(doc('2027-06-10'), NOW).state).toBe('ok');
  });
  it('careAlerts soma manutenção e documentos', () => {
    const n = careAlerts([moto()], [entry({ items: ['corrente'], odometerKm: 28000 })], [doc('2026-12-20')], NOW);
    expect(n).toBe(2);
  });
});

describe('dinheiro', () => {
  it('lê valores do jeito que se digita', () => {
    expect(parseMoney('123,45')).toBe(12345);
    expect(parseMoney('1.234,5')).toBe(123450);
    expect(parseMoney('R$ 80')).toBe(8000);
    expect(parseMoney('')).toBeNull();
  });
  it('formata em reais', () => {
    expect(money(123450).replace(/\s/g, ' ')).toBe('R$ 1.234,50');
    expect(money(8000).replace(/\s/g, ' ')).toBe('R$ 80');
  });
});
