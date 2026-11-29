import type { PageServerLoad } from './$types';
import { PUBLIC_API_URL } from '$app/env/public';
import { SHOWCASE_CACHE_CONTROL, type ShowcasePageView } from '@ziga/shared/listings';
import { showcaseApi } from '#lib/showcase/api.server.ts';
import type { Places } from '#lib/showcase/results.server.ts';

/** Accueil de la vitrine (lot 12) : rendu côté serveur, sans JavaScript, mis en cache par le CDN. */
export const csr = false;

export const load: PageServerLoad = async (event) => {
	const [rent, sale, places] = await Promise.all([
		showcaseApi<ShowcasePageView>(event, '/listings?operation=rent'),
		showcaseApi<ShowcasePageView>(event, '/listings?operation=sale'),
		showcaseApi<Places>(event, '/places')
	]);
	event.setHeaders({ 'cache-control': SHOWCASE_CACHE_CONTROL.listRoot });
	return {
		rent: rent.body?.items?.slice(0, 6) ?? [],
		sale: sale.body?.items?.slice(0, 3) ?? [],
		searchAlerts: places.body?.searchAlerts === true,
		apiBase: PUBLIC_API_URL
	};
};
