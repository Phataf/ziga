<script lang="ts">
	/**
	 * Annonces de l'organisation (lot 12) : lues sur l'appareil, sans appel réseau, avec leur état (en ligne, en
	 * préparation, suspendue et sa cause, retirée), leur prix et leur nombre de prospects. Cartes sur téléphone et
	 * tablette, tableau sur ordinateur. On publie depuis la fiche du bien (bouton « Publier » d'une unité libre).
	 */
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { formatDate } from '@ziga/shared/dates';
	import { LISTING_VISIBILITIES, type ListingVisibility } from '@ziga/shared/listings';
	import { formatFcfa } from '@ziga/shared/money';
	import { can } from '@ziga/shared/permissions';
	import FormAlert from '#lib/components/auth/FormAlert.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatusBadge from '#lib/components/properties/StatusBadge.svelte';
	import { messageOf } from '#lib/auth/forms.ts';
	import { device } from '#lib/device.svelte.ts';
	import { features } from '#lib/features/features.svelte.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { listingStateLabel, listingTone, toListing, type ListingItem } from '#lib/listings/views.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { LOCAL_QUERIES } from '#lib/sync/queries.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';

	type Row = Record<string, unknown>;
	type Item = ListingItem & { place: string; leadCount: number };
	const t = fr.listings;
	const role = $derived(organizations.active?.role);
	const select = 'min-h-12 w-full rounded-lg border-2 border-input bg-card px-3 text-base';

	let items = $state<Item[]>([]);
	let filter = $state<ListingVisibility | 'all'>('all');
	let message = $state<string | null>(null);

	onMount(() =>
		sync.watch<Row>(
			LOCAL_QUERIES.listings,
			[organizations.activeId],
			(rows) =>
				(items = rows.map((r) => ({
					...toListing(r),
					place: [r.property_name, r.unit_label].filter(Boolean).join(' · '),
					leadCount: Number(r.lead_count ?? 0)
				}))),
			(error) => (message = messageOf(error))
		)
	);

	const shown = $derived(items.filter((l) => filter === 'all' || l.visibility === filter));
	const price = (l: Item) => (l.price === null ? t.noPrice : `${formatFcfa(l.price)}${l.operation === 'rent' ? t.perMonth : ''}`);
	const since = (l: Item) =>
		l.visibility === 'published' && l.publishedAt
			? t.publishedOn(formatDate(l.publishedAt.slice(0, 10)))
			: l.visibility === 'suspended' && l.suspendedAt
				? t.suspendedSince(formatDate(l.suspendedAt.slice(0, 10)))
				: null;
</script>

<PageHeader title={t.title} subtitle={t.subtitle} />

<main class="page space-y-4 pt-3 pb-10" data-testid="annonces">
	<FormAlert {message} />
	{#if !can(role, 'listing.publish')}
		<p class="rounded-xl border bg-card p-4 text-base text-muted-foreground">{t.readOnly}</p>
	{:else if !features.isEnabled('listings.publication')}
		<p class="rounded-xl border bg-card p-4 text-base text-muted-foreground" data-testid="publication-fermee">{t.disabled}</p>
	{/if}

	<div class="max-w-xs space-y-1">
		<label for="filtre-etat" class="block font-medium">{t.filter}</label>
		<select id="filtre-etat" class={select} bind:value={filter} data-testid="filtre-etat">
			<option value="all">{t.filterAll}</option>
			{#each LISTING_VISIBILITIES as v (v)}<option value={v}>{t.visibility[v]}</option>{/each}
		</select>
	</div>

	{#if !items.length}
		<p class="rounded-xl border bg-card p-4 text-base text-muted-foreground" data-testid="aucune-annonce">{t.empty}</p>
	{:else if !shown.length}
		<p class="rounded-xl border bg-card p-4 text-base text-muted-foreground">{t.noResult}</p>
	{:else if device.isDesktop}
		<div class="relative overflow-x-auto rounded-xl border bg-card">
			<table class="w-full text-left text-base">
				<thead class="border-b text-muted-foreground">
					<tr>
						<th class="px-4 py-3 font-medium">{t.fieldTitle}</th>
						<th class="px-4 py-3 font-medium">{t.target}</th>
						<th class="px-4 py-3 font-medium">{t.price}</th>
						<th class="px-4 py-3 font-medium">{t.state}</th>
						<th class="px-4 py-3 font-medium">{fr.leads.title}</th>
					</tr>
				</thead>
				<tbody class="divide-y">
					{#each shown as l (l.id)}
						<tr data-testid="ligne-annonce" data-reference={l.reference} data-etat={l.visibility}>
							<td class="px-4 py-3">
								<a class="font-medium underline-offset-2 hover:underline" href={resolve('/app/annonces/[id]', { id: l.id })}>{l.title}</a>
								<span class="block text-sm text-muted-foreground">{t.reference(l.reference)}</span>
							</td>
							<td class="px-4 py-3">{l.place}</td>
							<td class="px-4 py-3 tabular-nums">{price(l)}</td>
							<td class="px-4 py-3">
								<StatusBadge label={listingStateLabel(l)} tone={listingTone(l.visibility)} />
								{#if since(l)}<span class="mt-1 block text-sm text-muted-foreground">{since(l)}</span>{/if}
							</td>
							<td class="px-4 py-3">{t.leadsCount(l.leadCount)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<ul class="grid gap-3 md:grid-cols-2">
			{#each shown as l (l.id)}
				<li data-testid="ligne-annonce" data-reference={l.reference} data-etat={l.visibility}>
					<a
						class="block h-full space-y-2 rounded-xl border bg-card p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
						href={resolve('/app/annonces/[id]', { id: l.id })}
					>
						<span class="block font-semibold break-words">{l.title}</span>
						<span class="block text-base break-words text-muted-foreground">{l.place}</span>
						<span class="block text-base font-medium tabular-nums">{price(l)}</span>
						<StatusBadge label={listingStateLabel(l)} tone={listingTone(l.visibility)} />
						{#if since(l)}<span class="block text-sm text-muted-foreground">{since(l)}</span>{/if}
						<span class="block text-sm text-muted-foreground">{t.reference(l.reference)} · {t.leadsCount(l.leadCount)}</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</main>
