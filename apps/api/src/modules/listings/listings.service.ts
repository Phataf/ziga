/**
 * Annonces d'une organisation (lot 12) : création (état interne), modification, ce qui manque pour publier, demande de
 * publication, retrait. Les routes sont en ligne seulement (réponse du porteur, Q13) ; l'application lit les annonces
 * dans sa base locale. Enregistrer n'est jamais publier (règle 7) : la publication repasse toujours par toutes les
 * conditions, côté serveur, puis par la préparation (worker).
 */
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import {
	newListingReference,
	publicationWarnings,
	type CreateListingData,
	type ListingVisibility,
	type PublicationBlocker,
	type PublicationWarning,
	type UpdateListingInput
} from '@ziga/shared/listings';
import { newId } from '@ziga/shared/ids';
import type { Queue } from 'bullmq';
import { and, desc, eq } from 'drizzle-orm';
import { AppError } from '../../common/app-error.js';
import { fromDatabaseError } from '../../common/db-errors.js';
import { RequestContext } from '../../common/request-context.js';
import type { Tx } from '../../db/database.js';
import { listingPhotos, listings } from '../../db/schema/listings.js';
import { LISTING_PREPARE_JOB, LISTINGS_QUEUE, type ListingPrepareJobData } from '../../jobs/queues.js';
import { AuditService, diff, type AuditActor } from '../audit/audit.service.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { PropertiesService } from '../properties/properties.service.js';
import { ListingsEngine, type ListingRow } from './listings-engine.js';
import { ogImagePath } from './og-image.js';

export interface ListingView {
	id: string;
	operation: 'rent' | 'sale';
	propertyId: string;
	unitId: string | null;
	reference: string;
	title: string;
	description: string | null;
	price: number | null;
	locationPrecision: 'neighborhood' | 'exact';
	visibility: ListingVisibility;
	suspensionReason: string | null;
	suspendedAt: string | null;
	archiveReason: string | null;
	archivedAt: string | null;
	publishedAt: string | null;
	firstPublishedAt: string | null;
	photoIds: string[];
	ogImage: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface ListingCheckView {
	blockers: PublicationBlocker[];
	warnings: PublicationWarning[];
}

const NOT_FOUND = () => new AppError('LISTING_NOT_FOUND', 'Annonce introuvable.', 404);
const iso = (d: Date | null) => (d ? d.toISOString() : null);

function view(l: ListingRow, photoIds: string[]): ListingView {
	return {
		id: l.id,
		operation: l.operation,
		propertyId: l.propertyId,
		unitId: l.unitId,
		reference: l.reference,
		title: l.title,
		description: l.description,
		price: l.price,
		locationPrecision: l.locationPrecision,
		visibility: l.visibility,
		suspensionReason: l.suspensionReason,
		suspendedAt: iso(l.suspendedAt),
		archiveReason: l.archiveReason,
		archivedAt: iso(l.archivedAt),
		publishedAt: iso(l.publishedAt),
		firstPublishedAt: iso(l.firstPublishedAt),
		photoIds,
		ogImage: l.ogImageKey ? ogImagePath(l.ogImageKey) : null,
		createdAt: l.createdAt.toISOString(),
		updatedAt: l.updatedAt.toISOString()
	};
}

/** Base qui refuse : erreur métier connue, sinon l'erreur d'origine. */
async function db<T>(fn: () => Promise<T>): Promise<T> {
	try {
		return await fn();
	} catch (error) {
		throw fromDatabaseError(error) ?? error;
	}
}

@Injectable()
export class ListingsService {
	constructor(
		private readonly engine: ListingsEngine,
		private readonly properties: PropertiesService,
		private readonly organizations: OrganizationsService,
		private readonly audit: AuditService,
		@InjectQueue(LISTINGS_QUEUE) private readonly queue: Queue<ListingPrepareJobData>
	) {}

	private context(): { tx: Tx; organizationId: string; userId: string; actor: AuditActor } {
		const scope = RequestContext.organization();
		const userId = RequestContext.get()!.userId!;
		return { tx: RequestContext.tx(), organizationId: scope.organizationId, userId, actor: { type: 'user', userId, role: scope.role } };
	}

	private async row(id: string, lock = false): Promise<ListingRow> {
		const { tx, organizationId } = this.context();
		const q = tx
			.select()
			.from(listings)
			.where(and(eq(listings.organizationId, organizationId), eq(listings.id, id)))
			.limit(1);
		const [row] = lock ? await q.for('update') : await q;
		if (!row) throw NOT_FOUND();
		return row;
	}

