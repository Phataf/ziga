<script lang="ts">
	import { resolve } from '$app/paths';
	/** « Je cherche un logement » (lot 12 bis) : entrée de la demande de recherche, sur l'accueil et les résultats. */
	import { BellRing } from '@lucide/svelte';
	import type { ListingOperation } from '@ziga/shared/listings';
	import { fr } from '#lib/i18n/fr.ts';

	let { operation = 'rent' }: { operation?: ListingOperation } = $props();
	const t = fr.searchRequest;
</script>

<aside class="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="demande-cta">
	<p class="text-base">{t.ctaHint}</p>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve() suivi du type de recherche -->
	<a
		href={operation === 'sale' ? `${resolve('/(public)/demande')}?type=acheter` : resolve('/(public)/demande')}
		class="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-primary-foreground"
		><BellRing class="size-5" aria-hidden="true" />{operation === 'sale' ? t.ctaSale : t.cta}</a
	>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</aside>
