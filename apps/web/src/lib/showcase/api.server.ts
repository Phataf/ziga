/**
 * Accès du serveur web à l'API publique de la vitrine (lot 12). L'adresse IP du visiteur est transmise avec la clé
 * interne (`SHOWCASE_INTERNAL_KEY`) : les limites de débit de l'API comptent le visiteur, pas le serveur web. Vitrine
 * fermée (`listings.public_showcase`) : 503, page de maintenance.
 */
import { error, type RequestEvent } from '@sveltejs/kit';
import { PUBLIC_API_URL } from '$app/env/public';
import { SHOWCASE_INTERNAL_KEY } from '$app/env/private';
import { fr } from '#lib/i18n/fr.ts';

export interface ApiReply<T> {
	status: number;
	body: T;
}

export function visitorHeaders(event: Pick<RequestEvent, 'getClientAddress'>): Record<string, string> {
	const headers: Record<string, string> = { accept: 'application/json' };
	if (SHOWCASE_INTERNAL_KEY) {
		headers['x-ziga-internal-key'] = SHOWCASE_INTERNAL_KEY;
		try {
			headers['x-ziga-client-ip'] = event.getClientAddress();
		} catch {
			// Adresse inconnue (rendu sans requête réelle) : l'API compte la connexion du serveur web.
		}
	}
	return headers;
}

/** Appel de l'API publique ; 503 de l'API : page de maintenance ; autre erreur imprévue : 502. */
export async function showcaseApi<T>(
	event: Pick<RequestEvent, 'getClientAddress'>,
	path: string,
	init: { method?: 'GET' | 'POST'; body?: unknown } = {}
): Promise<ApiReply<T>> {
	let response: Response;
	try {
		response = await fetch(`${PUBLIC_API_URL}/public/showcase${path}`, {
			method: init.method ?? 'GET',
			headers: { ...visitorHeaders(event), ...(init.body === undefined ? {} : { 'content-type': 'application/json' }) },
			body: init.body === undefined ? undefined : JSON.stringify(init.body)
		});
	} catch {
		error(502, { message: fr.showcase.maintenanceText, code: 'API_UNREACHABLE' });
	}
	if (response.status === 503) error(503, { message: fr.showcase.maintenanceText, code: 'SHOWCASE_CLOSED' });
	const text = await response.text();
	return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
}
