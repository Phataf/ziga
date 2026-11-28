/**
 * Vitrine (lot 12) : règles d'affichage pures, partagées par les pages publiques (rendues côté serveur, sans
 * JavaScript). Aucune logique métier ici : elle vient de packages/shared et de l'API ; seulement des adresses, des
 * tuiles de carte et des textes composés à partir de fr.ts.
 */
import { formatDate } from '@ziga/shared/dates';
import type { MoveInTotal, ShowcaseCardView, ShowcaseListingView } from '@ziga/shared/listings';
import { formatFcfa } from '@ziga/shared/money';
import { fr } from '#lib/i18n/fr.ts';

const t = () => fr.showcase;

/** Adresse absolue d'un fichier de l'API (photo, image Open Graph, logo). */
export function mediaUrl(apiBase: string, path: string): string {
	return new URL(path, `${apiBase.replace(/\/$/, '')}/`).toString();
}

/** Variantes WebP d'une photo (320, 800, 1600 px) à partir de l'adresse d'une variante. */
export function photoSrcset(apiBase: string, path: string): string {
	return [320, 800, 1600].map((size) => `${mediaUrl(apiBase, path.replace(/\/\d+\.webp$/, `/${size}.webp`))} ${size}w`).join(', ');
}

/** Variante d'une taille donnée. */
export function photoAt(apiBase: string, path: string, size: 320 | 800 | 1600): string {
	return mediaUrl(apiBase, path.replace(/\/\d+\.webp$/, `/${size}.webp`));
}

// ---------------------------------------------------------------- carte du quartier (sans bibliothèque)

export interface MapTile {
	z: number;
	x: number;
	y: number;
	/** Position de la tuile dans la mosaïque de 3 × 3, en pourcentage. */
	left: number;
	top: number;
}

export interface NeighborhoodMap {
	tiles: MapTile[];
	/** Position du point (ou du centre du cercle) dans la mosaïque, en pourcentage. */
	marker: { left: number; top: number };
	zoom: number;
	/** Rayon du cercle du quartier, en pourcentage de la mosaïque (aucun pour un point exact). */
	radius: number | null;
}

/** Zoom de la mosaïque : le quartier, ou la rue quand l'organisation a choisi le point exact. */
export const MAP_ZOOM = { exact: 17, neighborhood: 15, commune: 13 } as const;

/**
 * Mosaïque fixe de 3 × 3 tuiles (256 px) centrée sur la tuile du point (projection de Mercator, comme les tuiles OSM).
 * Pas de déplacement ni de zoom : le quartier suffit ; un lien ouvre la carte complète.
 */
export function neighborhoodMap(point: { lat: number; lng: number; precision: keyof typeof MAP_ZOOM }): NeighborhoodMap {
	const zoom = MAP_ZOOM[point.precision];
	const n = 2 ** zoom;
	const lat = Math.max(-85.0511, Math.min(85.0511, point.lat));
	const x = ((point.lng + 180) / 360) * n;
	const rad = (lat * Math.PI) / 180;
	const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
	const cx = Math.floor(x);
	const cy = Math.floor(y);
	const tiles: MapTile[] = [];
	for (let dy = -1; dy <= 1; dy += 1) {
		for (let dx = -1; dx <= 1; dx += 1) {
			tiles.push({
				z: zoom,
				x: (((cx + dx) % n) + n) % n,
				y: Math.max(0, Math.min(n - 1, cy + dy)),
				left: ((dx + 1) * 100) / 3,
				top: ((dy + 1) * 100) / 3
			});
		}
	}
	const round = (v: number) => Math.round(v * 100) / 100;
	return {
		tiles,
		marker: { left: round(((x - (cx - 1)) / 3) * 100), top: round(((y - (cy - 1)) / 3) * 100) },
		zoom,
		radius: point.precision === 'exact' ? null : point.precision === 'neighborhood' ? 12 : 30
	};
}

/** Adresse d'une tuile à partir du modèle de la source (`{z}`, `{x}`, `{y}`). */
export function tileUrl(template: string, tile: Pick<MapTile, 'z' | 'x' | 'y'>): string {
	return template.replace('{z}', String(tile.z)).replace('{x}', String(tile.x)).replace('{y}', String(tile.y));
}

