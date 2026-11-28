/**
 * Annonces (worker, lot 12) : préparation et mise en ligne, vidage de la file durable des changements, passes
 * périodique et de nuit, purge du CDN. Chaque organisation est ouverte dans son propre contexte (withOrganization), sous
 * la RLS ; audit d'origine `job`.
 *
 * L'annonce suit l'unité (migration 0029) : chaque écriture qui peut changer une annonce laisse une ligne dans
 * `listing_changes`, dans sa propre transaction ; le worker vide la file au démarrage, toutes les 5 secondes, et aussitôt
 * réveillé par `pg_notify('listings_changed')` (`ListingsWatcher`). Worker arrêté au moment du changement : la ligne
 * attend, rien ne se perd. Un changement d'interrupteur arrive par Redis (`ziga:features:changed`). La passe de nuit
 * reste le filet de sécurité.
 */
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { isIsoDate, toIsoDate } from '@ziga/shared/dates';
import { isUuid } from '@ziga/shared/ids';
import type { Job, Queue } from 'bullmq';
import { sql } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { PinoLogger } from 'nestjs-pino';
import pg from 'pg';
import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/env.js';
import { DatabaseService } from '../db/database.module.js';
import { FEATURES_CHANNEL } from '../modules/features/features.service.js';
import { CDN_PURGER, type CdnPurger } from '../modules/listings/cdn-purger.js';
import { ListingsEngine } from '../modules/listings/listings-engine.js';
import { ListingsModule } from '../modules/listings/listings.module.js';
import {
	LISTING_PREPARE_JOB,
	LISTINGS_DRAIN_EVERY_MS,
	LISTINGS_DRAIN_JOB,
	LISTINGS_DRAIN_SCHEDULER,
	LISTINGS_NIGHTLY_PATTERN,
	LISTINGS_NIGHTLY_SCHEDULER,
	LISTINGS_PERIODIC_EVERY_MS,
	LISTINGS_PERIODIC_SCHEDULER,
	LISTINGS_PURGE_JOB,
	LISTINGS_QUEUE,
	LISTINGS_RECONCILE_JOB,
	LISTINGS_SWEEP_JOB,
	type ListingPrepareJobData,
	type ListingsPurgeJobData,
	type ListingsReconcileJobData,
	type ListingsSweepJobData
} from './queues.js';

export const LISTINGS_CHANNEL = 'listings_changed';

/** Un seul vidage en attente à la fois (les lignes restent dans la file : le suivant les prend). */
function addDrain(queue: Queue): Promise<unknown> {
	return queue.add(LISTINGS_DRAIN_JOB, {}, { deduplication: { id: 'listings-drain' } });
}

@Processor(LISTINGS_QUEUE)
export class ListingsProcessor extends WorkerHost implements OnApplicationBootstrap {
	constructor(
		private readonly database: DatabaseService,
		private readonly engine: ListingsEngine,
		@Inject(CDN_PURGER) private readonly purger: CdnPurger,
		@InjectQueue(LISTINGS_QUEUE) private readonly queue: Queue,
		private readonly logger: PinoLogger
	) {
		super();
		logger.setContext(ListingsProcessor.name);
	}

	async onApplicationBootstrap(): Promise<void> {
		await this.queue.upsertJobScheduler(
			LISTINGS_NIGHTLY_SCHEDULER,
			{ pattern: LISTINGS_NIGHTLY_PATTERN, tz: 'UTC' },
			{ name: LISTINGS_SWEEP_JOB, data: {} satisfies ListingsSweepJobData }
		);
		await this.queue.upsertJobScheduler(
			LISTINGS_DRAIN_SCHEDULER,
			{ every: LISTINGS_DRAIN_EVERY_MS },
			{ name: LISTINGS_DRAIN_JOB, data: {} }
		);
		// Au démarrage : ce qui s'est accumulé pendant l'arrêt est traité tout de suite.
		await addDrain(this.queue);
		await this.queue.upsertJobScheduler(
			LISTINGS_PERIODIC_SCHEDULER,
			{ every: LISTINGS_PERIODIC_EVERY_MS },
			{ name: LISTINGS_SWEEP_JOB, data: {} satisfies ListingsSweepJobData }
		);
	}

	async process(job: Job): Promise<unknown> {
		switch (job.name) {
			case LISTING_PREPARE_JOB: {
				const { organizationId, listingId } = job.data as ListingPrepareJobData;
				const result = await this.database.withOrganization(organizationId, (tx) => this.engine.prepare(tx, organizationId, listingId));
				await this.engine.afterChange(result.paths);
				return result;
			}
			case LISTINGS_RECONCILE_JOB: {
				const data = job.data as ListingsReconcileJobData;
				// Signalée par la base : l'organisation a pu changer ce que la vitrine en montre (nom, numéro, adresse) sans
				// toucher à la projection ; le cache des pages change de version.
				const result = await this.reconcile(data.organizationId, this.today(data.today));
				await this.engine.bumpVersion();
				return result;
			}
			case LISTINGS_SWEEP_JOB: {
				const today = this.today((job.data as ListingsSweepJobData).today);
				const orgs = await this.database.withTransaction(async (tx) => {
					const r = await tx.execute(sql`select organization_id from listing_organizations()`);
					return (r.rows as { organization_id: string }[]).map((row) => row.organization_id);
				});
				let suspended = 0;
				let archived = 0;
				for (const organizationId of orgs) {
					const r = await this.reconcile(organizationId, today);
					suspended += r.suspended;
					archived += r.archived;
				}
				this.logger.info({ today, organizations: orgs.length, suspended, archived }, 'Annonces réconciliées');
				return { today, organizations: orgs.length, suspended, archived };
			}
			case LISTINGS_DRAIN_JOB:
				return this.drain();
			case LISTINGS_PURGE_JOB:
				await this.purger.purge((job.data as ListingsPurgeJobData).urls);
				return { purged: (job.data as ListingsPurgeJobData).urls.length };
			default:
				throw new Error(`Tâche inconnue : ${job.name}`);
		}
	}

