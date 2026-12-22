// Trajeto fixo: o caminho de todo dia (casa-trabalho). Fica fora de ranking,
// nível e conquistas do clube; só alimenta o odômetro da moto, e só quando a
// pessoa confirma que rodou.

import { fuelStats, parseYmd, toYmd } from './care';
import type { Commute, CommuteLog, Moto, MotoEntry, Stop } from './types';

const WD_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const WEEKDAY_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** "Seg a sex", "Todo dia", "Sáb e dom", "Seg, qua e sex". */
export const daysText = (days: number[]): string => {
  const s = [...new Set(days)].sort((a, b) => a - b);
  const key = s.join('');
  if (!key) return 'Sem dia fixo';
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

/** Os lugares do trajeto no formato de parada, para reaproveitar mapa e links de navegação. */
export const commuteStops = (c: Pick<Commute, 'stops'>, legKm: number[] = []): Stop[] => {
  let km = 0;
  return c.stops.map((p, i) => {
    km += i ? (legKm[i - 1] ?? 0) : 0;
    return {
      id: `p${i}`,
      kind: i === 0 ? 'saida' : i === c.stops.length - 1 ? 'chegada' : 'parada',
      position: i,
      name: p.name,
      km: Math.round(km),
      time: '',
      stayMin: null,
      photoUrl: null,
      lat: p.lat,
      lon: p.lon
    };
  });
};

/**
 * O trajeto em destaque: o primeiro ativo da lista, que vem do mais novo para o
 * mais antigo, com o próximo dia dele ainda sem resposta.
 */
export const nextCommute = (commutes: Commute[], logs: CommuteLog[], now = new Date()): { commute: Commute; date: string } | null => {
  const c = commutes.find((x) => x.active);
  if (!c) return null;
  const answered = new Set(logs.filter((l) => l.commuteId === c.id).map((l) => l.date));
  for (let ahead = 0; ahead < 8; ahead++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead);
    const date = toYmd(d);
    if (c.days.includes(d.getDay()) && !answered.has(date)) return { commute: c, date };
  }
  return { commute: c, date: toYmd(now) };
};

/** Km de trajeto em cada um dos 7 dias da semana atual (domingo a sábado). */
export const commuteWeek = (logs: CommuteLog[], now = new Date()): Array<{ date: string; km: number }> =>
  Array.from({ length: 7 }, (_, i) => {
    const date = toYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() + i));
    return { date, km: logs.filter((l) => l.done && l.date === date).reduce((s, l) => s + l.km, 0) };
  });

/**
 * Quantos km por dia a moto roda, pelo odômetro dos registros dos últimos 90
 * dias. Sem registros que bastem (dois, com pelo menos 7 dias entre eles), usa
 * os trajetos com dia fixo.
 */
export const dailyKm = (moto: Moto, entries: MotoEntry[], commutes: Commute[], now = new Date()): number | null => {
  const from = toYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90));
  const pts = entries
    .filter((e) => e.motoId === moto.id && e.odometerKm != null && e.date >= from)
    .sort((a, b) => a.date.localeCompare(b.date));
  const a = pts[0];
  const b = pts[pts.length - 1];
  if (a && b) {
    const days = Math.round((parseYmd(b.date).getTime() - parseYmd(a.date).getTime()) / 86_400_000);
    const km = (b.odometerKm ?? 0) - (a.odometerKm ?? 0);
    if (days >= 7 && km > 0) return km / days;
  }
  const week = commutes.filter((c) => c.active && c.motoId === moto.id).reduce((s, c) => s + c.kmPerDay * c.days.length, 0);
  return week ? week / 7 : null;
};
