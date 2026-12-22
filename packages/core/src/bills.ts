// Rachar a conta do rolê. O app só organiza: o Pix vai direto de quem deve
// para quem pagou. Aqui ficam a divisão, a situação e o Pix copia e cola.

import type { Bill, BillShare } from './types';

/** Divide centavos por pesos sem perder nenhum: os que sobram vão um para cada, do começo. */
export const splitCents = (total: number, weights: number[]): number[] => {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (sum <= 0) return weights.map(() => 0);
  const out = weights.map((w) => Math.floor((total * w) / sum));
  let left = total - out.reduce((s, x) => s + x, 0);
  for (let i = 0; left > 0; i = (i + 1) % out.length) {
    if (!weights[i]) continue;
    out[i] = (out[i] ?? 0) + 1;
    left--;
  }
  return out;
};

export interface SplitPart {
  userId: string;
  /** Quantas pessoas ela paga (ela e quem veio na garupa). */
  people: number;
  /** Valor combinado à parte, em centavos. null = entra na divisão. */
  fixedCents: number | null;
}

export interface SplitResult {
  totalCents: number;
  shares: Array<{ userId: string; people: number; amountCents: number }>;
  /** Quanto dá para cada pessoa que entrou na divisão igual (arredondado para baixo). */
  eachCents: number;
  /** Por que não fecha, ou null se está tudo certo. Positivo: falta; negativo: passou. */
  diffCents: number;
}

/**
 * `mode` 'total': o valor é o da conta, dividido entre quem não tem valor à
 * parte. 'cada': o valor já é o de cada pessoa, como o restaurante passou.
 */
export const splitBill = (mode: 'total' | 'cada', cents: number, parts: SplitPart[]): SplitResult => {
  const equal = parts.filter((p) => p.fixedCents == null);
  const people = equal.reduce((s, p) => s + p.people, 0);
  const fixed = parts.reduce((s, p) => s + (p.fixedCents ?? 0), 0);
  if (mode === 'cada') {
    const shares = parts.map((p) => ({ userId: p.userId, people: p.people, amountCents: p.fixedCents ?? cents * p.people }));
    return { totalCents: shares.reduce((s, x) => s + x.amountCents, 0), shares, eachCents: cents, diffCents: 0 };
  }
  const rest = cents - fixed;
  const values = splitCents(Math.max(0, rest), equal.map((p) => p.people));
  let i = 0;
  const shares = parts.map((p) => ({ userId: p.userId, people: p.people, amountCents: p.fixedCents ?? values[i++] ?? 0 }));
  return { totalCents: cents, shares, eachCents: people ? Math.floor(Math.max(0, rest) / people) : 0, diffCents: rest < 0 || !equal.length ? rest : 0 };
};

export interface BillStatus {
  /** Quem deve (fora quem pagou a conta). */
  debtors: BillShare[];
  paid: number;
  /** O que ainda não foi confirmado, em centavos. */
  openCents: number;
  waiting: BillShare[];
  toConfirm: BillShare[];
  done: boolean;
}

export const billStatus = (b: Bill): BillStatus => {
  const debtors = b.shares.filter((s) => s.userId !== b.payerId);
  const waiting = debtors.filter((s) => s.status === 'aberto');
  const toConfirm = debtors.filter((s) => s.status === 'informado');
  return {
    debtors,
    paid: debtors.length - waiting.length - toConfirm.length,
    openCents: [...waiting, ...toConfirm].reduce((s, x) => s + x.amountCents, 0),
    waiting,
    toConfirm,
    done: !waiting.length && !toConfirm.length
  };
};

/** O que esta conta espera de mim: pagar a minha parte, confirmar quem pagou, ou nada. */
export const billTask = (b: Bill, me: string): 'pagar' | 'confirmar' | null => {
  if (b.payerId === me) return b.shares.some((s) => s.userId !== me && s.status === 'informado') ? 'confirmar' : null;
  return b.shares.some((s) => s.userId === me && s.status === 'aberto') ? 'pagar' : null;
};

// ---------- Pix ----------

export type PixKind = 'celular' | 'cpf' | 'email' | 'aleatoria';

const digits = (s: string) => s.replace(/\D/g, '');

const checkDigit = (nums: string, weights: number[]) => {
  const r = weights.reduce((s, w, i) => s + w * Number(nums[i]), 0) % 11;
  return r < 2 ? 0 : 11 - r;
};
const validCpf = (d: string) =>
  d.length === 11 &&
  !/^(\d)\1+$/.test(d) &&
  checkDigit(d, [10, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[9]) &&
  checkDigit(d, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[10]);
const validCnpj = (d: string) =>
  d.length === 14 &&
  !/^(\d)\1+$/.test(d) &&
  checkDigit(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[12]) &&
  checkDigit(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[13]);

/** A chave no formato que o banco espera, ou null se não for válida para o tipo. */
export const normalizePix = (kind: PixKind, text: string): string | null => {
  const t = text.trim();
  if (kind === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) && t.length <= 77 ? t.toLowerCase() : null;
  if (kind === 'aleatoria') return /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(t) ? t.toLowerCase() : null;
  const d = digits(t);
  if (kind === 'cpf') return validCpf(d) || validCnpj(d) ? d : null;
  // Celular: DDD + 9 dígitos, com ou sem o 55.
  const local = d.length === 13 && d.startsWith('55') ? d.slice(2) : d;
  return /^[1-9][1-9]9\d{8}$/.test(local) ? `+55${local}` : null;
};

/** Tipo de uma chave já no formato do banco. */
export const pixKindOf = (key: string): PixKind => (key.startsWith('+') ? 'celular' : key.includes('@') ? 'email' : /^\d+$/.test(key) ? 'cpf' : 'aleatoria');

/** A chave de um jeito fácil de conferir: "(24) 99999-1234". */
export const pixText = (key: string): string => {
  const kind = pixKindOf(key);
  if (kind === 'celular') return key.replace(/^\+55(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  if (kind === 'cpf') return key.length === 11 ? key.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : key.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return key;
};

const crc16 = (s: string) => {
  let crc = 0xffff;
  for (const ch of s) {
    crc ^= ch.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

/** Os campos do código só aceitam texto simples, sem acento. */
const plain = (s: string, max: number) =>
  s.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();

/** Pix copia e cola (padrão BR Code do Banco Central), já com o valor. */
export const pixCode = (v: { key: string; name: string; city?: string | null; amountCents?: number | null }): string => {
  const f = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;
  const body =
    f('00', '01') +
    f('26', f('00', 'br.gov.bcb.pix') + f('01', v.key)) +
    f('52', '0000') +
    f('53', '986') +
    (v.amountCents ? f('54', (v.amountCents / 100).toFixed(2)) : '') +
    f('58', 'BR') +
    f('59', plain(v.name, 25) || 'ROLE') +
    f('60', plain((v.city ?? '').split(',')[0]!, 15) || 'BRASIL') +
    f('62', f('05', '***')) +
    '6304';
  return body + crc16(body);
};
