import { describe, expect, it } from 'vitest';
import { NBSP, THIN_NBSP } from './money.js';
import {
	clientSearchCreateSchema,
	matchClientSearch,
	rentOffer,
	saleOffer,
	clientSearchUpdateSchema,
	dispatchSlot,
	isQuietHour,
	matchListing,
	reconfirmationDue,
	retentionDue,
	SEARCH_ALERT_DEFAULTS,
	searchAlertSettingsSchema,
	searchCriteriaSchema,
	type MatchCandidate,
	type SearchCriteria
} from './search-match.js';

const OUAGA = 'ouagadougou';
const OUAGA_2000 = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a50';
const TAMPOUY = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a51';
const settings = SEARCH_ALERT_DEFAULTS;

const criteria = (over: Partial<SearchCriteria> = {}): SearchCriteria =>
	searchCriteriaSchema.parse({
		operation: 'rent',
		places: [{ communeId: OUAGA, neighborhoodId: OUAGA_2000 }],
		types: ['apartment'],
		bedroomsMin: 2,
		budgetMax: 100_000,
		furnished: 'any',
		moveInBy: null,
		...over
	});

const candidate = (over: Partial<MatchCandidate> = {}): MatchCandidate => ({
	operation: 'rent',
	communeId: OUAGA,
	neighborhoodId: OUAGA_2000,
	neighborhoodName: 'Ouaga 2000',
	typeKey: 'apartment',
	bedrooms: 2,
	furnished: false,
	price: 100_000,
	availableFrom: null,
	...over
});

describe('critères d’une demande (searchCriteria)', () => {
	it('location : types d’unité ; achat : types de bien, sans meublé ni date d’entrée (réponse 3)', () => {
		expect(criteria().types).toEqual(['apartment']);
		expect(searchCriteriaSchema.safeParse({ ...criteria(), types: ['house'] }).success).toBe(false);
		const sale = { ...criteria(), operation: 'sale', types: ['house'], bedroomsMin: null, budgetMax: 45_000_000 };
		expect(searchCriteriaSchema.safeParse(sale).success).toBe(true);
		expect(searchCriteriaSchema.safeParse({ ...sale, types: ['apartment'] }).success).toBe(false);
		expect(searchCriteriaSchema.safeParse({ ...sale, furnished: 'yes' }).success).toBe(false);
		expect(searchCriteriaSchema.safeParse({ ...sale, moveInBy: '2027-01-01' }).success).toBe(false);
	});
	it('au moins un lieu, dix au plus, sans doublon ; budget entier obligatoire', () => {
		expect(searchCriteriaSchema.safeParse({ ...criteria(), places: [] }).success).toBe(false);
		const eleven = Array.from({ length: 11 }, (_, i) => ({ communeId: `commune-${i}`, neighborhoodId: null }));
		expect(searchCriteriaSchema.safeParse({ ...criteria(), places: eleven }).success).toBe(false);
		const twice = [
			{ communeId: OUAGA, neighborhoodId: OUAGA_2000 },
			{ communeId: OUAGA, neighborhoodId: OUAGA_2000 }
		];
		expect(searchCriteriaSchema.safeParse({ ...criteria(), places: twice }).success).toBe(false);
		expect(searchCriteriaSchema.safeParse({ ...criteria(), budgetMax: 99_999.5 }).success).toBe(false);
		expect(searchCriteriaSchema.safeParse({ ...criteria(), budgetMax: 0 }).success).toBe(false);
	});
	it('réglages par défaut (D31, réponses du porteur)', () => {
		expect(SEARCH_ALERT_DEFAULTS).toMatchObject({
			budgetTolerancePct: 15,
			bedroomsTolerance: 1,
			maxRequestsPerPhone: 3,
			monthlyCap: 8,
			quietStartHour: 21,
			quietEndHour: 7,
			reconfirmAfterDays: 90,
			reconfirmGraceDays: 7,
			pendingTtlHours: 24,
			retentionPausedDays: 180,
			retentionStoppedDays: 30,
			smsPriceFcfa: 25,
			searchCodesPerHour: 200
		});
		expect(searchAlertSettingsSchema.safeParse({ ...SEARCH_ALERT_DEFAULTS, budgetTolerancePct: 101 }).success).toBe(false);
		expect(searchAlertSettingsSchema.safeParse({ ...SEARCH_ALERT_DEFAULTS, quietStartHour: 24 }).success).toBe(false);
	});
});

