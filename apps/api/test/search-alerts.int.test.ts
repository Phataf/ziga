/**
 * Lot 12 bis, étape 3b : rapprochement et envois des alertes (D31), avec une horloge simulée, puis le vrai worker.
 * Écrit avant le moteur (rouge).
 * - File durable : publication, baisse de prix, retrait ; rejouer la file ne crée aucun doublon ; une annonce masquée
 *   n'est jamais rapprochée ; interrupteur `listings.search_alerts` coupé : ni rapprochement ni envoi, pas de rattrapage.
 * - Envoi : au plus un message par jour, le premier tout de suite, les suivants regroupés le lendemain ; aucun entre
 *   21 h et 7 h ; plafond mensuel ; exactes d'abord ; statut relu juste avant l'envoi (arrêt ou pause : rien ne part).
 * - Notification du navigateur à la place du SMS, SMS de secours si l'abonnement a expiré ; coût estimé de chaque message.
 * - Reconfirmation à 90 jours (hors plafond mensuel), pause 7 jours après sans réponse, envois repris après « Oui ».
 * - Conservation : demande en attente effacée après 24 heures ; nom, numéro et jetons effacés aux échéances, critères gardés.
 * - Abonnement aux notifications par le lien personnel ; le vrai worker envoie en quelques secondes.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { newId } from '@ziga/shared/ids';
import { Redis } from 'ioredis';
import type pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parseConfig } from '../src/config/env.js';
import { FEATURES_CACHE_KEY, FEATURES_CHANNEL } from '../src/modules/features/features.service.js';
import { SearchAlertsEngine } from '../src/modules/listings/search-requests/search-alerts.engine.js';
import { SearchRequestsService } from '../src/modules/listings/search-requests/search-requests.service.js';
import { MemoryPushSender, PUSH_SENDER } from '../src/modules/notifications/push-sender.js';
import { SMS_SENDER, type MemorySmsSender } from '../src/modules/notifications/sms-sender.js';
import { WorkerModule } from '../src/worker.module.js';
import { newPhone, startApp, type TestApp } from './http.js';
import { insertShowcaseRow, publishedRentListing } from './listings.js';
import { until } from './listings-world.js';
import { createOrg, type Org } from './orgs.js';
import { insertOwnerRecord, migrationClient, seedIn } from './portals.js';

const INTERNAL_KEY = 'cle-interne-du-web-pour-les-tests-0123456789';
let t: TestApp;
let owner: pg.Client;
let redis: Redis;
let engine: SearchAlertsEngine;
let requests: SearchRequestsService;
let push: MemoryPushSender;
let a: Org;
let ownerRecord: string;
const created: string[] = [];

/** Instant UTC (heure de Ouagadougou). */
const at = (iso: string) => new Date(`${iso}Z`);
const DAY = 86_400_000;

const criteria = (budgetMax: number, over: Record<string, unknown> = {}) => ({
	operation: 'rent',
	places: [{ communeId: 'ouagadougou', neighborhoodId: null }],
	types: [],
	bedroomsMin: null,
	budgetMax,
	furnished: 'any',
	moveInBy: null,
	...over
});

const hash = (token: string) => createHash('sha256').update(token).digest();

/** Demande confirmée, écrite en SQL ; son lien personnel en clair. */
async function activeRequest(
	budgetMax: number,
	opts: { confirmedAt?: Date; over?: Record<string, unknown> } = {}
): Promise<{ id: string; phone: string; token: string }> {
	const id = newId();
	const phone = newPhone();
	const c = criteria(budgetMax, opts.over);
	await owner.query(
		`insert into search_requests (id, status, criteria, operation, commune_ids, budget_max, bedrooms_min, name, phone)
		 values ($1, 'pending_verification', $2::jsonb, 'rent', '{ouagadougou}', $3, $4, 'Awa Kaboré', $5)`,
		[id, JSON.stringify(c), budgetMax, c.bedroomsMin, phone]
	);
	const confirmedAt = opts.confirmedAt ?? new Date();
	await owner.query(
		`update search_requests set status = 'active', verified_at = $2, consent_version = 1, last_confirmed_at = $2 where id = $1`,
		[id, confirmedAt]
	);
	const token = randomBytes(12).toString('base64url');
	await owner.query(`insert into search_request_tokens (id, search_request_id, token_hash) values ($1, $2, $3)`, [
		newId(),
		id,
		hash(token)
	]);
	created.push(id);
	return { id, phone, token };
}

