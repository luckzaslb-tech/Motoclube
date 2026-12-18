import { describe, expect, it } from 'vitest';
import { DemoApi, memoryStore } from './demoApi';

const now = new Date('2026-12-15T10:00:00');
const make = () => new DemoApi(memoryStore(), { now: () => now });

describe('mensalidade e caixa', () => {
  it('membro informa que pagou, vê só o dele, e a diretoria confirma', async () => {
    const api = make();
    api.signInAs('juliana');
    const before = await api.listDues('lobos', '2026-12');
    expect(before.every((p) => p.userId === 'juliana')).toBe(true);
    await api.informDuesPaid('lobos', '2026-12');
    expect((await api.listDues('lobos', '2026-12')).find((p) => p.userId === 'juliana')?.status).toMatch(/informado|confirmado/);
    await expect(api.setDuesPaid('lobos', 'juliana', '2026-12', true)).rejects.toThrow('diretores');

    api.signInAs('rafael');
    const all = await api.listDues('lobos', '2026-12');
    expect(new Set(all.map((p) => p.userId)).size).toBeGreaterThan(1);
    await api.setDuesPaid('lobos', 'juliana', '2026-12', true);
    expect((await api.listDues('lobos', '2026-12')).find((p) => p.userId === 'juliana')?.status).toBe('confirmado');
  });

  it('saldo soma mensalidades confirmadas e lançamentos; só diretoria lança', async () => {
    const api = make();
    api.signInAs('rafael');
    const s0 = await api.cashSummary('lobos');
    const e = await api.addCashEntry({ clubId: 'lobos', kind: 'saida', amountCents: 10000, description: 'Adesivos', date: '2026-12-15' });
    expect((await api.cashSummary('lobos')).balanceCents).toBe(s0.balanceCents - 10000);
    await api.deleteCashEntry(e.id);
    expect((await api.cashSummary('lobos')).balanceCents).toBe(s0.balanceCents);

    await api.setDuesPaid('lobos', 'carla', '2026-12', false);
    const s1 = await api.cashSummary('lobos');
    await api.setDuesPaid('lobos', 'carla', '2026-12', true);
    expect((await api.cashSummary('lobos')).balanceCents).toBe(s1.balanceCents + 5000);

    api.signInAs('juliana');
    expect((await api.cashSummary('lobos')).balanceCents).toBeGreaterThan(0);
    await expect(api.addCashEntry({ clubId: 'lobos', kind: 'entrada', amountCents: 100, description: 'x2', date: '2026-12-15' })).rejects.toThrow('diretores');
  });

  it('diretoria muda valor, vencimento e Pix', async () => {
    const api = make();
    api.signInAs('marcos');
    const c = await api.updateDues('lobos', { amountCents: 6000, dueDay: 5, pixKey: ' 21999990000 ' });
    expect(c.dues).toMatchObject({ amountCents: 6000, dueDay: 5, pixKey: '21999990000' });
    api.signInAs('juliana');
    await expect(api.updateDues('lobos', { amountCents: 1, dueDay: 5, pixKey: null })).rejects.toThrow('diretores');
  });
});
