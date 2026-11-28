import { describe, expect, it } from 'vitest';
import { PUBLICATION_BLOCKERS } from '@ziga/shared/listings';
import {
	arrivedLeads,
	blockerLabel,
	filterLeads,
	leadReceived,
	leadStatusChoices,
	listingOfUnit,
	listingStateLabel,
	liveListingOfUnit,
	publicListingUrl,
	suggestedTitle,
	toLead,
	toListing,
	unitListingDimension
} from './views.ts';

const listing = (id: string, unitId: string, visibility: string, createdAt: string) =>
	toListing({ id, unit_id: unitId, property_id: 'p', reference: 'ZG-7K4M2P', title: 'Studio', visibility, created_at: createdAt });

describe('annonces', () => {
	it('ligne locale → annonce ; prix entier ; précision par défaut au quartier', () => {
		const l = toListing({ id: 'a', operation: 'rent', property_id: 'p', unit_id: 'u', price: '75000', visibility: 'published' });
		expect(l).toMatchObject({ id: 'a', price: 75_000, locationPrecision: 'neighborhood', visibility: 'published' });
	});
	it('état affiché avec sa cause', () => {
		expect(listingStateLabel({ visibility: 'published', suspensionReason: null, archiveReason: null })).toBe('En ligne');
		expect(listingStateLabel({ visibility: 'suspended', suspensionReason: 'unit_rented', archiveReason: null })).toBe(
			'Suspendue : Logement loué'
		);
		expect(listingStateLabel({ visibility: 'archived', suspensionReason: null, archiveReason: 'suspension_expired' })).toBe(
			'Retirée après 30 jours de suspension'
		);
	});
	it('quatrième dimension de l’unité (D14) : l’annonce vivante la plus récente, sinon la dernière retirée', () => {
		expect(unitListingDimension(null)).toMatchObject({ status: 'not_published', value: 'Non publiée' });
		const old = listing('a', 'u1', 'archived', '2026-11-01T10:00:00Z');
		const live = listing('b', 'u1', 'published', '2026-11-20T10:00:00Z');
		expect(listingOfUnit([old, live], 'u1')?.id).toBe('b');
		expect(unitListingDimension(listingOfUnit([old, live], 'u1'))).toMatchObject({
			status: 'published',
			value: 'En ligne',
			tone: 'success'
		});
		expect(unitListingDimension(listingOfUnit([old], 'u1'))).toMatchObject({ status: 'withdrawn', value: 'Retirée' });
		expect(liveListingOfUnit([old], 'u1')).toBeNull();
		expect(liveListingOfUnit([old, live], 'u2')).toBeNull();
	});
	it('chaque cause de refus a son libellé', () => {
		for (const code of PUBLICATION_BLOCKERS) expect(blockerLabel(code)).not.toBe(code);
	});
	it('titre proposé et adresse publique', () => {
		expect(suggestedTitle({ typeLabel: 'Appartement', bedrooms: 2, neighborhood: 'Tampouy', commune: 'Ouagadougou' })).toBe(
			'Appartement 2 chambres à Tampouy'
		);
		expect(suggestedTitle({ typeLabel: 'Studio', bedrooms: 0, neighborhood: null, commune: 'Saaba' })).toBe('Studio à Saaba');
		expect(publicListingUrl('https://ziga.com', { title: 'Studio à Saaba', reference: 'ZG-7K4M2P' })).toBe(
			'https://ziga.com/annonce/studio-a-saaba-zg-7k4m2p'
		);
	});
});

describe('prospects', () => {
	const lead = (id: string, status: string, createdAt: string) =>
		toLead({ id, status, name: 'Awa', phone: '+22670445566', created_at: createdAt });
	it('date de réception ; noté sur l’appareil, pas encore envoyé : aujourd’hui', () => {
		expect(leadReceived({ createdAt: '2026-11-28T09:15:00Z' })).toBe('Reçu le 28/11/2026');
		expect(leadReceived({ createdAt: '' }, '2026-11-29')).toBe('Reçu le 29/11/2026');
	});
	it('statuts proposés : jamais de retour à « nouveau »', () => {
		expect(leadStatusChoices('new')).toEqual(['new', 'contacted', 'visit_planned', 'no_follow_up', 'converted']);
		expect(leadStatusChoices('contacted')).not.toContain('new');
	});
	it('filtre par statut, plus récents d’abord', () => {
		const all = [lead('a', 'new', '2026-11-01'), lead('b', 'contacted', '2026-11-03'), lead('c', 'new', '2026-11-02')];
		expect(filterLeads(all, 'all').map((l) => l.id)).toEqual(['b', 'c', 'a']);
		expect(filterLeads(all, 'new').map((l) => l.id)).toEqual(['c', 'a']);
	});
	it('notification : seulement les nouveaux arrivés après le premier relevé', () => {
		const rows = [lead('a', 'new', '2026-11-01'), lead('b', 'contacted', '2026-11-02')];
		expect(arrivedLeads(null, rows)).toEqual([]);
		expect(arrivedLeads(new Set(['a', 'b']), [...rows, lead('c', 'new', '2026-11-03')])).toEqual(['c']);
		expect(arrivedLeads(new Set(['a']), [lead('d', 'contacted', '2026-11-03')])).toEqual([]);
	});
});
