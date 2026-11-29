/**
 * Lot 12 bis, étape 3c : recherches des clients d'une organisation (`client_searches`, D31) par l'API et par
 * l'appareil (POST /sync/upload). Écrit avant le service (rouge).
 * - Permissions : `client_search.read` (direction, gestion, agent de terrain, profil lecture) et `client_search.manage`
 *   (direction, gestion, agent de terrain) ; le profil lecture lit seulement (réponse du porteur).
 * - Agent de terrain : la recherche qu'il note lui est affectée ; il ne voit que les siennes ; il n'affecte personne.
 * - Interrupteur `leads.client_searches` sur chaque route et sur l'envoi depuis l'appareil.
 * - Accès croisé A/B (règle 1) : lire, modifier, référencer un prospect ou un agent de l'autre.
 * - Mention « Le client accepte d'être recontacté » datée, jamais dans le futur ; journal sans nom ni numéro.
 */
import { newId } from '@ziga/shared/ids';
import type { SyncOperationResult } from '@ziga/shared/sync';
import { Redis } from 'ioredis';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FEATURES_CACHE_KEY, FEATURES_CHANNEL } from '../src/modules/features/features.service.js';
import { startApp, type TestApp } from './http.js';
import { insertFormLead, insertShowcaseRow, publishedRentListing } from './listings.js';
import { addMember, createOrg, type Member, type Org } from './orgs.js';
import { insertOwnerRecord, migrationClient, seedIn } from './portals.js';

interface ClientSearch {
	id: string;
	status: string;
	name: string;
	phone: string | null;
	leadId: string | null;
	assignedMemberId: string | null;
	contactConsentAt: string | null;
	createdBy: string;
	criteria: { operation: string; budgetMax: number };
}

const criteria = (over: Record<string, unknown> = {}) => ({
	operation: 'rent',
	places: [{ communeId: 'ouagadougou', neighborhoodId: null }],
	types: [],
	bedroomsMin: 2,
	budgetMax: 100_000,
	furnished: 'any',
	moveInBy: null,
	...over
});

let t: TestApp;
let owner: pg.Client;
let redis: Redis;
let a: Org;
let b: Org;
let managerA: Member;
let agentA: Member;
let viewerA: Member;
let agentB: Member;
let leadA: string;
let leadB: string;

const body = (over: Record<string, unknown> = {}) => ({
	id: newId(),
	criteria: criteria(),
	name: 'Moussa Kaboré',
	phone: '76112233',
	leadId: null,
	assignedMemberId: null,
	contactConsentAt: null,
	...over
});

async function setFeature(key: string, orgId: string, value: boolean | null): Promise<void> {
	await owner.query(`delete from feature_overrides where feature_key = $1 and organization_id = $2`, [key, orgId]);
	if (value !== null) {
		await owner.query(
			`insert into feature_overrides (id, feature_key, scope, organization_id, value, reason, created_by)
			 values ($1, $2, 'organization', $3, $4, 'Test du lot 12 bis', (select created_by from organizations where id = $3))`,
			[newId(), key, orgId, value]
		);
	}
	await redis.del(FEATURES_CACHE_KEY);
	await redis.publish(FEATURES_CHANNEL, String(Date.now()));
}

async function upload(m: Member, operations: unknown[]): Promise<SyncOperationResult[]> {
	const r = await m.client.call<{ results: SyncOperationResult[] }>('POST', '/sync/upload', { operations });
	expect(r.status).toBe(200);
	return r.body.results;
}

beforeAll(async () => {
	t = await startApp();
	owner = await migrationClient();
	redis = new Redis(process.env.REDIS_URL!, { lazyConnect: false });
	a = await createOrg(t, 'agency', 'Agence A (recherches clients, API)');
	b = await createOrg(t, 'agency', 'Agence B (recherches clients, API)');
	managerA = await addMember(t, a, 'manager');
	agentA = await addMember(t, a, 'field_agent');
	viewerA = await addMember(t, a, 'viewer');
	agentB = await addMember(t, b, 'field_agent');
	for (const [org, set] of [
		[a, (v: string) => (leadA = v)],
		[b, (v: string) => (leadB = v)]
	] as const) {
		const ownerRecord = await seedIn(owner, org.id, (c) => insertOwnerRecord(c, org.id, 'Mariam Ouédraogo', '+22670112233'));
		const listing = (await seedIn(owner, org.id, (c) => publishedRentListing(c, org.id, org.director.userId, ownerRecord))).listing;
		set(
			await seedIn(owner, org.id, async (c) => {
				await insertShowcaseRow(c, org.id, listing, true);
				return insertFormLead(c, org.id, listing);
			})
		);
	}
}, 60_000);

