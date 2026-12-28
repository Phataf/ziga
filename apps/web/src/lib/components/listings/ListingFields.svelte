<script lang="ts">
	/**
	 * Champs d'une annonce (lot 12), à la création et à la modification : titre, description, prix (prérempli avec le
	 * loyer de l'unité, avertissement s'il diffère, Q7), emplacement affiché (quartier ou point exact, jamais le repère,
	 * Q6), photos choisies dans l'ordre d'affichage (3 au moins). Aucune règle ici : le serveur décide de ce qui manque.
	 */
	import { PUBLIC_API_URL } from '$app/env/public';
	import { Check } from '@lucide/svelte';
	import { LOCATION_PRECISIONS, MIN_LISTING_PHOTOS, type LocationPrecision } from '@ziga/shared/listings';
	import { formatFcfa, parseFcfa } from '@ziga/shared/money';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import type { MediaView } from '@ziga/shared/properties';

	let {
		title = $bindable(),
		description = $bindable(),
		price = $bindable(),
		precision = $bindable(),
		photoIds = $bindable(),
		media,
		unitRent,
		operation,
		errors = {}
	}: {
		title: string;
		description: string;
		price: string;
		precision: LocationPrecision;
		photoIds: string[];
		/** Photos prêtes du bien et de l'unité, parmi lesquelles choisir. */
		media: MediaView[];
		unitRent: number | null;
		operation: 'rent' | 'sale';
		errors?: Record<string, string>;
	} = $props();

	const t = fr.listings;
	const parsedPrice = $derived(price.trim() ? parseFcfa(price) : null);
	const differs = $derived(operation === 'rent' && unitRent !== null && parsedPrice !== null && parsedPrice !== unitRent);
	const thumb = (m: MediaView) => (m.variants ? new URL(m.variants[320], PUBLIC_API_URL).toString() : null);

	function toggle(id: string) {
		photoIds = photoIds.includes(id) ? photoIds.filter((p) => p !== id) : [...photoIds, id];
	}
</script>

<div class="space-y-5">
	<div class="space-y-1">
		<label for="annonce-titre" class="block font-medium">{t.fieldTitle}</label>
		<Input id="annonce-titre" bind:value={title} maxlength={100} aria-invalid={errors.title ? 'true' : undefined} />
		<p class="text-base text-muted-foreground">{t.fieldTitleHint}</p>
		{#if errors.title}<p class="text-base text-destructive">{errors.title}</p>{/if}
	</div>

	<div class="space-y-1">
		<label for="annonce-description" class="block font-medium">{t.fieldDescription}</label>
		<textarea
			id="annonce-description"
			bind:value={description}
			rows="4"
			maxlength="4000"
			class="block w-full rounded-lg border-2 border-input bg-card px-3 py-2 text-base"></textarea>
		<p class="text-base text-muted-foreground">{t.fieldDescriptionHint}</p>
	</div>

	<div class="max-w-sm space-y-1">
		<label for="annonce-prix" class="block font-medium">{operation === 'rent' ? t.fieldPrice : t.sale.price}</label>
		<Input
			id="annonce-prix"
			inputmode="numeric"
			bind:value={price}
			class="tabular-nums"
			aria-invalid={errors.price ? 'true' : undefined}
			aria-describedby={differs ? 'annonce-prix-ecart' : undefined}
		/>
		{#if errors.price}<p class="text-base text-destructive">{errors.price}</p>{/if}
		{#if differs}
			<p id="annonce-prix-ecart" class="rounded-lg bg-warning-soft p-2 text-base text-warning-foreground" data-testid="prix-different">
				{t.priceDiffers(formatFcfa(unitRent ?? 0))}
			</p>
		{/if}
	</div>

	<fieldset class="space-y-2">
		<legend class="font-medium">{t.fieldPrecision}</legend>
		{#each LOCATION_PRECISIONS as p (p)}
			<label class="flex min-h-11 items-center gap-3 text-base">
				<input type="radio" name="precision" value={p} bind:group={precision} class="size-5" />
				{t.precision[p]}
			</label>
		{/each}
		<p class="text-base text-muted-foreground">{t.precisionHint}</p>
	</fieldset>

	<fieldset class="space-y-2" data-testid="choix-photos">
		<legend class="font-medium">{t.photos}</legend>
		<p class="text-base text-muted-foreground">{t.photosHint(MIN_LISTING_PHOTOS)}</p>
		{#if !media.length}
			<p class="rounded-lg border p-3 text-base text-muted-foreground">{t.noPhotos}</p>
		{:else}
			<ul class="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
				{#each media as m, i (m.id)}
					{@const order = photoIds.indexOf(m.id)}
					<li>
						<button
							type="button"
							class="relative block aspect-square w-full overflow-hidden rounded-lg border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring {order >=
							0
								? 'border-primary'
								: 'border-transparent'}"
							aria-pressed={order >= 0}
							aria-label={order >= 0 ? `${t.photoOrder(order + 1)} (${i + 1})` : `${fr.photos.alt(t.photos, i + 1)}`}
							onclick={() => toggle(m.id)}
							data-testid="photo-choix"
						>
							{#if thumb(m)}<img src={thumb(m)} alt="" class="size-full object-cover" loading="lazy" />{/if}
							{#if order >= 0}
								<span
									class="absolute top-1 left-1 inline-flex min-w-7 items-center justify-center gap-0.5 rounded-full bg-primary px-1.5 text-base font-semibold text-primary-foreground"
									><Check class="size-4" aria-hidden="true" />{order + 1}</span
								>
							{/if}
						</button>
					</li>
				{/each}
			</ul>
			<p class="text-base" data-testid="photos-choisies">{t.photosChosen(photoIds.length, MIN_LISTING_PHOTOS)}</p>
		{/if}
		{#if errors.photoIds}<p class="text-base text-destructive">{errors.photoIds}</p>{/if}
	</fieldset>
</div>
