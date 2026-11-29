/**
 * Chargement d'une page de résultats (Louer, Acheter) : paramètres de l'adresse lus par la règle partagée (tolérante),
 * forme canonique transmise à l'API, cache court quand des filtres sont posés (lot 12).
 */
import type { RequestEvent } from '@sveltejs/kit';
import { PUBLIC_API_URL } from '$app/env/public';
import {
	parseShowcaseQuery,
	SHOWCASE_CACHE_CONTROL,
	showcaseQueryString,
	type ListingOperation,
	type ShowcasePageView
} from '@ziga/shared/listings';
import { showcaseApi } from './api.server.ts';

export interface Places {
	communes: { id: string; name: string }[];
	neighborhoods: { id: string; communeId: string; name: string }[];
	/** Lot 12 bis : demandes de recherche ouvertes (`listings.search_alerts`). */
	searchAlerts?: boolean;
}

export async function loadResults(event: RequestEvent, operation: ListingOperation) {
	const { filters, cursor } = parseShowcaseQuery(operation, event.url.searchParams);
	const query = showcaseQueryString(filters, cursor);
	const [page, places] = await Promise.all([
		showcaseApi<ShowcasePageView>(event, `/listings?operation=${operation}${query ? `&${query}` : ''}`),
		showcaseApi<Places>(event, '/places')
	]);
	if (page.status === 429) {
		event.setHeaders({ 'cache-control': SHOWCASE_CACHE_CONTROL.private, 'retry-after': '60' });
		return {
			operation,
			filters,
			results: { items: [], next: null },
			places: places.body,
			nextQuery: null,
			apiBase: PUBLIC_API_URL,
			limited: true
		};
	}
	event.setHeaders({ 'cache-control': query ? SHOWCASE_CACHE_CONTROL.listFiltered : SHOWCASE_CACHE_CONTROL.listRoot });
	const nextQuery = page.body.next
		? `${showcaseQueryString(filters)}${showcaseQueryString(filters) ? '&' : ''}apres=${page.body.next}`
		: null;
	return { operation, filters, results: page.body, places: places.body, nextQuery, apiBase: PUBLIC_API_URL, limited: false };
}
