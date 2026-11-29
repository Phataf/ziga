// Service worker des notifications des demandes de recherche (lot 12 bis), limité aux pages /d/ : il n'affiche que les
// alertes envoyées par Ziga et ouvre la page personnelle au toucher. Aucun cache, aucune autre fonction.
self.addEventListener('push', function (event) {
	var data;
	try {
		data = event.data ? event.data.json() : {};
	} catch {
		data = {};
	}
	event.waitUntil(
		self.registration.showNotification(data.title || 'Ziga', {
			body: data.body || '',
			icon: '/icon-192.png',
			badge: '/icon-192.png',
			data: { url: data.url || '/' }
		})
	);
});

self.addEventListener('notificationclick', function (event) {
	event.notification.close();
	var url = (event.notification.data && event.notification.data.url) || '/';
	event.waitUntil(self.clients.openWindow(url));
});
