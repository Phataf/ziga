/** Lecture à voix haute sur l'appareil (règles : `speech.ts`). Une seule lecture à la fois. */
import { pickVoice } from './speech';

class Speech {
	#voice = $state.raw<SpeechSynthesisVoice | null>(null);
	/** Texte en cours de lecture. */
	current = $state<string | null>(null);
	available = $derived(this.#voice !== null);

	/** Les voix arrivent parfois après le premier appel : on écoute aussi leur arrivée. */
	watch(): () => void {
		if (typeof speechSynthesis === 'undefined') return () => undefined;
		const load = () => (this.#voice = pickVoice(speechSynthesis.getVoices()));
		load();
		speechSynthesis.addEventListener?.('voiceschanged', load);
		return () => speechSynthesis.removeEventListener?.('voiceschanged', load);
	}

	toggle(text: string): void {
		if (this.current === text) return this.stop();
		if (!this.#voice) return;
		speechSynthesis.cancel();
		const utterance = new SpeechSynthesisUtterance(text);
		utterance.voice = this.#voice;
		utterance.lang = this.#voice.lang;
		utterance.rate = 0.9;
		utterance.onend = utterance.onerror = () => {
			if (this.current === text) this.current = null;
		};
		this.current = text;
		speechSynthesis.speak(utterance);
	}

	stop(): void {
		this.current = null;
		if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
	}
}

export const speech = new Speech();
