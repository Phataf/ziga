<script lang="ts">
	/** Politique de confidentialité provisoire (lot 12 bis, réponse 8), relue par le porteur puis par le juriste. */
	import { fr } from '#lib/i18n/fr.ts';
	const t = fr.privacy;
</script>

<svelte:head>
	<title>{fr.app.pageTitle(t.title)}</title>
	<meta name="description" content={t.metaDescription} />
</svelte:head>

<main class="mx-auto max-w-3xl space-y-6 px-4 pt-6 pb-12 md:px-6 md:pt-10" data-testid="confidentialite">
	<h1 class="font-display text-3xl md:text-4xl">{t.title}</h1>
	<p class="w-fit rounded-full bg-laterite-soft px-4 py-1 font-semibold text-laterite" data-testid="version-provisoire">{t.provisional}</p>
	<p class="text-base">{t.intro}</p>
	{#each t.sections as section (section.title)}
		<section class="space-y-2">
			<h2 class="text-xl font-semibold">{section.title}</h2>
			<ul class="list-disc space-y-2 pl-6 text-base">
				{#each section.items as item (item)}<li>{item}</li>{/each}
			</ul>
		</section>
	{/each}
	<section class="space-y-2">
		<h2 class="text-xl font-semibold">{t.contactTitle}</h2>
		<p class="text-base">{t.contact}</p>
	</section>
</main>
