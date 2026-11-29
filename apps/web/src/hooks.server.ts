/**
 * En-têtes de cache des pages de la vitrine en erreur (lot 12, packages/shared `SHOWCASE_CACHE_CONTROL`) : une annonce
 * retirée (410) se met en cache 5 minutes ; une adresse inconnue (404) une minute ; la maintenance (503) une minute,
 * avec `Retry-After`. Les pages réussies posent les leurs dans leur chargement. Aucune page de la vitrine ne pose de
 * cookie (le CDN ne met pas en cache une réponse qui en pose).
 */
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { SHOWCASE_CACHE_CONTROL } from '@ziga/shared/listings';
import { maskSearchTokens } from '@ziga/shared/search-messages';

const SHOWCASE = /^\/(?:$|louer\/?$|acheter\/?$|annonce\/|agence\/|sitemap\.xml$)/;

/**
 * Lot 12 bis : pages des demandes de recherche. Le jeton de `/d/<jeton>` est une clé d'accès : `strict-origin` n'envoie
 * que l'origine dans l'en-tête Referer, même vers notre site, et garde l'en-tête `Origin` des formulaires (protection
 * de SvelteKit contre les envois d'un autre site).
 */
const SEARCH_PAGES = /^\/(?:d\/|demande(?:\/|$))/;

export const handle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	if (SEARCH_PAGES.test(event.url.pathname)) response.headers.set('referrer-policy', 'strict-origin');
	if (!SHOWCASE.test(event.url.pathname) || event.request.method !== 'GET') return response;
	const cache: Partial<Record<number, string>> = {
		410: SHOWCASE_CACHE_CONTROL.gone,
		404: 'public, max-age=60, s-maxage=60',
		503: SHOWCASE_CACHE_CONTROL.maintenance,
		502: SHOWCASE_CACHE_CONTROL.private
	};
	const value = cache[response.status];
	if (value) {
		response.headers.set('cache-control', value);
		if (response.status === 503) response.headers.set('retry-after', '60');
	}
	return response;
};

/**
 * Erreur inattendue du serveur web : une ligne JSON, le chemin sans jeton du lien personnel (lot 12 bis) ; jamais le
 * détail de la requête.
 */
export const handleError: HandleServerError = ({ kind, error, event }) => {
	const detail = error instanceof Error ? (error.stack ?? error.message) : JSON.stringify(error);
	// eslint-disable-next-line no-console -- seul journal du serveur web : une ligne JSON par erreur inattendue.
	console.error(
		JSON.stringify({
			level: 'error',
			kind,
			method: event.request.method,
			path: maskSearchTokens(event.url.pathname),
			error: maskSearchTokens(detail ?? '')
		})
	);
};
