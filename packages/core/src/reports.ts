// Relatórios da diretoria: quem está devendo, quem anda sumido dos rolês e a
// prestação de contas do mês. Tudo calculado aqui, com os dados que a
// diretoria já lê (membros, mensalidades, caixa e rolês).

import { addMonths, duesState, monthKey } from './finance';
import { attended, isCancelled, isFinished } from './rides';
import type { CashEntry, DuesPayment, DuesSettings, Member, MedicalCard, Ride, RsvpRow } from './types';

/* ------------------------------ Mensalidade ------------------------------ */

export interface DuesDebt {
  userId: string;
  /** Meses vencidos sem pagamento, do mais antigo ao mais novo. */
  overdue: string[];
  /** Meses em que a pessoa avisou que pagou e falta a diretoria confirmar. */
  informed: string[];
  /** Quanto falta pagar, no valor atual da mensalidade. */
  owedCents: number;
}

/**
 * Meses que cada membro devia ter pago: do mês em que o clube começou a cobrar
 * (ou do mês em que a pessoa entrou, o que vier depois) até o mês atual. O mês
 * atual só conta depois do dia do vencimento.
 */
export const duesDebts = (members: Array<Pick<Member, 'userId' | 'joinedAt'>>, payments: DuesPayment[], dues: DuesSettings, today = new Date()): DuesDebt[] => {
  if (dues.amountCents == null) return [];
  const current = monthKey(today);
  const since = dues.since ?? current;
  const byKey = new Map(payments.map((p) => [`${p.userId}|${p.month}`, p]));
  return members
    .map((m) => {
      const joined = monthKey(new Date(m.joinedAt));
      const overdue: string[] = [];
      const informed: string[] = [];
      for (let month = joined > since ? joined : since; month <= current; month = addMonths(month, 1)) {
        const st = duesState(byKey.get(`${m.userId}|${month}`), month, dues.dueDay, today);
        if (st === 'atrasado') overdue.push(month);
        if (st === 'informado') informed.push(month);
      }
      return { userId: m.userId, overdue, informed, owedCents: overdue.length * (dues.amountCents ?? 0) };
    })
    .sort((a, b) => b.overdue.length - a.overdue.length || b.informed.length - a.informed.length);
};

/* ------------------------------- Frequência ------------------------------- */

export interface Attendance {
  userId: string;
  went: number;
  /** Rolês do período que aconteceram depois de a pessoa entrar. */
  possible: number;
  /** 0 a 100; null quando não houve rolê para ela no período. */
  pct: number | null;
  /** Data do último rolê em que foi. */
  lastRide: string | null;
}

/**
 * Presença de cada membro nos rolês do clube que já aconteceram desde `from`.
 * Rolê cancelado não conta; vale a presença corrigida pelo organizador.
 */
export const attendanceReport = (
  members: Array<Pick<Member, 'userId' | 'joinedAt'>>,
  rides: Array<Ride & { rsvps: RsvpRow[] }>,
  from: Date,
  now = new Date()
): Attendance[] => {
  const done = rides.filter((r) => isFinished(r, now) && !isCancelled(r) && new Date(r.startsAt) >= from && new Date(r.startsAt) <= now);
  const all = rides.filter((r) => isFinished(r, now) && !isCancelled(r));
  return members
    .map((m) => {
      const mine = done.filter((r) => r.startsAt >= m.joinedAt);
      const went = mine.filter((r) => r.rsvps.some((x) => x.userId === m.userId && attended(x))).length;
      const last = all
        .filter((r) => r.rsvps.some((x) => x.userId === m.userId && attended(x)))
        .map((r) => r.startsAt)
        .sort()
        .at(-1);
      return { userId: m.userId, went, possible: mine.length, pct: mine.length ? Math.round((went / mine.length) * 100) : null, lastRide: last ?? null };
    })
    .sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101) || a.went - b.went);
};

/* --------------------------- Prestação de contas --------------------------- */

export interface StatementLine {
  date: string;
  kind: 'entrada' | 'saida';
  description: string;
  amountCents: number;
}