/** Annonce publiée sur la vitrine (événement `published` écrit par la base). */
async function onShowcase(price: number, over: { bedrooms?: number; visible?: boolean } = {}): Promise<string> {
	const l = (await seedIn(owner, a.id, (c) => publishedRentListing(c, a.id, a.director.userId, ownerRecord))).listing;
	await seedIn(owner, a.id, (c) => insertShowcaseRow(c, a.id, l, over.visible ?? true, { price, bedrooms: over.bedrooms }));
	return l;
}

const matches = async (requestId: string) =>
	(
		await owner.query<{ listing_id: string; kind: string; relaxed: string | null; round: number; state: string; price_at_match: string }>(
			`select listing_id, kind, relaxed, round, state, price_at_match from search_alert_matches where search_request_id = $1
			 order by created_at, round`,
			[requestId]
		)
	).rows;

const messages = async (requestId: string) =>
	(
		await owner.query<{ channel: string; kind: string; status: string; cost_fcfa: string; listing_ids: string[]; error: string | null }>(
			`select channel, kind, status, cost_fcfa, listing_ids, error from search_alert_messages where search_request_id = $1 order by created_at, id`,
			[requestId]
		)
	).rows;

const smsTo = (phone: string) => t.sms.messages.filter((m) => m.to === phone).map((m) => m.text);

async function setFeature(key: string, mode: 'enabled' | 'disabled'): Promise<void> {
	await owner.query(`update features set global_mode = $2 where key = $1`, [key, mode]);
	await redis.del(FEATURES_CACHE_KEY);
	await redis.publish(FEATURES_CHANNEL, String(Date.now()));
}

beforeAll(async () => {
	t = await startApp({ CDN_PURGER: 'memory', SHOWCASE_INTERNAL_KEY: INTERNAL_KEY });
	owner = await migrationClient();
	redis = new Redis(process.env.REDIS_URL!, { lazyConnect: false });
	engine = t.app.get(SearchAlertsEngine);
	requests = t.app.get(SearchRequestsService);
	push = t.app.get<MemoryPushSender>(PUSH_SENDER);
	a = await createOrg(t, 'agency', 'Agence A (alertes)');
	ownerRecord = await seedIn(owner, a.id, (c) => insertOwnerRecord(c, a.id, 'Mariam Zongo', '+22670900004'));
	// Événements laissés par les fichiers précédents : traités une fois pour toutes.
	await engine.drain(new Date());
});

// Les demandes d'un test ne doivent pas recevoir les annonces des suivants.
afterEach(async () => {
	await owner.query(
		`update search_requests set status = 'stopped', stopped_at = now() where id = any($1) and status in ('active', 'paused')`,
		[created]
	);
});

afterAll(async () => {
	await setFeature('listings.search_alerts', 'enabled');
	await Promise.all([owner?.end(), redis?.quit()]);
	await t?.close();
});

