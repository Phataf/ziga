/**
 * Messages d'erreur des demandes de recherche (lot 12 bis), sans dépendance au serveur : testés à part. Le nombre de
 * demandes par numéro vient des réglages (`GET /public/search-requests/limits`), jamais écrit en dur.
 */
import { SEARCH_ALERT_DEFAULTS } from '@ziga/shared/search-match';
import { fr } from '#lib/i18n/fr.ts';

export interface SearchLimits {
	maxRequestsPerPhone: number;
	reconfirmAfterDays: number;
}

export const DEFAULT_LIMITS: SearchLimits = {
	maxRequestsPerPhone: SEARCH_ALERT_DEFAULTS.maxRequestsPerPhone,
	reconfirmAfterDays: SEARCH_ALERT_DEFAULTS.reconfirmAfterDays
};

export function searchErrorMessage(status: number, code: string | undefined, limits: SearchLimits = DEFAULT_LIMITS): string {
	const t = fr.searchRequest;
	if (code === 'SEARCH_FORM_EXPIRED') return t.errorExpired;
	if (code === 'SEARCH_CODES_SATURATED') return t.errorSaturated;
	if (code === 'SEARCH_REQUEST_LIMIT') return t.errorLimit(limits.maxRequestsPerPhone);
	if (code === 'SEARCH_CODE_INVALID') return t.codeInvalid;
	if (code === 'FEATURE_DISABLED') return t.closed;
	if (status === 429) return t.errorLimited;
	if (status === 400) return t.errorInvalid;
	return t.errorGeneric;
}
