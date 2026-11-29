/**
 * Lot 12 bis, étape 2 : recherches des clients d'une organisation (`client_searches`, D31), table métier sous RLS,
 * en SQL avec le rôle de l'API (app_api, sans BYPASSRLS). Écrit avant la migration (rouge).
 * - Accès croisé A/B (règle 1) : lire, modifier, créer chez l'autre, référencer un prospect ou un membre de l'autre.
 * - Agent affecté : un membre actif de l'organisation ; prospect lié : de la même organisation.
 * - Statuts `active`, `found`, `abandoned` ; mention « Le client accepte d'être recontacté » datée ; jamais supprimée.
 */
import { newId } from '@ziga/shared/ids';
import { CLIENT_SEARCH_STATUSES } from '@ziga/shared/search-match';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './http.js';
import { insertFormLead, insertShowcaseRow, publishedRentListing } from './listings.js';
import { addMember, apiSql, createOrg, inContext, sqlError, type Member, type Org } from './orgs.js';
import { insertOwnerRecord, migrationClient, seedIn } from './portals.js';

const criteria = JSON.stringify({
	operation: 'rent',
	places: [{ communeId: 'ouagadougou', neighborhoodId: null }],
	types: [],
	bedroomsMin: 2,
	budgetMax: 100_000,
	furnished: 'any',
	moveInBy: null
});

let t: TestApp;
let owner: pg.Client;
let api: pg.Client;
let a: Org;
let b: Org;
let agentA: Member;
let agentB: Member;
let leadA: string;
let leadB: string;
let searchB: string;

async function insertSearch(c: pg.Client, org: Org, over: { lead?: string | null; agent?: string | null } = {}): Promise<string> {
	const id = newId();
	await c.query(
		`insert into client_searches (id, organization_id, criteria, operation, name, phone, lead_id, assigned_member_id, status, created_by)
		 values ($1, $2, $3::jsonb, 'rent', 'Moussa Kaboré', '+22676112233', $4, $5, 'active', $6)`,
		[id, org.id, criteria, over.lead ?? null, over.agent ?? null, org.director.userId]
	);
	return id;
}

beforeAll(async () => {
	t = await startApp();
	owner = await migrationClient();
	api = await apiSql();
	a = await createOrg(t, 'agency', 'Agence A (recherches clients)');
	b = await createOrg(t, 'agency', 'Agence B (recherches clients)');
	agentA = await addMember(t, a, 'field_agent');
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
	searchB = await seedIn(owner, b.id, (c) => insertSearch(c, b, { lead: leadB, agent: agentB.userId }));
});

afterAll(async () => {
	await Promise.all([owner?.end(), api?.end()]);
	await t?.close();
});

describe('client_searches : accès croisé (règle 1)', () => {
	it('A ne lit pas, ne modifie pas, ne crée pas chez B', async () => {
		await inContext(api, { organizationId: a.id, userId: a.director.userId }, async () => {
			expect((await api.query('select count(*)::int as n from client_searches where id = $1', [searchB])).rows[0].n).toBe(0);
			expect((await api.query(`update client_searches set status = 'abandoned' where id = $1`, [searchB])).rowCount).toBe(0);
			const e = await sqlError(
				api,
				`insert into client_searches (id, organization_id, criteria, operation, name, phone, status, created_by)
				 values ($1, $2, $3::jsonb, 'rent', 'Client de B', '+22676112233', 'active', $4)`,
				[newId(), b.id, criteria, a.director.userId]
			);
			expect(e.code).toBe('42501');
		});
	});

	it('A ne référence ni un prospect ni un agent de B (clés composites)', async () => {
		await inContext(api, { organizationId: a.id, userId: a.director.userId }, async () => {
			const withLead = await sqlError(
				api,
				`insert into client_searches (id, organization_id, criteria, operation, name, phone, lead_id, status, created_by)
				 values ($1, $2, $3::jsonb, 'rent', 'Moussa', '+22676112233', $4, 'active', $5)`,
				[newId(), a.id, criteria, leadB, a.director.userId]
			);
			expect(withLead.code).toBe('23503');
			const withAgent = await sqlError(
				api,
				`insert into client_searches (id, organization_id, criteria, operation, name, phone, assigned_member_id, status, created_by)
				 values ($1, $2, $3::jsonb, 'rent', 'Moussa', '+22676112233', $4, 'active', $5)`,
				[newId(), a.id, criteria, agentB.userId, a.director.userId]
			);
			expect(withAgent.code).toBe('23503');
			// Chez elle : prospect et agent de A acceptés.
			await api.query(
				`insert into client_searches (id, organization_id, criteria, operation, name, phone, lead_id, assigned_member_id, status, created_by)
				 values ($1, $2, $3::jsonb, 'rent', 'Moussa', '+22676112233', $4, $5, 'active', $6)`,
				[newId(), a.id, criteria, leadA, agentA.userId, a.director.userId]
			);
		});
	});
});

describe('client_searches : règles', () => {
	it('statuts fermés, mention de recontact datée, jamais supprimée', async () => {
		expect(CLIENT_SEARCH_STATUSES).toEqual(['active', 'found', 'abandoned']);
		const id = await seedIn(owner, a.id, (c) => insertSearch(c, a));
		await inContext(api, { organizationId: a.id, userId: a.director.userId }, async () => {
			expect((await sqlError(api, `update client_searches set status = 'deleted' where id = $1`, [id])).code).toBe('23514');
			await api.query(`update client_searches set contact_consent_at = now(), status = 'found' where id = $1`, [id]);
			expect((await sqlError(api, 'delete from client_searches where id = $1', [id])).code).toBe('42501');
			expect((await sqlError(api, `update client_searches set organization_id = $2 where id = $1`, [id, b.id])).code).toMatch(
				/^(42501|23503|P0001)$/
			);
		});
	});
});
