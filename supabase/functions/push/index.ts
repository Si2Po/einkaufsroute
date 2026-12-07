// Server-Funktion „push“ (Supabase Edge Function): Mitteilungen an die anderen Mitglieder einer Gruppe.
// Datenbank: supabase/schritte/push.sql. Die App ruft sie mit dem Anmelde-Token der Person auf (mitteilungen.js):
//   { action: 'key' }                         -> { key }  öffentlicher Schlüssel zum Anmelden eines Geräts
//   { action: 'notify', g, list, names: [] }  -> { sent } schickt „Neu: …“ an alle anderen Mitglieder der Gruppe g
// Der Signier-Schlüssel (VAPID) entsteht beim ersten Aufruf hier und liegt nur in der Tabelle push_keys,
// die außer dieser Funktion niemand lesen kann. Es muss also nichts von Hand eingetragen werden.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// Eigener Zugang der Funktion (stellt Supabase selbst bereit, steht nirgends im Code)
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const SUBJECT = 'https://si2po.github.io/einkaufsroute/'; // Absender-Angabe für die Push-Dienste (Pflicht)

async function vapidKeys(): Promise<{ pub: string; priv: string }> {
  const { data } = await admin.from('push_keys').select('pub, priv').eq('id', 1).maybeSingle();
  if (data) return data;
  const k = webpush.generateVAPIDKeys();
  // Rufen zwei Geräte gleichzeitig zum ersten Mal auf, gewinnt der erste Schlüssel; danach für alle derselbe
  await admin.from('push_keys').upsert({ id: 1, pub: k.publicKey, priv: k.privateKey }, { onConflict: 'id', ignoreDuplicates: true });
  const { data: saved, error } = await admin.from('push_keys').select('pub, priv').eq('id', 1).single();
  if (error || !saved) throw new Error('Schlüssel fehlt');
  return saved;
}

const TEXT = {
  de: { neu: 'Neu', mehr: (n: number) => `und ${n} weitere` },
  en: { neu: 'New', mehr: (n: number) => `and ${n} more` },
};
const clean = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'POST' }, 405);
  try {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: auth } = await admin.auth.getUser(jwt);
    const me = auth?.user;
    if (!me) return reply({ error: 'Nicht angemeldet' }, 401);
    const body = await req.json().catch(() => ({}));
    const keys = await vapidKeys();
    if (body.action === 'key') return reply({ key: keys.pub });
    if (body.action !== 'notify') return reply({ error: 'action' }, 400);

    const g = clean(body.g, 40);
    const names = (Array.isArray(body.names) ? body.names : []).map((n: unknown) => clean(n, 60)).filter(Boolean).slice(0, 20);
    if (!/^[0-9a-f-]{36}$/i.test(g) || !names.length) return reply({ error: 'Angaben fehlen' }, 400);
    // Nur Mitglieder dürfen ihrer Gruppe Bescheid geben
    const { data: members } = await admin.from('household_members').select('user_id').eq('household_id', g);
    const ids = (members || []).map((m) => m.user_id);
    if (!ids.includes(me.id)) return reply({ error: 'Kein Mitglied' }, 403);
    const others = ids.filter((id) => id !== me.id);
    if (!others.length) return reply({ sent: 0 });
    const { data: subs } = await admin.from('push_subs').select('endpoint, p256dh, auth, lang').in('user_id', others);
    if (!subs?.length) return reply({ sent: 0 });

    const { data: group } = await admin.from('households').select('name').eq('id', g).maybeSingle();
    const who = clean(me.user_metadata?.name, 30) || String(me.email || '').split('@')[0];
    const where = clean(body.list, 40) || group?.name || '';
    const options = { TTL: 12 * 3600, urgency: 'normal' as const, vapidDetails: { subject: SUBJECT, publicKey: keys.pub, privateKey: keys.priv } };
    let sent = 0;
    await Promise.all(subs.map(async (s) => {
      const t = s.lang === 'en' ? TEXT.en : TEXT.de;
      const shown = names.slice(0, 5).join(', ') + (names.length > 5 ? ' ' + t.mehr(names.length - 5) : '');
      const payload = JSON.stringify({ title: where ? `${who} · ${where}` : who, body: `${t.neu}: ${shown}`, tag: 'neu-' + g });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options);
        sent++;
      } catch (e) {
        // Gerät abgemeldet oder App gelöscht: Eintrag aufräumen
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint);
      }
    }));
    return reply({ sent });
  } catch (e) {
    console.error(e);
    return reply({ error: 'Fehler beim Senden' }, 500);
  }
});
