/**
 * Lot 12 bis, retouches de l'étape 4a (relecture du porteur) : textes des demandes. Le nombre de demandes par numéro et
 * la durée de la recherche viennent des réglages du back-office, jamais écrits en dur.
 */
import { describe, expect, it } from 'vitest';
import { fr } from '#lib/i18n/fr.ts';
import { searchErrorMessage } from './search-errors.ts';

const t = fr.searchRequest;

describe('textes des demandes de recherche', () => {
	it('nombre de demandes et durée tirés des réglages', () => {
		expect(searchErrorMessage(409, 'SEARCH_REQUEST_LIMIT', { maxRequestsPerPhone: 5, reconfirmAfterDays: 120 })).toBe(
			'Ce numéro a déjà 5 demandes en cours : arrêtez-en une pour en laisser une nouvelle.'
		);
		expect(t.yesDone(120)).toBe('Merci : votre recherche continue pour 120 jours.');
		expect(t.errorLimit(2)).not.toContain('3');
		expect(t.yesDone(30)).not.toContain('90');
	});

	it('textes relus', () => {
		expect(t.interestedDone).toBe(
			'C’est transmis : l’agence ou le propriétaire de cette annonce a reçu votre nom, votre numéro et un résumé de votre recherche. Il pourra vous contacter.'
		);
		expect(t.notificationsIphone).toBe(
			'Sur iPhone, ajoutez d’abord cette page à l’écran d’accueil (bouton Partager, puis « Sur l’écran d’accueil »), puis ouvrez-la depuis l’écran d’accueil. Sinon, vous recevrez vos messages par SMS.'
		);
		expect(t.findOldLinks).toBe(
			'Vos anciens liens ne montrent plus vos demandes : utilisez désormais ceux-ci. Ils permettent toujours d’arrêter vos messages.'
		);
		expect(t.closed).toBe('Les demandes de recherche sont fermées pour le moment : revenez plus tard.');
	});

	it('confidentialité : vos droits, et l’adresse pour les exercer', () => {
		const rights = fr.privacy.sections.find((s) => s.title === 'Vos droits');
		expect(rights?.items).toEqual([
			'Vous pouvez demander à voir, corriger ou effacer vos informations, ou vous opposer à leur usage, en écrivant à confidentialite@ziga.com.'
		]);
	});
});
