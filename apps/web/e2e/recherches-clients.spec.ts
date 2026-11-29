/**
 * Lot 12 bis, étape 4b : « Recherches clients » (D31), avec la vraie API et PowerSync, sur les trois appareils.
 * - La direction note une recherche sur l'appareil ; l'unité disponible de l'agence est rapprochée, publiée ou non ;
 *   « Prévenir par WhatsApp » n'existe que si le client accepte d'être recontacté ; la fiche de l'unité affiche le
 *   nombre de recherches qui lui correspondent.
 * - Le profil lecture consulte sans pouvoir noter.
 * - Back-office : réglages, chiffres du mois, assistance ; « Mon compte » : « Mes demandes ».
 * Cartes sur téléphone et tablette, tableau sur ordinateur ; aucun débordement horizontal sur téléphone.
 */
import { expect, test, type Page } from '@playwright/test';
import { addMember, availableUnit, freshAgency, type Agency } from './agency';
import { newId } from '@ziga/shared/ids';
import { accounts, API_URL, expectNoHorizontalOverflow, signInWith, synced } from './support';

const DEVICES = [
	{ name: 'téléphone', viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
	{ name: 'tablette', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
	{ name: 'ordinateur', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false }
] as const;

async function noteSearch(page: Page, name: string, consent: boolean) {
	await page.getByTestId('noter-recherche').click();
	const form = page.getByTestId('formulaire-recherche-client');
	await form.locator('summary', { hasText: 'Ouagadougou' }).click();
	await form.getByLabel('Tout Ouagadougou').check();
	await form.getByLabel('Loyer maximum par mois (FCFA)').fill('80 000');
	await form.getByLabel('Nom du client').fill(name);
	await form.getByLabel('Téléphone du client (facultatif)').fill('76 11 22 33');
	if (consent) await form.getByTestId('recherche-client-accord').locator('input').check();
	await form.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page.getByText('Recherche enregistrée : elle part à la synchronisation.')).toBeVisible();
}

test.describe('Recherches clients (lot 12 bis)', () => {
	let agency: Agency;
	let propertyId: string;

	test.beforeAll(async ({ request }) => {
		agency = await freshAgency(request, `Agence recherches ${Date.now().toString(36)}`);
		({ propertyId } = await availableUnit(request, agency));
		// Chaque worker a son agence (tests en parallèle en CI) : une recherche à lui, notée par l'API, pour les tests de
		// liste. Budget trop bas pour l'unité (75 000 FCFA) : elle ne fausse pas le compteur de la fiche du bien.
		const r = await request.post(`${API_URL}/client-searches`, {
			headers: agency.headers,
			data: {
				id: newId(),
				criteria: {
					operation: 'rent',
					places: [{ communeId: 'ouagadougou', neighborhoodId: null }],
					types: [],
					bedroomsMin: null,
					budgetMax: 50_000,
					furnished: 'any',
					moveInBy: null
				},
				name: 'Awa Sawadogo',
				phone: '+22670445566'
			}
		});
		expect(r.status(), await r.text()).toBe(201);
	});

	test('téléphone : noter une recherche, logement rapproché, WhatsApp seulement avec l’accord du client, compteur de l’unité, alerte quand une unité correspond', async ({
		page,
		request
	}) => {
		test.setTimeout(120_000);
		await page.setViewportSize({ width: 360, height: 800 });
		await signInWith(page, agency.director, '/app/recherches-clients');
		await synced(page, 20_000);
		await noteSearch(page, 'Moussa Kaboré', true);
		const line = page.getByTestId('ligne-recherche').filter({ hasText: 'Moussa Kaboré' });
		await expect(line.getByTestId('nombre-logements')).toHaveText('1 logement');
		await expectNoHorizontalOverflow(page, 'recherches clients, téléphone');

		await line.locator('a').click();
		const match = page.getByTestId('logement-correspondant');
		await expect(match).toHaveCount(1);
		await expect(match.getByText('Non publiée')).toBeVisible();
		const wa = match.getByTestId('prevenir-whatsapp');
		await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/22676112233\?text=Bonjour%20Moussa%20Kabor/);
		await expectNoHorizontalOverflow(page, 'fiche de recherche, téléphone');

		// Sans l'accord du client, pas de bouton WhatsApp.
		await page.getByRole('button', { name: 'Modifier la recherche' }).click();
		await page.getByTestId('recherche-client-accord').locator('input').uncheck();
		await page.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(page.getByTestId('recherche-client-mention')).toContainText('pas encore accepté');
		await expect(page.getByTestId('prevenir-whatsapp')).toHaveCount(0);

		// Statut libre : trouvée, puis rouverte.
		await page.getByLabel('Statut').selectOption('found');
		await expect(page.getByTestId('pastille').first()).toHaveText('Trouvée');
		await page.getByLabel('Statut').selectOption('active');
		await expect(page.getByTestId('pastille').first()).toHaveText('En cours');

		await page.goto(`/app/biens/${propertyId}`);
		await expect(page.getByTestId('recherches-correspondantes')).toHaveText('1 recherche de client correspond');

		// Une unité devient disponible et correspond à la recherche, pendant que la personne est sur une autre page :
		// alerte dans la coque (une seule fois sur cet appareil) et pastille « Recherches clients (1) » : une nouveauté non
		// vue. La liste a déjà été ouverte : rien n'était nouveau avant.
		await expect(page.getByTestId('recherches-clients-pastille')).toHaveCount(0);
		await availableUnit(request, agency);
		const alert = page.getByTestId('recherche-client-notification');
		await expect(alert).toBeVisible({ timeout: 20_000 });
		await expect(alert).toContainText('Moussa Kaboré');
		await expect(page.getByTestId('recherches-clients-pastille')).toHaveText('Recherches clients (1)');
		await page.keyboard.press('Escape');
		await expect(alert).toHaveCount(0);

		// Ouvrir la liste remet la pastille à zéro ; le nombre de logements reste affiché dans la liste.
		await page.goto('/app/recherches-clients');
		await synced(page, 20_000);
		await expect(page.getByTestId('ligne-recherche').filter({ hasText: 'Moussa Kaboré' }).getByTestId('nombre-logements')).toHaveText(
			'2 logements'
		);
		await expect(page.getByTestId('recherches-clients-pastille')).toHaveCount(0);
		// Rechargement : toujours zéro, et l'alerte ne revient pas.
		await page.reload();
		await synced(page, 20_000);
		await expect(page.getByTestId('ligne-recherche').first()).toBeVisible();
		await expect(page.getByTestId('recherches-clients-pastille')).toHaveCount(0);
		await expect(page.getByTestId('recherche-client-notification')).toHaveCount(0);
	});

	test('profil lecture : consulte sans pouvoir noter', async ({ browser, request }) => {
		const viewer = await addMember(request, agency, 'viewer', 'Salif Lecture');
		const context = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, locale: 'fr-FR' });
		const page = await context.newPage();
		await signInWith(page, viewer, '/app/recherches-clients');
		await synced(page, 20_000);
		await expect(page.getByTestId('recherches-clients')).toBeVisible();
		await expect(page.getByTestId('noter-recherche')).toHaveCount(0);
		await expect(page.getByText('Consultation seulement')).toBeVisible();
		await context.close();
	});

	for (const device of DEVICES) {
		test(`${device.name} : liste (cartes ou tableau) et back-office des demandes, sans débordement`, async ({ browser }) => {
			test.setTimeout(90_000);
			const context = await browser.newContext({
				viewport: device.viewport,
				isMobile: device.isMobile,
				hasTouch: device.hasTouch,
				locale: 'fr-FR'
			});
			const page = await context.newPage();
			await signInWith(page, agency.director, '/app/recherches-clients');
			await synced(page, 20_000);
			await expect(page.getByTestId('ligne-recherche').first()).toBeVisible();
			expect(await page.locator('table').count()).toBe(device.name === 'ordinateur' ? 1 : 0);
			await expectNoHorizontalOverflow(page, `recherches clients, ${device.name}`);

			const admin = await browser.newContext({
				viewport: device.viewport,
				isMobile: device.isMobile,
				hasTouch: device.hasTouch,
				locale: 'fr-FR'
			});
			const adminPage = await admin.newPage();
			await signInWith(adminPage, accounts.admin, '/admin/demandes');
			await expect(adminPage.getByTestId('admin-demandes-chiffres')).toBeVisible();
			await expect(adminPage.getByTestId('admin-demandes-reglages').getByLabel('Alertes par demande et par mois')).toHaveValue('8');
			await expect(adminPage.getByText('Ces réglages s’appliquent aux demandes de la vitrine.')).toBeVisible();
			await expect(adminPage.getByTestId('admin-demandes-assistance')).toBeVisible();
			await expectNoHorizontalOverflow(adminPage, `back-office des demandes, ${device.name}`);
			await adminPage.goto('/espace/compte');
			await expect(adminPage.getByTestId('mes-demandes')).toBeVisible();
			await expectNoHorizontalOverflow(adminPage, `mon compte, ${device.name}`);
			await admin.close();
			await context.close();
		});
	}
});
