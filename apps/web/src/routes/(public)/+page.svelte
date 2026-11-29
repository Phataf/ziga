<script lang="ts">
	import { resolve } from '$app/paths';
	/** Accueil de la vitrine : rubriques Louer et Acheter, dernières annonces (docs/UX.md §9). */
	import { KeyRound, House } from '@lucide/svelte';
	import SearchRequestCta from '#lib/components/showcase/SearchRequestCta.svelte';
	import ListingCard from '#lib/components/showcase/ListingCard.svelte';
	import { fr } from '#lib/i18n/fr.ts';

	let { data } = $props();
	const t = fr.showcase;
</script>

<svelte:head>
	<title>{fr.app.pageTitle(t.homeTitle)}</title>
	<meta name="description" content={t.homeLead} />
	<link rel="canonical" href={resolve('/(public)')} />
</svelte:head>

<main class="mx-auto max-w-7xl space-y-10 px-4 pt-6 pb-12 md:px-6 md:pt-10" data-testid="vitrine">
	<section class="space-y-4">
		<h1 class="font-display text-3xl leading-tight md:text-5xl">{t.homeTitle}</h1>
		<p class="max-w-2xl text-lg text-muted-foreground">{t.homeLead}</p>
		<div class="flex flex-wrap gap-3">
			<a
				href={resolve('/(public)/louer')}
				class="inline-flex min-h-14 items-center gap-2 rounded-lg bg-primary px-6 text-lg font-semibold text-primary-foreground"
				><KeyRound class="size-6" aria-hidden="true" />{fr.nav.rent}</a
			>
			<a
				href={resolve('/(public)/acheter')}
				class="inline-flex min-h-14 items-center gap-2 rounded-lg border-2 border-input bg-card px-6 text-lg font-semibold"
				><House class="size-6" aria-hidden="true" />{fr.nav.buy}</a
			>
		</div>
	</section>

	{#if data.searchAlerts}<SearchRequestCta />{/if}

	<section aria-labelledby="titre-location" class="space-y-4">
		<h2 id="titre-location" class="font-display text-2xl md:text-3xl">{t.latestRent}</h2>
		{#if data.rent.length}
			<ul class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
				{#each data.rent as card, i (card.reference)}<li><ListingCard {card} apiBase={data.apiBase} eager={i === 0} /></li>{/each}
			</ul>
			<a
				href={resolve('/(public)/louer')}
				class="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline">{t.seeAllRent}</a
			>
		{:else}
			<p class="rounded-xl border p-4 text-muted-foreground">{t.emptyHome}</p>
		{/if}
	</section>

	{#if data.sale.length}
		<section aria-labelledby="titre-vente" class="space-y-4">
			<h2 id="titre-vente" class="font-display text-2xl md:text-3xl">{t.latestSale}</h2>
			<ul class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
				{#each data.sale as card (card.reference)}<li><ListingCard {card} apiBase={data.apiBase} /></li>{/each}
			</ul>
			<a
				href={resolve('/(public)/acheter')}
				class="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline">{t.seeAllSale}</a
			>
		</section>
	{/if}
</main>
