// Permite abrir la hucha sin conexión y recibir los avisos.
const CACHE = 'hucha-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const x = await fetch(r);
      if (x.ok) c.put(r, x.clone());
      return x;
    } catch (err) {
      return (await c.match(r, {ignoreSearch: true})) || (r.mode === 'navigate' && await c.match('./')) || Response.error();
    }
  })());
});
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.titulo || 'Hucha', {
    body: m.texto || 'Acuérdate de meter tu moneda de hoy.', icon: 'iconos/192.png', tag: 'hucha'
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const l = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    return l.length ? l[0].focus() : self.clients.openWindow('./');
  })());
});
