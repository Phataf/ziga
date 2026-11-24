/**
 * Jeton du formulaire de contact (lot 12) : date d'émission signée (HMAC-SHA256), liée à la référence de l'annonce.
 * Il sert la règle anti-robots de packages/shared (`contactVerdict` : délai minimal, âge maximal) sans service tiers ni
 * cookie : la page de l'annonce reste cachable par le CDN.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export class ContactTokens {
	readonly #secret: Buffer;

	/** Sans secret (développement, tests) : un secret aléatoire propre au processus. Obligatoire en production. */
	constructor(secret: string | undefined) {
		this.#secret = secret ? Buffer.from(secret, 'utf8') : randomBytes(32);
	}

	private sign(issuedAt: number, reference: string): string {
		return createHmac('sha256', this.#secret).update(`${issuedAt}.${reference}`).digest('base64url');
	}

	issue(reference: string, now = Date.now()): string {
		return `${now}.${this.sign(now, reference)}`;
	}

	/** Date d'émission d'un jeton valide pour cette annonce, ou null (jeton forgé, d'une autre annonce, mal formé). */
	issuedAt(token: string, reference: string): number | null {
		const m = /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(token);
		if (!m) return null;
		const issuedAt = Number(m[1]);
		const expected = Buffer.from(this.sign(issuedAt, reference));
		const given = Buffer.from(m[2]!);
		return expected.length === given.length && timingSafeEqual(expected, given) ? issuedAt : null;
	}
}
