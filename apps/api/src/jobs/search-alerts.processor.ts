/**
 * Alertes des demandes de recherche (worker, lot 12 bis, D31). Le moteur (`SearchAlertsEngine`) fait le travail ; ce
 * fichier le cadence :
 * - rapprochement : vidage de la file durable `search_alert_events` au démarrage, toutes les 30 secondes, et aussitôt
 *   réveillé par `pg_notify('search_alerts_changed')` (`SearchAlertsWatcher`) ; worker arrêté, les lignes attendent ;
 * - envoi : toutes les 5 minutes (messages du lendemain, fin des heures de silence), et aussitôt après un nouveau
 *   rapprochement (« en moins de 5 minutes », critère du lot) ;
 * - reconfirmation toutes les heures ; conservation chaque nuit.
 * Les tables sont de la plateforme : aucune organisation n'est ouverte (portée `search`, voir SearchRequestsService).
 */
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import pg from 'pg';
import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/env.js';
import { ListingsModule } from '../modules/listings/listings.module.js';
import { SearchAlertsEngine } from '../modules/listings/search-requests/search-alerts.engine.js';
import {
	SEARCH_ALERTS_DISPATCH_EVERY_MS,
	SEARCH_ALERTS_DISPATCH_JOB,
	SEARCH_ALERTS_DISPATCH_SCHEDULER,
	SEARCH_ALERTS_MATCH_EVERY_MS,
	SEARCH_ALERTS_MATCH_JOB,
	SEARCH_ALERTS_MATCH_SCHEDULER,
	SEARCH_ALERTS_QUEUE,
	SEARCH_ALERTS_RECONFIRM_EVERY_MS,
	SEARCH_ALERTS_RECONFIRM_JOB,
	SEARCH_ALERTS_RECONFIRM_SCHEDULER,
	SEARCH_ALERTS_RETENTION_JOB,
	SEARCH_ALERTS_RETENTION_PATTERN,
	SEARCH_ALERTS_RETENTION_SCHEDULER
} from './queues.js';

export const SEARCH_ALERTS_CHANNEL = 'search_alerts_changed';

/** Un seul vidage, un seul envoi en attente à la fois (la file et les rapprochements restent : le suivant les prend). */
const addMatch = (queue: Queue) => queue.add(SEARCH_ALERTS_MATCH_JOB, {}, { deduplication: { id: 'search-alerts-match' } });
const addDispatch = (queue: Queue) => queue.add(SEARCH_ALERTS_DISPATCH_JOB, {}, { deduplication: { id: 'search-alerts-dispatch' } });

@Processor(SEARCH_ALERTS_QUEUE)
export class SearchAlertsProcessor extends WorkerHost implements OnApplicationBootstrap {
	constructor(
		private readonly engine: SearchAlertsEngine,
		@InjectQueue(SEARCH_ALERTS_QUEUE) private readonly queue: Queue,
		private readonly logger: PinoLogger
	) {
		super();
		logger.setContext(SearchAlertsProcessor.name);
	}

	async onApplicationBootstrap(): Promise<void> {
		await this.queue.upsertJobScheduler(
			SEARCH_ALERTS_MATCH_SCHEDULER,
			{ every: SEARCH_ALERTS_MATCH_EVERY_MS },
			{ name: SEARCH_ALERTS_MATCH_JOB, data: {} }
		);
		await this.queue.upsertJobScheduler(
			SEARCH_ALERTS_DISPATCH_SCHEDULER,
			{ every: SEARCH_ALERTS_DISPATCH_EVERY_MS },
			{ name: SEARCH_ALERTS_DISPATCH_JOB, data: {} }
		);
		await this.queue.upsertJobScheduler(
			SEARCH_ALERTS_RECONFIRM_SCHEDULER,
			{ every: SEARCH_ALERTS_RECONFIRM_EVERY_MS },
			{ name: SEARCH_ALERTS_RECONFIRM_JOB, data: {} }
		);
		await this.queue.upsertJobScheduler(
			SEARCH_ALERTS_RETENTION_SCHEDULER,
			{ pattern: SEARCH_ALERTS_RETENTION_PATTERN, tz: 'UTC' },
			{ name: SEARCH_ALERTS_RETENTION_JOB, data: {} }
		);
		// Lignes laissées pendant que le worker était arrêté.
		await addMatch(this.queue);
	}

	async process(job: Job): Promise<unknown> {
		switch (job.name) {
			case SEARCH_ALERTS_MATCH_JOB: {
				const result = await this.engine.drain();
				if (result.matches > 0) await addDispatch(this.queue);
				return result;
			}
			case SEARCH_ALERTS_DISPATCH_JOB:
				return this.engine.dispatch();
			case SEARCH_ALERTS_RECONFIRM_JOB:
				return this.engine.reconfirm();
			case SEARCH_ALERTS_RETENTION_JOB: {
				const result = await this.engine.retention();
				this.logger.info(result, 'Conservation des demandes de recherche');
				return result;
			}
			default:
				throw new Error(`Tâche inconnue : ${job.name}`);
		}
	}
}

/** Réveil par la base : la file durable dit ce qu'il y a à faire. */
@Injectable()
export class SearchAlertsWatcher implements OnApplicationBootstrap, OnApplicationShutdown {
	private client: pg.Client | null = null;
	private stopped = false;

	constructor(
		@Inject(APP_CONFIG) private readonly config: AppConfig,
		@InjectQueue(SEARCH_ALERTS_QUEUE) private readonly queue: Queue,
		private readonly logger: PinoLogger
	) {
		logger.setContext(SearchAlertsWatcher.name);
	}

	async onApplicationBootstrap(): Promise<void> {
		await this.listen();
	}

	private async listen(): Promise<void> {
		if (this.stopped) return;
		const client = new pg.Client({ connectionString: this.config.DATABASE_URL, application_name: 'ziga-search-alerts-watcher' });
		client.on('notification', (n) => {
			if (n.channel !== SEARCH_ALERTS_CHANNEL) return;
			void addMatch(this.queue).catch((error: unknown) => this.logger.warn({ err: error }, 'Rapprochement non programmé'));
		});
		client.on('error', (error) => {
			this.logger.warn({ err: error }, 'Écoute des alertes interrompue : reprise');
			void client.end().catch(() => undefined);
			if (this.client === client) this.client = null;
			setTimeout(() => void this.listen().catch(() => undefined), 2_000).unref();
		});
		try {
			await client.connect();
			await client.query(`LISTEN ${SEARCH_ALERTS_CHANNEL}`);
			this.client = client;
		} catch (error) {
			this.logger.warn({ err: error }, 'Écoute des alertes impossible : nouvel essai');
			await client.end().catch(() => undefined);
			setTimeout(() => void this.listen().catch(() => undefined), 5_000).unref();
		}
	}

	async onApplicationShutdown(): Promise<void> {
		this.stopped = true;
		await this.client?.end().catch(() => undefined);
	}
}

/** Worker seulement (lot 12 bis). */
@Module({ imports: [ListingsModule], providers: [SearchAlertsProcessor, SearchAlertsWatcher] })
export class SearchAlertsWorkerModule {}
