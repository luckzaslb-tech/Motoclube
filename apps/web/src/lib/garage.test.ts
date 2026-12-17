import { describe, expect, it } from 'vitest';
import type { MaintStatus } from '@role/core';
import { dueText, remainingText, spanText } from './garage';

const status = (extra: Partial<MaintStatus>): MaintStatus =>
  ({ item: 'oleo', label: 'Óleo', state: 'ok', remainingKm: null, remainingDays: null, health: 1, ...extra }) as MaintStatus;

describe('textos da garagem', () => {
  it('spanText escolhe dias, meses ou anos', () => {
    expect(spanText(1)).toBe('1 dia');
    expect(spanText(-14)).toBe('14 dias');
    expect(spanText(95)).toBe('3 meses');
    expect(spanText(800)).toBe('2 anos');
  });
  it('dueText fala do vencimento', () => {
    expect(dueText(0)).toBe('Vence hoje');
    expect(dueText(20)).toBe('Vence em 20 dias');
    expect(dueText(-3)).toBe('Venceu há 3 dias');
  });
  it('remainingText junta km e tempo', () => {
    expect(remainingText(status({ remainingKm: 800, remainingDays: 14 }))).toBe('Faltam 800 km ou 14 dias');
    expect(remainingText(status({ state: 'atrasado', remainingKm: -300, remainingDays: 5 }))).toBe('Passou 300 km');
    expect(remainingText(status({ state: 'sem-registro' }))).toBe('Toque para registrar a última troca');
  });
});