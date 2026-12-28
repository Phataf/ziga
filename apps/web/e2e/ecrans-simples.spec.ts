/**
 * Écrans simplifiés (docs/UX.md §5) : ce qui aide une personne qui lit peu, vérifié contre la vraie API.
 * - Locataire : son solde en grand, lu à voix haute par une voix de l'appareil ; un problème signalé en touchant une image.
 * - Sans voix française sur l'appareil : pas de bouton « Écouter ».
 * - Agence : filtres repliés sur téléphone, affichés sur tablette (la confirmation d'un encaissement est dans encaissements.spec.ts).
 */
import { expect, test, type Page } from '@playwright/test';
import { toIsoDate } from '@ziga/shared/dates';
import { newId } from '@ziga/shared/ids';
import { availableUnit, freshAgency, post } from './agency';
import { linkRecord } from './portals';
import { expectNoHorizontalOverflow, registerViaApi, signInWith, synced } from './support';

/** Voix de l'appareil simulées : le navigateur des tests n'en a pas. Les phrases lues sont gardées dans `window.said`. */
async function withVoices(page: Page, voices: { lang: string; localService: boolean }[]) {
	await page.addInitScript((list) => {
		const said: string[] = [];
		Object.assign(window, { said });
		class Utterance {
			voice: unknown = null;
			lang = '';
			rate = 1;
			constructor(public text: string) {}
		}
		Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance });
		Object.defineProperty(window, 'speechSynthesis', {
			value: {
				getVoices: () => list.map((v) => ({ ...v, name: v.lang, default: false, voiceURI: v.lang })),
				speak: (u: Utterance) => said.push(u.text),
				cancel: () => undefined,
				addEventListener: () => undefined,
				removeEventListener: () => undefined
			}
		});
	}, voices);
}

test('locataire : solde lu à voix haute, problème signalé en touchant une image', async ({ page, request }) => {
	const agency = await freshAgency(request, 'Agence Écrans simples');
	const { unitId } = await availableUnit(request, agency);
	const tenant = await registerViaApi(request, 'Salif Traoré');
	const tenantId = newId();
	await post(request, agency.headers, '/tenants', { id: tenantId, fullName: 'Salif Traoré', phone: tenant.phone });
	await post(request, agency.headers, '/leases', {
		id: newId(),
		unitId,
		tenantId,
		startsOn: `${toIsoDate().slice(0, 8)}01`,
		rent: 75000,
		charges: 5000,
		lessorType: 'owner'
	});
	await linkRecord(request, agency, tenant, 'tenant', tenantId);

	await withVoices(page, [
		{ lang: 'en-US', localService: true },
		{ lang: 'fr-FR', localService: true }
	]);
	await signInWith(page, tenant, '/espace/locataire');
	const listen = page.getByTestId('ecouter');
	await listen.click();
	await expect(listen).toHaveAttribute('aria-pressed', 'true');
	const said = await page.evaluate(() => (window as unknown as { said: string[] }).said);
	expect(said).toHaveLength(1);
	expect(said[0]).toMatch(/80000 francs/);
	await listen.click();
	await expect(listen).toHaveAttribute('aria-pressed', 'false');
	await expect(page.getByRole('link', { name: /^Appeler Agence Écrans simples/ })).toHaveAttribute('href', /^tel:\+226/);

	// Une grande tuile mène au signalement ; une image suffit, sans rien écrire.
	await page.getByTestId('actions-locataire').getByRole('link', { name: 'Signaler un problème' }).click();
	await page.getByTestId('nouveau-signalement').click();
	await page.getByTestId('signalement-sujet').getByRole('button', { name: 'Eau' }).click();
	await expect(page.getByTestId('signalement-sujet').getByRole('button', { name: 'Eau' })).toHaveAttribute('aria-pressed', 'true');
	await expectNoHorizontalOverflow(page, 'Signalement illustré (téléphone)');
	await page.getByTestId('envoyer-signalement').click();
	await expect(page.getByTestId('signalement-locataire')).toContainText('Problème d’eau');
});

test('sans voix française installée, aucun bouton « Écouter »', async ({ page, request }) => {
	const person = await registerViaApi(request, 'Aïcha Sanogo');
	// Une voix française distante enverrait le texte à un service extérieur : elle ne compte pas.
	await withVoices(page, [{ lang: 'fr-FR', localService: false }]);
	await signInWith(page, person, '/espace/locataire');
	await expect(page.getByTestId('actions-locataire')).toBeVisible();
	await expect(page.getByTestId('ecouter')).toHaveCount(0);
});

test('biens : filtres repliés sur téléphone, avec leur nombre ; affichés sur tablette', async ({ page, request }) => {
	const agency = await freshAgency(request, 'Agence Filtres');
	await availableUnit(request, agency);
	await signInWith(page, agency.director, '/app/biens');
	await synced(page, 20_000);
	const button = page.getByTestId('bouton-filtres');
	const selects = page.locator('main select');
	await expect(button).toHaveAttribute('aria-expanded', 'false');
	await expect(selects).toHaveCount(0);
	await button.click();
	await selects.first().selectOption({ index: 1 });
	await expect(button).toContainText('1');
	await page.setViewportSize({ width: 820, height: 1180 });
	await expect(button).toHaveCount(0);
	await expect(selects.first()).toBeVisible();
});
