/**
 * Propriétaires et mandats (lot 06) : service public du module owners, utilisé par ses routes HTTP, par l'envoi des
 * modifications de l'appareil (même validation, mêmes règles, même audit) et par le crochet de création d'un
 * bailleur. Toute écriture passe par la transaction de l'organisation active (RequestContext.tx()) et écrit sa ligne
 * d'audit, avec la valeur avant et après (règle 4).
 *
 * - Créer une fiche propriétaire n'envoie aucune invitation et ne publie rien.
 * - Un mandat naît actif ; le modifier crée la version suivante (la base l'exige et en garde la copie) ; il ne fait que
 *   se fermer : révocation motivée, ou expiration à la date de fin. Un mandat fermé n'autorise plus rien.
 * - Bailleur particulier : sa fiche et son mandat self_managed naissent avec l'organisation ; il n'en crée pas d'autres.
 */
import { Injectable } from '@nestjs/common';
import { toIsoDate } from '@ziga/shared/dates';
import {
	commissionColumns,
	commissionFromColumns,
	effectiveAuthorizations,
	type MandateType,
	isManagementMandate,
	mandateTermsSchema,
	ownerSchema,
	type Commission,
	type CommissionColumns,
	type CreateMandateData,
	type CreateMandateScopeData,
	type MandateScopeView,
	type MandateTerms,
	type MandateVersionView,
	type MandateView,
	type OwnerData,
	type OwnerDetailView,
	type OwnerView,
	type PhotoDenial,
	photoAuthorization,
	type UpdateMandateInput,
	type UpdateOwnerInput
} from '@ziga/shared/owners';
import { newId } from '@ziga/shared/ids';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { AppError } from '../../common/app-error.js';
import { RequestContext } from '../../common/request-context.js';
import type { Tx } from '../../db/database.js';
import type { LinkableRecordResolver } from '../organizations/person-link-records.js';
import { managementTransfers, mandates, mandateScopes, mandateVersions, owners } from '../../db/schema/owners.js';
import { AuditService, diff, type AuditActor } from '../audit/audit.service.js';
import type { OrganizationCreated } from '../organizations/organization-hooks.js';
import { expireDueMandates } from './mandate-expiry.js';

type OwnerRow = typeof owners.$inferSelect;
type MandateRow = typeof mandates.$inferSelect;

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export function ownerView(o: OwnerRow): OwnerView {
	return {
		id: o.id,
		type: o.type,
		name: o.name,
		phone: o.phone,
		email: o.email,
		address: o.address,
		country: o.country,
		representative: o.representativeName && o.representativePhone ? { name: o.representativeName, phone: o.representativePhone } : null,
		notes: o.notes,
		status: o.status,
		archivedAt: iso(o.archivedAt),
		createdAt: o.createdAt.toISOString(),
		updatedAt: o.updatedAt.toISOString()
	};
}

/** Colonnes des conditions, communes à un mandat et à une version. */
type TermRow = Pick<
	MandateRow,
	| 'startsOn'
	| 'endsOn'
	| 'commissionBasis'
	| 'commissionRateBp'
	| 'commissionAmount'
	| 'canPublish'
	| 'canTakePhotos'
	| 'canCollectFunds'
	| 'canSignLeases'
	| 'exclusive'
>;

function termsOf(m: TermRow): MandateTerms {
	return {
		startsOn: m.startsOn,
		endsOn: m.endsOn,
		commission: commissionFromColumns({
			commission_basis: m.commissionBasis,
			commission_rate_bp: m.commissionRateBp,
			commission_amount: m.commissionAmount
		}),
		canPublish: m.canPublish,
		canTakePhotos: m.canTakePhotos,
		canCollectFunds: m.canCollectFunds,
		canSignLeases: m.canSignLeases,
		exclusive: m.exclusive
	};
}

export function mandateView(m: MandateRow): MandateView {
	return {
		id: m.id,
		ownerId: m.ownerId,
		type: m.type,
		...termsOf(m),
		status: m.status,
		revokedAt: iso(m.revokedAt),
		revocationReason: m.revocationReason,
		expiredAt: iso(m.expiredAt),
		version: m.version,
		createdAt: m.createdAt.toISOString(),
		updatedAt: m.updatedAt.toISOString()
	};
}

/** Colonnes d'un mandat à partir de ses conditions validées. */
function termValues(t: MandateTerms) {
	const c = commissionColumns(t.commission);
	return {
		startsOn: t.startsOn,
		endsOn: t.endsOn,
		commissionBasis: c.commission_basis,
		commissionRateBp: c.commission_rate_bp,
		commissionAmount: c.commission_amount,
		canPublish: t.canPublish,
		canTakePhotos: t.canTakePhotos,
		canCollectFunds: t.canCollectFunds,
		canSignLeases: t.canSignLeases,
		exclusive: t.exclusive
	};
}

