// Notifications du navigateur d'une demande de recherche (lot 12 bis) : script sans bibliothèque, chargé par la seule
// page personnelle /d/<jeton>. Sans lui, la page marche entièrement ; les alertes arrivent alors par SMS.
(function () {
	var box = document.querySelector('[data-testid="demande-notifications"]');
	if (!box) return;
	var button = box.querySelector('[data-notifications-enable]');
	var status = box.querySelector('[data-notifications-status]');
	var say = function (key) {
		status.textContent = box.getAttribute('data-text-' + key) || '';
	};
	var iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
	var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
	if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
		say(iphone && !standalone ? 'iphone' : 'unsupported');
		return;
	}
	if (Notification.permission === 'denied') {
		say('denied');
		return;
	}
	var key = function (base64) {
		var padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
		var raw = atob(padded);
		var out = new Uint8Array(raw.length);
		for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
		return out;
	};
	var subscribe = function () {
		return navigator.serviceWorker
			.register('/demande-sw.js', { scope: '/d/' })
			.then(function () {
				return navigator.serviceWorker.ready;
			})
			.then(function (reg) {
				return reg.pushManager.getSubscription().then(function (existing) {
					return (
						existing || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(box.getAttribute('data-push-key')) })
					);
				});
			})
			.then(function (sub) {
				return fetch(box.getAttribute('data-endpoint'), {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify(sub.toJSON())
				});
			})
			.then(function (r) {
				if (!r.ok) throw new Error('abonnement refusé');
				button.hidden = true;
				say('enabled');
			});
	};
	button.hidden = false;
	button.addEventListener('click', function () {
		Notification.requestPermission().then(function (permission) {
			if (permission !== 'granted') return say('denied');
			return subscribe().catch(function () {
				say('unsupported');
			});
		});
	});
})();