describe('matchListing : table de cas (budget 100 000 FCFA, tolérance 15 %, Ouaga 2000, 2 chambres)', () => {
	const cases: [string, Partial<MatchCandidate>, Partial<SearchCriteria>, string | null][] = [
		['tout correspond', {}, {}, 'exact'],
		['prix au budget exact', { price: 100_000 }, {}, 'exact'],
		['plus de chambres que le minimum', { bedrooms: 4 }, {}, 'exact'],
		['budget dépassé de 15 % exactement', { price: 115_000 }, {}, 'similar:budget'],
		['budget dépassé d’un franc de trop', { price: 115_001 }, {}, null],
		['autre quartier de la même commune', { neighborhoodId: TAMPOUY, neighborhoodName: 'Tampouy' }, {}, 'similar:neighborhood'],
		['autre commune', { communeId: 'saaba', neighborhoodId: TAMPOUY }, {}, null],
		[
			'commune entière choisie : tous ses quartiers',
			{ neighborhoodId: TAMPOUY },
			{ places: [{ communeId: OUAGA, neighborhoodId: null }] },
			'exact'
		],
		['une chambre de moins', { bedrooms: 1 }, {}, 'similar:bedrooms'],
		['deux chambres de moins', { bedrooms: 0 }, {}, null],
		['jamais moins d’une chambre (minimum 1, studio)', { bedrooms: 0 }, { bedroomsMin: 1 }, null],
		['autre quartier et budget dépassé : deux écarts', { neighborhoodId: TAMPOUY, price: 110_000 }, {}, null],
		['budget dépassé et une chambre de moins : deux écarts', { bedrooms: 1, price: 110_000 }, {}, null],
		['type différent : jamais assoupli', { typeKey: 'studio' }, {}, null],
		['aucun type retenu : tous les types', { typeKey: 'studio' }, { types: [] }, 'exact'],
		['opération différente : jamais assouplie', { operation: 'sale' }, {}, null],
		['meublé demandé, logement vide', { furnished: false }, { furnished: 'yes' }, null],
		['vide demandé, logement meublé', { furnished: true }, { furnished: 'no' }, null],
		['meublé indifférent', { furnished: true }, { furnished: 'any' }, 'exact'],
		['meublé demandé, inconnu', { furnished: null }, { furnished: 'yes' }, null],
		['préavis libéré avant la date souhaitée', { availableFrom: '2027-01-15' }, { moveInBy: '2027-02-01' }, 'exact'],
		['préavis libéré le jour souhaité', { availableFrom: '2027-02-01' }, { moveInBy: '2027-02-01' }, 'exact'],
		['préavis libéré après la date souhaitée : jamais assoupli', { availableFrom: '2027-02-02' }, { moveInBy: '2027-02-01' }, null],
		['préavis, sans date souhaitée', { availableFrom: '2027-03-01' }, { moveInBy: null }, 'exact'],
		['sans minimum de chambres', { bedrooms: 0 }, { bedroomsMin: null }, 'exact']
	];
	for (const [label, cand, crit, expected] of cases) {
		it(label, () => {
			const r = matchListing(criteria(crit), candidate(cand), settings);
			expect(r === null ? null : r.kind === 'exact' ? 'exact' : `similar:${r.relaxed}`).toBe(expected);
		});
	}

	it('tolérances réglables : budget à 10 %, chambres à 0', () => {
		const tight = { ...settings, budgetTolerancePct: 10, bedroomsTolerance: 0 };
		expect(matchListing(criteria(), candidate({ price: 110_000 }), tight)?.kind).toBe('similar');
		expect(matchListing(criteria(), candidate({ price: 110_001 }), tight)).toBeNull();
		expect(matchListing(criteria(), candidate({ bedrooms: 1 }), tight)).toBeNull();
	});

	it('achat : types de bien, chambres du bien entier, vente occupée rapprochée normalement (D34)', () => {
		const sale = criteria({ operation: 'sale', types: ['house'], bedroomsMin: 3, budgetMax: 45_000_000 });
		const villa = candidate({ operation: 'sale', typeKey: 'house', bedrooms: 4, price: 45_000_000, furnished: null });
		expect(matchListing(sale, villa, settings)?.kind).toBe('exact');
		expect(matchListing(sale, { ...villa, price: 50_000_000 }, settings)?.relaxed).toBe('budget');
		expect(matchListing(sale, { ...villa, typeKey: 'land' }, settings)).toBeNull();
	});

	it('phrase affichée au visiteur, montants avec l’espace fine insécable', () => {
		expect(matchListing(criteria(), candidate({ price: 110_000 }), settings)).toEqual({
			kind: 'similar',
			relaxed: 'budget',
			detail: `10${THIN_NBSP}000${NBSP}FCFA au-dessus de votre budget`
		});
		expect(matchListing(criteria(), candidate({ neighborhoodId: TAMPOUY, neighborhoodName: 'Tampouy' }), settings)?.detail).toBe(
			'À Tampouy, dans la même commune'
		);
		expect(matchListing(criteria(), candidate({ bedrooms: 1 }), settings)?.detail).toBe('1 chambre au lieu de 2');
		expect(matchListing(criteria(), candidate(), settings)).toEqual({ kind: 'exact', relaxed: null, detail: null });
	});
});