function ownerData(o: OwnerRow): OwnerData {
	const v = ownerView(o);
	return {
		type: v.type,
		name: v.name,
		phone: v.phone,
		email: v.email,
		address: v.address,
		country: v.country,
		representative: v.representative,
		notes: v.notes
	};
}

const LANDLORD_ONLY_SELF = () =>
	new AppError('LANDLORD_SELF_MANAGED', 'Un bailleur particulier gère lui-même ses logements : ni autre propriétaire, ni mandat.', 403);

/** Lot 10 : mandat vu par les relevés (module collections). */
export interface StatementMandateRow {
	id: string;
	ownerId: string;
	ownerName: string;
	type: 'rental_management' | 'letting' | 'sale' | 'self_managed' | 'other';
	startsOn: string;
	/** Dernier jour en vigueur (révocation ou fin), ou null sans fin. */
	inForceUntil: string | null;
	/** Versions dans l'ordre ; `from` : date de l'enregistrement de la version (la première vaut dès le début). */
	versions: { version: number; from: string; commission: Commission | null; canCollectFunds: boolean }[];
	unitIds: string[];
	propertyIds: string[];
}

@Injectable()
export class OwnersService {
	constructor(private readonly audit: AuditService) {}

	private context(): { tx: Tx; organizationId: string; landlord: boolean; actor: AuditActor; userId: string } {
		const scope = RequestContext.organization();
		const userId = RequestContext.get()!.userId!;
		return {
			tx: RequestContext.tx(),
			organizationId: scope.organizationId,
			landlord: scope.organizationType === 'landlord',
			actor: { type: 'user', userId, role: scope.role },
			userId
		};
	}

	// ---------------------------------------------------------------- propriétaires

	async list(): Promise<OwnerView[]> {
		const { tx, organizationId } = this.context();
		const rows = await tx.select().from(owners).where(eq(owners.organizationId, organizationId)).orderBy(asc(owners.name), asc(owners.id));
		return rows.map(ownerView);
	}

	private async ownerRow(tx: Tx, organizationId: string, id: string, lock = false): Promise<OwnerRow> {
		const q = tx
			.select()
			.from(owners)
			.where(and(eq(owners.organizationId, organizationId), eq(owners.id, id)))
			.limit(1);
		const [row] = lock ? await q.for('update') : await q;
		// Sous la RLS, le propriétaire d'une autre organisation est introuvable.
		if (!row) throw new AppError('OWNER_NOT_FOUND', 'Propriétaire introuvable.', 404);
		return row;
	}

	async get(id: string): Promise<OwnerDetailView> {
		const { tx, organizationId } = this.context();
		const row = await this.ownerRow(tx, organizationId, id);
		const list = await tx
			.select()
			.from(mandates)
			.where(and(eq(mandates.organizationId, organizationId), eq(mandates.ownerId, id)))
			.orderBy(asc(mandates.id));
		return { ...ownerView(row), mandates: list.map(mandateView) };
	}

	/** Fiche créée par l'organisation : aucune invitation, aucun SMS, rien de publié. */
	async createOwner(input: OwnerData & { id: string }): Promise<OwnerView> {
		const { tx, organizationId, landlord, actor, userId } = this.context();
		if (landlord) throw LANDLORD_ONLY_SELF();
		const exists = await tx.select({ id: owners.id }).from(owners).where(eq(owners.id, input.id)).limit(1);
		if (exists.length) throw new AppError('CONFLICT', 'Ce propriétaire existe déjà.', 409);
		const [row] = await tx
			.insert(owners)
			.values({
				id: input.id,
				organizationId,
				type: input.type,
				name: input.name,
				phone: input.phone,
				email: input.email,
				address: input.address,
				country: input.country,
				representativeName: input.representative?.name ?? null,
				representativePhone: input.representative?.phone ?? null,
				notes: input.notes,
				status: 'active',
				createdBy: userId
			})
			.returning();
		const view = ownerView(row!);
		await this.audit.record(tx, {
			actor,
			organizationId,
			action: 'owner.create',
			objectType: 'owner',
			objectId: view.id,
			after: { ...ownerData(row!), status: 'active' }
		});
		return view;
	}

