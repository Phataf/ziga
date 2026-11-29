/**
 * Lot 12 bis, retouches de l'étape 4a (relecture du porteur). Écrit avant le code (rouge).
 * - `GET /public/search-requests/limits` : nombre de demandes par numéro et durée de la recherche, tirés des réglages
 *   du back-office (les textes de la vitrine ne les écrivent jamais en dur).
 * - Le jeton du lien personnel est une clé d'accès : une requête sur `/public/search-requests/t/<jeton>` ne l'écrit pas
 *   dans les journaux de l'API (chemin réécrit en `/t/***`).
 */
import { createHash, randomBytes } from 'node:crypto';
import { newId } from '@ziga/shared/ids';
import { SEARCH_ALERT_DEFAULTS } from '@ziga/shared/search-match';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newPhone, startApp, type TestApp } from './http.js';
import { migrationClient } from './portals.js';

const INTERNAL_KEY = 'cle-interne-du-web-pour-les-tests-0123456789';
let t: TestApp;
let owner: pg.Client;

const pub = async (path: string) => {
	const r = await fetch(`${t.url}/public/search-requests${path}`, {
		headers: { 'x-ziga-client-ip': '198.51.100.90', 'x-ziga-internal-key': INTERNAL_KEY }
	});
	return { status: r.status, body: (await r.json()) as Record<string, unknown> };
};

beforeAll(async () => {
	t = await startApp({ SHOWCASE_INTERNAL_KEY: INTERNAL_KEY });
	owner = await migrationClient();
});

afterAll(async () => {
	await owner.query(`update search_alert_settings set settings = $1::jsonb`, [JSON.stringify(SEARCH_ALERT_DEFAULTS)]);
	await owner?.end();
	await t?.close();
});

describe('limites des demandes', () => {
	it('tirées des réglages du back-office', async () => {
		expect((await pub('/limits')).body).toEqual({ maxRequestsPerPhone: 3, reconfirmAfterDays: 90 });
		await owner.query(
			`update search_alert_settings set settings = settings || '{"maxRequestsPerPhone": 5, "reconfirmAfterDays": 120}'::jsonb`
		);
		expect((await pub('/limits')).body).toEqual({ maxRequestsPerPhone: 5, reconfirmAfterDays: 120 });
	});
});

describe('journaux', () => {
	it('le jeton du lien personnel n’y est jamais écrit', async () => {
		const id = newId();
		await owner.query(
			`insert into search_requests (id, status, criteria, operation, commune_ids, budget_max, phone)
			 values ($1, 'pending_verification', $2::jsonb, 'rent', '{ouagadougou}', 100000, $3)`,
			[
				id,
				JSON.stringify({
					operation: 'rent',
					places: [{ communeId: 'ouagadougou', neighborhoodId: null }],
					types: [],
					bedroomsMin: null,
					budgetMax: 100_000,
					furnished: 'any',
					moveInBy: null
				}),
				newPhone()
			]
		);
		await owner.query(
			`update search_requests set status = 'active', verified_at = now(), consent_version = 1, last_confirmed_at = now() where id = $1`,
			[id]
		);
		const token = randomBytes(12).toString('base64url');
		await owner.query(`insert into search_request_tokens (id, search_request_id, token_hash) values ($1, $2, $3)`, [
			newId(),
			id,
			createHash('sha256').update(token).digest()
		]);
		const before = t.logs.length;
		expect((await pub(`/t/${token}`)).status).toBe(200);
		expect((await pub(`/t/${'Z'.repeat(16)}`)).status).toBe(404);
		const logged = t.logs.slice(before).join('\n');
		expect(logged).toContain('/public/search-requests/t/***');
		expect(logged).not.toContain(token);
		expect(logged).not.toContain('Z'.repeat(16));
	});
});
