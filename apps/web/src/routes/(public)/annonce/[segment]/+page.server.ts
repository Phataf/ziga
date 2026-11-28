/**
 * Page d'une annonce (lot 12) : rendue côté serveur, sans JavaScript, mise en cache par le CDN (15 minutes, purgée à
 * chaque changement). Ancienne adresse (titre changé) : 301 vers l'actuelle. Plus en ligne : 410, avec de quoi
 * rebondir. Formulaire de contact : action du serveur, qui transmet à l'API l'adresse du visiteur.
 */
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { PUBLIC_API_URL } from '$app/env/public';
import { parseListingSegment, SHOWCASE_CACHE_CONTROL, type ShowcaseGoneView, type ShowcaseListingView } from '@ziga/shared/listings';
import { showcaseApi } from '#lib/showcase/api.server.ts';
import { fr } from '#lib/i18n/fr.ts';

export const csr = false;

export const load: PageServerLoad = async (event) => {
	const segment = event.params.segment;
	const r = await showcaseApi<ShowcaseListingView & { code?: string; details?: ShowcaseGoneView }>(
		event,
		`/listings/${encodeURIComponent(segment)}`
	);
	if (r.status === 410)
		error(410, { message: fr.showcase.goneTitle, code: 'LISTING_GONE', ...(r.body.details ? { gone: r.body.details } : {}) });
	if (r.status === 404) error(404, { message: fr.showcase.notFoundTitle, code: 'LISTING_NOT_FOUND' });
	if (r.status !== 200) error(502, { message: fr.showcase.formError, code: 'API_ERROR' });
	if (r.body.segment !== segment) redirect(301, `/annonce/${r.body.segment}`);
	// Après l'envoi du formulaire (POST), la page n'est jamais mise en cache.
	event.setHeaders({ 'cache-control': event.request.method === 'GET' ? SHOWCASE_CACHE_CONTROL.listing : SHOWCASE_CACHE_CONTROL.private });
	return { listing: r.body, apiBase: PUBLIC_API_URL };
};

export const actions: Actions = {
	default: async (event) => {
		const reference = parseListingSegment(event.params.segment)?.reference;
		if (!reference) error(404, { message: fr.showcase.notFoundTitle });
		const form = await event.request.formData();
		const values = {
			name: String(form.get('name') ?? '').slice(0, 200),
			phone: String(form.get('phone') ?? '').slice(0, 40),
			message: String(form.get('message') ?? '').slice(0, 2000)
		};
		const r = await showcaseApi<{ code?: string }>(event, `/listings/${reference}/leads`, {
			method: 'POST',
			body: { ...values, website: String(form.get('website') ?? ''), token: String(form.get('token') ?? '') }
		});
		if (r.status === 202) return { sent: true };
		const t = fr.showcase;
		const message =
			r.status === 429
				? t.formLimited
				: r.body?.code === 'CONTACT_FORM_EXPIRED'
					? t.formExpired
					: r.status === 400
						? t.formInvalid
						: r.status === 403
							? t.formUnavailable
							: r.status === 410
								? t.goneTitle
								: t.formError;
		return fail(r.status === 202 ? 400 : r.status, { error: message, values });
	}
};
