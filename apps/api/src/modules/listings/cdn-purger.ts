/**
 * Purge du CDN (lot 12) : chaque modification ou retrait d'une annonce purge les pages publiques qui la montrent
 * (packages/shared, `purgePaths`). Toujours derrière cette interface (CLAUDE.md §4) : `console` (journal) en
 * développement, `memory` pour les tests ; l'implémentation Cloudflare vient au lot 13, avec la configuration du CDN.
 */
import type { PinoLogger } from 'nestjs-pino';
import type { AppConfig } from '../../config/env.js';

export interface CdnPurger {
	readonly driver: 'console' | 'memory';
	/** Adresses absolues des pages à purger ; une erreur est retentée par la tâche de purge. */
	purge(urls: readonly string[]): Promise<void>;
}

export const CDN_PURGER = Symbol('CDN_PURGER');

export class ConsoleCdnPurger implements CdnPurger {
	readonly driver = 'console';
	constructor(private readonly logger: PinoLogger) {}
	async purge(urls: readonly string[]): Promise<void> {
		this.logger.info({ urls }, 'Purge du CDN (console)');
	}
}

/** Tests : garde chaque purge demandée, dans l'ordre. */
export class MemoryCdnPurger implements CdnPurger {
	readonly driver = 'memory';
	readonly purged: string[][] = [];
	async purge(urls: readonly string[]): Promise<void> {
		this.purged.push([...urls]);
	}
	/** Toutes les adresses purgées, à plat. */
	all(): string[] {
		return this.purged.flat();
	}
}

export function createCdnPurger(config: AppConfig, logger: PinoLogger): CdnPurger {
	return config.CDN_PURGER === 'memory' ? new MemoryCdnPurger() : new ConsoleCdnPurger(logger);
}
