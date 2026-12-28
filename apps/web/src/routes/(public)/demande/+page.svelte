<script lang="ts">
	/**
	 * « Je cherche un logement » (lot 12 bis, D31, docs/UX.md §4) : un seul formulaire, sans JavaScript, utilisable en
	 * moins d'une minute sur téléphone (critère du lot). Location : types d'unité ; achat : types de bien (réponse 3).
	 * Consentement à cocher, texte versionné (`SEARCH_CONSENT_VERSION`) ; lien vers la politique de confidentialité.
	 */
	import { resolve } from '$app/paths';
	import { ChevronDown, MapPin } from '@lucide/svelte';
	import { SEARCH_ALERT_DEFAULTS } from '@ziga/shared/search-match';
	import { PROPERTY_TYPES, UNIT_TYPES } from '@ziga/shared/properties';
	import { fr } from '#lib/i18n/fr.ts';
	import { placeValue } from '#lib/showcase/search-form.ts';

	let { data, form } = $props();
	const t = fr.searchRequest;
	const rent = $derived(data.operation === 'rent');
	const values = $derived(form?.values);
	const issue = (field: string) => form?.issues?.find((i: { field: string }) => i.field === field)?.message;
	const checked = (list: string[] | undefined, v: string) => !!list?.includes(v);
	const types = $derived(
		rent
			? UNIT_TYPES.map((k) => ({ key: k, label: fr.properties.unitTypes[k as keyof typeof fr.properties.unitTypes] ?? k }))
			: PROPERTY_TYPES.map((k) => ({ key: k, label: fr.properties.types[k as keyof typeof fr.properties.types] ?? k }))
	);
	const field = 'mt-1 block min-h-11 w-full rounded-lg border bg-background px-3 text-base';
	const chip =
		'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 px-3 text-base has-checked:border-primary has-checked:bg-secondary';
	const box = 'flex min-h-11 items-center gap-3 rounded-lg border px-3 text-base';
</script>

