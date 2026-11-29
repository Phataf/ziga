/**
 * Recherches des clients d'une organisation (lot 12 bis, D31) : table métier `client_searches`, sous la RLS de
 * l'organisation, synchronisée vers l'appareil (le rapprochement avec les unités se fait sur l'appareil). Aucune
 * demande de la vitrine n'y entre jamais, et aucune recherche n'en sort vers la plateforme (règle 15).
 * - Permissions : `client_search.read` (lecture, profil lecture compris), `client_search.manage` (noter, modifier) ;
 *   interrupteur `leads.client_searches` sur chaque route et sur l'envoi depuis l'appareil.
 * - Agent de terrain : la recherche qu'il note lui est affectée ; il ne voit et ne modifie que les siennes ; seule la
 *   direction ou la gestion affecte (comme les prospects).
 * - Jamais supprimée : trouvée ou abandonnée. Journal d'audit sans nom ni numéro du client.
 */
import { Injectable } from '@nestjs/common';
import type { ClientSearchCreateData, ClientSearchUpdateData, ClientSearchView } from '@ziga/shared/search-match';
import { and, desc, eq } from 'drizzle-orm';
import { AppError } from '../../common/app-error.js';
import { fromDatabaseError } from '../../common/db-errors.js';
import { RequestContext } from '../../common/request-context.js';
import { clientSearches } from '../../db/schema/listings.js';
import { AuditService, diff, type AuditActor } from '../audit/audit.service.js';

type Row = typeof clientSearches.$inferSelect;

const NOT_FOUND = () => new AppError('CLIENT_SEARCH_NOT_FOUND', 'Recherche introuvable.', 404);
/** Tolérance d'horloge de l'appareil pour la date de l'accord du client. */
const CLOCK_SKEW_MS = 5 * 60_000;

function view(r: Row): ClientSearchView {
	return {
		id: r.id,
		organizationId: r.organizationId,
		criteria: r.criteria,
		name: r.name,
		phone: r.phone,
		leadId: r.leadId,
		assignedMemberId: r.assignedMemberId,
		status: r.status,
		contactConsentAt: r.contactConsentAt?.toISOString() ?? null,
		createdBy: r.createdBy,
		createdAt: r.createdAt.toISOString(),
		updatedAt: r.updatedAt.toISOString()
	};
}

async function db<T>(fn: () => Promise<T>): Promise<T> {
	try {
		return await fn();
	} catch (error) {
		throw fromDatabaseError(error) ?? error;
	}
}

function consentDate(value: string | null): Date | null {
	if (value === null) return null;
	const at = new Date(value);
	if (at.getTime() > Date.now() + CLOCK_SKEW_MS)
		throw new AppError('CLIENT_SEARCH_CONSENT_FUTURE', 'La date de l’accord du client ne peut pas être dans le futur.', 400);
	return at;
}

/** Ce que le journal garde : jamais le nom ni le numéro du client. */
const journaled = (r: Pick<Row, 'status' | 'assignedMemberId' | 'leadId' | 'contactConsentAt' | 'criteria'>) => ({
	status: r.status,
	assignedMemberId: r.assignedMemberId,
	leadId: r.leadId,
	contactConsentAt: r.contactConsentAt?.toISOString() ?? null,
	criteria: r.criteria
});

@Injectable()
export class ClientSearchesService {
	constructor(private readonly audit: AuditService) {}

	private context() {
		const scope = RequestContext.organization();
		const userId = RequestContext.get()!.userId!;
		const actor: AuditActor = { type: 'user', userId, role: scope.role };
		return { tx: RequestContext.tx(), organizationId: scope.organizationId, userId, role: scope.role, actor };
	}