afterAll(async () => {
	await Promise.all([owner?.end(), redis?.quit()]);
	await t?.close();
});

describe('par l’API', () => {
	it('la gestion note, lit et met à jour une recherche ; numéro en E.164 ; journal sans nom ni numéro', async () => {
		const input = body({ leadId: leadA });
		const created = await managerA.call<ClientSearch>('POST', '/client-searches', input);
		expect(created.status, JSON.stringify(created.body)).toBe(201);
		expect(created.body).toMatchObject({
			id: input.id,
			status: 'active',
			name: 'Moussa Kaboré',
			phone: '+22676112233',
			leadId: leadA,
			assignedMemberId: null,
			contactConsentAt: null,
			createdBy: managerA.userId,
			criteria: { operation: 'rent', budgetMax: 100_000 }
		});
		expect((await managerA.call<ClientSearch[]>('GET', '/client-searches')).body.map((s) => s.id)).toContain(input.id);
		expect((await managerA.call<ClientSearch>('GET', `/client-searches/${input.id}`)).body.id).toBe(input.id);

		const consentAt = new Date(Date.now() - 60_000).toISOString();
		const updated = await managerA.call<ClientSearch>('PATCH', `/client-searches/${input.id}`, {
			status: 'found',
			contactConsentAt: consentAt,
			assignedMemberId: agentA.userId
		});
		expect(updated.status, JSON.stringify(updated.body)).toBe(200);
		expect(updated.body).toMatchObject({ status: 'found', assignedMemberId: agentA.userId });
		expect(new Date(updated.body.contactConsentAt!).toISOString()).toBe(consentAt);

		const audit = (
			await owner.query(
				`select action, before, after from audit_log where object_id = $1 and object_type = 'client_search' order by occurred_at, id`,
				[input.id]
			)
		).rows;
		expect(audit.map((r) => r.action)).toEqual(['client_search.create', 'client_search.update']);
		const text = JSON.stringify(audit);
		expect(text).not.toContain('Moussa');
		expect(text).not.toContain('76112233');
	});

	it('mention de recontact jamais dans le futur ; statut fermé ; jamais supprimée', async () => {
		const input = body();
		expect((await managerA.call('POST', '/client-searches', input)).status).toBe(201);
		const future = new Date(Date.now() + 3_600_000).toISOString();
		expect((await managerA.call('PATCH', `/client-searches/${input.id}`, { contactConsentAt: future })).status).toBe(400);
		expect((await managerA.call('PATCH', `/client-searches/${input.id}`, { status: 'deleted' })).status).toBe(400);
		expect((await managerA.call('DELETE', `/client-searches/${input.id}`)).status).toBe(404);
	});

	it('agent de terrain : la recherche qu’il note lui est affectée, il ne voit que les siennes et n’affecte personne', async () => {
		const byManager = body();
		await managerA.call('POST', '/client-searches', byManager);
		const mine = body();
		const created = await agentA.call<ClientSearch>('POST', '/client-searches', mine);
		expect(created.status).toBe(201);
		expect(created.body.assignedMemberId).toBe(agentA.userId);
		const list = (await agentA.call<ClientSearch[]>('GET', '/client-searches')).body;
		expect(list.map((s) => s.id)).toContain(mine.id);
		expect(list.map((s) => s.id)).not.toContain(byManager.id);
		expect((await agentA.call('GET', `/client-searches/${byManager.id}`)).status).toBe(404);
		expect((await agentA.call('PATCH', `/client-searches/${byManager.id}`, { status: 'abandoned' })).status).toBe(404);
		expect((await agentA.call('PATCH', `/client-searches/${mine.id}`, { assignedMemberId: null })).status).toBe(403);
		expect((await agentA.call('PATCH', `/client-searches/${mine.id}`, { status: 'abandoned' })).status).toBe(200);
	});

	it('profil lecture : lit tout, ne note ni ne modifie rien', async () => {
		const input = body();
		await managerA.call('POST', '/client-searches', input);
		expect((await viewerA.call<ClientSearch[]>('GET', '/client-searches')).body.map((s) => s.id)).toContain(input.id);
		expect((await viewerA.call('POST', '/client-searches', body())).status).toBe(403);
		expect((await viewerA.call('PATCH', `/client-searches/${input.id}`, { status: 'found' })).status).toBe(403);
	});

	it('accès croisé : B ne lit ni ne modifie une recherche de A ; A ne référence ni un prospect ni un agent de B', async () => {
		const input = body();
		await managerA.call('POST', '/client-searches', input);
		expect((await b.director.call('GET', `/client-searches/${input.id}`)).status).toBe(404);
		expect((await b.director.call('PATCH', `/client-searches/${input.id}`, { status: 'found' })).status).toBe(404);
		expect((await b.director.call<ClientSearch[]>('GET', '/client-searches')).body.map((s) => s.id)).not.toContain(input.id);
		for (const over of [{ leadId: leadB }, { assignedMemberId: agentB.userId }]) {
			const r = await managerA.call('POST', '/client-searches', body(over));
			expect(r.status).toBeGreaterThanOrEqual(400);
			expect(r.status).toBeLessThan(500);
		}
	});

	it('interrupteur `leads.client_searches` coupé pour l’organisation : chaque route refusée', async () => {
		await setFeature('leads.client_searches', a.id, false);
		try {
			const r = await managerA.call<{ code: string }>('GET', '/client-searches');
			expect(r.status).toBe(403);
			expect(r.body.code).toBe('FEATURE_DISABLED');
			expect((await managerA.call('POST', '/client-searches', body())).status).toBe(403);
		} finally {
			await setFeature('leads.client_searches', a.id, null);
		}
	});
});

