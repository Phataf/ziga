/**
 * Lot 12, étape 3a : annonces côté organisation, par l'API, avec le worker dans le même processus (préparation,
 * réconciliation, purge du CDN avec la purge `memory`). Écrit avant le module (rouge).
 * - Publication refusée pour chaque condition manquante, avec le bon motif (règle 7, D14, D34).
 * - Publication : « en préparation », puis en ligne par le worker ; image Open Graph JPEG de 1200 × 630, légère ;
 *   ligne publique ; pages purgées ; journal.
 * - L'annonce suit l'unité : passage « à remettre en état », bail signé, mandat révoqué → suspendue, retirée de la
 *   vitrine, cache purgé ; unité en préavis publiable avec sa date de libération ; retrait au bout de 30 jours.
 * - Interrupteur `listings.publication` coupé pour une agence : ses annonces disparaissent, celles des autres restent ;
 *   rouvert, elles réapparaissent, sans changer d'état.
 * - Accès croisé ; rôles ; page publique de l'agence ; accord du bailleur pour son numéro.
 */
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { addDays, toIsoDate } from '@ziga/shared/dates';
import { newId } from '@ziga/shared/ids';
import { OG_IMAGE } from '@ziga/shared/listings';
import { Queue, QueueEvents } from 'bullmq';
import { Redis } from 'ioredis';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseConfig } from '../src/config/env.js';
import { LISTINGS_QUEUE, LISTINGS_SWEEP_JOB } from '../src/jobs/queues.js';
import { CDN_PURGER, MemoryCdnPurger } from '../src/modules/listings/cdn-purger.js';
import { FEATURES_CACHE_KEY, FEATURES_CHANNEL } from '../src/modules/features/features.service.js';
import { mediaVariantKey } from '../src/modules/properties/media-processing.js';
import { bullConnection } from '../src/redis/redis.module.js';
import { STORAGE, type StorageAdapter } from '../src/storage/storage.js';
import { WorkerModule } from '../src/worker.module.js';
import { startApp, type TestApp } from './http.js';
import { giveNotice } from './exit.js';
import { insertLease } from './leases.js';
import { addMember, createOrg, type Member, type Org } from './orgs.js';
import { insertOwnerRecord, migrationClient, seedIn } from './portals.js';
import { insertProperty, insertUnit } from './properties.js';

const config = parseConfig({ ...process.env, CDN_PURGER: 'memory' });
const WEB = (config.WEB_PUBLIC_URL ?? config.CORS_ORIGINS[0]!).replace(/\/$/, '');

let t: TestApp;
let worker: INestApplicationContext;
const startWorker = async () => {
	const w = await NestFactory.createApplicationContext(WorkerModule.forRoot(config), { logger: false });
	await w.init();
	return w;
};
let purger: MemoryCdnPurger;
let storage: StorageAdapter;
let owner: pg.Client;
let redis: Redis;
let queue: Queue;
let events: QueueEvents;
let a: Org;
let b: Org;
let landlord: Org;
let managerA: Member;
let viewerA: Member;
let agentA: Member;
let ownerA: string;
let ownerB: string;
let ownerL: string;

interface World {
	property: string;
	unit: string;
	mandate: string;
	photos: string[];
}

async function call<T = Record<string, unknown>>(m: Member, method: string, path: string, body?: unknown, status = 200): Promise<T> {
	const r = await m.call<T>(method, path, body);
	expect(r.status, `${method} ${path} ${JSON.stringify(r.body)}`).toBe(status);
	return r.body;
}

async function rows<T = Record<string, unknown>>(q: string, params: unknown[] = []): Promise<T[]> {
	return (await owner.query(q, params)).rows as T[];
}

async function until<T>(read: () => Promise<T>, ok: (v: T) => boolean, what: string, timeout = 20_000): Promise<T> {
	const start = Date.now();
	for (;;) {
		const v = await read();
		if (ok(v)) return v;
		if (Date.now() - start > timeout) throw new Error(`Attente dépassée : ${what} (${JSON.stringify(v)})`);
		await new Promise((r) => setTimeout(r, 150));
	}
}

const visibility = async (id: string) =>
	(
		await rows<{ visibility: string; suspension_reason: string | null }>(
			`select visibility, suspension_reason from listings where id = $1`,
			[id]
		)
	)[0]!;
