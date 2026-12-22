// Cuidados com a moto: manutenção, consumo, gastos e vencimentos.
// Funções puras, para a PWA e o app nativo calcularem igual.

import type { DocKind, MaintItem, MaintenancePlan, Moto, MotoDoc, MotoEntry } from './types';

export interface MaintDef {
  item: MaintItem;
  label: string;
  /** Intervalo padrão. null = não vence por esse critério. */
  km: number | null;
  months: number | null;
}

/** Intervalos padrão: um meio-termo para motos de rua. Cada piloto ajusta para a sua. */
export const MAINT_ITEMS: MaintDef[] = [
  { item: 'oleo', label: 'Óleo e filtro', km: 5000, months: 6 },
  { item: 'corrente', label: 'Lubrificar corrente', km: 1000, months: null },
  { item: 'relacao', label: 'Kit relação', km: 20000, months: null },
  { item: 'pneus', label: 'Pneus', km: 15000, months: 60 },
  { item: 'freio', label: 'Pastilhas de freio', km: 12000, months: null },
  { item: 'revisao', label: 'Revisão geral', km: 10000, months: 12 }
];

export const maintLabel = (item: MaintItem): string => MAINT_ITEMS.find((d) => d.item === item)?.label ?? item;

export const intervalFor = (item: MaintItem, plan: MaintenancePlan | null): { km: number | null; months: number | null } => {
  const def = MAINT_ITEMS.find((d) => d.item === item);
  const custom = plan?.[item];
  return custom ?? { km: def?.km ?? null, months: def?.months ?? null };
};

/** "2026-12-16" → Date local, meia-noite. */
export const parseYmd = (ymd: string): Date => {
  const [y = 1970, m = 1, d = 1] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const toYmd = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (a: Date, b: Date) => Math.round((dayStart(b).getTime() - dayStart(a).getTime()) / 86_400_000);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, d.getDate());

/** Odômetro atual: o maior entre o da moto e o dos registros. */
export const currentOdometer = (moto: Moto, entries: MotoEntry[]): number | null => {
  let km = moto.odometerKm;
  for (const e of entries) if (e.motoId === moto.id && e.odometerKm != null && (km == null || e.odometerKm > km)) km = e.odometerKm;
  return km;
};

export type CareState = 'ok' | 'perto' | 'atrasado' | 'sem-registro';

export interface MaintStatus {
  item: MaintItem;
  label: string;
  intervalKm: number | null;
  intervalMonths: number | null;
  last: { date: string; odometerKm: number | null } | null;
  /** Km que faltam (negativo = passou). null quando não dá para saber. */
  remainingKm: number | null;
  /** Dias que faltam (negativo = passou). */
  remainingDays: number | null;
  /** 0 a 1: quanto do intervalo ainda resta, pelo critério que vence primeiro. */
  health: number | null;
  state: CareState;
}

/** Quando "perto": resta 15% do intervalo ou menos. */
const NEAR = 0.15;

