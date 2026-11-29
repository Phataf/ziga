/**
 * Demandes de recherche et rapprochement (lot 12 bis, D31) : règles pures, partagées par la vitrine, l'application
 * (recherches des clients d'une organisation, comparées sur l'appareil) et l'API (demandes de la vitrine).
 *
 * - Critères d'une demande : opération, lieux (une commune vaut tous ses quartiers), types (d'unité pour une
 *   location, de bien pour un achat, réponse 3), chambres minimum, budget maximum, meublé, date d'entrée.
 * - `matchListing` : correspondance **exacte**, ou **similaire** avec un seul critère assoupli (autre quartier de la
 *   même commune, budget dépassé de la tolérance au plus, une chambre de moins). L'opération, le type, le meublé et
 *   la date ne sont jamais assouplis ; deux écarts : aucun rapprochement.
 * - Calendrier des envois (heure de Ouagadougou = UTC) : heures de silence, un message par jour au plus, plafond
 *   mensuel, reconfirmation tous les 90 jours, conservation.
 * - Réglages par défaut, modifiables par l'administrateur général dans le back-office (chaque changement journalisé).
 */
import { z } from 'zod';
import { isIsoDate } from './dates.js';
import { idSchema } from './ids.js';
import { LISTING_OPERATIONS, type ListingOperation, type ShowcaseCardView } from './listings.js';
import { bfMobileSchema, phoneSchema } from './phone.js';
import { fcfaSchema, formatFcfa, type Fcfa } from './money.js';
import {
	communeIdSchema,
	isAvailable,
	PROPERTY_TYPES,
	UNIT_TYPES,
	type Occupancy,
	type RecordStatus,
	type TechnicalStatus
} from './properties.js';

// ---------------------------------------------------------------- critères

export const FURNISHED_PREFERENCES = ['any', 'yes', 'no'] as const;
export type FurnishedPreference = (typeof FURNISHED_PREFERENCES)[number];

export const MAX_SEARCH_PLACES = 10;
export const MAX_BEDROOMS_MIN = 20;

/** Un lieu retenu : un quartier, ou la commune entière (`neighborhoodId` vide : tous ses quartiers). */
export const searchPlaceSchema = z.strictObject({ communeId: communeIdSchema, neighborhoodId: idSchema.nullable() });
export type SearchPlace = z.output<typeof searchPlaceSchema>;

const isoDate = z.string().refine(isIsoDate, { error: 'Date invalide.' });

export const searchCriteriaSchema = z
	.strictObject({
		operation: z.enum(LISTING_OPERATIONS),
		places: z
			.array(searchPlaceSchema)
			.min(1, { error: 'Choisissez au moins un quartier ou une commune.' })
			.max(MAX_SEARCH_PLACES, { error: `${MAX_SEARCH_PLACES} lieux au plus.` })
			.refine((places) => new Set(places.map((p) => `${p.communeId}:${p.neighborhoodId ?? ''}`)).size === places.length, {
				error: 'Un lieu est choisi deux fois.'
			}),
		types: z.array(z.string()).max(20).default([]),
		bedroomsMin: z.int().min(0).max(MAX_BEDROOMS_MIN).nullable().default(null),
		budgetMax: fcfaSchema.min(1, { error: 'Indiquez votre budget maximum.' }),
		furnished: z.enum(FURNISHED_PREFERENCES).default('any'),
		moveInBy: isoDate.nullable().default(null)
	})
	.superRefine((c, ctx) => {
		// Location : types d'unité ; achat : types de bien (réponse 3). Un achat n'a ni meublé ni date d'entrée.
		const allowed: readonly string[] = c.operation === 'rent' ? UNIT_TYPES : PROPERTY_TYPES;
		c.types.forEach((t, i) => {
			if (!allowed.includes(t)) ctx.addIssue({ code: 'custom', path: ['types', i], message: 'Type de logement invalide.' });
		});
		if (new Set(c.types).size !== c.types.length)
			ctx.addIssue({ code: 'custom', path: ['types'], message: 'Un type est choisi deux fois.' });
		if (c.operation === 'sale' && c.furnished !== 'any')
			ctx.addIssue({ code: 'custom', path: ['furnished'], message: 'Pas de choix « meublé » pour un achat.' });
		if (c.operation === 'sale' && c.moveInBy !== null)
			ctx.addIssue({ code: 'custom', path: ['moveInBy'], message: 'Pas de date d’entrée pour un achat.' });
	});