export interface MonthStatement {
  month: string;
  openingCents: number;
  duesCents: number;
  duesCount: number;
  inCents: number;
  outCents: number;
  closingCents: number;
  /** Lançamentos do mês, com as mensalidades somadas numa linha só. */
  lines: StatementLine[];
}

/** Mês em que o dinheiro da mensalidade entrou: a confirmação; sem ela, o próprio mês. */
const duesCashMonth = (p: DuesPayment) => (p.confirmedAt ? monthKey(new Date(p.confirmedAt)) : p.month);
const ymdOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Saldo inicial, o que entrou e saiu no mês e o saldo final. */
export const monthStatement = (month: string, cash: CashEntry[], payments: DuesPayment[]): MonthStatement => {
  const paid = payments.filter((p) => p.status === 'confirmado');
  const sum = (xs: Array<{ amountCents: number }>) => xs.reduce((s, x) => s + x.amountCents, 0);
  const before = (key: string) => key < month;
  const opening =
    sum(paid.filter((p) => before(duesCashMonth(p)))) +
    sum(cash.filter((e) => e.kind === 'entrada' && before(e.date.slice(0, 7)))) -
    sum(cash.filter((e) => e.kind === 'saida' && before(e.date.slice(0, 7))));
  const duesHere = paid.filter((p) => duesCashMonth(p) === month);
  const cashHere = cash.filter((e) => e.date.slice(0, 7) === month);
  const inCents = sum(cashHere.filter((e) => e.kind === 'entrada'));
  const outCents = sum(cashHere.filter((e) => e.kind === 'saida'));
  const duesCents = sum(duesHere);
  const lines: StatementLine[] = cashHere.map((e) => ({ date: e.date, kind: e.kind, description: e.description, amountCents: e.amountCents }));
  if (duesHere.length) {
    const last = duesHere.map((p) => (p.confirmedAt ? ymdOf(p.confirmedAt) : `${month}-01`)).sort().at(-1) ?? `${month}-01`;
    lines.push({ date: last, kind: 'entrada', description: `Mensalidades (${duesHere.length})`, amountCents: duesCents });
  }
  lines.sort((a, b) => a.date.localeCompare(b.date));
  return { month, openingCents: opening, duesCents, duesCount: duesHere.length, inCents, outCents, closingCents: opening + duesCents + inCents - outCents, lines };
};

/* ---------------------------------- CSV ---------------------------------- */

/**
 * Planilha em CSV que o Excel em português abre direto: separador ";",
 * vírgula decimal e quebra de linha do Windows. O BOM vai no download.
 */
export const toCsv = (rows: Array<Array<string | number | null | undefined>>): string =>
  rows
    .map((row) =>
      row
        .map((cell) => {
          const t = cell == null ? '' : typeof cell === 'number' ? String(cell).replace('.', ',') : cell;
          return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
        })
        .join(';')
    )
    .join('\r\n');

/** Centavos → "50,00" para planilha (sem "R$", para dar para somar). */
export const csvMoney = (cents: number): string => (cents / 100).toFixed(2).replace('.', ',');

/* ------------------------------- Ficha médica ------------------------------- */

/** A ficha tem o mínimo para ajudar num acidente: tipo sanguíneo e contato. */
export const cardComplete = (c: Pick<MedicalCard, 'bloodType' | 'emergencyPhone'> | null | undefined): boolean => !!c?.bloodType && !!c.emergencyPhone;

/** Idade em anos na data de hoje. */
export const ageOn = (birthDate: string, today = new Date()): number => {
  const [y = 0, m = 1, d = 1] = birthDate.split('-').map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
  return age;
};

/** "24999991234" → "(24) 99999-1234" */
export const formatPhone = (digits: string): string => {
  const d = digits.replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return digits;
};

/** Aniversariantes do mês (mês 0 a 11), pelo dia. */
export const birthdaysIn = <T extends { birthDate: string | null }>(people: T[], month: number): T[] =>
  people
    .filter((p) => p.birthDate && Number(p.birthDate.slice(5, 7)) === month + 1)
    .sort((a, b) => (a.birthDate ?? '').slice(8).localeCompare((b.birthDate ?? '').slice(8)));
