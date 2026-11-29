/**
 * Demandes de recherche de la vitrine (lot 12 bis, D31) : parcours sans compte.
 *
 * Les tables sont de la plateforme, sans organisation (migration 0032) : elles ne se lisent que dans la portée
 * `app.platform_scope = 'search'` (withSearchScope), jamais dans un contexte d'organisation. Aucune organisation ne voit
 * une demande : elle ne reçoit les coordonnées d'un visiteur que par « Ça m'intéresse » sur une de ses annonces, comme
 * prospect `search_alert`, dans sa propre transaction (règle 15).
 *
 * - Création : vitrine ouverte, `listings.search_alerts` ouvert, mobile +226, consentement, champ piège et délai minimal
 *   (même réponse qu'une personne, rien de créé), code SMS (plafond global par heure, module identity).
 * - Confirmation : jeton du lien personnel (stocké haché), annonces déjà en ligne qui correspondent (état `shown`,
 *   jamais envoyées), rattachement automatique au compte du même numéro vérifié.
 * - Lien personnel : lire ne change rien ; modifier ou « Ça m'intéresse » vaut confirmation ; un lien révoqué ne
 *   montre plus rien mais arrête encore (réponse 5) ; l'arrêt marche toujours, interrupteur coupé compris (règle 10).
 */
import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { newId } from '@ziga/shared/ids';
import { contactVerdict, whatsappUrl } from '@ziga/shared/listings';
import {
	matchListing,
	SEARCH_ALERT_DEFAULTS,
	searchAlertSettingsSchema,
	type SearchAlertSettings,
	type SearchCriteria,
	type SearchInterestResult,
	type PushSubscriptionData,
	type SearchMatchView,
	type SearchRequestCreateData,
	type SearchRequestRevokedView,
	type SearchRequestView
} from '@ziga/shared/search-match';
import { SEARCH_CONSENT_VERSION, SEARCH_TOKEN_LENGTH, searchSummaryText } from '@ziga/shared/search-messages';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { AppError } from '../../../common/app-error.js';
import { fromDatabaseError } from '../../../common/db-errors.js';
import { APP_CONFIG } from '../../../config/config.module.js';
import type { AppConfig } from '../../../config/env.js';
import { DatabaseService } from '../../../db/database.module.js';
import type { Tx } from '../../../db/database.js';
import {
	searchAlertMatches,
	searchAlertSettings,
	searchPushSubscriptions,
	searchRequestTokens,
	searchRequests
} from '../../../db/schema/search-requests.js';
import { FeaturesService } from '../../features/features.service.js';
import { AuthService } from '../../identity/auth.service.js';
import { PUSH_SENDER, type PushSender } from '../../notifications/push-sender.js';
import { ContactTokens } from '../contact-token.js';
import { LeadsService } from '../leads.service.js';
import { ShowcaseService } from '../showcase.service.js';

type RequestRow = typeof searchRequests.$inferSelect;

/** Contexte des jetons du formulaire « Je cherche un logement » et de « Retrouver mes demandes ». */
export const SEARCH_FORM_CONTEXT = 'search-request';

const NOT_FOUND = () => new AppError('SEARCH_REQUEST_NOT_FOUND', 'Cette demande est introuvable.', 404);
const UNKNOWN_LINK = () => new AppError('SEARCH_LINK_UNKNOWN', 'Ce lien ne correspond à aucune demande.', 404);
const REVOKED = () => new AppError('SEARCH_LINK_REVOKED', 'Ce lien a été remplacé : utilisez le dernier lien reçu.', 410);
const CLOSED = () =>
	new AppError('FEATURE_DISABLED', 'Les demandes de recherche sont momentanément fermées : revenez dans un instant.', 403);

export const hashSearchToken = (token: string) => createHash('sha256').update(token).digest();
/** Jeton du lien personnel (16 caractères base64url) ; seule son empreinte est enregistrée. */
export const newSearchToken = () => randomBytes((SEARCH_TOKEN_LENGTH * 3) / 4).toString('base64url');

@Injectable()
export class SearchRequestsService {
	readonly formTokens: ContactTokens;

	constructor(
		private readonly database: DatabaseService,
		private readonly showcase: ShowcaseService,
		private readonly auth: AuthService,
		private readonly leads: LeadsService,
		private readonly features: FeaturesService,
		@Inject(PUSH_SENDER) private readonly push: PushSender,
		@Inject(APP_CONFIG) private readonly config: AppConfig
	) {
		this.formTokens = new ContactTokens(config.SHOWCASE_FORM_SECRET);
	}