	private async row(id: string, lock = false): Promise<Row> {
		const c = this.context();
		const q = c.tx
			.select()
			.from(clientSearches)
			.where(and(eq(clientSearches.organizationId, c.organizationId), eq(clientSearches.id, id)))
			.limit(1);
		const [row] = lock ? await q.for('update') : await q;
		// Agent de terrain : une recherche qui ne lui est pas affectée est introuvable.
		if (!row || (c.role === 'field_agent' && row.assignedMemberId !== c.userId)) throw NOT_FOUND();
		return row;
	}

	async list(): Promise<ClientSearchView[]> {
		const c = this.context();
		const rows = await c.tx
			.select()
			.from(clientSearches)
			.where(
				and(
					eq(clientSearches.organizationId, c.organizationId),
					c.role === 'field_agent' ? eq(clientSearches.assignedMemberId, c.userId) : undefined
				)
			)
			.orderBy(desc(clientSearches.updatedAt));
		return rows.map(view);
	}

	async get(id: string): Promise<ClientSearchView> {
		return view(await this.row(id));
	}

	async create(input: ClientSearchCreateData): Promise<ClientSearchView> {
		const c = this.context();
		if (c.role === 'field_agent' && input.assignedMemberId !== null && input.assignedMemberId !== c.userId) {
			throw new AppError('FORBIDDEN_ACTION', 'Seule la direction ou la gestion affecte une recherche.', 403, {
				action: 'client_search.assign'
			});
		}
		const values = {
			id: input.id,
			organizationId: c.organizationId,
			criteria: input.criteria,
			operation: input.criteria.operation,
			name: input.name,
			phone: input.phone,
			leadId: input.leadId,
			assignedMemberId: c.role === 'field_agent' ? c.userId : input.assignedMemberId,
			status: 'active' as const,
			contactConsentAt: consentDate(input.contactConsentAt),
			createdBy: c.userId
		};
		await db(() => c.tx.insert(clientSearches).values(values));
		await this.audit.record(c.tx, {
			actor: c.actor,
			organizationId: c.organizationId,
			action: 'client_search.create',
			objectType: 'client_search',
			objectId: input.id,
			after: journaled(values)
		});
		return this.get(input.id);
	}

	async update(id: string, input: ClientSearchUpdateData): Promise<ClientSearchView> {
		const c = this.context();
		const row = await this.row(id, true);
		if (input.assignedMemberId !== undefined && c.role === 'field_agent' && input.assignedMemberId !== row.assignedMemberId) {
			throw new AppError('FORBIDDEN_ACTION', 'Seule la direction ou la gestion affecte une recherche.', 403, {
				action: 'client_search.assign'
			});
		}
		const patch: Partial<Row> = {};
		if (input.criteria !== undefined) {
			patch.criteria = input.criteria;
			patch.operation = input.criteria.operation;
		}
		if (input.name !== undefined) patch.name = input.name;
		if (input.phone !== undefined) patch.phone = input.phone;
		if (input.leadId !== undefined) patch.leadId = input.leadId;
		if (input.assignedMemberId !== undefined) patch.assignedMemberId = input.assignedMemberId;
		if (input.status !== undefined) patch.status = input.status;
		if (input.contactConsentAt !== undefined) patch.contactConsentAt = consentDate(input.contactConsentAt);
		if (!Object.keys(patch).length) return view(row);
		await db(() =>
			c.tx
				.update(clientSearches)
				.set(patch)
				.where(and(eq(clientSearches.organizationId, c.organizationId), eq(clientSearches.id, id)))
		);
		const before = journaled(row);
		const changes = diff(before, journaled({ ...row, ...patch }));
		const contactChanged = input.name !== undefined || input.phone !== undefined;
		if (changes || contactChanged) {
			await this.audit.record(c.tx, {
				actor: c.actor,
				organizationId: c.organizationId,
				action: 'client_search.update',
				objectType: 'client_search',
				objectId: id,
				before: changes?.before ?? null,
				// Nom ou numéro modifiés : le journal le dit, sans les valeurs.
				after: { ...(changes?.after ?? {}), ...(contactChanged ? { contactDetailsChanged: true } : {}) }
			});
		}
		return this.get(id);
	}
}
