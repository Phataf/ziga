/**
 * Image Open Graph d'une annonce (lot 12) : JPEG dédié de 1200 × 630, tiré de la première photo (variante WebP de
 * 1600 px : l'original est effacé après traitement, lot 07). WhatsApp n'affiche pas toujours le WebP ; l'image reste
 * légère (150 Ko au plus), sans métadonnées.
 */
import { OG_IMAGE } from '@ziga/shared/listings';
import sharp from 'sharp';

export const ogImageStorageKey = (key: string) => `listing-og/${key}.jpg`;

/** Adresse de l'image, relative à l'API (`/media/og/<clé>.jpg`) ; la vitrine en fait une adresse absolue. */
export const ogImagePath = (key: string) => `/media/og/${key}.jpg`;

export async function renderOgImage(source: Buffer): Promise<Buffer> {
	let out: Buffer | null = null;
	for (const quality of [OG_IMAGE.quality, 65, 55, 45]) {
		out = await sharp(source, { limitInputPixels: 60_000_000, failOn: 'error' })
			.resize(OG_IMAGE.width, OG_IMAGE.height, { fit: 'cover', position: 'attention' })
			.flatten({ background: '#ffffff' })
			.jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:2:0' })
			.toBuffer();
		if (out.length <= OG_IMAGE.maxBytes) return out;
	}
	return out!;
}
