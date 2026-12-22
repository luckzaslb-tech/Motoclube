// Lembrete do trajeto fixo por push, com o app fechado.
//
// Roda a cada 10 minutos (pg_cron, ver a migração 20261216200000). Para cada
// trajeto que já passou da hora do lembrete hoje e ainda não foi respondido,
// manda "Fez o trajeto hoje?" para os aparelhos do piloto e marca o dia, para
// não repetir.
//
// Publicar com "Verify JWT" ligado (é ele que confere a assinatura).
// Segredos (supabase secrets set ...):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (ex.: mailto:contato@seudominio)
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já vêm no ambiente das funções.

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

type Due = { commute_id: string; user_id: string; name: string; km_per_day: number; local_date: string };
type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

/**
 * Só o agendador (com a service role) chama esta função. A assinatura do JWT é
 * conferida pelo Supabase antes de chegar aqui ("Verify JWT" ligado); aqui só
 * se confere o papel. Comparar o texto com SUPABASE_SERVICE_ROLE_KEY não serve:
 * o projeto pode ter mais de um JWT service_role válido.
 */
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
  const { data: due, error } = await db.rpc('due_commute_reminders');
  if (error) return new Response(error.message, { status: 500 });
  const list = (due ?? []) as Due[];
  if (!list.length) return Response.json({ sent: 0 });

  const users = [...new Set(list.map((d) => d.user_id))];
  const { data: subs } = await db.from('push_subscriptions').select('*').in('user_id', users);
  const byUser = new Map<string, Sub[]>();
  for (const s of (subs ?? []) as Sub[]) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);

  let sent = 0;
  const gone: string[] = [];
  for (const d of list) {
    const payload = JSON.stringify({
      title: 'Fez o trajeto hoje?',
      body: `${d.name} · ${d.km_per_day} km. Toque para confirmar.`,
      tag: `trajeto-${d.commute_id}`,
      url: '/trajetos'
    });
    for (const s of byUser.get(d.user_id) ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 6 });
        sent++;
      } catch (e) {
        // 404/410: o aparelho desinscreveu; apaga para não tentar de novo.
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(s.id);
      }
    }
    await db.from('commutes').update({ last_notified_on: d.local_date }).eq('id', d.commute_id);
  }
  if (gone.length) await db.from('push_subscriptions').delete().in('id', gone);
  return Response.json({ sent, removed: gone.length });
});
