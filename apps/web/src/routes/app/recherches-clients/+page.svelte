<script lang="ts">
	/**
	 * Recherches des clients (lot 12 bis, D31) : lues et rapprochées sur l'appareil, sans appel réseau, hors connexion
	 * comprise. Direction, gestion et bailleur : toutes celles de l'organisation ; agent de terrain : les siennes ; profil
	 * lecture : consultation seulement. Pour chaque recherche, le nombre de logements de l'organisation qui
	 * correspondent (unités disponibles, biens sous mandat de vente). Cartes sur téléphone et tablette, tableau sur
	 * ordinateur.
	 */
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { Plus, UserSearch } from '@lucide/svelte';
	import { toIsoDate } from '@ziga/shared/dates';
	import { can } from '@ziga/shared/permissions';
	import { formatPhone } from '@ziga/shared/phone';
	import { CLIENT_SEARCH_STATUSES, type ClientSearchCreateData, type ClientSearchStatus } from '@ziga/shared/search-match';
	import { searchSummaryText } from '@ziga/shared/search-messages';
	import FormAlert from '#lib/components/auth/FormAlert.svelte';
	import FeatureGate from '#lib/components/FeatureGate.svelte';
	import ClientSearchForm from '#lib/components/listings/ClientSearchForm.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatusBadge from '#lib/components/properties/StatusBadge.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import EmptyState from '#lib/components/ui/empty/EmptyState.svelte';
	import { messageOf } from '#lib/auth/forms.ts';
	import { device } from '#lib/device.svelte.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import {
		acknowledgedPairs,
		clientSearchMatches,
		offerPairs,
		placeNamesOf,
		rentOffersFrom,
		saleOffersFrom,
		statusTone,
		toClientSearch,
		type ClientSearchItem,
		type OfferItem
	} from '#lib/listings/client-searches.ts';

	import { clientSearchSeen } from '#lib/listings/client-search-seen.svelte.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { GEOGRAPHY_QUERIES, LOCAL_QUERIES } from '#lib/sync/queries.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';
	import { createClientSearch } from '#lib/sync/writes.ts';

	type Row = Record<string, unknown>;
	const t = fr.clientSearches;
	const role = $derived(organizations.active?.role);
	const allowed = $derived(can(role, 'client_search.read'));
	const writable = $derived(can(role, 'client_search.manage'));
	const canAssign = $derived(role === 'director' || role === 'manager');
	const select = 'min-h-12 w-full rounded-lg border-2 border-input bg-card px-3 text-base';

	let searches = $state<ClientSearchItem[]>([]);
	let offers = $state<OfferItem[]>([]);
	let saleItems = $state<OfferItem[]>([]);
	let communes = $state<{ id: string; name: string }[]>([]);
	let neighborhoods = $state<{ id: string; name: string; communeId: string }[]>([]);
	let members = $state<{ userId: string; name: string }[]>([]);
	let leads = $state<{ id: string; name: string }[]>([]);
	let filter = $state<ClientSearchStatus | 'all'>('active');
	let adding = $state(false);
	let message = $state<string | null>(null);
	let info = $state<string | null>(null);

	onMount(() => {
		if (!allowed) return;
		const org = organizations.activeId;
		const today = toIsoDate();
		const onError = (error: Error) => (message = messageOf(error));
		const stops = [
			sync.watch<Row>(LOCAL_QUERIES.clientSearches, [org], (rows) => (searches = rows.map(toClientSearch)), onError),
			sync.watch<Row>(
				LOCAL_QUERIES.clientSearchUnits,
				[org],
				(rows) => {
					offers = rentOffersFrom(rows, today);
					offersLoaded = true;
				},
				onError
			),
			sync.watch<Row>(LOCAL_QUERIES.clientSearchSaleProperties, [org], (rows) => (saleItems = saleOffersFrom(rows, today)), onError),
			sync.watch<Row>(
				GEOGRAPHY_QUERIES.communes,
				[],
				(rows) => (communes = rows.map((r) => ({ id: String(r.id), name: String(r.name) }))),
				onError
			),
			sync.watch<Row>(
				GEOGRAPHY_QUERIES.neighborhoods,
				[],
				(rows) => (neighborhoods = rows.map((r) => ({ id: String(r.id), name: String(r.name), communeId: String(r.commune_id) }))),
				onError
			),
			sync.watch<Row>(
				LOCAL_QUERIES.members,
				[org],
				(rows) => (members = rows.map((r) => ({ userId: String(r.user_id), name: String(r.display_name ?? '') }))),
				onError
			),
			sync.watch<Row>(
				LOCAL_QUERIES.leads,
				[org],
				(rows) => (leads = rows.map((r) => ({ id: String(r.id), name: String(r.name) }))),
				onError
			)
		];
		return () => stops.forEach((stop) => stop());
	});

	const all = $derived([...offers, ...saleItems]);

	// Liste ouverte : tout ce qui correspond est vu, la pastille de la coque revient à zéro (réponse du porteur).
	let offersLoaded = $state(false);
	$effect(() => {
		const org = organizations.activeId;
		if (!org || !offersLoaded) return;
		clientSearchSeen.acknowledge(org, acknowledgedPairs(offerPairs(searches, all)));
	});
	const shown = $derived(searches.filter((s) => filter === 'all' || s.status === filter));
	const countOf = (s: ClientSearchItem) => clientSearchMatches(s, all).length;
	const summaryOf = (s: ClientSearchItem) =>
		searchSummaryText({
			operation: s.criteria.operation,
			placeNames: placeNamesOf(s.criteria, communes, neighborhoods),
			bedroomsMin: s.criteria.bedroomsMin,
			budgetMax: s.criteria.budgetMax
		});

	async function add(data: ClientSearchCreateData) {
		const org = organizations.activeId;
		if (!org) return;
		message = null;
		try {
			await createClientSearch(sync.db ?? (await sync.start()), org, data);
			adding = false;
			info = t.created;
		} catch (error) {
			message = messageOf(error);
		}
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && adding) adding = false;
	}
