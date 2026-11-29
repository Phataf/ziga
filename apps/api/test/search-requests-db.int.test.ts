/**
 * Lot 12 bis, étape 2 : demandes de recherche de la vitrine (D31), tables de plateforme sans `organization_id`, en SQL
 * avec les rôles réels (app_api, app_admin ; app_sync dans sync.int.test.ts). Écrit avant la migration (rouge).
 *
 * Protection validée par le porteur :
 * - RLS activée et **forcée** ; `app_api` ne voit et n'écrit ces tables que dans la portée `app.platform_scope = search`,
 *   fixée par le seul service des demandes, et **jamais** dans un contexte d'organisation (`app.organization_id`) ;
 * - `app_admin` n'a aucun droit direct : le back-office passe par des fonctions dédiées (motif journalisé par l'API) ;
 * - droits réduits : une demande ne se supprime qu'en attente de confirmation ; messages en ajout seul (seul leur
 *   résultat se note) ; file `search_alert_events` écrite par la base seule.
 * Règles : mobiles +226, transitions de statut, trois demandes actives ou en pause par numéro (réponse 6), déclencheurs
 * de la vitrine (publication et remise en ligne à la main, baisse de prix, retrait ; jamais le retour de
 * l'interrupteur, réponse 9), réglages lisibles par l'API et modifiables par le back-office seul.
 */
import { newId } from '@ziga/shared/ids';
import { LEAD_SOURCES } from '@ziga/shared/listings';
import { SEARCH_ALERT_DEFAULTS, SEARCH_REQUEST_STATUSES } from '@ziga/shared/search-match';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './http.js';
import { insertShowcaseRow, publishedRentListing } from './listings.js';
import { apiSql, createOrg, inContext, sqlError, type Org } from './orgs.js';
import { insertOwnerRecord, migrationClient, seedIn } from './portals.js';

const PLATFORM_TABLES = [
	'search_requests',
	'search_request_tokens',
	'search_alert_matches',
	'search_alert_messages',
	'search_push_subscriptions',
	'search_alert_events'
] as const;

const criteria = {
	operation: 'rent',
	places: [{ communeId: 'ouagadougou', neighborhoodId: null }],
	types: ['apartment'],
	bedroomsMin: 2,
	budgetMax: 100_000,
	furnished: 'any',
	moveInBy: null
};

let t: TestApp;
let owner: pg.Client;
let api: pg.Client;
let admin: pg.Client;
let a: Org;
let listingA: string;
let phoneSeq = 0;

/** Nouveau mobile du Burkina pour chaque demande (les numéros ne se croisent pas entre tests). */
const mobile = () => `+2267${String(1_000_000 + Math.floor(Math.random() * 8_000_000) + phoneSeq++).padStart(7, '0')}`;

/** Transaction de l'API dans la portée des demandes, éventuellement dans un contexte d'organisation, puis annulée. */
async function inScope<T>(c: pg.Client, fn: () => Promise<T>, organizationId = ''): Promise<T> {
	await c.query('BEGIN');
	try {
		await c.query(`select set_config('app.platform_scope', 'search', true), set_config('app.organization_id', $1, true)`, [organizationId]);
		return await fn();
	} finally {
		await c.query('ROLLBACK');
	}
}

/** Demande validée par le propriétaire du schéma : en attente, puis confirmée si `status` le demande. */
async function insertRequest(
	status: 'pending_verification' | 'active' | 'paused' | 'stopped' = 'active',
	phone = mobile()
): Promise<string> {
	const id = newId();
	await owner.query(
		`insert into search_requests (id, status, criteria, operation, commune_ids, budget_max, bedrooms_min, name, phone)
		 values ($1, 'pending_verification', $2::jsonb, 'rent', '{ouagadougou}', 100000, 2, 'Awa Ouédraogo', $3)`,
		[id, JSON.stringify(criteria), phone]
	);
	if (status !== 'pending_verification') {
		await owner.query(
			`update search_requests set status = 'active', verified_at = now(), consent_version = 1, last_confirmed_at = now() where id = $1`,
			[id]
		);
	}
	if (status === 'paused') await owner.query(`update search_requests set status = 'paused', paused_at = now() where id = $1`, [id]);
	if (status === 'stopped') await owner.query(`update search_requests set status = 'stopped', stopped_at = now() where id = $1`, [id]);
	return id;
}