	/** Modification : les champs reçus complètent la fiche, revalidée en entier (règle du représentant d'un groupe). */
	async updateOwner(id: string, input: UpdateOwnerInput): Promise<OwnerView> {
		const { tx, organizationId, actor } = this.context();
		const row = await this.ownerRow(tx, organizationId, id, true);
		const before = ownerData(row);
		const next = ownerSchema.parse({ ...before, ...input });
		const changes = diff(before as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>);
		if (!changes) return ownerView(row);
		const [updated] = await tx
			.update(owners)
			.set({
				type: next.type,
				name: next.name,
				phone: next.phone,
				email: next.email,
				address: next.address,
				country: next.country,
				representativeName: next.representative?.name ?? null,
				representativePhone: next.representative?.phone ?? null,
				notes: next.notes,
				updatedAt: new Date()
			})
			.where(and(eq(owners.organizationId, organizationId), eq(owners.id, id)))
			.returning();
		await this.audit.record(tx, { actor, organizationId, action: 'owner.update', objectType: 'owner', objectId: id, ...changes });
		return ownerView(updated!);
	}

	/** Archivage : refusé tant qu'un mandat est actif (les mandats échus sont d'abord expirés). */
	async archiveOwner(id: string): Promise<OwnerView> {
		const { tx, organizationId, actor } = this.context();
		const row = await this.ownerRow(tx, organizationId, id, true);
		if (row.status === 'archived') return ownerView(row);
		await expireDueMandates(tx, this.audit, organizationId, toIsoDate());
		const [active] = await tx
			.select({ id: mandates.id })
			.from(mandates)
			.where(and(eq(mandates.organizationId, organizationId), eq(mandates.ownerId, id), eq(mandates.status, 'active')))
			.limit(1);
		if (active) {
			throw new AppError('OWNER_HAS_ACTIVE_MANDATE', 'Ce propriétaire a un mandat actif : révoquez-le avant d’archiver la fiche.', 409);
		}
		const now = new Date();
		const [updated] = await tx
			.update(owners)
			.set({ status: 'archived', archivedAt: now, updatedAt: now })
			.where(and(eq(owners.organizationId, organizationId), eq(owners.id, id)))
			.returning();
		await this.audit.record(tx, {
			actor,
			organizationId,
			action: 'owner.archive',
			objectType: 'owner',
			objectId: id,
			before: { status: 'active' },
			after: { status: 'archived' }
		});
		return ownerView(updated!);
	}

	// ---------------------------------------------------------------- mandats

	private async mandateRow(tx: Tx, organizationId: string, id: string, lock = false): Promise<MandateRow> {
		const q = tx
			.select()
			.from(mandates)
			.where(and(eq(mandates.organizationId, organizationId), eq(mandates.id, id)))
			.limit(1);
		const [row] = lock ? await q.for('update') : await q;
		if (!row) throw new AppError('MANDATE_NOT_FOUND', 'Mandat introuvable.', 404);
		return row;
	}

	/**
	 * Création : le mandat naît actif, en version 1. Avant un mandat de gestion, les expirations dues de l'organisation
	 * sont appliquées dans la même transaction (règle 12 : une unité n'attend pas la tâche de nuit pour être libérée).
	 */
	async createMandate(input: CreateMandateData): Promise<MandateView> {
		const { tx, organizationId, landlord, actor, userId } = this.context();
		if (landlord) throw LANDLORD_ONLY_SELF();
		const owner = await this.ownerRow(tx, organizationId, input.ownerId);
		if (owner.status === 'archived') throw new AppError('OWNER_ARCHIVED', 'Ce propriétaire est archivé.', 409);
		const exists = await tx.select({ id: mandates.id }).from(mandates).where(eq(mandates.id, input.id)).limit(1);
		if (exists.length) throw new AppError('CONFLICT', 'Ce mandat existe déjà.', 409);
		if (isManagementMandate(input.type)) await expireDueMandates(tx, this.audit, organizationId, toIsoDate());
		const [row] = await tx
			.insert(mandates)
			.values({
				id: input.id,
				organizationId,
				ownerId: input.ownerId,
				type: input.type,
				...termValues(input),
				status: 'active',
				version: 1,
				createdBy: userId,
				updatedBy: userId
			})
			.returning();
		const view = mandateView(row!);
		await this.audit.record(tx, {
			actor,
			organizationId,
			action: 'mandate.create',
			objectType: 'mandate',
			objectId: view.id,
			after: { ownerId: view.ownerId, type: view.type, ...termsOf(row!), status: 'active', version: 1 }
		});
		return view;
	}

