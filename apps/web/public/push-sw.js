// Importado pelo service worker do PWA (workbox importScripts).
// Mostra o push do servidor e abre o app na tela certa ao tocar.

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Rolê', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Rolê';
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: data.body || '',
        tag: data.tag,
        // Mesmo tag (o mesmo rolê): troca o aviso antigo e vibra de novo.
        renotify: !!data.tag,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        data: { url: data.url || '/' }
      }),
      // Com o app aberto, as telas buscam de novo.
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => list.forEach((c) => c.postMessage({ type: 'push', url: data.url || '/' })))
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          return c.focus().then((w) => (w || c).navigate(url));
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
