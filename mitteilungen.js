'use strict';
/* Mitteilungen (Web Push). Datenbank: supabase/schritte/push.sql, Server-Funktion: supabase/functions/push.
   Wer den Schalter unter Konto und Gruppen einschaltet, meldet dieses Gerät beim Push-Dienst des Browsers an
   (auf dem iPhone ab iOS 16.4, nur wenn die App auf dem Home-Bildschirm liegt). Lädt ein Gerät neue Einträge hoch,
   bittet es die Server-Funktion, den anderen Mitgliedern der Gruppe Bescheid zu geben (pushNotify, aus sync.js).
   Angezeigt wird die Mitteilung vom Service Worker (sw.js, Ereignis „push“). Ob der Schalter an ist, merkt sich
   nur dieses Gerät (localStorage ek_push). */

const push = { noFn: false, busy: false };
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
// iPhone: Push gibt es nur für Web-Apps auf dem Home-Bildschirm, nicht im normalen Safari-Tab
const isHomeApp = () => navigator.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
const pushOn = () => { try { return localStorage.getItem('ek_push') === 'on'; } catch (_) { return false; } };
const setPushOn = (on) => { try { if (on) localStorage.setItem('ek_push', 'on'); else localStorage.removeItem('ek_push'); } catch (_) { /* privat */ } };
// Schlüssel aus der Server-Funktion (base64url) -> Bytes für pushManager.subscribe
function keyBytes(b64) {
  const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
const callPush = (body) => api('/functions/v1/push', { method: 'POST', body: JSON.stringify(body) });

async function pushEnable() {
  if (!pushSupported() || !navigator.serviceWorker.controller) throw new Error(T('Mitteilungen gehen hier nicht. Auf dem iPhone: App über „Zum Home-Bildschirm“ hinzufügen und von dort öffnen.'));
  if (await Notification.requestPermission() !== 'granted') throw new Error(T('Mitteilungen sind nicht erlaubt. Ändern kannst du das in den iPhone-Einstellungen unter Mitteilungen.'));
  const reg = await navigator.serviceWorker.ready;
  const { key } = await callPush({ action: 'key' });
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  const j = sub.toJSON();
  await api('/rest/v1/rpc/push_subscribe', { method: 'POST', body: JSON.stringify({ p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_lang: LANG }) });
  setPushOn(true);
}
async function pushDisable() {
  setPushOn(false);
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (!sub) return;
    await api('/rest/v1/rpc/push_unsubscribe', { method: 'POST', body: JSON.stringify({ p_endpoint: sub.endpoint }) }).catch(() => {});
    await sub.unsubscribe();
  } catch (_) { /* aus ist aus */ }
}

// Nach dem Hochladen neuer, offener Einträge (pushChanges in sync.js): den anderen Mitgliedern der Gruppe Bescheid geben.
// items = [{ name, l }] (l = lokale ID der Liste). Läuft nebenher; Fehler stören den Abgleich nicht.
function pushNotify(g, items) {
  if (push.noFn || !items.length) return;
  const gr = sync.groups.find((x) => x.id === g);
  if (!gr || gr.kind === 'personal' || (gr.members || []).length < 2) return; // niemand sonst, dem man Bescheid geben könnte
  const lids = new Set(items.map((i) => i.l));
  const list = lids.size === 1 ? S.lists.find((l) => l.id === items[0].l)?.name || '' : '';
  callPush({ action: 'notify', g, list, names: items.map((i) => i.name) }).catch((e) => { if (e.status === 404) push.noFn = true; }); // Funktion fehlt: bis zum Neustart nicht erneut
}

// ---------- Schalter unter Konto und Gruppen ----------
function pushRow() {
  let note = T('Du bekommst eine Mitteilung, wenn jemand aus deinen Gruppen etwas auf die Liste setzt. Gilt nur für dieses Gerät.');
  if (!pushSupported() || !isHomeApp()) note = T('Geht auf dem iPhone nur, wenn die App auf dem Home-Bildschirm liegt (Teilen → „Zum Home-Bildschirm“) und von dort geöffnet wird.');
  return `<div class="sheettitle" style="margin-top:16px">${T('Mitteilungen')}</div>
    <div class="group"><label class="sheetbtn swrow"><span>${T('Neue Einträge melden')}<small>${note}</small></span><input type="checkbox" switch id="pushSwitch"${pushOn() ? ' checked' : ''}${push.busy ? ' disabled' : ''}></label></div>`;
}
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'pushSwitch') return;
  push.busy = true;
  let msg;
  try {
    if (e.target.checked) {
      await pushEnable();
      msg = T('Mitteilungen sind an.');
    } else {
      await pushDisable();
      msg = T('Mitteilungen sind aus.');
    }
  } catch (err) {
    setPushOn(false);
    // 404: Server-Funktion oder push.sql fehlt noch (supabase/ANLEITUNG.md, Schritt 12)
    msg = '!' + (err.status === 404 ? T('Mitteilungen sind in der Datenbank noch nicht eingerichtet.') : niceError(err));
  }
  push.busy = false;
  accountPage(msg);
});
