/**
 * Recherches des clients d'une organisation, sur l'appareil (lot 12 bis, D31). Les lignes viennent de la base locale de
 * l'organisation active (jamais d'une autre) ; le rapprochement est la règle partagée `matchClientSearch` : unités
 * disponibles au sens de la règle 13, publiées ou non, en préavis comprises ; biens sous mandat de vente en vigueur,
 * occupés compris, au prix de leur annonce de vente, sinon « Prix à confirmer » (réponse du porteur, option C).
 */
import { effectiveMandateStatus } from '@ziga/shared/owners';
import { listingPath } from '@ziga/shared/listings';
import type { RecordStatus, TechnicalStatus } from '@ziga/shared/properties';
import {
	matchClientSearch,
	rentOffer,
	saleOffer,
	SEARCH_ALERT_DEFAULTS,
	searchCriteriaSchema,
	type ClientSearchMatch,
	type ClientSearchOffer,
	type ClientSearchStatus,
	type SearchCriteria
} from '@ziga/shared/search-match';
import { formatFcfa } from '@ziga/shared/money';
import { occupancyFromSignals } from '#lib/leases/views.ts';

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null);

export interface ClientSearchItem {
	id: string;
	criteria: SearchCriteria;
	name: string;
	phone: string | null;
	leadId: string | null;
	assignedMemberId: string | null;
	status: ClientSearchStatus;
	contactConsentAt: string | null;
	updatedAt: string | null;
}

export function toClientSearch(r: Row): ClientSearchItem {
	let criteria: SearchCriteria;
	try {
		criteria = searchCriteriaSchema.parse(typeof r.criteria === 'string' ? JSON.parse(r.criteria) : r.criteria);
	} catch {
		// Critères illisibles (ligne abîmée) : une recherche sans lieu ne correspond à rien.
		criteria = { operation: 'rent', places: [], types: [], bedroomsMin: null, budgetMax: 1, furnished: 'any', moveInBy: null };
	}
	return {
		id: String(r.id),
		criteria,
		name: String(r.name ?? ''),
		phone: str(r.phone),
		leadId: str(r.lead_id),
		assignedMemberId: str(r.assigned_member_id),
		status: (str(r.status) ?? 'active') as ClientSearchStatus,
		contactConsentAt: str(r.contact_consent_at),
		updatedAt: str(r.updated_at)
	};
}

/** Logement proposé, avec ce que l'écran en montre. */
export interface OfferItem {
	offer: ClientSearchOffer;
	/** « A2 · Résidence Wend-Panga » ou le nom du bien. */
	label: string;
	place: string | null;
	/** Annonce en ligne : son adresse publique ; sinon rien (jamais un lien vers une annonce interne). */
	listing: { title: string; reference: string } | null;
}

const published = (r: Row) =>
	str(r.listing_visibility) === 'published' && str(r.listing_reference) && str(r.listing_title)
		? { title: String(r.listing_title), reference: String(r.listing_reference) }
		: null;

export function rentOffersFrom(rows: readonly Row[], today: string): OfferItem[] {
	return rows.flatMap((r) => {
		const offer = rentOffer({
			unitId: String(r.id),
			propertyId: String(r.property_id),
			communeId: String(r.commune_id ?? ''),
			neighborhoodId: str(r.neighborhood_id),
			neighborhoodName: str(r.neighborhood_name),
			unitType: String(r.type ?? ''),
			bedrooms: int(r.bedrooms),
			furnished: r.furnished === null || r.furnished === undefined ? null : Boolean(r.furnished),
			rent: int(r.rent),
			recordStatus: (str(r.record_status) ?? 'draft') as RecordStatus,
			occupancy: occupancyFromSignals(r.lease_signals, today),
			technicalStatus: (str(r.technical_status) ?? 'ready') as TechnicalStatus,
			noticeEndsOn: str(r.notice_ends_on)
		});
		if (!offer) return [];
		const label = [str(r.label), str(r.property_name)].filter(Boolean).join(' · ');
		return [{ offer, label, place: str(r.neighborhood_name), listing: published(r) }];
	});
}

