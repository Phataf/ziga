/** Plan du site (lot 12) : accueil, Louer, Acheter, chaque annonce en ligne et chaque page d'agence. */
import type { RequestHandler } from './$types';
import { SHOWCASE_CACHE_CONTROL } from '@ziga/shared/listings';
import { showcaseApi } from '#lib/showcase/api.server.ts';

const escape = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const GET: RequestHandler = async (event) => {
	const r = await showcaseApi<{ listings: { segment: string; updatedAt: string }[]; agencies: string[] }>(event, '/sitemap');
	const origin = event.url.origin;
	const urls = [
		{ loc: `${origin}/`, lastmod: null as string | null },
		{ loc: `${origin}/louer`, lastmod: null },
		{ loc: `${origin}/acheter`, lastmod: null },
		...(r.body?.listings ?? []).map((l) => ({ loc: `${origin}/annonce/${l.segment}`, lastmod: l.updatedAt.slice(0, 10) })),
		...(r.body?.agencies ?? []).map((slug) => ({ loc: `${origin}/agence/${slug}`, lastmod: null }))
	];
	const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
		.map((u) => `  <url><loc>${escape(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`)
		.join('\n')}\n</urlset>\n`;
	return new Response(body, {
		headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': SHOWCASE_CACHE_CONTROL.sitemap }
	});
};
