/**
 * Mémoire de l'appareil pour la pastille « Recherches clients (N) » (lot 12 bis) : les couples (recherche, logement) vus
 * à la dernière ouverture de la liste, par organisation. Partagée entre la liste, qui les marque vus, et la coque, qui
 * compte les nouveautés. Gardée dans le navigateur ; stockage indisponible : la pastille compte tout comme nouveau.
 */
const key = (org: string) => `ziga:recherches-clients-vues:${org}`;

function read(org: string): string[] | null {
	try {
		const raw = localStorage.getItem(key(org));
		return raw ? (JSON.parse(raw) as string[]) : null;
	} catch {
		return null;
	}
}

class ClientSearchSeen {
	#byOrg = $state<Record<string, string[] | null>>({});

	/** Lecture seule (utilisable dans un `$derived`) : la mémoire de l'appareil tant que la liste n'a rien marqué. */
	get(org: string): string[] | null {
		const known = this.#byOrg[org];
		return known === undefined ? read(org) : known;
	}

	acknowledge(org: string, pairs: string[]): void {
		const current = this.get(org);
		if (current && current.length === pairs.length && pairs.every((p) => current.includes(p))) return;
		this.#byOrg[org] = pairs;
		try {
			localStorage.setItem(key(org), JSON.stringify(pairs));
		} catch {
			// Stockage indisponible (navigation privée) : vu pour cette session seulement.
		}
	}
}

export const clientSearchSeen = new ClientSearchSeen();