	// ---------------------------------------------------------------- portée, réglages, interrupteur

	/**
	 * Transaction dans la portée des demandes : `app.platform_scope = 'search'`, et jamais d'organisation (ni de
	 * personne) dans la même transaction. La politique RLS exige les deux (migration 0032).
	 */
	scope<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
		return this.database.withTransaction(async (tx) => {
			await tx.execute(
				sql`select set_config('app.platform_scope', 'search', true), set_config('app.organization_id', '', true), set_config('app.user_id', '', true)`
			);
			return fn(tx);
		});
	}

	async settings(tx?: Tx): Promise<SearchAlertSettings> {
		const read = async (t: Tx) => (await t.select({ settings: searchAlertSettings.settings }).from(searchAlertSettings).limit(1))[0];
		const row = tx ? await read(tx) : await this.database.withTransaction(read);
		const parsed = searchAlertSettingsSchema.safeParse(row?.settings);
		return parsed.success ? parsed.data : { ...SEARCH_ALERT_DEFAULTS };
	}

	/** `listings.search_alerts` (interrupteur global) : coupé, aucune nouvelle demande ni action, l'arrêt reste possible. */
	async enabled(): Promise<boolean> {
		return (await this.features.resolve('listings.search_alerts', null, null)).enabled;
	}

	private async assertEnabled(): Promise<void> {
		if (!(await this.enabled())) throw CLOSED();
	}

	formToken(): string {
		return this.formTokens.issue(SEARCH_FORM_CONTEXT);
	}

	/** Champ piège et délai minimal : `null` si la personne passe, sinon la décision. */
	private verdict(input: { website: string; token: string }, now: number): 'robot' | 'expired' | null {
		const issuedAt = this.formTokens.issuedAt(input.token, SEARCH_FORM_CONTEXT);
		const v = issuedAt === null ? 'expired' : contactVerdict({ website: input.website, issuedAt, now });
		if (v === 'honeypot' || v === 'too_fast') return 'robot';
		return v === 'expired' ? 'expired' : null;
	}

	// ---------------------------------------------------------------- création et confirmation

	async create(input: SearchRequestCreateData, ip: string, now = Date.now()): Promise<{ id: string }> {
		await this.showcase.assertOpen();
		await this.assertEnabled();
		await this.showcase.limit('search-request-ip', ip, this.config.SHOWCASE_CONTACT_PER_IP, 10 * 60_000);
		const verdict = this.verdict(input, now);
		// Un robot reçoit la même réponse qu'une personne ; rien n'est créé ni envoyé.
		if (verdict === 'robot') return { id: newId() };
		if (verdict === 'expired')
			throw new AppError('SEARCH_FORM_EXPIRED', 'Ce formulaire a expiré : rechargez la page, puis renvoyez votre demande.', 400);
		const id = newId();
		const c = input.criteria;
		await this.scope((tx) =>
			tx.insert(searchRequests).values({
				id,
				status: 'pending_verification',
				criteria: c,
				operation: c.operation,
				communeIds: [...new Set(c.places.map((p) => p.communeId))],
				budgetMax: c.budgetMax,
				bedroomsMin: c.bedroomsMin,
				name: input.name,
				phone: input.phone
			})
		);
		try {
			const settings = await this.settings();
			await this.auth.sendSearchCode({
				phone: input.phone,
				purpose: 'search_request',
				searchRequestId: id,
				globalPerHour: settings.searchCodesPerHour,
				ip
			});
		} catch (error) {
			// Aucun code envoyé : la demande en attente n'a plus d'usage.
			await this.scope((tx) => tx.delete(searchRequests).where(eq(searchRequests.id, id)));
			throw error;
		}
		return { id };
	}

	/** Nouveau code pour une demande en attente (mêmes limites que le premier). */
	async resend(id: string, ip: string): Promise<void> {
		const row = await this.scope(async (tx) => (await tx.select().from(searchRequests).where(eq(searchRequests.id, id)).limit(1))[0]);
		if (!row || row.status !== 'pending_verification' || !row.phone) throw NOT_FOUND();
		const settings = await this.settings();
		await this.auth.sendSearchCode({
			phone: row.phone,
			purpose: 'search_request',
			searchRequestId: id,
			globalPerHour: settings.searchCodesPerHour,
			ip
		});
	}

	async verify(id: string, code: string, ip: string): Promise<{ token: string; request: SearchRequestView }> {
		await this.assertEnabled();
		const pending = await this.scope(async (tx) => (await tx.select().from(searchRequests).where(eq(searchRequests.id, id)).limit(1))[0]);
		if (!pending || pending.status !== 'pending_verification' || !pending.phone) throw NOT_FOUND();
		const ok = await this.auth.consumeSearchCode({ phone: pending.phone, purpose: 'search_request', searchRequestId: id, code, ip });
		if (!ok) throw new AppError('SEARCH_CODE_INVALID', 'Code incorrect ou expiré : vérifiez le SMS, ou demandez un nouveau code.', 400);
		const userId = await this.auth.verifiedUserIdByPhone(pending.phone);
		const token = newSearchToken();
		const now = new Date();
		const shown = await this.initialMatches(pending.criteria);
		const row = await this.scope(async (tx) => {
			try {
				await tx
					.update(searchRequests)
					.set({ status: 'active', verifiedAt: now, consentVersion: SEARCH_CONSENT_VERSION, lastConfirmedAt: now, userId })
					.where(eq(searchRequests.id, id));
			} catch (error) {
				throw fromDatabaseError(error) ?? error;
			}
			await tx.insert(searchRequestTokens).values({ id: newId(), searchRequestId: id, tokenHash: hashSearchToken(token) });
			// Annonces déjà en ligne : affichées sur la page de confirmation, jamais envoyées par SMS (état `shown`).
			if (shown.length) {
				await tx
					.insert(searchAlertMatches)
					.values(shown.map((m) => ({ ...m, id: newId(), searchRequestId: id, state: 'shown' as const })))
					.onConflictDoNothing();
			}
			return (await tx.select().from(searchRequests).where(eq(searchRequests.id, id)).limit(1))[0]!;
		});
		return { token, request: await this.view(row) };
	}

	/** Annonces visibles qui correspondent à des critères (exactes et similaires). */
	private async initialMatches(criteria: SearchCriteria) {
		const settings = await this.settings();
		const candidates = await this.showcase.searchCandidates({
			operation: criteria.operation,
			communeIds: [...new Set(criteria.places.map((p) => p.communeId))],
			maxPrice: Math.floor((criteria.budgetMax * (100 + settings.budgetTolerancePct)) / 100)
		});
		return candidates.flatMap((c) => {
			const m = matchListing(criteria, c.candidate, settings);
			return m
				? [
						{
							listingId: c.listingId,
							listingOrganizationId: c.organizationId,
							listingReference: c.reference,
							kind: m.kind,
							relaxed: m.relaxed,
							priceAtMatch: c.price
						}
					]
				: [];
		});
	}

	// ---------------------------------------------------------------- lien personnel

	/** La demande d'un jeton, et si ce jeton est révoqué ; jeton inconnu : 404. */
	private async byToken(token: string): Promise<{ row: RequestRow; revoked: boolean }> {
		if (!/^[A-Za-z0-9_-]{16}$/.test(token)) throw UNKNOWN_LINK();
		const found = await this.scope(async (tx) => {
			const [t] = await tx
				.select({ requestId: searchRequestTokens.searchRequestId, revokedAt: searchRequestTokens.revokedAt })
				.from(searchRequestTokens)
				.where(eq(searchRequestTokens.tokenHash, hashSearchToken(token)))
				.limit(1);
			if (!t) return null;
			const [row] = await tx.select().from(searchRequests).where(eq(searchRequests.id, t.requestId)).limit(1);
			return row ? { row, revoked: t.revokedAt !== null } : null;
		});
		if (!found) throw UNKNOWN_LINK();
		return found;
	}

	private async active(token: string): Promise<RequestRow> {
		const { row, revoked } = await this.byToken(token);
		if (revoked) throw REVOKED();
		return row;
	}

	async get(token: string): Promise<SearchRequestView | SearchRequestRevokedView> {
		const { row, revoked } = await this.byToken(token);
		return revoked ? { revoked: true } : this.view(row);
	}

	private async setStatus(row: RequestRow, set: Partial<RequestRow>): Promise<RequestRow> {
		return this.scope(async (tx) => {
			try {
				await tx.update(searchRequests).set(set).where(eq(searchRequests.id, row.id));
			} catch (error) {
				throw fromDatabaseError(error) ?? error;
			}
			return (await tx.select().from(searchRequests).where(eq(searchRequests.id, row.id)).limit(1))[0]!;
		});
	}

	private assertOpenRequest(row: RequestRow): void {
		if (row.status !== 'active' && row.status !== 'paused')
			throw new AppError('SEARCH_REQUEST_STOPPED', 'Cette demande est arrêtée : laissez une nouvelle demande pour être prévenu.', 409);
	}

	/** Modification : vaut confirmation « toujours en recherche ». */
	async update(token: string, input: { criteria?: SearchCriteria; name?: string | null }): Promise<SearchRequestView> {
		await this.assertEnabled();
		const row = await this.active(token);
		this.assertOpenRequest(row);
		const c = input.criteria;
		const updated = await this.setStatus(row, {
			...(c
				? {
						criteria: c,
						operation: c.operation,
						communeIds: [...new Set(c.places.map((p) => p.communeId))],
						budgetMax: c.budgetMax,
						bedroomsMin: c.bedroomsMin
					}
				: {}),
			...(input.name !== undefined ? { name: input.name } : {}),
			lastConfirmedAt: new Date()
		});
		return this.view(updated);
	}

	async pause(token: string): Promise<SearchRequestView> {
		const row = await this.active(token);
		if (row.status !== 'active') this.assertOpenRequest(row);
		return this.view(row.status === 'paused' ? row : await this.setStatus(row, { status: 'paused', pausedAt: new Date() }));
	}

	/** Relance (et « Oui » de la reconfirmation) : la demande repart pour 90 jours. */
	async resume(token: string): Promise<SearchRequestView> {
		await this.assertEnabled();
		const row = await this.active(token);
		this.assertOpenRequest(row);
		return this.view(await this.setStatus(row, { status: 'active', pausedAt: null, lastConfirmedAt: new Date() }));
	}

	/** « Je ne suis plus intéressé » : marche toujours, même lien révoqué ou interrupteur coupé (règle 10). */
	async stop(token: string): Promise<SearchRequestView> {
		const { row } = await this.byToken(token);
		const stopped =
			row.status === 'active' || row.status === 'paused' ? await this.setStatus(row, { status: 'stopped', stoppedAt: new Date() }) : row;
		return this.view(stopped);
	}

	/** « Arrêter tous mes messages » : toutes les demandes actives ou en pause du numéro. */
	async stopAll(token: string): Promise<{ stopped: number }> {
		const { row } = await this.byToken(token);
		if (!row.phone) return { stopped: 0 };
		const phone = row.phone;
		const stopped = await this.scope(async (tx) => {
			const r = await tx
				.update(searchRequests)
				.set({ status: 'stopped', stoppedAt: new Date() })
				.where(and(eq(searchRequests.phone, phone), inArray(searchRequests.status, ['active', 'paused'])))
				.returning({ id: searchRequests.id });
			return r.length;
		});
		return { stopped };
	}

	// ---------------------------------------------------------------- notifications du navigateur

	/** Clé publique VAPID ; `null` : la page ne propose pas les notifications (SMS seul). */
	pushKey(): { publicKey: string | null } {
		return { publicKey: this.push.publicKey };
	}

	/** Abonnement du navigateur à une demande ouverte ; le même navigateur abonné de nouveau : une seule ligne. */
	async subscribePush(token: string, sub: PushSubscriptionData): Promise<void> {
		await this.assertEnabled();
		const row = await this.active(token);
		this.assertOpenRequest(row);
		await this.scope((tx) =>
			tx
				.insert(searchPushSubscriptions)
				.values({ id: newId(), searchRequestId: row.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth })
				.onConflictDoUpdate({
					target: [searchPushSubscriptions.searchRequestId, searchPushSubscriptions.endpoint],
					set: { expiredAt: null }
				})
		);
	}

	/** Désabonnement : comme l'arrêt, possible depuis un lien révoqué et interrupteur coupé. */
	async unsubscribePush(token: string, endpoint: string): Promise<void> {
		const { row } = await this.byToken(token);
		await this.scope((tx) =>
			tx
				.update(searchPushSubscriptions)
				.set({ expiredAt: new Date() })
				.where(
					and(
						eq(searchPushSubscriptions.searchRequestId, row.id),
						eq(searchPushSubscriptions.endpoint, endpoint),
						isNull(searchPushSubscriptions.expiredAt)
					)
				)
		);
	}

	// ---------------------------------------------------------------- « Ça m'intéresse », « Pas pour moi »

	private async match(row: RequestRow, matchId: string) {
		const [m] = await this.scope((tx) =>
			tx
				.select()
				.from(searchAlertMatches)
				.where(and(eq(searchAlertMatches.id, matchId), eq(searchAlertMatches.searchRequestId, row.id)))
				.limit(1)
		);
		if (!m) throw new AppError('SEARCH_MATCH_NOT_FOUND', 'Cette annonce ne figure pas dans votre demande.', 404);
		return m;
	}

	/**
	 * Prospect `search_alert` chez l'organisation de l'annonce, et chez elle seule, une seule fois par demande et par
	 * annonce. Formulaire de contact fermé pour elle : pas de prospect, ses moyens de contact (ceux de la page de
	 * l'annonce). Vaut confirmation « toujours en recherche ».
	 */
	async interested(token: string, matchId: string): Promise<SearchInterestResult> {
		await this.assertEnabled();
		const row = await this.active(token);
		this.assertOpenRequest(row);
		const m = await this.match(row, matchId);
		if (m.state === 'interested' && m.leadId) return { lead: 'created' };
		const target = await this.showcase.searchInterestTarget(m.listingId);
		if (!target) throw new AppError('LISTING_GONE', 'Ce logement n’est plus disponible.', 410);
		if (!target.contactEnabled) {
			return {
				lead: 'unavailable',
				contact: { phone: target.phone, whatsapp: target.phone ? whatsappUrl(target.phone, `Annonce ${m.listingReference}`) : null }
			};
		}
		const placeNames = await this.showcase.placeLabels(row.criteria.places);
		const summary = searchSummaryText({
			operation: row.operation,
			placeNames,
			bedroomsMin: row.bedroomsMin,
			budgetMax: row.budgetMax
		});
		const { leadId } = await this.database.withOrganization(target.organizationId, (tx) =>
			this.leads.fromShowcase(tx, target.organizationId, {
				listingId: m.listingId,
				name: row.name ?? 'Visiteur de la vitrine',
				phone: row.phone!,
				message: `Demande de recherche : ${summary}.`,
				source: 'search_alert'
			})
		);
		await this.scope(async (tx) => {
			await tx
				.update(searchAlertMatches)
				.set({ state: 'interested', leadId, updatedAt: new Date() })
				.where(eq(searchAlertMatches.id, m.id));
			await tx.update(searchRequests).set({ lastConfirmedAt: new Date() }).where(eq(searchRequests.id, row.id));
		});
		return { lead: 'created' };
	}

	/** « Pas pour moi » : l'annonce sort des messages ; rien n'est transmis à l'organisation. */
	async dismiss(token: string, matchId: string): Promise<SearchRequestView> {
		const row = await this.active(token);
		const m = await this.match(row, matchId);
		if (m.state !== 'interested') {
			await this.scope((tx) =>
				tx.update(searchAlertMatches).set({ state: 'dismissed', updatedAt: new Date() }).where(eq(searchAlertMatches.id, m.id))
			);
		}
		return this.view(row);
	}

	// ---------------------------------------------------------------- « Retrouver mes demandes »

	/** Même réponse que le numéro ait des demandes ou non ; un code seulement s'il en a. */
	async find(input: { phone: string; website: string; token: string }, ip: string, now = Date.now()): Promise<void> {
		await this.showcase.limit('search-find-ip', ip, this.config.SHOWCASE_CONTACT_PER_IP, 10 * 60_000);
		const verdict = this.verdict(input, now);
		if (verdict === 'robot') return;
		if (verdict === 'expired')
			throw new AppError('SEARCH_FORM_EXPIRED', 'Ce formulaire a expiré : rechargez la page, puis recommencez.', 400);
		const has = await this.scope(
			async (tx) =>
				(
					await tx
						.select({ id: searchRequests.id })
						.from(searchRequests)
						.where(and(eq(searchRequests.phone, input.phone), inArray(searchRequests.status, ['active', 'paused'])))
						.limit(1)
				).length > 0
		);
		if (!has) return;
		const settings = await this.settings();
		await this.auth.sendSearchCode({ phone: input.phone, purpose: 'find_requests', globalPerHour: settings.searchCodesPerHour, ip });
	}

	/** Nouveaux liens pour toutes les demandes actives ou en pause du numéro ; les anciens sont révoqués. */
	async findVerify(phone: string, code: string, ip: string): Promise<{ requests: { id: string; token: string; status: string }[] }> {
		const ok = await this.auth.consumeSearchCode({ phone, purpose: 'find_requests', code, ip });
		if (!ok) throw new AppError('SEARCH_CODE_INVALID', 'Code incorrect ou expiré : vérifiez le SMS, ou demandez un nouveau code.', 400);
		const requests = await this.scope(async (tx) => {
			const rows = await tx
				.select({ id: searchRequests.id, status: searchRequests.status })
				.from(searchRequests)
				.where(and(eq(searchRequests.phone, phone), inArray(searchRequests.status, ['active', 'paused'])))
				.orderBy(desc(searchRequests.createdAt));
			const out: { id: string; token: string; status: string }[] = [];
			for (const r of rows) {
				const token = newSearchToken();
				await tx
					.update(searchRequestTokens)
					.set({ revokedAt: new Date() })
					.where(and(eq(searchRequestTokens.searchRequestId, r.id), isNull(searchRequestTokens.revokedAt)));
				await tx.insert(searchRequestTokens).values({ id: newId(), searchRequestId: r.id, tokenHash: hashSearchToken(token) });
				out.push({ id: r.id, token, status: r.status });
			}
			return out;
		});
		return { requests };
	}

	// ---------------------------------------------------------------- compte

	/**
	 * « Mes demandes » d'un compte : celles de son numéro vérifié, rattachées automatiquement au passage (choix validé
	 * par le porteur). Le numéro d'un compte est vérifié à l'inscription (lot 02).
	 */
	async mine(userId: string): Promise<SearchRequestView[]> {
		const me = await this.auth.me(userId);
		const verified = await this.auth.verifiedUserIdByPhone(me.phone);
		if (verified !== userId) return [];
		const rows = await this.scope(async (tx) => {
			await tx
				.update(searchRequests)
				.set({ userId })
				.where(
					and(
						eq(searchRequests.phone, me.phone),
						isNull(searchRequests.userId),
						inArray(searchRequests.status, ['active', 'paused', 'stopped'])
					)
				);
			return tx
				.select()
				.from(searchRequests)
				.where(and(eq(searchRequests.userId, userId), inArray(searchRequests.status, ['active', 'paused', 'stopped'])))
				.orderBy(desc(searchRequests.createdAt));
		});
		return Promise.all(rows.map((r) => this.view(r)));
	}

	// ---------------------------------------------------------------- vue

	private async view(row: RequestRow): Promise<SearchRequestView> {
		const matches = await this.scope((tx) =>
			tx
				.select()
				.from(searchAlertMatches)
				.where(and(eq(searchAlertMatches.searchRequestId, row.id), inArray(searchAlertMatches.state, ['sent', 'shown', 'interested'])))
				.orderBy(desc(searchAlertMatches.createdAt))
		);
		// Une même annonce, signalée de nouveau après une baisse de prix : une seule ligne, la plus récente.
		const latest = new Map<string, (typeof matches)[number]>();
		for (const m of matches) if (!latest.has(m.listingId)) latest.set(m.listingId, m);
		const cards = await this.showcase.searchCards([...latest.keys()]);
		const settings = await this.settings();
		const candidates = latest.size
			? await this.showcase.searchCandidates({
					operation: row.operation,
					communeIds: row.communeIds,
					maxPrice: Number.MAX_SAFE_INTEGER,
					listingIds: [...latest.keys()]
				})
			: [];
		const views: SearchMatchView[] = [...latest.values()].map((m) => {
			const c = candidates.find((x) => x.listingId === m.listingId);
			const r = c ? matchListing(row.criteria, c.candidate, settings) : null;
			return {
				id: m.id,
				state: m.state,
				kind: m.kind,
				relaxed: m.relaxed,
				detail: r?.detail ?? null,
				listing: cards.get(m.listingId) ?? null
			};
		});
		return {
			id: row.id,
			status: row.status,
			criteria: row.criteria,
			placeNames: await this.showcase.placeLabels(row.criteria.places),
			name: row.name,
			createdAt: row.createdAt.toISOString(),
			reconfirmPending: !!row.reconfirmSentAt && !!row.lastConfirmedAt && row.reconfirmSentAt > row.lastConfirmedAt,
			matches: views
		};
	}
}
