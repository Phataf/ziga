/**
 * Moteur des annonces (lot 12) : ce qu'une annonce peut montrer, et ce que montre la vitrine.
 *
 * - `evaluate` : pour les annonces d'une organisation, le contexte de publication (packages/shared, `publicationBlockers`)
 *   lu par les services publics des modules qui détiennent les cibles (biens et unités, mandats, organisation,
 *   interrupteurs), dans la transaction donnée : les routes comme le worker l'appellent.
 * - `reconcile` : l'annonce suit l'unité (D14) : suspendue quand sa cible cesse d'être publiable, retirée au bout de
 *   30 jours, jamais remise en ligne seule ; projection publique (`showcase_listings`) remise à jour, masquée quand
 *   l'interrupteur `listings.publication` est coupé ou l'organisation suspendue, sans toucher à l'état de l'annonce.
 * - `prepare` : publication demandée (`pending_review`) : image Open Graph, puis mise en ligne, ou retour à l'état
 *   interne si une condition manque désormais.
 * Chaque changement de la vitrine rend les pages à purger ; l'appelant les purge après la validation (`afterChange`).
 */
import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import { toIsoDate } from '@ziga/shared/dates';
import { base64Url } from '@ziga/shared/payments';
import {
	listingPath,
	listingPublicPoint,
	publicationBlockers,
	purgePaths,
	reconcileListing,
	rentAvailability,
	saleOccupancy,
	showcaseVisible,
	type ListingOperation,
	type ListingVisibility,
	type PublicationBlocker,
	type PublicationContext,
	type PublishingMandate
} from '@ziga/shared/listings';
import type { Queue } from 'bullmq';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import type { AuditOrigin } from '../../common/request-context.js';
import { APP_CONFIG } from '../../config/config.module.js';
import type { AppConfig } from '../../config/env.js';
import type { Tx } from '../../db/database.js';
import { listingChanges, listingPhotos, listings, showcaseListings } from '../../db/schema/listings.js';
import { LISTINGS_PURGE_JOB, LISTINGS_QUEUE, type ListingsPurgeJobData } from '../../jobs/queues.js';
import { RedisService } from '../../redis/redis.module.js';
import { STORAGE, type StorageAdapter } from '../../storage/storage.js';
import { AuditService, type AuditActor } from '../audit/audit.service.js';
import { FeaturesService } from '../features/features.service.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { OwnersService } from '../owners/owners.service.js';
import { mediaVariantKey } from '../properties/media-processing.js';
import {
	PropertiesService,
	type ListingPropertyTarget,
	type ListingUnitTarget,
	type ReadyPhoto
} from '../properties/properties.service.js';
import { ogImageStorageKey, renderOgImage } from './og-image.js';

export type ListingRow = typeof listings.$inferSelect;
type ShowcaseInsert = typeof showcaseListings.$inferInsert;

/** Version de la vitrine (Redis) : la clé du cache des résultats change à chaque modification de la projection. */
export const SHOWCASE_VERSION_KEY = 'ziga:showcase:version';

export interface Evaluation {
	listing: ListingRow;
	ctx: PublicationContext;
	blockers: PublicationBlocker[];
	property: ListingPropertyTarget;
	unit: ListingUnitTarget | null;
	/** Photos prêtes, dans l'ordre choisi. */
	photos: ReadyPhoto[];
	organization: { type: 'agency' | 'landlord'; verificationStatus: 'pending' | 'verified' | 'suspended'; publicSlug: string | null };
	publicationEnabled: boolean;
}

export interface ReconcileResult {
	suspended: number;
	archived: number;
	paths: string[];
	/** Annonces en préparation depuis trop longtemps (tâche perdue) : à relancer. */
	stalePending: string[];
}

const SYSTEM: AuditActor = { type: 'system' };
const STALE_PENDING_MS = 2 * 60_000;

@Injectable()
export class ListingsEngine {
	constructor(
		private readonly properties: PropertiesService,
		private readonly owners: OwnersService,
		private readonly organizations: OrganizationsService,
		private readonly features: FeaturesService,
		private readonly audit: AuditService,
		private readonly redis: RedisService,
		@Inject(STORAGE) private readonly storage: StorageAdapter,
		@Inject(APP_CONFIG) private readonly config: AppConfig,
		@InjectQueue(LISTINGS_QUEUE) private readonly queue: Queue
	) {}

