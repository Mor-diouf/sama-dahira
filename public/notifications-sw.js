/* Sama Dahira : réception des notifications (chargé par le service worker de l'application) */

self.addEventListener('push', (event) => {
  let m = {};
  try { m = event.data ? event.data.json() : {}; } catch { m = { texte: event.data ? event.data.text() : '' }; }
  const options = {
    body: m.texte || '',
    icon: '/pwa-192.png',
    // Petite icône d'Android (barre d'état, en-tête de la notification) : silhouette blanche sur fond transparent,
    // sinon Chrome met la sienne
    badge: '/badge-notification.png',
    data: { url: m.url || '/' },
    tag: m.tag || undefined,
    renotify: !!m.tag,
    lang: 'fr',
  };
  if (m.image) options.image = m.image;
  event.waitUntil(self.registration.showNotification(m.titre || 'Dahira', options));
});

// Toucher la notification ouvre l'application sur la bonne page
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const cible = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const f of fenetres) {
      if (new URL(f.url).origin === self.location.origin) {
        await f.focus();
        if ('navigate' in f) await f.navigate(cible).catch(() => undefined);
        return;
      }
    }
    await self.clients.openWindow(cible);
  })());
});
