/**
 * Rapprochement et envois des alertes des demandes de recherche (lot 12 bis, D31), appelés par le worker
 * (`jobs/search-alerts.processor.ts`) ; chaque méthode prend l'instant courant (horloge simulée des tests).
 *
 * - **File durable** (`search_alert_events`, écrite par la base) : publication ou remise en ligne, baisse de prix,
 *   retrait. Lignes prises sous verrou (`skip locked`), marquées traitées, jamais supprimées. Préfiltre SQL (opération,
 *   commune, budget avec tolérance), puis `matchListing`. Un même logement n'est signalé qu'une fois par demande, une
 *   seconde fois seulement après une baisse de prix sous le prix signalé (tour 1) ; « Pas pour moi » n'est jamais
 *   relancé. Une annonce qui n'est plus visible (retirée, organisation dont la publication est coupée) n'est jamais
 *   rapprochée. Interrupteur `listings.search_alerts` coupé : la file est vidée sans rapprochement (pas de rattrapage).
 * - **Envoi**, au plus une fois, en deux temps : (1) sous le verrou de la demande, calendrier (`dispatchSlot`),
 *   message `sending` (clé d'idempotence par demande et par jour), rapprochements marqués ; validé. (2) Nouveau verrou,
 *   relecture du statut de la demande juste avant l'envoi : arrêtée ou en pause, rien ne part ; un « Je ne suis plus
 *   intéressé » arrivé pendant l'envoi attend sa fin. Un envoi interrompu laisse le message `sending` : jamais renvoyé.
 * - **Canal** : notification du navigateur tant qu'un abonnement est valide, SMS de secours sinon (coût estimé du SMS).
 *   Chaque message porte un nouveau lien personnel : le serveur ne garde que l'empreinte des jetons, et les liens déjà
 *   reçus restent valables (comme les QR codes des reçus) jusqu'à « Retrouver mes demandes ».
 * - **Reconfirmation** à 90 jours (SMS seul, hors plafond mensuel, au plus un message par jour, hors heures de silence) ;
 *   pause 7 jours après sans réponse. **Conservation** : effacement ou anonymisation aux échéances.
 */