	// ---------------------------------------------------------------- évaluation

	/** Contexte de publication de chaque annonce donnée (même organisation). */
	async evaluate(tx: Tx, organizationId: string, rows: readonly ListingRow[], today = toIsoDate()): Promise<Evaluation[]> {
		if (!rows.length) return [];
		const profile = await this.organizations.listingProfile(tx, organizationId);
		if (!profile) return [];
		const featureContext = await this.features.organizationContext(organizationId, profile.planId, tx);
		const publicationEnabled = (await this.features.resolve('listings.publication', null, featureContext)).enabled;
		const propertyIds = [...new Set(rows.map((r) => r.propertyId))];
		const targets = await this.properties.listingTargets(tx, organizationId, propertyIds, today);
		const scopes = await this.owners.publishingScopes(tx, organizationId, propertyIds, today);
		const chosen = await tx
			.select({ listingId: listingPhotos.listingId, mediaId: listingPhotos.mediaId, position: listingPhotos.position })
			.from(listingPhotos)
			.where(
				and(
					eq(listingPhotos.organizationId, organizationId),
					inArray(
						listingPhotos.listingId,
						rows.map((r) => r.id)
					)
				)
			)
			.orderBy(asc(listingPhotos.position));
		const ready = await this.properties.readyPhotos(
			tx,
			organizationId,
			chosen.map((c) => c.mediaId)
		);
		const organization = {
			type: profile.type,
			verificationStatus: profile.verificationStatus as Evaluation['organization']['verificationStatus'],
			publicSlug: profile.publicSlug
		};
		const out: Evaluation[] = [];
		for (const listing of rows) {
			const property = targets.get(listing.propertyId);
			if (!property) continue;
			const unit = listing.unitId ? (property.units.find((u) => u.id === listing.unitId) ?? null) : null;
			if (listing.operation === 'rent' && !unit) continue;
			const photos = chosen
				.filter((c) => c.listingId === listing.id)
				.map((c) => ready.get(c.mediaId))
				.filter((p): p is ReadyPhoto => !!p);
			const mandates: PublishingMandate[] = scopes
				.filter(
					(s) => s.propertyId === listing.propertyId && (listing.operation === 'sale' || s.unitId === null || s.unitId === listing.unitId)
				)
				.map((s) => ({ type: s.mandateType, canPublish: s.canPublish, wholeProperty: s.unitId === null }));
			const ctx: PublicationContext = {
				target:
					listing.operation === 'rent'
						? {
								operation: 'rent',
								unit: { recordStatus: unit!.recordStatus, technicalStatus: unit!.technicalStatus, occupancy: unit!.occupancy },
								propertyLocated: !!(property.communeId && property.neighborhoodId && property.communePoint),
								depositAmount: unit!.depositAmount,
								advanceMonths: unit!.advanceMonths
							}
						: { operation: 'sale', property: { recordStatus: property.recordStatus, operation: property.operation } },
				organization,
				publicationEnabled,
				mandates,
				photoCount: photos.length,
				price: listing.price
			};
			out.push({ listing, ctx, blockers: publicationBlockers(ctx), property, unit, photos, organization, publicationEnabled });
		}
		return out;
	}

	async evaluateOne(tx: Tx, organizationId: string, listing: ListingRow, today = toIsoDate()): Promise<Evaluation | null> {
		return (await this.evaluate(tx, organizationId, [listing], today))[0] ?? null;
	}

	// ---------------------------------------------------------------- projection publique

