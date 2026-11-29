/**
 * Prospects d'une organisation (lot 12) : ils n'appartiennent qu'à l'organisation de l'annonce (règle 15). Permission
 * `lead.manage` (direction, gestion, agent de terrain), interrupteur `leads.contact_form`. L'agent de terrain ne voit
 * et ne suit que les prospects qui lui sont affectés (réponse du porteur, Q5) ; seule la direction ou la gestion
 * affecte. Un échange WhatsApp ou un appel devient un prospect seulement s'il est noté à la main ; le formulaire de la
 * vitrine en crée un (`ShowcaseService`).
 */
import { Injectable } from '@nestjs/common';
import {
	LEAD_DEDUP_HOURS,
	canTransitionLead,
	type LeadSource,
	type LeadStatus,
	type ManualLeadData,
	type UpdateLeadData
} from '@ziga/shared/listings';
import { newId } from '@ziga/shared/ids';
import { and, desc, eq, gt } from 'drizzle-orm';
import { AppError } from '../../common/app-error.js';
import { fromDatabaseError } from '../../common/db-errors.js';
import { RequestContext } from '../../common/request-context.js';
import type { Tx } from '../../db/database.js';
import { leads } from '../../db/schema/listings.js';
import { AuditService, diff, type AuditActor } from '../audit/audit.service.js';

export interface LeadView {
	id: string;
	listingId: string | null;
	source: LeadSource;
	name: string;
	phone: string;
	message: string | null;
	status: LeadStatus;
	assignedMemberId: string | null;
	notes: string | null;
	createdBy: string | null;
	lastContactAt: string;
	createdAt: string;
	updatedAt: string;
}

type LeadRow = typeof leads.$inferSelect;

const NOT_FOUND = () => new AppError('LEAD_NOT_FOUND', 'Prospect introuvable.', 404);

function view(l: LeadRow): LeadView {
	return {
		id: l.id,
		listingId: l.listingId,
		source: l.source,
		name: l.name,
		phone: l.phone,
		message: l.message,
		status: l.status,
		assignedMemberId: l.assignedMemberId,
		notes: l.notes,
		createdBy: l.createdBy,
		lastContactAt: l.lastContactAt.toISOString(),
		createdAt: l.createdAt.toISOString(),
		updatedAt: l.updatedAt.toISOString()
	};
}

async function db<T>(fn: () => Promise<T>): Promise<T> {
	try {
		return await fn();
	} catch (error) {
		throw fromDatabaseError(error) ?? error;
	}
}

/** Message ajouté à un prospect existant (même numéro, même annonce, moins de 24 heures) ; 4 000 caractères au plus. */
export function appendMessage(current: string | null, incoming: string | null): string | null {
	if (!incoming) return current;
	const joined = current ? `${current}\n\n${incoming}` : incoming;
	return joined.length <= 4000 ? joined : joined.slice(joined.length - 4000);
}

@Injectable()
export class LeadsService {
	constructor(private readonly audit: AuditService) {}

	private context() {
		const scope = RequestContext.organization();
		const userId = RequestContext.get()!.userId!;
		const actor: AuditActor = { type: 'user', userId, role: scope.role };
		return { tx: RequestContext.tx(), organizationId: scope.organizationId, userId, role: scope.role, actor };
	}

	private async row(id: string, lock = false): Promise<LeadRow> {
		const c = this.context();
		const q = c.tx
			.select()
			.from(leads)
			.where(and(eq(leads.organizationId, c.organizationId), eq(leads.id, id)))
			.limit(1);
		const [row] = lock ? await q.for('update') : await q;
		// Agent de terrain : un prospect qui ne lui est pas affecté est introuvable.
		if (!row || (c.role === 'field_agent' && row.assignedMemberId !== c.userId)) throw NOT_FOUND();
		return row;
	}

	async list(): Promise<LeadView[]> {
		const c = this.context();
		const rows = await c.tx
			.select()
			.from(leads)
			.where(and(eq(leads.organizationId, c.organizationId), c.role === 'field_agent' ? eq(leads.assignedMemberId, c.userId) : undefined))
			.orderBy(desc(leads.lastContactAt));
		return rows.map(view);
	}

	async get(id: string): Promise<LeadView> {
		return view(await this.row(id));
	}