describe('calendrier des envois (heure de Ouagadougou = UTC)', () => {
	const at = (iso: string) => new Date(iso);
	it('heures de silence : de 21 h à 7 h', () => {
		expect(isQuietHour(at('2026-12-01T20:59:59Z'), settings)).toBe(false);
		expect(isQuietHour(at('2026-12-01T21:00:00Z'), settings)).toBe(true);
		expect(isQuietHour(at('2026-12-02T06:59:59Z'), settings)).toBe(true);
		expect(isQuietHour(at('2026-12-02T07:00:00Z'), settings)).toBe(false);
	});
	it('au plus un message par jour : le premier part tout de suite, les suivants le lendemain à 7 h', () => {
		const base = { sentThisMonth: 0, settings };
		expect(dispatchSlot({ ...base, now: at('2026-12-01T10:00:00Z'), lastSentAt: null })).toEqual({ kind: 'now' });
		expect(dispatchSlot({ ...base, now: at('2026-12-01T15:00:00Z'), lastSentAt: at('2026-12-01T10:00:00Z') })).toEqual({
			kind: 'later',
			at: at('2026-12-02T07:00:00Z')
		});
		expect(dispatchSlot({ ...base, now: at('2026-12-02T07:00:00Z'), lastSentAt: at('2026-12-01T10:00:00Z') })).toEqual({ kind: 'now' });
	});
	it('rien entre 21 h et 7 h : un rapprochement de 22 h part à 7 h', () => {
		expect(dispatchSlot({ now: at('2026-12-01T22:00:00Z'), lastSentAt: null, sentThisMonth: 0, settings })).toEqual({
			kind: 'later',
			at: at('2026-12-02T07:00:00Z')
		});
		expect(dispatchSlot({ now: at('2026-12-02T03:00:00Z'), lastSentAt: null, sentThisMonth: 0, settings })).toEqual({
			kind: 'later',
			at: at('2026-12-02T07:00:00Z')
		});
	});
	it('plafond mensuel atteint : reprise le 1er du mois suivant à 7 h', () => {
		expect(dispatchSlot({ now: at('2026-12-20T10:00:00Z'), lastSentAt: at('2026-12-19T10:00:00Z'), sentThisMonth: 8, settings })).toEqual({
			kind: 'later',
			at: at('2027-01-01T07:00:00Z')
		});
	});
	it('reconfirmation à 90 jours ; pause 7 jours sans réponse', () => {
		const confirmed = at('2026-09-01T10:00:00Z');
		expect(reconfirmationDue({ now: at('2026-11-29T09:59:59Z'), lastConfirmedAt: confirmed, reconfirmSentAt: null, settings })).toBe(
			'none'
		);
		expect(reconfirmationDue({ now: at('2026-11-30T10:00:00Z'), lastConfirmedAt: confirmed, reconfirmSentAt: null, settings })).toBe(
			'send'
		);
		const sent = at('2026-11-30T10:00:00Z');
		expect(reconfirmationDue({ now: at('2026-12-07T09:59:59Z'), lastConfirmedAt: confirmed, reconfirmSentAt: sent, settings })).toBe(
			'wait'
		);
		expect(reconfirmationDue({ now: at('2026-12-07T10:00:00Z'), lastConfirmedAt: confirmed, reconfirmSentAt: sent, settings })).toBe(
			'pause'
		);
		// Une confirmation (« Ça m'intéresse », modification, « Oui ») repousse l'échéance.
		expect(
			reconfirmationDue({ now: at('2026-12-07T10:00:00Z'), lastConfirmedAt: at('2026-12-01T10:00:00Z'), reconfirmSentAt: sent, settings })
		).toBe('none');
	});
	it('conservation : en attente effacée après 24 h ; nom et numéro effacés 6 mois après la pause, 30 jours après l’arrêt', () => {
		const now = at('2026-12-01T00:00:00Z');
		expect(retentionDue({ status: 'pending_verification', since: at('2026-11-30T00:00:01Z'), now, settings })).toBe('keep');
		expect(retentionDue({ status: 'pending_verification', since: at('2026-11-30T00:00:00Z'), now, settings })).toBe('delete');
		expect(retentionDue({ status: 'paused', since: at('2026-06-04T00:00:01Z'), now, settings })).toBe('keep');
		expect(retentionDue({ status: 'paused', since: at('2026-06-04T00:00:00Z'), now, settings })).toBe('anonymize');
		expect(retentionDue({ status: 'stopped', since: at('2026-11-01T00:00:00Z'), now, settings })).toBe('anonymize');
		expect(retentionDue({ status: 'stopped', since: at('2026-11-01T00:00:01Z'), now, settings })).toBe('keep');
		expect(retentionDue({ status: 'active', since: at('2020-01-01T00:00:00Z'), now, settings })).toBe('keep');
	});
});

