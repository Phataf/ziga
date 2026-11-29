/**
 * Accès du serveur web aux routes publiques des demandes de recherche (lot 12 bis), avec l'adresse IP du visiteur et la
 * clé interne, comme la vitrine. Les pages des demandes ne sont jamais mises en cache (lien personnel, données du visiteur).
 */
import { error, type RequestEvent } from '@sveltejs/kit';
import { PUBLIC_API_URL } from '$app/env/public';
import { fr } from '#lib/i18n/fr.ts';
import { visitorHeaders, type ApiReply } from './api.server.ts';

export const PRIVATE_NO_STORE = 'private, no-store';

export async function searchApi<T>(
	event: Pick<RequestEvent, 'getClientAddress'>,
	path: string,
	init: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {}
): Promise<ApiReply<T>> {
	let response: Response;
	try {
		response = await fetch(`${PUBLIC_API_URL}/public/search-requests${path}`, {
			method: init.method ?? 'GET',
			headers: { ...visitorHeaders(event), ...(init.body === undefined ? {} : { 'content-type': 'application/json' }) },
			body: init.body === undefined ? undefined : JSON.stringify(init.body)
		});
	} catch {
		error(502, fr.searchRequest.errorGeneric, { code: 'API_UNREACHABLE' });
	}
	if (response.status === 503 && (await response.clone().text()).includes('SHOWCASE_CLOSED'))
		error(503, fr.showcase.maintenanceText, { code: 'SHOWCASE_CLOSED' });
	const text = await response.text();
	return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
}

/** Jeton du lien personnel : 16 caractères base64url ; autre chose est un lien inconnu, sans appel à l'API. */
export const isSearchToken = (token: string) => /^[A-Za-z0-9_-]{16}$/.test(token);

/** Message d'erreur d'un envoi refusé par l'API. */
export function searchErrorMessage(status: number, code: string | undefined): string {
	const t = fr.searchRequest;
	if (code === 'SEARCH_FORM_EXPIRED') return t.errorExpired;
	if (code === 'SEARCH_CODES_SATURATED') return t.errorSaturated;
	if (code === 'SEARCH_REQUEST_LIMIT') return t.errorLimit;
	if (code === 'SEARCH_CODE_INVALID') return t.codeInvalid;
	if (code === 'FEATURE_DISABLED') return t.closed;
	if (status === 429) return t.errorLimited;
	if (status === 400) return t.errorInvalid;
	return t.errorGeneric;
}