beforeAll(async () => {
	t = await startApp();
	owner = await migrationClient();
	api = await apiSql();
	const pgm = await import('pg');
	admin = new pgm.default.Client({ connectionString: process.env.DATABASE_ADMIN_URL });
	await admin.connect();
	a = await createOrg(t, 'agency', 'Agence A (demandes)');
	const ownerA = await seedIn(owner, a.id, (c) => insertOwnerRecord(c, a.id, 'Mariam Ouédraogo', '+22670112233'));
	listingA = (await seedIn(owner, a.id, (c) => publishedRentListing(c, a.id, a.director.userId, ownerA))).listing;
});

afterAll(async () => {
	await Promise.all([owner?.end(), api?.end(), admin?.end()]);
	await t?.close();
});

describe('protection des tables de plateforme sans organisation', () => {
	it('RLS activée et forcée sur chaque table de demande', async () => {
		const r = await owner.query(
			`select relname, relrowsecurity, relforcerowsecurity from pg_class where relname = any($1::text[]) order by relname`,
			[PLATFORM_TABLES]
		);
		expect(r.rows).toEqual([...PLATFORM_TABLES].sort().map((relname) => ({ relname, relrowsecurity: true, relforcerowsecurity: true })));
	});

	it('app_api hors de la portée : aucune ligne, aucune écriture', async () => {
		const id = await insertRequest();
		await inContext(api, {}, async () => {
			for (const table of PLATFORM_TABLES) {
				expect((await api.query(`select count(*)::int as n from ${table}`)).rows[0].n, table).toBe(0);
			}
			expect((await api.query('select count(*)::int as n from search_requests where id = $1', [id])).rows[0].n).toBe(0);
			const e = await sqlError(
				api,
				`insert into search_requests (id, status, criteria, operation, commune_ids, budget_max, phone)
				 values ($1, 'pending_verification', '{}'::jsonb, 'rent', '{ouagadougou}', 100000, $2)`,
				[newId(), mobile()]
			);
			expect(e.code).toBe('42501');
		});
	});

	it('app_api dans la portée des demandes : lecture et création', async () => {
		const id = await insertRequest();
		await inScope(api, async () => {
			expect((await api.query('select status from search_requests where id = $1', [id])).rows).toEqual([{ status: 'active' }]);
			await api.query(
				`insert into search_requests (id, status, criteria, operation, commune_ids, budget_max, phone)
				 values ($1, 'pending_verification', $2::jsonb, 'rent', '{ouagadougou}', 100000, $3)`,
				[newId(), JSON.stringify(criteria), mobile()]
			);
		});
	});

	it('jamais dans un contexte d’organisation, même avec la portée fixée : aucune ligne', async () => {
		const id = await insertRequest();
		await inScope(
			api,
			async () => {
				for (const table of PLATFORM_TABLES) {
					expect((await api.query(`select count(*)::int as n from ${table}`)).rows[0].n, table).toBe(0);
				}
				expect((await api.query('select count(*)::int as n from search_requests where id = $1', [id])).rows[0].n).toBe(0);
			},
			a.id
		);
	});

	it('app_admin : aucun droit direct sur les tables de demande', async () => {
		await admin.query('BEGIN');
		try {
			for (const table of PLATFORM_TABLES) expect((await sqlError(admin, `select 1 from ${table} limit 1`)).code, table).toBe('42501');
		} finally {
			await admin.query('ROLLBACK');
		}
	});

	it('suppression : seulement une demande en attente de confirmation ; jamais un vidage', async () => {
		const pending = await insertRequest('pending_verification');
		const active = await insertRequest('active');
		await inScope(api, async () => {
			expect((await api.query('delete from search_requests where id = $1', [active])).rowCount).toBe(0);
			expect((await api.query('delete from search_requests where id = $1', [pending])).rowCount).toBe(1);
			for (const table of PLATFORM_TABLES) expect((await sqlError(api, `truncate ${table}`)).code, table).toBe('42501');
		});
	});

	it('messages en ajout seul : seul le résultat de l’envoi se note ; jamais supprimés', async () => {
		const request = await insertRequest();
		const message = newId();
		await owner.query(
			`insert into search_alert_messages (id, search_request_id, channel, kind, listing_ids, idempotency_key, cost_fcfa, status)
			 values ($1, $2, 'sms', 'alert', $3, $4, 25, 'sending')`,
			[message, request, [listingA], `alert:${request}:2026-12-01`]
		);
		await inScope(api, async () => {
			await api.query(`update search_alert_messages set status = 'sent', sent_at = now() where id = $1`, [message]);
			expect((await sqlError(api, `update search_alert_messages set channel = 'push' where id = $1`, [message])).code).toBe('42501');
			expect((await sqlError(api, `update search_alert_messages set cost_fcfa = 0 where id = $1`, [message])).code).toBe('42501');
			expect((await sqlError(api, 'delete from search_alert_messages where id = $1', [message])).code).toBe('42501');
			// Même jour, même demande, même nature : une seule ligne (au plus un message par jour).
			const twice = await sqlError(
				api,
				`insert into search_alert_messages (id, search_request_id, channel, kind, listing_ids, idempotency_key, cost_fcfa, status)
				 values ($1, $2, 'sms', 'alert', $3, $4, 25, 'sending')`,
				[newId(), request, [listingA], `alert:${request}:2026-12-01`]
			);
			expect(twice.code).toBe('23505');
		});
	});

	it('rapprochements : un couple (demande, annonce) par tour, jamais supprimé ; la file d’événements n’est écrite que par la base', async () => {
		const request = await insertRequest();
		await inScope(api, async () => {
			const row = (n: number) => [newId(), request, listingA, a.id, n];
			const q = `insert into search_alert_matches (id, search_request_id, listing_id, listing_organization_id, listing_reference, kind, round, price_at_match, state)
				values ($1, $2, $3, $4, 'ZG-7K4M2P', 'exact', $5, 100000, 'pending')`;
			await api.query(q, row(0));
			expect((await sqlError(api, q, row(0))).code).toBe('23505');
			await api.query(q, row(1));
			expect((await sqlError(api, q, row(2))).code).toBe('23514');
			expect((await sqlError(api, 'delete from search_alert_matches where search_request_id = $1', [request])).code).toBe('42501');
			const e = await sqlError(api, `insert into search_alert_events (id, listing_id, kind, price) values ($1, $2, 'published', 100000)`, [
				newId(),
				listingA
			]);
			expect(e.code).toBe('42501');
		});
	});
});