<svelte:head>
	<title>{fr.app.pageTitle(rent ? t.titleRent : t.titleSale)}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-2xl space-y-6 px-4 pt-6 pb-12 md:px-6 md:pt-10" data-testid="demande-formulaire">
	<h1 class="font-display text-3xl md:text-4xl">{rent ? t.titleRent : t.titleSale}</h1>
	<p class="text-base">{t.ctaHint}</p>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve() suivi du type de recherche -->
	<a
		class="inline-flex min-h-11 items-center text-base underline"
		href={rent ? `${resolve('/(public)/demande')}?type=acheter` : resolve('/(public)/demande')}>{rent ? t.switchToSale : t.switchToRent}</a
	>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->

	{#if !data.open}
		<p class="rounded-lg bg-warning-soft p-3 font-medium" role="status" data-testid="demande-fermee">{t.closed}</p>
	{:else}
		<form method="POST" class="space-y-5" data-testid="demande-form">
			{#if form?.error}<p class="rounded-lg bg-danger-soft p-3" role="alert" data-testid="demande-erreur">{form.error}</p>{/if}

			<fieldset class="space-y-2">
				<legend class="font-semibold">{t.places}</legend>
				<p class="text-base text-muted-foreground">{t.placesHint}</p>
				{#if issue('places')}<p class="text-danger text-base" role="alert">{issue('places')}</p>{/if}
				{#each data.places.communes as commune (commune.id)}
					{@const list = data.places.neighborhoods.filter((n) => n.communeId === commune.id)}
					<div class="space-y-2">
						<label class="{box} font-medium"
							><input
								type="checkbox"
								name="place"
								value={placeValue(commune.id, null)}
								checked={checked(values?.places, placeValue(commune.id, null))}
								class="size-5"
							/>{t.wholeCommune(commune.name)}</label
						>
						{#if list.length}
							<!-- Replié : une cinquantaine de quartiers ne se fait pas défiler ; ouvert si l'un d'eux est déjà coché. -->
							<details class="group rounded-lg border" open={list.some((n) => checked(values?.places, placeValue(commune.id, n.id)))}>
								<summary class="flex min-h-12 cursor-pointer items-center gap-2 px-3 font-medium [&::-webkit-details-marker]:hidden">
									<MapPin class="size-5 shrink-0 text-primary" aria-hidden="true" />{t.chooseNeighborhoods(commune.name)}
									<ChevronDown class="ml-auto size-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
								</summary>
								<div class="flex flex-wrap gap-2 p-3 pt-1">
									{#each list as n (n.id)}
										<label class={chip}
											><input
												type="checkbox"
												name="place"
												value={placeValue(commune.id, n.id)}
												checked={checked(values?.places, placeValue(commune.id, n.id))}
												class="size-5"
											/>{n.name}</label
										>
									{/each}
								</div>
							</details>
						{/if}
					</div>
				{/each}
			</fieldset>

			<fieldset class="space-y-2">
				<legend class="font-semibold">{rent ? t.typesRent : t.typesSale}</legend>
				<div class="flex flex-wrap gap-2">
					{#each types as type (type.key)}
						<label class={chip}
							><input
								type="checkbox"
								name="type"
								value={type.key}
								checked={checked(values?.types, type.key)}
								class="size-5"
							/>{type.label}</label
						>
					{/each}
				</div>
			</fieldset>

			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<label class="block font-medium"
					>{t.bedrooms}<select name="bedroomsMin" class={field}>
						<option value="" selected={!values?.bedroomsMin}>{t.bedroomsAny}</option>
						{#each [1, 2, 3, 4, 5] as n (n)}<option value={String(n)} selected={values?.bedroomsMin === String(n)}>{n}</option>{/each}
					</select></label
				>
				<label class="block font-medium"
					>{rent ? t.budgetRent : t.budgetSale}<input
						name="budgetMax"
						inputmode="numeric"
						required
						autocomplete="off"
						value={values?.budgetMax ?? ''}
						class={field}
					/>{#if issue('budgetMax')}<span class="text-danger mt-1 block text-base" role="alert">{issue('budgetMax')}</span>{/if}</label
				>
			</div>

			{#if rent}
				<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<label class="block font-medium"
						>{t.furnished}<select name="furnished" class={field}>
							{#each ['any', 'yes', 'no'] as const as f (f)}
								<option value={f} selected={(values?.furnished || 'any') === f}>{t.furnishedOptions[f]}</option>
							{/each}
						</select></label
					>
					<label class="block font-medium"
						>{t.moveInBy}<input name="moveInBy" type="date" value={values?.moveInBy ?? ''} class={field} /></label
					>
				</div>
			{/if}

			<label class="block font-medium"
				>{t.name}<input name="name" maxlength="80" autocomplete="name" value={values?.name ?? ''} class={field} /></label
			>
			<label class="block font-medium"
				>{t.phone}<input
					name="phone"
					type="tel"
					inputmode="tel"
					autocomplete="tel"
					required
					value={values?.phone ?? ''}
					class={field}
				/><span class="mt-1 block text-base text-muted-foreground">{t.phoneHint}</span>{#if issue('phone')}<span
						class="text-danger mt-1 block text-base"
						role="alert">{issue('phone')}</span
					>{/if}</label
			>

			<label class="flex items-start gap-3 text-base" data-testid="demande-consentement"
				><input type="checkbox" name="consent" required class="mt-1 size-5 shrink-0" /><span
					>{t.consent(SEARCH_ALERT_DEFAULTS.retentionStoppedDays)}
					<a class="inline-flex min-h-11 items-center underline" href={resolve('/(public)/confidentialite')}>{t.privacyLink}</a></span
				></label
			>

			<!-- Champ piège : invisible pour une personne, rempli par les robots. -->
			<div class="absolute -left-[9999px]" aria-hidden="true">
				<label>{fr.showcase.formWebsite}<input name="website" tabindex="-1" autocomplete="off" value="" /></label>
			</div>
			<input type="hidden" name="token" value={data.token} />
			<button
				type="submit"
				class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground"
				>{t.submit}</button
			>
		</form>
		<a class="inline-flex min-h-11 items-center text-base underline" href={resolve('/(public)/demande/retrouver')}>{t.findTitle}</a>
	{/if}
</main>
