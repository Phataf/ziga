/**
 * Lot 12, étape 4a (réponses du porteur Q8 et Q12) : Lighthouse mobile sur une page d'annonce, score de performance
 * au moins 90. Profil par défaut de Lighthouse mobile : réseau simulé 150 ms et 1,6 Mbit/s, processeur ralenti 4 fois
 * (et non « Fast 3G » de Chrome, dont la latence de 562 ms ne correspond plus aux réseaux 4G de Ouagadougou : voir le
 * journal du lot 12). Lancé seulement par le job CI « Lighthouse » (E2E_LIGHTHOUSE=1), pas avec les autres tests.
 */
import { chromium, expect, test } from '@playwright/test';
import { publishedListing } from './showcase';

const PORT = 9223;

test('Lighthouse mobile : performance au moins 90, accessibilité au moins 95, bonnes pratiques au moins 90 sur une annonce', async ({
	request
}) => {
	test.setTimeout(180_000);
	const listing = await publishedListing(request, { agencyName: 'Faso Lighthouse' });
	const { default: lighthouse } = await import('lighthouse');
	const browser = await chromium.launch({ args: [`--remote-debugging-port=${PORT}`] });
	try {
		const result = await lighthouse(`http://localhost:4173/annonce/${listing.segment}`, {
			port: PORT,
			output: 'json',
			logLevel: 'error',
			onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo']
		});
		const lhr = result!.lhr;
		const scores = Object.fromEntries(Object.entries(lhr.categories).map(([k, c]) => [k, Math.round((c.score ?? 0) * 100)]));
		const lcp = lhr.audits['largest-contentful-paint']?.numericValue ?? Infinity;
		// Audits en défaut, pour comprendre une baisse de score sans relancer.
		const failing = Object.values(lhr.categories).flatMap((c) =>
			c.auditRefs.filter((a) => a.weight > 0 && (lhr.audits[a.id]?.score ?? 1) < 1).map((a) => a.id)
		);
		console.log(
			`Lighthouse mobile : ${JSON.stringify(scores)}, LCP ${Math.round(lcp)} ms ; audits en défaut : ${failing.join(', ') || 'aucun'}`
		);
		expect(lhr.configSettings.formFactor).toBe('mobile');
		expect(lhr.configSettings.throttling.rttMs).toBe(150);
		expect(scores.performance).toBeGreaterThanOrEqual(90);
		expect(scores.accessibility).toBeGreaterThanOrEqual(95);
		expect(scores['best-practices']).toBeGreaterThanOrEqual(90);
		expect(lcp).toBeLessThan(2_500);
	} finally {
		await browser.close();
	}
});
