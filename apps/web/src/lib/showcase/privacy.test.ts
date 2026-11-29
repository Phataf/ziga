import { describe, expect, it } from 'vitest';
import { SEARCH_ALERT_DEFAULTS } from '@ziga/shared/search-match';
import { fr } from '#lib/i18n/fr.ts';

/** Lot 12 bis : le consentement et la politique de confidentialité disent les durées des réglages par défaut. */
describe('textes de confidentialité alignés sur les réglages', () => {
	const s = SEARCH_ALERT_DEFAULTS;
	const privacy = fr.privacy.sections.flatMap((x) => x.items).join(' ');
	it('consentement : effacement après l’arrêt, un message par jour, reconfirmation', () => {
		const text = fr.searchRequest.consent(s.retentionStoppedDays);
		expect(text).toContain(`effacé ${s.retentionStoppedDays} jours après l’arrêt`);
		expect(text).toContain('un message par jour au plus');
		expect(text).toContain(`tous les ${s.reconfirmAfterDays} jours`);
		// Relecture du porteur : la location et l'achat.
		expect(text).toContain('quand un logement ou un bien correspond à ma recherche');
	});
	it('politique : 24 heures sans code, 30 jours après l’arrêt, 6 mois après la pause ; version provisoire', () => {
		expect(privacy).toContain(`au bout de ${s.pendingTtlHours} heures`);
		expect(privacy).toContain(`${s.retentionStoppedDays} jours après l’arrêt`);
		expect(s.retentionPausedDays).toBe(180);
		expect(privacy).toContain('6 mois après la mise en pause');
		expect(fr.privacy.provisional).toContain('Version provisoire');
		expect(fr.privacy.contact).toContain('confidentialite@ziga.com');
		expect(fr.privacy.contact).not.toContain('à confirmer');
	});
});
