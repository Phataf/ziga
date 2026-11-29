/**
 * Lien « Stop » des SMS (lot 12 bis, réponse 4) : la page n'a qu'un bouton, « Arrêter mes messages », sans connexion ni
 * code. Ouvrir le lien n'arrête rien (un aperçu de lien ou un robot ne doit rien déclencher) : l'arrêt se fait à l'envoi
 * du formulaire. Marche aussi avec un lien révoqué, et interrupteur coupé (règle 10). Sans JavaScript, jamais en cache.
 */
import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { fr } from '#lib/i18n/fr.ts';
import { isSearchToken, PRIVATE_NO_STORE, searchApi, searchErrorMessage } from '#lib/showcase/search.server.ts';

export const csr = false;

export const load: PageServerLoad = (event) => {
	if (!isSearchToken(event.params.token)) error(404, fr.searchRequest.unknownLink, { code: 'SEARCH_LINK_UNKNOWN' });
	event.setHeaders({ 'cache-control': PRIVATE_NO_STORE });
	return {};
};

export const actions: Actions = {
	default: async (event) => {
		if (!isSearchToken(event.params.token)) error(404, fr.searchRequest.unknownLink, { code: 'SEARCH_LINK_UNKNOWN' });
		const r = await searchApi<{ code?: string }>(event, `/t/${event.params.token}/stop`, { method: 'POST' });
		if (r.status === 200) return { stopped: true };
		if (r.status === 404) return fail(404, { error: fr.searchRequest.unknownLink });
		return fail(r.status, { error: searchErrorMessage(r.status, r.body?.code) });
	}
};
