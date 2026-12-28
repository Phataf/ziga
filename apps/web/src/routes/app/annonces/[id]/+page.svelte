<script lang="ts">
	/**
	 * Fiche d'une annonce (lot 12) : état et cause, aperçu tel que le verra le visiteur, conditions d'entrée, prospects
	 * de l'annonce ; lus sur l'appareil. Actions en ligne seulement (Q13) : ce qui manque pour publier (le serveur
	 * décide), publier, modifier, retirer (définitif). Une annonce suspendue n'est jamais remise en ligne seule : on la
	 * republie à la main quand l'unité redevient disponible (Q2).
	 */
	import { onMount } from 'svelte';
	import { PUBLIC_API_URL } from '$app/env/public';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ExternalLink, FileText, MapPin, Pencil, Send, Trash2 } from '@lucide/svelte';
	import { formatDate } from '@ziga/shared/dates';
	import {
		moveInTotal,
		updateListingSchema,
		type LocationPrecision,
		type PublicationBlocker,
		type PublicationWarning
	} from '@ziga/shared/listings';
	import { formatFcfa, parseFcfa } from '@ziga/shared/money';
	import { can } from '@ziga/shared/permissions';
	import type { MediaView, PropertyView, UnitView } from '@ziga/shared/properties';
	import FormAlert from '#lib/components/auth/FormAlert.svelte';
	import ListingFields from '#lib/components/listings/ListingFields.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatusBadge from '#lib/components/properties/StatusBadge.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { messageOf } from '#lib/auth/forms.ts';
	import { features } from '#lib/features/features.svelte.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import {
		blockerFixedOnProperty,
		blockerLabel,
		filterLeads,
		leadTone,
		listingStateLabel,
		listingTone,
		publicListingUrl,
		toLead,
		toListing,
		type LeadItem,
		type ListingItem,
		saleOccupied
	} from '#lib/listings/views.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { galleryOf, toMedia, toProperty, toUnit } from '#lib/properties/views.ts';
	import { moveInLines, moveInSummary } from '#lib/showcase/view.ts';
	import { LOCAL_QUERIES } from '#lib/sync/queries.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';

	type Row = Record<string, unknown>;
	const t = fr.listings;
	const id = $derived(page.params.id ?? '');
	const role = $derived(organizations.active?.role);
	const canPublish = $derived(can(role, 'listing.publish'));
	const canLeads = $derived(can(role, 'lead.manage') && features.isEnabled('leads.contact_form'));
	const outcome = page.state.listing;

	let listing = $state<(ListingItem & { place: string }) | null>(null);
	let loaded = $state(false);
	let unit = $state<UnitView | null>(null);
	/** Vente (étape 4c) : documents déclarés du bien et occupation de ses unités (« Vente occupée »). */
	let saleProperty = $state<PropertyView | null>(null);
	let saleUnits = $state<UnitView[]>([]);
	let media = $state<MediaView[]>([]);
	let chosen = $state<string[]>([]);
	let leads = $state<LeadItem[]>([]);
	let message = $state<string | null>(null);
	let info = $state<string | null>(outcome === 'publishing' ? t.publishRequested : outcome === 'saved' ? t.saved : null);
	let check = $state<{ blockers: PublicationBlocker[]; warnings: PublicationWarning[] } | null>(null);
	let busy = $state(false);

	// Modification.
	let editing = $state(false);
	let title = $state('');
	let description = $state('');
	let price = $state('');
	let precision = $state<LocationPrecision>('neighborhood');
	let photoIds = $state<string[]>([]);
	let errors = $state<Record<string, string>>({});

	onMount(() => {
		const org = organizations.activeId;
		const onError = (error: Error) => (message = messageOf(error));
		const stops = [
			sync.watch<Row>(
				LOCAL_QUERIES.listing,
				[org, id],
				(rows) => {
					listing = rows[0]
						? { ...toListing(rows[0]), place: [rows[0].property_name, rows[0].unit_label].filter(Boolean).join(' · ') }
						: null;
					loaded = true;
				},
				onError
			),
			sync.watch<Row>(LOCAL_QUERIES.listingPhotos, [org, id], (rows) => (chosen = rows.map((r) => String(r.media_id))), onError)
		];
		if (canLeads) stops.push(sync.watch<Row>(LOCAL_QUERIES.listingLeads, [org, id], (rows) => (leads = rows.map(toLead)), onError));
		return () => stops.forEach((stop) => stop());
	});

	$effect(() => {
		const org = organizations.activeId;
		const l = listing;
		if (!l) return;
		const stops = [
			sync.watch<Row>(LOCAL_QUERIES.propertyMedia, [org, l.propertyId], (rows) => {
				const all = rows.map(toMedia).filter((m) => m.status === 'ready');
				media = [...(l.unitId ? galleryOf(all, l.propertyId, l.unitId) : []), ...galleryOf(all, l.propertyId, null)];
			})
		];
		if (l.unitId) stops.push(sync.watch<Row>(LOCAL_QUERIES.unit, [org, l.unitId], (rows) => (unit = rows[0] ? toUnit(rows[0]) : null)));
		if (l.operation === 'sale') {
			stops.push(
				sync.watch<Row>(LOCAL_QUERIES.property, [org, l.propertyId], (rows) => (saleProperty = rows[0] ? toProperty(rows[0]) : null)),
				sync.watch<Row>(LOCAL_QUERIES.propertyUnits, [org, l.propertyId], (rows) => (saleUnits = rows.map((r) => toUnit(r))))
			);
		}
		return () => stops.forEach((stop) => stop());
	});

	// Ce qui manque pour publier : demandé au serveur, en ligne, pour une annonce non publiée ou suspendue.
	const checkable = $derived(!!listing && canPublish && (listing.visibility === 'internal' || listing.visibility === 'suspended'));
	$effect(() => {
		if (!checkable || !sync.online || editing) return;
		const version = listing?.updatedAt;
		void version;
		organizations
			.call<{ blockers: PublicationBlocker[]; warnings: PublicationWarning[] }>('GET', `/listings/${id}/check`)
			.then((r) => (check = r))
			.catch((error) => (message = messageOf(error)));
	});

	const photos = $derived(chosen.map((m) => media.find((x) => x.id === m)).filter((m): m is MediaView => !!m?.variants));
	const cover = $derived(photos[0]?.variants ? new URL(photos[0].variants[800], PUBLIC_API_URL).toString() : null);
	const priceText = $derived(
		listing?.price === null || listing?.price === undefined
			? t.noPrice
			: `${formatFcfa(listing.price)}${listing.operation === 'rent' ? t.perMonth : ''}`
	);
	const moveIn = $derived.by(() => {
		const u = unit;
		const p = listing?.price ?? null;
		if (!u || p === null || listing?.operation !== 'rent') return null;
		const lines = moveInLines({ price: p, charges: u.charges, depositAmount: u.depositAmount, advanceMonths: u.advanceMonths });
		const total =
			u.depositAmount !== null && u.advanceMonths !== null
				? moveInSummary(moveInTotal({ rent: p, charges: u.charges, depositAmount: u.depositAmount, advanceMonths: u.advanceMonths }))
				: null;
		return { lines, total };
	});
	const publicUrl = $derived(listing ? publicListingUrl(page.url.origin, listing) : '');

	async function run(action: () => Promise<unknown>, done: string) {
		message = null;
		info = null;
		if (!sync.online) return void (message = t.onlineOnly);
		busy = true;
		try {
			await action();
			info = done;
		} catch (error) {
			message = messageOf(error);
		} finally {
			busy = false;
		}
	}

	async function publish() {
		await run(async () => {
			check = null;
			await organizations.call('POST', `/listings/${id}/publish`, {});
		}, t.publishRequested);
		if (message && sync.online) {
			check = await organizations
				.call<{ blockers: PublicationBlocker[]; warnings: PublicationWarning[] }>('GET', `/listings/${id}/check`)
				.catch(() => null);
		}
	}

	let confirming = $state(false);
	async function withdraw() {
		await run(() => organizations.call('POST', `/listings/${id}/withdraw`, {}), t.withdrawn);
		confirming = false;
	}

	function openEdit() {
		if (!listing) return;
		title = listing.title;
		description = listing.description ?? '';
		price = listing.price === null ? '' : String(listing.price);
		precision = listing.locationPrecision;
		photoIds = [...chosen];
		errors = {};
		editing = true;
	}

	async function saveEdit(e: SubmitEvent) {
		e.preventDefault();
		errors = {};
		const parsedPrice = price.trim() ? parseFcfa(price) : null;
		if (price.trim() && parsedPrice === null) return void (errors = { price: t.amountInvalid });
		const parsed = updateListingSchema.safeParse({ title, description, price: parsedPrice, locationPrecision: precision, photoIds });
		if (!parsed.success) {
			errors = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
			return;
		}
		await run(() => organizations.call('PATCH', `/listings/${id}`, parsed.data), t.editSaved);
		if (!message) editing = false;
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.key !== 'Escape') return;
		editing = false;
		confirming = false;
	}
