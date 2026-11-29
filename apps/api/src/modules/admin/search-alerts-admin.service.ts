/**
 * Back-office des demandes de recherche (lot 12 bis, D31), connexion `app_admin`.
 * - Tout passe par les fonctions dédiées des migrations 0032 et 0033 : réglages des alertes (motif exigé, journal avec
 *   avant et après, clés changées seulement), chiffres agrégés du mois, demandes d'un numéro, arrêt, renvoi du lien.
 *   Seul le sous-domaine des demandes nomme leurs tables dans le code (test d'architecture).
 * - Chaque geste d'assistance est journalisé avec son motif, jamais avec le numéro en entier.
 */
import { Inject, Injectable } from '@nestjs/common';
import { SEARCH_ALERT_DEFAULTS, searchAlertSettingsSchema, type SearchAlertSettings, type SearchCriteria } from '@ziga/shared/search-match';
import { linkSms, searchLinks } from '@ziga/shared/search-messages';
import { sql } from 'drizzle-orm';
import { AppError } from '../../common/app-error.js';
import { APP_CONFIG } from '../../config/config.module.js';
import type { AppConfig } from '../../config/env.js';
import { AuditService, diff } from '../audit/audit.service.js';
import { hashSearchToken, newSearchToken } from '../listings/search-requests/search-requests.service.js';
import { SMS_SENDER, type SmsSender } from '../notifications/sms-sender.js';
import { AdminDatabase } from './admin-database.service.js';
import { actorOf } from './admin.service.js';
import type { PlatformActor } from './platform.guard.js';

const NOT_FOUND = () => new AppError('SEARCH_REQUEST_NOT_FOUND', 'Aucune demande active ou en pause avec cet identifiant.', 404);

/** « +2267…33 » : assez pour reconnaître un appel, jamais le numéro en entier dans le journal. */
const masked = (phone: string) => `${phone.slice(0, 5)}…${phone.slice(-2)}`;

export interface SearchStatsView {
	month: string;
	pending: number;
	active: number;
	paused: number;
	stopped: number;
	anonymized: number;
	messages: number;
	sms: number;
	push: number;
	costFcfa: number;
	matchesSent: number;
	interested: number;
	stoppedThisMonth: number;
}

export interface SupportSearchRequestView {
	id: string;
	status: string;
	operation: string;
	criteria: SearchCriteria;
	createdAt: string;
	verifiedAt: string | null;
	lastConfirmedAt: string | null;
	messagesSent: number;
	lastMessageAt: string | null;
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

@Injectable()
export class SearchAlertsAdminService {
	constructor(
		private readonly admin: AdminDatabase,
		private readonly audit: AuditService,
		@Inject(SMS_SENDER) private readonly sms: SmsSender,
		@Inject(APP_CONFIG) private readonly config: AppConfig
	) {}

	async settings(): Promise<{ settings: SearchAlertSettings; updatedAt: string | null }> {
		return this.admin.transaction(
			async (tx) => {
				const r = await tx.execute(sql`select settings, updated_at from admin_search_alert_settings()`);
				const row = r.rows[0] as { settings: unknown; updated_at: unknown } | undefined;
				const parsed = searchAlertSettingsSchema.safeParse(row?.settings);
				return { settings: parsed.success ? parsed.data : { ...SEARCH_ALERT_DEFAULTS }, updatedAt: iso(row?.updated_at) };
			},
			{ readOnly: true }
		);
	}

	async updateSettings(actor: PlatformActor, settings: SearchAlertSettings, reason: string): Promise<{ settings: SearchAlertSettings }> {
		await this.admin.transaction(async (tx) => {
			const r = await tx.execute(
				sql`select admin_update_search_alert_settings(${JSON.stringify(settings)}::jsonb, ${actor.userId}::uuid) as previous`
			);
			const before = (r.rows[0] as { previous: SearchAlertSettings | null } | undefined)?.previous ?? { ...SEARCH_ALERT_DEFAULTS };
			const changes = diff(before as Record<string, unknown>, settings);
			await this.audit.record(tx, {
				actor: actorOf(actor),
				action: 'search_alerts.settings_update',
				objectType: 'search_alert_settings',
				before: changes?.before ?? {},
				after: { ...(changes?.after ?? {}), reason },
				origin: 'admin'
			});
		});
		return { settings };
	}

	async stats(month: string): Promise<SearchStatsView> {
		const row = await this.admin.transaction(
			async (tx) => (await tx.execute(sql`select * from admin_search_stats(${`${month}-01`}::date)`)).rows[0] as Record<string, unknown>,
			{ readOnly: true }
		);
		const n = (key: string) => Number(row[key] ?? 0);
		return {
			month,
			pending: n('pending'),
			active: n('active'),
			paused: n('paused'),
			stopped: n('stopped'),
			anonymized: n('anonymized'),
			messages: n('messages'),
			sms: n('sms'),
			push: n('push'),
			costFcfa: n('cost_fcfa'),
			matchesSent: n('matches_sent'),
			interested: n('interested'),
			stoppedThisMonth: n('stopped_this_month')
		};
	}

	async lookup(actor: PlatformActor, phone: string, reason: string): Promise<{ requests: SupportSearchRequestView[] }> {
		const requests = await this.admin.transaction(async (tx) => {
			const r = await tx.execute(sql`select * from admin_search_requests_by_phone(${phone})`);
			const rows = (r.rows as Record<string, unknown>[]).map((x) => ({
				id: x.id as string,
				status: x.status as string,
				operation: x.operation as string,
				criteria: x.criteria as SearchCriteria,
				createdAt: iso(x.created_at)!,
				verifiedAt: iso(x.verified_at),
				lastConfirmedAt: iso(x.last_confirmed_at),
				messagesSent: Number(x.messages_sent ?? 0),
				lastMessageAt: iso(x.last_message_at)
			}));
			await this.audit.record(tx, {
				actor: actorOf(actor),
				action: 'search_request.support_lookup',
				objectType: 'search_request',
				after: { reason, phone: masked(phone), found: rows.length },
				origin: 'admin'
			});
			return rows;
		});
		return { requests };
	}

	async stop(actor: PlatformActor, id: string, reason: string): Promise<void> {
		await this.admin.transaction(async (tx) => {
			const r = await tx.execute(sql`select admin_stop_search_request(${id}::uuid) as status`);
			if (!(r.rows[0] as { status: string | null } | undefined)?.status) throw NOT_FOUND();
			await this.audit.record(tx, {
				actor: actorOf(actor),
				action: 'search_request.support_stop',
				objectType: 'search_request',
				objectId: id,
				after: { reason, status: 'stopped' },
				origin: 'admin'
			});
		});
	}

	/** Nouveau lien personnel, les anciens révoqués ; le SMS part une fois la transaction validée. */
	async resendLink(actor: PlatformActor, id: string, reason: string): Promise<void> {
		const token = newSearchToken();
		const phone = await this.admin.transaction(async (tx) => {
			const r = await tx.execute(sql`select admin_rotate_search_request_token(${id}::uuid, ${hashSearchToken(token)}) as phone`);
			const target = (r.rows[0] as { phone: string | null } | undefined)?.phone;
			if (!target) throw NOT_FOUND();
			await this.audit.record(tx, {
				actor: actorOf(actor),
				action: 'search_request.support_link',
				objectType: 'search_request',
				objectId: id,
				after: { reason },
				origin: 'admin'
			});
			return target;
		});
		const origin = (this.config.WEB_PUBLIC_URL ?? this.config.CORS_ORIGINS[0]!).replace(/\/$/, '');
		await this.sms.send(phone, linkSms(searchLinks(origin, token)));
	}
}
