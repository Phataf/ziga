import type { PageServerLoad } from './$types';
import { loadResults } from '#lib/showcase/results.server.ts';

/** Vitrine (lot 12) : rendue côté serveur, sans JavaScript, mise en cache par le CDN. */
export const csr = false;

export const load: PageServerLoad = (event) => loadResults(event, 'rent');
