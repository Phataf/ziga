/**
 * Demandes de recherche de la vitrine (lot 12 bis, D31, migration 0032) : tables de la plateforme, sans
 * `organization_id`. La migration SQL fait foi : RLS forcée, portée `app.platform_scope = 'search'` jamais ouverte dans
 * un contexte d'organisation, droits réduits, file écrite par la base seule.
 * Lues et écrites par le seul sous-domaine `modules/listings/search-requests` (test d'architecture et ESLint) ; pas
 * exportées par l'index du schéma.
 */
import type { ListingOperation } from '@ziga/shared/listings';
import type { RelaxedCriterion, SearchAlertSettings, SearchCriteria, SearchRequestStatus } from '@ziga/shared/search-match';
import { bigint, boolean, customType, jsonb, pgTable, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

export const searchAlertSettings = pgTable('search_alert_settings', {
	id: boolean('id').primaryKey().default(true),
	settings: jsonb('settings').$type<SearchAlertSettings>().notNull(),
	updatedAt: tstz('updated_at').notNull().defaultNow(),
	updatedBy: uuid('updated_by')
});

export const searchRequests = pgTable('search_requests', {
	id: uuid('id').primaryKey(),
	status: text('status').$type<SearchRequestStatus>().notNull(),
	criteria: jsonb('criteria').$type<SearchCriteria>().notNull(),
	operation: text('operation').$type<ListingOperation>().notNull(),
	communeIds: text('commune_ids').array().notNull(),
	budgetMax: bigint('budget_max', { mode: 'number' }).notNull(),
	bedroomsMin: smallint('bedrooms_min'),
	name: text('name'),
	phone: text('phone'),
	consentVersion: smallint('consent_version'),
	verifiedAt: tstz('verified_at'),
	lastConfirmedAt: tstz('last_confirmed_at'),
	reconfirmSentAt: tstz('reconfirm_sent_at'),
	pausedAt: tstz('paused_at'),
	stoppedAt: tstz('stopped_at'),
	anonymizedAt: tstz('anonymized_at'),
	userId: uuid('user_id'),
	createdAt: tstz('created_at').notNull().defaultNow(),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

export const searchRequestTokens = pgTable('search_request_tokens', {
	id: uuid('id').primaryKey(),
	searchRequestId: uuid('search_request_id').notNull(),
	tokenHash: bytea('token_hash').notNull(),
	createdAt: tstz('created_at').notNull().defaultNow(),
	revokedAt: tstz('revoked_at')
});

export type SearchMatchState = 'pending' | 'sent' | 'shown' | 'interested' | 'dismissed' | 'withdrawn';

export const searchAlertMatches = pgTable('search_alert_matches', {
	id: uuid('id').primaryKey(),
	searchRequestId: uuid('search_request_id').notNull(),
	listingId: uuid('listing_id').notNull(),
	listingOrganizationId: uuid('listing_organization_id').notNull(),
	listingReference: text('listing_reference').notNull(),
	kind: text('kind').$type<'exact' | 'similar'>().notNull(),
	relaxed: text('relaxed').$type<RelaxedCriterion>(),
	round: smallint('round').notNull().default(0),
	priceAtMatch: bigint('price_at_match', { mode: 'number' }).notNull(),
	state: text('state').$type<SearchMatchState>().notNull(),
	sentAt: tstz('sent_at'),
	messageId: uuid('message_id'),
	leadId: uuid('lead_id'),
	createdAt: tstz('created_at').notNull().defaultNow(),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

export const searchAlertMessages = pgTable('search_alert_messages', {
	id: uuid('id').primaryKey(),
	searchRequestId: uuid('search_request_id').notNull(),
	channel: text('channel').$type<'sms' | 'push'>().notNull(),
	kind: text('kind').$type<'alert' | 'reconfirm' | 'link'>().notNull(),
	listingIds: uuid('listing_ids').array().notNull().default([]),
	idempotencyKey: text('idempotency_key').notNull(),
	costFcfa: bigint('cost_fcfa', { mode: 'number' }).notNull(),
	status: text('status').$type<'sending' | 'sent' | 'failed'>().notNull(),
	error: text('error'),
	createdAt: tstz('created_at').notNull().defaultNow(),
	sentAt: tstz('sent_at')
});

export const searchPushSubscriptions = pgTable('search_push_subscriptions', {
	id: uuid('id').primaryKey(),
	searchRequestId: uuid('search_request_id').notNull(),
	endpoint: text('endpoint').notNull(),
	p256dh: text('p256dh').notNull(),
	auth: text('auth').notNull(),
	createdAt: tstz('created_at').notNull().defaultNow(),
	expiredAt: tstz('expired_at')
});

export const searchAlertEvents = pgTable('search_alert_events', {
	id: uuid('id').primaryKey(),
	listingId: uuid('listing_id').notNull(),
	kind: text('kind').$type<'published' | 'price_drop' | 'gone'>().notNull(),
	price: bigint('price', { mode: 'number' }),
	createdAt: tstz('created_at').notNull(),
	processedAt: tstz('processed_at')
});
