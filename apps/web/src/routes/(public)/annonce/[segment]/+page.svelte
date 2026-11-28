<script lang="ts">
	/**
	 * Annonce publique (lot 12, docs/UX.md §4 et §9) : photos (carrousel sur téléphone, mosaïque ailleurs), prix au
	 * format FCFA, caractéristiques, conditions d'entrée et total à réunir, quartier sur une carte chargée au clic,
	 * « Géré sous mandat par », WhatsApp, Appeler, formulaire de contact. Aperçu soigné quand le lien est partagé sur
	 * WhatsApp : image JPEG dédiée, en adresse absolue. Jamais de donnée privée.
	 */
	import { Bath, BedDouble, Check, FileText, MapPin, Ruler, Sofa } from '@lucide/svelte';
	import { page } from '$app/state';
	import ContactCard from '#lib/components/showcase/ContactCard.svelte';
	import Gallery from '#lib/components/showcase/Gallery.svelte';
	import NeighborhoodMap from '#lib/components/showcase/NeighborhoodMap.svelte';
	import { fr } from '#lib/i18n/fr.ts';
	import {
		availabilityLabel,
		mediaUrl,
		moveInLines,
		moveInSummary,
		ogDescription,
		placeLabel,
		priceLabel,
		typeLabel
	} from '#lib/showcase/view.ts';

	let { data, form } = $props();
	const t = fr.showcase;
	const l = $derived(data.listing);
	const url = $derived(`${page.url.origin}/annonce/${l.segment}`);
	const description = $derived(ogDescription(l));
	const availability = $derived(availabilityLabel(l));
	const ogImage = $derived(l.ogImage ? mediaUrl(data.apiBase, l.ogImage) : null);
	const moveIn = $derived(l.moveIn ? moveInSummary(l.moveIn) : null);
	const features = $derived(
		[
			{ icon: Sofa, text: typeLabel(l) },
			l.bedrooms ? { icon: BedDouble, text: t.bedrooms(l.bedrooms) } : null,
			l.livingRooms ? { icon: Sofa, text: t.livingRooms(l.livingRooms) } : null,
			l.bathrooms ? { icon: Bath, text: t.bathrooms(l.bathrooms) } : null,
			l.surfaceM2 ? { icon: Ruler, text: t.surface(l.surfaceM2) } : null,
			l.landAreaM2 ? { icon: Ruler, text: t.landArea(l.landAreaM2) } : null,
			l.furnished ? { icon: Check, text: t.furnishedYes } : null
		].filter((f) => f !== null)
	);
</script>