import { Inject, Injectable } from '@nestjs/common';
import { newId } from '@ziga/shared/ids';
import {
	dispatchSlot,
	isQuietHour,
	matchListing,
	reconfirmationDue,
	retentionDue,
	type RelaxedCriterion,
	type SearchAlertSettings
} from '@ziga/shared/search-match';
import { alertPush, alertSms, reconfirmSms, searchLinks, type SearchSummaryInput } from '@ziga/shared/search-messages';
import { and, asc, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { PinoLogger } from 'nestjs-pino';
import { APP_CONFIG } from '../../../config/config.module.js';
import type { AppConfig } from '../../../config/env.js';
import type { Tx } from '../../../db/database.js';
import {
	searchAlertEvents,
	searchAlertMatches,
	searchAlertMessages,
	searchPushSubscriptions,
	searchRequests,
	searchRequestTokens
} from '../../../db/schema/search-requests.js';
import { PUSH_SENDER, type PushSender } from '../../notifications/push-sender.js';
import { SMS_SENDER, type SmsSender } from '../../notifications/sms-sender.js';
import { ShowcaseService, type SearchCandidate } from '../showcase.service.js';
import { hashSearchToken, newSearchToken, SearchRequestsService } from './search-requests.service.js';

type RequestRow = typeof searchRequests.$inferSelect;

/** Message préparé (premier temps de l'envoi), ou la raison de ne rien envoyer. */
export type PreparedMessage =
	| {
			kind: 'ready';
			purpose: 'alert' | 'reconfirm';
			messageId: string;
			requestId: string;
			channel: 'sms' | 'push';
			idempotencyKey: string;
			/** Lien personnel en clair, pour ce seul message (empreinte enregistrée). */
			token: string;
			count: number;
			similarOnly: boolean;
	  }
	| { kind: 'later'; at: Date }
	| { kind: 'none' };

export type DeliveryOutcome = 'sent' | 'cancelled' | 'failed' | 'none';

const DRAIN_BATCH = 200;
const DAY_MS = 86_400_000;
const NONE = { kind: 'none' } as const;
const isoDay = (at: Date) => at.toISOString().slice(0, 10);

@Injectable()
export class SearchAlertsEngine {
	constructor(
		private readonly requests: SearchRequestsService,
		private readonly showcase: ShowcaseService,
		@Inject(SMS_SENDER) private readonly sms: SmsSender,
		@Inject(PUSH_SENDER) private readonly push: PushSender,
		@Inject(APP_CONFIG) private readonly config: AppConfig,
		private readonly logger: PinoLogger
	) {
		logger.setContext(SearchAlertsEngine.name);
	}

	// ---------------------------------------------------------------- file durable et rapprochement

	/** Vide la file ; `matches` : rapprochements créés ou remis en attente (un envoi peut suivre). */
	async drain(now = new Date()): Promise<{ events: number; matches: number; withdrawn: number }> {
		const total = { events: 0, matches: 0, withdrawn: 0 };
		for (;;) {
			const batch = await this.requests.scope(async (tx) => {
				const events = await tx
					.select()
					.from(searchAlertEvents)
					.where(isNull(searchAlertEvents.processedAt))
					.orderBy(asc(searchAlertEvents.createdAt))
					.limit(DRAIN_BATCH)
					.for('update', { skipLocked: true });
				if (!events.length) return null;
				let matches = 0;
				let withdrawn = 0;
				if (await this.requests.enabled()) {
					const settings = await this.requests.settings(tx);
					const visible = new Map(
						(await this.showcase.searchCandidatesByIds([...new Set(events.filter((e) => e.kind !== 'gone').map((e) => e.listingId))])).map(
							(c) => [c.listingId, c]
						)
					);
					for (const e of events) {
						if (e.kind === 'gone') {
							withdrawn += await this.withdraw(tx, e.listingId, now);
							continue;
						}
						const candidate = visible.get(e.listingId);
						if (candidate) matches += await this.matchCandidate(tx, candidate, e.kind, settings, now);
					}
				}
				await tx
					.update(searchAlertEvents)
					.set({ processedAt: new Date() })
					.where(
						inArray(
							searchAlertEvents.id,
							events.map((e) => e.id)
						)
					);
				return { events: events.length, matches, withdrawn };
			});
			if (!batch) return total;
			total.events += batch.events;
			total.matches += batch.matches;
			total.withdrawn += batch.withdrawn;
			if (batch.events < DRAIN_BATCH) return total;
		}
	}

	private async withdraw(tx: Tx, listingId: string, now: Date): Promise<number> {
		const r = await tx
			.update(searchAlertMatches)
			.set({ state: 'withdrawn', updatedAt: now })
			.where(and(eq(searchAlertMatches.listingId, listingId), eq(searchAlertMatches.state, 'pending')))
			.returning({ id: searchAlertMatches.id });
		return r.length;
	}

	private async matchCandidate(
		tx: Tx,
		c: SearchCandidate,
		event: 'published' | 'price_drop',
		settings: SearchAlertSettings,
		now: Date
	): Promise<number> {
		// Préfiltre : opération, commune, budget avec la tolérance (calcul entier, comme matchListing).
		const rows = await tx
			.select({ id: searchRequests.id, criteria: searchRequests.criteria })
			.from(searchRequests)
			.where(
				and(
					eq(searchRequests.status, 'active'),
					eq(searchRequests.operation, c.candidate.operation),
					sql`${searchRequests.communeIds} @> array[${c.candidate.communeId}]::text[]`,
					sql`${searchRequests.budgetMax} * ${100 + settings.budgetTolerancePct} >= ${c.price * 100}`
				)
			);
		if (!rows.length) return 0;
		const existing = await tx
			.select()
			.from(searchAlertMatches)
			.where(
				and(
					eq(searchAlertMatches.listingId, c.listingId),
					inArray(
						searchAlertMatches.searchRequestId,
						rows.map((r) => r.id)
					)
				)
			);
		let changed = 0;
		for (const r of rows) {
			const m = matchListing(r.criteria, c.candidate, settings);
			if (!m) continue;
			const mine = existing.filter((x) => x.searchRequestId === r.id);
			const latest = mine.find((x) => x.round === 1) ?? mine.find((x) => x.round === 0);
			const fields = { kind: m.kind, relaxed: m.relaxed, priceAtMatch: c.price, updatedAt: now };
			if (!latest) {
				changed += await this.insertMatch(tx, r.id, c, fields, 0);
			} else if (latest.state === 'pending') {
				// Pas encore envoyé : le message dira le prix du moment.
				await tx.update(searchAlertMatches).set(fields).where(eq(searchAlertMatches.id, latest.id));
			} else if (latest.state === 'withdrawn') {
				// Retiré avant tout envoi, puis remis en ligne : il n'a jamais été signalé.
				await tx
					.update(searchAlertMatches)
					.set({ ...fields, state: 'pending' })
					.where(eq(searchAlertMatches.id, latest.id));
				changed++;
			} else if (
				event === 'price_drop' &&
				latest.round === 0 &&
				(latest.state === 'sent' || latest.state === 'shown') &&
				c.price < latest.priceAtMatch
			) {
				changed += await this.insertMatch(tx, r.id, c, fields, 1);
			}
		}
		return changed;
	}

	private async insertMatch(
		tx: Tx,
		requestId: string,
		c: SearchCandidate,
		fields: { kind: 'exact' | 'similar'; relaxed: RelaxedCriterion | null; priceAtMatch: number; updatedAt: Date },
		round: 0 | 1
	): Promise<number> {
		const r = await tx
			.insert(searchAlertMatches)
			.values({
				id: newId(),
				searchRequestId: requestId,
				listingId: c.listingId,
				listingOrganizationId: c.organizationId,
				listingReference: c.reference,
				kind: fields.kind,
				relaxed: fields.relaxed,
				round,
				priceAtMatch: fields.priceAtMatch,
				state: 'pending',
				createdAt: fields.updatedAt,
				updatedAt: fields.updatedAt
			})
			.onConflictDoNothing()
			.returning({ id: searchAlertMatches.id });
		return r.length;
	}

	// ---------------------------------------------------------------- envois des alertes

	/** Chaque demande active qui a un rapprochement en attente. */
	async dispatch(now = new Date()): Promise<{ requests: number; sent: number }> {
		if (!(await this.requests.enabled())) return { requests: 0, sent: 0 };
		const ids = await this.requests.scope(async (tx) =>
			(
				await tx
					.selectDistinct({ id: searchAlertMatches.searchRequestId })
					.from(searchAlertMatches)
					.innerJoin(searchRequests, eq(searchRequests.id, searchAlertMatches.searchRequestId))
					.where(and(eq(searchAlertMatches.state, 'pending'), eq(searchRequests.status, 'active')))
					.limit(1_000)
			).map((r) => r.id)
		);
		let sent = 0;
		for (const id of ids) {
			if ((await this.dispatchRequest(id, now)) === 'sent') sent++;
		}
		return { requests: ids.length, sent };
	}

	async dispatchRequest(id: string, now = new Date()): Promise<DeliveryOutcome | 'later'> {
		const prepared = await this.prepare(id, now);
		if (prepared.kind !== 'ready') return prepared.kind;
		return this.deliver(prepared, now);
	}

	/** Premier temps de l'envoi d'une alerte : calendrier, message `sending`, rapprochements marqués envoyés. */
	async prepare(id: string, now = new Date()): Promise<PreparedMessage> {
		if (!(await this.requests.enabled())) return NONE;
		const settings = await this.requests.settings();
		return this.requests.scope(async (tx) => {
			const [r] = await tx
				.select()
				.from(searchRequests)
				.where(and(eq(searchRequests.id, id), eq(searchRequests.status, 'active')))
				.for('update', { skipLocked: true });
			if (!r) return NONE;
			const pending = await tx
				.select()
				.from(searchAlertMatches)
				.where(and(eq(searchAlertMatches.searchRequestId, id), eq(searchAlertMatches.state, 'pending')))
				.orderBy(asc(searchAlertMatches.createdAt), asc(searchAlertMatches.id));
			if (!pending.length) return NONE;
			// Annonce masquée depuis (publication coupée, suspension) : elle attend, sans partir.
			const visible = new Set(
				(await this.showcase.searchCandidatesByIds([...new Set(pending.map((m) => m.listingId))])).map((c) => c.listingId)
			);
			// Exactes d'abord, dans l'ordre d'arrivée.
			const ready = pending.filter((m) => visible.has(m.listingId)).sort((x, y) => (x.kind === y.kind ? 0 : x.kind === 'exact' ? -1 : 1));
			if (!ready.length) return NONE;
			const slot = dispatchSlot({ now, ...(await this.history(tx, id, now)), settings });
			if (slot.kind === 'later') return { kind: 'later', at: slot.at };

			const channel = (await this.subscriptions(tx, id)).length ? 'push' : 'sms';
			const messageId = newId();
			const idempotencyKey = `alert:${id}:${isoDay(now)}`;
			const inserted = await tx
				.insert(searchAlertMessages)
				.values({
					id: messageId,
					searchRequestId: id,
					channel,
					kind: 'alert',
					listingIds: ready.map((m) => m.listingId),
					idempotencyKey,
					costFcfa: channel === 'sms' ? settings.smsPriceFcfa : 0,
					status: 'sending',
					createdAt: now
				})
				.onConflictDoNothing({ target: searchAlertMessages.idempotencyKey })
				.returning({ id: searchAlertMessages.id });
			if (!inserted.length) return NONE;
			await tx
				.update(searchAlertMatches)
				.set({ state: 'sent', sentAt: now, messageId, updatedAt: now })
				.where(
					inArray(
						searchAlertMatches.id,
						ready.map((m) => m.id)
					)
				);
			return {
				kind: 'ready',
				purpose: 'alert',
				messageId,
				requestId: id,
				channel,
				idempotencyKey,
				token: await this.newLink(tx, id),
				count: ready.length,
				similarOnly: ready.every((m) => m.kind === 'similar')
			};
		});
	}

	/** Second temps : statut relu sous verrou juste avant l'envoi ; notification, puis SMS de secours. */
	async deliver(prepared: PreparedMessage, now = new Date()): Promise<DeliveryOutcome> {
		if (prepared.kind !== 'ready') return 'none';
		const p = prepared;
		const settings = await this.requests.settings();
		return this.requests.scope(async (tx) => {
			const [message] = await tx
				.select({ status: searchAlertMessages.status })
				.from(searchAlertMessages)
				.where(eq(searchAlertMessages.id, p.messageId))
				.for('update');
			if (message?.status !== 'sending') return 'none';
			// Verrou partagé : un arrêt demandé pendant l'envoi attend sa fin ; un arrêt antérieur est vu ici.
			const [r] = await tx.select().from(searchRequests).where(eq(searchRequests.id, p.requestId)).for('share');
			if (!r || r.status !== 'active' || !r.phone) {
				await this.fail(tx, p, 'request_not_active', now);
				return 'cancelled';
			}
			const summary = await this.summary(r);
			const links = searchLinks(this.origin(), p.token);

			if (p.channel === 'push') {
				const payload = JSON.stringify({
					...alertPush({ ...summary, count: p.count, similarOnly: p.similarOnly }),
					url: links.page
				});
				let delivered = false;
				for (const s of await this.subscriptions(tx, r.id)) {
					const outcome = await this.push.send(s, payload);
					if (outcome === 'sent') delivered = true;
					if (outcome === 'expired')
						await tx.update(searchPushSubscriptions).set({ expiredAt: now }).where(eq(searchPushSubscriptions.id, s.id));
				}
				if (delivered) {
					await this.markSent(tx, p.messageId, now);
					return 'sent';
				}
				await tx.update(searchAlertMessages).set({ status: 'failed', error: 'push_failed' }).where(eq(searchAlertMessages.id, p.messageId));
			}

			// SMS : canal choisi, ou secours d'une notification qui n'a pas pu partir.
			let smsId = p.messageId;
			if (p.channel === 'push') {
				smsId = newId();
				await tx.insert(searchAlertMessages).values({
					id: smsId,
					searchRequestId: r.id,
					channel: 'sms',
					kind: p.purpose,
					listingIds: await this.listingIdsOf(tx, p.messageId),
					idempotencyKey: `${p.idempotencyKey}:sms`,
					costFcfa: settings.smsPriceFcfa,
					status: 'sending',
					createdAt: now
				});
				await tx.update(searchAlertMatches).set({ messageId: smsId }).where(eq(searchAlertMatches.messageId, p.messageId));
			}
			const text =
				p.purpose === 'alert'
					? alertSms({ ...summary, count: p.count, similarOnly: p.similarOnly, links })
					: reconfirmSms({ ...summary, links });
			try {
				await this.sms.send(r.phone, text);
			} catch (error) {
				this.logger.warn({ err: error, messageId: smsId }, 'SMS d’alerte non envoyé');
				await this.fail(tx, { ...p, messageId: smsId }, 'sms_failed', now);
				return 'failed';
			}
			await this.markSent(tx, smsId, now);
			return 'sent';
		});
	}

	private async markSent(tx: Tx, messageId: string, now: Date): Promise<void> {
		await tx.update(searchAlertMessages).set({ status: 'sent', sentAt: now }).where(eq(searchAlertMessages.id, messageId));
	}

	/** Rien n'est parti : le message est noté en échec, ses rapprochements reviennent en attente. */
	private async fail(tx: Tx, p: Extract<PreparedMessage, { kind: 'ready' }>, error: string, now: Date): Promise<void> {
		await tx.update(searchAlertMessages).set({ status: 'failed', error }).where(eq(searchAlertMessages.id, p.messageId));
		if (p.purpose === 'alert') {
			await tx
				.update(searchAlertMatches)
				.set({ state: 'pending', sentAt: null, messageId: null, updatedAt: now })
				.where(and(eq(searchAlertMatches.messageId, p.messageId), eq(searchAlertMatches.state, 'sent')));
		}
	}

	private async listingIdsOf(tx: Tx, messageId: string): Promise<string[]> {
		const [m] = await tx
			.select({ ids: searchAlertMessages.listingIds })
			.from(searchAlertMessages)
			.where(eq(searchAlertMessages.id, messageId));
		return m?.ids ?? [];
	}

	/** Dernier message (alerte ou reconfirmation) et alertes du mois civil, à l'instant donné. */
	private async history(tx: Tx, id: string, now: Date): Promise<{ lastSentAt: Date | null; sentThisMonth: number }> {
		const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
		const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
		const [row] = await tx
			.select({
				last: sql<string | null>`max(${searchAlertMessages.createdAt}) filter (where ${searchAlertMessages.createdAt} <= ${now})`,
				month: sql<number>`count(*) filter (where ${searchAlertMessages.kind} = 'alert' and ${searchAlertMessages.createdAt} >= ${monthStart} and ${searchAlertMessages.createdAt} < ${nextMonth})::int`
			})
			.from(searchAlertMessages)
			.where(
				and(
					eq(searchAlertMessages.searchRequestId, id),
					inArray(searchAlertMessages.kind, ['alert', 'reconfirm']),
					inArray(searchAlertMessages.status, ['sending', 'sent'])
				)
			);
		return { lastSentAt: row?.last ? new Date(row.last) : null, sentThisMonth: row?.month ?? 0 };
	}

	private subscriptions(tx: Tx, id: string) {
		return tx
			.select()
			.from(searchPushSubscriptions)
			.where(and(eq(searchPushSubscriptions.searchRequestId, id), isNull(searchPushSubscriptions.expiredAt)))
			.orderBy(asc(searchPushSubscriptions.createdAt));
	}

	private async newLink(tx: Tx, id: string): Promise<string> {
		const token = newSearchToken();
		await tx.insert(searchRequestTokens).values({ id: newId(), searchRequestId: id, tokenHash: hashSearchToken(token) });
		return token;
	}

	private async summary(r: RequestRow): Promise<SearchSummaryInput> {
		return {
			operation: r.operation,
			placeNames: await this.showcase.placeLabels(r.criteria.places),
			bedroomsMin: r.criteria.bedroomsMin,
			budgetMax: r.criteria.budgetMax
		};
	}

	private origin(): string {
		return (this.config.WEB_PUBLIC_URL ?? this.config.CORS_ORIGINS[0]!).replace(/\/$/, '');
	}

	// ---------------------------------------------------------------- reconfirmation

	async reconfirm(now = new Date()): Promise<{ sent: number; paused: number }> {
		if (!(await this.requests.enabled())) return { sent: 0, paused: 0 };
		const settings = await this.requests.settings();
		const due = new Date(now.getTime() - settings.reconfirmAfterDays * DAY_MS);
		const rows = await this.requests.scope((tx) =>
			tx
				.select()
				.from(searchRequests)
				.where(and(eq(searchRequests.status, 'active'), lte(searchRequests.lastConfirmedAt, due)))
				.limit(1_000)
		);
		let sent = 0;
		let paused = 0;
		for (const r of rows) {
			const decision = reconfirmationDue({ now, lastConfirmedAt: r.lastConfirmedAt!, reconfirmSentAt: r.reconfirmSentAt, settings });
			if (decision === 'pause') {
				const done = await this.requests.scope((tx) =>
					tx
						.update(searchRequests)
						.set({ status: 'paused', pausedAt: now })
						.where(
							and(
								eq(searchRequests.id, r.id),
								eq(searchRequests.status, 'active'),
								sql`${searchRequests.reconfirmSentAt} > ${searchRequests.lastConfirmedAt}`
							)
						)
						.returning({ id: searchRequests.id })
				);
				paused += done.length;
			} else if (decision === 'send' && !isQuietHour(now, settings)) {
				const p = await this.prepareReconfirm(r.id, now, settings);
				if (p.kind === 'ready' && (await this.deliver(p, now)) === 'sent') sent++;
			}
		}
		if (sent || paused) this.logger.info({ sent, paused }, 'Reconfirmations des demandes de recherche');
		return { sent, paused };
	}

	private prepareReconfirm(id: string, now: Date, settings: SearchAlertSettings): Promise<PreparedMessage> {
		return this.requests.scope(async (tx) => {
			const [r] = await tx
				.select()
				.from(searchRequests)
				.where(and(eq(searchRequests.id, id), eq(searchRequests.status, 'active')))
				.for('update', { skipLocked: true });
			if (!r?.lastConfirmedAt) return NONE;
			if (reconfirmationDue({ now, lastConfirmedAt: r.lastConfirmedAt, reconfirmSentAt: r.reconfirmSentAt, settings }) !== 'send')
				return NONE;
			// Au plus un message par jour, alertes comprises.
			const { lastSentAt } = await this.history(tx, id, now);
			if (lastSentAt && isoDay(lastSentAt) === isoDay(now)) return NONE;
			const messageId = newId();
			const idempotencyKey = `reconfirm:${id}:${isoDay(now)}`;
			const inserted = await tx
				.insert(searchAlertMessages)
				.values({
					id: messageId,
					searchRequestId: id,
					channel: 'sms',
					kind: 'reconfirm',
					idempotencyKey,
					costFcfa: settings.smsPriceFcfa,
					status: 'sending',
					createdAt: now
				})
				.onConflictDoNothing({ target: searchAlertMessages.idempotencyKey })
				.returning({ id: searchAlertMessages.id });
			if (!inserted.length) return NONE;
			await tx.update(searchRequests).set({ reconfirmSentAt: now }).where(eq(searchRequests.id, id));
			return {
				kind: 'ready',
				purpose: 'reconfirm',
				messageId,
				requestId: id,
				channel: 'sms',
				idempotencyKey,
				token: await this.newLink(tx, id),
				count: 0,
				similarOnly: false
			};
		});
	}

	// ---------------------------------------------------------------- conservation

	/**
	 * Demande jamais confirmée : effacée. En pause depuis 6 mois ou arrêtée depuis 30 jours : nom, numéro, compte, jetons
	 * et abonnements effacés ; critères, rapprochements et messages gardés, anonymes (statistiques).
	 */
	async retention(now = new Date()): Promise<{ deleted: number; anonymized: number }> {
		const settings = await this.requests.settings();
		const cutoff = (ms: number) => new Date(now.getTime() - ms);
		const rows = await this.requests.scope((tx) =>
			tx
				.select({
					id: searchRequests.id,
					status: searchRequests.status,
					createdAt: searchRequests.createdAt,
					pausedAt: searchRequests.pausedAt,
					stoppedAt: searchRequests.stoppedAt
				})
				.from(searchRequests)
				.where(
					or(
						and(
							eq(searchRequests.status, 'pending_verification'),
							lte(searchRequests.createdAt, cutoff(settings.pendingTtlHours * 3_600_000))
						),
						and(eq(searchRequests.status, 'paused'), lte(searchRequests.pausedAt, cutoff(settings.retentionPausedDays * DAY_MS))),
						and(eq(searchRequests.status, 'stopped'), lte(searchRequests.stoppedAt, cutoff(settings.retentionStoppedDays * DAY_MS)))
					)
				)
				.limit(1_000)
		);
		let deleted = 0;
		let anonymized = 0;
		for (const r of rows) {
			const since = r.status === 'paused' ? r.pausedAt : r.status === 'stopped' ? r.stoppedAt : r.createdAt;
			if (!since) continue;
			const decision = retentionDue({ status: r.status, since, now, settings });
			if (decision === 'delete') {
				const d = await this.requests.scope((tx) =>
					tx
						.delete(searchRequests)
						.where(and(eq(searchRequests.id, r.id), eq(searchRequests.status, 'pending_verification')))
						.returning({ id: searchRequests.id })
				);
				deleted += d.length;
			} else if (decision === 'anonymize') {
				await this.requests.scope(async (tx) => {
					await tx.delete(searchRequestTokens).where(eq(searchRequestTokens.searchRequestId, r.id));
					await tx.delete(searchPushSubscriptions).where(eq(searchPushSubscriptions.searchRequestId, r.id));
					await tx
						.update(searchRequests)
						.set({ status: 'anonymized', name: null, phone: null, userId: null, anonymizedAt: now })
						.where(and(eq(searchRequests.id, r.id), eq(searchRequests.status, r.status)));
				});
				anonymized++;
			}
		}
		if (deleted || anonymized) this.logger.info({ deleted, anonymized }, 'Conservation des demandes de recherche');
		return { deleted, anonymized };
	}
}
