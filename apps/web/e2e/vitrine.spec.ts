/**
 * Lot 12, étape 4a : vitrine publique, contre la vraie API et le vrai worker (photos traitées, annonces préparées).
 * - Accueil, Louer, annonce, agence : rendues côté serveur, **sans aucun JavaScript**, sur téléphone, tablette et
 *   ordinateur, sans débordement horizontal sur téléphone ; filtres repliés sur téléphone et tablette, visibles à gauche
 *   sur ordinateur.
 * - Annonce : prix au format FCFA, conditions d'entrée et total à réunir, « Géré sous mandat par », WhatsApp pré-rempli
 *   avec la référence, Appeler, carte du quartier chargée seulement au clic, formulaire de contact avec la phrase de
 *   confidentialité ; le prospect apparaît chez l'agence en moins de 10 secondes.
 * - Aucune donnée privée dans le HTML (propriétaire, nom interne du bien, repère, point GPS, notes, documents).
 * - Aperçu WhatsApp : image JPEG en adresse absolue, légère ; prix et quartier dans le titre et la description.
 * - Annonce retirée : 410, « Ce logement n'est plus disponible », liens vers l'agence et la recherche.
 * - Performance : JavaScript < 100 Ko compressés (aucun) ; affichage principal en moins de 2,5 secondes avec le profil
 *   réseau de Lighthouse mobile (150 ms, 1,6 Mbit/s ; réponse du porteur Q8), processeur ralenti 4 fois.
 */
import { expect, test, type Page } from '@playwright/test';
import { get } from './agency';
import { publishedListing, type PublishedListing } from './showcase';
import { API_URL, expectNoHorizontalOverflow } from './support';

