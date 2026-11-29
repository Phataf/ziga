/**
 * Abonnement aux notifications du navigateur (lot 12 bis), appelé par le petit script de la page personnelle : le serveur
 * web transmet à l'API, avec la clé interne et l'adresse du visiteur. Rien d'autre ne passe par ici.
 */
import { error, json, type RequestHandler } from '@sveltejs/kit';
import { isSearchToken, searchApi } from '#lib/showcase/search.server.ts';

async function forward(event: Parameters<RequestHandler>[0], method: 'POST' | 'DELETE') {
	if (!isSearchToken(event.params.token ?? '')) error(404);
	const body = (await event.request.json().catch(() => null)) as unknown;
	const r = await searchApi<unknown>(event, `/t/${event.params.token}/push`, { method, body });
	return r.status === 204 ? new Response(null, { status: 204 }) : json(r.body, { status: r.status });
}

export const POST: RequestHandler = (event) => forward(event, 'POST');
export const DELETE: RequestHandler = (event) => forward(event, 'DELETE');
