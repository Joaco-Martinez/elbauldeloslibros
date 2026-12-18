/* Service worker del panel (/admin): solo recibe los avisos push y abre el pedido al tocarlos.
   No guarda nada en caché ni toca las páginas de la tienda. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'El Baul de los Libros', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'El Baul de los Libros';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/apple-icon',
      badge: '/apple-icon',
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: data.url || '/admin/pedidos' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/admin/pedidos', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // Si el panel ya está abierto, se usa esa ventana.
      for (const client of windows) {
        if (new URL(client.url).pathname.startsWith('/admin') && 'focus' in client) {
          await client.focus();
          if ('navigate' in client) await client.navigate(target);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
