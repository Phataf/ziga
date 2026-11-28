<script lang="ts">
	import { resolve } from '$app/paths';
	/** Page publique d'une agence : présentation, badge « Agence vérifiée », annonces en cours. */
	import { BadgeCheck, Phone } from '@lucide/svelte';
	import { formatPhone } from '@ziga/shared/phone';
	import ListingCard from '#lib/components/showcase/ListingCard.svelte';
	import { fr } from '#lib/i18n/fr.ts';
	import { mediaUrl } from '#lib/showcase/view.ts';

	let { data } = $props();
	const t = fr.showcase;
	const org = $derived(data.agency.organization);
	const listings = $derived(data.agency.listings);
</script>

<svelte:head>
	<title>{fr.app.pageTitle(org.displayName ?? '')}</title>
	{#if org.presentation}<meta name="description" content={org.presentation.slice(0, 160)} />{/if}
	<link rel="canonical" href={resolve('/(public)/agence/[slug]', { slug: org.publicSlug ?? '' })} />
</svelte:head>

<main class="mx-auto max-w-7xl space-y-8 px-4 pt-6 pb-12 md:px-6 md:pt-10" data-testid="agence">
	<header class="flex flex-wrap items-center gap-4">
		{#if org.logo}<img
				src={mediaUrl(data.apiBase, org.logo)}
				alt=""
				width="64"
				height="64"
				class="size-16 rounded-xl border object-contain"
			/>{/if}
		<div class="min-w-0 space-y-1">
			<h1 class="font-display text-3xl break-words md:text-4xl">{org.displayName}</h1>
			{#if org.verified}<p class="flex items-center gap-1 text-primary" data-testid="agence-verifiee">
					<BadgeCheck class="size-5" aria-hidden="true" />{t.verified}
				</p>{/if}
			{#if org.phone}
				<a href="tel:{org.phone}" class="inline-flex min-h-11 items-center gap-2 font-medium tabular-nums"
					><Phone class="size-5" aria-hidden="true" />{formatPhone(org.phone)}</a
				>
			{/if}
		</div>
	</header>
	{#if org.presentation}<p class="max-w-3xl break-words whitespace-pre-line">{org.presentation}</p>{/if}
	<section aria-labelledby="titre-annonces" class="space-y-4">
		<h2 id="titre-annonces" class="font-display text-2xl">{t.agencyListings}</h2>
		{#if listings.items.length}
			<ul class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="liste-annonces">
				{#each listings.items as card, i (card.reference)}<li><ListingCard {card} apiBase={data.apiBase} eager={i === 0} /></li>{/each}
			</ul>
			<!-- eslint-disable svelte/no-navigation-without-resolve -- page suivante : resolve() suivi du curseur -->
			{#if listings.next}<a
					href={`${resolve('/(public)/agence/[slug]', { slug: org.publicSlug ?? '' })}?apres=${listings.next}`}
					rel="next"
					class="inline-flex min-h-11 items-center rounded-lg border-2 border-input px-4 font-semibold">{t.more}</a
				>{/if}
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{:else}
			<p class="rounded-xl border p-4 text-muted-foreground">{t.agencyEmpty}</p>
		{/if}
	</section>
</main>