describe('règles des demandes', () => {
	it('mobiles du Burkina seulement (réponse 2) ; une demande anonymisée n’a plus ni nom ni numéro', async () => {
		for (const phone of ['+22625301234', '+33612345678', '+2267012345']) {
			await owner.query('BEGIN');
			try {
				const e = await sqlError(
					owner,
					`insert into search_requests (id, status, criteria, operation, commune_ids, budget_max, phone)
					 values ($1, 'pending_verification', '{}'::jsonb, 'rent', '{ouagadougou}', 100000, $2)`,
					[newId(), phone]
				);
				expect(e.code, phone).toBe('23514');
			} finally {
				await owner.query('ROLLBACK');
			}
		}
		const id = await insertRequest('stopped');
		await owner.query(`update search_requests set status = 'anonymized', anonymized_at = now(), name = null, phone = null where id = $1`, [
			id
		]);
		await owner.query('BEGIN');
		try {
			expect((await sqlError(owner, `update search_requests set phone = $2 where id = $1`, [id, mobile()])).message).toMatch(
				/^SEARCH_REQUEST_ANONYMIZED/
			);
		} finally {
			await owner.query('ROLLBACK');
		}
	});

	it('statuts : née en attente ; confirmée par son code ; arrêtée pour de bon', async () => {
		const id = await insertRequest('active');
		await owner.query('BEGIN');
		try {
			expect((await sqlError(owner, `update search_requests set status = 'pending_verification' where id = $1`, [id])).message).toMatch(
				/^SEARCH_REQUEST_TRANSITION/
			);
			await owner.query(`update search_requests set status = 'stopped', stopped_at = now() where id = $1`, [id]);
			expect((await sqlError(owner, `update search_requests set status = 'active' where id = $1`, [id])).message).toMatch(
				/^SEARCH_REQUEST_TRANSITION/
			);
			const born = await sqlError(
				owner,
				`insert into search_requests (id, status, criteria, operation, commune_ids, budget_max, phone, verified_at)
				 values ($1, 'active', '{}'::jsonb, 'rent', '{ouagadougou}', 100000, $2, now())`,
				[newId(), mobile()]
			);
			expect(born.message).toMatch(/^SEARCH_REQUEST_BORN_PENDING/);
			expect(SEARCH_REQUEST_STATUSES).toEqual(['pending_verification', 'active', 'paused', 'stopped', 'anonymized']);
		} finally {
			await owner.query('ROLLBACK');
		}
	});

	it('trois demandes actives ou en pause par numéro ; une demande arrêtée ne compte pas (réponse 6)', async () => {
		const phone = mobile();
		await insertRequest('active', phone);
		await insertRequest('paused', phone);
		await insertRequest('stopped', phone);
		await insertRequest('active', phone);
		const fourth = await insertRequest('pending_verification', phone);
		await owner.query('BEGIN');
		try {
			const e = await sqlError(
				owner,
				`update search_requests set status = 'active', verified_at = now(), consent_version = 1, last_confirmed_at = now() where id = $1`,
				[fourth]
			);
			expect(e.message).toMatch(/^SEARCH_REQUEST_LIMIT/);
		} finally {
			await owner.query('ROLLBACK');
		}
	});
});

