/**
 * Lot 12 bis, étape 2 : la migration 0032 s'applique sur une base du lot 12 déjà remplie (CLAUDE.md §7). Base jetable
 * migrée jusqu'à 0031, avec une agence, une annonce en ligne, sa ligne publique et un prospect. Après migration : tout
 * est intact ; aucun déclencheur rétroactif (la file part vide) ; réglages par défaut posés ; une baisse de prix entre
 * dans la file ; `client_searches` publiée vers PowerSync, jamais une table de demande ; migrations rejouées sans erreur.
 */
import { rmSync } from 'node:fs';
import { newId } from '@ziga/shared/ids';
import { SEARCH_ALERT_DEFAULTS } from '@ziga/shared/search-match';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER } from '../src/db/migrate.js';
import { insertFormLead, insertShowcaseRow, publishedRentListing } from './listings.js';
import { foldersUpTo, inOrganization, scratchUrl, serverUrl, withClient } from './migrations.js';

const SCRATCH = 'ziga_lot12_for_0032_test';
const scratch = () => scratchUrl(SCRATCH);

describe('migration 0032 sur une base du lot 12', () => {
	const agency = newId();
	const director = newId();
	const ownerId = newId();
	let listing: string;

	beforeAll(async () => {
		await withClient(serverUrl(), async (c) => {
			await c.query(`DROP DATABASE IF EXISTS ${SCRATCH} WITH (FORCE)`);
			await c.query(`CREATE DATABASE ${SCRATCH}`);
		});
		const folder = foldersUpTo('0031_showcase_gone');
		await withClient(scratch(), (c) => migrate(drizzle(c), { migrationsFolder: folder }));
		rmSync(folder, { recursive: true, force: true });
		await withClient(scratch(), async (c) => {
			await c.query(
				`insert into users (id, phone, name, password_hash, status, phone_verified_at) values ($1, '+22670555320', 'Directrice', 'x', 'active', now())`,
				[director]
			);
			await inOrganization(c, agency, () =>
				c.query(
					`insert into organizations (id, type, legal_name, phone, commune, created_by) values ($1, 'agency', 'Agence du lot 12', '+22625300320', 'Ouagadougou', $2)`,
					[agency, director]
				)
			);
			await inOrganization(c, agency, async () => {
				await c.query(
					`insert into organization_members (id, organization_id, user_id, role, status) values ($1, $2, $3, 'director', 'active')`,
					[newId(), agency, director]
				);
				await c.query(
					`insert into owners (id, organization_id, type, name, phone) values ($1, $2, 'person', 'Propriétaire', '+22670555321')`,
					[ownerId, agency]
				);
				listing = (await publishedRentListing(c, agency, director, ownerId)).listing;
				await insertShowcaseRow(c, agency, listing, true);
				await insertFormLead(c, agency, listing);
			});
		});
		await withClient(scratch(), (c) => migrate(drizzle(c), { migrationsFolder: MIGRATIONS_FOLDER }));
	}, 120_000);
	afterAll(async () => {
		await withClient(serverUrl(), (c) => c.query(`DROP DATABASE IF EXISTS ${SCRATCH} WITH (FORCE)`));
	});

	it('annonces, projection et prospects du lot 12 intacts ; aucun déclencheur rétroactif ; réglages par défaut posés', async () => {
		await withClient(scratch(), async (c) => {
			await inOrganization(
				c,
				agency,
				async () => {
					expect((await c.query(`select visibility from listings where id = $1`, [listing])).rows).toEqual([{ visibility: 'published' }]);
					expect((await c.query(`select count(*)::int as n from leads where listing_id = $1`, [listing])).rows[0].n).toBe(1);
				},
				false
			);
			expect((await c.query(`select visible from showcase_listings where listing_id = $1`, [listing])).rows).toEqual([{ visible: true }]);
			expect((await c.query(`select count(*)::int as n from search_alert_events`)).rows[0].n).toBe(0);
			expect((await c.query(`select settings from search_alert_settings`)).rows).toEqual([{ settings: SEARCH_ALERT_DEFAULTS }]);
		});
	});

	it('après la migration, une baisse de prix d’une annonce déjà en ligne entre dans la file durable', async () => {
		await withClient(scratch(), async (c) => {
			await inOrganization(c, agency, () => c.query(`update showcase_listings set price = price - 5000 where listing_id = $1`, [listing]));
			expect((await c.query(`select kind from search_alert_events where listing_id = $1`, [listing])).rows).toEqual([
				{ kind: 'price_drop' }
			]);
		});
	});

	it('les migrations se rejouent sans erreur ; client_searches publiée, jamais une table de demande', async () => {
		await withClient(scratch(), (c) => migrate(drizzle(c), { migrationsFolder: MIGRATIONS_FOLDER }));
		const tables = await withClient(scratch(), (c) =>
			c.query(
				`select tablename from pg_publication_tables where pubname = 'powersync' and (tablename = 'client_searches' or tablename like 'search_%') order by tablename`
			)
		);
		expect(tables.rows.map((r) => r.tablename)).toEqual(['client_searches']);
	});
});
