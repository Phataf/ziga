<script lang="ts">
	/**
	 * Carte du quartier (lot 12, sans bibliothèque) : mosaïque fixe de 3 × 3 tuiles, chargée seulement quand le visiteur
	 * l'ouvre (les images d'un `<details>` fermé ne se chargent pas). Le centre du quartier ou de la commune, et un
	 * cercle ; le point du logement seulement si l'organisation l'a choisi. Jamais le repère du bien.
	 */
	import { Map as MapIcon, MapPin } from '@lucide/svelte';
	import { PUBLIC_MAP_TILES_URL } from '$app/env/public';
	import type { ShowcaseListingView } from '@ziga/shared/listings';
	import { neighborhoodMap, osmLink, tileUrl } from '#lib/showcase/view.ts';
	import { fr } from '#lib/i18n/fr.ts';

	let { point }: { point: ShowcaseListingView['point'] } = $props();
	const t = fr.showcase;
	const map = $derived(neighborhoodMap(point));
</script>

<section aria-labelledby="titre-carte" class="space-y-2">
	<h2 id="titre-carte" class="text-lg font-semibold">{t.mapTitle}</h2>
	<details class="rounded-xl border bg-card" data-testid="carte-quartier">
		<summary class="flex min-h-11 cursor-pointer items-center gap-2 px-4 font-semibold"
			><MapIcon class="size-5" aria-hidden="true" />{t.mapShow}</summary
		>
		<div class="space-y-2 p-3">
			<div class="relative aspect-square w-full overflow-hidden rounded-lg bg-muted">
				{#each map.tiles as tile (`${tile.x}-${tile.y}`)}
					<img
						src={tileUrl(PUBLIC_MAP_TILES_URL, tile)}
						alt=""
						width="256"
						height="256"
						loading="lazy"
						decoding="async"
						class="absolute size-1/3 max-w-none"
						style="left: {tile.left}%; top: {tile.top}%"
					/>
				{/each}
				{#if map.radius}
					<span
						class="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-laterite bg-laterite/20"
						style="left: {map.marker.left}%; top: {map.marker.top}%; width: {map.radius * 2}%; height: {map.radius * 2}%"
						aria-hidden="true"
					></span>
				{:else}
					<MapPin
						class="absolute size-8 -translate-x-1/2 -translate-y-full text-laterite"
						style="left: {map.marker.left}%; top: {map.marker.top}%"
						aria-hidden="true"
					/>
				{/if}
			</div>
			<p class="text-base text-muted-foreground">{point.precision === 'exact' ? t.mapExact : t.mapNeighborhood}</p>
			<p class="flex flex-wrap justify-between gap-2 text-base">
				<!-- eslint-disable svelte/no-navigation-without-resolve -- lien externe (OpenStreetMap) -->
				<a href={osmLink(point, map.zoom)} rel="noopener" target="_blank" class="text-primary underline-offset-4 hover:underline"
					>{t.mapOpen}</a
				>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
				<span class="text-muted-foreground">{t.mapAttribution}</span>
			</p>
		</div>
	</details>
</section>