</script>

<svelte:window onkeydown={onKeydown} />

<PageHeader title={listing?.title ?? t.title} subtitle={listing ? t.reference(listing.reference) : undefined} back="app/annonces" />

<main class="page space-y-4 pt-3 pb-10" data-testid="fiche-annonce">
	<FormAlert {message} />
	{#if info}<FormAlert message={info} tone="success" />{/if}
	{#if loaded && !listing}
		<FormAlert message={t.notFound} />
	{:else if listing}
		<div class="flex flex-wrap items-center gap-2" data-testid="etat-annonce" data-etat={listing.visibility}>
			<StatusBadge label={listingStateLabel(listing)} tone={listingTone(listing.visibility)} />
			{#if listing.visibility === 'published' && listing.publishedAt}
				<span class="text-base text-muted-foreground">{t.publishedOn(formatDate(listing.publishedAt.slice(0, 10)))}</span>
			{:else if listing.visibility === 'suspended' && listing.suspendedAt}
				<span class="text-base text-muted-foreground">{t.suspendedSince(formatDate(listing.suspendedAt.slice(0, 10)))}</span>
			{/if}
		</div>

		{#if canPublish && listing.visibility !== 'archived'}
			<div class="flex flex-wrap gap-2">
				{#if listing.visibility === 'internal' || listing.visibility === 'suspended'}
					<Button onclick={publish} disabled={busy || !sync.online || !features.isEnabled('listings.publication')} data-testid="publier"
						><Send aria-hidden="true" />{listing.visibility === 'suspended' ? t.republish : t.publish}</Button
					>
				{/if}
				{#if listing.visibility === 'published'}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- page publique de la vitrine, ouverte dans un autre onglet -->
					<Button variant="outline" href={publicUrl} target="_blank" rel="noopener" data-testid="page-publique"
						><ExternalLink aria-hidden="true" />{t.openPublic}</Button
					>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{/if}
				<Button variant="outline" onclick={openEdit} disabled={busy || !sync.online || !features.isEnabled('listings.publication')}
					><Pencil aria-hidden="true" />{t.edit}</Button
				>
				<Button variant="ghost" onclick={() => (confirming = true)} disabled={busy || !sync.online} data-testid="retirer"
					><Trash2 aria-hidden="true" />{t.withdraw}</Button
				>
			</div>
			{#if confirming}
				<div
					class="space-y-3 rounded-2xl border border-destructive p-4"
					role="alertdialog"
					aria-labelledby="retrait-texte"
					data-testid="confirmer-retrait"
				>
					<p id="retrait-texte" class="text-base">{t.withdrawConfirm}</p>
					<div class="flex flex-wrap gap-3">
						<Button variant="destructive" onclick={withdraw} disabled={busy}>{t.withdraw}</Button>
						<Button variant="outline" onclick={() => (confirming = false)}>{t.cancel}</Button>
					</div>
				</div>
			{/if}
			{#if !sync.online}<FormAlert message={t.onlineOnly} tone="info" />{/if}
		{/if}

		{#if check && check.blockers.length}
			<section class="space-y-2 rounded-2xl border border-warning bg-warning-soft p-4 md:p-6" data-testid="ce-qui-manque">
				<h2 class="text-lg font-semibold">{t.missingTitle}</h2>
				{#if outcome === 'blocked'}<p class="text-base">{t.missingIntro}</p>{/if}
				<ul class="list-disc space-y-1 pl-6 text-base">
					{#each check.blockers as b (b)}<li data-code={b}>{blockerLabel(b)}</li>{/each}
				</ul>
				{#if check.blockers.some(blockerFixedOnProperty)}
					<Button variant="outline" href={resolve('/app/biens/[id]', { id: listing.propertyId })}>{t.fix.property}</Button>
				{/if}
			</section>
		{/if}

		{#if editing}
			<form class="space-y-6 rounded-2xl border bg-card p-4 md:p-6" onsubmit={saveEdit} data-testid="modifier-annonce">
				<h2 class="text-lg font-semibold">{t.editTitle}</h2>
				<ListingFields
					bind:title
					bind:description
					bind:price
					bind:precision
					bind:photoIds
					{media}
					unitRent={unit?.rent ?? null}
					operation={listing.operation}
					{errors}
				/>
				<div class="flex flex-wrap gap-3">
					<Button type="submit" disabled={busy}>{fr.leads.save}</Button>
					<Button type="button" variant="outline" onclick={() => (editing = false)}>{t.cancel}</Button>
				</div>
			</form>
		{/if}

		<div class="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
			<section class="space-y-2" aria-labelledby="titre-apercu">
				<h2 id="titre-apercu" class="text-lg font-semibold">{t.preview}</h2>
				<p class="text-base text-muted-foreground">{t.previewHint}</p>
				<div class="overflow-hidden rounded-xl border bg-card" data-testid="apercu">
					<div class="aspect-[3/2] bg-muted">
						{#if cover}<img src={cover} alt={listing.title} class="size-full object-cover" />{/if}
					</div>
					<div class="space-y-1 p-4">
						<p class="text-xl font-bold tabular-nums">{priceText}</p>
						<p class="font-semibold break-words">{listing.title}</p>
						<p class="flex items-center gap-1 text-base text-muted-foreground">
							<MapPin class="size-4 shrink-0" aria-hidden="true" />{t.precision[listing.locationPrecision]}
						</p>
						{#if listing.description}<p class="pt-2 text-base whitespace-pre-line">{listing.description}</p>{/if}
					</div>
				</div>
			</section>

			<div class="space-y-4">
				<section class="space-y-2 rounded-2xl border bg-card p-4 md:p-6">
					<h2 class="text-lg font-semibold">{t.target}</h2>
					<p class="text-base">
						<a class="underline-offset-2 hover:underline" href={resolve('/app/biens/[id]', { id: listing.propertyId })}>{listing.place}</a>
					</p>
					{#if moveIn}
						<dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 pt-2 text-base" data-testid="conditions-entree">
							{#each moveIn.lines as line (line.label)}
								<dt class="text-muted-foreground">{line.label}</dt>
								<dd class="text-right font-medium tabular-nums">{line.value}</dd>
							{/each}
							{#if moveIn.total}
								<dt class="border-t pt-2 font-semibold">
									{fr.showcase.moveInTotal}{moveIn.total.detail ? `, ${moveIn.total.detail}` : ''}
								</dt>
								<dd class="border-t pt-2 text-right font-bold tabular-nums">{moveIn.total.total}</dd>
							{/if}
						</dl>
					{/if}
					{#if listing.operation === 'sale'}
						{#if saleOccupied(saleUnits.map((u) => u.occupancy))}
							<div class="space-y-1" data-testid="vente-occupee">
								<StatusBadge label={t.sale.occupied} tone="info" />
								<p class="text-base text-muted-foreground">{t.sale.occupiedHint}</p>
							</div>
						{/if}
						<div class="space-y-1 pt-2" data-testid="documents-declares">
							<h3 class="font-medium">{t.sale.documents}</h3>
							{#if saleProperty && saleProperty.declaredLandDocuments.some((d) => d !== 'none')}
								<ul class="space-y-1">
									{#each saleProperty.declaredLandDocuments.filter((d) => d !== 'none') as d (d)}
										<li class="flex items-center gap-2 text-base">
											<FileText class="size-5 text-primary" aria-hidden="true" />{fr.properties.landDocuments[d]}
										</li>
									{/each}
								</ul>
							{:else}
								<p class="text-base text-muted-foreground">{t.sale.documentsNone}</p>
							{/if}
							<p class="text-base text-muted-foreground">{t.sale.documentsHint}</p>
						</div>
					{/if}
				</section>

				{#if canLeads}
					<section class="space-y-2 rounded-2xl border bg-card p-4 md:p-6" data-testid="prospects-annonce">
						<h2 class="text-lg font-semibold">{t.leads}</h2>
						{#if !leads.length}
							<p class="text-base text-muted-foreground">{t.noLeads}</p>
						{:else}
							<ul class="divide-y">
								{#each filterLeads(leads, 'all') as l (l.id)}
									<li>
										<a
											class="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2 underline-offset-2 hover:underline"
											href={resolve('/app/prospects/[id]', { id: l.id })}
										>
											<span class="font-medium break-words">{l.name}</span>
											<StatusBadge label={fr.leads.statuses[l.status]} tone={leadTone(l.status)} />
										</a>
									</li>
								{/each}
							</ul>
						{/if}
					</section>
				{/if}
			</div>
		</div>
	{/if}
</main>
