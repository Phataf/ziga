/**
 * Lot 12, étape 3b : vitrine publique et prospects, par l'API, avec le worker dans le même processus. Écrit avant les
 * routes (rouge).
 * - Recherche : annonces visibles seulement, filtres, pagination par curseur ; limite de débit.
 * - Annonce : champs publics, conditions d'entrée et total à réunir (Q7, Q16), aucune donnée privée dans la réponse
 *   (propriétaire, repère, point du bien en précision « quartier », locataire, documents) ; annonce suspendue : 410 avec
 *   l'organisation et la mention « Loué » ; jamais publiée : 404.
 * - Bailleur particulier : ni nom ni page ; son numéro seulement avec son accord (Q4).
 * - Vitrine fermée (`listings.public_showcase`) : 503 ; page d'agence par son adresse, ancienne comprise.
 * - Formulaire de contact : prospect chez l'organisation de l'annonce (règle 15), doublon sur 24 heures, champ piège,
 *   envoi trop rapide, jeton forgé, limites de débit (adresse IP transmise par le web avec sa clé, numéro),
 *   `leads.contact_form` coupée.
 * - Prospects : accès croisé, agent de terrain (les siens seulement, n'affecte pas), profil lecture refusé, prospect noté
 *   à la main, statuts, envoi depuis l'appareil.
 */
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { newId } from '@ziga/shared/ids';
import type { ShowcaseListingView, ShowcasePageView } from '@ziga/shared/listings';
import { Redis } from 'ioredis';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseConfig } from '../src/config/env.js';
import { FEATURES_CACHE_KEY, FEATURES_CHANNEL } from '../src/modules/features/features.service.js';
import { STORAGE, type StorageAdapter } from '../src/storage/storage.js';
import { WorkerModule } from '../src/worker.module.js';
import { startApp, type TestApp } from './http.js';
import { insertLease } from './leases.js';
import { call, env, published, rows, setPublication, until, visibility, world } from './listings-world.js';
import { addMember, createOrg, type Member, type Org } from './orgs.js';
import { insertOwnerRecord, migrationClient, seedIn } from './portals.js';

const INTERNAL_KEY = 'cle-interne-du-web-pour-les-tests-0123456789';
const config = parseConfig({ ...process.env, CDN_PURGER: 'memory', SHOWCASE_INTERNAL_KEY: INTERNAL_KEY });

let t: TestApp;
let worker: INestApplicationContext;
let owner: pg.Client;
let redis: Redis;
let a: Org;
let b: Org;
let landlord: Org;
let managerA: Member;
let viewerA: Member;
let agentA: Member;
let ownerA: string;
let ownerB: string;
let ownerL: string;
let ipCounter = 10;

/** Une adresse IP de visiteur nouvelle, transmise par le web avec sa clé : chaque test a ses propres limites. */
const visitor = () => `198.51.100.${ipCounter++}`;