describe('recherches des clients d’une organisation (schémas partagés)', () => {
	const base = {
		id: '01936f1e-0000-7000-8000-000000000001',
		criteria: {
			operation: 'rent',
			places: [{ communeId: 'ouagadougou', neighborhoodId: null }],
			types: [],
			bedroomsMin: null,
			budgetMax: 100_000,
			furnished: 'any',
			moveInBy: null
		},
		name: '  Moussa Kaboré ',
		phone: '76 11 22 33'
	};

	it('nom requis, numéro en E.164, prospect, agent et mention facultatifs', () => {
		expect(clientSearchCreateSchema.parse(base)).toMatchObject({
			name: 'Moussa Kaboré',
			phone: '+22676112233',
			leadId: null,
			assignedMemberId: null,
			contactConsentAt: null
		});
		expect(clientSearchCreateSchema.parse({ ...base, phone: null }).phone).toBeNull();
		expect(clientSearchCreateSchema.safeParse({ ...base, name: ' ' }).success).toBe(false);
		expect(clientSearchCreateSchema.safeParse({ ...base, contactConsentAt: 'hier' }).success).toBe(false);
	});

	it('modification : statuts fermés, champs facultatifs, rien d’inconnu', () => {
		expect(clientSearchUpdateSchema.parse({ status: 'found' })).toEqual({ status: 'found' });
		expect(clientSearchUpdateSchema.safeParse({ status: 'deleted' }).success).toBe(false);
		expect(clientSearchUpdateSchema.safeParse({ createdBy: base.id }).success).toBe(false);
	});
});

