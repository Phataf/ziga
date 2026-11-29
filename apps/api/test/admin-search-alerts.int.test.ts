/**
 * Lot 12 bis, étape 3c : back-office des demandes de recherche (D31). Écrit avant les routes (rouge).
 * - Réglages (tolérances, plafonds, heures de silence, délais, conservation, prix d'un SMS) : lus par tout le
 *   back-office, modifiés par l'administrateur général seul, motif exigé, journal avec avant et après.
 * - Chiffres du mois, sans aucune donnée personnelle.
 * - Assistance (administrateur général et assistance) : demandes d'un numéro, arrêt, renvoi du lien ; motif exigé et
 *   journalisé, jamais le numéro en entier. Connexion `app_admin`, par les seules fonctions dédiées (migration 0032).
 */
import { createHash, randomBytes } from 'node:crypto';
import { newId } from '@ziga/shared/ids';
import { SEARCH_ALERT_DEFAULTS } from '@ziga/shared/search-match';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SearchRequestsService } from '../src/modules/listings/search-requests/search-requests.service.js';
import { newPhone, signedUp, startApp, type Client, type TestApp } from './http.js';
import { apiSql, sqlError } from './orgs.js';

let t: TestApp;
const owner = new pg.Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
type Staff = { client: Client; userId: string };
const staff = {} as Record<'super_admin' | 'support' | 'sales' | 'finance' | 'none', Staff>;

async function platformUser(role: keyof typeof staff): Promise<Staff> {
	const { client } = await signedUp(t);
	const userId = ((await client.call('GET', '/me')).body as { id: string }).id;
	if (role !== 'none') await owner.query(`update users set platform_role = $2 where id = $1`, [userId, role]);
	return { client, userId };
}

const hash = (token: string) => createHash('sha256').update(token).digest();

async function activeRequest(phone = newPhone()): Promise<{ id: string; phone: string; token: string }> {
	const id = newId();
	const criteria = {
		operation: 'rent',
		places: [{ communeId: 'ouagadougou', neighborhoodId: null }],
		types: [],
		bedroomsMin: null,
		budgetMax: 150_000,
		furnished: 'any',
		moveInBy: null
	};
	await owner.query(
		`insert into search_requests (id, status, criteria, operation, commune_ids, budget_max, name, phone)
		 values ($1, 'pending_verification', $2::jsonb, 'rent', '{ouagadougou}', 150000, 'Salif Ouédraogo', $3)`,
		[id, JSON.stringify(criteria), phone]
	);
	await owner.query(
		`update search_requests set status = 'active', verified_at = now(), consent_version = 1, last_confirmed_at = now() where id = $1`,
		[id]
	);
	const token = randomBytes(12).toString('base64url');
	await owner.query(`insert into search_request_tokens (id, search_request_id, token_hash) values ($1, $2, $3)`, [
		newId(),
		id,
		hash(token)
	]);
	return { id, phone, token };
}

const audit = async (action: string) =>
	(
		await owner.query<{ object_id: string | null; before: unknown; after: Record<string, unknown> | null; origin: string }>(
			`select object_id, before, after, origin from audit_log where action = $1 order by occurred_at desc, id desc limit 1`,
			[action]
		)
	).rows[0];

beforeAll(async () => {
	t = await startApp();
	await owner.connect();
	for (const role of ['super_admin', 'support', 'sales', 'finance', 'none'] as const) staff[role] = await platformUser(role);
});

afterAll(async () => {
	await owner.query(`update search_alert_settings set settings = $1::jsonb`, [JSON.stringify(SEARCH_ALERT_DEFAULTS)]);
	await owner.end();
	await t?.close();
});

describe('réglages', () => {
	it('lus par le back-office, modifiés par l’administrateur général seul, motif exigé, journal avant et après', async () => {
		const read = await staff.finance.client.call<{ settings: typeof SEARCH_ALERT_DEFAULTS }>('GET', '/admin/search-alerts/settings');
		expect(read.status).toBe(200);
		expect(read.body.settings).toEqual(SEARCH_ALERT_DEFAULTS);
		expect((await staff.none.client.call('GET', '/admin/search-alerts/settings')).status).toBe(403);

		const next = { ...SEARCH_ALERT_DEFAULTS, monthlyCap: 6, smsPriceFcfa: 30 };
		expect((await staff.support.client.call('PUT', '/admin/search-alerts/settings', { settings: next, reason: 'Essai' })).status).toBe(403);
		expect((await staff.super_admin.client.call('PUT', '/admin/search-alerts/settings', { settings: next })).status).toBe(400);
		expect(
			(
				await staff.super_admin.client.call('PUT', '/admin/search-alerts/settings', {
					settings: { ...next, quietStartHour: 25 },
					reason: 'Heure impossible'
				})
			).status
		).toBe(400);
		const saved = await staff.super_admin.client.call('PUT', '/admin/search-alerts/settings', {
			settings: next,
			reason: 'Prix des SMS confirmé par le prestataire'
		});
		expect(saved.status, JSON.stringify(saved.body)).toBe(200);
		expect((await owner.query(`select settings, updated_by from search_alert_settings`)).rows[0]).toEqual({
			settings: next,
			updated_by: staff.super_admin.userId
		});
		const row = await audit('search_alerts.settings_update');
		expect(row).toMatchObject({
			origin: 'admin',
			before: { monthlyCap: 8, smsPriceFcfa: 25 },
			after: { monthlyCap: 6, smsPriceFcfa: 30, reason: 'Prix des SMS confirmé par le prestataire' }
		});
	});
});

