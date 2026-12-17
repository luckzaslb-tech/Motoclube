// Contas da rota de um rolê: onde encaixar uma parada nova e como os trechos
// da estrada viram km acumulado e horário previsto em cada parada.

import { straightKm, type LatLon } from './geo';
import { addMinutes } from './rides';

export { straightKm, type LatLon };

/** Um trecho entre duas paradas seguidas, como o roteador devolve. */
export interface Leg {
  km: number;
  min: number;
}

/** Grupo de moto anda mais devagar que o tempo de carro do roteador. */
export const GROUP_PACE = 1.15;

/**
 * Onde encaixar `p` numa rota que já tem saída e chegada: devolve o índice
 * (entre 1 e route.length - 1) que menos aumenta o caminho.
 */
export const bestInsertIndex = (route: LatLon[], p: LatLon): number => {
  let best = Math.max(1, route.length - 1);
  let bestCost = Infinity;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    if (!a || !b) continue;
    const cost = straightKm(a, p) + straightKm(p, b) - straightKm(a, b);
    if (cost < bestCost) {
      bestCost = cost;
      best = i;
    }
  }
  return best;
};

export interface TimedStop {
  kind: 'saida' | 'parada' | 'chegada';
  km: number;
  time: string;
  stayMin: number | null;
  /** Horário escrito à mão: fica como está e o resto da rota segue dele. */
  timeLocked?: boolean;
}

const roundTo5 = (min: number) => Math.max(5, Math.round(min / 5) * 5);

/**
 * Ao abrir um rolê salvo: marca como "escrito à mão" só o horário que não bate
 * com a conta da estrada. Os outros voltam a ser recalculados quando a rota muda.
 */
export const lockManualTimes = <T extends TimedStop>(stops: T[], legs: Leg[], pace = GROUP_PACE): T[] => {
  if (legs.length !== stops.length - 1) return stops;
  return stops.map((s, i) => {
    const prev = stops[i - 1];
    const leg = legs[i - 1];
    if (!prev || !leg) return s;
    const auto = addMinutes(prev.time, (prev.stayMin ?? 0) + roundTo5(leg.min * pace));
    return { ...s, timeLocked: s.time !== auto };
  });
};

/**
 * Aplica os trechos da estrada às paradas, na ordem da rota: km acumulado
 * (arredondado) e horário previsto = horário anterior + tempo parado + trecho.
 * O horário da saída e os escritos à mão não mudam.
 */
export const applyLegs = <T extends TimedStop>(stops: T[], legs: Leg[], pace = GROUP_PACE): T[] => {
  if (legs.length !== stops.length - 1) return stops;
  let km = 0;
  const out: T[] = [];
  stops.forEach((s, i) => {
    const prev = out[i - 1];
    const leg = legs[i - 1];
    if (!prev || !leg) {
      out.push({ ...s, km: 0 });
      return;
    }
    km += leg.km;
    const time = s.timeLocked ? s.time : addMinutes(prev.time, (prev.stayMin ?? 0) + roundTo5(leg.min * pace));
    out.push({ ...s, km: Math.round(km), time });
  });
  return out;
};
