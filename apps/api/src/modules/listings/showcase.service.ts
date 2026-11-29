/**
 * Vitrine publique (lot 12) : ce que lisent les pages publiques, et le formulaire de contact.
 *
 * - Lecture : seulement la projection `showcase_listings` (lignes visibles, colonnes publiques) et les fonctions
 *   `showcase_organizations`, `showcase_organization_by_slug` et `showcase_gone`, sans contexte d'organisation. Aucune
 *   donnée privée ne peut en sortir : ni propriétaire, ni repère, ni documents, ni bail.
 * - Cache Redis des résultats (60 s, clé versionnée par chaque changement de la projection), des annonces et des pages
 *   d'agence (5 minutes) ; le jeton du formulaire de contact est ajouté après le cache.
 * - `listings.public_showcase` coupée : toute la vitrine est fermée (page de maintenance) ; `leads.contact_form`
 *   coupée pour l'organisation de l'annonce : pas de formulaire.
 * - Formulaire : limites de débit par adresse IP et par numéro, champ piège, délai minimal, jeton signé ; un prospect
 *   n'appartient qu'à l'organisation de l'annonce (règle 15).
 */
import { Inject, Injectable } from '@nestjs/common';
import {
	contactVerdict,
	encodeShowcaseCursor,
	moveInTotal,
	parseListingSegment,
	publicSuspensionLabel,
	SHOWCASE_PAGE_SIZE,
	showcaseQueryString,
	type ContactFormData,
	type ListingOperation,
	type ShowcaseAgencyView,
	type ShowcaseCardView,
	type ShowcaseCursor,
	type ShowcaseFilters,
	type ShowcaseGoneView,
	type ShowcaseListingView,
	type ShowcaseOrganizationView,
	type ShowcasePageView
} from '@ziga/shared/listings';
import { mediaVariantPath } from '@ziga/shared/properties';
import { and, desc, eq, gte, inArray, lte, or, lt, sql, type SQL } from 'drizzle-orm';
import type { MatchCandidate } from '@ziga/shared/search-match';
import { createHash } from 'node:crypto';
import { AppError } from '../../common/app-error.js';
import { APP_CONFIG } from '../../config/config.module.js';
import type { AppConfig } from '../../config/env.js';
import { DatabaseService } from '../../db/database.module.js';
import type { Tx } from '../../db/database.js';
import { showcaseListings } from '../../db/schema/listings.js';
import { RedisService } from '../../redis/redis.module.js';
import { FeaturesService } from '../features/features.service.js';
import { ThrottleService } from '../identity/throttle.service.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { GeographyService } from '../properties/geography.service.js';
import { ContactTokens } from './contact-token.js';
import { LeadsService } from './leads.service.js';
import { SHOWCASE_VERSION_KEY } from './listings-engine.js';
import { ogImagePath } from './og-image.js';

type Row = typeof showcaseListings.$inferSelect;

interface OrgRow {
	id: string;
	type: 'agency' | 'landlord';
	display_name: string | null;
	public_slug: string | null;
	public_presentation: string | null;
	verified: boolean;
	suspended: boolean;
	phone: string | null;
	logo_id: string | null;
}

const LISTING_TTL_SECONDS = 300;
const PAGE_TTL_SECONDS = 60;
const PLACES_TTL_MS = 10 * 60_000;

export const SHOWCASE_CLOSED = () => new AppError('SHOWCASE_CLOSED', 'La vitrine est momentanément fermée : revenez dans un instant.', 503);

const photoView = (p: { key: string; width: number; height: number }) => ({
	key: mediaVariantPath(p.key, 800),
	width: p.width,
	height: p.height
});

/** Annonce de la vitrine vue par le rapprochement des demandes de recherche. */
export interface SearchCandidate {
	listingId: string;
	organizationId: string;
	reference: string;
	price: number;
	candidate: MatchCandidate;
}

@Injectable()
export class ShowcaseService {
	readonly tokens: ContactTokens;
	private places: { at: number; communes: Map<string, string>; neighborhoods: Map<string, string> } | null = null;

