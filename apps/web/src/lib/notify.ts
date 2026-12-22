import { DEFAULT_NOTIFY_PREFS, pendingCommutes, toYmd, type Commute, type NotifyPrefs } from '@role/core';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api';
import { useCommuteLogs, useCommutes } from './queries';

export type NotifyState = 'unsupported' | 'default' | 'granted' | 'denied';

export const notificationState = (): NotifyState =>
  typeof window === 'undefined' || !('Notification' in window) ? 'unsupported' : Notification.permission;

export const askNotificationPermission = async (): Promise<NotifyState> => {
  if (notificationState() !== 'default') return notificationState();
  try {
    return await Notification.requestPermission();
  } catch {
    return notificationState();
  }
};

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

/** Push do servidor só existe com Supabase e chave VAPID configurados. */
export const pushAvailable = () =>
  api.mode === 'supabase' && !!VAPID && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;

const b64ToBytes = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushAvailable()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Este aparelho está inscrito para receber push do servidor? */
export async function isPushSubscribed(): Promise<boolean> {
  return !!(await currentPushSubscription());
}

/**
 * Avisos ligados neste aparelho: com servidor de push, precisa da inscrição;
 * sem servidor (demo), basta a permissão (lembrete local do trajeto).
 */
export async function remindersOn(): Promise<boolean> {
  if (notificationState() !== 'granted') return false;
  return pushAvailable() ? isPushSubscribed() : true;
}

export const useNotifyPrefs = (me: string) =>
  useQuery({ queryKey: ['notifyPrefs', me], queryFn: () => api.getNotifyPrefs(), placeholderData: DEFAULT_NOTIFY_PREFS });

export const useSaveNotifyPrefs = (me: string) => {
  const qc = useQueryClient();
  return async (prefs: NotifyPrefs) => {
    qc.setQueryData(['notifyPrefs', me], prefs);
    try {
      await api.saveNotifyPrefs(prefs);
    } finally {
      await qc.invalidateQueries({ queryKey: ['notifyPrefs', me] });
    }
  };
};

/**
 * Push chegou com o app aberto: o service worker avisa e as telas buscam de
 * novo (rolê novo, pedido, check-in de alguém...).
 */
export function listenForPush(qc: QueryClient) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
    if ((e.data as { type?: string } | null)?.type === 'push') void qc.invalidateQueries();
  });
}

/**
 * Liga os lembretes: pede permissão e, se houver servidor de push, inscreve o
 * aparelho para receber com o app fechado. Sem servidor, fica o lembrete local.
 */
export async function enableReminders(): Promise<NotifyState> {
  const state = await askNotificationPermission();
  if (state !== 'granted' || !pushAvailable()) return state;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID!) }));
    const json = sub.toJSON();
    if (json.endpoint && json.keys?.p256dh && json.keys.auth) await api.savePushSubscription({ endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth });
  } catch {
    // Sem push (navegador sem suporte ou recusou): segue com o lembrete local.
  }
  return state;
}

export async function disableReminders() {
  const sub = await currentPushSubscription();
  if (!sub) return;
  await api.deletePushSubscription(sub.endpoint).catch(() => undefined);
  await sub.unsubscribe().catch(() => undefined);
}

/** Mostra uma notificação local. No Android só funciona pelo service worker. */
async function show(title: string, body: string, tag: string, onClick: () => void) {
  try {
    const n = new Notification(title, { body, tag, icon: '/icon-192.png' });
    n.onclick = () => {
      window.focus();
      onClick();
      n.close();
    };
  } catch {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.showNotification(title, { body, tag, icon: '/icon-192.png', data: { url: '/trajetos' } });
  }
}

const FIRED = (date: string, id: string) => `role.trajeto.avisado.${date}.${id}`;

const msUntil = (hhmm: string, now: Date) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m).getTime() - now.getTime();
};

/**
 * Lembrete do trajeto fixo na hora marcada, enquanto o app está aberto ou em
 * segundo plano. Com o app fechado, a pergunta espera em Trajetos (e na bolinha
 * da aba). Notificação com o app fechado pede push do servidor.
 */
export function useCommuteReminders(me: string) {
  const commutes = useCommutes(me);
  const prefs = useNotifyPrefs(me);
  const wanted = prefs.data?.commute !== false;
  const logs = useCommuteLogs(me);
  const navigate = useNavigate();
  const list = commutes.data ?? [];
  const answered = logs.data ?? [];
  const key = JSON.stringify([list.map((c) => [c.id, c.remindAt, c.active, c.days]), answered.length]);

  useEffect(() => {
    if (!wanted || notificationState() !== 'granted' || !commutes.isSuccess || !logs.isSuccess) return;
    const now = new Date();
    const today = toYmd(now);
    const timers = list
      .filter((c) => c.active && c.days.includes(now.getDay()))
      .map((c: Commute) => {
        const wait = msUntil(c.remindAt, now);
        if (wait < 0 || localStorage.getItem(FIRED(today, c.id))) return 0;
        return window.setTimeout(() => {
          // Pode ter sido respondido enquanto esperava.
          if (!pendingCommutes([c], answered, new Date()).some((p) => p.date === today)) return;
          localStorage.setItem(FIRED(today, c.id), '1');
          void show('Fez o trajeto hoje?', `${c.name} · ${c.kmPerDay} km. Toque para confirmar.`, `trajeto-${c.id}`, () => navigate('/trajetos'));
        }, wait);
      });
    return () => timers.forEach((t) => t && clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, wanted, commutes.isSuccess, logs.isSuccess]);
}
