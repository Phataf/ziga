<script lang="ts">
	import { resolve } from '$app/paths';
	/**
	 * Erreurs de la vitrine (lot 12) : annonce plus en ligne (410, « Loué » ou « Indisponible », avec un lien vers les
	 * autres annonces de l'organisation et vers la recherche : un lien partagé ne finit jamais sur une page vide) ;
	 * adresse inconnue (404) ; vitrine en maintenance (503).
	 */
	import { page } from '$app/state';
	import { fr } from '#lib/i18n/fr.ts';

	const t = fr.showcase;
	const gone = $derived(page.status === 410 ? (page.error?.gone ?? null) : null);
	const search = $derived(gone?.operation === 'sale' ? ('/(public)/acheter' as const) : ('/(public)/louer' as const));
</script>

<svelte:head>
	<title>{fr.app.pageTitle(page.status === 410 ? t.goneTitle : page.status === 503 ? t.maintenanceTitle : t.notFoundTitle)}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-xl space-y-4 px-4 py-12 text-center md:py-20" data-testid="vitrine-erreur" data-status={page.status}>
	{#if page.status === 410}
		<p class="mx-auto w-fit rounded-full bg-laterite-soft px-4 py-1 font-semibold text-laterite" data-testid="mention-retrait">
			{gone?.label === 'rented' ? t.goneRented : t.goneUnavailable}
		</p>
		<h1 class="font-display text-3xl">{t.goneTitle}</h1>
		<p class="text-muted-foreground">{t.goneText}</p>
		<div class="flex flex-col items-center gap-3">
			{#if gone?.organization.publicSlug && gone.organization.displayName}
				<a
					href={resolve('/(public)/agence/[slug]', { slug: gone.organization.publicSlug })}
					class="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground"
					data-testid="autres-annonces">{t.goneOthers(gone.organization.displayName)}</a
				>
			{/if}
			<a
				href={resolve(search)}
				class="inline-flex min-h-11 items-center rounded-lg border-2 border-input px-4 font-semibold"
				data-testid="rechercher">{t.goneSearch}</a
			>
		</div>
	{:else if page.status === 503}
		<h1 class="font-display text-3xl" data-testid="maintenance">{t.maintenanceTitle}</h1>
		<p class="text-muted-foreground">{t.maintenanceText}</p>
	{:else}
		<h1 class="font-display text-3xl">{page.status === 404 ? t.notFoundTitle : t.formError}</h1>
		<p class="text-muted-foreground">{page.status === 404 ? t.notFoundText : ''}</p>
		<a href={resolve('/(public)/louer')} class="inline-flex min-h-11 items-center rounded-lg border-2 border-input px-4 font-semibold"
			>{t.goneSearch}</a
		>
	{/if}
</main>
