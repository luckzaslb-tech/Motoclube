import { useId, type ReactNode } from 'react';
import { TIERS, type TierId } from '@role/core';

/**
 * Emblema de conquista: uma moeda gravada, no estilo das moedas de clube.
 * O formato é o mesmo em todos os graus; muda o metal (fosco) e o número de
 * marcas no aro, de 1 (bronze) a 5 (esmeralda).
 */

/** Claro, médio e escuro de cada metal. Tons sóbrios, nada saturado. */
export const METAL: Record<TierId, [string, string, string]> = {
  bronze: ['#D9AC86', '#9A6943', '#4E321D'],
  prata: ['#EDEFF1', '#AAB1B8', '#565E66'],
  ouro: ['#EAD6A2', '#B59149', '#5E4820'],
  diamante: ['#DCE4EC', '#7F93A8', '#33445A'],
  esmeralda: ['#A9C8B7', '#3E7A5E', '#183628']
};

const C = 50;
const at = (deg: number, r: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
};

export function Emblem({ tier, size, children }: { tier: TierId | null; size: number; children?: ReactNode; shine?: boolean }) {
  const uid = useId().replace(/:/g, '');
  if (!tier) {
    return (
      <span className="emblem off" style={{ width: size, height: size }} aria-hidden="true">
        {children}
      </span>
    );
  }
  const [m1, m2, m3] = METAL[tier];
  const marks = TIERS.findIndex((t) => t.id === tier) + 1;
  // Marcas no aro, centradas embaixo.
  const step = 11;
  const pips = Array.from({ length: marks }, (_, i) => at(90 + (i - (marks - 1) / 2) * step, 44.2));
  return (
    <span className={`emblem on e-${tier}`} style={{ width: size, height: size, ['--m1' as string]: m1, ['--m3' as string]: m3 }} aria-hidden="true">
      <svg className="emblem-art" viewBox="0 0 100 100" width={size} height={size}>
        <defs>
          <linearGradient id={`r${uid}`} x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0" stopColor={m1} />
            <stop offset=".55" stopColor={m2} />
            <stop offset="1" stopColor={m3} />
          </linearGradient>
          <radialGradient id={`f${uid}`} cx="40%" cy="32%" r="75%">
            <stop offset="0" stopColor={m2} />
            <stop offset="1" stopColor={m3} />
          </radialGradient>
        </defs>
        {/* Aro */}
        <circle cx={C} cy={C} r={48} fill={`url(#r${uid})`} />
        <circle cx={C} cy={C} r={47.4} fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth=".8" />
        {/* Face rebaixada */}
        <circle cx={C} cy={C} r={39.5} fill={`url(#f${uid})`} />
        <circle cx={C} cy={C} r={39.5} fill="none" stroke="#000" strokeOpacity=".28" strokeWidth="1.2" />
        <circle cx={C} cy={C} r={40.6} fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth=".7" />
        {/* Filete gravado na face */}
        <circle cx={C} cy={C} r={34} fill="none" stroke={m1} strokeOpacity=".25" strokeWidth=".7" />
        {/* Marcas do grau */}
        {pips.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={2.3} fill={m1} stroke={m3} strokeOpacity=".6" strokeWidth=".6" />
        ))}
      </svg>
      {children}
    </span>
  );
}
