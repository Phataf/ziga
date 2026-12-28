<script lang="ts">
	/**
	 * Filtres d'une liste. Téléphone : repliés derrière un bouton « Filtres » (avec le nombre de filtres actifs), pour que la
	 * liste soit visible tout de suite. Tablette et ordinateur : toujours affichés.
	 */
	import type { Snippet } from 'svelte';
	import { ChevronDown, SlidersHorizontal } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { device } from '#lib/device.svelte.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { cn } from '#lib/utils.ts';

	let { active, children }: { active: number; children: Snippet } = $props();
	const id = $props.id();
	let open = $state(false);
	const shown = $derived(!device.isPhone || open);
</script>

{#if device.isPhone}
	<Button
		variant="outline"
		class="w-full justify-start"
		aria-expanded={open}
		aria-controls="filtres-{id}"
		onclick={() => (open = !open)}
		data-testid="bouton-filtres"
	>
		<SlidersHorizontal class="size-5" aria-hidden="true" />{active ? fr.ui.filtersActive(active) : fr.ui.filters}
		<ChevronDown class={cn('ml-auto size-5 transition-transform duration-150', open && 'rotate-180')} aria-hidden="true" />
	</Button>
{/if}
<div id="filtres-{id}" class="empty:hidden">
	{#if shown}{@render children()}{/if}
</div>