	/** Un mandat actif dont la date de fin est passée est expiré d'abord ; un mandat fermé ne change plus. */
	private async openMandate(tx: Tx, organizationId: string, id: string): Promise<MandateRow> {
		let row = await this.mandateRow(tx, organizationId, id, true);
		if (row.status === 'active' && row.endsOn && row.endsOn < toIsoDate()) {
			await expireDueMandates(tx, this.audit, organizationId, toIsoDate());
			row = await this.mandateRow(tx, organizationId, id);
		}
		if (row.type === 'self_managed') {
			throw new AppError('MANDATE_PERMANENT', 'Le mandat d’un bailleur qui gère lui-même est permanent.', 409);
		}
		if (row.status !== 'active') {
			throw new AppError('MANDATE_CLOSED', 'Ce mandat est révoqué ou expiré : il ne change plus.', 409, { status: row.status });
		}
		return row;
	}

	/** Modification d'un mandat actif : version suivante ; l'ancienne reste dans mandate_versions. */
	async updateMandate(id: string, input: UpdateMandateInput): Promise<MandateView> {
		const { tx, organizationId, actor, userId } = this.context();
		const row = await this.openMandate(tx, organizationId, id);
		const before = termsOf(row);
		const next = mandateTermsSchema(row.type).parse({ ...before, ...input });
		const changes = diff(before as unknown as Record<string, unknown>, next as unknown as Record<string, unknown>);
		if (!changes) return mandateView(row);
		const [updated] = await tx
			.update(mandates)
			.set({ ...termValues(next), version: row.version + 1, updatedBy: userId, updatedAt: new Date() })
			.where(and(eq(mandates.organizationId, organizationId), eq(mandates.id, id)))
			.returning();
		await this.audit.record(tx, {
			actor,
			organizationId,
			action: 'mandate.update',
			objectType: 'mandate',
			objectId: id,
			before: { ...changes.before, version: row.version },
			after: { ...changes.after, version: row.version + 1 }
		});
		return mandateView(updated!);
	}

	/** Révocation : motif obligatoire ; les autorisations tombent à faux immédiatement. */
	async revokeMandate(id: string, reason: string): Promise<MandateView> {
		const { tx, organizationId, actor, userId } = this.context();
		const row = await this.openMandate(tx, organizationId, id);
		const now = new Date();
		const [updated] = await tx
			.update(mandates)
			.set({
				status: 'revoked',
				revokedAt: now,
				revocationReason: reason,
				canPublish: false,
				canTakePhotos: false,
				canCollectFunds: false,
				canSignLeases: false,
				version: row.version + 1,
				updatedBy: userId,
				updatedAt: now
			})
			.where(and(eq(mandates.organizationId, organizationId), eq(mandates.id, id)))
			.returning();
		await this.audit.record(tx, {
			actor,
			organizationId,
			action: 'mandate.revoke',
			objectType: 'mandate',
			objectId: id,
			before: {
				status: 'active',
				canPublish: row.canPublish,
				canTakePhotos: row.canTakePhotos,
				canCollectFunds: row.canCollectFunds,
				canSignLeases: row.canSignLeases,
				version: row.version
			},
			after: {
				status: 'revoked',
				reason,
				canPublish: false,
				canTakePhotos: false,
				canCollectFunds: false,
				canSignLeases: false,
				version: row.version + 1
			}
		});
		return mandateView(updated!);
	}

	/** Commission actuelle d'un mandat, en colonnes (une modification partielle venue de l'appareil la complète). */
	async commissionColumnsOf(id: string): Promise<CommissionColumns> {
		const { tx, organizationId } = this.context();
		const row = await this.mandateRow(tx, organizationId, id);
		return { commission_basis: row.commissionBasis, commission_rate_bp: row.commissionRateBp, commission_amount: row.commissionAmount };
	}

	/** Historique : toutes les versions, de la première à la dernière. */
	async versions(id: string): Promise<MandateVersionView[]> {
		const { tx, organizationId } = this.context();
		await this.mandateRow(tx, organizationId, id);
		const rows = await tx
			.select()
			.from(mandateVersions)
			.where(and(eq(mandateVersions.organizationId, organizationId), eq(mandateVersions.mandateId, id)))
			.orderBy(asc(mandateVersions.version));
		return rows.map((v) => ({
			mandateId: v.mandateId,
			version: v.version,
			...termsOf(v),
			status: v.status,
			revokedAt: iso(v.revokedAt),
			revocationReason: v.revocationReason,
			expiredAt: iso(v.expiredAt),
			changedBy: v.changedBy,
			recordedAt: v.recordedAt.toISOString()
		}));
	}

	// ---------------------------------------------------------------- portées (lot 07, règle 12)

