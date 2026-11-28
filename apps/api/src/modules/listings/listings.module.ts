import { Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { APP_CONFIG } from '../../config/config.module.js';
import type { AppConfig } from '../../config/env.js';
import { FeaturesModule } from '../features/features.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { OwnersModule } from '../owners/owners.module.js';
import { PropertiesModule } from '../properties/properties.module.js';
import { CDN_PURGER, createCdnPurger } from './cdn-purger.js';
import { ListingOgImageController, ListingsController } from './listings.controller.js';
import { ListingsEngine } from './listings-engine.js';
import { ListingsService } from './listings.service.js';

/**
 * Module listings (lot 12) : annonces, vitrine, prospects. Il lit les cibles de ses annonces par les services publics des
 * modules properties, owners, organizations et features, jamais leurs tables (CLAUDE.md §4).
 */
@Module({
	imports: [OrganizationsModule, PropertiesModule, OwnersModule, FeaturesModule],
	controllers: [ListingsController, ListingOgImageController],
	providers: [
		ListingsEngine,
		ListingsService,
		{
			provide: CDN_PURGER,
			inject: [APP_CONFIG, PinoLogger],
			useFactory: (config: AppConfig, logger: PinoLogger) => createCdnPurger(config, logger)
		}
	],
	exports: [ListingsEngine, ListingsService, CDN_PURGER]
})
export class ListingsModule {}
