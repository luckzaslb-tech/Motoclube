import type { CashEntry, CashSummary, DuesPayment } from './types';

/** "YYYY-MM" do mês da data, no fuso de quem usa. */
export const monthKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export const addMonths = (key: string, n: number): string => {
  const [y = 0, m = 1] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return monthKey(d);
};

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "2026-12" → "dezembro de 2026"; sem o ano quando é o ano de referência. */
export const monthLabel = (key: string, refYear?: number): string => {
  const [y = 0, m = 1] = key.split('-').map(Number);
  const name = MONTHS[m - 1] ?? '';
  return y === refYear ? name : `${name} de ${y}`;
};

/** Centavos → "R$ 50,00". */
export const brl = (cents: number): string =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 }).replace(/ /g, ' ');

/** "50", "50,5", "1.234,56", "R$ 50,00" → centavos. Texto que não é valor → null. */
export const parseBrl = (text: string): number | null => {
  const t = text.replace(/R\$|\s/g, '');
  if (!/^\d{1,3}(\.?\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(t)) return null;
  const [int = '0', dec = ''] = t.replace(/\./g, '').split(',');
  return Number(int) * 100 + Number(dec.padEnd(2, '0'));
};

export type DuesState = 'pago' | 'informado' | 'aberto' | 'atrasado';

/** Situação da mensalidade de um mês para uma pessoa. Atrasada: passou o dia do vencimento sem pagamento. */
export const duesState = (payment: Pick<DuesPayment, 'status'> | undefined, month: string, dueDay: number, today = new Date()): DuesState => {
  if (payment?.status === 'confirmado') return 'pago';
  if (payment?.status === 'informado') return 'informado';
  const current = monthKey(today);
  if (month < current) return 'atrasado';
  if (month > current) return 'aberto';
  return today.getDate() > dueDay ? 'atrasado' : 'aberto';
};

/** Saldo: mensalidades confirmadas + entradas − saídas. */
export const cashSummary = (entries: Array<Pick<CashEntry, 'kind' | 'amountCents'>>, dues: Array<Pick<DuesPayment, 'status' | 'amountCents'>>): CashSummary => {
  const duesCents = dues.filter((d) => d.status === 'confirmado').reduce((s, d) => s + d.amountCents, 0);
  const inCents = entries.filter((e) => e.kind === 'entrada').reduce((s, e) => s + e.amountCents, 0);
  const outCents = entries.filter((e) => e.kind === 'saida').reduce((s, e) => s + e.amountCents, 0);
  return { balanceCents: duesCents + inCents - outCents, duesCents, inCents, outCents };
};
