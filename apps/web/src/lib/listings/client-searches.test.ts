/**
 * Lot 12 bis, étape 4b : recherches des clients sur l'appareil. Lignes de la base locale → logements proposés (règle
 * partagée `matchClientSearch`), message WhatsApp, compteur sur la fiche d'une unité. Écrit avant le module (rouge).
 */
import { describe, expect, it } from 'vitest';
import {
	canNotify,
	clientSearchMatches,
	rentOffersFrom,
	saleOffersFrom,
	searchesMatchingUnit,
	toClientSearch,
	whatsappNotice
} from './client-searches.ts';

const TODAY = '2027-01-10';
const criteria = (over: Record<string, unknown> = {}) =>
	JSON.stringify({
		operation: 'rent',
		places: [{ communeId: 'ouagadougou', neighborhoodId: null }],
		types: [],
		bedroomsMin: null,
		budgetMax: 100_000,
		furnished: 'any',
		moveInBy: null,
		...over
	});
const search = (over: Record<string, unknown> = {}) =>
	toClientSearch({
		id: 's1',
		organization_id: 'o1',
		criteria: criteria(),
		operation: 'rent',
		name: 'Moussa Kaboré',
		phone: '+22676112233',
		lead_id: null,
		assigned_member_id: null,
		status: 'active',
		contact_consent_at: '2027-01-05T10:00:00.000Z',
		updated_at: '2027-01-05T10:00:00.000Z',
		...over
	});
const unitRow = (over: Record<string, unknown> = {}) => ({
	id: 'u1',
	property_id: 'p1',
	property_name: 'Résidence Wend-Panga',
	label: 'A2',
	type: 'apartment',
	bedrooms: 2,
	furnished: 0,
	rent: 90_000,
	record_status: 'active',
	technical_status: 'ready',
	lease_signals: '[]',
	notice_ends_on: null,
	commune_id: 'ouagadougou',
	neighborhood_id: 'n1',
	neighborhood_name: 'Tampouy',
	listing_title: null,
	listing_reference: null,
	listing_visibility: null,
	...over
});

describe('recherches des clients sur l’appareil', () => {
	it('lignes locales : critères relus, recherche ; unités disponibles seulement', () => {
		const s = search();
		expect(s).toMatchObject({ id: 's1', status: 'active', criteria: { budgetMax: 100_000 }, phone: '+22676112233' });
		const offers = rentOffersFrom(
			[
				unitRow(),
				unitRow({ id: 'occupee', lease_signals: JSON.stringify([{ status: 'active', starts_on: '2026-01-01' }]) }),
				unitRow({ id: 'travaux', technical_status: 'under_works' })
			],
			TODAY
		);
		expect(offers.map((o) => o.offer.unitId)).toEqual(['u1']);
		const matches = clientSearchMatches(s, offers);
		expect(matches.map((m) => [m.item.offer.unitId, m.result.kind, m.priceToConfirm])).toEqual([['u1', 'exact', false]]);
	});

	it('vente : bien sous mandat de vente en vigueur ; prix de l’annonce, sinon à confirmer', () => {
		const rows = [
			{
				id: 'p2',
				name: 'Villa de Ouaga 2000',
				type: 'house',
				record_status: 'active',
				commune_id: 'ouagadougou',
				neighborhood_id: 'n2',
				neighborhood_name: 'Ouaga 2000',
				bedrooms_total: 4,
				sale_price: null,
				sale_mandates: JSON.stringify([{ status: 'active', starts_on: '2026-06-01', ends_on: null }])
			},
			{
				id: 'p3',
				name: 'Villa sans mandat',
				type: 'house',
				record_status: 'active',
				commune_id: 'ouagadougou',
				neighborhood_id: 'n2',
				neighborhood_name: 'Ouaga 2000',
				bedrooms_total: 4,
				sale_price: 30_000_000,
				sale_mandates: JSON.stringify([{ status: 'active', starts_on: '2026-01-01', ends_on: '2026-12-31' }])
			}
		];
		const offers = saleOffersFrom(rows, TODAY);
		expect(offers.map((o) => o.offer.propertyId)).toEqual(['p2']);
		const buyer = search({ operation: 'sale', criteria: criteria({ operation: 'sale', budgetMax: 50_000_000 }) });
		expect(clientSearchMatches(buyer, offers).map((m) => m.priceToConfirm)).toEqual([true]);
	});

	it('« Prévenir par WhatsApp » seulement si le client accepte d’être recontacté ; lien de l’annonce si elle est en ligne', () => {
		expect(canNotify(search())).toBe(true);
		expect(canNotify(search({ contact_consent_at: null }))).toBe(false);
		expect(canNotify(search({ phone: null }))).toBe(false);
		const [online] = rentOffersFrom(
			[unitRow({ listing_title: 'Appartement à Tampouy', listing_reference: 'AB12CD', listing_visibility: 'published' })],
			TODAY
		);
		const message = whatsappNotice(search(), online!, 'https://ziga.com');
		expect(message).toContain('Bonjour Moussa Kaboré');
		expect(message).toContain('https://ziga.com/annonce/');
		const [internal] = rentOffersFrom(
			[unitRow({ listing_visibility: 'internal', listing_reference: 'AB12CD', listing_title: 'x' })],
			TODAY
		);
		expect(whatsappNotice(search(), internal!, 'https://ziga.com')).not.toContain('/annonce/');
	});

	it('fiche d’une unité : les recherches en cours qui lui correspondent', () => {
		const [offer] = rentOffersFrom([unitRow()], TODAY);
		const found = searchesMatchingUnit(offer!, [
			search(),
			search({ id: 's2', status: 'found' }),
			search({ id: 's3', criteria: criteria({ budgetMax: 50_000 }) })
		]);
		expect(found.map((s) => s.id)).toEqual(['s1']);
	});
});
