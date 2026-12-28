/**
 * « Écouter » : règles pures de la lecture à voix haute, pour les personnes qui lisent peu ou pas (docs/UX.md §6).
 *
 * Confidentialité : certaines voix du navigateur envoient le texte à un serveur. Ziga ne lit donc qu'avec une voix
 * française installée sur l'appareil (`localService`) : aucun nom ni montant ne sort du téléphone, et la lecture marche
 * hors connexion. Sans voix locale, le bouton n'apparaît pas.
 */
import { formatFcfaNumber } from '@ziga/shared/money';

/** Ce que l'on utilise d'une voix du navigateur (`SpeechSynthesisVoice`). */
export interface VoiceLike {
	lang: string;
	localService: boolean;
	default?: boolean;
}

/** Voix française installée sur l'appareil : celle par défaut d'abord, puis le français de France. */
export function pickVoice<V extends VoiceLike>(voices: readonly V[]): V | null {
	const local = voices.filter((v) => v.localService && /^fr([-_]|$)/i.test(v.lang));
	return local.find((v) => v.default) ?? local.find((v) => /^fr[-_]FR$/i.test(v.lang)) ?? local[0] ?? null;
}

const MONTHS = [
	'janvier',
	'février',
	'mars',
	'avril',
	'mai',
	'juin',
	'juillet',
	'août',
	'septembre',
	'octobre',
	'novembre',
	'décembre'
] as const;

/** Un montant à dire : « 75000 francs » (sans séparateur, que les voix lisent comme deux nombres). */
export function spokenAmount(amount: number): string {
	return `${formatFcfaNumber(amount).replace(/\D/g, '')} francs`;
}

/** Une date à dire : « 5 janvier 2027 » plutôt que « 05/01/2027 ». */
export function spokenDate(iso: string): string {
	const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
	return `${day === 1 ? '1er' : day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}