const DEVICES = [
	{ name: 'téléphone', viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
	{ name: 'tablette', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
	{ name: 'ordinateur', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false }
] as const;

/** Tuiles de la carte : servies par le test (aucune requête vers un service de tuiles réel). */
const TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function scriptsOf(page: Page): Promise<number> {
	return page.locator('script').count();
}

test.describe('vitrine publique (lot 12)', () => {
	test.describe.configure({ mode: 'serial' });
	let listing: PublishedListing;

	test.beforeAll(async ({ request }) => {
		test.setTimeout(120_000);
		listing = await publishedListing(request, { agencyName: 'Faso Vitrine', title: 'Appartement 2 chambres à Tampouy' });
		// Données privées posées sur le bien : elles ne doivent jamais apparaître sur la vitrine.
		const r = await request.patch(`${API_URL}/properties/${listing.propertyId}`, {
			headers: listing.agency.headers,
			data: {
				addressHint: 'Derrière la pharmacie Wend-Kuuni',
				notes: 'Clé chez le gardien Moussa',
				gps: { lat: 12.41234, lng: -1.51234, accuracyM: 8 }
			}
		});
		expect(r.status(), await r.text()).toBe(200);
		const page = await request.put(`${API_URL}/organization/public-page`, {
			headers: listing.agency.headers,
			data: { publicSlug: `faso-vitrine-${listing.reference.slice(-4).toLowerCase()}`, publicPresentation: 'Agence de test de la vitrine.' }
		});
		expect(page.status(), await page.text()).toBe(200);
	});

	for (const device of DEVICES) {
		test(`accueil et Louer : annonce en ligne, sans JavaScript, filtres (${device.name})`, async ({ browser }) => {
			const context = await browser.newContext({
				viewport: device.viewport,
				isMobile: device.isMobile,
				hasTouch: device.hasTouch,
				locale: 'fr-FR'
			});
			const page = await context.newPage();
			await page.goto('/');
			await expect(page.getByTestId('vitrine')).toBeVisible();
			expect(await scriptsOf(page)).toBe(0);
			await page.goto('/louer');
			const card = page.locator(`[data-reference="${listing.reference}"]`);
			await expect(card).toBeVisible();
			await expect(card).toContainText('75');
			await expect(card).toContainText('Tampouy');
			expect(await scriptsOf(page)).toBe(0);
			const form = page.getByTestId('formulaire-filtres');
			if (device.name === 'ordinateur') {
				await expect(form).toBeVisible();
			} else {
				await expect(form).toBeHidden();
				await page.getByText('Filtres', { exact: true }).click();
				await expect(form).toBeVisible();
			}
			await form.getByLabel('Meublé seulement').check();
			await form.getByRole('button', { name: 'Afficher les résultats' }).click();
			await expect(page).toHaveURL(/meuble=1/);
			await expect(page.getByTestId('resultats')).toBeVisible();
			if (device.name === 'téléphone') await expectNoHorizontalOverflow(page, 'Louer');
			await context.close();
		});

		test(`annonce : prix, conditions d’entrée, contact, carte au clic, sans JavaScript (${device.name})`, async ({ browser }) => {
			const context = await browser.newContext({
				viewport: device.viewport,
				isMobile: device.isMobile,
				hasTouch: device.hasTouch,
				locale: 'fr-FR'
			});
			const page = await context.newPage();
			const tiles: string[] = [];
			await page.route('**/tuiles-test/**', (route) => {
				tiles.push(route.request().url());
				return route.fulfill({ status: 200, contentType: 'image/png', body: TILE });
			});
			const response = await page.goto(`/annonce/${listing.segment}`);
			expect(response!.status()).toBe(200);
			expect(response!.headers()['cache-control']).toBe('public, max-age=60, s-maxage=900, stale-while-revalidate=3600');
			expect(await scriptsOf(page)).toBe(0);
			await expect(page.getByTestId('prix')).toHaveText('75 000 FCFA / mois');
			await expect(page.getByRole('heading', { level: 1 })).toHaveText('Appartement 2 chambres à Tampouy');
			await expect(page.getByTestId('mention-mandat')).toHaveText('Géré sous mandat par Faso Vitrine');
			const entry = page.getByTestId('conditions-entree');
			await expect(entry).toContainText('Caution');
			await expect(page.getByTestId('total-entree')).toHaveText('230 000 FCFA');
			await expect(entry).toContainText('Hors premier mois incomplet éventuel et hors frais d’agence.');
			const whatsapp = page.getByTestId('contact-whatsapp');
			await expect(whatsapp).toBeVisible();
			const href = decodeURIComponent((await whatsapp.getAttribute('href'))!);
			expect(href).toMatch(/^https:\/\/wa\.me\/22625300000\?text=/);
			expect(href).toContain(listing.reference);
			await expect(page.getByTestId('contact-appel')).toHaveAttribute('href', 'tel:+22625300000');
			// Carte : aucune tuile avant le clic.
			expect(tiles).toEqual([]);
			await page.getByTestId('carte-quartier').locator('summary').click();
			await expect.poll(() => tiles.length).toBe(9);
			await expect(page.getByTestId('carte-quartier')).toContainText('© les contributeurs d’OpenStreetMap');
			await expect(page.getByTestId('contact-confidentialite')).toHaveText(
				'Vos coordonnées seront transmises à Faso Vitrine pour répondre à votre demande.'
			);
			if (device.name === 'téléphone') {
				// Boutons fixés en bas, sous le pouce.
				const box = await page.getByTestId('boutons-contact').boundingBox();
				expect(box!.y + box!.height).toBeGreaterThan(device.viewport.height - 4);
				await expectNoHorizontalOverflow(page, 'annonce');
			}
			await context.close();
		});
	}

	test('formulaire de contact : message envoyé, prospect chez l’agence en moins de 10 secondes', async ({ page, request }) => {
		await page.goto(`/annonce/${listing.segment}`);
		// Délai minimal de saisie (anti-robots) : une personne met plus de 3 secondes à remplir.
		await page.waitForTimeout(3_200);
		const form = page.getByTestId('formulaire-contact');
		await form.getByLabel('Votre nom').fill('Awa Ouédraogo');
		await form.getByLabel('Votre numéro de téléphone').fill('70 44 55 66');
		await form.getByLabel('Votre message (facultatif)').fill('Je souhaite visiter samedi.');
		const sentAt = Date.now();
		await form.getByRole('button', { name: 'Envoyer mon message' }).click();
		await expect(page.getByTestId('contact-envoye')).toBeVisible();
		await expect
			.poll(
				async () =>
					(await get<{ phone: string; listingId: string }[]>(request, listing.agency.headers, '/leads')).some(
						(l) => l.phone === '+22670445566'
					),
				{
					timeout: 10_000
				}
			)
			.toBe(true);
		expect(Date.now() - sentAt).toBeLessThan(10_000);
	});

	test('caution et avance à 0 : « Aucune caution », « Pas d’avance », total d’un mois « dont le premier mois »', async ({
		page,
		request
	}) => {
		const free = await publishedListing(request, {
			agency: listing.agency,
			title: 'Studio sans caution à Tampouy',
			price: 40_000,
			unit: { rent: 40_000, charges: 0, depositAmount: 0, advanceMonths: 0 }
		});
		await page.goto(`/annonce/${free.segment}`);
		const entry = page.getByTestId('conditions-entree');
		await expect(entry).toContainText('Aucune caution');
		await expect(entry).toContainText('Pas d’avance');
		await expect(entry).toContainText('Total à réunir, dont le premier mois');
		await expect(page.getByTestId('total-entree')).toHaveText('40\u202f000\u00a0FCFA');
	});

	test('champ piège rempli (robot) : même réponse qu’une personne, aucun prospect créé', async ({ page, request }) => {
		await page.goto(`/annonce/${listing.segment}`);
		await page.waitForTimeout(3_200);
		const form = page.getByTestId('formulaire-contact');
		await form.locator('input[name="website"]').evaluate((el: HTMLInputElement) => (el.value = 'https://robot.example'));
		await form.getByLabel('Votre nom').fill('Robot');
		await form.getByLabel('Votre numéro de téléphone').fill('70 99 88 77');
		await form.getByRole('button', { name: 'Envoyer mon message' }).click();
		await expect(page.getByTestId('contact-envoye')).toBeVisible();
		// Le prospect d'une personne apparaît en moins de 10 secondes ; celui du robot, jamais.
		await page.waitForTimeout(3_000);
		const leads = await get<{ phone: string }[]>(request, listing.agency.headers, '/leads');
		expect(leads.some((l) => l.phone === '+22670998877')).toBe(false);
	});

	test('aucune donnée privée dans le HTML ; aperçu WhatsApp (Open Graph) : image JPEG absolue, légère, prix et quartier', async ({
		request
	}) => {
		const html = await (await request.get(`/annonce/${listing.segment}`)).text();
		for (const secret of [
			'Mariam Zongo',
			'+22670900003',
			'pharmacie',
			'Wend-Kuuni',
			'gardien',
			'Moussa',
			'12.41234',
			'-1.51234',
			'Immeuble ',
			listing.propertyId,
			listing.unitId
		]) {
			expect(html, secret).not.toContain(secret);
		}
		const meta = (property: string) => new RegExp(`<meta property="${property}" content="([^"]+)"`).exec(html)?.[1];
		const image = meta('og:image')!;
		expect(image).toMatch(/^https?:\/\/[^/]+\/media\/og\/[A-Za-z0-9_-]+\.jpg$/);
		expect(meta('og:image:type')).toBe('image/jpeg');
		expect(meta('og:image:width')).toBe('1200');
		expect(meta('og:image:height')).toBe('630');
		expect(meta('og:title')).toContain('75');
		expect(meta('og:description')).toContain('Tampouy');
		expect(meta('og:url')).toMatch(new RegExp(`/annonce/${listing.segment}$`));
		const jpeg = await request.get(image);
		expect(jpeg.status()).toBe(200);
		expect(jpeg.headers()['content-type']).toBe('image/jpeg');
		expect((await jpeg.body()).length).toBeLessThanOrEqual(150_000);
	});

	test('page d’agence : présentation, annonces en cours', async ({ page }) => {
		await page.goto(`/agence/faso-vitrine-${listing.reference.slice(-4).toLowerCase()}`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Faso Vitrine');
		await expect(page.locator(`[data-reference="${listing.reference}"]`)).toBeVisible();
		expect(await scriptsOf(page)).toBe(0);
	});

	test('performance : aucun JavaScript, affichage principal en moins de 2,5 secondes (profil de Lighthouse mobile)', async ({
		browser
	}) => {
		const context = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
		const page = await context.newPage();
		const cdp = await context.newCDPSession(page);
		await cdp.send('Network.enable');
		await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
		await cdp.send('Network.emulateNetworkConditions', {
			offline: false,
			latency: 150,
			downloadThroughput: (1.6 * 1024 * 1024) / 8,
			uploadThroughput: (750 * 1024) / 8
		});
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
		let scriptBytes = 0;
		page.on('response', async (r) => {
			if (r.request().resourceType() === 'script')
				scriptBytes += Number((await r.headerValue('content-length')) ?? (await r.body()).length);
		});
		await page.goto(`/annonce/${listing.segment}`, { waitUntil: 'load' });
		const lcp = await page.evaluate(
			() =>
				new Promise<number>((resolve) => {
					new PerformanceObserver((list) => {
						const entries = list.getEntries();
						resolve(entries[entries.length - 1]!.startTime);
					}).observe({ type: 'largest-contentful-paint', buffered: true });
				})
		);
		expect(scriptBytes).toBeLessThan(100 * 1024);
		expect(lcp).toBeLessThan(2_500);
		await context.close();
	});

	test('annonce retirée : 410, « Ce logement n’est plus disponible », liens vers l’agence et la recherche', async ({ page, request }) => {
		const r = await request.post(`${API_URL}/units/${listing.unitId}/technical-status`, {
			headers: listing.agency.headers,
			data: { technicalStatus: 'under_works', reason: 'Toiture à refaire' }
		});
		expect(r.status(), await r.text()).toBe(200);
		await expect.poll(async () => (await request.get(`/annonce/${listing.segment}`)).status(), { timeout: 20_000 }).toBe(410);
		const response = await page.goto(`/annonce/${listing.segment}`);
		expect(response!.status()).toBe(410);
		expect(response!.headers()['cache-control']).toBe('public, max-age=60, s-maxage=300');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ce logement n’est plus disponible');
		expect(await scriptsOf(page)).toBe(0);
		await expect(page.getByTestId('mention-retrait')).toHaveText('Indisponible');
		await expect(page.getByTestId('autres-annonces')).toHaveText('Voir les autres annonces de Faso Vitrine');
		await expect(page.getByTestId('rechercher')).toHaveAttribute('href', '/louer');
	});
});
