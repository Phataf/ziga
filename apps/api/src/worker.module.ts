import { Module, type DynamicModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { loggerParams } from './common/logger.js';
import { ConfigModule } from './config/config.module.js';
import type { AppConfig } from './config/env.js';
import { DatabaseModule } from './db/database.module.js';
import { ContractsWorkerModule } from './jobs/contracts-worker.module.js';
import { ImportsWorkerModule } from './jobs/imports.processor.js';
import { InspectionReportWorkerModule } from './jobs/inspection-report.processor.js';
import { JobsModule } from './jobs/jobs.module.js';
import { ListingsWorkerModule } from './jobs/listings.processor.js';
import { PaymentsWorkerModule } from './jobs/receipts.processor.js';
import { SearchAlertsWorkerModule } from './jobs/search-alerts.processor.js';
import { StatementsWorkerModule } from './jobs/statements.processor.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { ExitHooksModule } from './modules/leases/exit-hooks.js';
import { LeaseEventsModule } from './modules/leases/rent-due-events.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { RedisModule } from './redis/redis.module.js';
import { StorageModule } from './storage/storage.module.js';

/** Processus worker : traite les files BullMQ, sans serveur HTTP. */
@Module({})
export class WorkerModule {
	static forRoot(config: AppConfig): DynamicModule {
		return {
			module: WorkerModule,
			imports: [
				ConfigModule.forRoot(config),
				LoggerModule.forRoot(loggerParams(config, 'worker')),
				DatabaseModule,
				RedisModule,
				StorageModule,
				AuditModule,
				// Lot 08 bis : la génération des contrats charge le module leases et ses dépendances (identité comprise).
				NotificationsModule,
				LeaseEventsModule,
				ExitHooksModule,
				JobsModule.register('worker'),
				ContractsWorkerModule,
				// Lot 10 bis, étape 4 : PDF de l'état des lieux.
				InspectionReportWorkerModule,
				// Lot 09 : PDF des reçus et crédit du bail imputé sur les échéances émises la nuit.
				PaymentsWorkerModule,
				StatementsWorkerModule,
				// Lot 11 : import Excel (analyse, exécution, annulation, effacement des fichiers échus).
				ImportsWorkerModule,
				// Lot 12 : annonces (préparation, l'annonce suit l'unité, purge du CDN).
				ListingsWorkerModule,
				// Lot 12 bis : alertes des demandes de recherche (rapprochement, envoi, reconfirmation, conservation).
				SearchAlertsWorkerModule
			]
		};
	}
}