/** Lien vers la carte complète d'OpenStreetMap (ouverte par le visiteur, hors de la page). */
export function osmLink(point: { lat: number; lng: number }, zoom: number): string {
	return `https://www.openstreetmap.org/?mlat=${point.lat.toFixed(5)}&mlon=${point.lng.toFixed(5)}#map=${zoom}/${point.lat.toFixed(5)}/${point.lng.toFixed(5)}`;
}

// ---------------------------------------------------------------- textes

/** Type affiché : type d'unité pour une location, type de bien pour une vente. */
export function typeLabel(l: Pick<ShowcaseCardView, 'operation' | 'unitType' | 'propertyType'>): string {
	if (l.operation === 'rent' && l.unitType)
		return fr.properties.unitTypes[l.unitType as keyof typeof fr.properties.unitTypes] ?? l.unitType;
	return fr.properties.types[l.propertyType as keyof typeof fr.properties.types] ?? l.propertyType;
}

/** Lieu : « Tampouy, Ouagadougou ». */
export function placeLabel(l: Pick<ShowcaseCardView, 'neighborhoodName' | 'communeName'>): string {
	return l.neighborhoodName ? `${l.neighborhoodName}, ${l.communeName}` : l.communeName;
}

/** Prix : « 75 000 FCFA / mois » pour une location, « 45 000 000 FCFA » pour une vente. */
export function priceLabel(l: Pick<ShowcaseCardView, 'operation' | 'price'>): string {
	return l.operation === 'rent' ? `${formatFcfa(l.price)}${t().perMonth}` : formatFcfa(l.price);
}

/** Disponibilité : « Libre maintenant », « Libre le jj/mm/aaaa », « Vente occupée ». */
export function availabilityLabel(l: Pick<ShowcaseCardView, 'operation' | 'availableFrom' | 'saleOccupied'>): string | null {
	if (l.operation === 'sale') return l.saleOccupied ? t().saleOccupied : null;
	return l.availableFrom ? t().freeFrom(formatDate(l.availableFrom)) : t().freeNow;
}

/** Message WhatsApp pré-rempli, avec la référence de l'annonce et son adresse. */
export function whatsappMessage(
	l: Pick<ShowcaseListingView, 'reference' | 'title' | 'operation' | 'price'> &
		Partial<Pick<ShowcaseListingView, 'neighborhoodName' | 'communeName'>>,
	pageUrl: string
): string {
	const place = l.communeName ? ` (${placeLabel({ neighborhoodName: l.neighborhoodName ?? null, communeName: l.communeName })})` : '';
	return t().whatsappMessage(l.reference, `${l.title}${place}`, priceLabel(l), pageUrl);
}

/** Description de l'aperçu (Open Graph) : prix, type et quartier, ce qu'on lit dans WhatsApp. */
export function ogDescription(l: ShowcaseListingView): string {
	const parts = [priceLabel(l), typeLabel(l), placeLabel(l)];
	if (l.bedrooms) parts.push(t().bedrooms(l.bedrooms));
	const availability = availabilityLabel(l);
	if (availability) parts.push(availability);
	return parts.join(' · ');
}

/** Lignes des conditions d'entrée (Q7, Q16) : caution, avance, charges ; 0 : « Aucune caution », « Pas d'avance ». */
export function moveInLines(
	l: Pick<ShowcaseListingView, 'price' | 'charges' | 'depositAmount' | 'advanceMonths'>
): { label: string; value: string }[] {
	const s = t();
	const lines: { label: string; value: string }[] = [{ label: s.rentLine, value: formatFcfa(l.price) }];
	lines.push({ label: s.chargesLine, value: l.charges ? formatFcfa(l.charges) : s.noCharges });
	lines.push({
		label: s.depositLine,
		value: l.depositAmount === null ? s.askAgency : l.depositAmount === 0 ? s.noDeposit : formatFcfa(l.depositAmount)
	});
	lines.push({
		label: s.advanceLine,
		value: l.advanceMonths === null ? s.askAgency : l.advanceMonths === 0 ? s.noAdvance : s.advanceMonths(l.advanceMonths)
	});
	return lines;
}

/** Total à réunir pour entrer, avec « dont le premier mois » quand il n'y a pas d'avance. */
export function moveInSummary(m: MoveInTotal): { total: string; detail: string | null } {
	return { total: formatFcfa(m.total), detail: m.firstMonthIncluded ? fr.showcase.firstMonthIncluded : null };
}
