import { describe, expect, it } from 'vitest';
import { commuteDaysInMonth, commuteEstimate, daysText, pendingCommutes } from './commute';
import { DemoApi, memoryStore } from './demo/demoApi';
import type { Commute, CommuteLog, MotoEntry } from './types';

const commute = (extra: Partial<Commute> = {}): Commute => ({
  id: 'c1', userId: 'me', motoId: 'm1', name: 'Trabalho', kmPerDay: 100, days: [1, 2, 3, 4, 5], remindAt: '18:30', active: true, startsOn: '2026-12-01', ...extra
});
const log = (date: string, done = true): CommuteLog => ({ id: date, commuteId: 'c1', userId: 'me', date, done, km: done ? 100 : 0 });

describe('daysText', () => {
  it('resume os dias comuns', () => {
    expect(daysText([1, 2, 3, 4, 5])).toBe('Seg a sex');
    expect(daysText([0, 1, 2, 3, 4, 5, 6])).toBe('Todo dia');
    expect(daysText([6, 0])).toBe('Sáb e dom');
    expect(daysText([1, 3, 5])).toBe('Seg, qua e sex');
  });
});

describe('pendingCommutes', () => {
  // Quarta, 16/12/2026.
  it('hoje só pergunta depois da hora do lembrete', () => {
    const logs = ['2026-12-15', '2026-12-14', '2026-12-11', '2026-12-10'].map((d) => log(d));
    expect(pendingCommutes([commute()], logs, new Date(2026, 11, 16, 17, 0))).toEqual([]);
    expect(pendingCommutes([commute()], logs, new Date(2026, 11, 16, 18, 30)).map((p) => p.date)).toEqual(['2026-12-16']);
  });
  it('cobra dias sem resposta, pula fim de semana e respeita o início', () => {
    const p = pendingCommutes([commute({ startsOn: '2026-12-11' })], [], new Date(2026, 11, 16, 9, 0));
    expect(p.map((x) => x.date)).toEqual(['2026-12-15', '2026-12-14', '2026-12-11']);
  });
  it('ignora trajeto pausado e dias já respondidos (feito ou não)', () => {
    expect(pendingCommutes([commute({ active: false })], [], new Date(2026, 11, 16, 20))).toEqual([]);
    const p = pendingCommutes([commute({ startsOn: '2026-12-15' })], [log('2026-12-15', false)], new Date(2026, 11, 16, 20));
    expect(p.map((x) => x.date)).toEqual(['2026-12-16']);
  });
});

describe('commuteEstimate', () => {
  it('conta os dias do mês e estima o gasto pelo consumo e preço do litro', () => {
    expect(commuteDaysInMonth({ days: [1, 2, 3, 4, 5] }, new Date(2026, 11, 1))).toBe(23);
    const fill = (odo: number, date: string): MotoEntry => ({
      id: date, motoId: 'm1', userId: 'me', kind: 'abastecimento', date, odometerKm: odo, costCents: 6000, liters: 10, fullTank: true, items: [], note: null, createdAt: ''
    });
    const e = commuteEstimate(commute(), [fill(1000, '2026-12-01'), fill(1250, '2026-12-08')], new Date(2026, 11, 10));
    // 25 km/l, R$ 6,00/l: 100 km = 4 l = R$ 24 por dia.
    expect(e).toMatchObject({ kmPerMonth: 2300, litersPerDay: 4, costPerDayCents: 2400, costPerMonthCents: 55200 });
  });
  it('sem abastecimentos, não inventa gasto', () => {
    expect(commuteEstimate(commute(), [])).toMatchObject({ costPerDayCents: null, costPerMonthCents: null });
  });
});

describe('DemoApi.answerCommute', () => {
  it('soma no odômetro, desfaz ao mudar a resposta e não cria km de ranking', async () => {
    const api = new DemoApi(memoryStore(), { now: () => new Date(2026, 11, 16, 20) });
    api.signInAs('rafael');
    const [moto] = await api.listMotos('rafael');
    const c = await api.saveCommute({ id: null, motoId: moto!.id, name: 'Teste', kmPerDay: 50, days: [3], remindAt: '18:00', active: true });
    const before = moto!.odometerKm ?? 0;
    const credits = (await api.kmCredits('lobos')).length;
    await api.answerCommute(c.id, '2026-12-16', true);
    expect((await api.listMotos('rafael')).find((m) => m.id === moto!.id)?.odometerKm).toBe(before + 50);
    await api.answerCommute(c.id, '2026-12-16', false);
    expect((await api.listMotos('rafael')).find((m) => m.id === moto!.id)?.odometerKm).toBe(before);
    expect((await api.kmCredits('lobos')).length).toBe(credits);
  });
});
