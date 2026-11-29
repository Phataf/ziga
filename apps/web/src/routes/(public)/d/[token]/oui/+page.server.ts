/**
 * Lien « Oui » de la reconfirmation (lot 12 bis) : un seul bouton, « Oui, je cherche toujours », sans connexion ni
 * code. Ouvrir le lien ne change rien (un aperçu de lien ou un robot ne doit rien déclencher) : la recherche repart pour
 * 90 jours à l’envoi du formulaire. Sans JavaScript, jamais en cache.
 */
import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { fr } from '#lib/i18n/fr.ts';
import { isSearchToken, PRIVATE_NO_STORE, searchApi, searchErrorMessage, searchLimits } from '#lib/showcase/search.server.ts';

export const csr = false;

export const load: PageServerLoad = (event) => {
	if (!isSearchToken(event.params.token)) error(404, fr.searchRequest.unknownLink, { code: 'SEARCH_LINK_UNKNOWN' });
	event.setHeaders({ 'cache-control': PRIVATE_NO_STORE });
	return {};
};

export const actions: Actions = {
	default: async (event) => {
		if (!isSearchToken(event.params.token)) error(404, fr.searchRequest.unknownLink, { code: 'SEARCH_LINK_UNKNOWN' });
		const r = await searchApi<{ code?: string }>(event, `/t/${event.params.token}/resume`, { method: 'POST' });
		if (r.status === 200) return { confirmed: true, days: (await searchLimits(event)).reconfirmAfterDays };
		if (r.status === 404) return fail(404, { error: fr.searchRequest.unknownLink });
		return fail(r.status, { error: searchErrorMessage(r.status, r.body?.code) });
	}
};
