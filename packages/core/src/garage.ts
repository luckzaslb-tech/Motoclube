// Garagem: nível do piloto e conquistas. Tudo calculado a partir do que já
// existe (km dos rolês do clube e motos cadastradas), sem nada guardado à parte.

import { rideDistance } from './rides';
import { currentOdometer, docStatus, maintenanceStatus } from './care';
import type { KmCredit, Moto, MotoDoc, MotoEntry, MotoStyle, Ride } from './types';

export const MOTO_STYLES: Array<[MotoStyle, string]> = [
  ['trail', 'Trail'],
  ['bigtrail', 'Big trail'],
  ['naked', 'Naked'],
  ['esportiva', 'Esportiva'],
  ['custom', 'Custom'],
  ['touring', 'Touring'],
  ['scooter', 'Scooter']
];

export const styleLabel = (s: MotoStyle | null | undefined): string | null =>
  MOTO_STYLES.find(([id]) => id === s)?.[1] ?? null;

/** Cores de tanque que a pessoa escolhe para o cartão da moto. */
export const MOTO_COLORS: Array<[string, string]> = [
  ['#1C1C1E', 'Preta'],
  ['#8E8E93', 'Prata'],
  ['#D93025', 'Vermelha'],
  ['#E8710A', 'Laranja'],
  ['#C9A227', 'Dourada'],
  ['#1F7A4D', 'Verde'],
  ['#0066CC', 'Azul'],
  ['#5E5CE6', 'Roxa']
];

export interface Level {
  level: number;
  title: string;
  /** Km que abre este nível. */
  fromKm: number;
  /** Km que abre o próximo. null = último nível. */
  toKm: number | null;
}

const LEVELS: Array<[number, string]> = [
  [0, 'Novato'],
  [300, 'Aprendiz da estrada'],
  [1000, 'Estradeiro'],
  [2500, 'Rodado'],
  [5000, 'Viajante'],
  [10000, 'Desbravador'],
  [20000, 'Veterano'],
  [40000, 'Lenda da estrada']
];

/** Nível do piloto pelo km total rodado com o clube. */
export const levelFor = (km: number): Level & { progress: number } => {
  let i = 0;
  while (i + 1 < LEVELS.length && km >= (LEVELS[i + 1]?.[0] ?? Infinity)) i++;
  const [fromKm, title] = LEVELS[i] ?? [0, 'Novato'];
  const toKm = LEVELS[i + 1]?.[0] ?? null;
  const progress = toKm === null ? 1 : Math.min(1, Math.max(0, (km - fromKm) / (toKm - fromKm)));
  return { level: i + 1, title, fromKm, toKm, progress };
};

export type BadgeIcon = 'flag' | 'road' | 'trophy' | 'mountain' | 'sun' | 'tent' | 'gauge' | 'wrench' | 'stack' | 'bolt' | 'home' | 'moto' | 'camera' | 'heart' | 'doc' | 'fuel';

/** Graus de cada medalha, do primeiro ao último. */
export const TIERS = [
  { id: 'bronze', name: 'Bronze' },
  { id: 'prata', name: 'Prata' },
  { id: 'ouro', name: 'Ouro' },
  { id: 'diamante', name: 'Diamante' },
  { id: 'esmeralda', name: 'Esmeralda' }
] as const;
export type TierId = (typeof TIERS)[number]['id'];

export interface Badge {
  id: string;
  title: string;
  /** O que a medalha mede, para a frase "X de Y {unit}". */
  text: string;
  unit: string;
  unitOne: string;
  /** Medido em km (para formatar). */
  km: boolean;
  icon: BadgeIcon;
  /** Valor atual medido. */
  current: number;
  /** Meta de cada grau, em ordem: bronze, prata, ouro, diamante, esmeralda. */
  goals: [number, number, number, number, number];
  /** Grau alcançado: 0 = nenhum, 1 = bronze … 5 = esmeralda. */
  tier: number;
  tierId: TierId | null;
  /** Meta do próximo grau. null = já está no último. */
  next: number | null;
  /** Progresso de 0 a 1 do grau atual até o próximo. */
  progress: number;
  unlocked: boolean;
}

export const tierName = (tier: number): string | null => TIERS[tier - 1]?.name ?? null;

const hourOf = (iso: string) => new Date(iso).getHours() + new Date(iso).getMinutes() / 60;
const daysOf = (r: Pick<Ride, 'startsAt' | 'endsAt'>) => {
  const a = new Date(r.startsAt);
  const b = new Date(r.endsAt);
  const da = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const db = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((db - da) / 86_400_000) + 1;
};

export interface GarageStats {
  km: number;
  rides: number;
  level: ReturnType<typeof levelFor>;
  badges: Badge[];
}

/**
 * Tudo o que a garagem mostra para um piloto: km e rolês de todos os tempos,
 * nível e conquistas. `rides` são os rolês do clube (para saber tipo de
 * estrada, horário e duração dos que a pessoa fez).
 */