	/** Échange WhatsApp ou appel, noté à la main ; l'agent de terrain qui le note le suit. */
	async createManual(input: ManualLeadData): Promise<LeadView> {
		const c = this.context();
		await db(() =>
			c.tx.insert(leads).values({
				id: input.id,
				organizationId: c.organizationId,
				listingId: input.listingId,
				source: input.source,
				name: input.name,
				phone: input.phone,
				message: input.message,
				createdBy: c.userId,
				assignedMemberId: c.role === 'field_agent' ? c.userId : null
			})
		);
		await this.audit.record(c.tx, {
			actor: c.actor,
			organizationId: c.organizationId,
			action: 'lead.create',
			objectType: 'lead',
			objectId: input.id,
			after: { source: input.source, listingId: input.listingId }
		});
		return this.get(input.id);
	}

	/** Statut (passages permis), agent affecté (direction et gestion), notes. */
	async update(id: string, input: UpdateLeadData): Promise<LeadView> {
		const c = this.context();
		const row = await this.row(id, true);
		if (input.assignedMemberId !== undefined && c.role === 'field_agent') {
			throw new AppError('FORBIDDEN_ACTION', 'Seule la direction ou la gestion affecte un prospect.', 403, { action: 'lead.assign' });
		}
		if (input.status !== undefined && input.status !== row.status && !canTransitionLead(row.status, input.status)) {
			throw new AppError('LEAD_TRANSITION', 'Ce changement de statut du prospect n’est pas permis.', 409, {
				from: row.status,
				to: input.status
			});
		}
		const before = { status: row.status, assignedMemberId: row.assignedMemberId, notes: row.notes };
		const patch: Partial<typeof before> = {};
		if (input.status !== undefined) patch.status = input.status;
		if (input.assignedMemberId !== undefined) patch.assignedMemberId = input.assignedMemberId;
		if (input.notes !== undefined) patch.notes = input.notes;
		const changes = diff(before, patch);
		if (changes) {
			await db(() =>
				c.tx
					.update(leads)
					.set(patch)
					.where(and(eq(leads.organizationId, c.organizationId), eq(leads.id, id)))
			);
			await this.audit.record(c.tx, {
				actor: c.actor,
				organizationId: c.organizationId,
				action: 'lead.update',
				objectType: 'lead',
				objectId: id,
				...changes
			});
		}
		return this.get(id);
	}

	/**
	 * Formulaire de la vitrine, dans la transaction de l'organisation de l'annonce : un nouveau prospect, ou le message
	 * ajouté au prospect du même numéro sur la même annonce depuis moins de 24 heures. Le journal ne garde ni le
	 * numéro ni le message.
	 */
	async fromShowcase(
		tx: Tx,
		organizationId: string,
		input: { listingId: string; name: string; phone: string; message: string | null; source?: 'form' | 'search_alert' }
	): Promise<{ leadId: string; created: boolean }> {
		// Lot 12 bis : « Ça m'intéresse » sur une annonce signalée à une demande de recherche (source `search_alert`).
		const source = input.source ?? 'form';
		const since = new Date(Date.now() - LEAD_DEDUP_HOURS * 3600_000);
		const [existing] = await tx
			.select()
			.from(leads)
			.where(
				and(
					eq(leads.organizationId, organizationId),
					eq(leads.listingId, input.listingId),
					eq(leads.phone, input.phone),
					gt(leads.createdAt, since)
				)
			)
			.orderBy(desc(leads.createdAt))
			.limit(1)
			.for('update');
		const actor: AuditActor = { type: 'system' };
		if (existing) {
			await tx
				.update(leads)
				.set({ message: appendMessage(existing.message, input.message), lastContactAt: new Date() })
				.where(and(eq(leads.organizationId, organizationId), eq(leads.id, existing.id)));
			await this.audit.record(tx, {
				actor,
				organizationId,
				action: 'lead.message',
				objectType: 'lead',
				objectId: existing.id,
				after: { source, listingId: input.listingId }
			});
			return { leadId: existing.id, created: false };
		}
		const id = newId();
		await tx.insert(leads).values({
			id,
			organizationId,
			listingId: input.listingId,
			source,
			name: input.name,
			phone: input.phone,
			message: input.message
		});
		await this.audit.record(tx, {
			actor,
			organizationId,
			action: 'lead.create',
			objectType: 'lead',
			objectId: id,
			after: { source, listingId: input.listingId }
		});
		return { leadId: id, created: true };
	}
}
