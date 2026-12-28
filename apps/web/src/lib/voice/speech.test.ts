import { describe, expect, it } from 'vitest';
import { pickVoice, spokenAmount, spokenDate } from './speech';

const voice = (lang: string, localService: boolean, isDefault = false) => ({ lang, localService, default: isDefault });

describe('« Écouter »', () => {
	it('ne choisit jamais une voix distante : le texte lu contient des noms et des montants', () => {
		expect(pickVoice([voice('fr-FR', false, true)])).toBeNull();
		expect(pickVoice([voice('fr-FR', false, true), voice('fr-CA', true)])).toEqual(voice('fr-CA', true));
	});

	it('ne lit pas le français avec une voix d’une autre langue', () => {
		expect(pickVoice([voice('en-US', true, true), voice('fro', true)])).toBeNull();
		expect(pickVoice([])).toBeNull();
	});

	it('préfère la voix par défaut, puis le français de France ; accepte « fr_FR » (Android)', () => {
		expect(pickVoice([voice('fr-FR', true), voice('fr-BE', true, true)])?.lang).toBe('fr-BE');
		expect(pickVoice([voice('fr-CA', true), voice('fr_FR', true)])?.lang).toBe('fr_FR');
	});

	it('dit un montant d’un seul tenant et une date en toutes lettres', () => {
		expect(spokenAmount(1_075_000)).toBe('1075000 francs');
		expect(spokenAmount(0)).toBe('0 francs');
		expect(spokenDate('2027-01-05')).toBe('5 janvier 2027');
		expect(spokenDate('2026-08-01')).toBe('1er août 2026');
	});
});
