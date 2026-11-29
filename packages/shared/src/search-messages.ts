/**
 * Messages des demandes de recherche (lot 12 bis, D31), envoyés par l'API : SMS et notifications du navigateur.
 * Les textes sont relus par le porteur avant d'être figés (étape 1).
 *
 * - SMS en **alphabet GSM 7 bits** (alphabet de base, sans la table d'extension) et **160 caractères au plus** : un
 *   seul SMS facturé. Les montants y sont écrits avec une espace ordinaire (l'espace fine insécable n'existe pas en
 *   GSM 7 bits) ; les noms de quartier sont translittérés (« ê » → « e », « ’ » → « ' »).
 * - Le résumé de la recherche se raccourcit pour tenir : lieu, chambres et budget, puis lieu et budget, puis budget.
 * - Liens courts servis par la vitrine elle-même (`/d/<jeton>`), sans raccourcisseur tiers ; sans « https:// » dans
 *   les alertes (les téléphones reconnaissent le domaine), qui sinon dépasseraient 160 caractères.
 */
import type { ListingOperation } from './listings.js';
import { formatFcfa, type Fcfa } from './money.js';

/**
 * Version du texte de consentement (apps/web/src/lib/i18n/fr.ts, `searchRequest.consent`), enregistrée avec chaque
 * demande confirmée. Toute modification du texte change ce numéro.
 */
export const SEARCH_CONSENT_VERSION = 1;

/** Jeton du lien personnel : 16 caractères base64url (96 bits), stocké haché par l'API. */
export const SEARCH_TOKEN_LENGTH = 16;
export const SMS_MAX_LENGTH = 160;

// ---------------------------------------------------------------- alphabet GSM 7 bits

/** Alphabet de base GSM 03.38 (sans la table d'extension, dont chaque caractère coûte deux places). */
const GSM7_BASIC = new Set(
	'@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'
);

export function isGsm7(text: string): boolean {
	for (const c of text) if (!GSM7_BASIC.has(c)) return false;
	return true;
}

/** Remplacements qui gardent le sens ; le reste perd ses accents, puis devient « ? » s'il reste hors alphabet. */
const GSM7_REPLACEMENTS: Record<string, string> = {
	' ': ' ',
	' ': ' ',
	' ': ' ',
	'’': "'",
	'‘': "'",
	'«': '"',
	'»': '"',
	'“': '"',
	'”': '"',
	'–': '-',
	'—': '-',
	'…': '...',
	œ: 'oe',
	Œ: 'OE',
	'€': 'EUR',
	'·': '-'
};

export function toGsm7(text: string): string {
	let out = '';
	// Guillemets français : l'espace intérieure (fine ou ordinaire) disparaît avec eux.
	const quoted = text.replace(/«[\s\u00a0\u202f]*/gu, '«').replace(/[\s\u00a0\u202f]*»/gu, '»');
	for (const c of quoted) {
		if (GSM7_BASIC.has(c)) out += c;
		else if (c in GSM7_REPLACEMENTS) out += GSM7_REPLACEMENTS[c];
		else {
			const bare = c.normalize('NFD').replace(/\p{M}/gu, '');
			out += [...bare].every((b) => GSM7_BASIC.has(b)) ? bare : '?';
		}
	}
	return out;
}

/** Montant pour un SMS : « 100 000 FCFA », espace ordinaire. */
function smsFcfa(amount: Fcfa): string {
	return toGsm7(formatFcfa(amount));
}

// ---------------------------------------------------------------- liens

export interface SearchLinks {
	/** Lien complet de la page personnelle (assistance, « Retrouver mes demandes »). */
	page: string;
	/** Lien court des alertes, sans « https:// ». */
	short: string;
	stop: string;
	yes: string;
}

