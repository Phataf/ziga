/**
 * Lot 12, étape 4b : écrans de l'application, contre la vraie API, le vrai worker et PowerSync, sur téléphone,
 * tablette et ordinateur, sans débordement horizontal sur téléphone.
 * - Bouton « Publier » d'une unité libre ; ce qui manque (3 photos au moins), listé par le serveur ; photos choisies ;
 *   publication ; quatrième dimension de l'unité « En ligne » ; liste des annonces et leur état.
 * - Un prospect qui écrit depuis la vitrine apparaît dans l'application en moins de 10 secondes, avec une notification ;
 *   suivi (statut, notes) envoyé par la synchronisation.
 * - Prospect noté à la main (WhatsApp) ; profil lecture sans prospects ; page publique de l'agence.
 */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { newId } from '@ziga/shared/ids';
import { addMember, availableUnit, freshAgency, get, type Agency } from './agency';
import { readyPhoto } from './showcase';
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

async function checkOverflow(page: Page, device: DeviceName, label: string) {
	if (device === 'téléphone') await expectNoHorizontalOverflow(page, label);
}

for (const device of Object.keys(DEVICES) as DeviceName[]) {
	test.describe(`Annonces et prospects dans l’application (${device})`, () => {
		test(`publier une unité libre : ce qui manque, photos, en ligne ; prospect de la vitrine en moins de 10 s (${device})`, async ({
			browser,
			request
		}) => {
			test.setTimeout(4 * 60_000);
			const agency: Agency = await freshAgency(request, `Agence annonces ${newId().slice(-6)}`);
			const { propertyId, unitId } = await availableUnit(request, agency, { canPublish: true });
			for (let i = 0; i < 3; i += 1) await readyPhoto(request, agency, propertyId, unitId);
			const { ctx, page } = await open(browser, device);
			await signInWith(page, agency.director, `/app/biens/${propertyId}`);
			await synced(page, 20_000);

			// Fiche du bien : quatrième dimension « Non publiée », bouton « Publier ».
			const unit = page.getByTestId('unite').first();
			await expect(unit.getByTestId('dimensions')).toContainText('Annonce : Non publiée');
			await unit.getByTestId('publier-unite').click();
			await expect(page).toHaveURL(new RegExp(`/app/annonces/nouvelle\\?unite=${unitId}`));

			// Titre et prix préremplis ; aucune photo choisie : la publication est refusée, avec ce qui manque.
			await expect(page.getByLabel('Titre de l’annonce')).toHaveValue(/Appartement .*Tampouy/);
			await expect(page.getByLabel('Loyer affiché (FCFA par mois)')).toHaveValue('75000');
			await expect(page.getByTestId('total-entree')).toHaveText('230 000 FCFA');
			await checkOverflow(page, device, 'nouvelle annonce');
			await page.getByLabel('Titre de l’annonce').fill('Appartement 2 chambres à Tampouy');
			await page.getByTestId('publier').click();
			await expect(page).toHaveURL(/\/app\/annonces\/[0-9a-f-]{36}$/);
			const missing = page.getByTestId('ce-qui-manque');
			await expect(missing).toBeVisible({ timeout: 20_000 });
			await expect(missing.locator('[data-code="NOT_ENOUGH_PHOTOS"]')).toHaveText('Il faut 3 photos au moins.');
			await expect(page.getByTestId('etat-annonce')).toHaveAttribute('data-etat', 'internal');
			await checkOverflow(page, device, 'fiche de l’annonce (ce qui manque)');

			// Modifier : trois photos choisies dans l'ordre ; prix différent du loyer : avertissement.
			await page.getByRole('button', { name: 'Modifier' }).click();
			const photos = page.getByTestId('photo-choix');
			await expect(photos).toHaveCount(3);
			for (let i = 0; i < 3; i += 1) await photos.nth(i).click();
			await expect(page.getByTestId('photos-choisies')).toHaveText('3 choisies, 3 au moins');
			await page.getByLabel('Loyer affiché (FCFA par mois)').fill('80000');
			await expect(page.getByTestId('prix-different')).toContainText('75 000 FCFA');
			await page.getByLabel('Loyer affiché (FCFA par mois)').fill('75000');
			await page.getByRole('button', { name: 'Enregistrer' }).click();
			await expect(page.getByTestId('ce-qui-manque')).toBeHidden({ timeout: 20_000 });

			// Publier : en préparation, puis en ligne (worker), reçu par la synchronisation.
			await page.getByTestId('publier').click();
			await expect(page.getByTestId('etat-annonce')).toHaveAttribute('data-etat', 'published', { timeout: 30_000 });
			await expect(page.getByTestId('apercu')).toContainText('75 000 FCFA / mois');
			const publicHref = await page.getByTestId('page-publique').getAttribute('href');
			expect(publicHref).toMatch(/^http:\/\/localhost:4173\/annonce\/appartement-2-chambres-a-tampouy-zg-[a-z0-9]{6}$/);
			await checkOverflow(page, device, 'fiche de l’annonce (en ligne)');

			// Liste des annonces ; fiche du bien : « En ligne » et « Voir l'annonce ».
			await page.goto('/app/annonces');
			await expect(page.getByTestId('ligne-annonce').first()).toHaveAttribute('data-etat', 'published');
			await expect(page.getByTestId('ligne-annonce').first()).toContainText('En ligne');
			await checkOverflow(page, device, 'liste des annonces');
			await page.goto(`/app/biens/${propertyId}`);
			await expect(page.getByTestId('unite').first().getByTestId('dimensions')).toContainText('Annonce : En ligne');
			await expect(page.getByTestId('unite').first().getByTestId('voir-annonce')).toBeVisible();

			// Un visiteur écrit depuis la vitrine : notification et prospect dans l'application en moins de 10 secondes.
			await page.goto('/app/prospects');
			await expect(page.getByTestId('aucun-prospect')).toBeVisible();
			const visitor = await browser.newContext({ ...DEVICES.téléphone, locale: 'fr-FR', baseURL: 'http://localhost:4173' });
			const vpage = await visitor.newPage();
			await vpage.goto(new URL(publicHref!).pathname);
			await vpage.waitForTimeout(3_200);
			const form = vpage.getByTestId('formulaire-contact');
			await form.getByLabel('Votre nom').fill('Awa Ouédraogo');
			await form.getByLabel('Votre numéro de téléphone').fill('70 44 55 66');
			await form.getByLabel('Votre message (facultatif)').fill('Visite possible samedi ?');
			const sentAt = Date.now();
			await form.getByRole('button', { name: 'Envoyer mon message' }).click();
			await expect(vpage.getByTestId('contact-envoye')).toBeVisible();
			await expect(page.getByTestId('prospect-notification')).toContainText(
				'Nouveau prospect : Awa Ouédraogo, pour « Appartement 2 chambres à Tampouy ».',
				{ timeout: 10_000 }
			);
			expect(Date.now() - sentAt).toBeLessThan(10_000);
			await expect(page.getByTestId('ligne-prospect')).toHaveCount(1);
			await visitor.close();
			await checkOverflow(page, device, 'liste des prospects');

			// Fiche du prospect : suivi envoyé par la synchronisation.
			await page.getByTestId('prospect-notification').getByRole('link', { name: 'Voir le prospect' }).click();
			await expect(page.getByTestId('prospect-message')).toHaveText('Visite possible samedi ?');
			await expect(page.getByTestId('prospect-appeler')).toHaveAttribute('href', 'tel:+22670445566');
			await page.getByTestId('prospect-statut').selectOption({ label: 'Visite prévue' });
			await page.getByLabel('Notes de suivi').fill('Visite samedi à 10 h.');
			await page.getByTestId('prospect-enregistrer').click();
			await checkOverflow(page, device, 'fiche du prospect');
			await expect
				.poll(async () => (await get<{ phone: string; status: string; notes: string | null }[]>(request, agency.headers, '/leads'))[0], {
					timeout: 20_000
				})
				.toMatchObject({ phone: '+22670445566', status: 'visit_planned', notes: 'Visite samedi à 10 h.' });
			await ctx.close();
		});
	});
}