	constructor(
		private readonly database: DatabaseService,
		private readonly redis: RedisService,
		private readonly features: FeaturesService,
		private readonly organizations: OrganizationsService,
		private readonly geography: GeographyService,
		private readonly throttle: ThrottleService,
		private readonly leads: LeadsService,
		@Inject(APP_CONFIG) private readonly config: AppConfig
	) {
		this.tokens = new ContactTokens(config.SHOWCASE_FORM_SECRET);
	}

	// ---------------------------------------------------------------- état, cache

	/** `listings.public_showcase` : arrêt d'urgence de toute la vitrine. */
	async open(): Promise<boolean> {
		return (await this.features.resolve('listings.public_showcase', null, null)).enabled;
	}

	async assertOpen(): Promise<void> {
		if (!(await this.open())) throw SHOWCASE_CLOSED();
	}

	private async redisClient() {
		const c = this.redis.client;
		if (c.status === 'wait' || c.status === 'end') await c.connect();
		return c;
	}

	private async version(): Promise<number> {
		try {
			return Number((await (await this.redisClient()).get(SHOWCASE_VERSION_KEY)) ?? 0);
		} catch {
			return -1;
		}
	}

	/** Lecture en cache ; Redis indisponible : lecture directe, sans cache. */
	private async cached<T>(key: string, ttlSeconds: number, read: () => Promise<T>): Promise<T> {
		const version = await this.version();
		if (version < 0) return read();
		const full = `${key}:v${version}`;
		try {
			const hit = await (await this.redisClient()).get(full);
			if (hit) return JSON.parse(hit) as T;
		} catch {
			return read();
		}
		const value = await read();
		try {
			await (await this.redisClient()).set(full, JSON.stringify(value), 'EX', ttlSeconds);
		} catch {
			// Cache indisponible : la réponse reste juste.
		}
		return value;
	}

	/** Limite de débit (429 RATE_LIMITED). */
	async limit(kind: string, value: string, limit: number, windowMs: number): Promise<void> {
		// Tests de bout en bout seulement : la configuration refuse `off` en production.
		if (this.config.SHOWCASE_RATE_LIMITS === 'off') return;
		const key = `ziga:showcase:${kind}:${createHash('sha256').update(value).digest('base64url').slice(0, 32)}`;
		const r = await this.throttle.hit(key, limit, windowMs);
		if (!r.allowed) {
			throw new AppError('RATE_LIMITED', 'Trop de demandes : réessayez dans un instant.', 429, { retryAfterSeconds: r.retryAfterSeconds });
		}
	}

