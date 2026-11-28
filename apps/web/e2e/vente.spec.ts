/**
 * Lot 12, étape 4c : mise en vente depuis l'application (D34), contre la vraie API, le vrai worker et PowerSync.
 * - Rubrique « Acheter » sans annonce : message propre et lien vers « Louer » (avant toute vente : tests en série).
 * - Agence non vérifiée, sans mandat de vente : pas de bouton, ce qui manque avec les motifs du serveur.
 * - Agence vérifiée, mandat de vente en vigueur sur le bien entier : « Mettre en vente », prix de vente, documents
 *   déclarés par le vendeur, « Vente occupée » (une unité louée), publication ; la vitrine l'affiche sans aucun détail
 *   sur le bail ni le locataire. Téléphone, tablette et ordinateur, sans débordement sur téléphone.
 */
import { expect, test, type Browser } from '@playwright/test';
import { newId } from '@ziga/shared/ids';
import { freshAgency } from './agency';
import { readyPhoto, saleProperty, verifyAgency } from './showcase';
import { expectNoHorizontalOverflow, signInWith, synced } from './support';

const DEVICES = {
	téléphone: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
	tablette: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
	ordinateur: { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false }
} as const;
type DeviceName = keyof typeof DEVICES;

async function open(browser: Browser, device: DeviceName) {
	const ctx = await browser.newContext({
		...DEVICES[device],
		locale: 'fr-FR',
		timezoneId: 'Africa/Ouagadougou',
		baseURL: 'http://localhost:4173'
	});
	return { ctx, page: await ctx.newPage() };
}

// En série : la rubrique « Acheter » est vérifiée vide avant la première vente publiée.
test.describe.configure({ mode: 'serial' });

test('rubrique « Acheter » sans annonce : message propre, lien vers les logements à louer, sans JavaScript', async ({ browser }) => {
	for (const device of ['téléphone', 'ordinateur'] as const) {
		const { ctx, page } = await open(browser, device);
		const response = await page.goto('/acheter');
		expect(response!.status()).toBe(200);
		const empty = page.getByTestId('rubrique-vide');
		await expect(empty).toContainText('Aucun bien à vendre pour l’instant.');
		await expect(empty.getByRole('link', { name: 'Voir les logements à louer' })).toHaveAttribute('href', '/louer');
		expect(await page.locator('script').count()).toBe(0);
		if (device === 'téléphone') await expectNoHorizontalOverflow(page, 'Acheter vide');
		await ctx.close();
	}
});

test('agence non vérifiée, sans mandat de vente : pas de bouton, ce qui manque avec les motifs du serveur', async ({
	browser,
	request
}) => {
	test.setTimeout(2 * 60_000);
	const agency = await freshAgency(request, `Agence non vérifiée ${newId().slice(-6)}`);
	const { propertyId } = await saleProperty(request, agency, { saleMandate: false });
	const { ctx, page } = await open(browser, 'téléphone');
	await signInWith(page, agency.director, `/app/biens/${propertyId}`);
	await synced(page, 20_000);
	const section = page.getByTestId('mise-en-vente');
	await expect(section.getByTestId('mettre-en-vente')).toHaveCount(0);
	const missing = section.getByTestId('vente-manque');
	await expect(missing.locator('[data-code="SALE_RESERVED_TO_VERIFIED_AGENCIES"]')).toHaveText(
		'La vente est réservée aux agences vérifiées.'
	);
	await expect(missing.locator('[data-code="NO_SALE_MANDATE"]')).toHaveText(
		'Aucun mandat de vente en vigueur sur le bien entier n’autorise la publication.'
	);
	await expectNoHorizontalOverflow(page, 'fiche du bien (vente impossible)');
	await ctx.close();
});

for (const device of Object.keys(DEVICES) as DeviceName[]) {
	test(`mettre en vente : prix, documents déclarés, « Vente occupée », en ligne, sans détail du bail (${device})`, async ({
		browser,
		request
	}) => {
		test.setTimeout(4 * 60_000);
		const agency = await freshAgency(request, `Agence vente ${newId().slice(-6)}`);
		await verifyAgency(request, agency);
		const { propertyId } = await saleProperty(request, agency, { saleMandate: true });
		for (let i = 0; i < 3; i += 1) await readyPhoto(request, agency, propertyId, null);
		const { ctx, page } = await open(browser, device);
		await signInWith(page, agency.director, `/app/biens/${propertyId}`);
		await synced(page, 20_000);

		await page.getByTestId('mise-en-vente').getByTestId('mettre-en-vente').click();
		await expect(page).toHaveURL(new RegExp(`/app/annonces/vente\\?bien=${propertyId}`));
		await expect(page.getByTestId('vente-occupee')).toContainText('Vente occupée');
		const docs = page.getByTestId('documents-declares');
		await expect(docs).toContainText('Documents déclarés par le vendeur');
		await expect(docs).toContainText('PUH');
		await expect(docs).toContainText('Titre foncier');
		await page.getByLabel('Titre de l’annonce').fill('Immeuble de rapport à Tampouy');
		await page.getByLabel('Prix de vente (FCFA)').fill('45000000');
		const photos = page.getByTestId('photo-choix');
		await expect(photos).toHaveCount(3);
		for (let i = 0; i < 3; i += 1) await photos.nth(i).click();
		if (device === 'téléphone') await expectNoHorizontalOverflow(page, 'mise en vente');
		await page.getByTestId('publier').click();

		// Fiche : en ligne (worker), prix de vente, « Vente occupée », documents déclarés.
		await expect(page.getByTestId('etat-annonce')).toHaveAttribute('data-etat', 'published', { timeout: 30_000 });
		await expect(page.getByTestId('apercu')).toContainText('45 000 000 FCFA');
		await expect(page.getByTestId('apercu')).not.toContainText('/ mois');
		await expect(page.getByTestId('vente-occupee')).toBeVisible();
		await expect(page.getByTestId('documents-declares')).toContainText('Titre foncier');
		if (device === 'téléphone') await expectNoHorizontalOverflow(page, 'fiche de la vente');
		const href = (await page.getByTestId('page-publique').getAttribute('href'))!;

		// Vitrine : « Vente occupée », documents déclarés par le vendeur, aucun détail du bail ni du locataire.
		const visitor = await browser.newContext({ ...DEVICES[device], locale: 'fr-FR', baseURL: 'http://localhost:4173' });
		const vpage = await visitor.newPage();
		const response = await vpage.goto(new URL(href).pathname);
		expect(response!.status()).toBe(200);
		await expect(vpage.getByTestId('prix')).toHaveText('45 000 000 FCFA');
		await expect(vpage.getByText('Vente occupée').first()).toBeVisible();
		await expect(vpage.getByText('Documents déclarés par le vendeur')).toBeVisible();
		const html = await response!.text();
		for (const secret of ['Awa Ouédraogo', '+22670445566', 'Mariam Zongo', '75 000', '75 000']) expect(html, secret).not.toContain(secret);
		await vpage.goto('/acheter');
		await expect(vpage.locator('[data-testid="annonce-carte"]').first()).toBeVisible();
		await visitor.close();
		await ctx.close();
	});
}