	/** Ligne publique d'une annonce publiée ; seules les colonnes publiques, jamais le repère ni les notes. */
	projection(e: Evaluation): ShowcaseInsert | null {
		const { listing, property, unit } = e;
		if (listing.visibility !== 'published' || !listing.publishedAt || listing.price === null || !property.communeId) return null;
		if (!property.communePoint || e.photos.length < 3) return null;
		const point = listingPublicPoint({
			precision: listing.locationPrecision,
			gps: property.gps,
			place: { neighborhood: property.neighborhoodPoint, commune: property.communePoint }
		});
		const segment = listingPath(listing.title, listing.reference).slice('/annonce/'.length);
		const base: ShowcaseInsert = {
			listingId: listing.id,
			organizationId: listing.organizationId,
			organizationType: e.organization.type,
			reference: listing.reference,
			pathSegment: segment,
			operation: listing.operation,
			title: listing.title,
			description: listing.description,
			price: listing.price,
			communeId: property.communeId,
			neighborhoodId: property.neighborhoodId,
			pointLat: point.lat,
			pointLng: point.lng,
			pointPrecision: point.precision,
			propertyType: property.type,
			photos: e.photos.map((p) => ({ key: p.variantsKey, width: p.width, height: p.height })),
			ogImageKey: listing.ogImageKey,
			publishedAt: listing.publishedAt,
			visible: showcaseVisible({
				visibility: listing.visibility,
				publicationEnabled: e.publicationEnabled,
				organizationSuspended: e.organization.verificationStatus === 'suspended'
			}),
			amenities: [],
			declaredLandDocuments: []
		};
		if (listing.operation === 'rent' && unit) {
			return {
				...base,
				unitType: unit.type,
				bedrooms: unit.bedrooms,
				livingRooms: unit.livingRooms,
				bathrooms: unit.bathrooms,
				surfaceM2: unit.surfaceM2,
				landAreaM2: unit.landAreaM2,
				furnished: unit.furnished,
				amenities: unit.amenities,
				charges: unit.charges,
				depositAmount: unit.depositAmount,
				advanceMonths: unit.advanceMonths,
				availableFrom:
					unit.occupancy === 'notice' && unit.noticeExitOn
						? (rentAvailability({ occupancy: 'notice', leaseEndsOn: unit.noticeExitOn }) as { date: string }).date
						: null,
				saleOccupied: null
			};
		}
		const sum = (pick: (u: ListingUnitTarget) => number | null) => {
			const values = property.units.map(pick);
			return values.length && values.every((v) => v !== null) ? values.reduce<number>((a, v) => a + v!, 0) : null;
		};
		return {
			...base,
			unitType: null,
			bedrooms: sum((u) => u.bedrooms),
			livingRooms: sum((u) => u.livingRooms),
			bathrooms: sum((u) => u.bathrooms),
			surfaceM2: sum((u) => u.surfaceM2),
			landAreaM2: property.units.reduce<number | null>(
				(m, u) => (u.landAreaM2 !== null && (m === null || u.landAreaM2 > m) ? u.landAreaM2 : m),
				null
			),
			furnished: null,
			amenities: [...new Set(property.units.flatMap((u) => u.amenities))].sort(),
			charges: null,
			depositAmount: null,
			advanceMonths: null,
			availableFrom: null,
			saleOccupied: saleOccupancy(property.units.map((u) => u.occupancy)) === 'occupied',
			declaredLandDocuments: property.declaredLandDocuments.filter((d) => d !== 'none')
		};
	}

	/**
	 * Met la ligne publique de ces annonces à jour (création, modification, suppression) ; rend les pages à purger quand
	 * la vitrine change.
	 */
	async syncProjection(
		tx: Tx,
		organizationId: string,
		evaluations: readonly Evaluation[],
		extraRemoved: readonly string[] = []
	): Promise<string[]> {
		const ids = [...evaluations.map((e) => e.listing.id), ...extraRemoved];
		if (!ids.length) return [];
		const existing = await tx
			.select()
			.from(showcaseListings)
			.where(and(eq(showcaseListings.organizationId, organizationId), inArray(showcaseListings.listingId, ids)));
		const byId = new Map(existing.map((r) => [r.listingId, r]));
		const paths: string[] = [];
		const slug = evaluations[0]?.organization.type === 'agency' ? (evaluations[0]?.organization.publicSlug ?? null) : null;
		const pathsOf = (operation: ListingOperation, segment: string) =>
			purgePaths({ listingPath: `/annonce/${segment}`, operation, organizationSlug: slug });
		for (const e of evaluations) {
			const desired = this.projection(e);
			const current = byId.get(e.listing.id);
			byId.delete(e.listing.id);
			if (!desired) {
				if (current) {
					await tx
						.delete(showcaseListings)
						.where(and(eq(showcaseListings.organizationId, organizationId), eq(showcaseListings.listingId, e.listing.id)));
					paths.push(...pathsOf(current.operation, current.pathSegment));
				}
				continue;
			}
			if (current && sameProjection(current, desired)) continue;
			await tx
				.insert(showcaseListings)
				.values({ ...desired, updatedAt: new Date() })
				.onConflictDoUpdate({ target: showcaseListings.listingId, set: { ...desired, updatedAt: new Date() } });
			paths.push(...pathsOf(desired.operation, desired.pathSegment));
			if (current && current.pathSegment !== desired.pathSegment) paths.push(`/annonce/${current.pathSegment}`);
		}
		for (const current of byId.values()) {
			await tx
				.delete(showcaseListings)
				.where(and(eq(showcaseListings.organizationId, organizationId), eq(showcaseListings.listingId, current.listingId)));
			paths.push(...pathsOf(current.operation, current.pathSegment));
		}
		return [...new Set(paths)];
	}

