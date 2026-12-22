import { fmt, parseYmd, toYmd, type CareState, type EntryKind, type MaintItem, type MaintStatus } from '@role/core';
import type { IconName } from '../components/Icon';

export const today = () => toYmd(new Date());

/** "2 jul" (ou "2 jul 2025" se for de outro ano). */
export const shortDate = (ymd: string): string => {
  const d = parseYmd(ymd);
  const s = d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '').replace(' de ', ' ');
  return d.getFullYear() === new Date().getFullYear() ? s : `${s} ${d.getFullYear()}`;
};

/** 14 → "14 dias"; 95 → "3 meses"; 800 → "2 anos". */
export const spanText = (days: number): string => {
  const n = Math.abs(days);
  if (n < 60) return `${n} ${n === 1 ? 'dia' : 'dias'}`;
  if (n < 730) return `${Math.round(n / 30)} meses`;
  return `${Math.round(n / 365)} anos`;
};

export const STATE_COLOR: Record<CareState, string> = {
  ok: 'var(--go)',
  perto: 'var(--maybe)',
  atrasado: 'var(--red)',
  'sem-registro': 'var(--label3)'
};

export const STATE_LABEL: Record<CareState, string> = {
  ok: 'Em dia',
  perto: 'Em breve',
  atrasado: 'Atrasado',
  'sem-registro': 'Sem registro'
};

export const ITEM_ICON: Record<MaintItem, IconName> = {
  oleo: 'drop',
  corrente: 'link',
  relacao: 'cog',
  pneus: 'tire',
  freio: 'disc',
  revisao: 'wrench'
};

export const KIND_ICON: Record<EntryKind, IconName> = { abastecimento: 'fuel', manutencao: 'wrench', gasto: 'coin' };
export const KIND_LABEL: Record<EntryKind, string> = { abastecimento: 'Abastecimento', manutencao: 'Manutenção', gasto: 'Gasto' };
export const KIND_COLOR: Record<EntryKind, string> = { abastecimento: 'var(--label)', manutencao: 'var(--placa-line)', gasto: 'var(--faixa)' };

/** O que falta para o item, em uma linha: "Faltam 800 km ou 14 dias", "Passou 300 km". */
export const remainingText = (s: MaintStatus): string => {
  if (s.state === 'sem-registro') return 'Toque para registrar a última troca';
  const parts: string[] = [];
  if (s.state === 'atrasado') {
    if (s.remainingKm != null && s.remainingKm < 0) parts.push(`Passou ${fmt.number(-s.remainingKm)} km`);
    if (s.remainingDays != null && s.remainingDays < 0) parts.push(`venceu há ${spanText(s.remainingDays)}`);
    const t = parts.join(' e ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  if (s.remainingKm != null) parts.push(`${fmt.number(s.remainingKm)} km`);
  if (s.remainingDays != null) parts.push(spanText(s.remainingDays));
  return parts.length ? `Faltam ${parts.join(' ou ')}` : 'Em dia';
};

/** "Vence em 20 dias", "Venceu há 3 dias", "Vence hoje". */
export const dueText = (days: number): string =>
  days === 0 ? 'Vence hoje' : days < 0 ? `Venceu há ${spanText(days)}` : `Vence em ${spanText(days)}`;
