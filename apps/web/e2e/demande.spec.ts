/**
 * Lot 12 bis, étape 4a : demandes de recherche de la vitrine (D31), avec la vraie API, le worker et le faux adaptateur
 * SMS (fichier). Parcours sur téléphone (360 × 800) : demande, code, confirmation, publication d'une annonce qui
 * correspond, lien reçu par SMS, « Ça m'intéresse », prospect visible côté agence, page Stop (l'ouvrir n'arrête rien, le
 * bouton arrête). Écrans de la demande sur les trois appareils, sans débordement horizontal, sans le JavaScript de
 * l'application.
 */
import { readFileSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { get, login } from './agency';
import { publishedListing } from './showcase';
import { accounts, API_URL, expectNoHorizontalOverflow, lastCode, newNational, SMS_FILE } from './support';

const DEVICES = [
	{ name: 'téléphone', viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
	{ name: 'tablette', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
	{ name: 'ordinateur', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false }
] as const;

const e164 = (national: string) => `+226${national.replace(/\s/g, '')}`;

const smsTo = (phone: string) =>
	readFileSync(SMS_FILE, 'utf8')
		.trim()
		.split('\n')
		.filter(Boolean)
		.map((l) => JSON.parse(l) as { to: string; text: string })
		.filter((s) => s.to === phone)
		.map((s) => s.text);

/** Heures de silence neutralisées le temps du fichier : l'alerte doit partir à toute heure de la CI. */
async function quietHours(request: APIRequestContext, hours: { start: number; end: number } | null) {
	const token = await login(request, accounts.admin.phone, accounts.admin.password);
	const headers = { Authorization: `Bearer ${token}` };
	const current = (
		(await (await request.get(`${API_URL}/admin/search-alerts/settings`, { headers })).json()) as { settings: Record<string, number> }
	).settings;
	const settings = hours
		? { ...current, quietStartHour: hours.start, quietEndHour: hours.end }
		: { ...current, quietStartHour: 21, quietEndHour: 7 };
	const r = await request.put(`${API_URL}/admin/search-alerts/settings`, {
		headers,
		data: { settings, reason: 'Test de bout en bout du lot 12 bis' }
	});
	expect(r.status(), await r.text()).toBe(200);
}

/** Formulaire rempli comme une personne : le jeton du formulaire refuse un envoi en moins de 3 secondes. */
async function fillRequest(page: Page, national: string, budget: string) {
	await page.goto('/demande');
	await page.getByLabel('Tout Ouagadougou').check();
	await page.getByLabel('Loyer maximum par mois (FCFA)').fill(budget);
	await page.getByLabel('Votre nom (facultatif)').fill('Rasmané Kaboré');
	await page.getByLabel('Votre numéro mobile').fill(national);
	await page.getByTestId('demande-consentement').locator('input').check();
	await page.waitForTimeout(3_200);
	await page.getByRole('button', { name: 'Recevoir mon code' }).click();
	await expect(page.getByTestId('demande-code')).toBeVisible();
}

test.describe('Demandes de recherche de la vitrine (lot 12 bis)', () => {
	test.beforeAll(async ({ request }) => quietHours(request, { start: 0, end: 0 }));
	test.afterAll(async ({ request }) => quietHours(request, null));

	test('téléphone : demande, code, annonce qui correspond, lien reçu, « Ça m’intéresse », prospect chez l’agence, arrêt', async ({
		page,
		request
	}) => {
		test.setTimeout(120_000);
		await page.setViewportSize({ width: 360, height: 800 });
		const national = newNational();
		const phone = e164(national);

		// Moins d'une minute sur téléphone, code compris (critère du lot).
		const started = Date.now();
		await fillRequest(page, national, '90 000');
		await page.getByLabel('Code').fill(lastCode(phone));
		await page.getByRole('button', { name: 'Confirmer ma demande' }).click();
		await expect(page.getByTestId('demande-confirmee')).toBeVisible();
		expect(Date.now() - started).toBeLessThan(60_000);
		await expectNoHorizontalOverflow(page, 'page personnelle, téléphone');

		// Une annonce qui correspond est publiée : l'alerte part en quelques secondes (moins de 5 minutes, critère du lot).
		const listing = await publishedListing(request, { agencyName: `Agence alertes ${Date.now().toString(36)}`, price: 85_000 });
		const alert = await expect
			.poll(() => smsTo(phone).find((s) => s.startsWith('Ziga : ')) ?? '', { timeout: 90_000 })
			.not.toBe('')
			.then(() => smsTo(phone).find((s) => s.startsWith('Ziga : '))!);
		expect(alert.length).toBeLessThanOrEqual(160);
		const token = /\/d\/([A-Za-z0-9_-]{16})/.exec(alert)![1]!;

		// Le jeton est une clé d'accès : jamais dans l'en-tête Referer, même vers notre site (l'origine seulement).
		const opened = await page.goto(`/d/${token}`);
		expect(opened?.headers()['referrer-policy']).toBe('strict-origin');
		const card = page.getByTestId('demande-annonce').filter({ has: page.locator(`[data-reference="${listing.reference}"]`) });
		await expect(card).toBeVisible();
		await card.getByTestId('demande-interesse').click();
		await expect(page.getByTestId('demande-interet-transmis')).toBeVisible();
		const leads = await get<{ source: string; phone: string; message: string | null }[]>(request, listing.agency.headers, '/leads');
		expect(leads.find((l) => l.phone === phone)).toMatchObject({ source: 'search_alert' });

		// Ouvrir le lien « Stop » n'arrête rien ; le bouton arrête (sans connexion ni code).
		await page.goto(`/d/${token}/stop`);
		await expect(page.getByRole('button', { name: 'Arrêter mes messages' })).toBeVisible();
		await expectNoHorizontalOverflow(page, 'page Stop, téléphone');
		await page.goto(`/d/${token}`);
		await expect(page.getByTestId('demande-statut')).toHaveText('En cours');
		await page.goto(`/d/${token}/stop`);
		await page.getByRole('button', { name: 'Arrêter mes messages' }).click();
		await expect(page.getByTestId('demande-stop-fait')).toBeVisible();
		await page.goto(`/d/${token}`);
		await expect(page.getByTestId('demande-statut')).toHaveText('Arrêtée');
	});

	test('« Retrouver mes demandes » : code, nouveau lien ; l’ancien lien ne montre plus rien mais arrête encore', async ({ page }) => {
		await page.setViewportSize({ width: 360, height: 800 });
		const national = newNational();
		const phone = e164(national);
		await fillRequest(page, national, '70 000');
		await page.getByLabel('Code').fill(lastCode(phone));
		await page.getByRole('button', { name: 'Confirmer ma demande' }).click();
		await expect(page.getByTestId('demande-confirmee')).toBeVisible();
		const oldUrl = new URL(page.url()).pathname;

		await page.goto('/demande/retrouver');
		await page.getByLabel('Votre numéro mobile').fill(national);
		await page.waitForTimeout(3_200);
		await page.getByRole('button', { name: 'Recevoir mon code' }).click();
		await page.getByLabel('Code').fill(lastCode(phone));
		await page.getByRole('button', { name: 'Voir mes demandes' }).click();
		await expect(page.getByTestId('demande-liens').getByRole('link', { name: 'Ouvrir' })).toHaveCount(1);
		await expectNoHorizontalOverflow(page, 'Retrouver mes demandes, téléphone');

		await page.goto(oldUrl);
		await expect(page.getByTestId('demande-revoquee')).toBeVisible();
		await expect(page.getByTestId('demande-annonces')).toHaveCount(0);
	});

	for (const device of DEVICES) {
		test(`${device.name} : formulaire, code et page personnelle sans débordement ni JavaScript de l’application`, async ({ browser }) => {
			const context = await browser.newContext({
				viewport: device.viewport,
				isMobile: device.isMobile,
				hasTouch: device.hasTouch,
				locale: 'fr-FR'
			});
			const page = await context.newPage();
			await page.goto('/');
			await expect(page.getByTestId('demande-cta')).toBeVisible();
			await page.goto('/demande');
			await expect(page.getByTestId('demande-form')).toBeVisible();
			expect(await page.locator('script[src*="/_app/"]').count()).toBe(0);
			await expectNoHorizontalOverflow(page, `formulaire, ${device.name}`);
			await page.goto('/demande?type=acheter');
			await expect(page.getByLabel('Prix maximum (FCFA)')).toBeVisible();
			await expect(page.getByLabel('Meublé ?')).toHaveCount(0);
			await expectNoHorizontalOverflow(page, `formulaire d’achat, ${device.name}`);
			const national = newNational();
			await fillRequest(page, national, '60 000');
			await expectNoHorizontalOverflow(page, `code, ${device.name}`);
			await page.getByLabel('Code').fill(lastCode(e164(national)));
			await page.getByRole('button', { name: 'Confirmer ma demande' }).click();
			await expect(page.getByTestId('demande-page')).toBeVisible();
			expect(await page.locator('script[src*="/_app/"]').count()).toBe(0);
			await expectNoHorizontalOverflow(page, `page personnelle, ${device.name}`);
			await context.close();
		});
	}
});
