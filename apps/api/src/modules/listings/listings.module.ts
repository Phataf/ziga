import { MySearchRequestsController, SearchRequestsController } from './search-requests/search-requests.controller.js';
import { SearchAlertsEngine } from './search-requests/search-alerts.engine.js';
import { SearchRequestsService } from './search-requests/search-requests.service.js';
import { Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { APP_CONFIG } from '../../config/config.module.js';
import type { AppConfig } from '../../config/env.js';
import { FeaturesModule } from '../features/features.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { OwnersModule } from '../owners/owners.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { PropertiesModule } from '../properties/properties.module.js';
import { SyncModule } from '../sync/sync.module.js';
import { CDN_PURGER, createCdnPurger } from './cdn-purger.js';
import { ListingOgImageController, ListingsController } from './listings.controller.js';
import { ListingsEngine } from './listings-engine.js';
import { ListingsService } from './listings.service.js';
import { ClientSearchesController } from './client-searches.controller.js';
import { ClientSearchesService } from './client-searches.service.js';
import { ClientSearchesSyncHandlers } from './client-searches.sync.js';
import { LeadsController } from './leads.controller.js';
import { LeadsService } from './leads.service.js';
import { LeadsSyncHandlers } from './leads.sync.js';
import { ShowcaseController } from './showcase.controller.js';
import { ShowcaseService } from './showcase.service.js';

/**
 * Module listings (lot 12) : annonces, vitrine, prospects. Il lit les cibles de ses annonces par les services publics des
 * modules properties, owners, organizations et features, jamais leurs tables (CLAUDE.md §4).
 */
@Module({
	imports: [OrganizationsModule, PropertiesModule, OwnersModule, FeaturesModule, IdentityModule, SyncModule],
	controllers: [
		ListingsController,
		ListingOgImageController,
		LeadsController,
		ClientSearchesController,
		ShowcaseController,
		SearchRequestsController,
		MySearchRequestsController
	],
	providers: [
		ListingsEngine,
		ListingsService,
		LeadsService,
		LeadsSyncHandlers,
		ClientSearchesService,
		ClientSearchesSyncHandlers,
		ShowcaseService,
		SearchRequestsService,
		SearchAlertsEngine,
		{
			provide: CDN_PURGER,
			inject: [APP_CONFIG, PinoLogger],
			useFactory: (config: AppConfig, logger: PinoLogger) => createCdnPurger(config, logger)
		}
	],
	exports: [ListingsEngine, ListingsService, LeadsService, CDN_PURGER, SearchAlertsEngine]
})
export class ListingsModule {}
