// Types de l'application (https://svelte.dev/docs/kit/types#app.d.ts).
declare global {
	/** Vrai seulement dans une version construite avec PUBLIC_E2E=1 (tests de bout en bout, vite.config.ts). */
	const __ZIGA_E2E__: boolean;

	namespace App {
		interface Error {
			code?: string;
			/** Lot 12 : annonce qui n'est plus en ligne (410), avec de quoi rebondir. */
			gone?: import('@ziga/shared/listings').ShowcaseGoneView;
		}
		/** État de navigation : « enregistré », pour le message de la page d'arrivée (lot 06). */
		interface PageState {
			saved?: boolean;
			/** Encaissement qui vient d'être enregistré : confirmation en tête de son reçu. */
			recorded?: boolean;
			/** Lot 12 : issue de « Publier une annonce », pour le message de la fiche de l'annonce. */
			listing?: 'saved' | 'publishing' | 'blocked';
		}
	}
}

export {};
