/**
 * Test d'architecture (lot 04, critère d'acceptation) : aucune lecture des tables d'interrupteurs hors du module
 * features ; les tables des modules sync (lot 05) et owners (lot 06) ne sont lues que par eux ; la connexion app_admin
 * n'est utilisée que par le module admin ; toutes les routes de celui-ci sont sous
 * /admin et protégées par @PlatformCan.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = import.meta.dirname;

function files(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') && !path.endsWith('.test.ts') ? [path] : [];
	});
}

const all = files(src).map((path) => ({ path: relative(src, path).replaceAll('\\', '/'), code: readFileSync(path, 'utf8') }));
const imports = (code: string) => [...code.matchAll(/from '([^']+)'/g)].map((m) => m[1]!);

describe('architecture', () => {
	it('seul le module features importe le schéma des tables d’interrupteurs', () => {
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/features/') &&
				f.path !== 'db/schema/features.ts' &&
				imports(f.code).some((i) => /schema\/features(\.js)?$/.test(i))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		// Et le schéma n'est pas réexporté par l'index commun des schémas.
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('features');
	});

	it('aucun SQL brut ne lit les tables d’interrupteurs hors du module features', () => {
		const pattern =
			/\b(from|join|update|into)\s+(features|feature_overrides|plan_features|quota_overrides|organization_feature_settings)\b/i;
		const offenders = all.filter((f) => !f.path.startsWith('modules/features/') && pattern.test(f.code));
		expect(offenders.map((f) => f.path)).toEqual([]);
	});

	it('seul le module sync lit et écrit sync_operations (lot 05)', () => {
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/sync/') &&
				f.path !== 'db/schema/sync.ts' &&
				(imports(f.code).some((i) => /schema\/sync(\.js)?$/.test(i)) || /\b(from|join|update|into)\s+sync_operations\b/i.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('sync');
	});

	it('seul le module owners lit et écrit les propriétaires et les mandats (lot 06)', () => {
		const tables = /\b(from|join|update|into)\s+(owners|mandates|mandate_versions|mandate_scopes)\b/i;
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/owners/') &&
				f.path !== 'db/schema/owners.ts' &&
				(imports(f.code).some((i) => /schema\/owners(\.js)?$/.test(i)) || tables.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('owners');
	});

	it('seul le module listings lit et écrit les annonces, les prospects et la vitrine (lot 12)', () => {
		const tables =
			/\b(from|join|update|into)\s+(listings|listing_photos|listing_changes|leads|showcase_listings|organization_public_slugs)\b/i;
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/listings/') &&
				f.path !== 'db/schema/listings.ts' &&
				(imports(f.code).some((i) => /schema\/listings(\.js)?$/.test(i)) || tables.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('listings');
	});

	it('seul le sous-domaine des demandes lit et écrit les tables de plateforme des demandes de recherche (lot 12 bis, D31)', () => {
		const tables =
			/\b(from|join|update|into)\s+(search_requests|search_request_tokens|search_alert_matches|search_alert_messages|search_push_subscriptions|search_alert_events|search_alert_settings)\b/i;
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/listings/search-requests/') &&
				f.path !== 'db/schema/search-requests.ts' &&
				(imports(f.code).some((i) => /schema\/search-requests(\.js)?$/.test(i)) || tables.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('search-requests');
	});

	it('seul le module listings lit et écrit les recherches des clients (lot 12 bis)', () => {
		const offenders = all.filter(
			(f) => !f.path.startsWith('modules/listings/') && /\b(from|join|update|into)\s+client_searches\b/i.test(f.code)
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
	});

	it('seul le module collections lit et écrit les relances, les dépenses, les relevés et les reversements (lot 10)', () => {
		const tables =
			/\b(from|join|update|into)\s+(reminders|reminder_settings|expenses|owner_statements|owner_statement_lines|owner_statement_tokens|owner_payouts)\b/i;
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/collections/') &&
				f.path !== 'db/schema/collections.ts' &&
				(imports(f.code).some((i) => /schema\/collections(\.js)?$/.test(i)) || tables.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('collections');
	});

	it('seul le module properties lit et écrit les biens, les unités et les photos (lot 07)', () => {
		const tables = /\b(from|join|update|into)\s+(properties|units|media)\b/i;
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/properties/') &&
				f.path !== 'db/schema/properties.ts' &&
				(imports(f.code).some((i) => /schema\/properties(\.js)?$/.test(i)) || tables.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('properties');
	});

	it('seul le module documents lit et écrit le registre des documents privés (lot 07)', () => {
		const tables = /\b(from|join|update|into)\s+documents\b/i;
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/documents/') &&
				f.path !== 'db/schema/documents.ts' &&
				(imports(f.code).some((i) => /schema\/documents(\.js)?$/.test(i)) || tables.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('documents');
	});

	it('seul le module leases lit et écrit les locataires, les baux, les échéances et les cautions (lot 08)', () => {
		const tables =
			/\b(from|join|update|into)\s+(tenants|leases|lease_versions|rent_dues|deposit_accounts|deposit_movements|maintenance_requests)\b/i;
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/leases/') &&
				f.path !== 'db/schema/leases.ts' &&
				(imports(f.code).some((i) => /schema\/leases(\.js)?$/.test(i)) || tables.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('leases');
	});

	it('seul le module payments lit et écrit les encaissements, les imputations et les reçus (lot 09)', () => {
		const tables = /\b(from|join|update|into)\s+(payments|payment_allocations|receipts|receipt_counters|receipt_tokens)\b/i;
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/payments/') &&
				f.path !== 'db/schema/payments.ts' &&
				(imports(f.code).some((i) => /schema\/payments(\.js)?$/.test(i)) || tables.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('payments');
	});

	it('seul le module organizations lit et écrit les liens entre fiches et comptes ; seul portals lit my_person_links() (lot 10 ter)', () => {
		const tables = /\b(from|join|update|into)\s+person_links\b/i;
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/organizations/') &&
				f.path !== 'db/schema/person-links.ts' &&
				(imports(f.code).some((i) => /schema\/person-links(\.js)?$/.test(i)) || tables.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('person-links');
		// La seule lecture hors organisation (identifiants de ses propres liens) : le module portals.
		const callers = all.filter((f) => !f.path.startsWith('modules/portals/') && /my_person_links\s*\(/.test(f.code));
		expect(callers.map((f) => f.path)).toEqual([]);
	});

	it('seul le module imports lit et écrit les tâches d’import (lot 11)', () => {
		const offenders = all.filter(
			(f) =>
				!f.path.startsWith('modules/imports/') &&
				f.path !== 'db/schema/imports.ts' &&
				(imports(f.code).some((i) => /schema\/imports(\.js)?$/.test(i)) || /\bimport_jobs\b/.test(f.code))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(readFileSync(join(src, 'db/schema/index.ts'), 'utf8')).not.toContain('imports');
	});

	it('le module imports n’écrit dans aucune table d’un autre module : il passe par leurs services (lot 11, CLAUDE.md §4)', () => {
		// Seul son propre schéma : jamais celui des fiches, baux, cautions… (aucun SQL direct qui contournerait les services).
		const offenders = all.filter(
			(f) => f.path.startsWith('modules/imports/') && imports(f.code).some((i) => /db\/schema\/(?!imports\.js$)/.test(i))
		);
		expect(offenders.map((f) => f.path)).toEqual([]);
	});

	it('seul le module admin utilise la connexion app_admin', () => {
		const offenders = all.filter((f) => !f.path.startsWith('modules/admin/') && imports(f.code).some((i) => i.includes('admin-database')));
		expect(offenders.map((f) => f.path)).toEqual([]);
		expect(
			all
				.filter(
					(f) =>
						f.code.includes('DATABASE_ADMIN_URL') &&
						!['config/env.ts', 'modules/admin/admin-database.service.ts', 'db/seed.cli.ts', 'db/seed.ts', 'db/migrate.cli.ts'].includes(
							f.path
						)
				)
				.map((f) => f.path)
		).toEqual([]);
	});

	it('les contrôleurs du module admin sont sous /admin et chaque route passe par @PlatformCan', () => {
		const controllers = all.filter((f) => f.path.startsWith('modules/admin/') && f.code.includes('@Controller('));
		expect(controllers.length).toBeGreaterThan(0);
		for (const c of controllers) {
			expect(c.code, c.path).toMatch(/@Controller\('admin(\/[^']*)?'\)/);
			const routes = [...c.code.matchAll(/@(Get|Post|Put|Patch|Delete)\(/g)].length;
			const guarded = [...c.code.matchAll(/@PlatformCan\(/g)].length;
			expect(guarded, c.path).toBe(routes);
		}
	});

	it('aucun contrôleur hors du module admin n’expose de route /admin', () => {
		const offenders = all.filter((f) => !f.path.startsWith('modules/admin/') && /@Controller\('admin/.test(f.code));
		expect(offenders.map((f) => f.path)).toEqual([]);
	});
});