describe('file durable et rapprochement', () => {
	it('une publication crée un rapprochement en attente pour les seules demandes actives qui correspondent ; rejouer la file ne crée aucun doublon', async () => {
		const exact = await activeRequest(9_100_000);
		const similar = await activeRequest(8_000_000); // 9 000 000 dépasse de 12,5 % : similaire (budget)
		const tooLow = await activeRequest(7_000_000); // dépasse de 28 % : rien
		const paused = await activeRequest(9_100_000);
		await owner.query(`update search_requests set status = 'paused', paused_at = now() where id = $1`, [paused.id]);
		const pendingId = newId();
		await owner.query(
			`insert into search_requests (id, status, criteria, operation, commune_ids, budget_max, phone)
			 values ($1, 'pending_verification', $2::jsonb, 'rent', '{ouagadougou}', 9100000, $3)`,
			[pendingId, JSON.stringify(criteria(9_100_000)), newPhone()]
		);

		const listing = await onShowcase(9_000_000);
		const hidden = await onShowcase(9_000_000, { visible: false }); // masquée : aucun événement, jamais rapprochée
		const first = await engine.drain(new Date());
		expect(first.events).toBeGreaterThanOrEqual(1);

		expect(await matches(exact.id)).toEqual([
			{ listing_id: listing, kind: 'exact', relaxed: null, round: 0, state: 'pending', price_at_match: '9000000' }
		]);
		expect(await matches(similar.id)).toEqual([
			{ listing_id: listing, kind: 'similar', relaxed: 'budget', round: 0, state: 'pending', price_at_match: '9000000' }
		]);
		for (const id of [tooLow.id, paused.id, pendingId]) expect(await matches(id)).toEqual([]);
		expect((await matches(exact.id)).some((m) => m.listing_id === hidden)).toBe(false);

		// Rejeu : la même ligne de la file traitée une seconde fois.
		await owner.query(`update search_alert_events set processed_at = null where listing_id = $1`, [listing]);
		await engine.drain(new Date());
		expect(await matches(exact.id)).toHaveLength(1);
		expect(
			(await owner.query(`select count(*)::int as n from search_alert_events where listing_id = $1 and processed_at is null`, [listing]))
				.rows[0].n
		).toBe(0);
	});

	it('retrait de la vitrine avant l’envoi : le rapprochement passe « withdrawn » et ne part pas', async () => {
		const r = await activeRequest(9_200_000);
		const listing = await onShowcase(9_150_000);
		await engine.drain(new Date());
		expect((await matches(r.id)).map((m) => m.state)).toEqual(['pending']);
		await seedIn(owner, a.id, (c) => c.query(`delete from showcase_listings where listing_id = $1`, [listing]));
		await engine.drain(new Date());
		expect((await matches(r.id)).map((m) => m.state)).toEqual(['withdrawn']);
		expect(await engine.dispatchRequest(r.id, at('2027-01-05T10:00:00'))).toBe('none');
		expect(smsTo(r.phone)).toEqual([]);
	});

	it('baisse de prix : une seconde fois seulement après un premier envoi, jamais une troisième ; « Pas pour moi » n’est pas relancé', async () => {
		const r = await activeRequest(9_300_000);
		const other = await activeRequest(9_300_000);
		const listing = await onShowcase(9_290_000);
		await engine.drain(new Date());
		expect(await engine.dispatchRequest(r.id, at('2027-02-03T10:00:00'))).toBe('sent');
		await owner.query(`update search_alert_matches set state = 'dismissed' where search_request_id = $1`, [other.id]);

		await seedIn(owner, a.id, (c) => c.query(`update showcase_listings set price = 9100000 where listing_id = $1`, [listing]));
		await engine.drain(new Date());
		expect((await matches(r.id)).map((m) => [m.round, m.state, m.price_at_match])).toEqual([
			[0, 'sent', '9290000'],
			[1, 'pending', '9100000']
		]);
		expect((await matches(other.id)).map((m) => m.state)).toEqual(['dismissed']);

		await seedIn(owner, a.id, (c) => c.query(`update showcase_listings set price = 9000000 where listing_id = $1`, [listing]));
		await engine.drain(new Date());
		expect(await matches(r.id)).toHaveLength(2);
	});

	it('interrupteur `listings.search_alerts` coupé : ni rapprochement ni envoi, et pas de rattrapage à la réouverture', async () => {
		const r = await activeRequest(9_400_000);
		await setFeature('listings.search_alerts', 'disabled');
		try {
			await onShowcase(9_390_000);
			await engine.drain(new Date());
			expect(await matches(r.id)).toEqual([]);
		} finally {
			await setFeature('listings.search_alerts', 'enabled');
		}
		await engine.drain(new Date());
		expect(await matches(r.id)).toEqual([]);
	});
});

