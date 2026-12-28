<script lang="ts">
	/**
	 * Mettre un bien en vente (lot 12, étape 4c, D34) : le bien entier, par une agence vérifiée sous mandat de vente.
	 * En ligne seulement (Q13). Prix de vente ; documents déclarés par le vendeur, repris de la fiche du bien et affichés
	 * comme tels ; « Vente occupée » si des unités sont louées, sans aucun détail sur les baux ni les locataires.
	 * L'annonce est enregistrée (non publiée), puis la publication est demandée ; ce qui manque est listé sur sa fiche.
	 */
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { FileText } from '@lucide/svelte';
	import { newId } from '@ziga/shared/ids';
	import { createListingSchema, type LocationPrecision } from '@ziga/shared/listings';
	import { parseFcfa } from '@ziga/shared/money';
	import { can } from '@ziga/shared/permissions';
	import type { MandateView, PhotoScope } from '@ziga/shared/owners';
	import type { MediaView, PropertyView, UnitView } from '@ziga/shared/properties';
	import FormAlert from '#lib/components/auth/FormAlert.svelte';
	import FeatureGate from '#lib/components/FeatureGate.svelte';
	import ListingFields from '#lib/components/listings/ListingFields.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatusBadge from '#lib/components/properties/StatusBadge.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { messageOf } from '#lib/auth/forms.ts';
	import { ApiError } from '#lib/auth/http.ts';
	import { features } from '#lib/features/features.svelte.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { blockerLabel, liveSaleListing, saleBlockers, saleOccupied, suggestedTitle, toListing } from '#lib/listings/views.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { toMandate } from '#lib/owners/views.ts';
	import { toMedia, toProperty, toScope, toUnit } from '#lib/properties/views.ts';
	import { GEOGRAPHY_QUERIES, LOCAL_QUERIES } from '#lib/sync/queries.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';

	type Row = Record<string, unknown>;
	const t = fr.listings;
	const s = fr.listings.sale;
	const propertyId = page.url.searchParams.get('bien') ?? '';
	const role = $derived(organizations.active?.role);

	let property = $state<PropertyView | null>(null);
	let units = $state<UnitView[]>([]);
	let media = $state<MediaView[]>([]);
	let scopes = $state<PhotoScope[]>([]);
	let mandates = $state<MandateView[]>([]);
	let places = $state<{ neighborhood: string | null; commune: string | null }>({ neighborhood: null, commune: null });
	let loaded = $state(false);
	let message = $state<string | null>(null);
	let errors = $state<Record<string, string>>({});
	let busy = $state(false);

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
				LOCAL_QUERIES.property,
				[org, propertyId],
				(rows) => {
					property = rows[0] ? toProperty(rows[0]) : null;
					loaded = true;
				},
				onError
			),
			sync.watch<Row>(LOCAL_QUERIES.propertyUnits, [org, propertyId], (rows) => (units = rows.map((r) => toUnit(r))), onError),
			sync.watch<Row>(
				LOCAL_QUERIES.propertyMedia,
				[org, propertyId],
				(rows) => (media = rows.map(toMedia).filter((m) => m.status === 'ready')),
				onError
			),
			sync.watch<Row>(LOCAL_QUERIES.propertyAllScopes, [org, propertyId], (rows) => (scopes = rows.map(toScope)), onError),
			sync.watch<Row>(LOCAL_QUERIES.mandates, [org], (rows) => (mandates = rows.map(toMandate)), onError),
			sync.watch<Row>(LOCAL_QUERIES.propertyListings, [org, propertyId], (rows) => {
				const live = liveSaleListing(rows.map(toListing), propertyId);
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
				places.neighborhood = (rows.find((r) => r.id === p.neighborhoodId)?.name as string | undefined) ?? null;
			}),
			sync.watch<Row>(GEOGRAPHY_QUERIES.communes, [], (rows) => {
				places.commune = (rows.find((r) => r.id === p.communeId)?.name as string | undefined) ?? null;
			})
		];
		return () => stops.forEach((stop) => stop());
	});

	// Titre proposé, une seule fois : le type du bien et son quartier.
	$effect(() => {
		if (prefilled || !property || (property.neighborhoodId && !places.neighborhood)) return;
		prefilled = true;
		title = suggestedTitle({
			typeLabel: fr.properties.types[property.type],
			bedrooms: 0,
			neighborhood: places.neighborhood,
			commune: places.commune
		});
	});

	const missing = $derived(
		property && organizations.active
			? saleBlockers({
					organization: { type: organizations.active.type, verificationStatus: organizations.active.verificationStatus },
					publicationEnabled: features.isEnabled('listings.publication'),
					property: { id: property.id, recordStatus: property.recordStatus, operation: property.operation },
					scopes,
					mandates
				})
			: []
	);
	const occupied = $derived(saleOccupied(units.map((u) => u.occupancy)));

	async function submit(publish: boolean) {
		message = null;
		errors = {};
		if (!property) return;
		if (!sync.online) return void (message = t.onlineOnly);
		const parsedPrice = price.trim() ? parseFcfa(price) : null;
		if (price.trim() && parsedPrice === null) return void (errors = { price: t.amountInvalid });
		const parsed = createListingSchema.safeParse({
			id: newId(),
			operation: 'sale',
			propertyId: property.id,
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
					await organizations.call('POST', `/listings/${parsed.data.id}/publish`, {});
					outcome = 'publishing';
				} catch (error) {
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

<PageHeader title={s.title} subtitle={s.subtitle} back="app/annonces" />

<main class="page max-w-3xl space-y-4 pt-3 pb-10" data-testid="mise-en-vente-formulaire">
	<FormAlert {message} />
	{#if !can(role, 'listing.publish')}
		<FormAlert message={t.readOnly} />
	{:else if loaded && !property}
		<FormAlert message={s.notFound} />
	{:else if property}
		<FeatureGate key="listings.publication">
			{#if missing.length}
				<div class="space-y-1 rounded-2xl border border-warning bg-warning-soft p-4" data-testid="vente-manque">
					<p class="font-semibold">{s.missing}</p>
					<ul class="list-disc space-y-1 pl-6 text-base">
						{#each missing as b (b)}<li data-code={b}>{blockerLabel(b)}</li>{/each}
					</ul>
				</div>
			{:else}
				{#if !sync.online}<FormAlert message={t.onlineOnly} tone="info" />{/if}
				<form
					class="space-y-6 rounded-2xl border bg-card p-4 md:p-6"
					onsubmit={(e) => {
						e.preventDefault();
						void submit(true);
					}}
				>
					<p class="text-base text-muted-foreground">{property.name}</p>
					{#if occupied}
						<div class="space-y-1" data-testid="vente-occupee">
							<StatusBadge label={s.occupied} tone="info" />
							<p class="text-base text-muted-foreground">{s.occupiedHint}</p>
						</div>
					{/if}
					<ListingFields
						bind:title
						bind:description
						bind:price
						bind:precision
						bind:photoIds
						{media}
						unitRent={null}
						operation="sale"
						{errors}
					/>

					<section class="space-y-2 rounded-xl border p-4" data-testid="documents-declares">
						<h2 class="font-semibold">{s.documents}</h2>
						{#if property.declaredLandDocuments.filter((d) => d !== 'none').length}
							<ul class="space-y-1">
								{#each property.declaredLandDocuments.filter((d) => d !== 'none') as d (d)}
									<li class="flex items-center gap-2 text-base">
										<FileText class="size-5 text-primary" aria-hidden="true" />{fr.properties.landDocuments[d]}
									</li>
								{/each}
							</ul>
						{:else}
							<p class="text-base text-muted-foreground">{s.documentsNone}</p>
						{/if}
						<p class="text-base text-muted-foreground">{s.documentsHint}</p>
						<a class="inline-flex min-h-11 items-center text-base underline" href={resolve('/app/biens/[id]', { id: property.id })}
							>{s.editDocuments}</a
						>
					</section>

					<div class="flex flex-wrap gap-3">
						<Button type="submit" disabled={busy || !sync.online} data-testid="publier">{t.saveAndPublish}</Button>
						<Button type="button" variant="outline" disabled={busy || !sync.online} onclick={() => submit(false)}>{t.save}</Button>
					</div>
				</form>
			{/if}
			{#snippet fallback()}<FormAlert message={t.disabled} />{/snippet}
		</FeatureGate>
	{/if}
</main>
