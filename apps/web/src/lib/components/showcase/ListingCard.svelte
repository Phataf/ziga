<script lang="ts">
	import { resolve } from '$app/paths';
	/** Carte d'une annonce dans une liste de la vitrine : photo d'abord, prix, titre, lieu, disponibilité. */
	import { BadgeCheck, MapPin } from '@lucide/svelte';
	import type { ShowcaseCardView } from '@ziga/shared/listings';
	import { availabilityLabel, photoAt, photoSrcset, placeLabel, priceLabel, typeLabel } from '#lib/showcase/view.ts';
	import { fr } from '#lib/i18n/fr.ts';

	let { card, apiBase, eager = false }: { card: ShowcaseCardView; apiBase: string; eager?: boolean } = $props();
	const t = fr.showcase;
	const availability = $derived(availabilityLabel(card));
</script>

<a
	href={resolve('/(public)/annonce/[segment]', { segment: card.segment })}
	class="group block overflow-hidden rounded-xl border bg-card focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
	data-testid="annonce-carte"
	data-reference={card.reference}
>
	<div class="aspect-[3/2] overflow-hidden bg-muted">
		<img
			src={photoAt(apiBase, card.photo.key, 800)}
			srcset={photoSrcset(apiBase, card.photo.key)}
			sizes="(min-width: 1280px) 22rem, (min-width: 768px) 45vw, 100vw"
			width={card.photo.width}
			height={card.photo.height}
			alt={card.title}
			loading={eager ? 'eager' : 'lazy'}
			fetchpriority={eager ? 'high' : 'auto'}
			decoding="async"
			class="size-full object-cover"
		/>
	</div>
	<div class="space-y-1 p-4">
		<p class="text-xl font-bold tabular-nums">{priceLabel(card)}</p>
		<h3 class="font-semibold break-words group-hover:text-primary">{card.title}</h3>
		<p class="flex items-center gap-1 text-base text-muted-foreground">
			<MapPin class="size-4 shrink-0" aria-hidden="true" />{placeLabel(card)} · {typeLabel(card)}
		</p>
		<div class="flex flex-wrap gap-2 pt-1 text-base">
			{#if availability}
				<span class="rounded-full bg-laterite-soft px-3 py-0.5 text-laterite">{availability}</span>
			{/if}
			{#if card.organization.verified}
				<span class="inline-flex items-center gap-1 text-primary"><BadgeCheck class="size-4" aria-hidden="true" />{t.verified}</span>
			{/if}
		</div>
	</div>
</a>
