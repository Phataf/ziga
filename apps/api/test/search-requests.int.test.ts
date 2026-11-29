/**
 * Lot 12 bis, étape 3a : demandes de recherche de la vitrine (D31), par l'API, sans compte. Écrit avant le service (rouge).
 * - Création : critères, mobile +226 (réponse 2), consentement exigé, champ piège et envoi trop rapide (même réponse,
 *   rien de créé, aucun SMS), code SMS ; plafond global de codes par heure (réponse 1), alerte dans les journaux.
 * - Confirmation par le code : lien personnel (jeton stocké haché), annonces déjà en ligne affichées, jamais envoyées ;
 *   trois demandes actives ou en pause par numéro (réponse 6).
 * - Lien personnel : voir, modifier (vaut confirmation), pause, relance, « Je ne suis plus intéressé », « Arrêter tous
 *   mes messages » ; lire n'arrête jamais rien ; lien révoqué : ne montre plus rien, arrête encore (réponse 5).
 * - « Retrouver mes demandes » : numéro, code, nouveaux liens ; les anciens révoqués.
 * - « Ça m'intéresse » : prospect `search_alert` chez la seule organisation de l'annonce, une seule fois ; formulaire de
 *   contact fermé : pas de prospect, les moyens de contact de l'annonce. « Pas pour moi » : rien n'est transmis.
 * - Interrupteur `listings.search_alerts` coupé : aucune nouvelle demande ; consultation et arrêt possibles (règle 10).
 * - Compte : rattachement automatique au compte du même numéro vérifié ; « Mes demandes ».
 * - Cloisonnement (test « canari ») : aucune route GET d'une organisation ne renvoie une demande de la vitrine.
 */
import { createHash } from 'node:crypto';
import { newId } from '@ziga/shared/ids';
import type { SearchInterestResult, SearchRequestView } from '@ziga/shared/search-match';
import { Redis } from 'ioredis';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FEATURES_CACHE_KEY, FEATURES_CHANNEL } from '../src/modules/features/features.service.js';
import { newPhone, ORIGIN, signedUp, startApp, type TestApp } from './http.js';
import { insertShowcaseRow, publishedRentListing } from './listings.js';
import { createOrg, type Org } from './orgs.js';
import { insertOwnerRecord, migrationClient, seedIn } from './portals.js';

const INTERNAL_KEY = 'cle-interne-du-web-pour-les-tests-0123456789';
let t: TestApp;
let owner: pg.Client;
let redis: Redis;
let a: Org;
let b: Org;
let ipCounter = 10;
const visitor = () => `198.51.100.${ipCounter++ % 250}`;

const criteria = (over: Record<string, unknown> = {}) => ({
	operation: 'rent',
	places: [{ communeId: 'ouagadougou', neighborhoodId: null }],
	types: [],
	bedroomsMin: null,
	budgetMax: 200_000,
	furnished: 'any',
	moveInBy: null,
	...over
});