describe('fonctions dédiées (migration 0033)', () => {
	it('l’API (app_api) ne lit ni ne modifie les réglages par les fonctions du back-office', async () => {
		const api = await apiSql();
		await api.query('BEGIN');
		try {
			expect((await sqlError(api, 'select * from admin_search_alert_settings()')).code).toBe('42501');
			expect((await sqlError(api, `select admin_update_search_alert_settings('{}'::jsonb, null)`)).code).toBe('42501');
		} finally {
			await api.query('ROLLBACK');
			await api.end();
		}
	});
});

describe('chiffres du mois', () => {
	it('agrégés, sans donnée personnelle ; tout le back-office les lit', async () => {
		const r = await activeRequest();
		const month = new Date().toISOString().slice(0, 7);
		const stats = await staff.finance.client.call<Record<string, number>>('GET', `/admin/search-alerts/stats?month=${month}`);
		expect(stats.status).toBe(200);
		for (const key of [
			'pending',
			'active',
			'paused',
			'stopped',
			'anonymized',
			'messages',
			'sms',
			'push',
			'costFcfa',
			'matchesSent',
			'interested'
		])
			expect(typeof stats.body[key], key).toBe('number');
		expect(stats.body.active).toBeGreaterThanOrEqual(1);
		expect(JSON.stringify(stats.body)).not.toContain(r.phone);
		expect((await staff.finance.client.call('GET', '/admin/search-alerts/stats?month=novembre')).status).toBe(400);
		expect((await staff.none.client.call('GET', `/admin/search-alerts/stats?month=${month}`)).status).toBe(403);
	});
});

describe('assistance', () => {
	it('demandes d’un numéro : motif exigé, journal sans le numéro en entier ; le commercial n’y a pas accès', async () => {
		const r = await activeRequest();
		expect(
			(await staff.sales.client.call('POST', '/admin/search-alerts/lookup', { phone: r.phone, reason: 'Appel du visiteur' })).status
		).toBe(403);
		expect((await staff.support.client.call('POST', '/admin/search-alerts/lookup', { phone: r.phone })).status).toBe(400);
		const found = await staff.support.client.call<{ requests: { id: string; status: string; messagesSent: number }[] }>(
			'POST',
			'/admin/search-alerts/lookup',
			{ phone: r.phone, reason: 'Appel du visiteur : ne reçoit plus rien' }
		);
		expect(found.status, JSON.stringify(found.body)).toBe(200);
		expect(found.body.requests).toEqual([expect.objectContaining({ id: r.id, status: 'active', messagesSent: 0 })]);
		expect(JSON.stringify(found.body)).not.toContain('Salif');
		const row = await audit('search_request.support_lookup');
		expect(row!.after).toMatchObject({ reason: 'Appel du visiteur : ne reçoit plus rien', found: 1 });
		expect(JSON.stringify(row)).not.toContain(r.phone);
	});

	it('arrêt et renvoi du lien : motif journalisé ; le nouveau lien marche, l’ancien est révoqué', async () => {
		const service = t.app.get(SearchRequestsService);
		const r = await activeRequest();
		const resent = await staff.support.client.call('POST', `/admin/search-alerts/requests/${r.id}/resend-link`, {
			reason: 'Le visiteur a perdu son lien'
		});
		expect(resent.status, JSON.stringify(resent.body)).toBe(204);
		const sms = t.sms.messages.filter((m) => m.to === r.phone).at(-1)!;
		expect(sms.text).toMatch(
			/^Ziga : voici votre lien pour suivre vos demandes de logement : http:\/\/localhost:5173\/d\/[A-Za-z0-9_-]{16}$/
		);
		const token = sms.text.match(/\/d\/([A-Za-z0-9_-]{16})$/)![1]!;
		expect(await service.get(token)).toMatchObject({ id: r.id });
		expect(await service.get(r.token)).toEqual({ revoked: true });
		expect(await audit('search_request.support_link')).toMatchObject({
			object_id: r.id,
			after: { reason: 'Le visiteur a perdu son lien' }
		});

		expect((await staff.support.client.call('POST', `/admin/search-alerts/requests/${r.id}/stop`, {})).status).toBe(400);
		const stopped = await staff.support.client.call('POST', `/admin/search-alerts/requests/${r.id}/stop`, {
			reason: 'Le visiteur demande l’arrêt par téléphone'
		});
		expect(stopped.status).toBe(204);
		expect((await owner.query(`select status from search_requests where id = $1`, [r.id])).rows[0].status).toBe('stopped');
		expect(await audit('search_request.support_stop')).toMatchObject({ object_id: r.id });
		// Demande arrêtée : plus de lien à renvoyer.
		expect(
			(await staff.support.client.call('POST', `/admin/search-alerts/requests/${r.id}/resend-link`, { reason: 'Nouvel essai' })).status
		).toBe(404);
	});
});