</script>

<svelte:window onkeydown={onKeydown} />

<PageHeader title={t.title} subtitle={role === 'field_agent' ? t.subtitleAgent : t.subtitle}>
	{#snippet actions()}
		{#if allowed && writable}
			<FeatureGate key="leads.client_searches">
				<Button onclick={() => (adding = true)} data-testid="noter-recherche"><Plus aria-hidden="true" />{t.add}</Button>
			</FeatureGate>
		{/if}
	{/snippet}
</PageHeader>

<main class="page space-y-4 pt-3 pb-10" data-testid="recherches-clients">
	{#if !allowed}
		<FormAlert message={t.noAccess} />
	{:else}
		<FeatureGate key="leads.client_searches">
			<FormAlert {message} />
			{#if info}<FormAlert message={info} tone="info" />{/if}
			{#if !writable}<FormAlert message={t.readOnly} tone="info" />{/if}

			{#if adding}
				<h2 class="text-lg font-semibold">{t.addTitle}</h2>
				<ClientSearchForm
					{communes}
					{neighborhoods}
					{members}
					{leads}
					{canAssign}
					submitLabel={t.save}
					onsubmit={add}
					oncancel={() => (adding = false)}
				/>
			{/if}

			<div class="max-w-xs space-y-1">
				<label for="filtre-recherches" class="block font-medium">{t.filter}</label>
				<select id="filtre-recherches" class={select} bind:value={filter}>
					<option value="all">{t.filterAll}</option>
					{#each CLIENT_SEARCH_STATUSES as s (s)}<option value={s}>{t.statuses[s]}</option>{/each}
				</select>
			</div>

			{#if !searches.length}
				<EmptyState icon={UserSearch} data-testid="aucune-recherche">{t.empty}</EmptyState>
			{:else if !shown.length}
				<EmptyState icon={UserSearch}>{t.noResult}</EmptyState>
			{:else if device.isDesktop}
				<div class="relative overflow-x-auto rounded-xl border bg-card">
					<table class="w-full text-left text-base">
						<thead class="border-b text-muted-foreground">
							<tr>
								<th class="px-4 py-3 font-medium">{t.name}</th>
								<th class="px-4 py-3 font-medium">{t.title}</th>
								<th class="px-4 py-3 font-medium">{t.matchesTitle}</th>
								<th class="px-4 py-3 font-medium">{t.status}</th>
							</tr>
						</thead>
						<tbody class="divide-y">
							{#each shown as s (s.id)}
								<tr data-testid="ligne-recherche" data-statut={s.status}>
									<td class="px-4 py-3">
										<a class="font-medium underline-offset-2 hover:underline" href={resolve('/app/recherches-clients/[id]', { id: s.id })}
											>{s.name}</a
										>
										{#if s.phone}<span class="block text-base text-muted-foreground tabular-nums">{formatPhone(s.phone)}</span>{/if}
									</td>
									<td class="px-4 py-3">{summaryOf(s)}</td>
									<td class="px-4 py-3" data-testid="nombre-logements">{t.matches(countOf(s))}</td>
									<td class="px-4 py-3"><StatusBadge label={t.statuses[s.status]} tone={statusTone(s.status)} /></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<ul class="grid gap-3 md:grid-cols-2">
					{#each shown as s (s.id)}
						<li data-testid="ligne-recherche" data-statut={s.status}>
							<a
								class="block h-full space-y-2 rounded-xl border bg-card p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
								href={resolve('/app/recherches-clients/[id]', { id: s.id })}
							>
								<span class="flex flex-wrap items-center justify-between gap-2">
									<span class="font-semibold break-words">{s.name}</span>
									<StatusBadge label={t.statuses[s.status]} tone={statusTone(s.status)} />
								</span>
								<span class="block text-base break-words">{summaryOf(s)}</span>
								<span class="block text-base text-muted-foreground" data-testid="nombre-logements">{t.matches(countOf(s))}</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
			{#snippet fallback()}<FormAlert message={t.disabled} />{/snippet}
		</FeatureGate>
	{/if}
</main>