	/**
	 * Le mandat couvre un bien entier ou une unité. La base pose les lignes des unités du bien, vérifie que le bien est
	 * celui du propriétaire du mandat, et refuse un second mandat de gestion actif sur une unité (UNIT_ALREADY_MANAGED).
	 * Un mandat échu est expiré d'abord ; un mandat fermé ne couvre plus rien.
	 */
	async addScope(mandateId: string, input: CreateMandateScopeData): Promise<MandateScopeView[]> {
		const { tx, organizationId, actor } = this.context();
		const mandate = await this.mandateRow(tx, organizationId, mandateId, true);
		if (mandate.status === 'active' && mandate.endsOn && mandate.endsOn < toIsoDate()) {
			await expireDueMandates(tx, this.audit, organizationId, toIsoDate());
			throw new AppError('MANDATE_CLOSED', 'Ce mandat est expiré : il ne couvre plus rien.', 409, { status: 'expired' });
		}
		if (mandate.status !== 'active') {
			throw new AppError('MANDATE_CLOSED', 'Ce mandat est révoqué ou expiré : il ne couvre plus rien.', 409, { status: mandate.status });
		}
		if (isManagementMandate(mandate.type)) await expireDueMandates(tx, this.audit, organizationId, toIsoDate());
		const exists = await tx.select({ id: mandateScopes.id }).from(mandateScopes).where(eq(mandateScopes.id, input.id)).limit(1);
		if (exists.length) throw new AppError('CONFLICT', 'Cette portée existe déjà.', 409);
		await tx.insert(mandateScopes).values({
			id: input.id,
			organizationId,
			mandateId,
			propertyId: input.propertyId,
			unitId: input.unitId,
			viaProperty: false,
			managementActive: false
		});
		await this.audit.record(tx, {
			actor,
			organizationId,
			action: 'mandate.scope_add',
			objectType: 'mandate',
			objectId: mandateId,
			after: { scopeId: input.id, propertyId: input.propertyId, unitId: input.unitId }
		});
		return this.scopes(mandateId);
	}

	/** Portées d'un mandat : la ligne posée, et celles des unités qui suivent le bien. */
	async scopes(mandateId: string): Promise<MandateScopeView[]> {
		const { tx, organizationId } = this.context();
		const rows = await tx
			.select()
			.from(mandateScopes)
			.where(and(eq(mandateScopes.organizationId, organizationId), eq(mandateScopes.mandateId, mandateId)))
			.orderBy(asc(mandateScopes.id));
		return rows.map((r) => ({
			id: r.id,
			mandateId: r.mandateId,
			propertyId: r.propertyId,
			unitId: r.unitId,
			viaProperty: r.viaProperty,
			managementActive: r.managementActive
		}));
	}

	/**
	 * Lot 10 bis : un mandat et ses portées, pour un transfert de gestion (D16) ; introuvable : `null`. Seulement les
	 * portées de gestion encore actives.
	 */
	async transferMandate(
		mandateId: string
	): Promise<{ id: string; status: string; scopes: { id: string; propertyId: string; unitId: string | null }[] } | null> {
		const { tx, organizationId } = this.context();
		const [mandate] = await tx
			.select({ id: mandates.id, status: mandates.status, type: mandates.type })
			.from(mandates)
			.where(and(eq(mandates.organizationId, organizationId), eq(mandates.id, mandateId)))
			.limit(1);
		if (!mandate) return null;
		const scopes = (await this.scopes(mandateId)).filter((s) => s.managementActive);
		const management = mandate.type === 'rental_management' || mandate.type === 'self_managed';
		return { id: mandate.id, status: management ? mandate.status : 'not_management', scopes };
	}

	/**
	 * Lot 10 bis : transfert de gestion enregistré dans l'organisation seule (ajout seul, journalisé) ; fin du mandat
	 * (il ne couvrait que la cible) ou de ses portées sur la cible (règle 12). Rien n'est écrit ailleurs (règle 15).
	 */
	async recordTransfer(input: {
		id: string;
		mandateId: string;
		propertyId: string;
		unitId: string | null;
		transferOn: string;
		newManagerName: string;
		handedOverOn: string;
		handedOverItems: string[];
		note: string | null;
		mandateAction: 'end_mandate' | 'end_scopes';
		scopeIds: string[];
	}): Promise<void> {
		const { tx, organizationId, actor, userId } = this.context();
		await tx.insert(managementTransfers).values({
			id: input.id,
			organizationId,
			mandateId: input.mandateId,
			propertyId: input.propertyId,
			unitId: input.unitId,
			transferOn: input.transferOn,
			newManagerName: input.newManagerName,
			handedOverOn: input.handedOverOn,
			handedOverItems: input.handedOverItems,
			mandateAction: input.mandateAction,
			note: input.note,
			recordedBy: userId
		});
		if (input.scopeIds.length) {
			await tx
				.update(mandateScopes)
				.set({ endedOn: input.transferOn, managementTransferId: input.id })
				.where(and(eq(mandateScopes.organizationId, organizationId), inArray(mandateScopes.id, input.scopeIds)));
		}
		await this.audit.record(tx, {
			actor,
			organizationId,
			action: 'management.transfer',
			objectType: 'mandate',
			objectId: input.mandateId,
			after: {
				transferId: input.id,
				propertyId: input.propertyId,
				unitId: input.unitId,
				transferOn: input.transferOn,
				newManagerName: input.newManagerName,
				handedOverOn: input.handedOverOn,
				handedOverItems: input.handedOverItems,
				mandateAction: input.mandateAction,
				scopeIds: input.scopeIds
			}
		});
		if (input.mandateAction === 'end_mandate') {
			await this.revokeMandate(input.mandateId, `Transfert de gestion à ${input.newManagerName}`.slice(0, 500));
		}
	}