export const maintenanceStatus = (moto: Moto, entries: MotoEntry[], now = new Date()): { items: MaintStatus[]; score: number | null; odometerKm: number | null } => {
  const mine = entries
    .filter((e) => e.motoId === moto.id && e.kind === 'manutencao')
    .sort((a, b) => b.date.localeCompare(a.date) || (b.odometerKm ?? 0) - (a.odometerKm ?? 0));
  const odo = currentOdometer(moto, entries);

  const items = MAINT_ITEMS.map((def): MaintStatus => {
    const iv = intervalFor(def.item, moto.plan);
    const lastEntry = mine.find((e) => e.items.includes(def.item));
    const base = { item: def.item, label: def.label, intervalKm: iv.km, intervalMonths: iv.months };
    if (!lastEntry) return { ...base, last: null, remainingKm: null, remainingDays: null, health: null, state: 'sem-registro' };

    const remainingKm = iv.km != null && lastEntry.odometerKm != null && odo != null ? lastEntry.odometerKm + iv.km - odo : null;
    const remainingDays = iv.months != null ? daysBetween(now, addMonths(parseYmd(lastEntry.date), iv.months)) : null;
    const parts: number[] = [];
    if (remainingKm != null && iv.km) parts.push(remainingKm / iv.km);
    if (remainingDays != null && iv.months) parts.push(remainingDays / daysBetween(parseYmd(lastEntry.date), addMonths(parseYmd(lastEntry.date), iv.months)));
    const raw = parts.length ? Math.min(...parts) : null;
    const health = raw == null ? null : Math.max(0, Math.min(1, raw));
    const state: CareState = raw == null ? 'ok' : raw < 0 ? 'atrasado' : raw <= NEAR ? 'perto' : 'ok';
    return { ...base, last: { date: lastEntry.date, odometerKm: lastEntry.odometerKm }, remainingKm, remainingDays, health, state };
  });

  // Nota da moto: em dia vale 1, em breve 0,6, atrasado 0. Uma moto em dia no meio
  // dos intervalos tem que dar 100%, não 50%.
  const POINTS: Record<CareState, number> = { ok: 1, perto: 0.6, atrasado: 0, 'sem-registro': 0 };
  const known = items.filter((i) => i.state !== 'sem-registro');
  const score = known.length ? Math.round((known.reduce((s, i) => s + POINTS[i.state], 0) / known.length) * 100) : null;
  return { items, score, odometerKm: odo };
};

export interface FuelStats {
  /** Média de km/l, só de tanque cheio a tanque cheio. */
  avgKmL: number | null;
  lastKmL: number | null;
  fills: number;
}

/**
 * Consumo pelo método do tanque cheio: entre dois abastecimentos de tanque
 * cheio, km rodados ÷ litros colocados depois do primeiro (inclusive os
 * parciais no meio). Abastecimentos sem odômetro são ignorados.
 */
export const fuelStats = (motoId: string, entries: MotoEntry[]): FuelStats => {
  const fills = entries
    .filter((e) => e.motoId === motoId && e.kind === 'abastecimento' && e.odometerKm != null && e.liters != null)
    .sort((a, b) => (a.odometerKm ?? 0) - (b.odometerKm ?? 0));
  const segments: number[] = [];
  let startOdo: number | null = null;
  let liters = 0;
  let totalKm = 0;
  let totalL = 0;
  for (const f of fills) {
    if (startOdo == null) {
      if (f.fullTank) startOdo = f.odometerKm;
      continue;
    }
    liters += f.liters ?? 0;
    if (f.fullTank) {
      const km = (f.odometerKm ?? 0) - startOdo;
      if (km > 0 && liters > 0) {
        segments.push(km / liters);
        totalKm += km;
        totalL += liters;
      }
      startOdo = f.odometerKm;
      liters = 0;
    }
  }
  return {
    avgKmL: totalL > 0 ? totalKm / totalL : null,
    lastKmL: segments[segments.length - 1] ?? null,
    fills: fills.length
  };
};

export interface SpendSummary {
  monthCents: number;
  yearCents: number;
  /** No ano, por tipo de registro. */
  byKind: Record<MotoEntry['kind'], number>;
  /** Custo por km rodado no ano (todos os gastos ÷ km entre o primeiro e o último registro com odômetro). */
  perKmCents: number | null;
}

export const spendSummary = (motoId: string | null, entries: MotoEntry[], now = new Date()): SpendSummary => {
  const y = now.getFullYear();
  const m = now.getMonth();
  const byKind: SpendSummary['byKind'] = { abastecimento: 0, manutencao: 0, gasto: 0 };
  let monthCents = 0;
  let yearCents = 0;
  let minOdo = Infinity;
  let maxOdo = -Infinity;
  for (const e of entries) {
    if (motoId && e.motoId !== motoId) continue;
    const d = parseYmd(e.date);
    if (d.getFullYear() !== y) continue;
    const c = e.costCents ?? 0;
    yearCents += c;
    byKind[e.kind] += c;
    if (d.getMonth() === m) monthCents += c;
    if (e.odometerKm != null) {
      minOdo = Math.min(minOdo, e.odometerKm);
      maxOdo = Math.max(maxOdo, e.odometerKm);
    }
  }
  const km = maxOdo - minOdo;
  return { monthCents, yearCents, byKind, perKmCents: km >= 100 ? yearCents / km : null };
};

