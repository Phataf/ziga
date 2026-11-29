/**
 * Recherches des clients modifiées sur l'appareil (lot 12 bis, docs/SYNC.md) : même permission (`client_search.manage`),
 * même interrupteur (`leads.client_searches`), mêmes schémas Zod et même service que les routes.
 * - PUT : recherche notée sur l'appareil (identifiant de l'appareil) ; l'auteur et les dates sont ceux du serveur,
 *   l'opération suit les critères, le statut naît « en cours ».
 * - PATCH : critères, nom, numéro, prospect lié, agent affecté (direction et gestion), statut, mention de recontact.
 * - Jamais de DELETE.
 */
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { clientSearchCreateSchema, clientSearchUpdateSchema } from '@ziga/shared/search-match';
import type { SyncOperation } from '@ziga/shared/sync';
import { AppError } from '../../common/app-error.js';
import { organizationOfRow, SyncRegistry } from '../sync/sync-registry.js';
import { ClientSearchesService } from './client-searches.service.js';

const CREATE_COLUMNS = [
	'organization_id',
	'criteria',
	'operation',
	'name',
	'phone',
	'lead_id',
	'assigned_member_id',
	'status',
	'contact_consent_at'
] as const;
const UPDATE_COLUMNS = ['criteria', 'operation', 'name', 'phone', 'lead_id', 'assigned_member_id', 'status', 'contact_consent_at'] as const;

function columns(op: SyncOperation, allowed: readonly string[]): Record<string, unknown> {
	const data = { ...(op.data ?? {}) };
	for (const column of Object.keys(data)) {
		if (!allowed.includes(column))
			throw new AppError('FIELD_NOT_WRITABLE', `Ce champ ne se modifie pas depuis l’appareil : ${column}.`, 400, { column });
	}
	return data;
}

const has = (data: Record<string, unknown>, column: string) => Object.hasOwn(data, column);
const text = (v: unknown) => (v === '' || v === undefined ? null : v);

/** SQLite garde les critères en texte JSON. */
function json(v: unknown): unknown {
	if (typeof v !== 'string') return v;
	try {
		return JSON.parse(v) as unknown;
	} catch {
		throw new AppError('VALIDATION_ERROR', 'Données invalides : critères illisibles.', 400);
	}
}

@Injectable()
export class ClientSearchesSyncHandlers implements OnModuleInit {
	constructor(
		private readonly registry: SyncRegistry,
		private readonly searches: ClientSearchesService
	) {}

	onModuleInit(): void {
		this.registry.register({
			table: 'client_searches',
			operations: ['PUT', 'PATCH'],
			permission: 'client_search.manage',
			feature: 'leads.client_searches',
			creation: ['PUT'],
			organizationOf: organizationOfRow,
			apply: async (op) => {
				if (op.op === 'PUT') {
					const d = columns(op, CREATE_COLUMNS);
					if (has(d, 'status') && d.status !== 'active')
						throw new AppError('CLIENT_SEARCH_BORN_ACTIVE', 'Une recherche naît « en cours ».', 409);
					await this.searches.create(
						clientSearchCreateSchema.parse({
							id: op.id,
							criteria: json(d.criteria),
							name: d.name,
							phone: text(d.phone),
							leadId: text(d.lead_id),
							assignedMemberId: text(d.assigned_member_id),
							contactConsentAt: text(d.contact_consent_at)
						})
					);
					return;
				}
				const d = columns(op, UPDATE_COLUMNS);
				await this.searches.update(
					op.id,
					clientSearchUpdateSchema.parse({
						...(has(d, 'criteria') ? { criteria: json(d.criteria) } : {}),
						...(has(d, 'name') ? { name: d.name } : {}),
						...(has(d, 'phone') ? { phone: text(d.phone) } : {}),
						...(has(d, 'lead_id') ? { leadId: text(d.lead_id) } : {}),
						...(has(d, 'assigned_member_id') ? { assignedMemberId: text(d.assigned_member_id) } : {}),
						...(has(d, 'status') ? { status: d.status } : {}),
						...(has(d, 'contact_consent_at') ? { contactConsentAt: text(d.contact_consent_at) } : {})
					})
				);
			}
		});
	}
}