export type SearchCriteria = z.output<typeof searchCriteriaSchema>;
export type SearchCriteriaInput = z.input<typeof searchCriteriaSchema>;

// ---------------------------------------------------------------- réglages

/** Réglages par défaut (D31 et réponses du porteur au lot 12 bis) ; la base en garde la valeur en vigueur. */
export const SEARCH_ALERT_DEFAULTS = {
	/** Budget dépassé de ce pourcentage au plus : annonce similaire. */
	budgetTolerancePct: 15,
	/** Chambres en moins acceptées : annonce similaire (jamais moins d'une chambre). */
	bedroomsTolerance: 1,
	/** Demandes actives ou en pause par numéro (réponse 6). */
	maxRequestsPerPhone: 3,
	/** Messages d'alerte par demande et par mois. */
	monthlyCap: 8,
	/** Heures de silence (heure de Ouagadougou = UTC) : aucun envoi de 21 h à 7 h. */
	quietStartHour: 21,
	quietEndHour: 7,
	/** « Toujours en recherche ? » après 90 jours ; pause 7 jours sans réponse. */
	reconfirmAfterDays: 90,
	reconfirmGraceDays: 7,
	/** Demande sans code confirmé : effacée au bout de 24 heures. */
	pendingTtlHours: 24,
	/** Nom, numéro et jetons effacés 6 mois après la pause, 30 jours après l'arrêt (en attente du juriste). */
	retentionPausedDays: 180,
	retentionStoppedDays: 30,
	/** Prix estimé d'un SMS (hypothèse de travail, à confirmer au lot 13). */
	smsPriceFcfa: 25,
	/** Plafond global de codes `search_request` envoyés par heure sur la plateforme (réponse 1). */
	searchCodesPerHour: 200
} as const;

const hour = z.int().min(0).max(23);
export const searchAlertSettingsSchema = z.strictObject({
	budgetTolerancePct: z.int().min(0).max(100),
	bedroomsTolerance: z.int().min(0).max(5),
	maxRequestsPerPhone: z.int().min(1).max(20),
	monthlyCap: z.int().min(1).max(31),
	quietStartHour: hour,
	quietEndHour: hour,
	reconfirmAfterDays: z.int().min(7).max(365),
	reconfirmGraceDays: z.int().min(1).max(60),
	pendingTtlHours: z.int().min(1).max(168),
	retentionPausedDays: z.int().min(1).max(3650),
	retentionStoppedDays: z.int().min(1).max(3650),
	smsPriceFcfa: fcfaSchema,
	searchCodesPerHour: z.int().min(1).max(100_000)
});
export type SearchAlertSettings = z.output<typeof searchAlertSettingsSchema>;

// ---------------------------------------------------------------- rapprochement

/**
 * Logement comparé : une annonce de la vitrine (projection publique) ou une unité de l'organisation (recherches des
 * clients). `typeKey` : type d'unité pour une location, type de bien pour une vente. `availableFrom` : date de
 * libération d'une unité en préavis ; vide si libre maintenant (ou vente).
 */
export interface MatchCandidate {
	operation: ListingOperation;
	communeId: string;
	neighborhoodId: string | null;
	neighborhoodName: string | null;
	typeKey: string;
	bedrooms: number | null;
	furnished: boolean | null;
	price: Fcfa;
	availableFrom: string | null;
}

export type RelaxedCriterion = 'neighborhood' | 'budget' | 'bedrooms';

export type MatchResult = { kind: 'exact'; relaxed: null; detail: null } | { kind: 'similar'; relaxed: RelaxedCriterion; detail: string };

type Settings = Pick<SearchAlertSettings, 'budgetTolerancePct' | 'bedroomsTolerance'>;

