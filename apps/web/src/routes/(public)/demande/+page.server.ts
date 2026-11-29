/**
 * « Je cherche un logement » (lot 12 bis, D31) : formulaire rendu par le serveur, sans JavaScript ni cookie. Le jeton
 * signé du formulaire (champ piège et délai minimal) vient de l'API ; l'envoi passe par une action du serveur, qui
 * transmet l'adresse du visiteur. Ensuite : la page du code reçu par SMS.
 */
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { ListingOperation } from '@ziga/shared/listings';
import { showcaseApi } from '#lib/showcase/api.server.ts';
import type { Places } from '#lib/showcase/results.server.ts';
import { criteriaFromForm, phoneFromForm, searchFormValues } from '#lib/showcase/search-form.ts';
import { PRIVATE_NO_STORE, searchApi, searchErrorMessage } from '#lib/showcase/search.server.ts';

export const csr = false;

const operationOf = (url: URL): ListingOperation => (url.searchParams.get('type') === 'acheter' ? 'sale' : 'rent');

export const load: PageServerLoad = async (event) => {
	event.setHeaders({ 'cache-control': PRIVATE_NO_STORE });
	const [token, places] = await Promise.all([
		searchApi<{ token: string; open: boolean }>(event, '/form-token'),
		showcaseApi<Places>(event, '/places')
	]);
	return { operation: operationOf(event.url), token: token.body.token, open: token.body.open, places: places.body };
};

export const actions: Actions = {
	default: async (event) => {
		const operation = operationOf(event.url);
		const form = await event.request.formData();
		const values = searchFormValues(form);
		const r = await searchApi<{ id?: string; code?: string; details?: { path: string; message: string }[] }>(event, '', {
			method: 'POST',
			body: {
				criteria: criteriaFromForm(operation, values),
				name: values.name.trim() || null,
				phone: phoneFromForm(values.phone),
				consent: form.get('consent') === 'on',
				website: String(form.get('website') ?? ''),
				token: String(form.get('token') ?? '')
			}
		});
		if (r.status === 202 && r.body.id) redirect(303, `/demande/code/${r.body.id}`);
		// « criteria.places.0.communeId » : le champ du formulaire est « places ».
		const issues = (Array.isArray(r.body?.details) ? r.body.details : []).map((i) => ({
			field: i.path.split('.').find((part) => part !== 'criteria') ?? '',
			message: i.message
		}));
		return fail(r.status >= 400 && r.status < 600 ? r.status : 400, { error: searchErrorMessage(r.status, r.body?.code), issues, values });
	}
};
