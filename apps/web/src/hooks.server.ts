/**
 * En-têtes de cache des pages de la vitrine en erreur (lot 12, packages/shared `SHOWCASE_CACHE_CONTROL`) : une annonce
 * retirée (410) se met en cache 5 minutes ; une adresse inconnue (404) une minute ; la maintenance (503) une minute,
 * avec `Retry-After`. Les pages réussies posent les leurs dans leur chargement. Aucune page de la vitrine ne pose de
 * cookie (le CDN ne met pas en cache une réponse qui en pose).
 */
import type { Handle } from '@sveltejs/kit/hooks';
import { SHOWCASE_CACHE_CONTROL } from '@ziga/shared/listings';

const SHOWCASE = /^\/(?:$|louer\/?$|acheter\/?$|annonce\/|agence\/|sitemap\.xml$)/;

export const handle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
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
