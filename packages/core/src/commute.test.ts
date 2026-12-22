import { describe, expect, it } from 'vitest';
import { beforeRide, daysUntilDue, spendByMonth, type MaintStatus } from './care';
import { commuteDaysInMonth, commuteEstimate, commuteStops, commuteWeek, dailyKm, daysText, nextCommute, pendingCommutes } from './commute';
import { DemoApi, memoryStore } from './demo/demoApi';
import { commuteInput } from './schemas';
import type { Commute, CommuteLog, Moto, MotoEntry } from './types';

const commute = (extra: Partial<Commute> = {}): Commute => ({
  id: 'c1', userId: 'me', motoId: 'm1', name: 'Trabalho', kmPerDay: 100, days: [1, 2, 3, 4, 5], remindAt: '18:30', active: true, startsOn: '2026-12-01', stops: [], roundTrip: true, departAt: null, minutes: null, ...extra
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

describe('trajeto com mapa', () => {
  const now = new Date(2026, 11, 16, 9, 0); // quarta
  const p = (name: string, lat: number) => ({ name, lat, lon: -43 });
  it('sem dia fixo não cobra resposta', () => {
    expect(daysText([])).toBe('Sem dia fixo');
    expect(pendingCommutes([commute({ days: [] })], [], new Date(2026, 11, 16, 20))).toEqual([]);
  });
  it('destaque: o primeiro ativo da lista; respondido hoje, pula para o próximo dia dele', () => {
    const a = commute({ id: 'a', departAt: '08:00' });
    const b = commute({ id: 'b', departAt: '07:00' });
    expect(nextCommute([a, b], [], now)).toMatchObject({ commute: { id: 'a' }, date: '2026-12-16' });
    expect(nextCommute([{ ...a, active: false }, b], [], now)?.commute.id).toBe('b');
    expect(nextCommute([commute({ days: [3] })], [log('2026-12-16')], now)?.date).toBe('2026-12-23');
    expect(nextCommute([commute()], [log('2026-12-16')], now)?.date).toBe('2026-12-17');
    expect(nextCommute([commute({ days: [] })], [], now)?.date).toBe('2026-12-16');
    expect(nextCommute([commute({ active: false })], [], now)).toBeNull();
  });
  it('semana de domingo a sábado, só com o que foi confirmado', () => {
    const w = commuteWeek([log('2026-12-14'), log('2026-12-15', false), log('2026-12-10')], now);
    expect([w[0]!.date, w[6]!.date]).toEqual(['2026-12-13', '2026-12-19']);
    expect(w.map((d) => d.km)).toEqual([0, 100, 0, 0, 0, 0, 0]);
  });
  it('lugares viram paradas com km acumulado', () => {
    const s = commuteStops({ stops: [p('Casa', 1), p('Escola', 2), p('Trabalho', 3)] }, [4.2, 6.1]);
    expect(s.map((x) => [x.kind, x.km])).toEqual([['saida', 0], ['parada', 4], ['chegada', 10]]);
  });
  it('a entrada aceita só o km ou dois lugares ou mais, nunca um', () => {
    const base = { id: null, motoId: 'm1', name: 'Trabalho', kmPerDay: 10, days: [], remindAt: '18:30', active: true };
    expect(commuteInput.safeParse(base).success).toBe(true);
    expect(commuteInput.safeParse({ ...base, stops: [p('Casa', 1)] }).success).toBe(false);
    expect(commuteInput.safeParse({ ...base, stops: [p('Casa', 1), p('Trabalho', 2)] }).success).toBe(true);
  });
});

describe('ritmo e previsão', () => {
  const now = new Date(2026, 11, 16);
  const moto = { id: 'm1' } as Moto;
  const entry = (date: string, odometerKm: number, costCents: number | null = null) => ({ id: date, motoId: 'm1', kind: 'gasto', date, odometerKm, costCents }) as MotoEntry;
  const item = (x: Partial<MaintStatus>) => ({ state: 'ok', remainingKm: null, remainingDays: null, ...x }) as MaintStatus;
  it('km por dia pelo odômetro, com os trajetos de reserva', () => {
    expect(dailyKm(moto, [entry('2026-12-01', 1000), entry('2026-12-11', 1300)], [], now)).toBe(30);
    expect(dailyKm(moto, [entry('2026-12-10', 1000), entry('2026-12-11', 1300)], [commute({ kmPerDay: 14 })], now)).toBe(10);
    expect(dailyKm(moto, [], [], now)).toBeNull();
  });
  it('vence pelo que chegar primeiro', () => {
    expect(daysUntilDue(item({ remainingKm: 300, remainingDays: 90 }), 30)).toBe(10);
    expect(daysUntilDue(item({ remainingKm: 300 }), null)).toBeNull();
    expect(daysUntilDue(item({ remainingKm: -5, remainingDays: 90 }), 30)).toBe(-1);
  });
  it('antes do rolê só o que não aguenta os km ou a data', () => {
    const list = [item({ remainingKm: 200 }), item({ remainingKm: 900 }), item({ remainingDays: 2 }), item({ state: 'sem-registro', remainingKm: 0 })];
    expect(beforeRide(list, 400, 5)).toEqual([list[0], list[2]]);
  });
  it('gasto por mês, atravessando o ano', () => {
    const m = spendByMonth('m1', [entry('2026-11-03', 1, 500), entry('2027-01-02', 2, 700)], 3, new Date(2027, 0, 5));
    expect(m).toEqual([{ month: '2026-11', cents: 500 }, { month: '2026-12', cents: 0 }, { month: '2027-01', cents: 700 }]);
  });
});