const showcase = async (id: string) =>
	(
		await rows<{ visible: boolean; path_segment: string; available_from: string | null; sale_occupied: boolean | null }>(
			`select visible, path_segment, available_from::text, sale_occupied from showcase_listings where listing_id = $1`,
			[id]
		)
	)[0] ?? null;

/** Une photo prête, avec sa vraie variante de 1600 px dans le stockage (l'image Open Graph en est tirée). */
async function readyPhoto(c: pg.Client, orgId: string, propertyId: string, unitId: string | null): Promise<string> {
	const id = newId();
	const key = `k${newId().replace(/-/g, '')}`.slice(0, 30);
	const webp = await sharp({ create: { width: 1600, height: 1067, channels: 3, background: { r: 180, g: 90, b: 40 } } })
		.webp({ quality: 70 })
		.toBuffer();
	await storage.put(mediaVariantKey(key, 1600), webp, 'image/webp');
	await c.query(
		`insert into media (id, organization_id, property_id, unit_id, mime_type, byte_size, status, variants_key, width, height, processed_at)
		 values ($1, $2, $3, $4, 'image/jpeg', 350000, 'ready', $5, 1600, 1067, now())`,
		[id, orgId, propertyId, unitId, key]
	);
	return id;
}

/** Un logement publiable dans `org` : bien et unité actifs, mandat qui autorise la publication, trois photos. */
async function world(org: Org, ownerId: string, options: { canPublish?: boolean; type?: string; photos?: number } = {}): Promise<World> {
	return seedIn(owner, org.id, async (c) => {
		const property = await insertProperty(c, org.id, ownerId, { recordStatus: 'active' });
		if (options.type === 'sale') await c.query(`update properties set operation = 'both' where id = $1`, [property]);
		const unit = await insertUnit(c, org.id, property);
		await c.query(
			`update units set record_status = 'active', rent = 75000, charges = 5000, deposit_amount = 150000, advance_months = 3, bedrooms = 2 where id = $1`,
			[unit]
		);
		const mandate = newId();
		const landlordOrg = org.type === 'landlord';
		if (landlordOrg) {
			const m = await c.query(`select id from mandates where organization_id = $1 and type = 'self_managed'`, [org.id]);
			await c.query(
				`insert into mandate_scopes (id, organization_id, mandate_id, property_id) values ($1, $2, $3, $4) on conflict do nothing`,
				[newId(), org.id, m.rows[0].id, property]
			);
		} else {
			const sale = options.type === 'sale';
			await c.query(
				`insert into mandates (id, organization_id, owner_id, type, starts_on, commission_basis, commission_rate_bp, commission_amount, can_publish)
				 values ($1, $2, $3, $4, '2026-01-01', $5, $6, $7, $8)`,
				[
					mandate,
					org.id,
					ownerId,
					sale ? 'sale' : 'rental_management',
					sale ? 'fixed_per_operation' : 'percent_of_collected',
					sale ? null : 1000,
					sale ? 1_000_000 : null,
					options.canPublish ?? true
				]
			);
			await c.query(`insert into mandate_scopes (id, organization_id, mandate_id, property_id) values ($1, $2, $3, $4)`, [
				newId(),
				org.id,
				mandate,
				property
			]);
		}
		const photos: string[] = [];
		for (let i = 0; i < (options.photos ?? 3); i += 1) photos.push(await readyPhoto(c, org.id, property, i === 2 ? null : unit));
		return { property, unit, mandate, photos };
	});
}

async function createListing(m: Member, w: World, extra: Record<string, unknown> = {}): Promise<string> {
	const id = newId();
	await call(
		m,
		'POST',
		'/listings',
		{ id, operation: 'rent', unitId: w.unit, title: 'Appartement 2 chambres à Tampouy', price: 75_000, photoIds: w.photos, ...extra },
		201
	);
	return id;
}

async function published(m: Member, w: World): Promise<string> {
	const id = await createListing(m, w);
	await call(m, 'POST', `/listings/${id}/publish`, {});
	await until(
		() => visibility(id),
		(v) => v.visibility === 'published',
		'mise en ligne'
	);
	return id;
}

async function blockersOf(m: Member, id: string, body: unknown = {}): Promise<string[]> {
	const r = await m.call<{ code: string; details?: { blockers: string[] } }>('POST', `/listings/${id}/publish`, body);
	expect(r.status, JSON.stringify(r.body)).toBe(409);
	expect(r.body.code).toBe('PUBLICATION_BLOCKED');
	return r.body.details!.blockers;
}

