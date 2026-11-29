import { describe, expect, it } from 'vitest';
import {
	maskSearchTokens,
	alertPush,
	searchSummaryText,
	alertSms,
	isGsm7,
	linkSms,
	reconfirmSms,
	searchCodeSms,
	searchLinks,
	SEARCH_TOKEN_LENGTH,
	toGsm7
} from './search-messages.js';

const TOKEN = 'Ab3dEf6hIj9lMn0p';
const links = searchLinks('https://ziga.com', TOKEN);

/** Pire cas réaliste : noms de quartier longs, budget d'achat à neuf chiffres, plusieurs annonces similaires. */
const LONG_PLACES = ['Zone du Bois (secteur 13)', 'Wemtenga', 'Dassasgho', 'Patte d’Oie', 'Kalgondé'];

function expectSms(text: string) {
	expect(isGsm7(text), text).toBe(true);
	expect(text.length, text).toBeLessThanOrEqual(160);
}

describe('alphabet GSM 7 bits', () => {
	it('reconnaît l’alphabet de base (« à », « é » compris) ; refuse l’espace fine, « ê », « ç », l’apostrophe typographique', () => {
		expect(isGsm7('Ziga : à é è ù ì ò Ç É ü ñ ä ö ß 100 000 FCFA')).toBe(true);
		for (const c of [' ', ' ', 'ê', 'ç', '’', '«', '€', 'œ', 'È']) expect(isGsm7(`a${c}b`), c).toBe(false);
	});
	it('translittère sans perdre le sens', () => {
		expect(toGsm7('Arrêter : Patte d’Oie, Kalgondé, « Ouaga 2000 », 100 000 FCFA, cœur, Ça')).toBe(
			'Arreter : Patte d\'Oie, Kalgondé, "Ouaga 2000", 100 000 FCFA, coeur, Ça'
		);
		expect(isGsm7(toGsm7('Île, Pâques, Noël, maïs, août, Ève, Œuvre, …'))).toBe(true);
	});
});

describe('textes SMS (à relire par le porteur)', () => {
	it('liens courts servis par la vitrine, sans « https:// » dans les alertes ; jeton de 16 caractères', () => {
		expect(SEARCH_TOKEN_LENGTH).toBe(16);
		expect(links).toEqual({
			page: 'https://ziga.com/d/Ab3dEf6hIj9lMn0p',
			short: 'ziga.com/d/Ab3dEf6hIj9lMn0p',
			stop: 'ziga.com/d/Ab3dEf6hIj9lMn0p/stop',
			yes: 'ziga.com/d/Ab3dEf6hIj9lMn0p/oui'
		});
	});

	it('code de confirmation et code pour retrouver ses demandes', () => {
		expect(searchCodeSms('482913', 'confirm')).toBe(
			'Votre code Ziga : 482913. Il confirme votre demande de recherche. Valable 10 minutes. Ne le communiquez à personne, Ziga ne vous le demandera jamais.'
		);
		expect(searchCodeSms('482913', 'find')).toBe(
			'Votre code Ziga : 482913. Il sert à retrouver vos demandes de recherche. Valable 10 minutes. Ne le communiquez à personne, Ziga ne vous le demandera jamais.'
		);
		expectSms(searchCodeSms('482913', 'confirm'));
		expectSms(searchCodeSms('482913', 'find'));
	});

	it('alerte : un logement, exact', () => {
		const text = alertSms({
			count: 1,
			similarOnly: false,
			operation: 'rent',
			placeNames: ['Ouaga 2000'],
			bedroomsMin: 2,
			budgetMax: 100_000,
			links
		});
		expect(text).toBe(
			'Ziga : 1 logement pour votre recherche (Ouaga 2000, 2 ch., 100 000 FCFA max). Voir : ziga.com/d/Ab3dEf6hIj9lMn0p Stop : ziga.com/d/Ab3dEf6hIj9lMn0p/stop'
		);
		expectSms(text);
	});

	it('alerte : plusieurs logements ; similaires seulement ; achat', () => {
		expect(
			alertSms({
				count: 3,
				similarOnly: false,
				operation: 'rent',
				placeNames: ['Ouaga 2000', 'Tampouy'],
				bedroomsMin: 2,
				budgetMax: 100_000,
				links
			})
		).toBe(
			// « et autres » (relecture du porteur) : 163 caractères avec les chambres, donc le résumé suivant, sans elles.
			'Ziga : 3 logements pour votre recherche (Ouaga 2000 et autres, 100 000 FCFA max). Voir : ziga.com/d/Ab3dEf6hIj9lMn0p Stop : ziga.com/d/Ab3dEf6hIj9lMn0p/stop'
		);
		expect(
			alertSms({ count: 2, similarOnly: true, operation: 'rent', placeNames: ['Ouaga 2000'], bedroomsMin: null, budgetMax: 100_000, links })
		).toBe(
			'Ziga : 2 logements proches de votre recherche (Ouaga 2000, 100 000 FCFA max). Voir : ziga.com/d/Ab3dEf6hIj9lMn0p Stop : ziga.com/d/Ab3dEf6hIj9lMn0p/stop'
		);
		expect(
			alertSms({
				count: 1,
				similarOnly: false,
				operation: 'sale',
				placeNames: ['Ouaga 2000'],
				bedroomsMin: null,
				budgetMax: 45_000_000,
				links
			})
		).toBe(
			'Ziga : 1 bien à vendre pour votre recherche (Ouaga 2000, 45 000 000 FCFA max). Voir : ziga.com/d/Ab3dEf6hIj9lMn0p Stop : ziga.com/d/Ab3dEf6hIj9lMn0p/stop'
		);
	});

	it('pire cas : le résumé se raccourcit (lieu, chambres, budget → lieu, budget → budget) pour tenir en 160 caractères', () => {
		for (const count of [1, 9, 12]) {
			for (const similarOnly of [false, true]) {
				for (const operation of ['rent', 'sale'] as const) {
					for (const places of [['Ouaga 2000'], LONG_PLACES, ['Secteur 30 de la commune rurale de Komki-Ipala (zone non lotie)']]) {
						const text = alertSms({ count, similarOnly, operation, placeNames: places, bedroomsMin: 12, budgetMax: 999_999_999, links });
						expectSms(text);
						expect(text).toContain('999 999 999 FCFA max');
						expect(text).toContain(links.stop);
					}
				}
			}
		}
		expect(
			alertSms({ count: 12, similarOnly: true, operation: 'rent', placeNames: LONG_PLACES, bedroomsMin: 12, budgetMax: 999_999_999, links })
		).toBe(
			'Ziga : 12 logements proches de votre recherche (999 999 999 FCFA max). Voir : ziga.com/d/Ab3dEf6hIj9lMn0p Stop : ziga.com/d/Ab3dEf6hIj9lMn0p/stop'
		);
	});

	it('reconfirmation tous les 90 jours', () => {
		const text = reconfirmSms({ operation: 'rent', placeNames: ['Ouaga 2000'], bedroomsMin: 2, budgetMax: 100_000, links });
		expect(text).toBe(
			'Ziga : cherchez-vous toujours un logement (Ouaga 2000, 2 ch., 100 000 FCFA max) ? Oui : ziga.com/d/Ab3dEf6hIj9lMn0p/oui Stop : ziga.com/d/Ab3dEf6hIj9lMn0p/stop'
		);
		expectSms(text);
		expectSms(reconfirmSms({ operation: 'sale', placeNames: LONG_PLACES, bedroomsMin: 5, budgetMax: 999_999_999, links }));
	});

	it('lien renvoyé (« Retrouver mes demandes », assistance)', () => {
		expect(linkSms(links)).toBe('Ziga : voici votre lien pour suivre vos demandes de logement : https://ziga.com/d/Ab3dEf6hIj9lMn0p');
		expectSms(linkSms(links));
	});
});

