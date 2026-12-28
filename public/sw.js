// Garde l'app (jamais les données) pour un démarrage rapide, et affiche les alertes.
const CACHE = 'palier-9';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api') || u.pathname === '/mcp' || u.pathname === '/version.json' || ['/retour-banque', '/autoriser'].includes(u.pathname) || /^\/(oauth|\.well-known)\//.test(u.pathname) || /^\/(confidentialite|conditions)/.test(u.pathname)) return;
  const garder = (r) => { if (r.ok && (e.request.mode === 'navigate' || !/html/.test(r.headers.get('content-type') || ''))) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(e.request.mode === 'navigate' ? '/' : e.request, c))); } return r; };
  if (/^\/(assets|logos)\//.test(u.pathname)) e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then(garder)));
  else e.respondWith(fetch(e.request).then(garder).catch(() => caches.match(e.request.mode === 'navigate' ? '/' : e.request).then((r) => r || Response.error())));
});
self.addEventListener('push', (e) => { let m = {}; try { m = e.data.json(); } catch { /* vide */ } e.waitUntil(self.registration.showNotification(m.titre || 'Marge', { body: m.texte || '', icon: '/icone-192.png', badge: '/icone-192.png', data: { lien: m.lien || '' } })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const adresse = `/#/${e.notification.data?.lien || ''}`; e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => (l[0] ? l[0].navigate(adresse).then((c) => c?.focus()) : self.clients.openWindow(adresse)))); });