test('prospect noté à la main ; profil lecture sans prospects ; page publique de l’agence', async ({ browser, request }) => {
	test.setTimeout(3 * 60_000);
	const agency = await freshAgency(request, `Agence prospects ${newId().slice(-6)}`);
	const viewer = await addMember(request, agency, 'viewer', 'Comptable en lecture');
	const { ctx, page } = await open(browser, 'téléphone');
	await signInWith(page, agency.director, '/app/prospects');
	await synced(page, 20_000);

	// Un échange WhatsApp devient un prospect seulement s'il est noté à la main.
	await page.getByTestId('noter-prospect').click();
	const form = page.getByTestId('formulaire-prospect');
	await form.getByLabel('Nom').fill('Moussa Kaboré');
	await form.getByLabel('Numéro de téléphone').fill('76 11 22 33');
	await form.getByLabel('Ce qu’elle cherche (facultatif)').fill('Un studio à Saaba');
	await form.getByRole('button', { name: 'Enregistrer le prospect' }).click();
	await expect(page.getByTestId('ligne-prospect')).toHaveCount(1);
	await expect(page.getByTestId('ligne-prospect')).toContainText('WhatsApp');
	await expect
		.poll(async () => (await get<{ phone: string; source: string }[]>(request, agency.headers, '/leads')).map((l) => [l.phone, l.source]), {
			timeout: 20_000
		})
		.toEqual([['+22676112233', 'whatsapp']]);

	// Page publique de l'agence : adresse et présentation, en ligne, directeur.
	await page.goto('/app/organisation');
	const section = page.getByTestId('page-publique-reglages');
	const slug = `agence-prospects-${newId().slice(-6).toLowerCase()}`;
	await section.getByTestId('adresse-page').fill(slug);
	await section.getByLabel('Présentation (facultatif)').fill('Agence de test.');
	await section.getByRole('button', { name: 'Publier ces informations' }).click();
	await expect(section).toContainText('Page publique enregistrée.');
	await expectNoHorizontalOverflow(page, 'paramètres de l’organisation');
	await ctx.close();

	// Profil lecture : ni entrée « Prospects », ni prospect (Q5) ; les annonces, en lecture.
	const v = await open(browser, 'ordinateur');
	await signInWith(v.page, viewer, '/app/prospects');
	await expect(v.page.getByTestId('prospects')).toContainText('Le profil lecture ne voit pas les prospects.');
	await expect(v.page.getByRole('link', { name: 'Prospects', exact: true })).toHaveCount(0);
	await v.page.goto('/app/annonces');
	await expect(v.page.getByTestId('annonces')).toContainText('Lecture seule : seules la direction et la gestion publient.');
	await v.ctx.close();
});