	private async photoIds(id: string): Promise<string[]> {
		const { tx, organizationId } = this.context();
		const rows = await tx
			.select({ mediaId: listingPhotos.mediaId })
			.from(listingPhotos)
			.where(and(eq(listingPhotos.organizationId, organizationId), eq(listingPhotos.listingId, id)))
			.orderBy(listingPhotos.position);
		return rows.map((r) => r.mediaId);
	}

	async list(): Promise<ListingView[]> {
		const { tx, organizationId } = this.context();
		const rows = await tx.select().from(listings).where(eq(listings.organizationId, organizationId)).orderBy(desc(listings.createdAt));
		const photos = await tx
			.select({ listingId: listingPhotos.listingId, mediaId: listingPhotos.mediaId })
			.from(listingPhotos)
			.where(eq(listingPhotos.organizationId, organizationId))
			.orderBy(listingPhotos.position);
		return rows.map((r) =>
			view(
				r,
				photos.filter((p) => p.listingId === r.id).map((p) => p.mediaId)
			)
		);
	}

	async get(id: string): Promise<ListingView> {
		return view(await this.row(id), await this.photoIds(id));
	}

	/** Ce qui manque pour publier, et les avertissements (prix différent du loyer). */
	async check(id: string): Promise<ListingCheckView> {
		const { tx, organizationId } = this.context();
		const row = await this.row(id);
		const e = await this.engine.evaluateOne(tx, organizationId, row);
		if (!e) throw NOT_FOUND();
		return {
			blockers: e.blockers,
			warnings: publicationWarnings({ operation: row.operation, price: row.price, unitRent: e.unit?.rent ?? null })
		};
	}

	/** Création, à l'état interne : rien n'est publié (règle 7). */
	async create(input: CreateListingData): Promise<ListingView> {
		const { tx, organizationId, userId, actor } = this.context();
		const propertyId =
			input.operation === 'rent'
				? (await this.properties.getUnit(input.unitId)).propertyId
				: (await this.properties.get(input.propertyId)).id;
		const unitId = input.operation === 'rent' ? input.unitId : null;
		let reference = newListingReference();
		for (let attempt = 0; ; attempt += 1) {
			try {
				await tx.transaction(async (sp) => {
					await sp.insert(listings).values({
						id: input.id,
						organizationId,
						operation: input.operation,
						propertyId,
						unitId,
						reference,
						title: input.title,
						description: input.description,
						price: input.price,
						locationPrecision: input.locationPrecision,
						createdBy: userId
					});
				});
				break;
			} catch (error) {
				const pg = (error as { cause?: { constraint?: string }; constraint?: string }) ?? {};
				const constraint = pg.constraint ?? pg.cause?.constraint;
				if (constraint === 'listings_reference_key' && attempt < 5) {
					reference = newListingReference();
					continue;
				}
				throw fromDatabaseError(error) ?? error;
			}
		}
		await this.replacePhotos(input.id, input.photoIds);
		await this.audit.record(tx, {
			actor,
			organizationId,
			action: 'listing.create',
			objectType: 'listing',
			objectId: input.id,
			after: { operation: input.operation, propertyId, unitId, reference, title: input.title, price: input.price, photoIds: input.photoIds }
		});
		return this.get(input.id);
	}