	// ---------------------------------------------------------------- l'annonce suit l'unité

	/** Toutes les annonces vivantes de l'organisation : suspension, retrait au bout de 30 jours, projection. */
	async reconcile(tx: Tx, organizationId: string, today = toIsoDate(), origin: AuditOrigin = 'job'): Promise<ReconcileResult> {
		const rows = await tx
			.select()
			.from(listings)
			.where(and(eq(listings.organizationId, organizationId), inArray(listings.visibility, ['pending_review', 'published', 'suspended'])))
			.for('update');
		const evaluations = await this.evaluate(tx, organizationId, rows, today);
		const result: ReconcileResult = { suspended: 0, archived: 0, paths: [], stalePending: [] };
		const now = Date.now();
		for (const e of evaluations) {
			const l = e.listing;
			const action = reconcileListing(
				{ visibility: l.visibility, suspendedOn: l.suspendedAt ? toIsoDate(l.suspendedAt) : null },
				e.ctx,
				today
			);
			if (action.kind === 'suspend') {
				e.listing = await this.transition(tx, l, 'suspended', { suspensionReason: action.reason }, SYSTEM, origin, 'listing.suspend', {
					reason: action.reason,
					blockers: e.blockers
				});
				result.suspended += 1;
			} else if (action.kind === 'archive') {
				e.listing = await this.transition(tx, l, 'archived', { archiveReason: action.reason }, SYSTEM, origin, 'listing.archive', {
					reason: action.reason
				});
				result.archived += 1;
			} else if (
				l.visibility === 'pending_review' &&
				l.publicationRequestedAt &&
				now - l.publicationRequestedAt.getTime() > STALE_PENDING_MS
			) {
				result.stalePending.push(l.id);
			} else if (l.visibility === 'published' && e.photos[0] && l.ogMediaId !== e.photos[0].id) {
				e.listing = await this.refreshOgImage(tx, l, e.photos[0]);
			}
		}
		// Annonces qui ont une ligne publique sans être vivantes (retirées à la main entre-temps, par exemple).
		const live = new Set(evaluations.map((e) => e.listing.id));
		const orphans = (
			await tx.select({ id: showcaseListings.listingId }).from(showcaseListings).where(eq(showcaseListings.organizationId, organizationId))
		)
			.map((r) => r.id)
			.filter((id) => !live.has(id));
		result.paths = await this.syncProjection(tx, organizationId, evaluations, orphans);
		return result;
	}

	/**
	 * File durable (migration 0029) : les changements non traités de l'organisation, pris sans attendre un autre worker
	 * (`skip locked`), puis l'organisation réconciliée et ces lignes marquées, dans la même transaction. Idempotent : une
	 * ligne traitée deux fois ne change rien de plus. Rien à traiter : null.
	 */
	async drain(tx: Tx, organizationId: string, today = toIsoDate()): Promise<(ReconcileResult & { changes: number }) | null> {
		const pending = await tx
			.select({ id: listingChanges.id })
			.from(listingChanges)
			.where(and(eq(listingChanges.organizationId, organizationId), isNull(listingChanges.processedAt)))
			.for('update', { skipLocked: true });
		if (!pending.length) return null;
		const result = await this.reconcile(tx, organizationId, today, 'job');
		await tx
			.update(listingChanges)
			.set({ processedAt: new Date() })
			.where(
				and(
					eq(listingChanges.organizationId, organizationId),
					inArray(
						listingChanges.id,
						pending.map((p) => p.id)
					)
				)
			);
		return { ...result, changes: pending.length };
	}