async function setPublication(orgId: string, enabled: boolean | null): Promise<void> {
	await owner.query(
		`update feature_overrides set revoked_at = now(), revoked_by = created_by where feature_key = 'listings.publication' and organization_id = $1 and revoked_at is null`,
		[orgId]
	);
	if (enabled !== null) {
		await owner.query(
			`insert into feature_overrides (id, feature_key, scope, organization_id, value, reason, created_by)
			 values ($1, 'listings.publication', 'organization', $2, $3, 'Test du lot 12', (select created_by from organizations where id = $2))`,
			[newId(), orgId, enabled]
		);
	}
	await redis.del(FEATURES_CACHE_KEY);
	await redis.publish(FEATURES_CHANNEL, String(Date.now()));
}

beforeAll(async () => {
	t = await startApp({ CDN_PURGER: 'memory' });
	storage = t.app.get<StorageAdapter>(STORAGE);
	worker = await startWorker();
	purger = worker.get<MemoryCdnPurger>(CDN_PURGER, { strict: false });
	owner = await migrationClient();
	redis = new Redis(config.REDIS_URL);
	queue = new Queue(LISTINGS_QUEUE, { connection: bullConnection(config.REDIS_URL), prefix: 'ziga' });
	events = new QueueEvents(LISTINGS_QUEUE, { connection: bullConnection(config.REDIS_URL), prefix: 'ziga' });
	await events.waitUntilReady();
	a = await createOrg(t, 'agency', 'Agence A (vitrine)');
	b = await createOrg(t, 'agency', 'Agence B (vitrine)');
	landlord = await createOrg(t, 'landlord', 'Salif Compaoré');
	await owner.query(
		`update organizations set rccm = 'BF-OUA-2026-B-0112', ifu = '00012345Z', verification_status = 'verified', verified_at = now() where id = $1`,
		[a.id]
	);
	managerA = await addMember(t, a, 'manager');
	viewerA = await addMember(t, a, 'viewer');
	agentA = await addMember(t, a, 'field_agent');
	ownerA = await seedIn(owner, a.id, (c) => insertOwnerRecord(c, a.id, 'Mariam Ouédraogo', '+22670112233'));
	ownerB = await seedIn(owner, b.id, (c) => insertOwnerRecord(c, b.id, 'Issa Kaboré', '+22670445566'));
	ownerL = (await rows<{ id: string }>(`select id from owners where organization_id = $1`, [landlord.id]))[0]!.id;
}, 60_000);

afterAll(async () => {
	await queue?.obliterate({ force: true }).catch(() => undefined);
	await Promise.all([queue?.close(), events?.close()]);
	redis?.disconnect();
	await worker?.close();
	await owner?.end();
	await t?.close();
});

