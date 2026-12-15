import type { KmCredit } from './types';

export interface RankRow {
  userId: string;
  km: number;
  rides: number;
  position: number;
}

export interface Period {
  year: number;
  /** 0–11. Sem mês = ano inteiro. */
  month?: number;
}

const inPeriod = (iso: string, p: Period): boolean => {
  const d = new Date(iso);
  return d.getFullYear() === p.year && (p.month === undefined || d.getMonth() === p.month);
};

/**
 * Ranking por km no período. Empate em km fica com a mesma posição
 * (1, 2, 2, 4), e quem tem menos rolês aparece antes no empate.
 * memberIds garante que quem não andou também aparece, com 0 km.
 */
export const ranking = (credits: KmCredit[], period: Period, memberIds: string[] = []): RankRow[] => {
  const acc = new Map<string, { km: number; rides: number }>();
  for (const id of memberIds) acc.set(id, { km: 0, rides: 0 });
  for (const c of credits) {
    if (!inPeriod(c.date, period)) continue;
    const row = acc.get(c.userId) ?? { km: 0, rides: 0 };
    row.km += c.km;
    row.rides += 1;
    acc.set(c.userId, row);
  }
  const rows = [...acc.entries()]
    .map(([userId, v]) => ({ userId, ...v }))
    .sort((a, b) => b.km - a.km || a.rides - b.rides || a.userId.localeCompare(b.userId));
  let lastKm = Number.NaN;
  let lastPos = 0;
  return rows.map((r, i) => {
    if (r.km !== lastKm) {
      lastPos = i + 1;
      lastKm = r.km;
    }
    return { ...r, position: lastPos };
  });
};

export interface MemberStats {
  kmYear: number;
  ridesYear: number;
  positionYear: number | null;
}

export const memberStats = (credits: KmCredit[], userId: string, year: number, memberIds: string[]): MemberStats => {
  const rows = ranking(credits, { year }, memberIds);
  const me = rows.find((r) => r.userId === userId);
  return {
    kmYear: me?.km ?? 0,
    ridesYear: me?.rides ?? 0,
    positionYear: me && me.km > 0 ? me.position : null
  };
};