describe('depuis l’appareil (POST /sync/upload)', () => {
	const put = (id: string, over: Record<string, unknown> = {}) => ({
		key: `client-search-${id}`,
		op: 'PUT',
		table: 'client_searches',
		id,
		data: {
			organization_id: a.id,
			criteria: JSON.stringify(criteria()),
			operation: 'rent',
			name: 'Awa Sawadogo',
			phone: '+22670445566',
			lead_id: null,
			assigned_member_id: null,
			status: 'active',
			contact_consent_at: new Date(Date.now() - 120_000).toISOString(),
			...over
		}
	});

	it('création par l’agent de terrain (affectée à lui), rejeu sans doublon, modification ; colonnes protégées', async () => {
		const id = newId();
		expect((await upload(agentA, [put(id)]))[0]).toMatchObject({ status: 'applied', replayed: false });
		expect((await upload(agentA, [put(id)]))[0]).toMatchObject({ status: 'applied', replayed: true });
		const row = (
			await owner.query(`select assigned_member_id, created_by, status, contact_consent_at from client_searches where id = $1`, [id])
		).rows[0];
		expect(row).toMatchObject({ assigned_member_id: agentA.userId, created_by: agentA.userId, status: 'active' });
		expect(row.contact_consent_at).not.toBeNull();

		const patch = {
			key: `client-search-patch-${id}`,
			op: 'PATCH',
			table: 'client_searches',
			id,
			organizationId: a.id,
			data: { status: 'found' }
		};
		expect((await upload(agentA, [patch]))[0]).toMatchObject({ status: 'applied' });
		expect((await owner.query(`select status from client_searches where id = $1`, [id])).rows[0].status).toBe('found');

		const forged = { ...patch, key: `client-search-forged-${id}`, data: { created_by: managerA.userId } };
		expect((await upload(agentA, [forged]))[0]).toMatchObject({ status: 'rejected', code: 'FIELD_NOT_WRITABLE' });
		const del = { key: `client-search-delete-${id}`, op: 'DELETE', table: 'client_searches', id, organizationId: a.id };
		expect((await upload(managerA, [del]))[0]).toMatchObject({ status: 'rejected', code: 'OPERATION_NOT_ALLOWED' });
	});

	it('profil lecture refusé ; organisation d’un autre : refusé ; interrupteur coupé : refusé', async () => {
		expect((await upload(viewerA, [put(newId())]))[0]).toMatchObject({ status: 'rejected', code: 'FORBIDDEN_ACTION' });
		expect((await upload(agentB, [put(newId())]))[0]).toMatchObject({ status: 'rejected' });
		await setFeature('leads.client_searches', a.id, false);
		try {
			expect((await upload(managerA, [put(newId())]))[0]).toMatchObject({ status: 'rejected', code: 'FEATURE_DISABLED' });
		} finally {
			await setFeature('leads.client_searches', a.id, null);
		}
	});
});