	/**
	 * Photos (correction du lot 07) : un mandat en vigueur de l'organisation couvre-t-il ce bien, ou cette unité, avec
	 * l'autorisation de prendre des photos ? Le mandat self_managed d'un bailleur l'accorde toujours (règle partagée).
	 */
	async photoAuthorization(
		propertyId: string,
		unitId: string | null
	): Promise<{ allowed: true } | { allowed: false; reason: PhotoDenial }> {
		const { tx, organizationId } = this.context();
		const scopes = await tx
			.select({ mandateId: mandateScopes.mandateId, propertyId: mandateScopes.propertyId, unitId: mandateScopes.unitId })
			.from(mandateScopes)
			.where(and(eq(mandateScopes.organizationId, organizationId), eq(mandateScopes.propertyId, propertyId)));
		const ids = [...new Set(scopes.map((sc) => sc.mandateId))];
		const rows = ids.length
			? await tx
					.select()
					.from(mandates)
					.where(and(eq(mandates.organizationId, organizationId), inArray(mandates.id, ids)))
			: [];
		return photoAuthorization(
			{ propertyId, unitId },
			scopes,
			rows.map((m) => ({
				id: m.id,
				type: m.type,
				status: m.status,
				startsOn: m.startsOn,
				endsOn: m.endsOn,
				canTakePhotos: m.canTakePhotos
			})),
			toIsoDate()
		);
	}

	/**
	 * Lot 08 : mandat de gestion (rental_management ou self_managed) qui couvre cette unité et qui est en vigueur au
	 * plus tard à la date `from` (début du bail, ou aujourd'hui), sans être échu aujourd'hui. Exigé pour valider un
	 * bail ; son autorisation d'encaisser propose le détenteur de la caution. Null s'il n'y en a pas.
	 */
	async managementMandateFor(
		unitId: string,
		from: string
	): Promise<{ mandateId: string; startsOn: string; canCollectFunds: boolean; canSignLeases: boolean } | null> {
		const { tx, organizationId } = this.context();
		const today = toIsoDate();
		const rows = await tx
			.select({
				id: mandates.id,
				type: mandates.type,
				status: mandates.status,
				startsOn: mandates.startsOn,
				endsOn: mandates.endsOn,
				canCollectFunds: mandates.canCollectFunds,
				canSignLeases: mandates.canSignLeases
			})
			.from(mandateScopes)
			.innerJoin(mandates, and(eq(mandates.organizationId, mandateScopes.organizationId), eq(mandates.id, mandateScopes.mandateId)))
			.where(
				and(eq(mandateScopes.organizationId, organizationId), eq(mandateScopes.unitId, unitId), eq(mandateScopes.managementActive, true))
			);
		const limit = from > today ? from : today;
		const m = rows.find(
			(r) => isManagementMandate(r.type) && r.status === 'active' && r.startsOn <= limit && (r.endsOn === null || r.endsOn >= today)
		);
		return m ? { mandateId: m.id, startsOn: m.startsOn, canCollectFunds: m.canCollectFunds, canSignLeases: m.canSignLeases } : null;
	}

	/**
	 * Bailleur particulier : ses biens sont couverts par son mandat self_managed dès leur création, dans la même
	 * transaction (appelé par le module properties). Sans effet pour une agence.
	 */
	async coverWithSelfManaged(propertyId: string): Promise<void> {
		const { tx, organizationId, landlord, actor } = this.context();
		if (!landlord) return;
		const [mandate] = await tx
			.select({ id: mandates.id })
			.from(mandates)
			.where(and(eq(mandates.organizationId, organizationId), eq(mandates.type, 'self_managed')))
			.limit(1);
		if (!mandate) throw new AppError('LANDLORD_SELF_MANAGED_MISSING', 'Mandat du bailleur introuvable.', 500);
		const id = newId();
		await tx
			.insert(mandateScopes)
			.values({ id, organizationId, mandateId: mandate.id, propertyId, viaProperty: false, managementActive: false });
		await this.audit.record(tx, {
			actor,
			organizationId,
			action: 'mandate.scope_add',
			objectType: 'mandate',
			objectId: mandate.id,
			after: { scopeId: id, propertyId, unitId: null }
		});
	}

