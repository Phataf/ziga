/**
 * Lot 12 bis, étape 4b : recherches des clients sur l'appareil. Lignes de la base locale → logements proposés (règle
 * partagée `matchClientSearch`), message WhatsApp, compteur sur la fiche d'une unité. Écrit avant le module (rouge).
 */
import { describe, expect, it } from 'vitest';
import { formatFcfa } from '@ziga/shared/money';
import { CLIENT_SEARCH_TOLERANCES } from '@ziga/shared/search-match';
import { fr } from '#lib/i18n/fr.ts';
import {
	acknowledgedPairs,
	canNotify,
	noteMatchPairs,
	clientSearchMatches,
	rentOffersFrom,
	saleOffersFrom,
	searchesMatchingUnit,
	toClientSearch,
	unseenSearchCount,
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

	it('« Prévenir par WhatsApp » seulement si le client accepte d’être recontacté', () => {
		expect(canNotify(search())).toBe(true);
		expect(canNotify(search({ contact_consent_at: null }))).toBe(false);
		expect(canNotify(search({ phone: null }))).toBe(false);
	});

	it('message WhatsApp, location : type, chambres, quartier, loyer, lien de l’annonce en ligne, organisation', () => {
		const [online] = rentOffersFrom(
			[unitRow({ listing_title: 'Appartement à Tampouy', listing_reference: 'AB12CD', listing_visibility: 'published' })],
			TODAY
		);
		expect(whatsappNotice(search(), online!, 'https://ziga.com', 'Faso Immobilier')).toBe(
			`Bonjour Moussa Kaboré, nous avons un logement qui correspond à votre recherche : Appartement, 2 chambres, Tampouy, ${formatFcfa(90_000)} par mois. Voir l’annonce : https://ziga.com/annonce/appartement-a-tampouy-ab12cd Êtes-vous toujours à la recherche ? Faso Immobilier`
		);
	});

	it('message WhatsApp, annonce non publiée : aucun lien', () => {
		const [internal] = rentOffersFrom(
			[unitRow({ listing_visibility: 'internal', listing_reference: 'AB12CD', listing_title: 'Appartement à Tampouy', bedrooms: 1 })],
			TODAY
		);
		expect(whatsappNotice(search(), internal!, 'https://ziga.com', 'Faso Immobilier')).toBe(
			`Bonjour Moussa Kaboré, nous avons un logement qui correspond à votre recherche : Appartement, 1 chambre, Tampouy, ${formatFcfa(90_000)} par mois. Êtes-vous toujours à la recherche ? Faso Immobilier`
		);
	});

	it('message WhatsApp, achat : prix s’il est connu ; sans prix, aucun prix (jamais « Prix à confirmer »)', () => {
		const sale = (price: number | null) =>
			saleOffersFrom(
				[
					{
						id: 'p2',
						name: 'Villa de Ouaga 2000',
						type: 'house',
						record_status: 'active',
						commune_id: 'ouagadougou',
						neighborhood_id: 'n2',
						neighborhood_name: 'Ouaga 2000',
						bedrooms_total: 4,
						sale_price: price,
						sale_mandates: JSON.stringify([{ status: 'active', starts_on: '2026-06-01', ends_on: null }])
					}
				],
				TODAY
			)[0]!;
		const house = fr.properties.types.house;
		expect(whatsappNotice(search(), sale(35_000_000), 'https://ziga.com', 'Faso Immobilier')).toBe(
			`Bonjour Moussa Kaboré, nous avons un bien qui correspond à votre recherche : ${house}, Ouaga 2000, prix : ${formatFcfa(35_000_000)}. Êtes-vous toujours à la recherche ? Faso Immobilier`
		);
		const noPrice = whatsappNotice(search(), sale(null), 'https://ziga.com', 'Faso Immobilier');
		expect(noPrice).toBe(
			`Bonjour Moussa Kaboré, nous avons un bien qui correspond à votre recherche : ${house}, Ouaga 2000. Êtes-vous toujours à la recherche ? Faso Immobilier`
		);
		expect(noPrice).not.toMatch(/prix/i);
	});

	it('tolérances fixées dans packages/shared pour les recherches clients (15 %, une chambre)', () => {
		expect(CLIENT_SEARCH_TOLERANCES).toEqual({ budgetTolerancePct: 15, bedroomsTolerance: 1 });
	});

	it('pastille : recherches en cours avec un logement apparu depuis la dernière ouverture de la liste, sur cet appareil', () => {
		const pairs = [
			{ searchId: 's1', offerKey: 'unit:u1' },
			{ searchId: 's2', offerKey: 'property:p2' }
		];
		// Jamais ouverte sur cet appareil : tout est nouveau.
		expect(unseenSearchCount(null, pairs)).toBe(2);
		// Liste ouverte : remise à zéro.
		const seen = acknowledgedPairs(pairs);
		expect(unseenSearchCount(seen, pairs)).toBe(0);
		// Nouvelle correspondance pour s1 : 1 ; deux nouvelles pour la même recherche : toujours 1.
		expect(unseenSearchCount(seen, [...pairs, { searchId: 's1', offerKey: 'unit:u3' }])).toBe(1);
		expect(unseenSearchCount(seen, [...pairs, { searchId: 's1', offerKey: 'unit:u3' }, { searchId: 's1', offerKey: 'unit:u4' }])).toBe(1);
		// Gardé sur l'appareil (texte JSON) et relu : toujours zéro.
		expect(unseenSearchCount(JSON.parse(JSON.stringify(seen)), pairs)).toBe(0);
	});

	it('alerte : une seule fois par couple (recherche, unité) et par appareil ; jamais pour une recherche qui vient d’être notée', () => {
		// Premier passage sur l'appareil : rien n'est annoncé, tout est retenu.
		let seen = noteMatchPairs(null, [{ searchId: 's1', unitId: 'u1' }]);
		expect(seen.announce).toEqual([]);
		// Une unité devient disponible et correspond à la recherche s1, déjà connue : annoncée une fois.
		seen = noteMatchPairs(seen.state, [
			{ searchId: 's1', unitId: 'u1' },
			{ searchId: 's1', unitId: 'u2' }
		]);
		expect(seen.announce).toEqual([{ searchId: 's1', unitId: 'u2' }]);
		// Rejoué (rechargement, nouvelle synchronisation) : plus rien.
		expect(noteMatchPairs(seen.state, [{ searchId: 's1', unitId: 'u2' }]).announce).toEqual([]);
		// Recherche notée à l'instant, qui correspond déjà à des unités : rien n'est annoncé.
		seen = noteMatchPairs(seen.state, [
			{ searchId: 's1', unitId: 'u2' },
			{ searchId: 's9', unitId: 'u1' }
		]);
		expect(seen.announce).toEqual([]);
		// L'état se garde sur l'appareil (texte JSON) et se relit.
		expect(noteMatchPairs(JSON.parse(JSON.stringify(seen.state)), [{ searchId: 's9', unitId: 'u1' }]).announce).toEqual([]);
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