export function saleOffersFrom(rows: readonly Row[], today: string): OfferItem[] {
	return rows.flatMap((r) => {
		let mandates: { status: string; starts_on: string; ends_on: string | null }[] = [];
		try {
			const parsed = JSON.parse(String(r.sale_mandates ?? '[]')) as unknown;
			if (Array.isArray(parsed)) mandates = parsed as typeof mandates;
		} catch {
			mandates = [];
		}
		const inForce = mandates.some(
			(m) => effectiveMandateStatus({ status: m.status as 'active', startsOn: m.starts_on, endsOn: m.ends_on ?? null }, today) === 'active'
		);
		const offer = saleOffer({
			propertyId: String(r.id),
			communeId: String(r.commune_id ?? ''),
			neighborhoodId: str(r.neighborhood_id),
			neighborhoodName: str(r.neighborhood_name),
			propertyType: String(r.type ?? ''),
			bedrooms: int(r.bedrooms_total),
			recordStatus: (str(r.record_status) ?? 'draft') as RecordStatus,
			saleMandateInForce: inForce,
			price: int(r.sale_price)
		});
		return offer ? [{ offer, label: String(r.name ?? ''), place: str(r.neighborhood_name), listing: published(r) }] : [];
	});
}

export type OfferMatch = ClientSearchMatch & { item: OfferItem };

/** Tolérances par défaut des réglages (le back-office les règle pour la vitrine ; l'appareil n'en reçoit pas de copie). */
const TOLERANCES = {
	budgetTolerancePct: SEARCH_ALERT_DEFAULTS.budgetTolerancePct,
	bedroomsTolerance: SEARCH_ALERT_DEFAULTS.bedroomsTolerance
};

export function clientSearchMatches(search: ClientSearchItem, items: readonly OfferItem[]): OfferMatch[] {
	const byOffer = new Map(items.map((i) => [i.offer, i]));
	const operation = items.filter((i) => i.offer.operation === search.criteria.operation);
	return matchClientSearch(
		search.criteria,
		operation.map((i) => i.offer),
		TOLERANCES
	).map((m) => ({ ...m, item: byOffer.get(m.offer)! }));
}

/** « Prévenir par WhatsApp » : seulement si le client accepte d'être recontacté (réponse du porteur) et a un numéro. */
export function canNotify(s: ClientSearchItem): boolean {
	return !!s.contactConsentAt && !!s.phone;
}

/** Message pré-rempli : le logement, son prix s'il est connu, et le lien de l'annonce si elle est en ligne. */
export function whatsappNotice(s: ClientSearchItem, m: OfferItem | OfferMatch, origin: string): string {
	const item = 'item' in m ? m.item : m;
	const price = item.offer.candidate.price;
	const what = item.offer.operation === 'sale' ? 'un bien à vendre' : 'un logement';
	const lines = [
		`Bonjour ${s.name},`,
		`nous avons ${what} qui correspond à votre recherche : ${item.label}${item.place ? `, ${item.place}` : ''}${
			price ? `, ${formatFcfa(price)}${item.offer.operation === 'rent' ? ' par mois' : ''}` : ''
		}.`,
		...(item.listing ? [`Voir l’annonce : ${new URL(listingPath(item.listing.title, item.listing.reference), origin).toString()}`] : []),
		'Êtes-vous toujours intéressé ?'
	];
	return lines.join('\n');
}

/** Fiche d'une unité : les recherches en cours de l'organisation qui lui correspondent. */
export function searchesMatchingUnit(item: OfferItem, searches: readonly ClientSearchItem[]): ClientSearchItem[] {
	return searches.filter((s) => s.status === 'active' && clientSearchMatches(s, [item]).length > 0);
}

/** Noms des lieux d'une recherche (quartier, ou commune entière), pour son résumé. */
export function placeNamesOf(
	c: SearchCriteria,
	communes: readonly { id: string; name: string }[],
	neighborhoods: readonly { id: string; name: string }[]
): string[] {
	return c.places.map((p) =>
		p.neighborhoodId
			? (neighborhoods.find((n) => n.id === p.neighborhoodId)?.name ?? p.communeId)
			: (communes.find((x) => x.id === p.communeId)?.name ?? p.communeId)
	);
}

/** Couleur du statut d'une recherche. */
export function statusTone(s: ClientSearchStatus): 'info' | 'success' | 'secondary' {
	return s === 'active' ? 'info' : s === 'found' ? 'success' : 'secondary';
}