	/** Fiche du bailleur particulier (la seule de son organisation), pour ses biens. */
	async landlordOwnerId(): Promise<string> {
		const { tx, organizationId } = this.context();
		const [row] = await tx
			.select({ id: mandates.ownerId })
			.from(mandates)
			.where(and(eq(mandates.organizationId, organizationId), eq(mandates.type, 'self_managed')))
			.limit(1);
		if (!row) throw new AppError('LANDLORD_SELF_MANAGED_MISSING', 'Fiche du bailleur introuvable.', 500);
		return row.id;
	}

	// ---------------------------------------------------------------- bailleur particulier

	/** Lot 10 ter : noms des propriétaires (bailleur désigné d'un bail, vu par son locataire), dans la transaction donnée. */
	async partyOwnerNames(tx: Tx, ownerIds: readonly string[]): Promise<Map<string, string>> {
		if (!ownerIds.length) return new Map();
		const rows = await tx
			.select({ id: owners.id, name: owners.name })
			.from(owners)
			.where(inArray(owners.id, [...new Set(ownerIds)]));
		return new Map(rows.map((r) => [r.id, r.name]));
	}

	// ---------------------------------------------------------------- lot 10 ter : fiches liables à un compte

	/** Fiches propriétaire que le module organizations peut lier à un compte (PersonLinkRecords), dans la transaction donnée. */
	readonly linkableRecords: LinkableRecordResolver = {
		byId: async (tx, id) => {
			const [o] = await tx
				.select({ id: owners.id, name: owners.name, phone: owners.phone })
				.from(owners)
				.where(and(eq(owners.id, id), eq(owners.status, 'active')))
				.limit(1);
			return o ?? null;
		},
		byPhone: async (tx, phone) =>
			tx
				.select({ id: owners.id, name: owners.name, phone: owners.phone })
				.from(owners)
				.where(and(eq(owners.phone, phone), eq(owners.status, 'active')))
				.orderBy(desc(owners.updatedAt), desc(owners.id)),
		selfManaged: async (tx) => {
			const [o] = await tx
				.select({ id: owners.id, name: owners.name, phone: owners.phone })
				.from(owners)
				.innerJoin(mandates, and(eq(mandates.organizationId, owners.organizationId), eq(mandates.ownerId, owners.id)))
				.where(and(eq(mandates.type, 'self_managed'), eq(owners.status, 'active')))
				.limit(1);
			return o ?? null;
		}
	};

	/**
	 * Crochet de création d'une organisation : un bailleur reçoit sa fiche propriétaire (raison sociale et téléphone de
	 * l'organisation) et son mandat self_managed permanent, toutes autorisations, dans la même transaction. Une seule
	 * fois : la base n'admet qu'un mandat self_managed par organisation.
	 */
	async createLandlordSelfManaged(tx: Tx, event: OrganizationCreated): Promise<void> {
		if (event.type !== 'landlord') return;
		const actor: AuditActor = { type: 'user', userId: event.userId, role: 'director' };
		const ownerId = newId();
		const mandateId = newId();
		const today = toIsoDate();
		await tx.insert(owners).values({
			id: ownerId,
			organizationId: event.organizationId,
			type: 'person',
			name: event.legalName,
			phone: event.phone,
			country: 'BF',
			status: 'active',
			createdBy: event.userId
		});
		await tx.insert(mandates).values({
			id: mandateId,
			organizationId: event.organizationId,
			ownerId,
			type: 'self_managed',
			startsOn: today,
			canPublish: true,
			canTakePhotos: true,
			canCollectFunds: true,
			canSignLeases: true,
			exclusive: false,
			status: 'active',
			version: 1,
			createdBy: event.userId,
			updatedBy: event.userId
		});
		await this.audit.record(tx, {
			actor,
			organizationId: event.organizationId,
			action: 'owner.create',
			objectType: 'owner',
			objectId: ownerId,
			after: { type: 'person', name: event.legalName, phone: event.phone, country: 'BF', status: 'active' }
		});
		await this.audit.record(tx, {
			actor,
			organizationId: event.organizationId,
			action: 'mandate.create',
			objectType: 'mandate',
			objectId: mandateId,
			after: {
				ownerId,
				type: 'self_managed',
				startsOn: today,
				canPublish: true,
				canTakePhotos: true,
				canCollectFunds: true,
				canSignLeases: true,
				status: 'active',
				version: 1
			}
		});
	}
	// ---------------------------------------------------------------- lot 10 : relevés (lecture seule)

