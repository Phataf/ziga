/**
 * « Retrouver mes demandes » (lot 12 bis) : numéro, puis code reçu par SMS, puis un nouveau lien par demande ; les
 * anciens liens sont révoqués. Même réponse que le numéro ait des demandes ou non. Sans JavaScript, jamais en cache.
 */
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { phoneFromForm } from '#lib/showcase/search-form.ts';
import { PRIVATE_NO_STORE, searchApi, searchErrorMessage } from '#lib/showcase/search.server.ts';

export const csr = false;

export const load: PageServerLoad = async (event) => {
	event.setHeaders({ 'cache-control': PRIVATE_NO_STORE });
	const token = await searchApi<{ token: string }>(event, '/form-token');
	return { token: token.body.token };
};

export const actions: Actions = {
	find: async (event) => {
		const form = await event.request.formData();
		const phone = phoneFromForm(String(form.get('phone') ?? '').slice(0, 40));
		const r = await searchApi<{ code?: string }>(event, '/find', {
			method: 'POST',
			body: { phone, website: String(form.get('website') ?? ''), token: String(form.get('token') ?? '') }
		});
		if (r.status === 202) return { sent: true, phone };
		return fail(r.status, { error: searchErrorMessage(r.status, r.body?.code), phone });
	},
	verify: async (event) => {
		const form = await event.request.formData();
		const phone = String(form.get('phone') ?? '').slice(0, 20);
		const code = String(form.get('code') ?? '')
			.replace(/\D/g, '')
			.slice(0, 6);
		const r = await searchApi<{ code?: string; requests?: { id: string; token: string; status: string }[] }>(event, '/find/verify', {
			method: 'POST',
			body: { phone, code }
		});
		if (r.status === 200) return { requests: r.body.requests ?? [] };
		return fail(r.status, { error: searchErrorMessage(r.status, r.body?.code), sent: true, phone });
	}
};
