import { describe, expect, it } from 'vitest';
import type { ShowcaseListingView } from '@ziga/shared/listings';
import {
	availabilityLabel,
	mediaUrl,
	moveInLines,
	moveInSummary,
	neighborhoodMap,
	ogDescription,
	photoSrcset,
	placeLabel,
	priceLabel,
	tileUrl,
	typeLabel,
	whatsappMessage
} from './view.ts';

const NNBSP = ' ';
const NBSP = ' ';
const listing = {
	reference: 'ZG-7K4M2P',
	segment: 'appartement-2-chambres-tampouy-zg-7k4m2p',
	operation: 'rent',
	title: 'Appartement 2 chambres à Tampouy',
	price: 75_000,
	communeName: 'Ouagadougou',
	neighborhoodName: 'Tampouy',
	unitType: 'apartment',
	propertyType: 'apartment_building',
	bedrooms: 2,
	surfaceM2: 80,
	furnished: false,
	availableFrom: null,
	saleOccupied: null,
	charges: 5_000,
	depositAmount: 150_000,
	advanceMonths: 3
} as unknown as ShowcaseListingView;

describe('adresses des médias', () => {
	it('adresse absolue ; variantes 320, 800 et 1600', () => {
		expect(mediaUrl('https://api.ziga.com/', '/media/og/abc.jpg')).toBe('https://api.ziga.com/media/og/abc.jpg');
		expect(photoSrcset('https://api.ziga.com', '/media/v/k123/800.webp')).toBe(
			'https://api.ziga.com/media/v/k123/320.webp 320w, https://api.ziga.com/media/v/k123/800.webp 800w, https://api.ziga.com/media/v/k123/1600.webp 1600w'
		);
	});
});

describe('carte du quartier : mosaïque fixe de 3 × 3 tuiles', () => {
	it('tuile du point au centre, point placé dans la mosaïque ; cercle pour le quartier', () => {
		const m = neighborhoodMap({ lat: 12.3714, lng: -1.5197, precision: 'neighborhood' });
		expect(m.zoom).toBe(15);
		expect(m.tiles).toHaveLength(9);
		const center = m.tiles[4]!;
		// Ouagadougou au zoom 15 : x = floor((-1.5197 + 180) / 360 × 32768).
		expect(center.x).toBe(Math.floor(((-1.5197 + 180) / 360) * 32768));
		expect([center.left, center.top]).toEqual([100 / 3, 100 / 3]);
		expect(m.marker.left).toBeGreaterThan(100 / 3);
		expect(m.marker.left).toBeLessThan(200 / 3);
		expect(m.marker.top).toBeGreaterThan(100 / 3);
		expect(m.marker.top).toBeLessThan(200 / 3);
		expect(m.radius).toBe(12);
		expect(neighborhoodMap({ lat: 12.37, lng: -1.52, precision: 'exact' })).toMatchObject({ zoom: 17, radius: null });
	});
	it('adresse d’une tuile à partir du modèle de la source', () => {
		expect(tileUrl('https://tuiles.ziga.com/{z}/{x}/{y}.png', { z: 15, x: 16245, y: 15253 })).toBe(
			'https://tuiles.ziga.com/15/16245/15253.png'
		);
	});
});

describe('textes', () => {
	it('type, lieu, prix', () => {
		expect(typeLabel(listing)).toBe('Appartement');
		expect(typeLabel({ operation: 'sale', unitType: null, propertyType: 'house' })).toBe('Villa ou maison');
		expect(placeLabel(listing)).toBe('Tampouy, Ouagadougou');
		expect(priceLabel(listing)).toBe(`75${NNBSP}000${NBSP}FCFA / mois`);
		expect(priceLabel({ operation: 'sale', price: 45_000_000 })).toBe(`45${NNBSP}000${NNBSP}000${NBSP}FCFA`);
	});
	it('disponibilité : libre, libre le, vente occupée', () => {
		expect(availabilityLabel(listing)).toBe('Libre maintenant');
		expect(availabilityLabel({ ...listing, availableFrom: '2027-01-08' })).toBe('Libre le 08/01/2027');
		expect(availabilityLabel({ operation: 'sale', availableFrom: null, saleOccupied: true })).toBe('Vente occupée');
		expect(availabilityLabel({ operation: 'sale', availableFrom: null, saleOccupied: false })).toBeNull();
	});
	it('message WhatsApp : référence, titre, quartier, prix, adresse de la page', () => {
		expect(whatsappMessage(listing, 'https://ziga.com/annonce/x')).toBe(
			`Bonjour, je suis intéressé(e) par l’annonce ZG-7K4M2P : Appartement 2 chambres à Tampouy (Tampouy, Ouagadougou), 75${NNBSP}000${NBSP}FCFA / mois. https://ziga.com/annonce/x`
		);
	});
	it('aperçu Open Graph : prix, type, quartier', () => {
		expect(ogDescription(listing)).toBe(
			`75${NNBSP}000${NBSP}FCFA / mois · Appartement · Tampouy, Ouagadougou · 2 chambres · Libre maintenant`
		);
	});
});

describe('conditions d’entrée (Q7, Q16)', () => {
	it('caution, avance, charges ; total à réunir', () => {
		expect(moveInLines(listing).map((l) => `${l.label} : ${l.value}`)).toEqual([
			`Loyer mensuel : 75${NNBSP}000${NBSP}FCFA`,
			`Charges mensuelles : 5${NNBSP}000${NBSP}FCFA`,
			`Caution : 150${NNBSP}000${NBSP}FCFA`,
			'Avance : 3 mois'
		]);
		expect(
			moveInSummary({
				monthly: 80_000,
				depositAmount: 150_000,
				advanceMonths: 3,
				advanceAmount: 240_000,
				firstMonthIncluded: false,
				total: 390_000
			})
		).toEqual({
			total: `390${NNBSP}000${NBSP}FCFA`,
			detail: null
		});
	});
	it('« Aucune caution » et « Pas d’avance » à 0 ; sans avance : « dont le premier mois »', () => {
		const zero = moveInLines({ ...listing, charges: 0, depositAmount: 0, advanceMonths: 0 }).map((l) => l.value);
		expect(zero.slice(1)).toEqual(['Aucune', 'Aucune caution', 'Pas d’avance']);
		expect(
			moveInSummary({ monthly: 75_000, depositAmount: 0, advanceMonths: 0, advanceAmount: 0, firstMonthIncluded: true, total: 75_000 })
				.detail
		).toBe('dont le premier mois');
	});
	it('caution ou avance effacée après publication : « À demander »', () => {
		expect(
			moveInLines({ ...listing, depositAmount: null, advanceMonths: null })
				.map((l) => l.value)
				.slice(2)
		).toEqual(['À demander', 'À demander']);
	});
});
