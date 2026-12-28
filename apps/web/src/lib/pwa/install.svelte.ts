/** Installation de l'application : la proposition du navigateur (Chrome, Edge, Android), gardée jusqu'à un appui. */
interface InstallPromptEvent extends Event {
	prompt(): Promise<void>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

class Install {
	#event = $state.raw<InstallPromptEvent | null>(null);
	available = $derived(this.#event !== null);

	constructor() {
		if (typeof window === 'undefined') return;
		window.addEventListener('beforeinstallprompt', (event) => {
			event.preventDefault();
			this.#event = event as InstallPromptEvent;
		});
		window.addEventListener('appinstalled', () => (this.#event = null));
	}

	async ask(): Promise<void> {
		const event = this.#event;
		if (!event) return;
		await event.prompt();
		await event.userChoice;
		this.#event = null;
	}
}

export const install = new Install();