	/** Modification : titre, description, prix, précision de l'emplacement, photos et leur ordre. */
	async update(id: string, input: UpdateListingInput): Promise<ListingView> {
		const { tx, organizationId, actor } = this.context();
		const row = await this.row(id, true);
		if (row.visibility === 'archived') throw new AppError('LISTING_ARCHIVED', 'Cette annonce est retirée : elle ne change plus.', 409);
		const before = { title: row.title, description: row.description, price: row.price, locationPrecision: row.locationPrecision };
		const patch: Partial<typeof before> = {};
		if (input.title !== undefined) patch.title = input.title;
		if (input.description !== undefined) patch.description = input.description ?? null;
		if (input.price !== undefined) patch.price = input.price;
		if (input.locationPrecision !== undefined) patch.locationPrecision = input.locationPrecision;
		if ((row.visibility === 'published' || row.visibility === 'pending_review') && patch.price === null) {
			throw new AppError('PRICE_REQUIRED', 'Une annonce en ligne garde son prix.', 409);
		}
		const changes = diff(before, patch);
		const beforePhotos = await this.photoIds(id);
		if (changes)
			await db(() =>
				tx
					.update(listings)
					.set(patch)
					.where(and(eq(listings.organizationId, organizationId), eq(listings.id, id)))
			);
		const photosChanged = input.photoIds !== undefined && JSON.stringify(input.photoIds) !== JSON.stringify(beforePhotos);
		if (photosChanged) {
			if ((row.visibility === 'published' || row.visibility === 'pending_review') && input.photoIds!.length < 3) {
				throw new AppError('LISTING_PHOTOS', 'Une annonce en ligne garde au moins 3 photos.', 409);
			}
			await this.replacePhotos(id, input.photoIds!);
		}
		if (changes || photosChanged) {
			await this.audit.record(tx, {
				actor,
				organizationId,
				action: 'listing.update',
				objectType: 'listing',
				objectId: id,
				before: { ...changes?.before, ...(photosChanged ? { photoIds: beforePhotos } : {}) },
				after: { ...changes?.after, ...(photosChanged ? { photoIds: input.photoIds } : {}) }
			});
			// Une annonce en ligne : la vitrine suit (projection, image Open Graph, purge).
			if (row.visibility === 'published') await this.refresh();
		}
		return this.get(id);
	}

	private async replacePhotos(id: string, mediaIds: readonly string[]): Promise<void> {
		const { tx, organizationId } = this.context();
		await db(async () => {
			await tx.delete(listingPhotos).where(and(eq(listingPhotos.organizationId, organizationId), eq(listingPhotos.listingId, id)));
			for (const [position, mediaId] of mediaIds.entries()) {
				await tx.insert(listingPhotos).values({ id: newId(), organizationId, listingId: id, mediaId, position });
			}
		});
	}

	/**
	 * Demande de publication : toutes les conditions vérifiées ici (409 PUBLICATION_BLOCKED avec ce qui manque), puis
	 * l'annonce passe « en préparation » ; le worker fait l'image Open Graph et la met en ligne. Un bailleur y donne,
	 * ou non, son accord pour afficher son numéro (Q4).
	 */
	async publish(id: string, input: { phoneVisible?: boolean | undefined }): Promise<ListingView> {
		const { tx, organizationId, actor } = this.context();
		const row = await this.row(id, true);
		if (row.visibility !== 'internal' && row.visibility !== 'suspended') {
			throw new AppError('LISTING_TRANSITION', 'Cette annonce est déjà en ligne, en préparation ou retirée.', 409, {
				visibility: row.visibility
			});
		}
		const e = await this.engine.evaluateOne(tx, organizationId, row);
		if (!e) throw NOT_FOUND();
		if (e.blockers.length) {
			throw new AppError('PUBLICATION_BLOCKED', 'La publication est impossible pour l’instant.', 409, { blockers: e.blockers });
		}
		if (input.phoneVisible !== undefined && e.organization.type === 'landlord') {
			await this.organizations.setPublicPhoneVisible(input.phoneVisible, tx);
		}
		await db(() => this.engine.transition(tx, row, 'pending_review', {}, actor, undefined, 'listing.publish_request', {}));
		RequestContext.afterCommit(async () => {
			await this.queue.add(LISTING_PREPARE_JOB, { organizationId, listingId: id }, { jobId: `prepare-${id}-${Date.now()}` });
		});
		return this.get(id);
	}

	/** Retrait à la main : définitif ; la vitrine et son cache suivent aussitôt. */
	async withdraw(id: string): Promise<ListingView> {
		const { tx, organizationId, actor } = this.context();
		const row = await this.row(id, true);
		if (row.visibility === 'archived') return this.get(id);
		await db(() => this.engine.transition(tx, row, 'archived', { archiveReason: 'withdrawn' }, actor, undefined, 'listing.withdraw', {}));
		const paths = await this.engine.syncProjection(tx, organizationId, [], [id]);
		RequestContext.afterCommit(() => this.engine.afterChange(paths));
		return this.get(id);
	}

	/** Projection et cache de l'organisation remis à jour après la validation (modification d'une annonce en ligne). */
	private async refresh(): Promise<void> {
		const { tx, organizationId } = this.context();
		const result = await this.engine.reconcile(tx, organizationId, undefined, RequestContext.get()?.origin);
		RequestContext.afterCommit(() => this.engine.afterChange(result.paths));
	}
}
