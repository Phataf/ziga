/**
 * Routes publiques de la vitrine (lot 12), lues par le serveur web (pages rendues côté serveur, mises en cache par le
 * CDN). Aucune authentification ; limite de débit sur la recherche et sur le formulaire de contact. Le serveur web
 * transmet l'adresse IP du visiteur avec sa clé (`SHOWCASE_INTERNAL_KEY`) ; sans elle, seule l'adresse de la connexion
 * compte.
 */
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, Req, Res } from '@nestjs/common';
import {
	contactFormSchema,
	isListingReference,
	parseShowcaseQuery,
	decodeShowcaseCursor,
	type ListingOperation
} from '@ziga/shared/listings';
import type { Request, Response } from 'express';
import { isIP } from 'node:net';
import { timingSafeEqual } from 'node:crypto';
import { AppError } from '../../common/app-error.js';
import { APP_CONFIG } from '../../config/config.module.js';
import type { AppConfig } from '../../config/env.js';
import { Public } from '../identity/auth.guard.js';
import { ShowcaseService } from './showcase.service.js';

export const CLIENT_IP_HEADER = 'x-ziga-client-ip';
export const INTERNAL_KEY_HEADER = 'x-ziga-internal-key';

/** Adresse du visiteur : celle que transmet le serveur web, s'il présente sa clé ; sinon celle de la connexion. */
export function clientIp(req: Request, config: AppConfig): string {
	const key = req.headers[INTERNAL_KEY_HEADER];
	const forwarded = req.headers[CLIENT_IP_HEADER];
	if (config.SHOWCASE_INTERNAL_KEY && typeof key === 'string' && typeof forwarded === 'string' && isIP(forwarded)) {
		const a = Buffer.from(key);
		const b = Buffer.from(config.SHOWCASE_INTERNAL_KEY);
		if (a.length === b.length && timingSafeEqual(a, b)) return forwarded;
	}
	return req.ip ?? 'unknown';
}

function operationOf(value: unknown): ListingOperation {
	if (value === 'rent' || value === 'sale') return value;
	throw new AppError('VALIDATION_ERROR', 'Opération attendue : rent ou sale.', 400);
}

@Public()
@Controller('public/showcase')
export class ShowcaseController {
	constructor(
		private readonly showcase: ShowcaseService,
		@Inject(APP_CONFIG) private readonly config: AppConfig
	) {}

	/** Vitrine ouverte (`listings.public_showcase`) : sinon, la page de maintenance. */
	@Get('status')
	async status(@Res({ passthrough: true }) res: Response) {
		res.setHeader('Cache-Control', 'no-store');
		return { open: await this.showcase.open() };
	}

	@Get('places')
	async places() {
		await this.showcase.assertOpen();
		return this.showcase.placesView();
	}

	@Get('listings')
	async search(@Query() query: Record<string, string>, @Req() req: Request) {
		await this.showcase.limit('search', clientIp(req, this.config), this.config.SHOWCASE_SEARCH_PER_MINUTE, 60_000);
		const operation = operationOf(query.operation);
		const { filters, cursor } = parseShowcaseQuery(operation, new URLSearchParams(query));
		return this.showcase.search(operation, filters, cursor);
	}

	@Get('listings/:segment')
	listing(@Param('segment') segment: string) {
		return this.showcase.listing(segment);
	}

	@Get('organizations/:slug')
	async agency(@Param('slug') slug: string, @Query('apres') after: string | undefined, @Req() req: Request) {
		await this.showcase.limit('search', clientIp(req, this.config), this.config.SHOWCASE_SEARCH_PER_MINUTE, 60_000);
		if (!/^[a-z0-9-]{3,60}$/.test(slug)) throw new AppError('AGENCY_NOT_FOUND', 'Agence introuvable.', 404);
		return this.showcase.agency(slug, after ? decodeShowcaseCursor(after) : null);
	}

	@Get('sitemap')
	sitemap() {
		return this.showcase.sitemap();
	}

	/** Formulaire de contact d'une annonce : 202, qu'un prospect soit créé, complété, ou qu'un robot soit écarté. */
	@Post('listings/:reference/leads')
	@HttpCode(202)
	async contact(
		@Param('reference') reference: string,
		@Body() body: unknown,
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response
	) {
		res.setHeader('Cache-Control', 'no-store');
		if (!isListingReference(reference)) throw new AppError('LISTING_NOT_FOUND', 'Annonce introuvable.', 404);
		return this.showcase.contact(reference, contactFormSchema.parse(body), clientIp(req, this.config));
	}
}
