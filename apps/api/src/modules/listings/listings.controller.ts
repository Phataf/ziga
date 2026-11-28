/**
 * Routes des annonces (lot 12) : @OrganizationScoped, permission `listing.publish` (direction, gestion), interrupteur
 * `listings.publication` sur la création, la modification et la publication (CLAUDE.md §8). Le retrait reste possible
 * l'interrupteur coupé (règle 10 : rien n'est supprimé, seules les nouvelles actions sont bloquées).
 * Image Open Graph : publique, sous une clé aléatoire de 128 bits, mise en cache pour un an.
 */
import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post, Res } from '@nestjs/common';
import { idSchema } from '@ziga/shared/ids';
import { createListingSchema, publishListingSchema, SHOWCASE_CACHE_CONTROL, updateListingSchema } from '@ziga/shared/listings';
import type { Response } from 'express';
import { AppError } from '../../common/app-error.js';
import { STORAGE, type StorageAdapter } from '../../storage/storage.js';
import { Creation, RequiresFeature } from '../features/feature.guards.js';
import { Public } from '../identity/auth.guard.js';
import { Can, OrganizationScoped } from '../organizations/organization-context.js';
import { ListingsService } from './listings.service.js';
import { ogImageStorageKey } from './og-image.js';

@Controller('listings')
@OrganizationScoped()
export class ListingsController {
	constructor(private readonly listings: ListingsService) {}

	@Get()
	@Can('listing.publish')
	list() {
		return this.listings.list();
	}

	@Get(':id')
	@Can('listing.publish')
	get(@Param('id') id: string) {
		return this.listings.get(idSchema.parse(id));
	}

	/** Ce qui manque pour publier, et les avertissements. */
	@Get(':id/check')
	@Can('listing.publish')
	check(@Param('id') id: string) {
		return this.listings.check(idSchema.parse(id));
	}

	@Post()
	@Can('listing.publish')
	@RequiresFeature('listings.publication')
	@Creation()
	@HttpCode(201)
	create(@Body() body: unknown) {
		return this.listings.create(createListingSchema.parse(body));
	}

	@Patch(':id')
	@Can('listing.publish')
	@RequiresFeature('listings.publication')
	update(@Param('id') id: string, @Body() body: unknown) {
		return this.listings.update(idSchema.parse(id), updateListingSchema.parse(body));
	}

	@Post(':id/publish')
	@Can('listing.publish')
	@RequiresFeature('listings.publication')
	@HttpCode(200)
	publish(@Param('id') id: string, @Body() body: unknown) {
		return this.listings.publish(idSchema.parse(id), publishListingSchema.parse(body ?? {}));
	}

	@Post(':id/withdraw')
	@Can('listing.publish')
	@HttpCode(200)
	withdraw(@Param('id') id: string) {
		return this.listings.withdraw(idSchema.parse(id));
	}
}

@Controller('media/og')
export class ListingOgImageController {
	constructor(@Inject(STORAGE) private readonly storage: StorageAdapter) {}

	@Public()
	@Get(':file')
	async file(@Param('file') file: string, @Res() res: Response) {
		const m = /^([A-Za-z0-9_-]{22,64})\.jpg$/.exec(file);
		if (!m) throw new AppError('NOT_FOUND', 'Image introuvable.', 404);
		let body: Buffer;
		try {
			body = await this.storage.get(ogImageStorageKey(m[1]!));
		} catch {
			throw new AppError('NOT_FOUND', 'Image introuvable.', 404);
		}
		res.setHeader('Content-Type', 'image/jpeg');
		res.setHeader('Cache-Control', SHOWCASE_CACHE_CONTROL.media);
		res.setHeader('X-Content-Type-Options', 'nosniff');
		res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
		res.send(body);
	}
}
