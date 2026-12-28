<script lang="ts">
	/**
	 * « Écouter » : lit à voix haute une phrase simple de l'écran, avec une voix installée sur l'appareil (jamais un service
	 * distant, voir `voice/speech.ts`). Absent si l'appareil n'a pas de voix française.
	 */
	import { onMount } from 'svelte';
	import { Square, Volume2 } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { speech } from '#lib/voice/speech.svelte.ts';

	let { text, class: className = '' }: { text: string; class?: string } = $props();
	const active = $derived(speech.current === text);
	onMount(() => {
		const unwatch = speech.watch();
		return () => {
			unwatch();
			speech.stop();
		};
	});
</script>

{#if speech.available}
	<Button variant="secondary" class={className} onclick={() => speech.toggle(text)} aria-pressed={active} data-testid="ecouter">
		{#if active}<Square class="size-5" aria-hidden="true" />{fr.ui.stopListening}{:else}<Volume2 class="size-5" aria-hidden="true" />{fr.ui
				.listen}{/if}
	</Button>
{/if}