describe('recherches des clients : logements de l’organisation (rapprochement sur l’appareil)', () => {
	const rentCriteria = searchCriteriaSchema.parse({
		operation: 'rent',
		places: [{ communeId: OUAGA, neighborhoodId: null }],
		budgetMax: 100_000,
		moveInBy: '2027-03-01'
	});
	const saleCriteria = searchCriteriaSchema.parse({
		operation: 'sale',
		places: [{ communeId: OUAGA, neighborhoodId: null }],
		bedroomsMin: 3,
		budgetMax: 40_000_000
	});
	const unit = (over: Partial<Parameters<typeof rentOffer>[0]> = {}) =>
		rentOffer({
			unitId: 'u1',
			propertyId: 'p1',
			communeId: OUAGA,
			neighborhoodId: OUAGA_2000,
			neighborhoodName: 'Ouaga 2000',
			unitType: 'apartment',
			bedrooms: 2,
			furnished: false,
			rent: 90_000,
			recordStatus: 'active',
			occupancy: 'free',
			technicalStatus: 'ready',
			noticeEndsOn: null,
			...over
		});
	const property = (over: Partial<Parameters<typeof saleOffer>[0]> = {}) =>
		saleOffer({
			propertyId: 'p2',
			communeId: OUAGA,
			neighborhoodId: OUAGA_2000,
			neighborhoodName: 'Ouaga 2000',
			propertyType: 'house',
			bedrooms: 3,
			recordStatus: 'active',
			saleMandateInForce: true,
			price: 35_000_000,
			...over
		});

	it('location : seules les unités disponibles (règle 13) ; en préavis, libre à la fin du préavis', () => {
		expect(unit()).not.toBeNull();
		for (const over of [
			{ occupancy: 'occupied' as const },
			{ occupancy: 'reserved' as const },
			{ technicalStatus: 'to_refurbish' as const },
			{ technicalStatus: 'under_works' as const },
			{ recordStatus: 'archived' as const }
		])
			expect(unit(over), JSON.stringify(over)).toBeNull();
		const notice = unit({ occupancy: 'notice', noticeEndsOn: '2027-04-30' })!;
		expect(notice.candidate.availableFrom).toBe('2027-04-30');
		// Libéré après la date d'entrée souhaitée : pas proposé.
		expect(matchClientSearch(rentCriteria, [notice], settings)).toEqual([]);
		expect(matchClientSearch(rentCriteria, [unit({ occupancy: 'notice', noticeEndsOn: '2027-02-15' })!], settings)).toHaveLength(1);
	});

	it('achat : prix sous le budget, au-dessus, sans prix (« Prix à confirmer », après les biens au prix connu)', () => {
		const under = property({ propertyId: 'sous', price: 35_000_000 })!;
		const above = property({ propertyId: 'au-dessus', price: 60_000_000 })!;
		const slightlyAbove = property({ propertyId: 'un-peu-au-dessus', price: 44_000_000 })!;
		const noPrice = property({ propertyId: 'sans-prix', price: null })!;
		const found = matchClientSearch(saleCriteria, [noPrice, above, slightlyAbove, under], settings);
		expect(found.map((m) => [m.offer.propertyId, m.result.kind, m.priceToConfirm])).toEqual([
			['sous', 'exact', false],
			['un-peu-au-dessus', 'similar', false],
			['sans-prix', 'exact', true]
		]);
	});

	it('achat : sans mandat de vente en vigueur couvrant le bien entier, pas de bien ; occupé compris', () => {
		expect(property({ saleMandateInForce: false })).toBeNull();
		expect(property({ recordStatus: 'archived' })).toBeNull();
		// Un bien vendu occupé reste proposé (D34) : l'occupation n'entre pas dans l'offre de vente.
		expect(property()).not.toBeNull();
	});

	it('les autres critères comptent aussi pour un bien sans prix', () => {
		const twoRooms = property({ propertyId: 'deux-chambres', price: null, bedrooms: 1 })!;
		expect(matchClientSearch(saleCriteria, [twoRooms], settings)).toEqual([]);
	});
});
