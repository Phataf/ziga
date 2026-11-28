/**
 * Lot 12, étape 4a : vitrine fermée par l'interrupteur `listings.public_showcase` (coupé pour tout le monde) →
 * page de maintenance 503, avec `Retry-After`, mise en cache une minute par le CDN ; rouverte, la vitrine revient sans redémarrage.
 * Ce test coupe la vitrine pour tous : il tourne dans son propre projet Playwright, après tous les autres
 * (playwright.config.ts, `dependencies`), pour ne gêner aucun test exécuté en parallèle.
 */
import { expect, test } from '@playwright/test';
import { login } from './agency';
import { accounts, API_URL } from './support';

const KEY = 'listings.public_showcase';

test('vitrine fermée : page de maintenance 503, puis retour à la réouverture', async ({ page, request }) => {
	const admin = await login(request, accounts.admin.phone, accounts.admin.password);
	const headers = { Authorization: `Bearer ${admin}` };
	const mode = (m: 'disabled' | 'enabled') =>
		request.put(`${API_URL}/admin/features/${KEY}/mode`, { headers, data: { mode: m, reason: 'Test e2e : maintenance de la vitrine' } });
	try {
		const off = await mode('disabled');
		expect(off.status(), await off.text()).toBe(204);
		await expect.poll(async () => (await request.get('/louer')).status(), { timeout: 15_000 }).toBe(503);
		const response = await page.goto('/louer');
		expect(response!.status()).toBe(503);
		expect(response!.headers()['retry-after']).toBe('60');
		expect(response!.headers()['cache-control']).toBe('public, max-age=0, s-maxage=60');
		await expect(page.getByTestId('maintenance')).toHaveText('La vitrine revient dans un instant');
		expect(await page.locator('script').count()).toBe(0);
	} finally {
		expect((await mode('enabled')).status()).toBe(204);
	}
	await expect.poll(async () => (await request.get('/louer')).status(), { timeout: 15_000 }).toBe(200);
});