	private read<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
		// Sans organisation : seule la politique public_read de la projection s'applique (lignes visibles).
		return this.database.withTransaction(fn);
	}

	private async placeNames(): Promise<{ communes: Map<string, string>; neighborhoods: Map<string, string> }> {
		if (this.places && Date.now() - this.places.at < PLACES_TTL_MS) return this.places;
		const { communes, neighborhoods } = await this.read(async (tx) => ({
			communes: await this.geography.communes(tx),
			neighborhoods: await this.geography.neighborhoods(tx)
		}));
		this.places = {
			at: Date.now(),
			communes: new Map(communes.map((c) => [c.id, c.name])),
			neighborhoods: new Map(neighborhoods.map((n) => [n.id, n.name]))
		};
		return this.places;
	}

	/** Communes et quartiers du référentiel, pour le formulaire de recherche. */
	async placesView() {
		const places = await this.cached('ziga:showcase:places', 3600, () =>
			this.read(async (tx) => ({
				communes: (await this.geography.communes(tx)).map((c) => ({ id: c.id, name: c.name })),
				neighborhoods: (await this.geography.neighborhoods(tx)).map((n) => ({ id: n.id, communeId: n.communeId, name: n.name }))
			}))
		);
		// Lot 12 bis : bouton « Je cherche un logement » absent quand `listings.search_alerts` est coupé (hors du cache).
		return { ...places, searchAlerts: (await this.features.resolve('listings.search_alerts', null, null)).enabled };
	}

	private async organizationsOf(tx: Tx, ids: readonly string[]): Promise<Map<string, OrgRow>> {
		if (!ids.length) return new Map();
		// Littéral de tableau PostgreSQL en un seul paramètre (identifiants lus en base : des UUID).
		const r = await tx.execute(sql`select * from showcase_organizations(${`{${ids.join(',')}}`}::uuid[])`);
		return new Map((r.rows as unknown as OrgRow[]).map((o) => [o.id, o]));
	}

	private organizationView(o: OrgRow): ShowcaseOrganizationView {
		return {
			type: o.type,
			displayName: o.display_name,
			publicSlug: o.public_slug,
			verified: o.verified,
			phone: o.phone,
			logo: o.logo_id ? `/logos/${o.id}/${o.logo_id}/web` : null
		};
	}

	private async card(r: Row, org: OrgRow | undefined): Promise<ShowcaseCardView> {
		const names = await this.placeNames();
		return {
			reference: r.reference,
			segment: r.pathSegment,
			operation: r.operation,
			title: r.title,
			price: r.price,
			communeName: names.communes.get(r.communeId) ?? r.communeId,
			neighborhoodName: r.neighborhoodId ? (names.neighborhoods.get(r.neighborhoodId) ?? null) : null,
			unitType: r.unitType,
			propertyType: r.propertyType,
			bedrooms: r.bedrooms,
			surfaceM2: r.surfaceM2,
			furnished: r.furnished,
			availableFrom: r.availableFrom,
			saleOccupied: r.saleOccupied,
			photo: photoView(r.photos[0]!),
			organization: { type: r.organizationType, displayName: org?.display_name ?? null, verified: org?.verified ?? false },
			publishedAt: r.publishedAt.toISOString()
		};
	}

	// ---------------------------------------------------------------- recherche

	async search(
		operation: ListingOperation,
		filters: ShowcaseFilters,
		cursor: ShowcaseCursor | null,
		organizationId?: string
	): Promise<ShowcasePageView> {
		await this.assertOpen();
		// La version de la vitrine est ajoutée par `cached` (même forme que `showcaseCacheKey`).
		const key = `ziga:showcase:${operation}:${showcaseQueryString(filters, cursor)}${organizationId ? `:org:${organizationId}` : ''}`;
		return this.cached(key, PAGE_TTL_SECONDS, () =>
			this.read(async (tx) => {
				const where: (SQL | undefined)[] = [eq(showcaseListings.visible, true), eq(showcaseListings.operation, operation)];
				if (organizationId) where.push(eq(showcaseListings.organizationId, organizationId));
				if (filters.communeId) where.push(eq(showcaseListings.communeId, filters.communeId));
				if (filters.neighborhoodId) where.push(eq(showcaseListings.neighborhoodId, filters.neighborhoodId));
				if (filters.type)
					where.push(operation === 'rent' ? eq(showcaseListings.unitType, filters.type) : eq(showcaseListings.propertyType, filters.type));
				if (filters.budgetMax !== undefined) where.push(lte(showcaseListings.price, filters.budgetMax));
				if (filters.bedroomsMin !== undefined) where.push(gte(showcaseListings.bedrooms, filters.bedroomsMin));
				if (filters.furnished) where.push(eq(showcaseListings.furnished, true));
				if (cursor) {
					const at = new Date(cursor.publishedAt);
					where.push(
						or(lt(showcaseListings.publishedAt, at), and(eq(showcaseListings.publishedAt, at), lt(showcaseListings.listingId, cursor.id)))
					);
				}
				const rows = await tx
					.select()
					.from(showcaseListings)
					.where(and(...where))
					.orderBy(desc(showcaseListings.publishedAt), desc(showcaseListings.listingId))
					.limit(SHOWCASE_PAGE_SIZE + 1);
				const page = rows.slice(0, SHOWCASE_PAGE_SIZE);
				const orgs = await this.organizationsOf(tx, [...new Set(page.map((r) => r.organizationId))]);
				const visible = page.filter((r) => !orgs.get(r.organizationId)?.suspended);
				const last = page.at(-1);
				return {
					items: await Promise.all(visible.map((r) => this.card(r, orgs.get(r.organizationId)))),
					next:
						rows.length > SHOWCASE_PAGE_SIZE && last
							? encodeShowcaseCursor({ publishedAt: last.publishedAt.toISOString(), id: last.listingId })
							: null
				};
			})
		);
	}

	// ---------------------------------------------------------------- annonce

	/** Annonce par son segment d'adresse ; 410 avec de quoi rebondir si elle n'est plus en ligne. */
	async listing(segment: string): Promise<ShowcaseListingView> {
		await this.assertOpen();
		const parsed = parseListingSegment(segment);
		if (!parsed) throw new AppError('LISTING_NOT_FOUND', 'Annonce introuvable.', 404);
		const view = await this.cached(`ziga:showcase:listing:${parsed.reference}`, LISTING_TTL_SECONDS, () =>
			this.readListing(parsed.reference)
		);
		if ('status' in view)
			throw new AppError('LISTING_GONE', 'Ce logement n’est plus disponible.', 410, view as unknown as Record<string, unknown>);
		const contact = view.contactForm ? { token: this.tokens.issue(view.reference) } : null;
		return { ...view, contactForm: contact };
	}

	private async readListing(reference: string): Promise<ShowcaseListingView | ShowcaseGoneView> {
		return this.read(async (tx) => {
			const [r] = await tx.select().from(showcaseListings).where(eq(showcaseListings.reference, reference)).limit(1);
			const orgs = await this.organizationsOf(tx, r ? [r.organizationId] : []);
			const org = r ? orgs.get(r.organizationId) : undefined;
			if (!r || !org || org.suspended) return this.gone(tx, reference);
			const contactEnabled = await this.contactEnabled(r.organizationId);
			const names = await this.placeNames();
			const card = await this.card(r, org);
			return {
				...card,
				description: r.description,
				communeId: r.communeId,
				neighborhoodId: r.neighborhoodId,
				point: { lat: r.pointLat, lng: r.pointLng, precision: r.pointPrecision },
				livingRooms: r.livingRooms,
				bathrooms: r.bathrooms,
				landAreaM2: r.landAreaM2,
				amenities: r.amenities,
				charges: r.charges,
				depositAmount: r.depositAmount,
				advanceMonths: r.advanceMonths,
				moveIn:
					r.operation === 'rent' && r.depositAmount !== null && r.advanceMonths !== null
						? moveInTotal({ rent: r.price, charges: r.charges, depositAmount: r.depositAmount, advanceMonths: r.advanceMonths })
						: null,
				declaredLandDocuments: r.declaredLandDocuments,
				photos: r.photos.map((p) => ({ key: mediaVariantPath(p.key, 1600), width: p.width, height: p.height })),
				ogImage: r.ogImageKey ? ogImagePath(r.ogImageKey) : null,
				organization: this.organizationView(org),
				contactForm: contactEnabled ? { token: '' } : null,
				communeName: names.communes.get(r.communeId) ?? r.communeId
			} satisfies ShowcaseListingView;
		});
	}

	private async gone(tx: Tx, reference: string): Promise<ShowcaseGoneView> {
		const r = await tx.execute(sql`select organization_id, operation, rented from showcase_gone(${reference})`);
		const row = (r.rows as { organization_id: string; operation: ListingOperation; rented: boolean }[])[0];
		if (!row) throw new AppError('LISTING_NOT_FOUND', 'Annonce introuvable.', 404);
		const org = (await this.organizationsOf(tx, [row.organization_id])).get(row.organization_id);
		return {
			status: 'gone',
			label: row.rented ? publicSuspensionLabel('unit_rented') : 'unavailable',
			operation: row.operation,
			organization: {
				type: org?.type ?? 'agency',
				displayName: org && !org.suspended ? org.display_name : null,
				publicSlug: org && !org.suspended ? org.public_slug : null
			}
		};
	}

	/**
	 * `leads.contact_form` pour l'organisation de l'annonce (résolution sans personne), lue dans le contexte de cette
	 * organisation (sa formule, ses désactivations).
	 */
	private async contactEnabled(organizationId: string): Promise<boolean> {
		const context = await this.database.withOrganization(organizationId, async (tx) => {
			const profile = await this.organizations.listingProfile(tx, organizationId);
			return profile ? this.features.organizationContext(organizationId, profile.planId, tx) : null;
		});
		return context ? (await this.features.resolve('leads.contact_form', null, context)).enabled : false;
	}

	// ---------------------------------------------------------------- agence, plan du site

	async agency(slug: string, cursor: ShowcaseCursor | null): Promise<ShowcaseAgencyView> {
		await this.assertOpen();
		const org = await this.read(async (tx) => {
			const r = await tx.execute(sql`select * from showcase_organization_by_slug(${slug})`);
			return (r.rows as unknown as OrgRow[])[0];
		});
		if (!org || org.suspended) throw new AppError('AGENCY_NOT_FOUND', 'Agence introuvable.', 404);
		const rent = await this.search('rent', {}, cursor, org.id);
		const sale = await this.search('sale', {}, null, org.id);
		return {
			organization: { ...this.organizationView(org), presentation: org.public_presentation },
			listings: { items: [...rent.items, ...(cursor ? [] : sale.items)], next: rent.next }
		};
	}

	/** Plan du site : annonces visibles et pages des agences qui en ont. */
	async sitemap(): Promise<{ listings: { segment: string; updatedAt: string }[]; agencies: string[] }> {
		await this.assertOpen();
		return this.cached('ziga:showcase:sitemap', 3600, () =>
			this.read(async (tx) => {
				const rows = await tx
					.select({
						segment: showcaseListings.pathSegment,
						updatedAt: showcaseListings.updatedAt,
						organizationId: showcaseListings.organizationId
					})
					.from(showcaseListings)
					.where(eq(showcaseListings.visible, true))
					.orderBy(desc(showcaseListings.publishedAt))
					.limit(45_000);
				const orgs = await this.organizationsOf(tx, [...new Set(rows.map((r) => r.organizationId))]);
				const live = rows.filter((r) => !orgs.get(r.organizationId)?.suspended);
				return {
					listings: live.map((r) => ({ segment: r.segment, updatedAt: r.updatedAt.toISOString() })),
					agencies: [...new Set([...orgs.values()].filter((o) => !o.suspended && o.public_slug).map((o) => o.public_slug!))]
				};
			})
		);
	}

	// ---------------------------------------------------------------- formulaire de contact

	/**
	 * Envoi du formulaire : limites de débit (adresse IP, numéro), puis champ piège et délai ; un robot reçoit la même
	 * réponse qu'une personne, sans que rien ne soit créé. Le prospect est écrit chez l'organisation de l'annonce.
	 */
	async contact(reference: string, input: ContactFormData, ip: string, now = Date.now()): Promise<{ accepted: true }> {
		await this.assertOpen();
		await this.limit('contact-ip', ip, this.config.SHOWCASE_CONTACT_PER_IP, 10 * 60_000);
		const issuedAt = this.tokens.issuedAt(input.token, reference);
		const verdict = issuedAt === null ? 'expired' : contactVerdict({ website: input.website, issuedAt, now });
		if (verdict === 'honeypot' || verdict === 'too_fast') return { accepted: true };
		if (verdict === 'expired')
			throw new AppError('CONTACT_FORM_EXPIRED', 'Ce formulaire a expiré : rechargez la page, puis renvoyez votre message.', 400);
		await this.limit('contact-phone', input.phone, this.config.SHOWCASE_CONTACT_PER_PHONE, 24 * 3600_000);
		const target = await this.read(async (tx) => {
			const [r] = await tx
				.select({ listingId: showcaseListings.listingId, organizationId: showcaseListings.organizationId })
				.from(showcaseListings)
				.where(eq(showcaseListings.reference, reference))
				.limit(1);
			if (!r) return null;
			const org = (await this.organizationsOf(tx, [r.organizationId])).get(r.organizationId);
			return org && !org.suspended ? { ...r, enabled: await this.contactEnabled(r.organizationId) } : null;
		});
		if (!target) throw new AppError('LISTING_GONE', 'Ce logement n’est plus disponible.', 410);
		if (!target.enabled) throw new AppError('FEATURE_DISABLED', 'Le formulaire de contact n’est pas disponible pour cette annonce.', 403);
		await this.database.withOrganization(target.organizationId, (tx) =>
			this.leads.fromShowcase(tx, target.organizationId, {
				listingId: target.listingId,
				name: input.name,
				phone: input.phone,
				message: input.message
			})
		);
		return { accepted: true };
	}

	// ---------------------------------------------------------------- demandes de recherche (lot 12 bis)
	// Lectures de la seule projection publique, visible de tous : jamais une annonce masquée ni une donnée privée.

	/** Annonces visibles candidates au rapprochement : même opération, communes retenues, prix plafonné (tolérance comprise). */
	async searchCandidates(filter: {
		operation: ListingOperation;
		communeIds: readonly string[];
		maxPrice: number;
		listingIds?: readonly string[];
	}): Promise<SearchCandidate[]> {
		return this.candidates(
			and(
				eq(showcaseListings.visible, true),
				eq(showcaseListings.operation, filter.operation),
				inArray(showcaseListings.communeId, [...filter.communeIds]),
				lte(showcaseListings.price, filter.maxPrice),
				filter.listingIds ? inArray(showcaseListings.listingId, [...filter.listingIds]) : undefined
			)!
		);
	}

	/** Annonces encore visibles parmi celles-ci (moteur des alertes : publication, baisse de prix, envoi). */
	async searchCandidatesByIds(listingIds: readonly string[]): Promise<SearchCandidate[]> {
		if (!listingIds.length) return [];
		return this.candidates(and(eq(showcaseListings.visible, true), inArray(showcaseListings.listingId, [...listingIds]))!);
	}

	private async candidates(where: SQL): Promise<SearchCandidate[]> {
		const names = await this.placeNames();
		const rows = await this.read((tx) => tx.select().from(showcaseListings).where(where));
		return rows.map((r) => ({
			listingId: r.listingId,
			organizationId: r.organizationId,
			reference: r.reference,
			price: r.price,
			candidate: {
				operation: r.operation,
				communeId: r.communeId,
				neighborhoodId: r.neighborhoodId,
				neighborhoodName: r.neighborhoodId ? (names.neighborhoods.get(r.neighborhoodId) ?? null) : null,
				typeKey: r.operation === 'rent' ? (r.unitType ?? '') : r.propertyType,
				bedrooms: r.bedrooms,
				furnished: r.furnished,
				price: r.price,
				availableFrom: r.availableFrom
			}
		}));
	}

	/** Cartes de la vitrine des annonces encore visibles, par annonce (les autres sont « Plus disponible »). */
	async searchCards(listingIds: readonly string[]): Promise<Map<string, ShowcaseCardView>> {
		if (!listingIds.length) return new Map();
		const { rows, orgs } = await this.read(async (tx) => {
			const found = await tx
				.select()
				.from(showcaseListings)
				.where(and(eq(showcaseListings.visible, true), inArray(showcaseListings.listingId, [...listingIds])));
			return { rows: found, orgs: await this.organizationsOf(tx, [...new Set(found.map((r) => r.organizationId))]) };
		});
		return new Map(await Promise.all(rows.map(async (r) => [r.listingId, await this.card(r, orgs.get(r.organizationId))] as const)));
	}

	/** Noms des lieux d'une demande (quartier, ou commune entière), dans l'ordre de la demande. */
	async placeLabels(places: readonly { communeId: string; neighborhoodId: string | null }[]): Promise<string[]> {
		const names = await this.placeNames();
		return places.map((p) =>
			p.neighborhoodId ? (names.neighborhoods.get(p.neighborhoodId) ?? p.communeId) : (names.communes.get(p.communeId) ?? p.communeId)
		);
	}

	/**
	 * « Ça m'intéresse » : l'annonce encore visible, son organisation, le formulaire de contact ouvert ou non pour elle,
	 * et son numéro public (celui que la page de l'annonce affiche déjà), sinon null.
	 */
	async searchInterestTarget(listingId: string): Promise<{ organizationId: string; contactEnabled: boolean; phone: string | null } | null> {
		const target = await this.read(async (tx) => {
			const [r] = await tx
				.select({ organizationId: showcaseListings.organizationId })
				.from(showcaseListings)
				.where(and(eq(showcaseListings.listingId, listingId), eq(showcaseListings.visible, true)))
				.limit(1);
			if (!r) return null;
			const org = (await this.organizationsOf(tx, [r.organizationId])).get(r.organizationId);
			return org && !org.suspended ? { organizationId: r.organizationId, phone: org.phone } : null;
		});
		if (!target) return null;
		return { ...target, contactEnabled: await this.contactEnabled(target.organizationId) };
	}
}
