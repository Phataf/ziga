/**
 * Lot 12 : annonces de test par l'API, comme le ferait l'application : logement disponible sous mandat qui autorise la
 * publication, trois vraies photos (envoi présigné, traitement par le worker), annonce créée puis publiée (préparation
 * par le worker). Chaque test crée sa propre agence : rien ne se croise entre tests parallèles.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type APIRequestContext } from '@playwright/test';
import { newId } from '@ziga/shared/ids';
import { addDays, toIsoDate } from '@ziga/shared/dates';
import { availableUnit, freshAgency, get, leaseViaApi, login, post, type Agency } from './agency';
import { accounts, API_URL } from './support';

const PHOTO = readFileSync(join(import.meta.dirname, 'fixtures', 'photo.jpg'));

/** Une photo envoyée et traitée (variantes WebP prêtes). */
export async function readyPhoto(request: APIRequestContext, agency: Agency, propertyId: string, unitId: string | null): Promise<string> {
	const id = newId();
	await post(request, agency.headers, '/media', { id, propertyId, unitId, mimeType: 'image/jpeg', byteSize: PHOTO.length });
	const upload = await (await request.post(`${API_URL}/media/${id}/upload-url`, { headers: agency.headers })).json();
	const put = await request.fetch(upload.url, { method: 'PUT', headers: upload.headers, data: PHOTO });
	expect(put.status(), 'envoi de la photo').toBeLessThan(300);
	await post(request, agency.headers, `/media/${id}/uploaded`, {});
	await expect
		.poll(async () => (await get<{ status: string }>(request, agency.headers, `/media/${id}`)).status, { timeout: 30_000 })
		.toBe('ready');
	return id;
}

export interface PublishedListing {
	agency: Agency;
	listingId: string;
	reference: string;
	segment: string;
	propertyId: string;
	unitId: string;
}

/** Une annonce de location en ligne (worker), dans une agence neuve, ou dans `agency`. */
export async function publishedListing(
	request: APIRequestContext,
	options: { agency?: Agency; agencyName?: string; title?: string; price?: number; unit?: Record<string, unknown> } = {}
): Promise<PublishedListing> {
	const agency = options.agency ?? (await freshAgency(request, options.agencyName ?? `Agence vitrine ${newId().slice(-6)}`));
	const { propertyId, unitId } = await availableUnit(request, agency, { canPublish: true });
	if (options.unit) {
		const r = await request.patch(`${API_URL}/units/${unitId}`, { headers: agency.headers, data: options.unit });
		expect(r.status(), JSON.stringify(await r.json())).toBe(200);
	}
	const photos = [
		await readyPhoto(request, agency, propertyId, unitId),
		await readyPhoto(request, agency, propertyId, unitId),
		await readyPhoto(request, agency, propertyId, null)
	];
	const listingId = newId();
	await post(request, agency.headers, '/listings', {
		id: listingId,
		operation: 'rent',
		unitId,
		title: options.title ?? 'Appartement 2 chambres à Tampouy',
		description: 'Lumineux, au calme, à deux pas du goudron.',
		price: options.price ?? 75_000,
		photoIds: photos
	});
	const r = await request.post(`${API_URL}/listings/${listingId}/publish`, { headers: agency.headers, data: {} });
	expect(r.status(), JSON.stringify(await r.json())).toBe(200);
	const view = await expect
		.poll(async () => (await get<{ visibility: string }>(request, agency.headers, `/listings/${listingId}`)).visibility, {
			timeout: 30_000
		})
		.toBe('published')
		.then(() => get<{ reference: string; title: string }>(request, agency.headers, `/listings/${listingId}`));
	// La ligne publique est écrite par le worker, dans la même transaction que la mise en ligne.
	const segment = await expect
		.poll(
			async () => {
				const p = await request.get(`${API_URL}/public/showcase/listings?operation=rent`);
				const items = ((await p.json()) as { items: { reference: string; segment: string }[] }).items;
				return items.find((i) => i.reference === view.reference)?.segment ?? '';
			},
			{ timeout: 30_000 }
		)
		.not.toBe('')
		.then(async () => {
			const p = await request.get(`${API_URL}/public/showcase/listings?operation=rent`);
			return ((await p.json()) as { items: { reference: string; segment: string }[] }).items.find((i) => i.reference === view.reference)!
				.segment;
		});
	return { agency, listingId, reference: view.reference, segment, propertyId, unitId };
}

/** Lot 12, étape 4c : l'agence remplit ses identifiants (RCCM, IFU) et le back-office la vérifie (D34). */
export async function verifyAgency(request: APIRequestContext, agency: Agency): Promise<void> {
	const r = await request.patch(`${API_URL}/organization`, {
		headers: agency.headers,
		data: { rccm: 'BF-OUA-2026-B-0112', ifu: '00012345Z' }
	});
	expect(r.status(), await r.text()).toBe(200);
	const admin = await login(request, accounts.admin.phone, accounts.admin.password);
	const v = await request.post(`${API_URL}/admin/organizations/${agency.id}/verify`, { headers: { Authorization: `Bearer ${admin}` } });
	expect(v.status(), await v.text()).toBe(204);
}

/**
 * Un bien à vendre et à louer (`both`) : une unité louée sous mandat de gestion (« Vente occupée »), documents fonciers
 * déclarés, et, si demandé, un mandat de vente en vigueur sur le bien entier qui autorise la publication.
 */
export async function saleProperty(
	request: APIRequestContext,
	agency: Agency,
	opts: { saleMandate: boolean }
): Promise<{ propertyId: string; unitId: string }> {
	const { propertyId, unitId } = await availableUnit(request, agency);
	const property = await get<{ ownerId: string }>(request, agency.headers, `/properties/${propertyId}`);
	const r = await request.patch(`${API_URL}/properties/${propertyId}`, {
		headers: agency.headers,
		data: { operation: 'both', declaredLandDocuments: ['puh', 'title_deed'] }
	});
	expect(r.status(), await r.text()).toBe(200);
	await leaseViaApi(request, agency, unitId);
	if (opts.saleMandate) {
		const mandateId = newId();
		await post(request, agency.headers, '/mandates', {
			id: mandateId,
			ownerId: property.ownerId,
			type: 'sale',
			startsOn: addDays(toIsoDate(), -10),
			commission: { basis: 'fixed_per_operation', amount: 500_000 },
			canTakePhotos: true,
			canPublish: true
		});
		await post(request, agency.headers, `/mandates/${mandateId}/scopes`, { id: newId(), propertyId });
	}
	return { propertyId, unitId };
}
