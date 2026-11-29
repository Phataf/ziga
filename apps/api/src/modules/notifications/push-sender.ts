/**
 * Notifications du navigateur (lot 12 bis, demandes de recherche) derrière une interface (CLAUDE.md §4).
 * - `webpush` : bibliothèque web-push 3.6.7 (MPL-2.0, validée par le porteur), clés VAPID de la plateforme ;
 * - `console` : sortie standard, en développement ;
 * - `memory` : tests (une adresse qui contient `/expired` répond comme un abonnement expiré, `/fail` comme une panne).
 * La charge utile ne contient jamais le numéro ni le nom : un titre, une phrase et le lien personnel.
 */
import webpush from 'web-push';

export interface PushTarget {
	endpoint: string;
	p256dh: string;
	auth: string;
}

/** `expired` : le service du navigateur a oublié l'abonnement (404 ou 410), à ne plus jamais utiliser. */
export type PushOutcome = 'sent' | 'expired' | 'failed';

export interface PushSender {
	/** Clé publique VAPID donnée au navigateur pour s'abonner ; `null` si les notifications ne sont pas proposées. */
	readonly publicKey: string | null;
	send(target: PushTarget, payload: string): Promise<PushOutcome>;
}

export const PUSH_SENDER = Symbol('PUSH_SENDER');

/** Une alerte qui n'est pas remise sous 24 heures n'a plus d'intérêt (le SMS du lendemain prendrait le relais). */
const TTL_SECONDS = 24 * 3600;

export class WebPushSender implements PushSender {
	constructor(
		readonly publicKey: string,
		private readonly privateKey: string,
		private readonly subject: string
	) {}

	async send(target: PushTarget, payload: string): Promise<PushOutcome> {
		try {
			await webpush.sendNotification({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, payload, {
				vapidDetails: { subject: this.subject, publicKey: this.publicKey, privateKey: this.privateKey },
				TTL: TTL_SECONDS,
				urgency: 'normal',
				timeout: 10_000
			});
			return 'sent';
		} catch (error) {
			const status = error instanceof webpush.WebPushError ? error.statusCode : null;
			return status === 404 || status === 410 ? 'expired' : 'failed';
		}
	}
}

export class ConsolePushSender implements PushSender {
	constructor(readonly publicKey: string | null) {}

	async send(target: PushTarget, payload: string): Promise<PushOutcome> {
		process.stdout.write(`[Notification de développement] ${target.endpoint} : ${payload}\n`);
		return 'sent';
	}
}

export class MemoryPushSender implements PushSender {
	readonly sent: { endpoint: string; payload: string }[] = [];

	constructor(readonly publicKey: string | null) {}

	async send(target: PushTarget, payload: string): Promise<PushOutcome> {
		if (target.endpoint.includes('/expired')) return 'expired';
		if (target.endpoint.includes('/fail')) return 'failed';
		this.sent.push({ endpoint: target.endpoint, payload });
		return 'sent';
	}
}