describe('envois (horloge simulée)', () => {
	it('le premier rapprochement du jour part tout de suite par SMS, avec un lien personnel qui marche ; les suivants le lendemain, regroupés', async () => {
		const r = await activeRequest(9_500_000);
		const first = await onShowcase(9_450_000);
		await engine.drain(new Date());
		expect(await engine.dispatchRequest(r.id, at('2027-03-10T09:00:00'))).toBe('sent');
		const [sms] = smsTo(r.phone);
		expect(sms).toMatch(
			/^Ziga : 1 logement pour votre recherche \(Ouagadougou, 9 500 000 FCFA max\)\. Voir : localhost:5173\/d\/[A-Za-z0-9_-]{16} Stop : /
		);
		expect(sms!.length).toBeLessThanOrEqual(160);
		const token = sms!.match(/\/d\/([A-Za-z0-9_-]{16})/)![1]!;
		const view = await requests.get(token);
		expect(view).toMatchObject({ id: r.id });
		expect(await messages(r.id)).toEqual([
			{ channel: 'sms', kind: 'alert', status: 'sent', cost_fcfa: '25', listing_ids: [first], error: null }
		]);
		expect((await matches(r.id)).map((m) => m.state)).toEqual(['sent']);

		// Deux autres annonces le même jour : rien avant le lendemain matin, puis un seul message pour les deux.
		const second = await onShowcase(9_440_000);
		const third = await onShowcase(9_430_000);
		await engine.drain(new Date());
		expect(await engine.dispatchRequest(r.id, at('2027-03-10T15:00:00'))).toBe('later');
		expect(await engine.dispatchRequest(r.id, at('2027-03-11T06:59:00'))).toBe('later');
		expect(await engine.dispatchRequest(r.id, at('2027-03-11T07:00:00'))).toBe('sent');
		const texts = smsTo(r.phone);
		expect(texts).toHaveLength(2);
		expect(texts[1]).toMatch(/^Ziga : 2 logements pour votre recherche/);
		expect((await messages(r.id))[1]!.listing_ids.sort()).toEqual([second, third].sort());
		// Même jour, rien de plus.
		expect(await engine.dispatchRequest(r.id, at('2027-03-11T12:00:00'))).toBe('none');
	});

	it('aucun envoi entre 21 h et 7 h', async () => {
		const r = await activeRequest(9_600_000);
		await onShowcase(9_550_000);
		await engine.drain(new Date());
		expect(await engine.dispatchRequest(r.id, at('2027-04-07T21:00:00'))).toBe('later');
		expect(await engine.dispatchRequest(r.id, at('2027-04-08T03:00:00'))).toBe('later');
		expect(smsTo(r.phone)).toEqual([]);
		expect(await engine.dispatchRequest(r.id, at('2027-04-08T07:00:00'))).toBe('sent');
	});

	it('plafond mensuel : au-delà de 8 alertes dans le mois, plus rien avant le mois suivant', async () => {
		const r = await activeRequest(9_700_000);
		for (let d = 1; d <= 8; d++) {
			await owner.query(
				`insert into search_alert_messages (id, search_request_id, channel, kind, idempotency_key, cost_fcfa, status, created_at, sent_at)
				 values ($1, $2, 'sms', 'alert', $3, 25, 'sent', $4, $4)`,
				[newId(), r.id, `alert:${r.id}:2027-05-0${d}`, at(`2027-05-0${d}T10:00:00`)]
			);
		}
		await onShowcase(9_650_000);
		await engine.drain(new Date());
		expect(await engine.dispatchRequest(r.id, at('2027-05-20T10:00:00'))).toBe('later');
		expect(await engine.dispatchRequest(r.id, at('2027-05-31T20:00:00'))).toBe('later');
		expect(await engine.dispatchRequest(r.id, at('2027-06-01T07:00:00'))).toBe('sent');
	});

	it('exactes d’abord ; un message qui ne porte que des similaires le dit', async () => {
		const onlySimilar = await activeRequest(8_500_000);
		const both = await activeRequest(9_800_000, { over: { bedroomsMin: 3 } });
		const similarListing = await onShowcase(9_760_000, { bedrooms: 2 }); // similaire (budget) pour la première, (chambres) pour la seconde
		const exactListing = await onShowcase(9_750_000, { bedrooms: 3 });
		await engine.drain(new Date());
		expect(await engine.dispatchRequest(onlySimilar.id, at('2027-06-09T10:00:00'))).toBe('sent');
		expect(smsTo(onlySimilar.phone)[0]).toMatch(/^Ziga : 2 logements proches de votre recherche/);
		expect(await engine.dispatchRequest(both.id, at('2027-06-09T10:00:00'))).toBe('sent');
		expect(smsTo(both.phone)[0]).toMatch(/^Ziga : 2 logements pour votre recherche/);
		expect((await messages(both.id))[0]!.listing_ids).toEqual([exactListing, similarListing]);
	});

	it('statut relu juste avant l’envoi : un message préparé ne part pas après « Je ne suis plus intéressé » ni après une pause', async () => {
		for (const action of ['stop', 'pause'] as const) {
			const r = await activeRequest(9_900_000);
			await onShowcase(9_850_000 + (action === 'stop' ? 1 : 2));
			await engine.drain(new Date());
			const prepared = await engine.prepare(r.id, at('2027-07-07T10:00:00'));
			expect(prepared.kind).toBe('ready');
			await requests[action](r.token);
			expect(await engine.deliver(prepared, at('2027-07-07T10:00:01'))).toBe('cancelled');
			expect(smsTo(r.phone)).toEqual([]);
			expect((await messages(r.id)).map((m) => [m.status, m.error])).toEqual([['failed', 'request_not_active']]);
			expect((await matches(r.id)).map((m) => m.state)).toEqual(['pending']);
		}
	});

	it('notification du navigateur à la place du SMS (coût nul) ; abonnement expiré : SMS de secours', async () => {
		const r = await activeRequest(10_000_000);
		await owner.query(
			`insert into search_push_subscriptions (id, search_request_id, endpoint, p256dh, auth) values ($1, $2, 'https://push.example/ok', 'cle', 'secret')`,
			[newId(), r.id]
		);
		await onShowcase(9_990_000);
		await engine.drain(new Date());
		expect(await engine.dispatchRequest(r.id, at('2027-08-04T10:00:00'))).toBe('sent');
		expect(smsTo(r.phone)).toEqual([]);
		const sent = push.sent.filter((p) => p.endpoint === 'https://push.example/ok');
		expect(sent).toHaveLength(1);
		const payload = JSON.parse(sent[0]!.payload) as { title: string; body: string; url: string };
		expect(payload.title).toBe('1 logement pour votre recherche');
		expect(payload.url).toMatch(/^http:\/\/localhost:5173\/d\/[A-Za-z0-9_-]{16}$/);
		expect(await messages(r.id)).toMatchObject([{ channel: 'push', status: 'sent', cost_fcfa: '0' }]);

		// Le lendemain, l'abonnement a expiré (le service répond 410) : SMS de secours, abonnement marqué.
		await owner.query(`update search_push_subscriptions set endpoint = 'https://push.example/expired' where search_request_id = $1`, [
			r.id
		]);
		await onShowcase(9_980_000);
		await engine.drain(new Date());
		expect(await engine.dispatchRequest(r.id, at('2027-08-05T10:00:00'))).toBe('sent');
		expect(smsTo(r.phone)).toHaveLength(1);
		expect((await messages(r.id)).slice(1)).toMatchObject([
			{ channel: 'push', status: 'failed', error: 'push_failed', cost_fcfa: '0' },
			{ channel: 'sms', status: 'sent', cost_fcfa: '25' }
		]);
		expect(
			(await owner.query(`select expired_at is not null as expired from search_push_subscriptions where search_request_id = $1`, [r.id]))
				.rows
		).toEqual([{ expired: true }]);
	});

	it('dispatch() parcourt toutes les demandes qui ont un rapprochement en attente', async () => {
		const r1 = await activeRequest(10_100_000);
		const r2 = await activeRequest(10_100_000);
		await onShowcase(10_050_000);
		await engine.drain(new Date());
		const result = await engine.dispatch(at('2027-09-08T10:00:00'));
		expect(result.sent).toBeGreaterThanOrEqual(2);
		expect(smsTo(r1.phone)).toHaveLength(1);
		expect(smsTo(r2.phone)).toHaveLength(1);
	});
});