/** Correspondance exacte, similaire (un seul critère assoupli), ou aucune (`null`). */
export function matchListing(criteria: SearchCriteria, c: MatchCandidate, settings: Settings): MatchResult | null {
	// Jamais assouplis : opération, type, meublé, date d'entrée.
	if (c.operation !== criteria.operation) return null;
	if (criteria.types.length && !criteria.types.includes(c.typeKey)) return null;
	if (criteria.furnished === 'yes' && c.furnished !== true) return null;
	if (criteria.furnished === 'no' && c.furnished !== false) return null;
	if (criteria.moveInBy !== null && c.availableFrom !== null && c.availableFrom > criteria.moveInBy) return null;

	const relaxed: RelaxedCriterion[] = [];

	// Lieu : un lieu retenu (quartier, ou commune entière) ; sinon, un autre quartier d'une commune retenue.
	const inPlace = criteria.places.some(
		(p) => p.communeId === c.communeId && (p.neighborhoodId === null || p.neighborhoodId === c.neighborhoodId)
	);
	if (!inPlace) {
		if (!criteria.places.some((p) => p.communeId === c.communeId)) return null;
		relaxed.push('neighborhood');
	}

	// Budget : calcul entier, prix × 100 ≤ budget × (100 + tolérance).
	if (c.price > criteria.budgetMax) {
		if (c.price * 100 > criteria.budgetMax * (100 + settings.budgetTolerancePct)) return null;
		relaxed.push('budget');
	}

	// Chambres : au moins le minimum ; similaire jusqu'à la tolérance, jamais moins d'une chambre.
	const bedrooms = c.bedrooms ?? 0;
	if (criteria.bedroomsMin !== null && bedrooms < criteria.bedroomsMin) {
		if (settings.bedroomsTolerance === 0 || bedrooms < Math.max(1, criteria.bedroomsMin - settings.bedroomsTolerance)) return null;
		relaxed.push('bedrooms');
	}

	if (relaxed.length === 0) return { kind: 'exact', relaxed: null, detail: null };
	if (relaxed.length > 1) return null;
	const r = relaxed[0]!;
	return { kind: 'similar', relaxed: r, detail: similarDetail(r, criteria, c) };
}

/** Phrase affichée au visiteur (page personnelle) et à l'agent (recherches des clients). */
function similarDetail(r: RelaxedCriterion, criteria: SearchCriteria, c: MatchCandidate): string {
	if (r === 'budget') return `${formatFcfa(c.price - criteria.budgetMax)} au-dessus de votre budget`;
	if (r === 'neighborhood')
		return c.neighborhoodName ? `À ${c.neighborhoodName}, dans la même commune` : 'Dans la même commune, autre quartier';
	const n = c.bedrooms ?? 0;
	return `${n} chambre${n > 1 ? 's' : ''} au lieu de ${criteria.bedroomsMin}`;
}

// ---------------------------------------------------------------- calendrier des envois (UTC = Ouagadougou)

type Calendar = Pick<SearchAlertSettings, 'quietStartHour' | 'quietEndHour' | 'monthlyCap'>;

/** Aucun envoi de `quietStartHour` (inclus) à `quietEndHour` (exclu). */
export function isQuietHour(at: Date, s: Pick<Calendar, 'quietStartHour' | 'quietEndHour'>): boolean {
	const h = at.getUTCHours();
	return s.quietStartHour > s.quietEndHour ? h >= s.quietStartHour || h < s.quietEndHour : h >= s.quietStartHour && h < s.quietEndHour;
}

const dayStart = (at: Date) => Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
const atHour = (dayMs: number, h: number) => new Date(dayMs + h * 3_600_000);
const DAY_MS = 86_400_000;

/** Prochain instant hors des heures de silence, à partir de `from`. */
function firstAwake(from: Date, s: Pick<Calendar, 'quietStartHour' | 'quietEndHour'>): Date {
	if (!isQuietHour(from, s)) return from;
	const day = dayStart(from);
	const end = atHour(day, s.quietEndHour);
	return from < end ? end : atHour(day + DAY_MS, s.quietEndHour);
}

/**
 * Quand envoyer le prochain message d'alerte d'une demande : tout de suite, ou plus tard (au plus un message par
 * jour calendaire, jamais pendant les heures de silence, plafond mensuel).
 */
export function dispatchSlot(input: {
	now: Date;
	lastSentAt: Date | null;
	sentThisMonth: number;
	settings: Calendar;
}): { kind: 'now' } | { kind: 'later'; at: Date } {
	const { now, lastSentAt, settings: s } = input;
	let earliest = now;
	if (input.sentThisMonth >= s.monthlyCap) {
		earliest = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
	} else if (lastSentAt && dayStart(lastSentAt) === dayStart(now)) {
		earliest = new Date(dayStart(now) + DAY_MS);
	}
	const at = firstAwake(earliest, s);
	return at.getTime() === now.getTime() ? { kind: 'now' } : { kind: 'later', at };
}