export const garageStats = (
  credits: KmCredit[],
  userId: string,
  rides: Ride[],
  motos: Moto[],
  entries: MotoEntry[] = [],
  docs: MotoDoc[] = [],
  now = new Date()
): GarageStats => {
  const mine = credits.filter((c) => c.userId === userId);
  const byId = new Map(rides.map((r) => [r.id, r]));
  const done = mine.map((c) => byId.get(c.rideId)).filter((r): r is Ride => !!r);
  const km = mine.reduce((s, c) => s + c.km, 0);
  const n = mine.length;
  const longest = done.reduce((m, r) => Math.max(m, rideDistance(r)), 0);
  const dirt = done.filter((r) => r.roadType !== 'asfalto').length;
  const early = done.filter((r) => hourOf(r.startsAt) < 7).length;
  const trips = done.filter((r) => daysOf(r) > 1).length;
  // Moto completa: quantos dados da moto mais caprichada estão preenchidos.
  const complete = motos.reduce(
    (m, x) => Math.max(m, [x.photoUrl, x.year, x.odometerKm, x.nickname, x.style].filter((v) => v != null && v !== '').length),
    0
  );
  const odo = motos.reduce((m, x) => Math.max(m, currentOdometer(x, entries) ?? 0), 0);
  const services = entries.filter((e) => e.kind === 'manutencao').length;
  const fills = entries.filter((e) => e.kind === 'abastecimento').length;
  // Moto saudável: itens de manutenção em dia (registrados e não atrasados) na melhor moto.
  const healthy = motos.reduce((m, x) => {
    const s = maintenanceStatus(x, entries, now);
    return Math.max(m, s.items.filter((i) => i.state === 'ok' || i.state === 'perto').length);
  }, 0);
  // Papelada: documentos cadastrados e não vencidos.
  const papers = docs.filter((d) => docStatus(d, now).state !== 'atrasado').length;

  type Goals = Badge['goals'];
  const SINGULAR: Record<string, string> = { rolês: 'rolê', viagens: 'viagem', itens: 'item', documentos: 'documento', manutenções: 'manutenção', abastecimentos: 'abastecimento', dados: 'dado', motos: 'moto' };
  const b = (id: string, title: string, text: string, unit: string, icon: BadgeIcon, current: number, goals: Goals, isKm = false): Badge => {
    const tier = goals.filter((g) => current >= g).length;
    const next = goals[tier] ?? null;
    const from = tier === 0 ? 0 : goals[tier - 1] ?? 0;
    const progress = next === null ? 1 : Math.min(1, Math.max(0, (current - from) / (next - from)));
    return { id, title, text, unit, unitOne: SINGULAR[unit] ?? unit, km: isKm, icon, current, goals, tier, tierId: TIERS[tier - 1]?.id ?? null, next, progress, unlocked: tier > 0 };
  };

  const badges = [
    b('roles', 'Rolês', 'Rolês que você fez com o clube.', 'rolês', 'flag', n, [1, 5, 15, 40, 100]),
    b('km', 'Quilometragem', 'Km rodados com o clube.', 'km', 'road', km, [500, 2000, 5000, 15000, 40000], true),
    b('role-longo', 'Rolê longo', 'O rolê mais longo que você fez.', 'km', 'bolt', longest, [150, 300, 500, 800, 1200], true),
    b('pe-na-terra', 'Pé na terra', 'Rolês com estrada de terra.', 'rolês', 'mountain', dirt, [1, 3, 8, 20, 40]),
    b('madrugador', 'Madrugador', 'Rolês com saída antes das 7h.', 'rolês', 'sun', early, [1, 3, 8, 20, 40]),
    b('viagem', 'Pé na estrada', 'Rolês de mais de um dia.', 'viagens', 'tent', trips, [1, 2, 5, 10, 20]),
    b('moto-saudavel', 'Moto saudável', 'Itens de manutenção em dia na sua moto.', 'itens', 'heart', healthy, [1, 2, 3, 5, 6]),
    b('papelada', 'Papelada em dia', 'Documentos cadastrados e não vencidos.', 'documentos', 'doc', papers, [1, 2, 3, 4, 5]),
    b('mao-na-graxa', 'Mão na graxa', 'Manutenções registradas.', 'manutenções', 'wrench', services, [1, 5, 15, 30, 60]),
    b('frentista', 'Freguês do posto', 'Abastecimentos registrados.', 'abastecimentos', 'fuel', fills, [1, 10, 30, 75, 150]),
    b('moto-completa', 'Moto completa', 'Foto, ano, odômetro, apelido e estilo da moto.', 'dados', 'camera', complete, [1, 2, 3, 4, 5]),
    b('colecionador', 'Colecionador', 'Motos na sua garagem.', 'motos', 'moto', motos.length, [1, 2, 3, 5, 8]),
    b('painel', 'Rodagem', 'O maior odômetro entre suas motos.', 'km', 'gauge', odo, [10_000, 25_000, 50_000, 100_000, 200_000], true)
  ];

  return { km, rides: n, level: levelFor(km), badges };
};
