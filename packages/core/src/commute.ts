// Trajeto fixo: o caminho de todo dia (casa-trabalho). Fica fora de ranking,
// nível e conquistas do clube; só alimenta o odômetro da moto, e só quando a
// pessoa confirma que rodou.

import { fuelStats, parseYmd, toYmd } from './care';
import type { Commute, CommuteLog, MotoEntry } from './types';

const WD_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const WEEKDAY_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** "Seg a sex", "Todo dia", "Sáb e dom", "Seg, qua e sex". */
export const daysText = (days: number[]): string => {
  const s = [...new Set(days)].sort((a, b) => a - b);
  const key = s.join('');
  if (key === '0123456') return 'Todo dia';
  if (key === '12345') return 'Seg a sex';
  if (key === '123456') return 'Seg a sáb';
  if (key === '06') return 'Sáb e dom';
  const names = s.map((d) => WD_SHORT[d] ?? '');
  const text = names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names[0] ?? '';
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const minutesOf = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export interface PendingCommute {
  commute: Commute;
  /** YYYY-MM-DD */
  date: string;
}

/**
 * Dias de trajeto sem resposta, do mais recente para o mais antigo. Hoje só
 * entra depois da hora do lembrete. Olha no máximo `lookback` dias para trás,
 * para não virar uma lista de cobrança.
 */
export const pendingCommutes = (commutes: Commute[], logs: CommuteLog[], now = new Date(), lookback = 7): PendingCommute[] => {
  const answered = new Set(logs.map((l) => `${l.commuteId}|${l.date}`));
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const out: PendingCommute[] = [];
  for (let back = 0; back < lookback; back++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    const ymd = toYmd(d);
    for (const c of commutes) {
      if (!c.active || !c.days.includes(d.getDay()) || ymd < c.startsOn) continue;
      if (back === 0 && nowMin < minutesOf(c.remindAt)) continue;
      if (!answered.has(`${c.id}|${ymd}`)) out.push({ commute: c, date: ymd });
    }
  }
  return out;
};

/** Quantos dias do trajeto caem no mês de `now`. */
export const commuteDaysInMonth = (c: Pick<Commute, 'days'>, now = new Date()): number => {
  const y = now.getFullYear();
  const m = now.getMonth();
  const last = new Date(y, m + 1, 0).getDate();
  let n = 0;
  for (let d = 1; d <= last; d++) if (c.days.includes(new Date(y, m, d).getDay())) n++;
  return n;
};

/** Preço do litro no último abastecimento com valor, em centavos. */
export const lastFuelPrice = (motoId: string, entries: MotoEntry[]): number | null => {
  const e = entries
    .filter((x) => x.motoId === motoId && x.kind === 'abastecimento' && x.costCents != null && x.liters)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return e && e.costCents != null && e.liters ? Math.round(e.costCents / e.liters) : null;
};

export interface CommuteEstimate {
  kmPerMonth: number;
  /** null quando ainda não dá para saber (sem consumo ou sem preço registrado). */
  litersPerDay: number | null;
  costPerDayCents: number | null;
  costPerMonthCents: number | null;
}

/**
 * Quanto o trajeto roda e custa, com o consumo médio e o último preço do
 * litro registrados na moto. É estimativa: o gasto de verdade continua vindo
 * dos abastecimentos, então nada aqui vira lançamento.
 */
export const commuteEstimate = (c: Pick<Commute, 'motoId' | 'kmPerDay' | 'days'>, entries: MotoEntry[], now = new Date()): CommuteEstimate => {
  const days = commuteDaysInMonth(c, now);
  const kmL = fuelStats(c.motoId, entries).avgKmL;
  const price = lastFuelPrice(c.motoId, entries);
  const litersPerDay = kmL ? c.kmPerDay / kmL : null;
  const costPerDayCents = litersPerDay != null && price != null ? Math.round(litersPerDay * price) : null;
  return {
    kmPerMonth: c.kmPerDay * days,
    litersPerDay,
    costPerDayCents,
    costPerMonthCents: costPerDayCents == null ? null : costPerDayCents * days
  };
};

/** Km confirmados de trajeto num mês (para o resumo). */
export const commuteKmInMonth = (logs: CommuteLog[], now = new Date()): number => {
  const prefix = toYmd(now).slice(0, 7);
  return logs.filter((l) => l.done && l.date.startsWith(prefix)).reduce((s, l) => s + l.km, 0);
};

/** "hoje", "ontem" ou "seg, 14/12". */
export const commuteDayLabel = (ymd: string, now = new Date()): string => {
  const today = toYmd(now);
  if (ymd === today) return 'hoje';
  if (ymd === toYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'ontem';
  const d = parseYmd(ymd);
  return `${WD_SHORT[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};