/**
 * Reconfirmation « Toujours en recherche ? » : à envoyer 90 jours après la dernière confirmation ; mise en pause
 * 7 jours après l'envoi sans réponse. Une confirmation postérieure à l'envoi (« Oui », « Ça m'intéresse »,
 * modification) remet le compteur à zéro.
 */
export function reconfirmationDue(input: {
	now: Date;
	lastConfirmedAt: Date;
	reconfirmSentAt: Date | null;
	settings: Pick<SearchAlertSettings, 'reconfirmAfterDays' | 'reconfirmGraceDays'>;
}): 'none' | 'send' | 'wait' | 'pause' {
	const { now, lastConfirmedAt, reconfirmSentAt, settings: s } = input;
	const due = lastConfirmedAt.getTime() + s.reconfirmAfterDays * DAY_MS;
	if (reconfirmSentAt && reconfirmSentAt > lastConfirmedAt) {
		return now.getTime() >= reconfirmSentAt.getTime() + s.reconfirmGraceDays * DAY_MS ? 'pause' : 'wait';
	}
	return now.getTime() >= due ? 'send' : 'none';
}

/** Recherche d'un client d'une organisation (lot 12 bis) : en cours, trouvée, abandonnée ; jamais supprimée. */
export const CLIENT_SEARCH_STATUSES = ['active', 'found', 'abandoned'] as const;
export type ClientSearchStatus = (typeof CLIENT_SEARCH_STATUSES)[number];

export const SEARCH_REQUEST_STATUSES = ['pending_verification', 'active', 'paused', 'stopped', 'anonymized'] as const;
export type SearchRequestStatus = (typeof SEARCH_REQUEST_STATUSES)[number];

/**
 * Conservation (en attente du juriste) : une demande jamais confirmée est effacée au bout de 24 heures ; en pause
 * depuis 6 mois ou arrêtée depuis 30 jours, elle perd son nom, son numéro et ses jetons (les critères restent,
 * anonymes). `since` : date de création (en attente), de mise en pause ou d'arrêt.
 */
export function retentionDue(input: {
	status: SearchRequestStatus;
	since: Date;
	now: Date;
	settings: Pick<SearchAlertSettings, 'pendingTtlHours' | 'retentionPausedDays' | 'retentionStoppedDays'>;
}): 'keep' | 'delete' | 'anonymize' {
	const { status, since, now, settings: s } = input;
	const elapsed = now.getTime() - since.getTime();
	if (status === 'pending_verification') return elapsed >= s.pendingTtlHours * 3_600_000 ? 'delete' : 'keep';
	if (status === 'paused') return elapsed >= s.retentionPausedDays * DAY_MS ? 'anonymize' : 'keep';
	if (status === 'stopped') return elapsed >= s.retentionStoppedDays * DAY_MS ? 'anonymize' : 'keep';
	return 'keep';
}

// ---------------------------------------------------------------- parcours sans compte (API et vitrine)

const optionalName = z
	.string()
	.trim()
	.max(80, { error: 'Nom trop long (80 caractères au plus).' })
	.nullish()
	.transform((v) => (v ? v : null));

/** Formulaire « Je cherche un logement » : critères, nom facultatif, mobile +226, consentement, champ piège et jeton. */
export const searchRequestCreateSchema = z.strictObject({
	criteria: searchCriteriaSchema,
	name: optionalName,
	phone: bfMobileSchema,
	consent: z.literal(true, { error: 'Cochez la case pour accepter les messages.' }),
	website: z.string().max(200).default(''),
	token: z.string().max(200)
});
export type SearchRequestCreateData = z.output<typeof searchRequestCreateSchema>;

export const searchCodeSchema = z.strictObject({ code: z.string().regex(/^\d{6}$/, { error: 'Le code a 6 chiffres.' }) });

/** Modification depuis le lien personnel : vaut confirmation « toujours en recherche ». */
export const searchRequestUpdateSchema = z.strictObject({ criteria: searchCriteriaSchema.optional(), name: optionalName.optional() });

/** « Retrouver mes demandes » : numéro (champ piège et jeton comme le formulaire), puis code. */
export const findRequestsSchema = z.strictObject({
	phone: bfMobileSchema,
	website: z.string().max(200).default(''),
	token: z.string().max(200)
});
export const findRequestsVerifySchema = z.strictObject({ phone: bfMobileSchema, code: searchCodeSchema.shape.code });