<svelte:head>
	<title>{l.title} — {priceLabel(l)} — Ziga</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={url} />
	<link rel="preload" href="/fonts/source-serif-4-latin-600.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Ziga" />
	<meta property="og:locale" content="fr_FR" />
	<meta property="og:url" content={url} />
	<meta property="og:title" content="{l.title} — {priceLabel(l)}" />
	<meta property="og:description" content={description} />
	{#if ogImage}
		<meta property="og:image" content={ogImage} />
		<meta property="og:image:secure_url" content={ogImage} />
		<meta property="og:image:type" content="image/jpeg" />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta property="og:image:alt" content={l.title} />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:image" content={ogImage} />
	{/if}
</svelte:head>

<main class="mx-auto max-w-7xl pb-28 md:px-6 md:pt-6 md:pb-12" data-testid="annonce" data-reference={l.reference}>
	<Gallery photos={l.photos} apiBase={data.apiBase} title={l.title} />

	<div class="md:mt-6 md:grid md:grid-cols-[minmax(0,1fr)_22rem] md:items-start md:gap-8">
		<div class="space-y-6 p-4 md:p-0">
			<header class="space-y-2">
				<p class="text-3xl font-bold text-primary tabular-nums" data-testid="prix">{priceLabel(l)}</p>
				<h1 class="font-display text-2xl leading-tight break-words md:text-4xl">{l.title}</h1>
				<p class="flex items-center gap-1 text-muted-foreground"><MapPin class="size-5 shrink-0" aria-hidden="true" />{placeLabel(l)}</p>
				<div class="flex flex-wrap gap-2">
					{#if availability}<span class="rounded-full bg-laterite-soft px-3 py-1 text-laterite" data-testid="disponibilite"
							>{availability}</span
						>{/if}
					<span class="rounded-full bg-muted px-3 py-1 text-muted-foreground">{t.reference(l.reference)}</span>
				</div>
				{#if l.operation === 'sale' && l.saleOccupied}<p class="text-base text-muted-foreground">{t.saleOccupiedHint}</p>{/if}
			</header>

			<section aria-labelledby="titre-carac">
				<h2 id="titre-carac" class="mb-2 text-lg font-semibold">{t.features}</h2>
				<ul class="grid grid-cols-2 gap-2 md:grid-cols-3">
					{#each features as f (f.text)}
						<li class="flex items-center gap-2 rounded-lg border p-3">
							<f.icon class="size-5 shrink-0 text-primary" aria-hidden="true" />{f.text}
						</li>
					{/each}
				</ul>
			</section>

			{#if l.operation === 'rent'}
				<section aria-labelledby="titre-entree" class="space-y-2 rounded-2xl border bg-card p-4" data-testid="conditions-entree">
					<h2 id="titre-entree" class="text-lg font-semibold">{t.moveInTitle}</h2>
					<dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-base">
						{#each moveInLines(l) as line (line.label)}
							<dt class="text-muted-foreground">{line.label}</dt>
							<dd class="text-right font-medium tabular-nums">{line.value}</dd>
						{/each}
						{#if moveIn}
							<dt class="border-t pt-2 font-semibold">{t.moveInTotal}{moveIn.detail ? `, ${moveIn.detail}` : ''}</dt>
							<dd class="border-t pt-2 text-right text-xl font-bold tabular-nums" data-testid="total-entree">{moveIn.total}</dd>
						{/if}
					</dl>
					{#if moveIn}<p class="text-base text-muted-foreground">{t.moveInNote}</p>{/if}
				</section>
			{/if}

			{#if l.amenities.length}
				<section aria-labelledby="titre-equip">
					<h2 id="titre-equip" class="mb-2 text-lg font-semibold">{t.amenities}</h2>
					<ul class="grid grid-cols-1 gap-1 md:grid-cols-2">
						{#each l.amenities as a (a)}
							<li class="flex items-center gap-2">
								<Check class="size-5 text-primary" aria-hidden="true" />{fr.properties.amenityLabels[
									a as keyof typeof fr.properties.amenityLabels
								] ?? a}
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if l.description}
				<section aria-labelledby="titre-desc">
					<h2 id="titre-desc" class="mb-2 text-lg font-semibold">{t.description}</h2>
					<p class="break-words whitespace-pre-line">{l.description}</p>
				</section>
			{/if}

			{#if l.operation === 'sale' && l.declaredLandDocuments.length}
				<section aria-labelledby="titre-docs" class="space-y-1">
					<h2 id="titre-docs" class="text-lg font-semibold">{t.declaredDocuments}</h2>
					<ul>
						{#each l.declaredLandDocuments as d (d)}
							<li class="flex items-center gap-2">
								<FileText class="size-5 text-primary" aria-hidden="true" />{fr.properties.landDocuments[
									d as keyof typeof fr.properties.landDocuments
								] ?? d}
							</li>
						{/each}
					</ul>
					<p class="text-base text-muted-foreground">{t.declaredDocumentsNote}</p>
				</section>
			{/if}

			<NeighborhoodMap point={l.point} />
		</div>

		<div class="px-4 md:px-0">
			<ContactCard listing={l} pageUrl={url} result={form ?? null} />
		</div>
	</div>
</main>
