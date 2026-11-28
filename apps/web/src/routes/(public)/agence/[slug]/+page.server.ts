/** Page publique d'une agence (lot 12) : présentation, badge « Agence vérifiée », annonces en cours ; ancienne adresse : 301. */
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { PUBLIC_API_URL } from '$app/env/public';
import { decodeShowcaseCursor, SHOWCASE_CACHE_CONTROL, type ShowcaseAgencyView } from '@ziga/shared/listings';
import { showcaseApi } from '#lib/showcase/api.server.ts';
import { fr } from '#lib/i18n/fr.ts';

export const csr = false;

export const load: PageServerLoad = async (event) => {
	const after = event.url.searchParams.get('apres');
	const cursor = after && decodeShowcaseCursor(after) ? `?apres=${encodeURIComponent(after)}` : '';
	const r = await showcaseApi<ShowcaseAgencyView>(event, `/organizations/${encodeURIComponent(event.params.slug)}${cursor}`);
	if (r.status === 404 || r.status === 400) error(404, { message: fr.showcase.agencyNotFound, code: 'AGENCY_NOT_FOUND' });
	if (r.status !== 200) error(502, { message: fr.showcase.formError, code: 'API_ERROR' });
	if (r.body.organization.publicSlug && r.body.organization.publicSlug !== event.params.slug)
		redirect(301, `/agence/${r.body.organization.publicSlug}`);
	event.setHeaders({ 'cache-control': SHOWCASE_CACHE_CONTROL.agency });
	return { agency: r.body, apiBase: PUBLIC_API_URL };
};
