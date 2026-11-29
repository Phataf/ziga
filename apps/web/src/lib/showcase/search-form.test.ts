import { describe, expect, it } from 'vitest';
import { criteriaFromForm, digits, phoneFromForm, placeValue, searchFormValues } from './search-form.ts';

function form(entries: [string, string][]): FormData {
	const f = new FormData();
	for (const [k, v] of entries) f.append(k, v);
	return f;
}

describe('formulaire « Je cherche un logement »', () => {
	it('location : lieux, types, chambres, budget, meublé, date', () => {
		const v = searchFormValues(
			form([
				['place', placeValue('ouagadougou', null)],
				['place', placeValue('ouagadougou', '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a50')],
				['type', 'apartment'],
				['bedroomsMin', '2'],
				['budgetMax', '100 000'],
				['furnished', 'yes'],
				['moveInBy', '2027-01-15'],
				['phone', '70 11 22 33']
			])
		);
		expect(criteriaFromForm('rent', v)).toEqual({
			operation: 'rent',
			places: [
				{ communeId: 'ouagadougou', neighborhoodId: null },
				{ communeId: 'ouagadougou', neighborhoodId: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a50' }
			],
			types: ['apartment'],
			bedroomsMin: 2,
			budgetMax: 100_000,
			furnished: 'yes',
			moveInBy: '2027-01-15'
		});
		expect(phoneFromForm(v.phone)).toBe('+22670112233');
	});

	it('achat : ni meublé ni date d’entrée ; chambres « peu importe »', () => {
		const v = searchFormValues(
			form([
				['place', 'saaba'],
				['budgetMax', '25.000.000'],
				['furnished', 'yes'],
				['moveInBy', '2027-01-15'],
				['bedroomsMin', '']
			])
		);
		expect(criteriaFromForm('sale', v)).toMatchObject({ bedroomsMin: null, budgetMax: 25_000_000, furnished: 'any', moveInBy: null });
	});

	it('montants et numéros', () => {
		expect(digits('')).toBe(0);
		expect(digits('150 000 FCFA')).toBe(150_000);
		expect(phoneFromForm('+226 70 11 22 33')).toBe('+22670112233');
		expect(phoneFromForm('0022670112233')).toBe('+22670112233');
		expect(phoneFromForm('+33612345678')).toBe('+33612345678');
	});
});