	/** Chaque organisation qui a des changements en attente, l'une après l'autre, dans son propre contexte. */
	private async drain() {
		const orgs = await this.database.withTransaction(async (tx) => {
			const r = await tx.execute(sql`select pending_listing_change_organizations() as organization_id`);
			return (r.rows as { organization_id: string }[]).map((row) => row.organization_id);
		});
		let changes = 0;
		for (const organizationId of orgs) {
			const result = await this.database.withOrganization(organizationId, (tx) => this.engine.drain(tx, organizationId));
			if (!result) continue;
			changes += result.changes;
			await this.engine.afterChange(result.paths);
			// L'organisation a pu changer ce que la vitrine en montre (nom, numéro, adresse) sans toucher à la projection.
			await this.engine.bumpVersion();
			for (const listingId of result.stalePending) {
				await this.queue.add(LISTING_PREPARE_JOB, { organizationId, listingId } satisfies ListingPrepareJobData);
			}
		}
		return { organizations: orgs.length, changes };
	}

	private today(given: string | undefined): string {
		return given && isIsoDate(given) ? given : toIsoDate();
	}

	private async reconcile(organizationId: string, today: string) {
		const result = await this.database.withOrganization(organizationId, (tx) => this.engine.reconcile(tx, organizationId, today, 'job'));
		await this.engine.afterChange(result.paths);
		for (const listingId of result.stalePending) {
			await this.queue.add(LISTING_PREPARE_JOB, { organizationId, listingId } satisfies ListingPrepareJobData);
		}
		return { suspended: result.suspended, archived: result.archived, purged: result.paths.length };
	}
}

/** Réveil du worker (pg_notify) et changements d’interrupteurs (Redis) : la file durable dit ce qu’il y a à faire. */
@Injectable()
export class ListingsWatcher implements OnApplicationBootstrap, OnApplicationShutdown {
	private client: pg.Client | null = null;
	private subscriber: Redis | null = null;
	private stopped = false;

	constructor(
		@Inject(APP_CONFIG) private readonly config: AppConfig,
		@InjectQueue(LISTINGS_QUEUE) private readonly queue: Queue,
		private readonly engine: ListingsEngine,
		private readonly logger: PinoLogger
	) {
		logger.setContext(ListingsWatcher.name);
	}

	async onApplicationBootstrap(): Promise<void> {
		await this.listen();
		this.subscriber = new Redis(this.config.REDIS_URL, {
			connectionName: 'ziga-listings-features',
			lazyConnect: true,
			maxRetriesPerRequest: 1
		});
		this.subscriber.on('error', () => undefined);
		this.subscriber.on('message', () => {
			// Interrupteur changé : les copies locales sont oubliées par le module features ; le cache de la vitrine change
			// de version (formulaire de contact, vitrine fermée), et une passe suit un instant après.
			void this.engine.bumpVersion();
			void this.queue.add(LISTINGS_SWEEP_JOB, {} satisfies ListingsSweepJobData, { delay: 1_000 }).catch(() => undefined);
		});
		try {
			await this.subscriber.connect();
			await this.subscriber.subscribe(FEATURES_CHANNEL);
		} catch (error) {
			this.logger.warn({ err: error }, 'Abonnement aux interrupteurs impossible : passe périodique seulement');
		}
	}

	private async listen(): Promise<void> {
		if (this.stopped) return;
		const client = new pg.Client({ connectionString: this.config.DATABASE_URL, application_name: 'ziga-listings-watcher' });
		client.on('notification', (n) => {
			if (n.channel !== LISTINGS_CHANNEL || !n.payload || !isUuid(n.payload)) return;
			// Réveil seulement : la file durable dit ce qu'il y a à faire.
			void addDrain(this.queue).catch((error: unknown) => this.logger.warn({ err: error }, 'Vidage de la file non programmé'));
		});
		client.on('error', (error) => {
			this.logger.warn({ err: error }, 'Écoute des annonces interrompue : reprise');
			void client.end().catch(() => undefined);
			if (this.client === client) this.client = null;
			setTimeout(() => void this.listen().catch(() => undefined), 2_000).unref();
		});
		try {
			await client.connect();
			await client.query(`LISTEN ${LISTINGS_CHANNEL}`);
			this.client = client;
		} catch (error) {
			this.logger.warn({ err: error }, 'Écoute des annonces impossible : nouvel essai');
			await client.end().catch(() => undefined);
			setTimeout(() => void this.listen().catch(() => undefined), 5_000).unref();
		}
	}

	async onApplicationShutdown(): Promise<void> {
		this.stopped = true;
		await this.client?.end().catch(() => undefined);
		this.subscriber?.disconnect();
	}
}

/** Worker seulement (lot 12). */
@Module({ imports: [ListingsModule], providers: [ListingsProcessor, ListingsWatcher] })
export class ListingsWorkerModule {}
