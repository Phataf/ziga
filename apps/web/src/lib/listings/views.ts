/**
 * Annonces et prospects dans l'application (lot 12) : lectures de la base de l'appareil mises en forme, sans logique
 * métier (règles dans packages/shared/src/listings.ts, vérifiées par l'API).
 */
import {
	LEAD_TRANSITIONS,
	listingPath,
	unitListingStatus,
	type LeadSource,
	type LeadStatus,
	type ListingOperation,
	type ListingVisibility,
	type LocationPrecision,
	type PublicationBlocker,
	type UnitListingStatus
} from '@ziga/shared/listings';
import { formatDate, toIsoDate } from '@ziga/shared/dates';
import { fr } from '../i18n/fr';
import type { Tone } from '../properties/views';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
const int = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));

export interface ListingItem {
	id: string;
	operation: ListingOperation;
	propertyId: string;
	unitId: string | null;
	reference: string;
	title: string;
	description: string | null;
	price: number | null;
	locationPrecision: LocationPrecision;
	visibility: ListingVisibility;
	suspensionReason: string | null;
	suspendedAt: string | null;
	archiveReason: string | null;
	archivedAt: string | null;
	publishedAt: string | null;
	createdAt: string;
	updatedAt: string;
}

export function toListing(r: Row): ListingItem {
	return {
		id: String(r.id),
		operation: (str(r.operation) ?? 'rent') as ListingOperation,
		propertyId: String(r.property_id ?? ''),
		unitId: str(r.unit_id),
		reference: String(r.reference ?? ''),
		title: String(r.title ?? ''),
		description: str(r.description),
		price: int(r.price),
		locationPrecision: (str(r.location_precision) ?? 'neighborhood') as LocationPrecision,
		visibility: (str(r.visibility) ?? 'internal') as ListingVisibility,
		suspensionReason: str(r.suspension_reason),
		suspendedAt: str(r.suspended_at),
		archiveReason: str(r.archive_reason),
		archivedAt: str(r.archived_at),
		publishedAt: str(r.published_at),
		createdAt: str(r.created_at) ?? '',
		updatedAt: str(r.updated_at) ?? ''
	};
}

/** Couleur de l'état d'une annonce. */
export function listingTone(v: ListingVisibility): Tone {
	return v === 'published' ? 'success' : v === 'pending_review' ? 'info' : v === 'suspended' ? 'warning' : 'secondary';
}

/** État affiché, avec sa cause pour une annonce suspendue ou retirée. */
export function listingStateLabel(l: Pick<ListingItem, 'visibility' | 'suspensionReason' | 'archiveReason'>): string {
	const t = fr.listings;
	const base = t.visibility[l.visibility];
	if (l.visibility === 'suspended' && l.suspensionReason)
		return `${base} : ${t.suspension[l.suspensionReason as keyof typeof t.suspension] ?? l.suspensionReason}`;
	if (l.visibility === 'archived' && l.archiveReason) return t.archive[l.archiveReason as keyof typeof t.archive] ?? base;
	return base;
}

/**
 * Annonce de l'unité qui compte pour sa quatrième dimension (D14) : la plus récente qui n'est pas retirée, sinon la
 * plus récente retirée ; aucune s'il n'y en a jamais eu.
 */
