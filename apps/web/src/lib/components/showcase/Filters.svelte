<script lang="ts">
	import { resolve } from '$app/paths';
	/**
	 * Filtres de la recherche : un seul formulaire (GET), sans JavaScript. Téléphone et tablette : repliés derrière le
	 * bouton « Filtres » (case à cocher et son libellé, `peer-checked`) ; ordinateur : toujours visibles, en colonne à
	 * gauche (docs/UX.md §3, exception de la vitrine sans JavaScript : un seul arbre, mis en page par CSS).
	 */
	import { SlidersHorizontal } from '@lucide/svelte';
	import { UNIT_TYPES, PROPERTY_TYPES } from '@ziga/shared/properties';
	import type { ListingOperation, ShowcaseFilters } from '@ziga/shared/listings';
	import { fr } from '#lib/i18n/fr.ts';

	let {
		operation,
		filters,
		places
	}: {
		operation: ListingOperation;
		filters: ShowcaseFilters;
		places: { communes: { id: string; name: string }[]; neighborhoods: { id: string; communeId: string; name: string }[] };
	} = $props();
	const t = fr.showcase;
	const action = $derived(operation === 'rent' ? resolve('/(public)/louer') : resolve('/(public)/acheter'));
	const types = $derived(
		operation === 'rent'
			? UNIT_TYPES.filter((ty) => ty !== 'other').map((ty) => ({ id: ty, label: fr.properties.unitTypes[ty] }))
			: PROPERTY_TYPES.map((ty) => ({ id: ty, label: fr.properties.types[ty] }))
	);
	const neighborhoods = $derived(places.neighborhoods.filter((n) => !filters.communeId || n.communeId === filters.communeId));
	const field = 'mt-1 block min-h-11 w-full rounded-lg border-2 border-input bg-card px-3 text-base';
</script>

<div class="rounded-xl border bg-card xl:sticky xl:top-24 xl:border-0 xl:bg-transparent" data-testid="filtres">
	<input type="checkbox" id="filtres-ouverts" class="peer sr-only xl:hidden" />
	<label
		for="filtres-ouverts"
		class="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 font-semibold peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 xl:hidden"
	>
		<SlidersHorizontal class="size-5" aria-hidden="true" />{t.filters}
	</label>
	<form
		method="GET"
		{action}
		class="hidden space-y-4 p-4 peer-checked:block xl:block xl:p-0"
		aria-label={t.filters}
		data-testid="formulaire-filtres"
	>
		<label class="block font-medium">
			{t.commune}
			<select name="commune" class={field}>
				<option value="">{t.communeAll}</option>
				{#each places.communes as c (c.id)}<option value={c.id} selected={filters.communeId === c.id}>{c.name}</option>{/each}
			</select>
		</label>
		<label class="block font-medium">
			{t.neighborhood}
			<select name="quartier" class={field}>
				<option value="">{t.neighborhoodAll}</option>
				{#each neighborhoods as n (n.id)}<option value={n.id} selected={filters.neighborhoodId === n.id}>{n.name}</option>{/each}
			</select>
		</label>
		<label class="block font-medium">
			{t.type}
			<select name="type" class={field}>
				<option value="">{t.typeAll}</option>
				{#each types as ty (ty.id)}<option value={ty.id} selected={filters.type === ty.id}>{ty.label}</option>{/each}
			</select>
		</label>
		<label class="block font-medium">
			{t.budget}
			<input
				name="budget"
				inputmode="numeric"
				pattern="[0-9  ]*"
				placeholder={t.budgetPlaceholder}
				value={filters.budgetMax ?? ''}
				class={field}
			/>
		</label>
		<label class="block font-medium">
			{t.bedroomsMin}
			<select name="chambres" class={field}>
				<option value="">{t.bedroomsAny}</option>
				{#each [1, 2, 3, 4, 5] as n (n)}<option value={n} selected={filters.bedroomsMin === n}>{n}+</option>{/each}
			</select>
		</label>
		{#if operation === 'rent'}
			<label class="flex min-h-11 items-center gap-3 font-medium">
				<input
					type="checkbox"
					name="meuble"
					value="1"
					checked={filters.furnished === true}
					class="size-5 accent-[var(--color-primary)]"
				/>{t.furnished}
			</label>
		{/if}
		<div class="flex flex-wrap gap-2">
			<button type="submit" class="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground"
				>{t.filtersApply}</button
			>
			<a
				href={resolve(operation === 'rent' ? '/(public)/louer' : '/(public)/acheter')}
				class="inline-flex min-h-11 items-center rounded-lg px-4 font-semibold text-primary underline-offset-4 hover:underline"
				>{t.filtersReset}</a
			>
		</div>
	</form>
</div>