async function pub<T = Record<string, unknown>>(method: string, path: string, body?: unknown, ip = visitor()) {
	const r = await fetch(`${t.url}/public/showcase${path}`, {
		method,
		headers: { 'content-type': 'application/json', 'x-ziga-client-ip': ip, 'x-ziga-internal-key': INTERNAL_KEY },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	const text = await r.text();
	return { status: r.status, body: (text ? JSON.parse(text) : null) as T, headers: r.headers };
}

const segmentOf = async (listingId: string) =>
	(await rows<{ path_segment: string }>(`select path_segment from showcase_listings where listing_id = $1`, [listingId]))[0]!.path_segment;
const referenceOf = async (listingId: string) =>
	(await rows<{ reference: string }>(`select reference from listings where id = $1`, [listingId]))[0]!.reference;

/** Envoi du formulaire tel qu'une personne le ferait : jeton de la page, attente de plus de 3 secondes simulée. */
async function contact(listingId: string, body: Record<string, unknown>, ip = visitor()) {
	const segment = await segmentOf(listingId);
	const page = await pub<ShowcaseListingView>('GET', `/listings/${segment}`);
	const [, sig] = page.body.contactForm!.token.split('.');
	// Jeton daté de 10 secondes plus tôt, signé comme l'API le signe (le délai minimal est vérifié par ailleurs).
	const tokens = (
		t.app.get((await import('../src/modules/listings/showcase.service.js')).ShowcaseService) as {
			tokens: { issue(r: string, n: number): string };
		}
	).tokens;
	const token = body.token ?? tokens.issue(page.body.reference, Date.now() - 10_000);
	expect(sig).toBeTruthy();
	return pub(
		'POST',
		`/listings/${page.body.reference}/leads`,
		{ name: 'Awa Ouédraogo', phone: '70 12 34 56', message: 'Je souhaite visiter.', website: '', ...body, token },
		ip
	);
}

async function setFeature(key: string, orgId: string | null, value: boolean | null) {
	await owner.query(
		`update feature_overrides set revoked_at = now(), revoked_by = created_by where feature_key = $1 and revoked_at is null and organization_id is not distinct from $2`,
		[key, orgId]
	);
	if (orgId && value !== null) {
		await owner.query(
			`insert into feature_overrides (id, feature_key, scope, organization_id, value, reason, created_by)
			 values ($1, $2, 'organization', $3, $4, 'Test du lot 12', (select created_by from organizations where id = $3))`,
			[newId(), key, orgId, value]
		);
	}
	await redis.del(FEATURES_CACHE_KEY);
	await redis.publish(FEATURES_CHANNEL, String(Date.now()));
}

beforeAll(async () => {
	t = await startApp({ CDN_PURGER: 'memory', SHOWCASE_INTERNAL_KEY: INTERNAL_KEY });
	worker = await NestFactory.createApplicationContext(WorkerModule.forRoot(config), { logger: false });
	await worker.init();
	owner = await migrationClient();
	redis = new Redis(config.REDIS_URL);
	Object.assign(env, { owner, storage: t.app.get<StorageAdapter>(STORAGE), redis });
	a = await createOrg(t, 'agency', 'Agence A (vitrine publique)');
	b = await createOrg(t, 'agency', 'Agence B (vitrine publique)');
	landlord = await createOrg(t, 'landlord', 'Salif Compaoré');
	managerA = await addMember(t, a, 'manager');
	viewerA = await addMember(t, a, 'viewer');
	agentA = await addMember(t, a, 'field_agent');
	ownerA = await seedIn(owner, a.id, (c) => insertOwnerRecord(c, a.id, 'Mariam Ouédraogo', '+22670112233'));
	ownerB = await seedIn(owner, b.id, (c) => insertOwnerRecord(c, b.id, 'Issa Kaboré', '+22670445566'));
	ownerL = (await rows<{ id: string }>(`select id from owners where organization_id = $1`, [landlord.id]))[0]!.id;
}, 60_000);

afterAll(async () => {
	redis?.disconnect();
	await worker?.close();
	await owner?.end();
	await t?.close();
});

describe('recherche', () => {
	it('annonces visibles seulement, la plus récente d’abord ; filtres ; curseur', async () => {
		const w1 = await world(a, ownerA);
		await owner.query(`update units set furnished = true, bedrooms = 3, rent = 120000 where id = $1`, [w1.unit]);
		const first = await published(managerA, w1);
		const second = await published(managerA, await world(a, ownerA));
		const internal = await (async () => {
			const w = await world(a, ownerA);
			const id = newId();
			await call(
				managerA,
				'POST',
				'/listings',
				{ id, operation: 'rent', unitId: w.unit, title: 'Annonce interne de A', price: 50_000, photoIds: w.photos },
				201
			);
			return id;
		})();
		const page = await pub<ShowcasePageView>('GET', '/listings?operation=rent');
		expect(page.status).toBe(200);
		const refs = page.body.items.map((i) => i.reference);
		expect(refs.indexOf(await referenceOf(second))).toBeLessThan(refs.indexOf(await referenceOf(first)));
		expect(refs).not.toContain(await referenceOf(internal));
		const furnished = await pub<ShowcasePageView>('GET', '/listings?operation=rent&meuble=1&chambres=3');
		expect(furnished.body.items.map((i) => i.reference)).toEqual([await referenceOf(first)]);
		const cheap = await pub<ShowcasePageView>('GET', '/listings?operation=rent&budget=60000&meuble=1');
		expect(cheap.body.items).toEqual([]);
		// Curseur : la page qui suit la plus récente ne la contient plus.
		const top = page.body.items[0]!;
		const cursor = Buffer.from(
			`${top.publishedAt}|${(await rows<{ id: string }>(`select id from listings where reference = $1`, [top.reference]))[0]!.id}`
		).toString('base64url');
		const nextPage = await pub<ShowcasePageView>('GET', `/listings?operation=rent&apres=${cursor}`);
		expect(nextPage.body.items.map((i) => i.reference)).not.toContain(top.reference);
		expect(nextPage.body.items.map((i) => i.reference)).toContain(refs[1]);
	});

	it('limite de débit par adresse IP', async () => {
		const ip = visitor();
		let last = 200;
		for (let i = 0; i < config.SHOWCASE_SEARCH_PER_MINUTE + 1; i += 1)
			last = (await pub('GET', '/listings?operation=sale', undefined, ip)).status;
		expect(last).toBe(429);
		expect((await pub('GET', '/listings?operation=sale')).status).toBe(200);
	});
});

describe('annonce publique', () => {
	it('champs publics, conditions d’entrée et total à réunir ; aucune donnée privée', async () => {
		const w = await world(a, ownerA);
		await owner.query(
			`update properties set address_hint = 'Derrière la pharmacie Wend-Kuuni', gps_lat = 12.41234, gps_lng = -1.51234, notes = 'Clé chez le gardien' where id = $1`,
			[w.property]
		);
		const id = await published(managerA, w);
		const r = await pub<ShowcaseListingView>('GET', `/listings/${await segmentOf(id)}`);
		expect(r.status).toBe(200);
		expect(r.body).toMatchObject({
			operation: 'rent',
			price: 75_000,
			charges: 5_000,
			depositAmount: 150_000,
			advanceMonths: 3,
			moveIn: { total: 390_000, firstMonthIncluded: false },
			organization: { type: 'agency', displayName: 'Agence A (vitrine publique)', phone: '+22625300000' }
		});
		expect(r.body.point.precision).toBe('neighborhood');
		expect(r.body.photos).toHaveLength(3);
		expect(r.body.contactForm?.token).toMatch(/^\d{13}\.[A-Za-z0-9_-]{43}$/);
		const json = JSON.stringify(r.body);
		for (const secret of [
			'Mariam',
			'Ouédraogo',
			'+22670112233',
			'pharmacie',
			'Wend-Kuuni',
			'gardien',
			'12.41234',
			'-1.51234',
			'Immeuble de test',
			ownerA,
			w.property,
			w.unit,
			w.mandate
		]) {
			expect(json, secret).not.toContain(secret);
		}
	});

	it('suspendue : 410 avec l’organisation et « Loué » ; jamais publiée : 404', async () => {
		const w = await world(a, ownerA);
		const id = await published(managerA, w);
		const segment = await segmentOf(id);
		await seedIn(owner, a.id, async (c) => {
			const tenant = newId();
			await c.query(`insert into tenants (id, organization_id, full_name, phone) values ($1, $2, 'Fatimata Sana', '+22670555011')`, [
				tenant,
				a.id
			]);
			await insertLease(c, a.id, w.unit, tenant);
		});
		await until(
			() => visibility(id),
			(v) => v.visibility === 'suspended',
			'suspension'
		);
		const gone = await until(
			() => pub<{ code: string; details: Record<string, unknown> }>('GET', `/listings/${segment}`),
			(r) => r.status === 410,
			'410'
		);
		expect(gone.body.code).toBe('LISTING_GONE');
		expect(gone.body.details).toMatchObject({
			status: 'gone',
			label: 'rented',
			operation: 'rent',
			organization: { displayName: 'Agence A (vitrine publique)' }
		});
		expect(JSON.stringify(gone.body)).not.toContain('Fatimata');
		const never = await world(a, ownerA);
		const internal = newId();
		await call(
			managerA,
			'POST',
			'/listings',
			{ id: internal, operation: 'rent', unitId: never.unit, title: 'Annonce jamais publiée', price: 1, photoIds: [] },
			201
		);
		expect((await pub('GET', `/listings/annonce-${(await referenceOf(internal)).toLowerCase()}`)).status).toBe(404);
		expect((await pub('GET', '/listings/pas-une-annonce')).status).toBe(404);
	});

	it('bailleur particulier : ni nom ni page ; son numéro seulement avec son accord', async () => {
		const w = await world(landlord, ownerL);
		const id = newId();
		await call(
			landlord.director,
			'POST',
			'/listings',
			{ id, operation: 'rent', unitId: w.unit, title: 'Chambre-salon à Saaba', price: 35_000, photoIds: w.photos },
			201
		);
		await call(landlord.director, 'POST', `/listings/${id}/publish`, { phoneVisible: false });
		await until(
			() => visibility(id),
			(v) => v.visibility === 'published',
			'mise en ligne'
		);
		const segment = await segmentOf(id);
		const hidden = await pub<ShowcaseListingView>('GET', `/listings/${segment}`);
		expect(hidden.body.organization).toEqual({
			type: 'landlord',
			displayName: null,
			publicSlug: null,
			verified: false,
			phone: null,
			logo: null
		});
		expect(JSON.stringify(hidden.body)).not.toContain('Salif');
		await call(landlord.director, 'PUT', '/organization/public-phone', { visible: true });
		const shown = await until(
			() => pub<ShowcaseListingView>('GET', `/listings/${segment}`),
			(r) => r.body.organization.phone !== null,
			'numéro affiché'
		);
		expect(shown.body.organization.phone).toBe('+22625300000');
	});
});

describe('vitrine fermée, page d’agence', () => {
	it('listings.public_showcase coupée : 503 partout, état fermé', async () => {
		await owner.query(`update features set global_mode = 'disabled' where key = 'listings.public_showcase'`);
		await redis.del(FEATURES_CACHE_KEY);
		await redis.publish(FEATURES_CHANNEL, String(Date.now()));
		try {
			await until(
				() => pub<{ open: boolean }>('GET', '/status'),
				(r) => r.body.open === false,
				'vitrine fermée'
			);
			expect((await pub<{ code: string }>('GET', '/listings?operation=rent')).body.code).toBe('SHOWCASE_CLOSED');
			expect((await pub('GET', '/listings?operation=rent')).status).toBe(503);
		} finally {
			await owner.query(`update features set global_mode = 'enabled' where key = 'listings.public_showcase'`);
			await redis.del(FEATURES_CACHE_KEY);
			await redis.publish(FEATURES_CHANNEL, String(Date.now()));
		}
		await until(
			() => pub<{ open: boolean }>('GET', '/status'),
			(r) => r.body.open === true,
			'vitrine rouverte'
		);
	});

	it('page d’agence par son adresse, l’ancienne menant à l’actuelle ; ses annonces seulement', async () => {
		await call(b.director, 'PUT', '/organization/public-page', { publicSlug: 'agence-b-ancienne', publicPresentation: null });
		await call(b.director, 'PUT', '/organization/public-page', { publicSlug: 'agence-b-vitrine', publicPresentation: 'Depuis 2015.' });
		const idB = await published(b.director, await world(b, ownerB));
		const page = await until(
			() =>
				pub<{ organization: { publicSlug: string; presentation: string }; listings: ShowcasePageView }>(
					'GET',
					'/organizations/agence-b-ancienne'
				),
			(r) => r.status === 200 && r.body.listings.items.length > 0,
			'page d’agence'
		);
		expect(page.body.organization).toMatchObject({ publicSlug: 'agence-b-vitrine', presentation: 'Depuis 2015.' });
		expect(page.body.listings.items.map((i) => i.reference)).toEqual([await referenceOf(idB)]);
		expect((await pub('GET', '/organizations/inconnue')).status).toBe(404);
	});
});

describe('formulaire de contact (règle 15)', () => {
	it('prospect chez l’organisation de l’annonce ; même numéro sous 24 heures : message ajouté', async () => {
		const id = await published(b.director, await world(b, ownerB));
		expect((await contact(id, {})).status).toBe(202);
		expect((await contact(id, { message: 'Disponible samedi ?' })).status).toBe(202);
		const leads = await rows<{
			organization_id: string;
			source: string;
			phone: string;
			message: string;
			status: string;
			created_by: string | null;
		}>(`select organization_id, source, phone, message, status, created_by from leads where listing_id = $1`, [id]);
		expect(leads).toEqual([
			{
				organization_id: b.id,
				source: 'form',
				phone: '+22670123456',
				message: 'Je souhaite visiter.\n\nDisponible samedi ?',
				status: 'new',
				created_by: null
			}
		]);
		const audit = await rows<{ action: string; after: Record<string, unknown> }>(
			`select action, after from audit_log where organization_id = $1 and object_type = 'lead' order by occurred_at, id`,
			[b.id]
		);
		expect(audit.map((r) => r.action)).toEqual(['lead.create', 'lead.message']);
		expect(JSON.stringify(audit)).not.toContain('+22670123456');
		// A ne voit jamais le prospect de B.
		expect((await managerA.call<unknown[]>('GET', '/leads')).body.some((l) => (l as { phone: string }).phone === '+22670123456')).toBe(
			false
		);
	});

	it('champ piège, envoi trop rapide : même réponse, rien de créé ; jeton forgé : refusé', async () => {
		const id = await published(b.director, await world(b, ownerB));
		expect((await contact(id, { phone: '+22671000001', website: 'http://spam.example' })).status).toBe(202);
		const segment = await segmentOf(id);
		const fresh = (await pub<ShowcaseListingView>('GET', `/listings/${segment}`)).body;
		expect(
			(
				await pub('POST', `/listings/${fresh.reference}/leads`, {
					name: 'Robot',
					phone: '+22671000002',
					website: '',
					token: fresh.contactForm!.token
				})
			).status
		).toBe(202);
		expect((await contact(id, { phone: '+22671000003', token: `${Date.now() - 10_000}.${'A'.repeat(43)}` })).body).toMatchObject({
			code: 'CONTACT_FORM_EXPIRED'
		});
		expect((await rows(`select 1 from leads where listing_id = $1`, [id])).length).toBe(0);
	});

	it('limites de débit : par adresse IP (transmise par le web avec sa clé), par numéro', async () => {
		const id = await published(b.director, await world(b, ownerB));
		const ip = visitor();
		const statuses: number[] = [];
		for (let i = 0; i < config.SHOWCASE_CONTACT_PER_IP + 1; i += 1)
			statuses.push((await contact(id, { phone: `+2267100${String(100 + i)}0` }, ip)).status);
		expect(statuses.at(-1)).toBe(429);
		expect(statuses.slice(0, -1).every((s) => s === 202)).toBe(true);
		const phone = '+22672000009';
		const byPhone: number[] = [];
		for (let i = 0; i < config.SHOWCASE_CONTACT_PER_PHONE + 1; i += 1) byPhone.push((await contact(id, { phone })).status);
		expect(byPhone.at(-1)).toBe(429);
		// Sans la clé du web, l'adresse transmise est ignorée : la limite porte sur la connexion.
		const forged = await fetch(`${t.url}/public/showcase/status`, { headers: { 'x-ziga-client-ip': '203.0.113.9' } });
		expect(forged.status).toBe(200);
	});

	it('leads.contact_form coupée pour l’organisation : pas de formulaire, envoi refusé', async () => {
		const id = await published(b.director, await world(b, ownerB));
		const segment = await segmentOf(id);
		const reference = await referenceOf(id);
		expect((await pub<ShowcaseListingView>('GET', `/listings/${segment}`)).body.contactForm).not.toBeNull();
		const tokens = (
			t.app.get((await import('../src/modules/listings/showcase.service.js')).ShowcaseService) as {
				tokens: { issue(r: string, n: number): string };
			}
		).tokens;
		const token = tokens.issue(reference, Date.now() - 10_000);
		await setFeature('leads.contact_form', b.id, false);
		try {
			await until(
				() => pub<ShowcaseListingView>('GET', `/listings/${segment}`),
				(r) => r.body.contactForm === null,
				'formulaire masqué'
			);
			const r = await pub<{ code: string }>('POST', `/listings/${reference}/leads`, {
				name: 'Awa',
				phone: '+22673000001',
				website: '',
				token
			});
			expect([r.status, r.body.code]).toEqual([403, 'FEATURE_DISABLED']);
			expect((await b.director.call<{ code: string }>('GET', '/leads')).body.code).toBe('FEATURE_DISABLED');
		} finally {
			await setFeature('leads.contact_form', b.id, null);
		}
	});
});

describe('prospects de l’organisation', () => {
	it('noté à la main, statuts, affectation ; agent de terrain : les siens seulement ; profil lecture refusé', async () => {
		const id = await published(managerA, await world(a, ownerA));
		const leadId = newId();
		await call(
			managerA,
			'POST',
			'/leads',
			{ id: leadId, listingId: id, source: 'whatsapp', name: 'Issa Kaboré', phone: '76 00 00 00' },
			201
		);
		expect(
			(await managerA.call('POST', '/leads', { id: newId(), listingId: id, source: 'form', name: 'Issa', phone: '76000000' })).status
		).toBe(400);
		expect((await viewerA.call('GET', '/leads')).status).toBe(403);
		expect((await call<unknown[]>(agentA, 'GET', '/leads')).length).toBe(0);
		expect((await agentA.call('GET', `/leads/${leadId}`)).status).toBe(404);
		await call(managerA, 'PATCH', `/leads/${leadId}`, { assignedMemberId: agentA.userId, status: 'contacted' });
		expect((await call<{ id: string }[]>(agentA, 'GET', '/leads')).map((l) => l.id)).toEqual([leadId]);
		expect((await agentA.call<{ code: string }>('PATCH', `/leads/${leadId}`, { assignedMemberId: null })).status).toBe(403);
		await call(agentA, 'PATCH', `/leads/${leadId}`, { status: 'visit_planned', notes: 'Visite samedi 10 h' });
		expect((await agentA.call<{ code: string }>('PATCH', `/leads/${leadId}`, { status: 'new' })).body.code).toBe('LEAD_TRANSITION');
		expect((await b.director.call('GET', `/leads/${leadId}`)).status).toBe(404);
	});

	it('envoi depuis l’appareil : création et modification ; colonne non prévue refusée', async () => {
		const id = await published(managerA, await world(a, ownerA));
		const leadId = newId();
		const k = () => `test-${newId()}`;
		const up = await managerA.client.call<{ results: { status: string; code?: string }[] }>('POST', '/sync/upload', {
			operations: [
				{
					key: k(),
					op: 'PUT',
					table: 'leads',
					id: leadId,
					data: { organization_id: a.id, listing_id: id, source: 'call', name: 'Rasmata', phone: '+22674000001', status: 'new' }
				},
				{ key: k(), op: 'PATCH', table: 'leads', id: leadId, organizationId: a.id, data: { status: 'contacted', notes: 'Rappeler lundi' } },
				{ key: k(), op: 'PATCH', table: 'leads', id: leadId, organizationId: a.id, data: { phone: '+22674000002' } }
			]
		});
		expect(up.body.results.map((r) => r.status)).toEqual(['applied', 'applied', 'rejected']);
		expect(up.body.results[2]!.code).toBe('FIELD_NOT_WRITABLE');
		expect((await rows(`select status, notes, phone, created_by from leads where id = $1`, [leadId]))[0]).toEqual({
			status: 'contacted',
			notes: 'Rappeler lundi',
			phone: '+22674000001',
			created_by: managerA.userId
		});
		const origin = await rows<{ origin: string }>(`select origin from audit_log where object_id = $1 order by occurred_at`, [leadId]);
		expect(origin.map((r) => r.origin)).toEqual(['sync', 'sync']);
		const viewer = await viewerA.client.call<{ results: { status: string; code?: string }[] }>('POST', '/sync/upload', {
			operations: [{ key: k(), op: 'PATCH', table: 'leads', id: leadId, organizationId: a.id, data: { status: 'no_follow_up' } }]
		});
		expect(viewer.body.results[0]).toMatchObject({ status: 'rejected', code: 'FORBIDDEN_ACTION' });
	});

	it('interrupteur listings.publication coupé : la vitrine ne montre plus les annonces de l’organisation', async () => {
		const id = await published(managerA, await world(a, ownerA));
		const segment = await segmentOf(id);
		await setPublication(a.id, false);
		try {
			await until(
				() => pub('GET', `/listings/${segment}`),
				(r) => r.status === 410,
				'annonce masquée'
			);
		} finally {
			await setPublication(a.id, null);
		}
		await until(
			() => pub('GET', `/listings/${segment}`),
			(r) => r.status === 200,
			'annonce revenue'
		);
	});
});