export function listingOfUnit(listings: readonly ListingItem[], unitId: string): ListingItem | null {
	const mine = listings.filter((l) => l.unitId === unitId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	return mine.find((l) => l.visibility !== 'archived') ?? mine[0] ?? null;
}

/** Quatrième dimension du statut de l'unité, calculée à partir de son annonce. */
export function unitListingDimension(listing: Pick<ListingItem, 'visibility'> | null): {
	status: UnitListingStatus;
	value: string;
	tone: Tone;
} {
	const status = unitListingStatus(listing);
	const tone: Tone =
		status === 'published' ? 'success' : status === 'pending_review' ? 'info' : status === 'suspended' ? 'warning' : 'secondary';
	return { status, value: fr.listings.unitStatus[status], tone };
}

/** Une unité a une annonce vivante (non publiée, en préparation, en ligne ou suspendue) : on la rouvre, on n'en crée pas. */
export function liveListingOfUnit(listings: readonly ListingItem[], unitId: string): ListingItem | null {
	const l = listingOfUnit(listings, unitId);
	return l && l.visibility !== 'archived' ? l : null;
}

/** Libellé de ce qui manque pour publier. */
export function blockerLabel(code: PublicationBlocker | string): string {
	return fr.listings.blockers[code as PublicationBlocker] ?? code;
}

/** Ce qui manque et se règle sur la fiche du bien (photos, statut, emplacement, conditions d'entrée). */
export function blockerFixedOnProperty(code: PublicationBlocker | string): boolean {
	return [
		'PROPERTY_NOT_ACTIVE',
		'PROPERTY_NOT_LOCATED',
		'UNIT_NOT_ACTIVE',
		'UNIT_NOT_READY',
		'NOT_ENOUGH_PHOTOS',
		'MOVE_IN_TERMS_MISSING',
		'PROPERTY_NOT_FOR_SALE'
	].includes(code);
}

/** Titre proposé : « Appartement 2 chambres à Tampouy ». */
export function suggestedTitle(input: {
	typeLabel: string;
	bedrooms: number;
	neighborhood: string | null;
	commune: string | null;
}): string {
	const rooms = input.bedrooms > 0 ? ` ${input.bedrooms} chambre${input.bedrooms > 1 ? 's' : ''}` : '';
	const place = input.neighborhood ?? input.commune;
	return `${input.typeLabel}${rooms}${place ? ` à ${place}` : ''}`.slice(0, 100);
}

/** Adresse publique de l'annonce sur la vitrine. */
export function publicListingUrl(origin: string, l: Pick<ListingItem, 'title' | 'reference'>): string {
	return new URL(listingPath(l.title, l.reference), origin).toString();
}

// ---------------------------------------------------------------- prospects

export interface LeadItem {
	id: string;
	listingId: string | null;
	source: LeadSource;
	name: string;
	phone: string;
	message: string | null;
	status: LeadStatus;
	assignedMemberId: string | null;
	notes: string | null;
	lastContactAt: string | null;
	createdAt: string;
	updatedAt: string;
}

export function toLead(r: Row): LeadItem {
	return {
		id: String(r.id),
		listingId: str(r.listing_id),
		source: (str(r.source) ?? 'form') as LeadSource,
		name: String(r.name ?? ''),
		phone: String(r.phone ?? ''),
		message: str(r.message),
		status: (str(r.status) ?? 'new') as LeadStatus,
		assignedMemberId: str(r.assigned_member_id),
		notes: str(r.notes),
		lastContactAt: str(r.last_contact_at),
		createdAt: str(r.created_at) ?? '',
		updatedAt: str(r.updated_at) ?? ''
	};
}

/** « Reçu le jj/mm/aaaa » ; un prospect noté sur l'appareil n'a sa date qu'après l'envoi : aujourd'hui. */
export function leadReceived(l: Pick<LeadItem, 'createdAt'>, today: string = toIsoDate()): string {
	return fr.leads.received(formatDate(l.createdAt ? l.createdAt.slice(0, 10) : today));
}

export function leadTone(s: LeadStatus): Tone {
	return s === 'new' ? 'info' : s === 'converted' ? 'success' : s === 'no_follow_up' ? 'secondary' : 'warning';
}

/** Statuts proposés : le statut actuel, puis les passages permis (jamais de retour à « nouveau »). */
export function leadStatusChoices(current: LeadStatus): LeadStatus[] {
	return [current, ...LEAD_TRANSITIONS[current]];
}

/** Prospects d'un statut, les plus récents d'abord. */
export function filterLeads(leads: readonly LeadItem[], status: LeadStatus | 'all'): LeadItem[] {
	return leads
		.filter((l) => status === 'all' || l.status === status)
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

/**
 * Notification des nouveaux prospects : ceux qui arrivent (statut « nouveau ») après le premier chargement de l'écran.
 * Le premier relevé ne notifie rien (le lien « N nouveaux prospects » les montre déjà).
 */
export function arrivedLeads(seen: ReadonlySet<string> | null, current: readonly Pick<LeadItem, 'id' | 'status'>[]): string[] {
	if (seen === null) return [];
	return current.filter((l) => l.status === 'new' && !seen.has(l.id)).map((l) => l.id);
}
