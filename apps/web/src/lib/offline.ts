import type { QueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { api } from './api';

// Na estrada o sinal cai. Duas coisas ajudam:
// 1. O último roteiro, a lista de rolês, os membros e o clube ficam guardados no
//    aparelho: sem internet, a tela abre com o que foi visto por último.
// 2. O "Cheguei" sem sinal entra numa fila com a hora do toque e vai sozinho
//    quando a internet volta (o servidor aceita a hora do toque, até 24 h depois).

/** Falha de rede (sem sinal, tempo esgotado), e não um "não pode" do servidor. */
export const isNetworkError = (e: unknown): boolean => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = e instanceof Error ? e.message : String(e ?? '');
  return /failed to fetch|fetch failed|networkerror|network request failed|load failed|sem sinal|timeout|tempo esgotado/i.test(msg);
};

/** Promessa com prazo: sinal fraco pode deixar o pedido pendurado por minutos. */
export const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Tempo esgotado (sem sinal)')), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });

// Cópia guardada ---------------------------------------------------------------------

const CACHE = 'role.cache.';

/**
 * Busca no servidor e guarda uma cópia. Sem sinal, devolve a cópia (se houver).
 * Erro do servidor (sem permissão, não existe) não usa a cópia.
 */
export async function offlineCopy<T>(key: string, fn: () => Promise<T>): Promise<T> {
  try {
    const v = await fn();
    try {
      localStorage.setItem(CACHE + key, JSON.stringify(v));
    } catch {
      // Sem espaço: segue sem cópia.
    }
    return v;
  } catch (e) {
    if (isNetworkError(e)) {
      const raw = localStorage.getItem(CACHE + key);
      if (raw) return JSON.parse(raw) as T;
    }
    throw e;
  }
}

/** Ao sair da conta, apaga as cópias e a fila (o aparelho pode ser de outra pessoa). */
export function clearOfflineData() {
  for (const k of Object.keys(localStorage)) if (k.startsWith(CACHE)) localStorage.removeItem(k);
  localStorage.removeItem(QUEUE);
  emit();
}

// Fila de check-ins ----------------------------------------------------------------------

export interface QueuedCheckin {
  rideId: string;
  stopId: string;
  userId: string;
  /** Hora do toque em "Cheguei" (ISO). */
  at: string;
}

const QUEUE = 'role.checkins.fila';
const EVENT = 'role-checkins-fila';

const read = (): QueuedCheckin[] => {
  try {
    return JSON.parse(localStorage.getItem(QUEUE) ?? '[]') as QueuedCheckin[];
  } catch {
    return [];
  }
};
let snapshot = typeof localStorage === 'undefined' ? [] : read();
const emit = () => {
  snapshot = read();
  window.dispatchEvent(new Event(EVENT));
};
const write = (list: QueuedCheckin[]) => {
  localStorage.setItem(QUEUE, JSON.stringify(list));
  emit();
};

export function queueCheckin(c: QueuedCheckin) {
  const list = read().filter((x) => !(x.rideId === c.rideId && x.stopId === c.stopId && x.userId === c.userId));
  write([...list, c]);
}

export function unqueueCheckin(rideId: string, stopId: string, userId: string) {
  write(read().filter((x) => !(x.rideId === rideId && x.stopId === stopId && x.userId === userId)));
}

const subscribe = (cb: () => void) => {
  const onStorage = (e: StorageEvent) => {
    if (e.key === QUEUE) emit();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
};

/** Check-ins esperando sinal (todos, ou de um rolê). */
export function useQueuedCheckins(rideId?: string, userId?: string): QueuedCheckin[] {
  const all = useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
  return all.filter((c) => (!rideId || c.rideId === rideId) && (!userId || c.userId === userId));
}

let flushing = false;

/**
 * Manda os check-ins da fila. Fica na fila o que falhou por rede; sai o que o
 * servidor aceitou ou recusou de vez (rolê cancelado, hora fora do rolê).
 * Devolve quantos foram aceitos e as recusas.
 */
export async function flushCheckins(qc?: QueryClient): Promise<{ sent: number; refused: string[] }> {
  const list = read();
  if (flushing || !list.length || (typeof navigator !== 'undefined' && !navigator.onLine)) return { sent: 0, refused: [] };
  flushing = true;
  let sent = 0;
  const refused: string[] = [];
  try {
    const me = (await api.getSession())?.userId;
    if (!me) return { sent, refused };
    for (const c of list.filter((x) => x.userId === me)) {
      try {
        await withTimeout(api.checkin(c.rideId, c.stopId, c.at), 15_000);
        unqueueCheckin(c.rideId, c.stopId, c.userId);
        sent++;
      } catch (e) {
        if (isNetworkError(e)) break;
        unqueueCheckin(c.rideId, c.stopId, c.userId);
        refused.push(e instanceof Error ? e.message : String(e));
      }
    }
  } finally {
    flushing = false;
  }
  if ((sent || refused.length) && qc) {
    await qc.invalidateQueries({ queryKey: ['ride'] });
    await qc.invalidateQueries({ queryKey: ['rides'] });
    await qc.invalidateQueries({ queryKey: ['posts'] });
  }
  return { sent, refused };
}

/** Tenta mandar a fila ao abrir o app, quando o sinal volta e a cada 30 s enquanto houver fila. */
export function startCheckinSync(qc: QueryClient) {
  if (typeof window === 'undefined') return;
  const tick = () => void flushCheckins(qc);
  window.addEventListener('online', tick);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tick();
  });
  setInterval(() => {
    if (read().length) tick();
  }, 30_000);
  setTimeout(tick, 3_000);
}
