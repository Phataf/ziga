/**
 * Prospects modifiés sur l'appareil (lot 12, docs/SYNC.md §5 à §7) : même permission (`lead.manage`), même interrupteur
 * (`leads.contact_form`), mêmes schémas Zod et même service que les routes.
 * - PUT : prospect noté à la main (WhatsApp ou appel), identifiant de l'appareil.
 * - PATCH : statut (passages permis), agent affecté (direction et gestion), notes ; aucune autre colonne.
 */
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { manualLeadSchema, updateLeadSchema } from '@ziga/shared/listings';
import type { SyncOperation } from '@ziga/shared/sync';
import { AppError } from '../../common/app-error.js';
import { organizationOfRow, SyncRegistry } from '../sync/sync-registry.js';
import { LeadsService } from './leads.service.js';

function columns(op: SyncOperation, allowed: readonly string[]): Record<string, unknown> {
	const data = { ...(op.data ?? {}) };
	for (const column of Object.keys(data)) {
		if (!allowed.includes(column))
			throw new AppError('FIELD_NOT_WRITABLE', `Ce champ ne se modifie pas depuis l’appareil : ${column}.`, 400, { column });
	}
	return data;
}

const text = (v: unknown) => (v === '' ? null : v);
const has = (data: Record<string, unknown>, column: string) => Object.hasOwn(data, column);

@Injectable()
export class LeadsSyncHandlers implements OnModuleInit {
	constructor(
		private readonly registry: SyncRegistry,
		private readonly leads: LeadsService
	) {}

	onModuleInit(): void {
		this.registry.register({
			table: 'leads',
			operations: ['PUT', 'PATCH'],
			permission: 'lead.manage',
			feature: 'leads.contact_form',
			organizationOf: organizationOfRow,
			apply: async (op) => {
				if (op.op === 'PUT') {
					const d = columns(op, ['organization_id', 'listing_id', 'source', 'name', 'phone', 'message', 'status']);
					if (has(d, 'status') && d.status !== 'new') throw new AppError('LEAD_BORN_NEW', 'Un prospect naît « nouveau ».', 409);
					await this.leads.createManual(
						manualLeadSchema.parse({
							id: op.id,
							listingId: text(d.listing_id) ?? null,
							source: d.source,
							name: d.name,
							phone: d.phone,
							message: text(d.message) ?? null
						})
					);
					return;
				}
				const d = columns(op, ['status', 'assigned_member_id', 'notes']);
				await this.leads.update(
					op.id,
					updateLeadSchema.parse({
						...(has(d, 'status') ? { status: d.status } : {}),
						...(has(d, 'assigned_member_id') ? { assignedMemberId: text(d.assigned_member_id) } : {}),
						...(has(d, 'notes') ? { notes: text(d.notes) } : {})
					})
				);
			}
		});
	}
}
