// Service Worker: legt die App-Dateien beim ersten Besuch im Cache,
// damit die App danach auch ohne Netz startet.
const CACHE = 'einkaufsroute-v0.12.0';
const FILES = ['./', 'index.html', 'style.css', 'js/en.js', 'js/sprache.js', 'js/grund.js', 'js/ansichten.js', 'js/oberflaeche.js', 'js/listen.js', 'js/kategorien.js', 'js/geschaefte.js', 'js/gesten.js', 'js/ereignisse.js', 'js/essen.js', 'js/bedienung.js', 'js/listentypen.js', 'js/gruppen.js', 'js/hilfe.js', 'js/spass.js', 'js/historie.js', 'js/start.js', 'config.js', 'sync.js', 'siri.js', 'teilen.js', 'mitteilungen.js', 'gast.html', 'gast.js', 'ueber.html', 'about.html', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  // cache: 'reload' = immer frisch vom Server, nicht aus dem kurzen Browser-Zwischenspeicher (sonst landen alte Dateien in der neuen Version)
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Erst Cache, sonst Netz. Eigene Daten liegen in IndexedDB und kommen hier nicht vor.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; // Server-Abfragen gehen direkt ins Netz
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});

// Die App fragt nach der Version (Anzeige unten in den Einstellungen)
self.addEventListener('message', (e) => { if (e.data === 'version') e.source?.postMessage({ version: CACHE }); });

// Mitteilungen (mitteilungen.js, Server-Funktion supabase/functions/push). Das iPhone verlangt, dass jede Push-Nachricht
// sichtbar angezeigt wird. Gleiches tag = eine neue Mitteilung derselben Gruppe ersetzt die alte, wo das Gerät es kann.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Einkaufsroute', { body: d.body || '', tag: d.tag, icon: 'icon-192.png' }));
});
// Antippen: offene App nach vorn holen, sonst öffnen
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => (wins.length ? wins[0].focus() : self.clients.openWindow('./'))));
});