export const DOC_KINDS: Array<[DocKind, string]> = [
  ['ipva', 'IPVA'],
  ['licenciamento', 'Licenciamento'],
  ['seguro', 'Seguro'],
  ['cnh', 'CNH'],
  ['outro', 'Outro']
];

export const docLabel = (d: Pick<MotoDoc, 'kind' | 'title'>): string =>
  d.kind === 'outro' ? (d.title ?? 'Documento') : (DOC_KINDS.find(([k]) => k === d.kind)?.[1] ?? d.kind);

/** Vencimento: "perto" a 30 dias ou menos. */
export const docStatus = (doc: Pick<MotoDoc, 'dueDate'>, now = new Date()): { days: number; state: Exclude<CareState, 'sem-registro'> } => {
  const days = daysBetween(now, parseYmd(doc.dueDate));
  return { days, state: days < 0 ? 'atrasado' : days <= 30 ? 'perto' : 'ok' };
};

/** Quantas coisas pedem atenção (manutenção atrasada/perto e documentos vencidos/perto). Vai na aba. */
export const careAlerts = (motos: Moto[], entries: MotoEntry[], docs: MotoDoc[], now = new Date()): number => {
  let n = 0;
  for (const m of motos) n += maintenanceStatus(m, entries, now).items.filter((i) => i.state === 'atrasado' || i.state === 'perto').length;
  const ids = new Set(motos.map((m) => m.id));
  for (const d of docs) if ((d.motoId === null || ids.has(d.motoId)) && docStatus(d, now).state !== 'ok') n++;
  return n;
};

/** Em quantos dias o item vence, juntando o prazo e o ritmo de uso. Negativo = já passou. */
export const daysUntilDue = (s: Pick<MaintStatus, 'remainingKm' | 'remainingDays'>, kmPerDay: number | null): number | null => {
  const byKm = s.remainingKm == null ? null : s.remainingKm < 0 ? -1 : kmPerDay ? Math.floor(s.remainingKm / kmPerDay) : null;
  const both = [byKm, s.remainingDays].filter((x): x is number => x != null);
  return both.length ? Math.min(...both) : null;
};

/** O que já está vencido, ou venceria no meio de um rolê de `km` que termina daqui a `days` dias. */
export const beforeRide = (items: MaintStatus[], km: number, days: number): MaintStatus[] =>
  items.filter((i) => i.state !== 'sem-registro' && ((i.remainingKm != null && i.remainingKm < km) || (i.remainingDays != null && i.remainingDays < days)));

/** Gasto de cada um dos últimos `n` meses, do mais antigo para o atual. */
export const spendByMonth = (motoId: string, entries: MotoEntry[], n = 6, now = new Date()): Array<{ month: string; cents: number }> =>
  Array.from({ length: n }, (_, i) => {
    const month = toYmd(new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1)).slice(0, 7);
    return { month, cents: entries.filter((e) => e.motoId === motoId && e.date.startsWith(month)).reduce((s, e) => s + (e.costCents ?? 0), 0) };
  });

/** R$ 1.234,56 */
export const money = (cents: number): string =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });

/** Arredondado para reais, para caber nos cartões: R$ 605 */
export const moneyShort = (cents: number): string =>
  (Math.round(cents / 100)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

/** 17.0999 → "17,1" */
export const litersText = (l: number): string => l.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

/** "123,45" ou "123.45" ou "R$ 1.234,5" → centavos. */
export const parseMoney = (s: string): number | null => {
  const clean = s.replace(/[^\d,.]/g, '');
  if (!clean) return null;
  const lastSep = Math.max(clean.lastIndexOf(','), clean.lastIndexOf('.'));
  const hasCents = lastSep >= 0 && clean.length - lastSep - 1 <= 2;
  const int = hasCents ? clean.slice(0, lastSep).replace(/[,.]/g, '') : clean.replace(/[,.]/g, '');
  const dec = hasCents ? clean.slice(lastSep + 1).padEnd(2, '0') : '00';
  const v = Number(int || '0') * 100 + Number(dec);
  return Number.isFinite(v) ? v : null;
};