/** Abonnement du navigateur (PushSubscription.toJSON()) : adresse https du service de notifications et ses deux clés. */
const pushKey = z.string().regex(/^[A-Za-z0-9_=-]{8,200}$/, { error: 'Clé de notification invalide.' });
export const pushSubscriptionSchema = z.object({
	endpoint: z
		.url({ protocol: /^https$/, error: 'Adresse de notification invalide.' })
		.max(1000, { error: 'Adresse de notification invalide.' }),
	keys: z.object({ p256dh: pushKey, auth: pushKey })
});
export type PushSubscriptionData = z.output<typeof pushSubscriptionSchema>;
export const pushUnsubscribeSchema = z.object({ endpoint: pushSubscriptionSchema.shape.endpoint });

export type SearchMatchState = 'pending' | 'sent' | 'shown' | 'interested' | 'dismissed' | 'withdrawn';

/** Annonce signalée à une demande, sur la page personnelle ; `listing` vide si elle n'est plus en ligne. */
export interface SearchMatchView {
	id: string;
	state: SearchMatchState;
	kind: 'exact' | 'similar';
	relaxed: RelaxedCriterion | null;
	detail: string | null;
	listing: ShowcaseCardView | null;
}

export interface SearchRequestView {
	id: string;
	status: SearchRequestStatus;
	criteria: SearchCriteria;
	placeNames: string[];
	name: string | null;
	createdAt: string;
	/** « Toujours en recherche ? » envoyé, sans réponse encore. */
	reconfirmPending: boolean;
	matches: SearchMatchView[];
}

/** Lien révoqué (« Retrouver mes demandes ») : il ne montre plus rien, mais permet encore d'arrêter (réponse 5). */
export interface SearchRequestRevokedView {
	revoked: true;
}

/** « Ça m'intéresse » : prospect créé chez l'organisation de l'annonce, ou ses moyens de contact si le formulaire est fermé. */
export type SearchInterestResult =
	{ lead: 'created' } | { lead: 'unavailable'; contact: { phone: string | null; whatsapp: string | null } };

// ---------------------------------------------------------------- recherches des clients d'une organisation

const clientName = z
	.string()
	.trim()
	.min(1, { error: 'Indiquez le nom du client.' })
	.max(120, { error: 'Nom trop long (120 caractères au plus).' });
/** « Le client accepte d'être recontacté », avec sa date (instant ISO) ; jamais dans le futur (vérifié par l'API). */
const consentAt = z.iso.datetime({ offset: true, error: 'Date de l’accord invalide.' }).nullable();

/** Recherche notée par l'organisation (formulaire de la vitrine, sans code SMS) ; identifiant créé sur l'appareil. */
export const clientSearchCreateSchema = z.strictObject({
	id: idSchema,
	criteria: searchCriteriaSchema,
	name: clientName,
	phone: phoneSchema.nullable(),
	leadId: idSchema.nullable().default(null),
	assignedMemberId: idSchema.nullable().default(null),
	contactConsentAt: consentAt.default(null)
});
export type ClientSearchCreateData = z.output<typeof clientSearchCreateSchema>;

export const clientSearchUpdateSchema = z.strictObject({
	criteria: searchCriteriaSchema.optional(),
	name: clientName.optional(),
	phone: phoneSchema.nullable().optional(),
	leadId: idSchema.nullable().optional(),
	assignedMemberId: idSchema.nullable().optional(),
	status: z.enum(CLIENT_SEARCH_STATUSES).optional(),
	contactConsentAt: consentAt.optional()
});
export type ClientSearchUpdateData = z.output<typeof clientSearchUpdateSchema>;

export interface ClientSearchView {
	id: string;
	organizationId: string;
	criteria: SearchCriteria;
	name: string;
	phone: string | null;
	leadId: string | null;
	assignedMemberId: string | null;
	status: ClientSearchStatus;
	contactConsentAt: string | null;
	createdBy: string;
	createdAt: string;
	updatedAt: string;
}

// ---------------------------------------------------------------- rapprochement des recherches des clients (appareil)

/**
 * Logement de l'organisation proposé à une recherche de client : une unité à louer, ou un bien entier à vendre.
 * `price` vide : prix de vente encore inconnu (aucune annonce de vente avec un prix), « Prix à confirmer ».
 */
export interface ClientSearchOffer {
	operation: ListingOperation;
	propertyId: string;
	unitId: string | null;
	candidate: Omit<MatchCandidate, 'price'> & { price: Fcfa | null };
}