async function pub<T = Record<string, unknown>>(method: string, path: string, body?: unknown, ip = visitor()) {
	const r = await fetch(`${t.url}/public/search-requests${path}`, {
		method,
		headers: { 'content-type': 'application/json', 'x-ziga-client-ip': ip, 'x-ziga-internal-key': INTERNAL_KEY },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	const text = await r.text();
	return { status: r.status, body: (text ? JSON.parse(text) : null) as T };
}

/** Jeton du formulaire daté de 10 secondes plus tôt (le délai minimal est vérifié à part). */
async function formToken(ageMs = 10_000): Promise<string> {
	const service = t.app.get((await import('../src/modules/listings/search-requests/search-requests.service.js')).SearchRequestsService);
	return service.formTokens.issue('search-request', Date.now() - ageMs);
}

async function create(phone = newPhone(), over: Record<string, unknown> = {}) {
	return pub<{ id: string }>('POST', '', {
		criteria: criteria(),
		name: 'Canari Ouédraogo',
		phone,
		consent: true,
		website: '',
		token: await formToken(),
		...over
	});
}

const lastCode = (phone: string) => t.sms.lastCode(phone)!;

/** Demande confirmée : identifiant, lien personnel, numéro. */
async function confirmed(phone = newPhone()): Promise<{ id: string; token: string; phone: string; view: SearchRequestView }> {
	const c = await create(phone);
	expect(c.status, JSON.stringify(c.body)).toBe(202);
	const v = await pub<{ token: string; request: SearchRequestView }>('POST', `/${c.body.id}/verify`, { code: lastCode(phone) });
	expect(v.status, JSON.stringify(v.body)).toBe(200);
	return { id: c.body.id, token: v.body.token, phone, view: v.body.request };
}

async function setFeature(key: string, mode: 'enabled' | 'disabled'): Promise<void> {
	await owner.query(`update features set global_mode = $2 where key = $1`, [key, mode]);
	await redis.del(FEATURES_CACHE_KEY);
	await redis.publish(FEATURES_CHANNEL, String(Date.now()));
}

beforeAll(async () => {
	t = await startApp({ CDN_PURGER: 'memory', SHOWCASE_INTERNAL_KEY: INTERNAL_KEY });
	owner = await migrationClient();
	redis = new Redis(process.env.REDIS_URL!, { lazyConnect: false });
	a = await createOrg(t, 'agency', 'Agence A (demandes)');
	b = await createOrg(t, 'agency', 'Agence B (demandes)');
	// Une annonce en ligne dans chaque organisation : une demande de la vitrine correspond aux deux.
	for (const org of [a, b]) {
		const ownerRecord = await seedIn(owner, org.id, (c) => insertOwnerRecord(c, org.id, 'Mariam Zongo', '+22670900003'));
		const l = (await seedIn(owner, org.id, (c) => publishedRentListing(c, org.id, org.director.userId, ownerRecord))).listing;
		await seedIn(owner, org.id, (c) => insertShowcaseRow(c, org.id, l, true));
	}
	await redis.del('ziga:auth:search-codes:global');
});

afterAll(async () => {
	await setFeature('listings.search_alerts', 'enabled');
	await Promise.all([owner?.end(), redis?.quit()]);
	await t?.close();
});

describe('création et confirmation', () => {
	it('mobile +226 exigé, consentement exigé ; un code SMS part, et rien d’autre', async () => {
		expect((await create('+22625301234')).status).toBe(400);
		expect((await create('+33612345678')).status).toBe(400);
		const noConsent = await create(newPhone(), { consent: false });
		expect(noConsent.status).toBe(400);
		const phone = newPhone();
		const sent = t.sms.messages.length;
		const r = await create(phone);
		expect(r.status).toBe(202);
		const sms = t.sms.messages.slice(sent);
		expect(sms).toHaveLength(1);
		expect(sms[0]).toMatchObject({ to: phone });
		expect(sms[0]!.text).toMatch(/^Votre code Ziga : \d{6}\. Il confirme votre demande de recherche\./);
		const row = await owner.query(`select status, phone, name from search_requests where id = $1`, [r.body.id]);
		expect(row.rows).toEqual([{ status: 'pending_verification', phone, name: 'Canari Ouédraogo' }]);
	});

	it('champ piège ou envoi trop rapide : même réponse qu’une personne, rien de créé, aucun SMS', async () => {
		for (const over of [{ website: 'https://robot.example' }, { token: await formToken(500) }]) {
			const phone = newPhone();
			const sent = t.sms.messages.length;
			const r = await create(phone, over);
			expect(r.status).toBe(202);
			expect(t.sms.messages.length).toBe(sent);
			expect((await owner.query(`select count(*)::int as n from search_requests where phone = $1`, [phone])).rows[0].n).toBe(0);
		}
		expect((await create(newPhone(), { token: 'forgé.abc' })).status).toBe(400);
	});

	it('mauvais code refusé ; bon code : lien personnel, jeton stocké haché, annonces déjà en ligne affichées sans SMS', async () => {
		const phone = newPhone();
		const c = await create(phone);
		expect((await pub('POST', `/${c.body.id}/verify`, { code: '000000' })).status).toBe(400);
		const sent = t.sms.messages.length;
		const v = await pub<{ token: string; request: SearchRequestView }>('POST', `/${c.body.id}/verify`, { code: lastCode(phone) });
		expect(v.status).toBe(200);
		expect(v.body.token).toMatch(/^[A-Za-z0-9_-]{16}$/);
		expect(t.sms.messages.length).toBe(sent);
		expect(v.body.request.status).toBe('active');
		const shown = v.body.request.matches.map((m) => m.listing?.reference);
		expect(shown.length).toBeGreaterThanOrEqual(2);
		expect(v.body.request.matches.every((m) => m.state === 'shown')).toBe(true);
		const hash = createHash('sha256').update(v.body.token).digest();
		const tokens = await owner.query(`select token_hash from search_request_tokens where search_request_id = $1`, [c.body.id]);
		expect(tokens.rows).toHaveLength(1);
		expect(Buffer.compare(tokens.rows[0].token_hash, hash)).toBe(0);
		const columns = await owner.query(
			`select column_name from information_schema.columns where table_name = 'search_request_tokens' and column_name ilike '%token%'`
		);
		expect(columns.rows.map((r) => r.column_name)).toEqual(['token_hash']);
	});

	it('trois demandes actives ou en pause par numéro', async () => {
		const phone = newPhone();
		for (let i = 0; i < 3; i += 1) await confirmed(phone);
		const fourth = await create(phone);
		const v = await pub<{ code: string }>('POST', `/${fourth.body.id}/verify`, { code: lastCode(phone) });
		expect(v.status).toBe(409);
		expect(v.body.code).toBe('SEARCH_REQUEST_LIMIT');
	});

	it('plafond global de codes par heure : refus et alerte dans les journaux (réponse 1)', async () => {
		await owner.query(`update search_alert_settings set settings = jsonb_set(settings, '{searchCodesPerHour}', '2')`);
		await redis.del('ziga:auth:search-codes:global');
		try {
			expect((await create()).status).toBe(202);
			expect((await create()).status).toBe(202);
			const third = await create();
			expect(third.status).toBe(503);
			expect((third.body as unknown as { code: string }).code).toBe('SEARCH_CODES_SATURATED');
			expect(t.logs.some((l) => l.includes('"event":"search_codes_ceiling"'))).toBe(true);
		} finally {
			await owner.query(`update search_alert_settings set settings = jsonb_set(settings, '{searchCodesPerHour}', '200')`);
			await redis.del('ziga:auth:search-codes:global');
		}
	});
});

describe('lien personnel', () => {
	it('lire ne change rien ; modifier vaut confirmation ; pause, relance ; « Je ne suis plus intéressé »', async () => {
		const r = await confirmed();
		for (let i = 0; i < 3; i += 1) expect((await pub<SearchRequestView>('GET', `/t/${r.token}`)).body.status).toBe('active');
		await owner.query(`update search_requests set last_confirmed_at = now() - interval '80 days' where id = $1`, [r.id]);
		const upd = await pub<SearchRequestView>('PATCH', `/t/${r.token}`, { criteria: criteria({ budgetMax: 150_000 }) });
		expect(upd.status).toBe(200);
		expect(upd.body.criteria.budgetMax).toBe(150_000);
		const confirmedAt = await owner.query(
			`select last_confirmed_at > now() - interval '1 minute' as recent, budget_max from search_requests where id = $1`,
			[r.id]
		);
		expect(confirmedAt.rows).toEqual([{ recent: true, budget_max: '150000' }]);
		expect((await pub<SearchRequestView>('POST', `/t/${r.token}/pause`)).body.status).toBe('paused');
		expect((await pub<SearchRequestView>('POST', `/t/${r.token}/resume`)).body.status).toBe('active');
		expect((await pub<SearchRequestView>('POST', `/t/${r.token}/stop`)).body.status).toBe('stopped');
		expect((await pub('POST', `/t/${r.token}/resume`)).status).toBe(409);
	});

	it('« Arrêter tous mes messages » : toutes les demandes du numéro', async () => {
		const phone = newPhone();
		const first = await confirmed(phone);
		const second = await confirmed(phone);
		expect((await pub('POST', `/t/${first.token}/stop-all`)).status).toBe(200);
		const r = await owner.query(`select status from search_requests where id = any($1::uuid[]) order by created_at`, [
			[first.id, second.id]
		]);
		expect(r.rows).toEqual([{ status: 'stopped' }, { status: 'stopped' }]);
	});

	it('« Retrouver mes demandes » : nouveaux liens ; l’ancien ne montre plus rien mais arrête encore (réponse 5)', async () => {
		const r = await confirmed();
		const ask = await pub('POST', '/find', { phone: r.phone, website: '', token: await formToken() });
		expect(ask.status).toBe(202);
		expect(t.sms.messages.at(-1)!.text).toMatch(/Il sert à retrouver vos demandes de recherche/);
		const found = await pub<{ requests: { id: string; token: string }[] }>('POST', '/find/verify', {
			phone: r.phone,
			code: lastCode(r.phone)
		});
		expect(found.status).toBe(200);
		const fresh = found.body.requests.find((x) => x.id === r.id)!;
		expect(fresh.token).not.toBe(r.token);
		expect((await pub<{ revoked: boolean }>('GET', `/t/${r.token}`)).body).toEqual({ revoked: true });
		expect((await pub('PATCH', `/t/${r.token}`, { name: 'Autre' })).status).toBe(410);
		expect((await pub<SearchRequestView>('POST', `/t/${r.token}/stop`)).status).toBe(200);
		expect((await pub<SearchRequestView>('GET', `/t/${fresh.token}`)).body.status).toBe('stopped');
		// Numéro sans demande : même réponse, aucun code.
		const unknown = newPhone();
		const sent = t.sms.messages.length;
		expect((await pub('POST', '/find', { phone: unknown, website: '', token: await formToken() })).status).toBe(202);
		expect(t.sms.messages.length).toBe(sent);
	});
});

describe('« Ça m’intéresse » et « Pas pour moi »', () => {
	it('prospect search_alert chez la seule organisation de l’annonce, une seule fois ; rien chez l’autre', async () => {
		const r = await confirmed();
		const match = r.view.matches.find((m) => m.listing)!;
		const target = (await owner.query(`select listing_organization_id, listing_id from search_alert_matches where id = $1`, [match.id]))
			.rows[0];
		const other = target.listing_organization_id === a.id ? b : a;
		const res = await pub<SearchInterestResult>('POST', `/t/${r.token}/matches/${match.id}/interested`);
		expect(res.body).toEqual({ lead: 'created' });
		expect((await pub<SearchInterestResult>('POST', `/t/${r.token}/matches/${match.id}/interested`)).body).toEqual({ lead: 'created' });
		const leads = await owner.query(`select organization_id, source, phone, message from leads where phone = $1`, [r.phone]);
		expect(leads.rows).toHaveLength(1);
		expect(leads.rows[0]).toMatchObject({ organization_id: target.listing_organization_id, source: 'search_alert', phone: r.phone });
		expect(leads.rows[0].message).toMatch(/Demande de recherche/);
		const owners = (
			await owner.query(`select count(*)::int as n from leads where phone = $1 and organization_id = $2`, [r.phone, other.id])
		).rows[0].n;
		expect(owners).toBe(0);
	});

	it('« Pas pour moi » : retirée des messages, rien transmis', async () => {
		const r = await confirmed();
		const match = r.view.matches[0]!;
		expect((await pub<SearchRequestView>('POST', `/t/${r.token}/matches/${match.id}/dismiss`)).status).toBe(200);
		expect((await owner.query(`select state from search_alert_matches where id = $1`, [match.id])).rows).toEqual([{ state: 'dismissed' }]);
		expect((await owner.query(`select count(*)::int as n from leads where phone = $1`, [r.phone])).rows[0].n).toBe(0);
	});

	it('formulaire de contact fermé pour l’organisation : pas de prospect, les moyens de contact de l’annonce', async () => {
		const r = await confirmed();
		const match = r.view.matches.find((m) => m.listing)!;
		const org = (await owner.query(`select listing_organization_id from search_alert_matches where id = $1`, [match.id])).rows[0]
			.listing_organization_id;
		await owner.query(
			`insert into feature_overrides (id, feature_key, scope, organization_id, value, reason, created_by)
			 values ($1, 'leads.contact_form', 'organization', $2, false, 'Test du lot 12 bis', (select created_by from organizations where id = $2))`,
			[newId(), org]
		);
		await redis.del(FEATURES_CACHE_KEY);
		await redis.publish(FEATURES_CHANNEL, String(Date.now()));
		try {
			const res = await pub<SearchInterestResult>('POST', `/t/${r.token}/matches/${match.id}/interested`);
			expect(res.body).toMatchObject({ lead: 'unavailable', contact: { phone: '+22625300000' } });
			expect((await owner.query(`select count(*)::int as n from leads where phone = $1`, [r.phone])).rows[0].n).toBe(0);
		} finally {
			await owner.query(
				`update feature_overrides set revoked_at = now(), revoked_by = created_by where feature_key = 'leads.contact_form' and organization_id = $1 and revoked_at is null`,
				[org]
			);
			await redis.del(FEATURES_CACHE_KEY);
			await redis.publish(FEATURES_CHANNEL, String(Date.now()));
		}
	});
});

describe('interrupteur, compte et cloisonnement', () => {
	it('listings.search_alerts coupé : aucune nouvelle demande ; consultation et arrêt possibles (règle 10)', async () => {
		const r = await confirmed();
		await setFeature('listings.search_alerts', 'disabled');
		try {
			expect((await create()).status).toBe(403);
			expect((await pub<SearchRequestView>('GET', `/t/${r.token}`)).body.status).toBe('active');
			expect((await pub<SearchRequestView>('POST', `/t/${r.token}/stop`)).body.status).toBe('stopped');
		} finally {
			await setFeature('listings.search_alerts', 'enabled');
		}
	});

	it('compte du même numéro vérifié : demandes rattachées automatiquement et listées dans « Mes demandes »', async () => {
		const person = await signedUp(t);
		const r = await confirmed(person.phone);
		const mine = await person.client.call<{ id: string; status: string }[]>('GET', '/me/search-requests');
		expect(mine.status).toBe(200);
		expect(mine.body.map((x) => x.id)).toContain(r.id);
		expect((await owner.query(`select user_id is not null as linked from search_requests where id = $1`, [r.id])).rows).toEqual([
			{ linked: true }
		]);
	});

	it('canari : aucune route GET d’une organisation ne renvoie le nom ou le numéro d’un demandeur', async () => {
		// Une demande témoin, à elle seule : nom unique, numéro unique, aucun « Ça m'intéresse ».
		const marker = `Témoin ${newId().slice(-8)}`;
		const phone = newPhone();
		const c = await create(phone, { name: marker });
		expect(c.status).toBe(202);
		expect((await pub('POST', `/${c.body.id}/verify`, { code: lastCode(phone) })).status).toBe(200);
		const r = { phone };
		const router =
			(t.app.getHttpAdapter().getInstance() as { router?: { stack: unknown[] }; _router?: { stack: unknown[] } }).router ??
			(t.app.getHttpAdapter().getInstance() as { _router: { stack: unknown[] } })._router;
		const routes = (router.stack as { route?: { path: string; methods: Record<string, boolean> } }[])
			.filter((l) => l.route?.methods.get)
			.map((l) => l.route!.path)
			.filter((p) => !p.startsWith('/public/search-requests') && !p.startsWith('/admin') && !/[{*]/.test(p));
		expect(routes.length).toBeGreaterThan(40);
		for (const org of [a, b]) {
			for (const path of routes) {
				const concrete = path.replace(/:[A-Za-z]+/g, newId());
				// Texte brut : réponses JSON, exports CSV et fichiers (le modèle Excel est binaire, jamais JSON).
				const res = await fetch(`${t.url}${concrete}`, {
					headers: { authorization: `Bearer ${org.director.client.accessToken}`, 'x-organization-id': org.id, origin: ORIGIN }
				});
				const text = await res.text();
				expect(text, `${path} (${org.id})`).not.toContain(r.phone);
				expect(text, `${path} (${org.id})`).not.toContain(marker);
			}
		}
	});
});
