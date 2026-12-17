// Avisos do clube por push, com o app fechado.
//
// Roda a cada minuto (pg_cron, ver a migração 20261220000000). Primeiro põe na
// fila o lembrete dos rolês que saem em até 2 h; depois manda o que estiver na
// fila (push_outbox): rolê novo, remarcado ou cancelado, pedido para entrar,
// pedido aprovado e "Já paguei". Os avisos entram na fila pelos gatilhos do banco.
//
// Publicar com "Verify JWT" ligado (é ele que confere a assinatura).
// Usa os mesmos segredos do commute-reminders:
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já vêm no ambiente das funções.

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

type Item = { id: number; user_id: string; title: string; body: string; url: string; tag: string | null };
type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

/** Igual ao commute-reminders: a assinatura já foi conferida pelo "Verify JWT"; aqui só o papel. */
function isServiceRole(req: Request): boolean {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (token === serviceKey) return true;
  try {
    const part = token.split('.')[1] ?? '';
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    return JSON.parse(json).role === 'service_role';
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (!isServiceRole(req)) return new Response('forbidden', { status: 403 });

  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const reminders = await db.rpc('enqueue_ride_reminders');
  if (reminders.error) return new Response(reminders.error.message, { status: 500 });

  const { data, error } = await db.rpc('claim_push_outbox', { p_limit: 300 });
  if (error) return new Response(error.message, { status: 500 });
  const items = (data ?? []) as Item[];
  if (!items.length) return Response.json({ reminders: reminders.data, sent: 0 });

  const users = [...new Set(items.map((i) => i.user_id))];
  const { data: subs } = await db.from('push_subscriptions').select('*').in('user_id', users);
  const byUser = new Map<string, Sub[]>();
  for (const s of (subs ?? []) as Sub[]) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);

  let sent = 0;
  const gone = new Set<string>();
  const done: number[] = [];
  await Promise.all(
    items.map(async (it) => {
      const payload = JSON.stringify({ title: it.title, body: it.body, tag: it.tag ?? undefined, url: it.url });
      for (const s of byUser.get(it.user_id) ?? []) {
        if (gone.has(s.id)) continue;
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12 });
          sent++;
        } catch (e) {
          // 404/410: o aparelho desinscreveu; apaga para não tentar de novo.
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) gone.add(s.id);
        }
      }
      // Marca como enviado mesmo se um aparelho falhou: tentar de novo duplicaria nos outros.
      done.push(it.id);
    })
  );
  if (done.length) await db.from('push_outbox').update({ sent_at: new Date().toISOString() }).in('id', done);
  if (gone.size) await db.from('push_subscriptions').delete().in('id', [...gone]);
  return Response.json({ reminders: reminders.data, sent, removed: gone.size });
});
