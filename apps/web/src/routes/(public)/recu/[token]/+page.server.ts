import type { PageServerLoad } from './$types';

/** Données lues par le navigateur : JavaScript nécessaire (la vitrine n'en a pas par défaut, lot 12). */
export const csr = true;

/**
 * Reçu partagé (lien WhatsApp ou SMS, lot 09) : jamais indexée, jamais mise en cache (aucun cache Cloudflare),
 * sans adresse de provenance transmise. Les données sont lues par le navigateur, pour que la limite de débit de l'API
 * compte l'adresse du visiteur.
 */
export const load: PageServerLoad = ({ setHeaders }) => {
	setHeaders({ 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
};