/** Liens d'une demande, à partir de l'origine publique de la vitrine (`https://ziga.com`). */
export function searchLinks(origin: string, token: string): SearchLinks {
	// Pas de `URL` ici : packages/shared n'a ni les types du DOM ni ceux de Node.
	const page = `${origin.replace(/\/+$/, '')}/d/${token}`;
	const short = page.replace(/^https?:\/\//, '');
	return { page, short, stop: `${short}/stop`, yes: `${short}/oui` };
}

// ---------------------------------------------------------------- résumé de la recherche

export interface SearchSummaryInput {
	operation: ListingOperation;
	/** Noms des lieux retenus (quartiers, ou communes entières), dans l'ordre de la demande. */
	placeNames: string[];
	bedroomsMin: number | null;
	budgetMax: Fcfa;
}

/**
 * Résumés du plus complet au plus court : « (Ouaga 2000 et autres, 2 ch., 100 000 FCFA max) ». « et autres » plutôt que
 * « +1 », qui pourrait se lire comme un indicatif ou « une chambre de plus » (relecture du porteur).
 */
function smsSummaries(s: SearchSummaryInput): string[] {
	const place = s.placeNames.length ? toGsm7(s.placeNames[0]!) + (s.placeNames.length > 1 ? ' et autres' : '') : null;
	const rooms = s.bedroomsMin ? `${s.bedroomsMin} ch.` : null;
	const budget = `${smsFcfa(s.budgetMax)} max`;
	const variants = [[place, rooms, budget], [place, budget], [budget]].map((parts) => ` (${parts.filter(Boolean).join(', ')})`);
	return [...new Set(variants)];
}

function fit(build: (summary: string) => string, s: SearchSummaryInput): string {
	for (const summary of smsSummaries(s)) {
		const text = build(summary);
		if (text.length <= SMS_MAX_LENGTH) return text;
	}
	throw new RangeError('SMS trop long même avec le résumé le plus court.');
}

// ---------------------------------------------------------------- SMS

/** Code SMS d'une demande (motif `search_request`) ou pour retrouver ses demandes (`find`). */
export function searchCodeSms(code: string, purpose: 'confirm' | 'find'): string {
	const why = purpose === 'confirm' ? 'Il confirme votre demande de recherche.' : 'Il sert à retrouver vos demandes de recherche.';
	return `Votre code Ziga : ${code}. ${why} Valable 10 minutes. Ne le communiquez à personne, Ziga ne vous le demandera jamais.`;
}

function alertNoun(count: number, operation: ListingOperation, similarOnly: boolean): string {
	const plural = count > 1 ? 's' : '';
	if (similarOnly) return `${count} ${operation === 'sale' ? 'bien' : 'logement'}${plural} proche${plural} de`;
	return operation === 'sale' ? `${count} bien${plural} à vendre pour` : `${count} logement${plural} pour`;
}

/** Alerte : annonces nouvelles pour une demande (un message par jour au plus). */
export function alertSms(input: SearchSummaryInput & { count: number; similarOnly: boolean; links: SearchLinks }): string {
	const head = `Ziga : ${alertNoun(input.count, input.operation, input.similarOnly)} votre recherche`;
	return fit((summary) => `${head}${summary}. Voir : ${input.links.short} Stop : ${input.links.stop}`, input);
}

/** Reconfirmation tous les 90 jours. */
export function reconfirmSms(input: SearchSummaryInput & { links: SearchLinks }): string {
	const what = input.operation === 'sale' ? 'un bien à acheter' : 'un logement';
	return fit((summary) => `Ziga : cherchez-vous toujours ${what}${summary} ? Oui : ${input.links.yes} Stop : ${input.links.stop}`, input);
}

/** Lien personnel renvoyé (« Retrouver mes demandes », assistance) ; la page propose l'arrêt. */
export function linkSms(links: SearchLinks): string {
	return `Ziga : voici votre lien pour suivre vos demandes de logement : ${links.page}`;
}

// ---------------------------------------------------------------- notification du navigateur

/** Notification du navigateur : Unicode, sans contrainte de longueur ni d'alphabet. */
export function alertPush(input: SearchSummaryInput & { count: number; similarOnly: boolean }): { title: string; body: string } {
	const n = input.count;
	const plural = n > 1 ? 's' : '';
	const noun = input.operation === 'sale' ? 'bien' : 'logement';
	const title = input.similarOnly
		? `${n} ${noun}${plural} proche${plural} de votre recherche`
		: `${n} ${noun}${plural} ${input.operation === 'sale' ? `à vendre ` : ''}pour votre recherche`;
	const others = input.placeNames.length - 1;
	const place = input.placeNames.length
		? input.placeNames[0]! + (others > 0 ? ` et ${others} autre${others > 1 ? 's' : ''} lieu${others > 1 ? 'x' : ''}` : '')
		: null;
	const rooms = input.bedroomsMin ? `${input.bedroomsMin} chambre${input.bedroomsMin > 1 ? 's' : ''}` : null;
	const parts = [place, rooms, `${formatFcfa(input.budgetMax)} max`].filter(Boolean).join(' · ');
	return { title, body: `${parts}. Touchez pour ${n > 1 ? 'les' : 'le'} voir.` };
}

// ---------------------------------------------------------------- résumé lisible (prospect, pages)

/**
 * Résumé d'une demande en français typographique : « Location · Ouaga 2000 et autres · 2 chambres au moins · 100 000 FCFA
 * max ». Repris dans le message du prospect créé par « Ça m'intéresse » : l'organisation ne reçoit que ce résumé.
 */
export function searchSummaryText(s: SearchSummaryInput): string {
	const place = s.placeNames.length ? s.placeNames[0]! + (s.placeNames.length > 1 ? ' et autres' : '') : null;
	const rooms = s.bedroomsMin ? `${s.bedroomsMin} chambre${s.bedroomsMin > 1 ? 's' : ''} au moins` : null;
	return [s.operation === 'sale' ? 'Achat' : 'Location', place, rooms, `${formatFcfa(s.budgetMax)} max`].filter(Boolean).join(' · ');
}

// ---------------------------------------------------------------- journaux

/**
 * Le jeton du lien personnel est une clé d'accès : réécrit en `***` dans tout chemin journalisé, côté vitrine
 * (`/d/<jeton>`) comme côté API (`/public/search-requests/t/<jeton>`).
 */
export function maskSearchTokens(text: string): string {
	return text.replace(/(\/d\/|\/search-requests\/t\/)[A-Za-z0-9_-]{16}(?=$|[/?#\s"'])/g, '$1***');
}