	/**
	 * Mandats de l'organisation (ou d'un propriétaire) pour les relevés : dates de vigueur, versions (commission et
	 * autorisation d'encaisser, avec leur date d'enregistrement) et unités couvertes. Lecture seule, pour le module
	 * collections ; transaction donnée (worker des relevés). Le dernier jour en vigueur est la date de révocation, ou la
	 * date de fin.
	 */
	async statementMandates(tx: Tx, filter: { ownerId?: string } = {}): Promise<StatementMandateRow[]> {
		const rows = await tx
			.select({ mandate: mandates, ownerName: owners.name })
			.from(mandates)
			.innerJoin(owners, and(eq(owners.organizationId, mandates.organizationId), eq(owners.id, mandates.ownerId)))
			.where(filter.ownerId ? eq(mandates.ownerId, filter.ownerId) : undefined);
		if (!rows.length) return [];
		const ids = rows.map((r) => r.mandate.id);
		const versions = await tx
			.select()
			.from(mandateVersions)
			.where(inArray(mandateVersions.mandateId, ids))
			.orderBy(asc(mandateVersions.version));
		const scopes = await tx.select().from(mandateScopes).where(inArray(mandateScopes.mandateId, ids));
		return rows.map(({ mandate: m, ownerName }) => {
			const own = versions.filter((v) => v.mandateId === m.id);
			const asVersion = (v: typeof m | (typeof versions)[number], version: number, from: string) => ({
				version,
				from,
				commission: commissionFromColumns({
					commission_basis: v.commissionBasis,
					commission_rate_bp: v.commissionRateBp,
					commission_amount: v.commissionAmount
				}),
				canCollectFunds: v.canCollectFunds
			});
			return {
				id: m.id,
				ownerId: m.ownerId,
				ownerName,
				type: m.type,
				startsOn: m.startsOn,
				inForceUntil: m.revokedAt ? toIsoDate(m.revokedAt) : m.endsOn,
				versions: own.length ? own.map((v) => asVersion(v, v.version, toIsoDate(v.recordedAt))) : [asVersion(m, m.version, m.startsOn)],
				unitIds: [...new Set(scopes.filter((sc) => sc.mandateId === m.id && sc.unitId).map((sc) => sc.unitId!))],
				propertyIds: [...new Set(scopes.filter((sc) => sc.mandateId === m.id).map((sc) => sc.propertyId))]
			};
		});
	}

	/** Nom d'un propriétaire de l'organisation (relevé), ou null. */
	/**
	 * Lot 12 : mandats de l'organisation qui couvrent ces biens (ou une de leurs unités), avec leur autorisation de
	 * publier en vigueur aujourd'hui (fausse hors vigueur). `unitId` vide : la portée vise le bien entier. Transaction
	 * donnée : le worker des annonces n'a pas de requête.
	 */
	async publishingScopes(
		tx: Tx,
		organizationId: string,
		propertyIds: readonly string[],
		today = toIsoDate()
	): Promise<{ propertyId: string; unitId: string | null; mandateType: MandateType; canPublish: boolean }[]> {
		if (!propertyIds.length) return [];
		const rows = await tx
			.select({
				propertyId: mandateScopes.propertyId,
				unitId: mandateScopes.unitId,
				viaProperty: mandateScopes.viaProperty,
				type: mandates.type,
				status: mandates.status,
				startsOn: mandates.startsOn,
				endsOn: mandates.endsOn,
				canPublish: mandates.canPublish,
				canTakePhotos: mandates.canTakePhotos,
				canCollectFunds: mandates.canCollectFunds,
				canSignLeases: mandates.canSignLeases
			})
			.from(mandateScopes)
			.innerJoin(mandates, and(eq(mandates.organizationId, mandateScopes.organizationId), eq(mandates.id, mandateScopes.mandateId)))
			.where(and(eq(mandateScopes.organizationId, organizationId), inArray(mandateScopes.propertyId, [...propertyIds])));
		return rows
			.filter((r) => !r.viaProperty || r.unitId === null)
			.map((r) => ({
				propertyId: r.propertyId,
				unitId: r.unitId,
				mandateType: r.type,
				canPublish: effectiveAuthorizations(r, today).canPublish
			}));
	}

	async ownerName(tx: Tx, ownerId: string): Promise<string | null> {
		const [row] = await tx.select({ name: owners.name }).from(owners).where(eq(owners.id, ownerId)).limit(1);
		return row?.name ?? null;
	}
}