/**
 * Location : une unité **disponible** au sens de la règle 13 (fiche active, libre ou en préavis, prête), publiée ou non.
 * En préavis, elle est libre à la fin du préavis (date d'entrée souhaitée comparée à cette date). Loyer vide : à confirmer.
 */
export function rentOffer(u: {
	unitId: string;
	propertyId: string;
	communeId: string;
	neighborhoodId: string | null;
	neighborhoodName: string | null;
	unitType: string;
	bedrooms: number | null;
	furnished: boolean | null;
	rent: Fcfa | null;
	recordStatus: RecordStatus;
	occupancy: Occupancy;
	technicalStatus: TechnicalStatus;
	noticeEndsOn: string | null;
}): ClientSearchOffer | null {
	if (!isAvailable(u)) return null;
	return {
		operation: 'rent',
		propertyId: u.propertyId,
		unitId: u.unitId,
		candidate: {
			operation: 'rent',
			communeId: u.communeId,
			neighborhoodId: u.neighborhoodId,
			neighborhoodName: u.neighborhoodName,
			typeKey: u.unitType,
			bedrooms: u.bedrooms,
			furnished: u.furnished,
			price: u.rent,
			availableFrom: u.occupancy === 'notice' ? u.noticeEndsOn : null
		}
	};
}

/**
 * Achat (réponse du porteur) : un bien de l'organisation sous mandat de vente en vigueur couvrant le bien entier,
 * publié ou non, occupé compris (D34). Chambres : celles du bien entier. Prix : celui de son annonce de vente, même
 * suspendue ou interne ; sans annonce avec un prix, « Prix à confirmer » (option C).
 */
export function saleOffer(p: {
	propertyId: string;
	communeId: string;
	neighborhoodId: string | null;
	neighborhoodName: string | null;
	propertyType: string;
	bedrooms: number | null;
	recordStatus: RecordStatus;
	saleMandateInForce: boolean;
	price: Fcfa | null;
}): ClientSearchOffer | null {
	if (!p.saleMandateInForce || p.recordStatus !== 'active') return null;
	return {
		operation: 'sale',
		propertyId: p.propertyId,
		unitId: null,
		candidate: {
			operation: 'sale',
			communeId: p.communeId,
			neighborhoodId: p.neighborhoodId,
			neighborhoodName: p.neighborhoodName,
			typeKey: p.propertyType,
			bedrooms: p.bedrooms,
			furnished: null,
			price: p.price,
			availableFrom: null
		}
	};
}

/**
 * Tolérances du rapprochement des recherches des clients, sur l'appareil (décision du porteur) : fixées ici, les
 * valeurs par défaut. Les réglages du back-office s'appliquent aux demandes de la vitrine seulement.
 */
export const CLIENT_SEARCH_TOLERANCES = {
	budgetTolerancePct: SEARCH_ALERT_DEFAULTS.budgetTolerancePct,
	bedroomsTolerance: SEARCH_ALERT_DEFAULTS.bedroomsTolerance
} as const;

export interface ClientSearchMatch {
	offer: ClientSearchOffer;
	result: MatchResult;
	/** Prix inconnu : le budget n'a pas été comparé (les autres critères, si). */
	priceToConfirm: boolean;
}

/**
 * Logements de l'organisation qui correspondent à une recherche de client : prix connu d'abord (exacts, puis
 * similaires), puis les « Prix à confirmer ». Jamais un logement d'une autre organisation : la liste vient de la base
 * locale de l'organisation active.
 */
export function matchClientSearch(
	criteria: SearchCriteria,
	offers: readonly ClientSearchOffer[],
	settings: Pick<SearchAlertSettings, 'budgetTolerancePct' | 'bedroomsTolerance'>
): ClientSearchMatch[] {
	const found: ClientSearchMatch[] = [];
	for (const offer of offers) {
		const priceToConfirm = offer.candidate.price === null;
		// Prix inconnu : le budget ne joue pas (prix pris égal au budget) ; tous les autres critères s'appliquent.
		const result = matchListing(criteria, { ...offer.candidate, price: offer.candidate.price ?? criteria.budgetMax }, settings);
		if (result) found.push({ offer, result, priceToConfirm });
	}
	const rank = (m: ClientSearchMatch) => (m.priceToConfirm ? 2 : m.result.kind === 'exact' ? 0 : 1);
	return found.sort((a, b) => rank(a) - rank(b));
}