describe('reconfirmation et conservation', () => {
	it('« Toujours en recherche ? » à 90 jours (hors plafond, hors silence), pause 7 jours après sans réponse, envois repris après « Oui »', async () => {
		// Dates passées (« Oui », par le service, date la confirmation de maintenant) : l'échéance tombe le 20 d'un mois
		// d'il y a quatre mois, pour que les alertes des jours précédents soient du même mois.
		const due = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 4, 20);
		const base = due - 91 * DAY;
		const dayAt = (days: number, hour: number) => new Date(base + days * DAY + hour * 3_600_000);
		const r = await activeRequest(10_200_000, { confirmedAt: dayAt(0, 10) });
		// Avant l'échéance : rien ; à l'échéance, mais pendant les heures de silence : rien.
		await engine.reconfirm(dayAt(89, 10));
		await engine.reconfirm(dayAt(90, 22));
		expect(smsTo(r.phone)).toEqual([]);
		// Plafond mensuel déjà atteint : la reconfirmation part quand même.
		for (let d = 1; d <= 8; d++) {
			await owner.query(
				`insert into search_alert_messages (id, search_request_id, channel, kind, idempotency_key, cost_fcfa, status, created_at, sent_at)
				 values ($1, $2, 'sms', 'alert', $3, 25, 'sent', $4, $4)`,
				[newId(), r.id, `alert:${r.id}:test-${d}`, dayAt(82 + d, 10)]
			);
		}
		await engine.reconfirm(dayAt(91, 10));
		const [text] = smsTo(r.phone);
		// Avec les liens de l'origine des tests (localhost:5173), le lieu ferait dépasser 160 caractères : résumé raccourci.
		expect(text).toMatch(
			/^Ziga : cherchez-vous toujours un logement \(10 200 000 FCFA max\) \? Oui : localhost:5173\/d\/([A-Za-z0-9_-]{16})\/oui Stop : localhost:5173\/d\/\1\/stop$/
		);
		expect(text!.length).toBeLessThanOrEqual(160);
		expect((await messages(r.id)).at(-1)).toMatchObject({ kind: 'reconfirm', channel: 'sms', status: 'sent', cost_fcfa: '25' });
		// Rejoué le même jour : pas de second message.
		await engine.reconfirm(dayAt(91, 11));
		expect(smsTo(r.phone)).toHaveLength(1);

		// 7 jours sans réponse : pause, plus aucun rapprochement.
		await engine.reconfirm(dayAt(97, 10));
		expect((await owner.query(`select status from search_requests where id = $1`, [r.id])).rows[0].status).toBe('active');
		await engine.reconfirm(dayAt(98, 10));
		expect((await owner.query(`select status from search_requests where id = $1`, [r.id])).rows[0].status).toBe('paused');
		await onShowcase(10_150_000);
		await engine.drain(new Date());
		expect(await matches(r.id)).toEqual([]);

		// « Oui » depuis le lien : relancée pour 90 jours ; la prochaine annonce est rapprochée, plus de reconfirmation avant 90 jours.
		await requests.resume(r.token);
		await onShowcase(10_140_000);
		await engine.drain(new Date());
		expect((await matches(r.id)).map((m) => m.state)).toEqual(['pending']);
		await engine.reconfirm(new Date(Date.now() + 30 * DAY));
		expect(smsTo(r.phone).filter((s) => s.includes('cherchez-vous'))).toHaveLength(1);
		expect((await owner.query(`select status from search_requests where id = $1`, [r.id])).rows[0].status).toBe('active');
	});

	it('« Ça m’intéresse » ou une modification après l’envoi repousse l’échéance : pas de pause', async () => {
		const confirmedAt = at('2027-01-01T10:00:00');
		const r = await activeRequest(10_300_000, { confirmedAt });
		await engine.reconfirm(at('2027-04-02T10:00:00'));
		expect(smsTo(r.phone)).toHaveLength(1);
		await owner.query(`update search_requests set last_confirmed_at = $2 where id = $1`, [r.id, at('2027-04-03T10:00:00')]);
		await engine.reconfirm(at('2027-04-10T10:00:00'));
		expect((await owner.query(`select status from search_requests where id = $1`, [r.id])).rows[0].status).toBe('active');
	});

	it('demande jamais confirmée effacée après 24 heures ; nom, numéro, jetons et abonnements effacés aux échéances, critères gardés', async () => {
		const pendingId = newId();
		await owner.query(
			`insert into search_requests (id, status, criteria, operation, commune_ids, budget_max, name, phone)
			 values ($1, 'pending_verification', $2::jsonb, 'rent', '{ouagadougou}', 100000, 'Issa', $3)`,
			[pendingId, JSON.stringify(criteria(100_000)), newPhone()]
		);
		const paused = await activeRequest(100_000);
		const stopped = await activeRequest(100_000);
		const keep = await activeRequest(100_000);
		const now = Date.now();
		await owner.query(`update search_requests set status = 'paused', paused_at = $2 where id = $1`, [paused.id, new Date(now - 181 * DAY)]);
		await owner.query(`update search_requests set status = 'stopped', stopped_at = $2 where id = $1`, [
			stopped.id,
			new Date(now - 31 * DAY)
		]);
		await owner.query(
			`insert into search_push_subscriptions (id, search_request_id, endpoint, p256dh, auth) values ($1, $2, 'https://push.example/p', 'cle', 'secret')`,
			[newId(), paused.id]
		);

		await engine.retention(new Date(now + 60_000));
		expect((await owner.query(`select count(*)::int as n from search_requests where id = $1`, [pendingId])).rows[0].n).toBe(1);
		const result = await engine.retention(new Date(now + 25 * 3_600_000));
		expect(result.deleted).toBeGreaterThanOrEqual(1);
		expect((await owner.query(`select count(*)::int as n from search_requests where id = $1`, [pendingId])).rows[0].n).toBe(0);
		for (const id of [paused.id, stopped.id]) {
			const row = (
				await owner.query(`select status, name, phone, user_id, criteria, anonymized_at from search_requests where id = $1`, [id])
			).rows[0];
			expect(row).toMatchObject({ status: 'anonymized', name: null, phone: null, user_id: null });
			expect(row.criteria).toMatchObject({ budgetMax: 100_000 });
			expect(row.anonymized_at).not.toBeNull();
			expect((await owner.query(`select count(*)::int as n from search_request_tokens where search_request_id = $1`, [id])).rows[0].n).toBe(
				0
			);
			expect(
				(await owner.query(`select count(*)::int as n from search_push_subscriptions where search_request_id = $1`, [id])).rows[0].n
			).toBe(0);
		}
		expect((await owner.query(`select status, phone from search_requests where id = $1`, [keep.id])).rows[0]).toEqual({
			status: 'active',
			phone: keep.phone
		});
	});
});

