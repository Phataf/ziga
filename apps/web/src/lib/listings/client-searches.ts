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
	CLIENT_SEARCH_TOLERANCES,
	searchCriteriaSchema,
	type ClientSearchMatch,
	type ClientSearchOffer,
	type ClientSearchStatus,
	type SearchCriteria
} from '@ziga/shared/search-match';
import { formatFcfa } from '@ziga/shared/money';
import { fr } from '#lib/i18n/fr.ts';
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

export function clientSearchMatches(search: ClientSearchItem, items: readonly OfferItem[]): OfferMatch[] {
	const byOffer = new Map(items.map((i) => [i.offer, i]));
	const operation = items.filter((i) => i.offer.operation === search.criteria.operation);
	return matchClientSearch(
		search.criteria,
		operation.map((i) => i.offer),
		CLIENT_SEARCH_TOLERANCES
	).map((m) => ({ ...m, item: byOffer.get(m.offer)! }));
}

/** « Prévenir par WhatsApp » : seulement si le client accepte d'être recontacté (réponse du porteur) et a un numéro. */
export function canNotify(s: ClientSearchItem): boolean {
	return !!s.contactConsentAt && !!s.phone;
}

/**
 * Message pré-rempli (texte validé par le porteur). Location : type, chambres, quartier, loyer ; achat : type, quartier,
 * et le prix seulement s'il est connu (jamais « Prix à confirmer »). Le lien de l'annonce seulement si elle est en ligne ;
 * le nom de l'organisation pour signer.
 */
export function whatsappNotice(s: ClientSearchItem, m: OfferItem | OfferMatch, origin: string, organizationName: string): string {
	const item = 'item' in m ? m.item : m;
	const c = item.offer.candidate;
	const rent = item.offer.operation === 'rent';
	const type = rent
		? (fr.properties.unitTypes[c.typeKey as keyof typeof fr.properties.unitTypes] ?? c.typeKey)
		: (fr.properties.types[c.typeKey as keyof typeof fr.properties.types] ?? c.typeKey);
	const rooms = rent && c.bedrooms ? `${c.bedrooms} chambre${c.bedrooms > 1 ? 's' : ''}` : null;
	const price = c.price ? (rent ? `${formatFcfa(c.price)} par mois` : `prix : ${formatFcfa(c.price)}`) : null;
	const what = [type, rooms, c.neighborhoodName, price].filter(Boolean).join(', ');
	const link = item.listing
		? ` Voir l’annonce : ${new URL(listingPath(item.listing.title, item.listing.reference), origin).toString()}`
		: '';
	return `Bonjour ${s.name}, nous avons ${rent ? 'un logement' : 'un bien'} qui correspond à votre recherche : ${what}.${link} Êtes-vous toujours à la recherche ? ${organizationName}`;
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

// ---------------------------------------------------------------- alerte dans la coque

export interface MatchPair {
	searchId: string;
	unitId: string;
}

/** Ce que l'appareil retient : couples déjà vus et recherches déjà connues (gardé dans le stockage du navigateur). */
export interface MatchMemory {
	pairs: string[];
	searches: string[];
}

/**
 * Alerte « une unité correspond à une recherche » (décision du porteur) : une seule fois par couple (recherche, unité) et
 * par appareil. Au premier passage sur l'appareil, rien n'est annoncé ; une recherche qui vient d'être notée non plus
 * (ses couples sont retenus en silence) : seule une unité qui devient disponible pour une recherche déjà connue l'est.
 */
export function noteMatchPairs(memory: MatchMemory | null, current: readonly MatchPair[]): { state: MatchMemory; announce: MatchPair[] } {
	const key = (p: MatchPair) => `${p.searchId}:${p.unitId}`;
	const pairs = new Set(memory?.pairs ?? []);
	const searches = new Set(memory?.searches ?? []);
	const announce = memory ? current.filter((p) => !pairs.has(key(p)) && searches.has(p.searchId)) : [];
	for (const p of current) {
		pairs.add(key(p));
		searches.add(p.searchId);
	}
	return { state: { pairs: [...pairs], searches: [...searches] }, announce };
}

/** Couples (recherche en cours, unité disponible) qui se correspondent. */
export function matchPairs(searches: readonly ClientSearchItem[], units: readonly OfferItem[]): MatchPair[] {
	return searches
		.filter((s) => s.status === 'active')
		.flatMap((s) =>
			clientSearchMatches(s, units).flatMap((m) => (m.item.offer.unitId ? [{ searchId: s.id, unitId: m.item.offer.unitId }] : []))
		);
}

// ---------------------------------------------------------------- pastille « Recherches clients (N) »

/** Couple (recherche en cours, logement qui lui correspond), unité ou bien entier. */
export interface OfferPair {
	searchId: string;
	offerKey: string;
}

export function offerPairs(searches: readonly ClientSearchItem[], offers: readonly OfferItem[]): OfferPair[] {
	return searches
		.filter((s) => s.status === 'active')
		.flatMap((s) =>
			clientSearchMatches(s, offers).map((m) => ({
				searchId: s.id,
				offerKey: m.item.offer.unitId ? `unit:${m.item.offer.unitId}` : `property:${m.item.offer.propertyId}`
			}))
		);
}

const pairKey = (p: OfferPair) => `${p.searchId}|${p.offerKey}`;

/** Ouverture de la liste : tout ce qui correspond à cet instant est vu. */
export function acknowledgedPairs(pairs: readonly OfferPair[]): string[] {
	return [...new Set(pairs.map(pairKey))];
}

/**
 * Pastille (réponse du porteur) : les nouveautés non vues, comme celle des prospects. Nombre de recherches en cours qui
 * ont au moins un logement correspondant apparu depuis la dernière ouverture de la liste sur cet appareil. Jamais
 * ouverte sur cet appareil (`null`) : tout est nouveau.
 */
export function unseenSearchCount(seen: readonly string[] | null, pairs: readonly OfferPair[]): number {
	const known = new Set(seen ?? []);
	return new Set(pairs.filter((p) => !known.has(pairKey(p))).map((p) => p.searchId)).size;
}
