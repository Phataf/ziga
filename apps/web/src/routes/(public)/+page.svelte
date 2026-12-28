<script lang="ts">
	import { resolve } from '$app/paths';
	/** Accueil de la vitrine : rubriques Louer et Acheter, dernières annonces (docs/UX.md §9). */
	import { CircleUserRound, House, KeyRound } from '@lucide/svelte';
	import SearchRequestCta from '#lib/components/showcase/SearchRequestCta.svelte';
	import ListingCard from '#lib/components/showcase/ListingCard.svelte';
	import EmptyState from '#lib/components/ui/empty/EmptyState.svelte';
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
		<!-- Le choix qui commence tout, en deux grandes tuiles côte à côte, sous le pouce. -->
		<div class="grid grid-cols-2 gap-3 md:max-w-2xl md:gap-4">
			<a
				href={resolve('/(public)/louer')}
				class="flex min-h-36 press flex-col gap-3 rounded-2xl bg-primary p-4 text-primary-foreground md:min-h-44 md:p-6"
			>
				<KeyRound class="size-10 md:size-12" aria-hidden="true" />
				<span
					><span class="block text-2xl font-bold">{fr.nav.rent}</span>
					<span class="block text-base leading-snug">{t.rentHint}</span></span
				>
			</a>
			<a
				href={resolve('/(public)/acheter')}
				class="flex min-h-36 press flex-col gap-3 rounded-2xl bg-laterite-soft p-4 text-laterite md:min-h-44 md:p-6"
			>
				<House class="size-10 md:size-12" aria-hidden="true" />
				<span
					><span class="block text-2xl font-bold">{fr.nav.buy}</span>
					<span class="block text-base leading-snug">{t.buyHint}</span></span
				>
			</a>
		</div>
	</section>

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
			<EmptyState icon={House}>{t.emptyHome}</EmptyState>
		{/if}
	</section>

	{#if data.searchAlerts}<SearchRequestCta />{/if}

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

	<section class="flex flex-col gap-3 border-t pt-8 sm:flex-row sm:items-center sm:justify-between">
		<p class="text-lg font-semibold">{t.mySpaceHint}</p>
		<a
			href={resolve('espace')}
			class="inline-flex min-h-12 press items-center justify-center gap-2 rounded-lg border-2 border-input bg-card px-5 font-semibold"
			data-testid="mon-espace"><CircleUserRound class="size-6" aria-hidden="true" />{t.mySpace}</a
		>
	</section>
</main>