describe('déclencheurs de la vitrine : file durable search_alert_events (réponse 9)', () => {
	async function events(listingId: string): Promise<{ kind: string; price: string | null }[]> {
		const r = await owner.query(`select kind, price from search_alert_events where listing_id = $1 order by created_at, id`, [listingId]);
		return r.rows;
	}

	it('publication visible : « published » ; baisse de prix : « price_drop » ; hausse : rien ; retrait : « gone »', async () => {
		const ownerRecord = await seedIn(owner, a.id, (c) => insertOwnerRecord(c, a.id, 'Issa Kaboré', '+22670445566'));
		const listing = (await seedIn(owner, a.id, (c) => publishedRentListing(c, a.id, a.director.userId, ownerRecord))).listing;
		await seedIn(owner, a.id, (c) => insertShowcaseRow(c, a.id, listing, true));
		expect(await events(listing)).toEqual([{ kind: 'published', price: expect.any(String) }]);
		await seedIn(owner, a.id, (c) => c.query('update showcase_listings set price = price - 5000 where listing_id = $1', [listing]));
		await seedIn(owner, a.id, (c) => c.query('update showcase_listings set price = price + 20000 where listing_id = $1', [listing]));
		await seedIn(owner, a.id, (c) => c.query('delete from showcase_listings where listing_id = $1', [listing]));
		expect((await events(listing)).map((e) => e.kind)).toEqual(['published', 'price_drop', 'gone']);
	});

	it('retour de l’interrupteur (visible de nouveau) et ligne publiée masquée : aucun déclencheur', async () => {
		const ownerRecord = await seedIn(owner, a.id, (c) => insertOwnerRecord(c, a.id, 'Salif Sawadogo', '+22670556677'));
		const listing = (await seedIn(owner, a.id, (c) => publishedRentListing(c, a.id, a.director.userId, ownerRecord))).listing;
		await seedIn(owner, a.id, (c) => insertShowcaseRow(c, a.id, listing, false));
		await seedIn(owner, a.id, (c) => c.query('update showcase_listings set visible = true where listing_id = $1', [listing]));
		await seedIn(owner, a.id, (c) => c.query('update showcase_listings set visible = false where listing_id = $1', [listing]));
		await seedIn(owner, a.id, (c) =>
			c.query('update showcase_listings set visible = true, price = price - 1000 where listing_id = $1', [listing])
		);
		expect(await events(listing)).toEqual([]);
	});

	it('app_api ne marque que la date de traitement', async () => {
		const r = await owner.query(`select id from search_alert_events where listing_id is not null order by created_at desc limit 1`);
		const id = r.rows[0]?.id as string;
		await inScope(api, async () => {
			expect((await api.query('update search_alert_events set processed_at = now() where id = $1', [id])).rowCount).toBe(1);
			expect((await sqlError(api, `update search_alert_events set kind = 'gone' where id = $1`, [id])).code).toBe('42501');
		});
	});
});

