<script lang="ts">
	/**
	 * Publier une annonce (lot 12) depuis le bouton « Publier » d'une unité. En ligne seulement (réponse Q13) : l'annonce
	 * est enregistrée (non publiée), puis la publication est demandée ; si quelque chose manque, la fiche de l'annonce
	 * en donne la liste (le serveur décide). Une unité qui a déjà une annonce vivante renvoie vers elle.
	 * Bailleur particulier : accord pour afficher son numéro, à sa première publication (Q4).
	 */
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { newId } from '@ziga/shared/ids';
	import { createListingSchema, moveInTotal, type LocationPrecision } from '@ziga/shared/listings';
	import { parseFcfa } from '@ziga/shared/money';
	import { can } from '@ziga/shared/permissions';
	import type { MediaView, PropertyView, UnitView } from '@ziga/shared/properties';
	import FormAlert from '#lib/components/auth/FormAlert.svelte';
	import FeatureGate from '#lib/components/FeatureGate.svelte';
	import ListingFields from '#lib/components/listings/ListingFields.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { messageOf } from '#lib/auth/forms.ts';
	import { ApiError } from '#lib/auth/http.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { liveListingOfUnit, suggestedTitle, toListing } from '#lib/listings/views.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { galleryOf, toMedia, toProperty, toUnit } from '#lib/properties/views.ts';
	import { moveInLines, moveInSummary } from '#lib/showcase/view.ts';
	import { GEOGRAPHY_QUERIES, LOCAL_QUERIES } from '#lib/sync/queries.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';

	type Row = Record<string, unknown>;
	const t = fr.listings;
	const unitId = page.url.searchParams.get('unite') ?? '';
	const role = $derived(organizations.active?.role);
	const landlord = $derived(organizations.active?.type === 'landlord');

	let unit = $state<UnitView | null>(null);
	let property = $state<PropertyView | null>(null);
	let media = $state<MediaView[]>([]);
	let places = $state<{ neighborhood: string | null; commune: string | null }>({ neighborhood: null, commune: null });
	let loaded = $state(false);
	let message = $state<string | null>(null);
	let errors = $state<Record<string, string>>({});
	let busy = $state(false);
	let phoneVisible = $state(false);
	let phoneAsked = $state(false);

	let title = $state('');
	let description = $state('');
	let price = $state('');
	let precision = $state<LocationPrecision>('neighborhood');
	let photoIds = $state<string[]>([]);
	let prefilled = false;

	onMount(() => {
		const org = organizations.activeId;
		const onError = (error: Error) => (message = messageOf(error));
		const stops = [
			sync.watch<Row>(
				LOCAL_QUERIES.unit,
				[org, unitId],
				(rows) => {
					unit = rows[0] ? toUnit(rows[0]) : null;
					loaded = true;
				},
				onError
			)
		];
		return () => stops.forEach((stop) => stop());
	});

	// Bien, photos, quartier et annonces existantes, relus quand l'unité est connue.
	$effect(() => {
		const org = organizations.activeId;
		const u = unit;
		if (!u) return;
		const stops = [
			sync.watch<Row>(LOCAL_QUERIES.property, [org, u.propertyId], (rows) => (property = rows[0] ? toProperty(rows[0]) : null)),
			sync.watch<Row>(LOCAL_QUERIES.propertyMedia, [org, u.propertyId], (rows) => {
				const all = rows.map(toMedia).filter((m) => m.status === 'ready');
				media = [...galleryOf(all, u.propertyId, u.id), ...galleryOf(all, u.propertyId, null)];
			}),
			sync.watch<Row>(LOCAL_QUERIES.propertyListings, [org, u.propertyId], (rows) => {
				const live = liveListingOfUnit(rows.map(toListing), u.id);
				if (live) void goto(resolve('/app/annonces/[id]', { id: live.id }), { replaceState: true });
			})
		];
		return () => stops.forEach((stop) => stop());
	});

	$effect(() => {
		const p = property;
		if (!p) return;
		const stops = [
			sync.watch<Row>(GEOGRAPHY_QUERIES.neighborhoods, [], (rows) => {
				places.neighborhood = (rows.find((r) => r.id === p.neighborhoodId)?.name as string | null) ?? null;
			}),
			sync.watch<Row>(GEOGRAPHY_QUERIES.communes, [], (rows) => {
				places.commune = (rows.find((r) => r.id === p.communeId)?.name as string | null) ?? null;
			})
		];
		return () => stops.forEach((stop) => stop());
	});

	// Préremplissage, une seule fois : titre proposé, loyer de l'unité, les photos de l'unité puis du bien.
	$effect(() => {
		if (prefilled || !unit || !property || (property.neighborhoodId && !places.neighborhood)) return;
		prefilled = true;
		title = suggestedTitle({
			typeLabel: fr.properties.unitTypes[unit.type],
			bedrooms: unit.rooms.bedrooms,
			neighborhood: places.neighborhood,
			commune: places.commune
		});
		price = unit.rent === null ? '' : String(unit.rent);
	});

	// Bailleur : son accord actuel (lu en ligne), proposé à sa première publication.
	$effect(() => {
		if (!landlord || phoneAsked || !sync.online) return;
		phoneAsked = true;
		organizations
			.call<{ publicPhoneVisible: boolean }>('GET', '/organization/public-page')
			.then((r) => (phoneVisible = r.publicPhoneVisible))
			.catch(() => undefined);
	});

	const moveIn = $derived.by(() => {
		const u = unit;
		const p = price.trim() ? parseFcfa(price) : null;
		if (!u || p === null) return null;
		const lines = moveInLines({ price: p, charges: u.charges, depositAmount: u.depositAmount, advanceMonths: u.advanceMonths });
		const total =
			u.depositAmount !== null && u.advanceMonths !== null
				? moveInSummary(moveInTotal({ rent: p, charges: u.charges, depositAmount: u.depositAmount, advanceMonths: u.advanceMonths }))
				: null;
		return { lines, total };
	});

	async function submit(publish: boolean) {
		message = null;
		errors = {};
		if (!unit) return;
		if (!sync.online) return void (message = t.onlineOnly);
		const parsedPrice = price.trim() ? parseFcfa(price) : null;
		if (price.trim() && parsedPrice === null) return void (errors = { price: t.amountInvalid });
		const parsed = createListingSchema.safeParse({
			id: newId(),
			operation: 'rent',
			unitId: unit.id,
			title,
			description,
			price: parsedPrice,
			locationPrecision: precision,
			photoIds
		});
		if (!parsed.success) {
			errors = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
			return;
		}
		busy = true;
		try {
			await organizations.call('POST', '/listings', parsed.data);
			let outcome: 'saved' | 'publishing' | 'blocked' = 'saved';
			if (publish) {
				try {
					await organizations.call('POST', `/listings/${parsed.data.id}/publish`, landlord ? { phoneVisible } : {});
					outcome = 'publishing';
				} catch (error) {
					// Ce qui manque est listé sur la fiche de l'annonce.
					if (!(error instanceof ApiError && error.code === 'PUBLICATION_BLOCKED')) throw error;
					outcome = 'blocked';
				}
			}
			await goto(resolve('/app/annonces/[id]', { id: parsed.data.id }), { state: { listing: outcome } });
		} catch (error) {
			message = messageOf(error);
		} finally {
			busy = false;
		}
	}