describe('abonnement aux notifications du navigateur', () => {
	async function pub(method: string, path: string, body?: unknown) {
		const r = await fetch(`${t.url}/public/search-requests${path}`, {
			method,
			headers: { 'content-type': 'application/json', 'x-ziga-client-ip': '198.51.100.77', 'x-ziga-internal-key': INTERNAL_KEY },
			body: body === undefined ? undefined : JSON.stringify(body)
		});
		const text = await r.text();
		return { status: r.status, body: text ? (JSON.parse(text) as Record<string, unknown>) : null };
	}

	it('clé publique, abonnement par le lien personnel, désabonnement ; adresse non https refusée ; lien inconnu : 404', async () => {
		const key = await pub('GET', '/push-key');
		expect(key.status).toBe(200);
		expect(key.body).toHaveProperty('publicKey');
		const r = await activeRequest(10_400_000);
		const sub = { endpoint: 'https://push.example/abonnement', keys: { p256dh: 'BOr-cle-publique', auth: 'secret-auth' } };
		expect((await pub('POST', `/t/${r.token}/push`, { ...sub, endpoint: 'http://push.example/x' })).status).toBe(400);
		expect((await pub('POST', `/t/${'x'.repeat(16)}/push`, sub)).status).toBe(404);
		expect((await pub('POST', `/t/${r.token}/push`, sub)).status).toBe(204);
		expect((await pub('POST', `/t/${r.token}/push`, sub)).status).toBe(204); // une seule ligne
		const rows = async () =>
			(await owner.query(`select endpoint, expired_at from search_push_subscriptions where search_request_id = $1`, [r.id])).rows;
		expect(await rows()).toEqual([{ endpoint: sub.endpoint, expired_at: null }]);
		expect((await pub('DELETE', `/t/${r.token}/push`, { endpoint: sub.endpoint })).status).toBe(204);
		expect((await rows())[0]!.expired_at).not.toBeNull();
	});
});

