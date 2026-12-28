<script lang="ts">
	/**
	 * Fiche d'une recherche de client (lot 12 bis) : critères, statut (passages libres, réouverture comprise, chaque
	 * changement journalisé par le serveur), mention de recontact, agent affecté, et les logements de l'organisation qui
	 * correspondent : prix connu d'abord, puis « Prix à confirmer ». « Prévenir par WhatsApp » ouvre WhatsApp avec un
	 * message pré-rempli, seulement si le client accepte d'être recontacté. Aucun envoi automatique par la plateforme.
	 */
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { MessageCircle, UserSearch } from '@lucide/svelte';
	import { formatDate, toIsoDate } from '@ziga/shared/dates';
	import { whatsappUrl } from '@ziga/shared/listings';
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
	import { fr } from '#lib/i18n/fr.ts';
	import {
		canNotify,
		clientSearchMatches,
		placeNamesOf,
		rentOffersFrom,
		saleOffersFrom,
		statusTone,
		toClientSearch,
		whatsappNotice,
		type ClientSearchItem,
		type OfferItem
	} from '#lib/listings/client-searches.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { GEOGRAPHY_QUERIES, LOCAL_QUERIES } from '#lib/sync/queries.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';
	import { updateClientSearch } from '#lib/sync/writes.ts';

	type Row = Record<string, unknown>;
	const t = fr.clientSearches;
	const id = $derived(page.params.id ?? '');
	const role = $derived(organizations.active?.role);
	const allowed = $derived(can(role, 'client_search.read'));
	const writable = $derived(can(role, 'client_search.manage'));
	const canAssign = $derived(role === 'director' || role === 'manager');
	const select = 'min-h-12 w-full rounded-lg border-2 border-input bg-card px-3 text-base';

	let search = $state<ClientSearchItem | null>(null);
	let loaded = $state(false);
	let offers = $state<OfferItem[]>([]);
	let saleItems = $state<OfferItem[]>([]);
	let communes = $state<{ id: string; name: string }[]>([]);
	let neighborhoods = $state<{ id: string; name: string; communeId: string }[]>([]);
	let members = $state<{ userId: string; name: string }[]>([]);
	let leads = $state<{ id: string; name: string }[]>([]);
	let editing = $state(false);
	let message = $state<string | null>(null);
	let info = $state<string | null>(null);

	onMount(() => {
		if (!allowed) return;
		const org = organizations.activeId;
		const today = toIsoDate();
		const onError = (error: Error) => (message = messageOf(error));
		const stops = [
			sync.watch<Row>(
				LOCAL_QUERIES.clientSearch,
				[org, id],
				(rows) => {
					search = rows[0] ? toClientSearch(rows[0]) : null;
					loaded = true;
				},
				onError
			),
			sync.watch<Row>(LOCAL_QUERIES.clientSearchUnits, [org], (rows) => (offers = rentOffersFrom(rows, today)), onError),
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

	const matches = $derived(search ? clientSearchMatches(search, [...offers, ...saleItems]) : []);
	const summary = $derived(
		search
			? searchSummaryText({
					operation: search.criteria.operation,
					placeNames: placeNamesOf(search.criteria, communes, neighborhoods),
					bedroomsMin: search.criteria.bedroomsMin,
					budgetMax: search.criteria.budgetMax
				})
			: ''
	);
	const agentName = $derived(members.find((m) => m.userId === search?.assignedMemberId)?.name ?? t.noAgent);

	async function change(patch: Parameters<typeof updateClientSearch>[3], done = t.saved) {
		const org = organizations.activeId;
		if (!org || !search) return;
		message = null;
		try {
			await updateClientSearch(sync.db ?? (await sync.start()), org, search.id, patch);
			info = done;
		} catch (error) {
			message = messageOf(error);
		}
	}

	async function save(data: ClientSearchCreateData) {
		await change({
			criteria: data.criteria,
			name: data.name,
			phone: data.phone,
			leadId: data.leadId,
			...(canAssign ? { assignedMemberId: data.assignedMemberId } : {}),
			contactConsentAt: data.contactConsentAt
		});
		editing = false;
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && editing) editing = false;
	}
</script>

<svelte:window onkeydown={onKeydown} />

<PageHeader title={search?.name ?? t.title} subtitle={summary} />

<main class="page space-y-4 pt-3 pb-10" data-testid="recherche-client">
	{#if !allowed}
		<FormAlert message={t.noAccess} />
	{:else}
		<FeatureGate key="leads.client_searches">
			<FormAlert {message} />
			{#if info}<FormAlert message={info} tone="info" />{/if}
			{#if loaded && !search}
				<FormAlert message={t.empty} />
			{:else if search}
				{#if editing}
					<h2 class="text-lg font-semibold">{t.edit}</h2>
					<ClientSearchForm
						initial={search}
						{communes}
						{neighborhoods}
						{members}
						{leads}
						{canAssign}
						submitLabel={t.save}
						onsubmit={save}
						oncancel={() => (editing = false)}
					/>
				{:else}
					<section class="space-y-3 rounded-2xl border bg-card p-4 md:p-6">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<StatusBadge label={t.statuses[search.status]} tone={statusTone(search.status)} />
							{#if writable}<Button variant="outline" onclick={() => (editing = true)}>{t.edit}</Button>{/if}
						</div>
						{#if search.phone}<p class="text-base tabular-nums">{formatPhone(search.phone)}</p>{/if}
						<p class="text-base" data-testid="recherche-client-mention">
							{search.contactConsentAt ? t.consentGiven(formatDate(search.contactConsentAt)) : t.consentMissing}
						</p>
						<p class="text-base">{t.agent} : {agentName}</p>
						{#if writable}
							<div class="max-w-xs space-y-1">
								<label for="statut-recherche" class="block font-medium">{t.status}</label>
								<select
									id="statut-recherche"
									class={select}
									value={search.status}
									onchange={(e) => change({ status: (e.currentTarget as HTMLSelectElement).value as ClientSearchStatus })}
								>
									{#each CLIENT_SEARCH_STATUSES as s (s)}<option value={s}>{t.statuses[s]}</option>{/each}
								</select>
							</div>
						{/if}
					</section>
				{/if}

				<section class="space-y-3">
					<h2 class="text-xl font-semibold">{t.matchesTitle}</h2>
					{#if !matches.length}
						<EmptyState icon={UserSearch} data-testid="aucun-logement">{t.noMatches}</EmptyState>
					{:else}
						<ul class="grid gap-3 md:grid-cols-2" data-testid="logements-correspondants">
							{#each matches as m (m.item.offer.unitId ?? m.item.offer.propertyId)}
								{@const wa =
									canNotify(search) && search.phone
										? whatsappUrl(search.phone, whatsappNotice(search, m, page.url.origin, organizations.active?.name ?? ''))
										: null}
								<li
									class="space-y-2 rounded-xl border bg-card p-4"
									data-testid="logement-correspondant"
									data-prix-a-confirmer={m.priceToConfirm}
								>
									<p class="font-semibold break-words">{m.item.label}</p>
									{#if m.item.place}<p class="text-base">{m.item.place}</p>{/if}
									<p class="flex flex-wrap gap-2 text-base">
										{#if m.priceToConfirm}<StatusBadge label={t.priceToConfirm} tone="warning" />{/if}
										{#if m.result.kind === 'similar'}<StatusBadge label={t.similar} tone="secondary" />{/if}
										<StatusBadge label={m.item.listing ? t.published : t.notPublished} tone={m.item.listing ? 'success' : 'secondary'} />
									</p>
									{#if m.result.detail}<p class="text-base text-muted-foreground">{m.result.detail}</p>{/if}
									{#if wa}
										<!-- eslint-disable svelte/no-navigation-without-resolve -- lien externe (wa.me) -->
										<a
											class="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 font-semibold text-primary-foreground"
											href={wa}
											target="_blank"
											rel="noopener"
											data-testid="prevenir-whatsapp"><MessageCircle class="size-5" aria-hidden="true" />{t.notify}</a
										>
										<!-- eslint-enable svelte/no-navigation-without-resolve -->
									{/if}
								</li>
							{/each}
						</ul>
					{/if}
				</section>
			{/if}
			{#snippet fallback()}<FormAlert message={t.disabled} />{/snippet}
		</FeatureGate>
	{/if}
</main>
