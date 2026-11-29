/**
 * Code reçu par SMS (lot 12 bis) : confirme la demande, puis la page personnelle `/d/<jeton>`. Nouveau code sur demande
 * (mêmes limites que le premier). Rien n'est lu à l'ouverture de la page.
 */
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { isUuid } from '@ziga/shared/ids';
import { fr } from '#lib/i18n/fr.ts';
import { PRIVATE_NO_STORE, searchApi, searchErrorMessage, searchLimits } from '#lib/showcase/search.server.ts';

export const csr = false;

export const load: PageServerLoad = (event) => {
	if (!isUuid(event.params.id)) error(404, fr.searchRequest.codeUnknown);
	event.setHeaders({ 'cache-control': PRIVATE_NO_STORE });
	return {};
};

export const actions: Actions = {
	verify: async (event) => {
		if (!isUuid(event.params.id)) error(404, fr.searchRequest.codeUnknown);
		const code = String((await event.request.formData()).get('code') ?? '')
			.replace(/\D/g, '')
			.slice(0, 6);
		const r = await searchApi<{ token?: string; code?: string }>(event, `/${event.params.id}/verify`, { method: 'POST', body: { code } });
		if (r.status === 200 && r.body.token) redirect(303, `/d/${r.body.token}?confirmee=1`);
		if (r.status === 404) return fail(404, { error: fr.searchRequest.codeUnknown });
		const limits = r.body?.code === 'SEARCH_REQUEST_LIMIT' ? await searchLimits(event) : undefined;
		return fail(r.status, { error: searchErrorMessage(r.status, r.body?.code, limits) });
	},
	resend: async (event) => {
		if (!isUuid(event.params.id)) error(404, fr.searchRequest.codeUnknown);
		const r = await searchApi<{ code?: string }>(event, `/${event.params.id}/resend`, { method: 'POST' });
		if (r.status === 202) return { resent: true };
		if (r.status === 404) return fail(404, { error: fr.searchRequest.codeUnknown });
		return fail(r.status, { error: searchErrorMessage(r.status, r.body?.code) });
	}
};
