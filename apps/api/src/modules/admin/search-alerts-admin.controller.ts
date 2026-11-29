/**
 * Back-office des demandes de recherche (lot 12 bis) : réglages (lus par tout le back-office, modifiés par
 * l'administrateur général), chiffres du mois, assistance aux visiteurs (administrateur général et assistance).
 */
import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { searchAlertSettingsUpdateSchema, searchLookupSchema, searchStatsMonthSchema, searchSupportActionSchema } from '@ziga/shared/admin';
import { idSchema } from '@ziga/shared/ids';
import { Platform, PlatformCan, type PlatformActor } from './platform.guard.js';
import { SearchAlertsAdminService } from './search-alerts-admin.service.js';

@Controller('admin/search-alerts')
export class SearchAlertsAdminController {
	constructor(private readonly service: SearchAlertsAdminService) {}

	@Get('settings')
	@PlatformCan('platform.read')
	settings() {
		return this.service.settings();
	}

	@Put('settings')
	@PlatformCan('search_alerts.settings')
	updateSettings(@Platform() p: PlatformActor, @Body() body: unknown) {
		const input = searchAlertSettingsUpdateSchema.parse(body);
		return this.service.updateSettings(p, input.settings, input.reason);
	}

	@Get('stats')
	@PlatformCan('platform.read')
	stats(@Query('month') month?: string) {
		return this.service.stats(searchStatsMonthSchema.parse(month ?? new Date().toISOString().slice(0, 7)));
	}

	@Post('lookup')
	@PlatformCan('search_alerts.support')
	@HttpCode(200)
	lookup(@Platform() p: PlatformActor, @Body() body: unknown) {
		const input = searchLookupSchema.parse(body);
		return this.service.lookup(p, input.phone, input.reason);
	}

	@Post('requests/:id/stop')
	@PlatformCan('search_alerts.support')
	@HttpCode(204)
	async stop(@Platform() p: PlatformActor, @Param('id') id: string, @Body() body: unknown) {
		await this.service.stop(p, idSchema.parse(id), searchSupportActionSchema.parse(body).reason);
	}

	@Post('requests/:id/resend-link')
	@PlatformCan('search_alerts.support')
	@HttpCode(204)
	async resendLink(@Platform() p: PlatformActor, @Param('id') id: string, @Body() body: unknown) {
		await this.service.resendLink(p, idSchema.parse(id), searchSupportActionSchema.parse(body).reason);
	}
}