describe('réglages, back-office, codes et prospects', () => {
	it('réglages : valeurs par défaut ; lisibles par l’API, modifiables par le back-office seul', async () => {
		const r = await api.query('select settings from search_alert_settings');
		expect(r.rows).toEqual([{ settings: SEARCH_ALERT_DEFAULTS }]);
		await api.query('BEGIN');
		try {
			expect((await sqlError(api, `update search_alert_settings set settings = '{}'::jsonb`)).code).toBe('42501');
		} finally {
			await api.query('ROLLBACK');
		}
		await admin.query('BEGIN');
		try {
			await admin.query(`update search_alert_settings set settings = jsonb_set(settings, '{monthlyCap}', '6')`);
		} finally {
			await admin.query('ROLLBACK');
		}
	});

	it('assistance : le back-office cherche une demande par numéro et lit les chiffres agrégés par des fonctions dédiées ; l’API ne peut pas les appeler', async () => {
		const phone = mobile();
		const id = await insertRequest('active', phone);
		const found = await admin.query('select id, status from admin_search_requests_by_phone($1)', [phone]);
		expect(found.rows).toEqual([{ id, status: 'active' }]);
		const stats = await admin.query(`select * from admin_search_stats(date_trunc('month', now())::date)`);
		expect(Object.keys(stats.rows[0])).not.toContain('phone');
		expect(Number(stats.rows[0].active)).toBeGreaterThan(0);
		await api.query('BEGIN');
		try {
			expect((await sqlError(api, 'select * from admin_search_requests_by_phone($1)', [phone])).code).toBe('42501');
		} finally {
			await api.query('ROLLBACK');
		}
	});

	it('codes SMS : motifs search_request (lié à sa demande) et find_requests', async () => {
		const request = await insertRequest('pending_verification');
		await owner.query('BEGIN');
		try {
			await owner.query(
				`insert into otp_codes (id, phone, purpose, search_request_id, code_hash, expires_at) values ($1, $2, 'search_request', $3, '\\x00', now() + interval '10 minutes')`,
				[newId(), mobile(), request]
			);
			await owner.query(
				`insert into otp_codes (id, phone, purpose, code_hash, expires_at) values ($1, $2, 'find_requests', '\\x00', now() + interval '10 minutes')`,
				[newId(), mobile()]
			);
			const e = await sqlError(
				owner,
				`insert into otp_codes (id, phone, purpose, code_hash, expires_at) values ($1, $2, 'search_request', '\\x00', now() + interval '10 minutes')`,
				[newId(), mobile()]
			);
			expect(e.code).toBe('23514');
		} finally {
			await owner.query('ROLLBACK');
		}
	});

	it('prospect « Ça m’intéresse » : source search_alert acceptée, même liste que packages/shared', async () => {
		expect(LEAD_SOURCES).toContain('search_alert');
		await inContext(api, { organizationId: a.id }, async () => {
			await api.query(
				`insert into leads (id, organization_id, listing_id, source, name, phone, message, status) values ($1, $2, $3, 'search_alert', 'Awa', $4, 'Recherche : 2 ch.', 'new')`,
				[newId(), a.id, listingA, mobile()]
			);
		});
	});

	it('interrupteurs du lot au catalogue : ouverts au lancement, hors formules', async () => {
		const r = await owner.query(
			`select key, global_mode, plan_bound from features where key in ('listings.search_alerts', 'leads.client_searches') order by key`
		);
		expect(r.rows).toEqual([
			{ key: 'leads.client_searches', global_mode: 'enabled', plan_bound: false },
			{ key: 'listings.search_alerts', global_mode: 'enabled', plan_bound: false }
		]);
	});
});
