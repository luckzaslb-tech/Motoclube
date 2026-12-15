// Formatação em pt-BR no estilo das telas: "SÁB, 20 DE DEZ · 7:00", "Dom, 7 de dez", "12.480".

const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTH_FULL = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
];

export const time = (iso: string): string => {
  const d = new Date(iso);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** "Sáb, 20 de dez" */
export const dayLabel = (iso: string): string => {
  const d = new Date(iso);
  return `${WEEK[d.getDay()]}, ${d.getDate()} de ${MONTH[d.getMonth()]}`;
};

/** "SÁB, 20 DE DEZ · 7:00" */
export const rideKicker = (iso: string): string => `${dayLabel(iso)} · ${time(iso)}`.toUpperCase();

/** "DEZ" e "20" para o selo de calendário. */
export const calendarBadge = (iso: string): { mon: string; day: string } => {
  const d = new Date(iso);
  return { mon: (MONTH[d.getMonth()] ?? '').toUpperCase(), day: String(d.getDate()) };
};

export const monthName = (month: number): string => MONTH_FULL[month] ?? '';

export const monthTitle = (iso: string): string => {
  const n = monthName(new Date(iso).getMonth());
  return n.charAt(0).toUpperCase() + n.slice(1);
};

export const weekdayShort = (iso: string): string => WEEK[new Date(iso).getDay()] ?? '';

/** 12480 → "12.480" */
export const number = (n: number): string => Math.round(n).toLocaleString('pt-BR');

export const km = (n: number): string => `${number(n)} km`;

/** "Daqui a 5 dias", "Amanhã", "Hoje" */
export const relativeDays = (iso: string, now = new Date()): string => {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(new Date(iso)) - start(now)) / 86_400_000);
  if (days === 0) return 'Hoje';
  if (days === 1) return 'Amanhã';
  if (days > 1) return `Daqui a ${days} dias`;
  if (days === -1) return 'Ontem';
  return `Há ${-days} dias`;
};

/** "agora", "há 6 min", "há 2 h", senão a data. */
export const ago = (iso: string, now = new Date()): string => {
  const min = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  return dayLabel(iso);
};

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

export const initials = (name: string): string =>
  name
    .replace(/\b(MC|M\.C\.|Moto ?Clube|da|de|do|dos|das)\b/gi, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || '?';

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const roleLabel = (role: 'presidente' | 'diretor' | 'membro'): string =>
  ({ presidente: 'Presidente', diretor: 'Diretor', membro: 'Membro' })[role];
