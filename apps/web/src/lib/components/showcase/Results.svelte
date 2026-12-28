<script lang="ts">
	import SearchRequestCta from './SearchRequestCta.svelte';
	import { resolve } from '$app/paths';
	import { SearchX } from '@lucide/svelte';
	import EmptyState from '#lib/components/ui/empty/EmptyState.svelte';
	/**
	 * Résultats de la vitrine (Louer, Acheter) : filtres à gauche sur ordinateur, repliés sur téléphone et tablette ;
	 * cartes en une colonne, deux sur tablette, trois sur ordinateur ; page suivante par curseur (lien, sans JavaScript).
	 */
	import type { ListingOperation, ShowcaseFilters, ShowcasePageView } from '@ziga/shared/listings';
	import { fr } from '#lib/i18n/fr.ts';
	import type { Places } from '#lib/showcase/results.server.ts';
	import Filters from './Filters.svelte';
	import ListingCard from './ListingCard.svelte';

	let {
		operation,
		filters,
		results,
		places,
		nextQuery,
		apiBase,
		limited
	}: {
		operation: ListingOperation;
		filters: ShowcaseFilters;
		results: ShowcasePageView;
		places: Places;
		nextQuery: string | null;
		apiBase: string;
		limited: boolean;
	} = $props();
	const t = fr.showcase;
	const title = $derived(operation === 'rent' ? t.rentTitle : t.saleTitle);
</script>

<svelte:head>
	<title>{fr.app.pageTitle(title)}</title>
	<meta name="description" content="{title} à Ouagadougou et Saaba. {fr.showcase.homeLead}" />
	{#if !Object.keys(filters).length}<link
			rel="canonical"
			href={resolve(operation === 'rent' ? '/(public)/louer' : '/(public)/acheter')}
		/>{:else}<meta name="robots" content="noindex, follow" />{/if}
</svelte:head>

<main class="mx-auto max-w-7xl px-4 pt-4 pb-10 md:px-6 md:pt-8" data-testid="resultats">
	<h1 class="font-display text-3xl md:text-4xl">{title}</h1>
	<p class="mt-1 text-base text-muted-foreground" aria-live="polite">{t.results(results.items.length, !!results.next)}</p>
	<div class="mt-4 space-y-4 xl:grid xl:grid-cols-[16rem_minmax(0,1fr)] xl:gap-8 xl:space-y-0">
		<Filters {operation} {filters} {places} />
		<div>
			{#if limited}
				<p class="rounded-xl border p-4" role="alert">{t.formLimited}</p>
			{:else if results.items.length}
				<ul class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="liste-annonces">
					{#each results.items as card, i (card.reference)}
						<li><ListingCard {card} {apiBase} eager={i === 0} /></li>
					{/each}
				</ul>
				{#if nextQuery}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- page suivante : resolve() suivi du curseur -->
					<p class="mt-6">
						<a
							href={`${resolve(operation === 'rent' ? '/(public)/louer' : '/(public)/acheter')}?${nextQuery}`}
							rel="next"
							class="inline-flex min-h-11 items-center rounded-lg border-2 border-input px-4 font-semibold">{t.more}</a
						>
					</p>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{/if}
			{:else if !Object.keys(filters).length}
				<!-- Rubrique vide, sans filtre : un message propre et l'autre rubrique, jamais une page sans issue. -->
				<div class="space-y-2 rounded-xl border p-5" data-testid="rubrique-vide">
					<p class="text-lg font-semibold">{operation === 'sale' ? t.emptySale : t.emptyRent}</p>
					<p class="text-base text-muted-foreground">{operation === 'sale' ? t.emptySaleText : t.emptyRentText}</p>
					<a
						href={resolve(operation === 'sale' ? '/(public)/louer' : '/(public)/acheter')}
						class="inline-flex min-h-11 items-center rounded-lg border-2 border-input px-4 font-semibold"
						>{operation === 'sale' ? t.seeRent : t.seeSale}</a
					>
				</div>
			{:else}
				<EmptyState icon={SearchX} data-testid="aucun-resultat">{t.empty}</EmptyState>
			{/if}
			<!-- Après les annonces : utile à qui n'a pas trouvé, sans retarder les autres. -->
			{#if places.searchAlerts}<div class="mt-8"><SearchRequestCta {operation} /></div>{/if}
		</div>
	</div>
</main>
