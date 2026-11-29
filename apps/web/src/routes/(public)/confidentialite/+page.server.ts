import { SHOWCASE_CACHE_CONTROL } from '@ziga/shared/listings';
import type { PageServerLoad } from './$types';

/** Politique de confidentialité provisoire (lot 12 bis, réponse 8) : page fixe, sans JavaScript, mise en cache. */
export const load: PageServerLoad = ({ setHeaders }) => {
	setHeaders({ 'cache-control': SHOWCASE_CACHE_CONTROL.agency });
};
