/**
 * Annonces de test par l'API (lot 12, étapes 3a et 3b) : logement publiable (bien, unité, mandat, vraies variantes de
 * photos dans le stockage), création, publication et attente du worker. Le contexte (`env`) est posé par chaque fichier
 * de test dans son beforeAll.
 */
import { newId } from '@ziga/shared/ids';
import { Redis } from 'ioredis';
import pg from 'pg';
import sharp from 'sharp';
import { expect } from 'vitest';
import { FEATURES_CACHE_KEY, FEATURES_CHANNEL } from '../src/modules/features/features.service.js';
import { mediaVariantKey } from '../src/modules/properties/media-processing.js';
import type { StorageAdapter } from '../src/storage/storage.js';
import type { Member, Org } from './orgs.js';
import { seedIn } from './portals.js';
import { insertProperty, insertUnit } from './properties.js';

export const env: { owner: pg.Client; storage: StorageAdapter; redis: Redis } = {} as never;

export interface World {
	property: string;
	unit: string;
	mandate: string;
	photos: string[];
}

export async function call<T = Record<string, unknown>>(m: Member, method: string, path: string, body?: unknown, status = 200): Promise<T> {
	const r = await m.call<T>(method, path, body);
	expect(r.status, `${method} ${path} ${JSON.stringify(r.body)}`).toBe(status);
	return r.body;
}

export async function rows<T = Record<string, unknown>>(q: string, params: unknown[] = []): Promise<T[]> {
	return (await env.owner.query(q, params)).rows as T[];
}

export async function until<T>(read: () => Promise<T>, ok: (v: T) => boolean, what: string, timeout = 20_000): Promise<T> {
	const start = Date.now();
	for (;;) {
		const v = await read();
		if (ok(v)) return v;
		if (Date.now() - start > timeout) throw new Error(`Attente dépassée : ${what} (${JSON.stringify(v)})`);
		await new Promise((r) => setTimeout(r, 150));
	}
}

export const visibility = async (id: string) =>
	(
		await rows<{ visibility: string; suspension_reason: string | null }>(
			`select visibility, suspension_reason from listings where id = $1`,
			[id]
		)
	)[0]!;
export const showcase = async (id: string) =>
	(
		await rows<{ visible: boolean; path_segment: string; available_from: string | null; sale_occupied: boolean | null }>(
			`select visible, path_segment, available_from::text, sale_occupied from showcase_listings where listing_id = $1`,
			[id]
		)
	)[0] ?? null;

/** Une photo prête, avec sa vraie variante de 1600 px dans le stockage (l'image Open Graph en est tirée). */
export async function readyPhoto(c: pg.Client, orgId: string, propertyId: string, unitId: string | null): Promise<string> {
	const id = newId();
	const key = `k${newId().replace(/-/g, '')}`.slice(0, 30);
	const webp = await sharp({ create: { width: 1600, height: 1067, channels: 3, background: { r: 180, g: 90, b: 40 } } })
		.webp({ quality: 70 })
		.toBuffer();
	await env.storage.put(mediaVariantKey(key, 1600), webp, 'image/webp');
	await c.query(
		`insert into media (id, organization_id, property_id, unit_id, mime_type, byte_size, status, variants_key, width, height, processed_at)
		 values ($1, $2, $3, $4, 'image/jpeg', 350000, 'ready', $5, 1600, 1067, now())`,
		[id, orgId, propertyId, unitId, key]
	);
	return id;
}

/** Un logement publiable dans `org` : bien et unité actifs, mandat qui autorise la publication, trois photos. */
export async function world(
	org: Org,
	ownerId: string,
	options: { canPublish?: boolean; type?: string; photos?: number } = {}
): Promise<World> {
	return seedIn(env.owner, org.id, async (c) => {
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

export async function createListing(m: Member, w: World, extra: Record<string, unknown> = {}): Promise<string> {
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

export async function published(m: Member, w: World): Promise<string> {
	const id = await createListing(m, w);
	await call(m, 'POST', `/listings/${id}/publish`, {});
	await until(
		() => visibility(id),
		(v) => v.visibility === 'published',
		'mise en ligne'
	);
	return id;
}

export async function blockersOf(m: Member, id: string, body: unknown = {}): Promise<string[]> {
	const r = await m.call<{ code: string; details?: { blockers: string[] } }>('POST', `/listings/${id}/publish`, body);
	expect(r.status, JSON.stringify(r.body)).toBe(409);
	expect(r.body.code).toBe('PUBLICATION_BLOCKED');
	return r.body.details!.blockers;
}

export async function setPublication(orgId: string, enabled: boolean | null): Promise<void> {
	await env.owner.query(
		`update feature_overrides set revoked_at = now(), revoked_by = created_by where feature_key = 'listings.publication' and organization_id = $1 and revoked_at is null`,
		[orgId]
	);
	if (enabled !== null) {
		await env.owner.query(
			`insert into feature_overrides (id, feature_key, scope, organization_id, value, reason, created_by)
			 values ($1, 'listings.publication', 'organization', $2, $3, 'Test du lot 12', (select created_by from organizations where id = $2))`,
			[newId(), orgId, enabled]
		);
	}
	await env.redis.del(FEATURES_CACHE_KEY);
	await env.redis.publish(FEATURES_CHANNEL, String(Date.now()));
}