	/**
	 * Préparation d'une annonce dont la publication est demandée : si toutes les conditions sont encore réunies, image
	 * Open Graph puis mise en ligne ; sinon retour à l'état interne, avec ce qui manque dans le journal.
	 */
	async prepare(tx: Tx, organizationId: string, listingId: string): Promise<{ status: ListingVisibility; paths: string[] }> {
		const [row] = await tx
			.select()
			.from(listings)
			.where(and(eq(listings.organizationId, organizationId), eq(listings.id, listingId)))
			.for('update');
		if (!row || row.visibility !== 'pending_review') return { status: row?.visibility ?? 'internal', paths: [] };
		const e = await this.evaluateOne(tx, organizationId, row);
		if (!e || e.blockers.length) {
			await this.transition(tx, row, 'internal', {}, SYSTEM, 'job', 'listing.publication_failed', { blockers: e?.blockers ?? [] });
			return { status: 'internal', paths: [] };
		}
		let listing = row;
		if (e.photos[0] && listing.ogMediaId !== e.photos[0].id) listing = await this.refreshOgImage(tx, listing, e.photos[0]);
		e.listing = await this.transition(tx, listing, 'published', {}, SYSTEM, 'job', 'listing.published', {});
		return { status: 'published', paths: await this.syncProjection(tx, organizationId, [e]) };
	}

	/** Passage d'état et sa ligne de journal ; la base pose les dates et vérifie le passage. */
	async transition(
		tx: Tx,
		row: ListingRow,
		to: ListingVisibility,
		fields: Partial<Pick<ListingRow, 'suspensionReason' | 'archiveReason'>>,
		actor: AuditActor,
		origin: AuditOrigin | undefined,
		action: string,
		details: Record<string, unknown>
	): Promise<ListingRow> {
		const [updated] = await tx
			.update(listings)
			.set({ visibility: to, ...fields, updatedBy: actor.type === 'user' ? actor.userId : null })
			.where(and(eq(listings.organizationId, row.organizationId), eq(listings.id, row.id)))
			.returning();
		await this.audit.record(tx, {
			actor,
			organizationId: row.organizationId,
			action,
			objectType: 'listing',
			objectId: row.id,
			before: { visibility: row.visibility },
			after: { visibility: to, ...fields, ...details },
			...(origin ? { origin } : {})
		});
		return updated!;
	}

	/** Image Open Graph refaite depuis la première photo (variante de 1600 px). */
	private async refreshOgImage(tx: Tx, row: ListingRow, photo: ReadyPhoto): Promise<ListingRow> {
		const source = await this.storage.get(mediaVariantKey(photo.variantsKey, 1600));
		const image = await renderOgImage(source);
		const key = base64Url(randomBytes(16));
		await this.storage.put(ogImageStorageKey(key), image, 'image/jpeg');
		const [updated] = await tx
			.update(listings)
			.set({ ogImageKey: key, ogMediaId: photo.id })
			.where(and(eq(listings.organizationId, row.organizationId), eq(listings.id, row.id)))
			.returning();
		return updated!;
	}

	// ---------------------------------------------------------------- après validation

	/** Origine publique du web (pages à purger). */
	webOrigin(): string {
		return (this.config.WEB_PUBLIC_URL ?? this.config.CORS_ORIGINS[0]!).replace(/\/$/, '');
	}

	/** Vitrine changée : version du cache des résultats, puis purge des pages (tâche retentée en cas d'échec). */
	async afterChange(paths: readonly string[]): Promise<void> {
		if (!paths.length) return;
		await this.bumpVersion();
		const origin = this.webOrigin();
		await this.queue.add(LISTINGS_PURGE_JOB, { urls: paths.map((p) => `${origin}${p}`) } satisfies ListingsPurgeJobData, {
			attempts: 8,
			backoff: { type: 'exponential', delay: 2_000 }
		});
	}

	async bumpVersion(): Promise<void> {
		try {
			const c = this.redis.client;
			if (c.status === 'wait' || c.status === 'end') await c.connect();
			await c.incr(SHOWCASE_VERSION_KEY);
		} catch {
			// Redis indisponible : le cache des résultats expire de lui-même (60 secondes).
		}
	}
}

function sameProjection(current: typeof showcaseListings.$inferSelect, desired: ShowcaseInsert): boolean {
	const norm = (v: unknown) => (v instanceof Date ? v.toISOString() : v === undefined ? null : v);
	return (Object.keys(desired) as (keyof ShowcaseInsert)[])
		.filter((k) => k !== 'updatedAt')
		.every((k) => JSON.stringify(norm(current[k as keyof typeof current])) === JSON.stringify(norm(desired[k])));
}
