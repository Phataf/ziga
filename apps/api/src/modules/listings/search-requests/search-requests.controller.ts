/**
 * Routes des demandes de recherche (lot 12 bis, D31).
 * - `/public/search-requests` : sans compte, appelées par le serveur web de la vitrine, qui transmet l'adresse IP du
 *   visiteur avec sa clé interne (limites de débit), comme la vitrine du lot 12. Aucune route ne modifie quoi que ce
 *   soit à la lecture : l'arrêt se fait par l'envoi d'un formulaire, jamais à l'ouverture d'un lien (réponse 4).
 * - `/me/search-requests` : « Mes demandes » d'un compte (numéro vérifié).
 */
import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import {
	findRequestsSchema,
	findRequestsVerifySchema,
	pushSubscriptionSchema,
	pushUnsubscribeSchema,
	searchCodeSchema,
	searchRequestCreateSchema,
	searchRequestUpdateSchema
} from '@ziga/shared/search-match';
import { idSchema } from '@ziga/shared/ids';
import type { Request } from 'express';
import { APP_CONFIG } from '../../../config/config.module.js';
import type { AppConfig } from '../../../config/env.js';
import { Auth, Public } from '../../identity/auth.guard.js';
import type { AccessClaims } from '../../identity/token.service.js';
import { clientIp } from '../showcase.controller.js';
import { SearchRequestsService } from './search-requests.service.js';

@Public()
@Controller('public/search-requests')
export class SearchRequestsController {
	constructor(
		private readonly requests: SearchRequestsService,
		@Inject(APP_CONFIG) private readonly config: AppConfig
	) {}

	/** Limites tirées des réglages : les textes de la vitrine ne les écrivent jamais en dur. */
	@Get('limits')
	async limits() {
		const s = await this.requests.settings();
		return { maxRequestsPerPhone: s.maxRequestsPerPhone, reconfirmAfterDays: s.reconfirmAfterDays };
	}

	/** Jeton du formulaire (date d'émission signée) : champ piège et délai minimal, sans cookie. */
	@Get('form-token')
	async formToken() {
		return { token: this.requests.formToken(), open: await this.requests.enabled() };
	}

	/** Clé publique des notifications du navigateur (VAPID). */
	@Get('push-key')
	pushKey() {
		return this.requests.pushKey();
	}

	@Post()
	@HttpCode(202)
	create(@Body() body: unknown, @Req() req: Request) {
		return this.requests.create(searchRequestCreateSchema.parse(body), clientIp(req, this.config));
	}

	@Post('find')
	@HttpCode(202)
	async find(@Body() body: unknown, @Req() req: Request) {
		await this.requests.find(findRequestsSchema.parse(body), clientIp(req, this.config));
		return { accepted: true };
	}

	@Post('find/verify')
	@HttpCode(200)
	findVerify(@Body() body: unknown, @Req() req: Request) {
		const input = findRequestsVerifySchema.parse(body);
		return this.requests.findVerify(input.phone, input.code, clientIp(req, this.config));
	}

	@Post(':id/verify')
	@HttpCode(200)
	verify(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
		return this.requests.verify(idSchema.parse(id), searchCodeSchema.parse(body).code, clientIp(req, this.config));
	}

	@Post(':id/resend')
	@HttpCode(202)
	async resend(@Param('id') id: string, @Req() req: Request) {
		await this.requests.resend(idSchema.parse(id), clientIp(req, this.config));
		return { accepted: true };
	}

	// ---------------------------------------------------------------- lien personnel

	@Get('t/:token')
	get(@Param('token') token: string) {
		return this.requests.get(token);
	}

	@Patch('t/:token')
	update(@Param('token') token: string, @Body() body: unknown) {
		return this.requests.update(token, searchRequestUpdateSchema.parse(body));
	}

	@Post('t/:token/pause')
	@HttpCode(200)
	pause(@Param('token') token: string) {
		return this.requests.pause(token);
	}

	/** Relance, et « Oui » de la reconfirmation. */
	@Post('t/:token/resume')
	@HttpCode(200)
	resume(@Param('token') token: string) {
		return this.requests.resume(token);
	}

	@Post('t/:token/push')
	@HttpCode(204)
	async subscribePush(@Param('token') token: string, @Body() body: unknown) {
		await this.requests.subscribePush(token, pushSubscriptionSchema.parse(body));
	}

	@Delete('t/:token/push')
	@HttpCode(204)
	async unsubscribePush(@Param('token') token: string, @Body() body: unknown) {
		await this.requests.unsubscribePush(token, pushUnsubscribeSchema.parse(body).endpoint);
	}

	@Post('t/:token/stop')
	@HttpCode(200)
	stop(@Param('token') token: string) {
		return this.requests.stop(token);
	}

	@Post('t/:token/stop-all')
	@HttpCode(200)
	stopAll(@Param('token') token: string) {
		return this.requests.stopAll(token);
	}

	@Post('t/:token/matches/:matchId/interested')
	@HttpCode(200)
	interested(@Param('token') token: string, @Param('matchId') matchId: string) {
		return this.requests.interested(token, idSchema.parse(matchId));
	}

	@Post('t/:token/matches/:matchId/dismiss')
	@HttpCode(200)
	dismiss(@Param('token') token: string, @Param('matchId') matchId: string) {
		return this.requests.dismiss(token, idSchema.parse(matchId));
	}
}

@Controller('me/search-requests')
export class MySearchRequestsController {
	constructor(private readonly requests: SearchRequestsService) {}

	@Get()
	mine(@Auth() claims: AccessClaims) {
		return this.requests.mine(claims.sub);
	}
}
