/**
 * Formulaire « Je cherche un logement » (lot 12 bis), sans JavaScript : les champs envoyés par le navigateur deviennent
 * les critères que l'API valide (schéma partagé `searchCriteriaSchema`). Aucune règle ici : la forme seulement.
 * Lieux : cases `place` de valeur `<commune>` (commune entière) ou `<commune>:<quartier>`.
 */
import type { ListingOperation } from '@ziga/shared/listings';

export interface SearchFormValues {
	places: string[];
	types: string[];
	bedroomsMin: string;
	budgetMax: string;
	furnished: string;
	moveInBy: string;
	name: string;
	phone: string;
}

const str = (form: FormData, key: string, max = 200) => String(form.get(key) ?? '').slice(0, max);

export function searchFormValues(form: FormData): SearchFormValues {
	return {
		places: form.getAll('place').map(String).slice(0, 40),
		types: form.getAll('type').map(String).slice(0, 20),
		bedroomsMin: str(form, 'bedroomsMin', 4),
		budgetMax: str(form, 'budgetMax', 20),
		furnished: str(form, 'furnished', 10),
		moveInBy: str(form, 'moveInBy', 10),
		name: str(form, 'name', 80),
		phone: str(form, 'phone', 40)
	};
}

/** « 100 000 », « 100.000 » ou « 100000 » : chiffres seulement ; vide : 0 (refusé par l'API). */
export function digits(value: string): number {
	const d = value.replace(/\D/g, '');
	return d ? Number(d) : 0;
}

export function placeValue(communeId: string, neighborhoodId: string | null): string {
	return neighborhoodId ? `${communeId}:${neighborhoodId}` : communeId;
}

export function criteriaFromForm(operation: ListingOperation, v: SearchFormValues) {
	return {
		operation,
		places: v.places.map((p) => {
			const [communeId, neighborhoodId] = p.split(':');
			return { communeId: communeId ?? '', neighborhoodId: neighborhoodId || null };
		}),
		types: v.types,
		bedroomsMin: v.bedroomsMin === '' ? null : digits(v.bedroomsMin),
		budgetMax: digits(v.budgetMax),
		furnished: operation === 'rent' && (v.furnished === 'yes' || v.furnished === 'no') ? v.furnished : 'any',
		moveInBy: operation === 'rent' && /^\d{4}-\d{2}-\d{2}$/.test(v.moveInBy) ? v.moveInBy : null
	};
}

/** Numéro saisi : « 70 11 22 33 » devient +22670112233 ; un E.164 est gardé tel quel (l'API le refuse s'il n'est pas mobile +226). */
export function phoneFromForm(value: string): string {
	const compact = value.replace(/[\s.-]/g, '');
	if (/^\+\d+$/.test(compact)) return compact;
	if (/^00\d+$/.test(compact)) return `+${compact.slice(2)}`;
	if (/^\d{8}$/.test(compact)) return `+226${compact}`;
	return compact;
}