describe('le vrai worker', () => {
	it('une annonce publiée qui correspond part en quelques secondes (réveil par la base, puis envoi immédiat)', async () => {
		// Heures de silence neutralisées le temps du test : il doit passer à toute heure.
		const before = (await owner.query(`select settings from search_alert_settings`)).rows[0].settings;
		await owner.query(`update search_alert_settings set settings = settings || '{"quietStartHour": 0, "quietEndHour": 0}'::jsonb`);
		const config = parseConfig({ ...process.env, CDN_PURGER: 'memory', SHOWCASE_INTERNAL_KEY: INTERNAL_KEY });
		let worker: INestApplicationContext | undefined;
		try {
			worker = await NestFactory.createApplicationContext(WorkerModule.forRoot(config), { logger: false });
			await worker.init();
			const sms = worker.get<MemorySmsSender>(SMS_SENDER);
			const r = await activeRequest(10_500_000);
			const started = Date.now();
			await onShowcase(10_450_000);
			await until(
				async () => sms.messages.filter((m) => m.to === r.phone).length,
				(n) => n === 1,
				'alerte envoyée par le worker',
				60_000
			);
			expect(Date.now() - started).toBeLessThan(5 * 60_000);
		} finally {
			await worker?.close();
			await owner.query(`update search_alert_settings set settings = $1::jsonb`, [JSON.stringify(before)]);
		}
	}, 90_000);
});
