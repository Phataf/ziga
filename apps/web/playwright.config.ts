import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

// SMS de l'API de test, écrits dans un fichier lu par les tests (e2e/support.ts).
const smsDir = join(tmpdir(), 'ziga-e2e');
mkdirSync(smsDir, { recursive: true });
process.env.E2E_SMS_FILE ||= join(smsDir, 'sms.jsonl');

// Clé partagée entre le serveur de la vitrine et l'API (adresse IP du visiteur, limites de débit) : propre aux tests.
const SHOWCASE_INTERNAL_KEY = 'cle-interne-de-test-e2e-pour-la-vitrine-0123456789';
const LIGHTHOUSE = process.env.E2E_LIGHTHOUSE === '1';

// Émulation mobile par défaut (téléphone d'entrée de gamme, 360 × 800) ; chaque test peut changer d'appareil.
export default defineConfig({
	testDir: 'e2e',
	// Seuls les *.spec.ts sont des tests de bout en bout ; les *.test.ts de e2e/ sont des tests unitaires (Vitest).
	testMatch: '**/*.spec.ts',
	fullyParallel: true,
	// Job CI « Lighthouse » (E2E_LIGHTHOUSE=1) : seulement la mesure Lighthouse ; sinon tous les tests, sauf elle.
	projects: LIGHTHOUSE
		? [{ name: 'lighthouse', testMatch: '**/lighthouse.spec.ts' }]
		: [
				{ name: 'e2e', testIgnore: ['**/vitrine-maintenance.spec.ts', '**/lighthouse.spec.ts'] },
				// Coupe la vitrine pour tout le monde : après tous les autres tests, jamais en parallèle avec eux.
				{ name: 'maintenance', testMatch: '**/vitrine-maintenance.spec.ts', dependencies: ['e2e'] }
			],
	reporter: [['list']],
	use: {
		baseURL: 'http://localhost:4173',
		viewport: { width: 360, height: 800 },
		isMobile: true,
		hasTouch: true,
		locale: 'fr-FR',
		timezoneId: 'Africa/Ouagadougou'
	},
	webServer: [
		{
			// Vraie API, sur une base `ziga_e2e` recréée à chaque exécution (apps/api/scripts/e2e-server.mjs).
			command: 'pnpm --filter @ziga/api build && node ../api/scripts/e2e-server.mjs',
			url: 'http://localhost:3100/health/ready',
			env: {
				E2E_SMS_FILE: process.env.E2E_SMS_FILE,
				E2E_API_PORT: '3100',
				E2E_WEB_ORIGIN: 'http://localhost:4173',
				SHOWCASE_INTERNAL_KEY,
				// Tous les tests viennent de la même adresse et réutilisent des numéros : limites de débit de la vitrine levées
				// ici ; elles sont vérifiées par les tests d'intégration (showcase.int.test.ts).
				SHOWCASE_SEARCH_PER_MINUTE: '100000',
				SHOWCASE_CONTACT_PER_IP: '100000',
				SHOWCASE_CONTACT_PER_PHONE: '100000'
			},
			reuseExistingServer: false,
			timeout: 180_000
		},
		// Pas de PowerSync pour la mesure Lighthouse (vitrine seulement, aucune synchronisation).
		...(LIGHTHOUSE
			? []
			: [
					{
						// Vrai service PowerSync (lot 05), branché sur ziga_e2e ; démarre quand l'API est prête (scripts/e2e-powersync.mjs).
						// Image Docker par défaut ; sans Docker : E2E_POWERSYNC_NODE et E2E_POWERSYNC_ENTRY.
						command: 'node ../api/scripts/e2e-powersync.mjs',
						url: 'http://localhost:8180/probes/liveness',
						env: { E2E_SMS_FILE: process.env.E2E_SMS_FILE, E2E_API_PORT: '3100', E2E_POWERSYNC_PORT: '8180' },
						reuseExistingServer: false,
						timeout: 240_000
					}
				]),
		{
			command: 'pnpm build && node build/index.js',
			port: 4173,
			env: {
				PORT: '4173',
				HOST: '127.0.0.1',
				PUBLIC_ORIGIN: 'http://localhost:4173',
				PUBLIC_API_URL: 'http://localhost:3100',
				PUBLIC_E2E: '1',
				SHOWCASE_INTERNAL_KEY,
				// Tuiles de la carte servies par les tests (page.route) : aucune requête vers un service de tuiles réel.
				PUBLIC_MAP_TILES_URL: 'http://localhost:4173/tuiles-test/{z}/{x}/{y}.png'
			},
			reuseExistingServer: false,
			timeout: 180_000
		}
	]
});