describe('publication refusée pour chaque condition manquante (règle 7, D14, D34)', () => {
	it('location : mandat sans autorisation, photos, prix, unité occupée, à remettre en état, caution', async () => {
		const noMandate = await world(a, ownerA, { canPublish: false });
		expect(await blockersOf(managerA, await createListing(managerA, noMandate))).toEqual(['NO_PUBLISHING_MANDATE']);

		const twoPhotos = await world(a, ownerA, { photos: 2 });
		expect(await blockersOf(managerA, await createListing(managerA, twoPhotos))).toEqual(['NOT_ENOUGH_PHOTOS']);

		const unpriced = await world(a, ownerA);
		expect(await blockersOf(managerA, await createListing(managerA, unpriced, { price: null }))).toEqual(['PRICE_MISSING']);

		const refurbish = await world(a, ownerA);
		await call(managerA, 'POST', `/units/${refurbish.unit}/technical-status`, {
			technicalStatus: 'to_refurbish',
			reason: 'Peinture à refaire'
		});
		expect(await blockersOf(managerA, await createListing(managerA, refurbish))).toEqual(['UNIT_NOT_READY']);

		const occupied = await world(a, ownerA);
		await seedIn(owner, a.id, async (c) => {
			const tenant = newId();
			await c.query(`insert into tenants (id, organization_id, full_name, phone) values ($1, $2, 'Awa Traoré', '+22670555001')`, [
				tenant,
				a.id
			]);
			await insertLease(c, a.id, occupied.unit, tenant);
		});
		expect(await blockersOf(managerA, await createListing(managerA, occupied))).toEqual(['UNIT_OCCUPIED']);

		const noDeposit = await world(a, ownerA);
		await owner.query(`update units set deposit_amount = null where id = $1`, [noDeposit.unit]);
		expect(await blockersOf(managerA, await createListing(managerA, noDeposit))).toEqual(['MOVE_IN_TERMS_MISSING']);
	});

	it('vente : réservée aux agences vérifiées, bien entier, mandat de vente', async () => {
		const saleB = await world(b, ownerB, { type: 'sale' });
		const idB = newId();
		await call(
			b.director,
			'POST',
			'/listings',
			{ id: idB, operation: 'sale', propertyId: saleB.property, title: 'Villa à vendre', price: 45_000_000, photoIds: saleB.photos },
			201
		);
		expect(await blockersOf(b.director, idB)).toEqual(['SALE_RESERVED_TO_VERIFIED_AGENCIES']);

		const saleL = await world(landlord, ownerL, { type: 'sale' });
		const idL = newId();
		await call(
			landlord.director,
			'POST',
			'/listings',
			{ id: idL, operation: 'sale', propertyId: saleL.property, title: 'Maison à vendre', price: 30_000_000, photoIds: saleL.photos },
			201
		);
		expect(await blockersOf(landlord.director, idL)).toEqual(['SALE_RESERVED_TO_VERIFIED_AGENCIES', 'NO_SALE_MANDATE']);

		const rentOnly = await world(a, ownerA);
		const idA = newId();
		await call(
			managerA,
			'POST',
			'/listings',
			{
				id: idA,
				operation: 'sale',
				propertyId: rentOnly.property,
				title: 'Immeuble à vendre',
				price: 90_000_000,
				photoIds: rentOnly.photos
			},
			201
		);
		expect(await blockersOf(managerA, idA)).toEqual(['NO_SALE_MANDATE', 'PROPERTY_NOT_FOR_SALE']);
	});

	it('interrupteur coupé : la route refuse (FEATURE_DISABLED) ; « ce qui manque » le dit', async () => {
		const w = await world(b, ownerB);
		const id = newId();
		await call(
			b.director,
			'POST',
			'/listings',
			{ id, operation: 'rent', unitId: w.unit, title: 'Studio de B', price: 50_000, photoIds: w.photos },
			201
		);
		await setPublication(b.id, false);
		try {
			await until(
				async () => (await b.director.call<{ code: string }>('POST', `/listings/${id}/publish`, {})).body.code,
				(code) => code === 'FEATURE_DISABLED',
				'interrupteur coupé'
			);
			expect((await call<{ blockers: string[] }>(b.director, 'GET', `/listings/${id}/check`)).blockers).toEqual(['PUBLICATION_DISABLED']);
		} finally {
			await setPublication(b.id, null);
		}
	});
});

