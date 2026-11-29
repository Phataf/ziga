/**
 * Page personnelle d'une demande (lot 12 bis), `/d/<jeton>` : le lien reçu par SMS. Lire ne change jamais rien (réponse
 * 4) ; chaque geste est l'envoi d'un formulaire. Lien révoqué : il ne montre plus rien, mais l'arrêt reste possible.
 * Jamais mise en cache.
 */
import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { PUBLIC_API_URL } from '$app/env/public';
import { isUuid } from '@ziga/shared/ids';
import type { SearchInterestResult, SearchRequestRevokedView, SearchRequestView } from '@ziga/shared/search-match';
import { fr } from '#lib/i18n/fr.ts';
import { isSearchToken, PRIVATE_NO_STORE, searchApi, searchErrorMessage, searchLimits } from '#lib/showcase/search.server.ts';

export const csr = false;

function token(event: Pick<RequestEvent, 'params'>): string {
	if (!isSearchToken(event.params.token)) error(404, fr.searchRequest.unknownLink, { code: 'SEARCH_LINK_UNKNOWN' });
	return event.params.token;
}

export const load: PageServerLoad = async (event) => {
	const tk = token(event);
	event.setHeaders({ 'cache-control': PRIVATE_NO_STORE });
	const [r, key] = await Promise.all([
		searchApi<SearchRequestView | SearchRequestRevokedView>(event, `/t/${tk}`),
		searchApi<{ publicKey: string | null }>(event, '/push-key')
	]);
	if (r.status === 404) error(404, fr.searchRequest.unknownLink, { code: 'SEARCH_LINK_UNKNOWN' });
	if (r.status !== 200) error(502, fr.searchRequest.errorGeneric, { code: 'API_ERROR' });
	return {
		token: tk,
		request: 'revoked' in r.body ? null : r.body,
		confirmed: event.url.searchParams.has('confirmee'),
		pushKey: key.body?.publicKey ?? null,
		apiBase: PUBLIC_API_URL
	};
};

async function act(event: RequestEvent, path: string, done: 'dismiss' | 'pause' | 'resume' | 'stopAll') {
	const r = await searchApi<{ code?: string; stopped?: number }>(event, `/t/${token(event)}${path}`, { method: 'POST' });
	if (r.status === 200)
		return { done, stopped: r.body?.stopped ?? null, days: done === 'resume' ? (await searchLimits(event)).reconfirmAfterDays : null };
	return fail(r.status, { error: searchErrorMessage(r.status, r.body?.code) });
}

async function matchId(event: RequestEvent): Promise<string> {
	const id = String((await event.request.formData()).get('match') ?? '');
	if (!isUuid(id)) error(400, fr.searchRequest.errorInvalid);
	return id;
}

export const actions: Actions = {
	interested: async (event) => {
		const id = await matchId(event);
		const r = await searchApi<SearchInterestResult & { code?: string }>(event, `/t/${token(event)}/matches/${id}/interested`, {
			method: 'POST'
		});
		if (r.status !== 200) return fail(r.status, { error: searchErrorMessage(r.status, r.body?.code) });
		return { interest: { matchId: id, result: r.body as SearchInterestResult } };
	},
	dismiss: async (event) => act(event, `/matches/${await matchId(event)}/dismiss`, 'dismiss'),
	pause: (event) => act(event, '/pause', 'pause'),
	resume: (event) => act(event, '/resume', 'resume'),
	stopAll: (event) => act(event, '/stop-all', 'stopAll')
};
