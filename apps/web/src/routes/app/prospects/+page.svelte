<script lang="ts">
	/**
	 * Prospects (lot 12) : lus sur l'appareil, sans appel réseau ; la direction et la gestion voient tous ceux de
	 * l'organisation, l'agent de terrain ceux qui lui sont affectés, le profil lecture aucun (Q5). Filtre par statut ;
	 * cartes sur téléphone et tablette, tableau sur ordinateur. « Noter un prospect » enregistre un échange WhatsApp ou
	 * un appel, hors connexion compris (envoyé à la synchronisation) : un clic sur WhatsApp n'en crée jamais.
	 */
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { MessageSquareText, Plus } from '@lucide/svelte';
	import { newId } from '@ziga/shared/ids';
	import { LEAD_STATUSES, manualLeadSchema, type LeadStatus } from '@ziga/shared/listings';
	import { can } from '@ziga/shared/permissions';
	import { formatPhone } from '@ziga/shared/phone';
	import FormAlert from '#lib/components/auth/FormAlert.svelte';
	import PhoneField from '#lib/components/auth/PhoneField.svelte';
	import FeatureGate from '#lib/components/FeatureGate.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatusBadge from '#lib/components/properties/StatusBadge.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import EmptyState from '#lib/components/ui/empty/EmptyState.svelte';
	import { messageOf, phoneOf } from '#lib/auth/forms.ts';
	import { device } from '#lib/device.svelte.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { filterLeads, leadReceived, leadTone, toLead, toListing, type LeadItem, type ListingItem } from '#lib/listings/views.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { LOCAL_QUERIES } from '#lib/sync/queries.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';
	import { createManualLead } from '#lib/sync/writes.ts';

	type Row = Record<string, unknown>;
	type Item = LeadItem & { listingTitle: string | null };
	const t = fr.leads;
	const role = $derived(organizations.active?.role);
	const allowed = $derived(can(role, 'lead.manage'));
	const select = 'min-h-12 w-full rounded-lg border-2 border-input bg-card px-3 text-base';

	let items = $state<Item[]>([]);
	let listings = $state<ListingItem[]>([]);
	let filter = $state<LeadStatus | 'all'>('all');
	let message = $state<string | null>(null);
	let info = $state<string | null>(null);

	// Prospect noté à la main.
	let adding = $state(false);
	let source = $state<'whatsapp' | 'call'>('whatsapp');
	let name = $state('');
	let phone = $state('');
	let country = $state('226');
	let note = $state('');
	let listingId = $state('');
	let errors = $state<Record<string, string>>({});

	onMount(() => {
		if (!allowed) return;
		const org = organizations.activeId;
		const onError = (error: Error) => (message = messageOf(error));
		const stops = [
			sync.watch<Row>(
				LOCAL_QUERIES.leads,
				[org],
				(rows) => (items = rows.map((r) => ({ ...toLead(r), listingTitle: r.listing_title ? String(r.listing_title) : null }))),
				onError
			),
			sync.watch<Row>(
				LOCAL_QUERIES.listings,
				[org],
				(rows) => (listings = rows.map(toListing).filter((l) => l.visibility !== 'archived')),
				onError
			)
		];
		return () => stops.forEach((stop) => stop());
	});

	const shown = $derived(filterLeads(items, filter) as Item[]);
	const received = (l: Item) => leadReceived(l);

	function openAdd() {
		source = 'whatsapp';
		name = '';
		phone = '';
		note = '';
		listingId = '';
		errors = {};
		adding = true;
	}

	async function add(e: SubmitEvent) {
		e.preventDefault();
		errors = {};
		message = null;
		const p = phoneOf(phone, country);
		if ('error' in p) return void (errors = { phone: p.error });
		const parsed = manualLeadSchema.safeParse({ id: newId(), listingId: listingId || null, source, name, phone: p.phone, message: note });
		if (!parsed.success) {
			errors = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
			return;
		}
		const org = organizations.activeId;
		if (!org) return;
		try {
			await createManualLead(sync.db ?? (await sync.start()), org, parsed.data);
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
		{#if allowed}
			<FeatureGate key="leads.contact_form">
				<Button onclick={openAdd} data-testid="noter-prospect"><Plus aria-hidden="true" />{t.add}</Button>
			</FeatureGate>
		{/if}
	{/snippet}
</PageHeader>

<main class="page space-y-4 pt-3 pb-10" data-testid="prospects">
	{#if !allowed}
		<FormAlert message={t.noAccess} />
	{:else}
		<FeatureGate key="leads.contact_form">
			<FormAlert {message} />
			{#if info}<FormAlert message={info} tone="info" />{/if}

			{#if adding}
				<form class="space-y-4 rounded-2xl border bg-card p-4 md:p-6" onsubmit={add} data-testid="formulaire-prospect">
					<h2 class="text-lg font-semibold">{t.addTitle}</h2>
					<p class="text-base text-muted-foreground">{t.addHint}</p>
					<fieldset class="space-y-2">
						<legend class="font-medium">{t.source}</legend>
						<div class="flex flex-wrap gap-4">
							{#each ['whatsapp', 'call'] as const as s (s)}
								<label class="flex min-h-11 items-center gap-2 text-base">
									<input type="radio" name="source" value={s} bind:group={source} class="size-5" />{t.sources[s]}
								</label>
							{/each}
						</div>
					</fieldset>
					<div class="grid gap-4 md:grid-cols-2">
						<div class="space-y-1">
							<label for="prospect-nom" class="block font-medium">{t.name}</label>
							<Input id="prospect-nom" bind:value={name} autocomplete="off" aria-invalid={errors.name ? 'true' : undefined} />
							{#if errors.name}<p class="text-base text-destructive">{errors.name}</p>{/if}
						</div>
						<PhoneField id="prospect-telephone" label={t.phone} bind:value={phone} bind:country error={errors.phone} />
					</div>
					<div class="space-y-1">
						<label for="prospect-annonce" class="block font-medium">{t.listingField}</label>
						<select id="prospect-annonce" class={select} bind:value={listingId}>
							<option value="">{t.noListing}</option>
							{#each listings as l (l.id)}<option value={l.id}>{l.title} · {l.reference}</option>{/each}
						</select>
					</div>
					<div class="space-y-1">
						<label for="prospect-message" class="block font-medium">{t.messageField}</label>
						<textarea
							id="prospect-message"
							bind:value={note}
							rows="3"
							maxlength="1000"
							class="block w-full rounded-lg border-2 border-input bg-card px-3 py-2 text-base"></textarea>
					</div>
					<div class="flex flex-wrap gap-3">
						<Button type="submit">{t.create}</Button>
						<Button type="button" variant="outline" onclick={() => (adding = false)}>{t.cancel}</Button>
					</div>
				</form>
			{/if}

			<div class="max-w-xs space-y-1">
				<label for="filtre-statut" class="block font-medium">{t.filter}</label>
				<select id="filtre-statut" class={select} bind:value={filter} data-testid="filtre-statut">
					<option value="all">{t.filterAll}</option>
					{#each LEAD_STATUSES as s (s)}<option value={s}>{t.statuses[s]}</option>{/each}
				</select>
			</div>

			{#if !items.length}
				<EmptyState icon={MessageSquareText} data-testid="aucun-prospect">{t.empty}</EmptyState>
			{:else if !shown.length}
				<EmptyState icon={MessageSquareText}>{t.noResult}</EmptyState>
			{:else if device.isDesktop}
				<div class="relative overflow-x-auto rounded-xl border bg-card">
					<table class="w-full text-left text-base">
						<thead class="border-b text-muted-foreground">
							<tr>
								<th class="px-4 py-3 font-medium">{t.name}</th>
								<th class="px-4 py-3 font-medium">{t.listing}</th>
								<th class="px-4 py-3 font-medium">{t.source}</th>
								<th class="px-4 py-3 font-medium">{t.status}</th>
							</tr>
						</thead>
						<tbody class="divide-y">
							{#each shown as l (l.id)}
								<tr data-testid="ligne-prospect" data-statut={l.status}>
									<td class="px-4 py-3">
										<a class="font-medium underline-offset-2 hover:underline" href={resolve('/app/prospects/[id]', { id: l.id })}
											>{l.name}</a
										>
										<span class="block text-base text-muted-foreground tabular-nums">{formatPhone(l.phone)} · {received(l)}</span>
									</td>
									<td class="px-4 py-3">{l.listingTitle ?? t.noListing}</td>
									<td class="px-4 py-3">{t.sources[l.source]}</td>
									<td class="px-4 py-3"><StatusBadge label={t.statuses[l.status]} tone={leadTone(l.status)} /></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<ul class="grid gap-3 md:grid-cols-2">
					{#each shown as l (l.id)}
						<li data-testid="ligne-prospect" data-statut={l.status}>
							<a
								class="block h-full space-y-2 rounded-xl border bg-card p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
								href={resolve('/app/prospects/[id]', { id: l.id })}
							>
								<span class="flex flex-wrap items-center justify-between gap-2">
									<span class="font-semibold break-words">{l.name}</span>
									<StatusBadge label={t.statuses[l.status]} tone={leadTone(l.status)} />
								</span>
								<span class="block text-base break-words">{l.listingTitle ?? t.noListing}</span>
								<span class="block text-base text-muted-foreground tabular-nums"
									>{formatPhone(l.phone)} · {t.sources[l.source]} · {received(l)}</span
								>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
			{#snippet fallback()}<FormAlert message={t.disabled} />{/snippet}
		</FeatureGate>
	{/if}
</main>
