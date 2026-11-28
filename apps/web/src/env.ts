/**
 * Variables d'environnement de l'interface (SvelteKit 3, `defineEnvVars`).
 * PUBLIC_API_URL est lue au démarrage du serveur (pas figée au build) : la même image sert la préproduction
 * et la production (D28).
 */
import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_API_URL: {
		public: true,
		description: 'Adresse publique de l’API, sans barre finale (ex. https://api.ziga.com).',
		schema: (value) => {
			const url = (value || 'http://localhost:3000').replace(/\/+$/, '');
			if (!/^https?:\/\/[^/]+/.test(url)) throw new Error('PUBLIC_API_URL doit être une adresse http(s).');
			return url;
		}
	},
	/**
	 * Lot 12 : modèle d'adresse des tuiles de la carte du quartier (`{z}`, `{x}`, `{y}`). Développement : les tuiles
	 * d'OpenStreetMap (faible trafic) ; production : nos tuiles pré-rendues, sur notre stockage derrière le CDN (lot 13),
	 * jamais `tile.openstreetmap.org`.
	 */
	PUBLIC_MAP_TILES_URL: {
		public: true,
		description: 'Modèle des tuiles de la carte, par exemple https://tuiles.ziga.com/{z}/{x}/{y}.png.',
		schema: (value) => {
			const url = value || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
			if (!/^https?:\/\/.+\{z\}.*\{x\}.*\{y\}/.test(url)) throw new Error('PUBLIC_MAP_TILES_URL : adresse avec {z}, {x} et {y} attendue.');
			return url;
		}
	},
	/**
	 * Lot 12 : clé que le serveur web joint à ses appels de l'API publique de la vitrine pour transmettre l'adresse IP du
	 * visiteur (limites de débit) ; la même que SHOWCASE_INTERNAL_KEY de l'API. Vide : l'API ne compte que l'adresse de la
	 * connexion (développement).
	 */
	SHOWCASE_INTERNAL_KEY: {
		description: 'Clé interne partagée avec l’API pour transmettre l’adresse IP du visiteur.',
		schema: (value) => value || ''
	}
});