describe('publication : préparation, image Open Graph, vitrine, purge', () => {
	it('en préparation puis en ligne ; image JPEG 1200 × 630 légère ; ligne publique ; pages purgées ; journal', async () => {
		const w = await world(a, ownerA);
		const id = await createListing(managerA, w);
		const requested = await call<{ visibility: string }>(managerA, 'POST', `/listings/${id}/publish`, {});
		expect(requested.visibility).toBe('pending_review');
		await until(
			() => visibility(id),
			(v) => v.visibility === 'published',
			'mise en ligne'
		);
		const view = await call<{ reference: string; ogImage: string; publishedAt: string }>(managerA, 'GET', `/listings/${id}`);
		expect(view.ogImage).toMatch(/^\/media\/og\/[A-Za-z0-9_-]{22,64}\.jpg$/);
		const image = await fetch(`${t.url}${view.ogImage}`);
		expect(image.status).toBe(200);
		expect(image.headers.get('content-type')).toBe('image/jpeg');
		expect(image.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
		const bytes = Buffer.from(await image.arrayBuffer());
		expect(bytes.length).toBeLessThanOrEqual(OG_IMAGE.maxBytes);
		const meta = await sharp(bytes).metadata();
		expect({ format: meta.format, width: meta.width, height: meta.height, exif: meta.exif }).toEqual({
			format: 'jpeg',
			width: 1200,
			height: 630,
			exif: undefined
		});
		const row = await showcase(id);
		expect(row).toMatchObject({ visible: true });
		expect(row!.path_segment).toBe(`appartement-2-chambres-a-tampouy-${view.reference.toLowerCase()}`);
		await until(
			async () => purger.all(),
			(all) => all.includes(`${WEB}/annonce/${row!.path_segment}`) && all.includes(`${WEB}/louer`) && all.includes(`${WEB}/`),
			'purge à la publication'
		);
		const audit = await rows<{ action: string; origin: string }>(
			`select action, origin from audit_log where object_id = $1 order by occurred_at, id`,
			[id]
		);
		expect(audit.map((r) => r.action)).toEqual(['listing.create', 'listing.publish_request', 'listing.published']);
		expect(audit.at(-1)!.origin).toBe('job');
	});

	it('unité en préavis : publiable, « Libre le » lendemain de la sortie', async () => {
		const w = await world(a, ownerA);
		const exitOn = addDays(toIsoDate(), 40);
		await seedIn(owner, a.id, async (c) => {
			const tenant = newId();
			await c.query(`insert into tenants (id, organization_id, full_name, phone) values ($1, $2, 'Ali Sawadogo', '+22670555002')`, [
				tenant,
				a.id
			]);
			const lease = await insertLease(c, a.id, w.unit, tenant);
			await giveNotice(c, a.id, lease, a.director.userId, { notifiedOn: toIsoDate(), exitOn });
		});
		const id = await published(managerA, w);
		expect((await showcase(id))!.available_from).toBe(addDays(exitOn, 1));
	});
});

describe('caution et avance à 0 (réponse du porteur)', () => {
	it('« Aucune caution » et « Pas d’avance » : publiable, conditions publiées à 0', async () => {
		const w = await world(a, ownerA);
		await owner.query(`update units set deposit_amount = 0, advance_months = 0 where id = $1`, [w.unit]);
		const id = await published(managerA, w);
		expect((await rows(`select deposit_amount, advance_months from showcase_listings where listing_id = $1`, [id]))[0]).toEqual({
			deposit_amount: '0',
			advance_months: 0
		});
	});
});

describe('l’annonce suit l’unité (D14) : suspendue, retirée de la vitrine, cache purgé', () => {
	it('passage « à remettre en état » : suspendue « Indisponible »', async () => {
		const w = await world(a, ownerA);
		const id = await published(managerA, w);
		const segment = (await showcase(id))!.path_segment;
		await call(managerA, 'POST', `/units/${w.unit}/technical-status`, { technicalStatus: 'to_refurbish', reason: 'Fin de bail, peinture' });
		expect(
			await until(
				() => visibility(id),
				(v) => v.visibility === 'suspended',
				'suspension'
			)
		).toEqual({
			visibility: 'suspended',
			suspension_reason: 'unit_unavailable'
		});
		expect(await showcase(id)).toBeNull();
		await until(
			async () => purger.purged.filter((urls) => urls.includes(`${WEB}/annonce/${segment}`)).length,
			(n) => n >= 2,
			'purge au retrait'
		);
		const audit = await rows<{ action: string; origin: string; actor_type: string }>(
			`select action, origin, actor_type from audit_log where object_id = $1 and action = 'listing.suspend'`,
			[id]
		);
		expect(audit).toEqual([{ action: 'listing.suspend', origin: 'job', actor_type: 'system' }]);
	});

	it('bail signé : suspendue « Loué »', async () => {
		const w = await world(a, ownerA);
		const id = await published(managerA, w);
		await seedIn(owner, a.id, async (c) => {
			const tenant = newId();
			await c.query(`insert into tenants (id, organization_id, full_name, phone) values ($1, $2, 'Fatimata Sana', '+22670555003')`, [
				tenant,
				a.id
			]);
			await insertLease(c, a.id, w.unit, tenant);
		});
		expect(
			await until(
				() => visibility(id),
				(v) => v.visibility === 'suspended',
				'suspension'
			)
		).toEqual({
			visibility: 'suspended',
			suspension_reason: 'unit_rented'
		});
		expect(await showcase(id)).toBeNull();
	});

	it('mandat révoqué : suspendue ; republication à la main seulement', async () => {
		const w = await world(a, ownerA);
		const id = await published(managerA, w);
		await call(a.director, 'POST', `/mandates/${w.mandate}/revoke`, { reason: 'Fin de la collaboration' });
		expect(
			(
				await until(
					() => visibility(id),
					(v) => v.visibility === 'suspended',
					'suspension'
				)
			).suspension_reason
		).toBe('mandate_ended');
		expect(await blockersOf(managerA, id)).toEqual(['NO_PUBLISHING_MANDATE']);
	});

	it('suspendue depuis 30 jours : retirée par la passe de nuit, jamais remise en ligne', async () => {
		const w = await world(a, ownerA);
		const id = await published(managerA, w);
		await call(managerA, 'POST', `/units/${w.unit}/technical-status`, { technicalStatus: 'under_works', reason: 'Toiture' });
		await until(
			() => visibility(id),
			(v) => v.visibility === 'suspended',
			'suspension'
		);
		const before = await queue.add(LISTINGS_SWEEP_JOB, { today: addDays(toIsoDate(), 29) });
		await before.waitUntilFinished(events, 30_000);
		expect((await visibility(id)).visibility).toBe('suspended');
		const after = await queue.add(LISTINGS_SWEEP_JOB, { today: addDays(toIsoDate(), 30) });
		await after.waitUntilFinished(events, 30_000);
		expect((await rows(`select visibility, archive_reason from listings where id = $1`, [id]))[0]).toEqual({
			visibility: 'archived',
			archive_reason: 'suspension_expired'
		});
	});

	it('retrait à la main : définitif, vitrine et cache suivent', async () => {
		const w = await world(a, ownerA);
		const id = await published(managerA, w);
		const segment = (await showcase(id))!.path_segment;
		await call(managerA, 'POST', `/listings/${id}/withdraw`, {});
		expect(await showcase(id)).toBeNull();
		await until(
			async () => purger.purged.filter((urls) => urls.includes(`${WEB}/annonce/${segment}`)).length,
			(n) => n >= 2,
			'purge au retrait'
		);
		expect((await managerA.call('POST', `/listings/${id}/publish`, {})).status).toBe(409);
	});
});

describe('interrupteur listings.publication coupé pour une agence', () => {
	it('ses annonces disparaissent de la vitrine, celles des autres restent ; rouvert, elles réapparaissent', async () => {
		const ofA = await published(managerA, await world(a, ownerA));
		const ofB = await published(b.director, await world(b, ownerB));
		await setPublication(a.id, false);
		try {
			await until(
				() => showcase(ofA),
				(r) => r?.visible === false,
				'masquée'
			);
			expect((await showcase(ofB))!.visible).toBe(true);
			expect((await visibility(ofA)).visibility).toBe('published');
		} finally {
			await setPublication(a.id, null);
		}
		await until(
			() => showcase(ofA),
			(r) => r?.visible === true,
			'réapparue'
		);
	});
});

describe('accès croisé et rôles', () => {
	it('A ne lit ni ne publie l’annonce de B', async () => {
		const w = await world(b, ownerB);
		const id = newId();
		await call(
			b.director,
			'POST',
			'/listings',
			{ id, operation: 'rent', unitId: w.unit, title: 'Studio de B', price: 50_000, photoIds: w.photos },
			201
		);
		expect((await managerA.call('GET', `/listings/${id}`)).status).toBe(404);
		expect((await managerA.call('POST', `/listings/${id}/publish`, {})).status).toBe(404);
		expect((await managerA.call('POST', `/listings/${id}/withdraw`, {})).status).toBe(404);
		expect((await managerA.call<unknown[]>('GET', '/listings')).body.some((l) => (l as { id: string }).id === id)).toBe(false);
		// Une annonce de A sur l'unité de B : introuvable.
		expect(
			(
				await managerA.call('POST', '/listings', {
					id: newId(),
					operation: 'rent',
					unitId: w.unit,
					title: 'Pirate',
					price: 1,
					photoIds: []
				})
			).status
		).toBe(404);
	});

	it('profil lecture et agent de terrain : aucune route des annonces', async () => {
		for (const m of [viewerA, agentA]) {
			expect((await m.call('GET', '/listings')).status).toBe(403);
			expect((await m.call('POST', '/listings', {})).status).toBe(403);
		}
	});
});

describe('page publique de l’agence et accord du bailleur (Q4, Q9)', () => {
	it('adresse : réservée refusée, prise refusée, ancienne gardée ; directeur seulement', async () => {
		expect((await a.director.call('PUT', '/organization/public-page', { publicSlug: 'admin', publicPresentation: null })).status).toBe(400);
		expect((await managerA.call('PUT', '/organization/public-page', { publicSlug: 'agence-a', publicPresentation: null })).status).toBe(
			403
		);
		const ok = await call<{ publicSlug: string }>(a.director, 'PUT', '/organization/public-page', {
			publicSlug: 'agence-a-vitrine',
			publicPresentation: 'Depuis 2010.'
		});
		expect(ok.publicSlug).toBe('agence-a-vitrine');
		const taken = await b.director.call<{ code: string }>('PUT', '/organization/public-page', {
			publicSlug: 'agence-a-vitrine',
			publicPresentation: null
		});
		expect([taken.status, taken.body.code]).toEqual([409, 'PUBLIC_SLUG_TAKEN']);
		expect(
			(
				await landlord.director.call<{ code: string }>('PUT', '/organization/public-page', {
					publicSlug: 'salif',
					publicPresentation: null
				})
			).status
		).toBe(403);
	});

	it('bailleur : accord pour son numéro donné à la publication, journalisé, modifiable', async () => {
		const w = await world(landlord, ownerL);
		const id = newId();
		await call(
			landlord.director,
			'POST',
			'/listings',
			{ id, operation: 'rent', unitId: w.unit, title: 'Chambre-salon à Saaba', price: 35_000, photoIds: w.photos },
			201
		);
		await call(landlord.director, 'POST', `/listings/${id}/publish`, { phoneVisible: true });
		expect((await rows(`select public_phone_visible from organizations where id = $1`, [landlord.id]))[0]).toEqual({
			public_phone_visible: true
		});
		await call(landlord.director, 'PUT', '/organization/public-phone', { visible: false });
		const audit = await rows<{ after: { publicPhoneVisible: boolean } }>(
			`select after from audit_log where organization_id = $1 and action = 'organization.public_phone' order by occurred_at, id`,
			[landlord.id]
		);
		expect(audit.map((r) => r.after.publicPhoneVisible)).toEqual([true, false]);
		expect((await a.director.call<{ code: string }>('PUT', '/organization/public-phone', { visible: true })).body.code).toBe(
			'PUBLIC_PHONE_LANDLORD_ONLY'
		);
	});
});

describe('file durable des changements : rien ne se perd quand le worker est arrêté', () => {
	it('bail signé pendant l’arrêt du worker : au redémarrage, l’annonce est suspendue et la page purgée', async () => {
		const w = await world(a, ownerA);
		const id = await published(managerA, w);
		const segment = (await showcase(id))!.path_segment;
		await worker.close();
		try {
			await seedIn(owner, a.id, async (c) => {
				const tenant = newId();
				await c.query(`insert into tenants (id, organization_id, full_name, phone) values ($1, $2, 'Rasmata Ilboudo', '+22670555021')`, [
					tenant,
					a.id
				]);
				await insertLease(c, a.id, w.unit, tenant);
			});
			// Changement écrit dans la même transaction que le bail ; personne ne le traite tant que le worker est arrêté.
			const pending = await rows<{ reason: string; unit_id: string | null }>(
				`select reason, unit_id from listing_changes where organization_id = $1 and processed_at is null and unit_id = $2`,
				[a.id, w.unit]
			);
			expect(pending).toEqual([{ reason: 'lease', unit_id: w.unit }]);
			await new Promise((r) => setTimeout(r, 1_500));
			expect((await visibility(id)).visibility).toBe('published');
		} finally {
			worker = await startWorker();
			purger = worker.get<MemoryCdnPurger>(CDN_PURGER, { strict: false });
		}
		expect(
			await until(
				() => visibility(id),
				(v) => v.visibility === 'suspended',
				'suspension au redémarrage'
			)
		).toEqual({
			visibility: 'suspended',
			suspension_reason: 'unit_rented'
		});
		expect(await showcase(id)).toBeNull();
		await until(
			async () => purger.all(),
			(all) => all.includes(`${WEB}/annonce/${segment}`),
			'purge au redémarrage'
		);
		// Ligne traitée : marquée, jamais supprimée.
		expect(
			(
				await rows<{ processed: boolean }>(
					`select processed_at is not null as processed from listing_changes where unit_id = $1 and reason = 'lease'`,
					[w.unit]
				)
			).map((r) => r.processed)
		).toEqual([true]);
	});
});