</script>

<PageHeader title={t.newTitle} subtitle={t.newSubtitle} back="app/annonces" />

<main class="page max-w-3xl space-y-4 pt-3 pb-10" data-testid="nouvelle-annonce">
	<FormAlert {message} />
	{#if !can(role, 'listing.publish')}
		<FormAlert message={t.readOnly} />
	{:else if loaded && !unit}
		<FormAlert message={t.unitNotFound} />
	{:else if unit}
		<FeatureGate key="listings.publication">
			{#if !sync.online}<FormAlert message={t.onlineOnly} tone="info" />{/if}
			<form
				class="space-y-6 rounded-2xl border bg-card p-4 md:p-6"
				onsubmit={(e) => {
					e.preventDefault();
					void submit(true);
				}}
			>
				<p class="text-base text-muted-foreground">
					{property?.name ?? ''} · {unit.label}
				</p>
				<ListingFields
					bind:title
					bind:description
					bind:price
					bind:precision
					bind:photoIds
					{media}
					unitRent={unit.rent}
					operation="rent"
					{errors}
				/>
				{#if media.length === 0 && property}
					<Button variant="outline" href={resolve('/app/biens/[id]', { id: property.id })}>{t.addPhotos}</Button>
				{/if}

				<section class="space-y-2 rounded-xl border p-4" data-testid="conditions-entree">
					<h2 class="font-semibold">{t.moveIn}</h2>
					{#if moveIn}
						<dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-base">
							{#each moveIn.lines as line (line.label)}
								<dt class="text-muted-foreground">{line.label}</dt>
								<dd class="text-right font-medium tabular-nums">{line.value}</dd>
							{/each}
							{#if moveIn.total}
								<dt class="border-t pt-2 font-semibold">
									{fr.showcase.moveInTotal}{moveIn.total.detail ? `, ${moveIn.total.detail}` : ''}
								</dt>
								<dd class="border-t pt-2 text-right font-bold tabular-nums" data-testid="total-entree">{moveIn.total.total}</dd>
							{/if}
						</dl>
					{/if}
					<p class="text-base text-muted-foreground">{t.moveInHint}</p>
				</section>

				{#if landlord}
					<label class="flex items-start gap-3 text-base" data-testid="accord-numero">
						<input type="checkbox" class="mt-1 size-5 shrink-0" bind:checked={phoneVisible} />
						<span>
							<span class="block font-medium">{t.phoneConsent}</span>
							<span class="block text-base text-muted-foreground">{t.phoneConsentHint}</span>
						</span>
					</label>
				{/if}

				<div class="flex flex-wrap gap-3">
					<Button type="submit" disabled={busy || !sync.online} data-testid="publier">{t.saveAndPublish}</Button>
					<Button type="button" variant="outline" disabled={busy || !sync.online} onclick={() => submit(false)}>{t.save}</Button>
				</div>
			</form>
			{#snippet fallback()}<FormAlert message={t.disabled} />{/snippet}
		</FeatureGate>
	{/if}
</main>