describe('notification du navigateur', () => {
	it('titre et corps, en français typographique (pas de contrainte GSM)', () => {
		expect(
			alertPush({ count: 2, similarOnly: false, operation: 'rent', placeNames: ['Ouaga 2000'], bedroomsMin: 2, budgetMax: 100_000 })
		).toEqual({
			title: '2 logements pour votre recherche',
			body: 'Ouaga 2000 · 2 chambres · 100 000 FCFA max. Touchez pour les voir.'
		});
		expect(
			alertPush({
				count: 1,
				similarOnly: true,
				operation: 'sale',
				placeNames: ['Ouaga 2000', 'Tampouy'],
				bedroomsMin: null,
				budgetMax: 45_000_000
			})
		).toEqual({
			title: '1 bien proche de votre recherche',
			body: 'Ouaga 2000 et 1 autre lieu · 45 000 000 FCFA max. Touchez pour le voir.'
		});
	});
});

describe('résumé lisible d’une demande (message du prospect « Ça m’intéresse »)', () => {
	it('opération, lieux, chambres, budget', () => {
		expect(searchSummaryText({ operation: 'rent', placeNames: ['Ouaga 2000', 'Tampouy'], bedroomsMin: 2, budgetMax: 100_000 })).toBe(
			'Location · Ouaga 2000 et autres · 2 chambres au moins · 100\u202f000\u00a0FCFA max'
		);
		expect(searchSummaryText({ operation: 'sale', placeNames: ['Saaba'], bedroomsMin: null, budgetMax: 45_000_000 })).toBe(
			'Achat · Saaba · 45\u202f000\u202f000\u00a0FCFA max'
		);
	});
});

describe('jeton du lien personnel dans les journaux', () => {
	it('chemins de la vitrine et de l’API réécrits, rien d’autre', () => {
		const token = 'AbCdEfGhIjKlMnOp';
		expect(maskSearchTokens(`/d/${token}`)).toBe('/d/***');
		expect(maskSearchTokens(`/d/${token}/stop?x=1`)).toBe('/d/***/stop?x=1');
		expect(maskSearchTokens(`/public/search-requests/t/${token}/matches/1/interested`)).toBe(
			'/public/search-requests/t/***/matches/1/interested'
		);
		expect(maskSearchTokens('https://ziga.com/d/' + token)).toBe('https://ziga.com/d/***');
		expect(maskSearchTokens('/demande/code/0193')).toBe('/demande/code/0193');
		expect(maskSearchTokens('/annonce/appartement-a1')).toBe('/annonce/appartement-a1');
	});
});
