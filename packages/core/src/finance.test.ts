import { describe, expect, it } from 'vitest';
import { addMonths, brl, cashSummary, duesState, monthKey, monthLabel, parseBrl } from './finance';

describe('meses', () => {
  it('chave, soma e nome do mês', () => {
    expect(monthKey(new Date(2026, 11, 15))).toBe('2026-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(monthLabel('2026-12', 2026)).toBe('dezembro');
    expect(monthLabel('2027-01', 2026)).toBe('janeiro de 2027');
  });
});

describe('dinheiro', () => {
  it('formata e lê reais', () => {
    expect(brl(5000)).toBe('R$ 50,00');
    expect(brl(123456)).toBe('R$ 1.234,56');
    expect(parseBrl('50')).toBe(5000);
    expect(parseBrl('50,5')).toBe(5050);
    expect(parseBrl('R$ 1.234,56')).toBe(123456);
    expect(parseBrl('1234,56')).toBe(123456);
    expect(parseBrl('abc')).toBeNull();
    expect(parseBrl('10,999')).toBeNull();
  });
});

describe('mensalidade', () => {
  const today = new Date(2026, 11, 15);
  it('pago, informado, aberto e atrasado', () => {
    expect(duesState({ status: 'confirmado' }, '2026-12', 10, today)).toBe('pago');
    expect(duesState({ status: 'informado' }, '2026-12', 10, today)).toBe('informado');
    expect(duesState(undefined, '2026-12', 20, today)).toBe('aberto');
    expect(duesState(undefined, '2026-12', 10, today)).toBe('atrasado');
    expect(duesState(undefined, '2026-11', 28, today)).toBe('atrasado');
    expect(duesState(undefined, '2027-01', 10, today)).toBe('aberto');
  });
  it('saldo conta só mensalidade confirmada', () => {
    const s = cashSummary(
      [
        { kind: 'entrada', amountCents: 10000 },
        { kind: 'saida', amountCents: 3000 }
      ],
      [
        { status: 'confirmado', amountCents: 5000 },
        { status: 'informado', amountCents: 5000 }
      ]
    );
    expect(s).toEqual({ balanceCents: 12000, duesCents: 5000, inCents: 10000, outCents: 3000 });
  });
});
