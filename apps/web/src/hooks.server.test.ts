/**
 * Lot 12 bis : le jeton du lien personnel `/d/<jeton>` est une clé d'accès. Les pages des demandes envoient
 * `Referrer-Policy: strict-origin` (l'origine seulement, jamais le chemin ; l'en-tête `Origin` attendu par la protection
 * de SvelteKit reste) ; le journal des erreurs du serveur web ne contient jamais le jeton.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handle, handleError } from './hooks.server.ts';

const TOKEN = 'AbCdEfGhIjKlMnOp';

function call(path: string, method = 'GET') {
	const url = new URL(`http://localhost${path}`);
	return handle({
		event: { url, request: new Request(url, { method }) } as never,
		resolve: async () => new Response('ok', { status: 200 })
	});
}

afterEach(() => vi.restoreAllMocks());

describe('en-tête Referrer-Policy', () => {
	it('pages /d/ et /demande : strict-origin, en lecture comme à l’envoi d’un formulaire', async () => {
		for (const path of [`/d/${TOKEN}`, `/d/${TOKEN}/stop`, `/d/${TOKEN}/oui`, '/demande', '/demande/code/0193', '/demande/retrouver']) {
			expect((await call(path)).headers.get('referrer-policy'), path).toBe('strict-origin');
			expect((await call(path, 'POST')).headers.get('referrer-policy'), path).toBe('strict-origin');
		}
		expect((await call('/louer')).headers.get('referrer-policy')).toBeNull();
	});
});

describe('journal des erreurs du serveur web', () => {
	it('le jeton n’y figure jamais', async () => {
		const logged: string[] = [];
		vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')));
		const url = new URL(`http://localhost/d/${TOKEN}`);
		await handleError({
			error: new Error(`Échec de ${url.href}`),
			event: { url, request: new Request(url) } as never,
			status: 500,
			message: 'Internal Error'
		});
		expect(logged.join('\n')).toContain('/d/***');
		expect(logged.join('\n')).not.toContain(TOKEN);
	});
});
