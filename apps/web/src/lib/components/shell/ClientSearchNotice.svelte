<script lang="ts">
	/**
	 * Recherches des clients dans la coque (lot 12 bis, décision du porteur), même mécanisme que les prospects du lot 12 :
	 * base locale surveillée, appareil ouvert, pas de centre de notifications.
	 * - Pastille « Recherches clients (N) » : nouveautés non vues, comme celle des prospects ; recherches en cours qui ont au
	 *   moins un logement correspondant apparu depuis la dernière ouverture de la liste sur cet appareil.
	 * - Alerte quand une unité devient disponible et correspond à une recherche en cours : une seule fois par couple
	 *   (recherche, unité) et par appareil (mémoire gardée dans le navigateur, par organisation) ; jamais au premier passage
	 *   ni pour une recherche qui vient d'être notée. Échap la ferme.
	 */
	import { UserSearch, X } from '@lucide/svelte';
	import { resolve } from '$app/paths';
	import { toIsoDate } from '@ziga/shared/dates';
	import { can } from '@ziga/shared/permissions';
	import { features } from '#lib/features/features.svelte.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { clientSearchSeen } from '#lib/listings/client-search-seen.svelte.ts';
	import {
		matchPairs,
		offerPairs,
		noteMatchPairs,
		rentOffersFrom,
		saleOffersFrom,
		toClientSearch,
		unseenSearchCount,
		type ClientSearchItem,
		type MatchMemory,
		type OfferItem
	} from '#lib/listings/client-searches.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { LOCAL_QUERIES } from '#lib/sync/queries.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';
	import { cn } from '#lib/utils.ts';

	let { class: className = '' }: { class?: string } = $props();
	const t = fr.clientSearches;
	type Row = Record<string, unknown>;

	let searches = $state<ClientSearchItem[]>([]);
	let units = $state<OfferItem[] | null>(null);
	let sales = $state<OfferItem[]>([]);
	let notice = $state<{ id: string; text: string } | null>(null);
	const enabled = $derived(can(organizations.active?.role, 'client_search.read') && features.isEnabled('leads.client_searches'));

	const memoryKey = (org: string) => `ziga:recherches-clients:${org}`;
	function readMemory(org: string): MatchMemory | null {
		try {
			const raw = localStorage.getItem(memoryKey(org));
			return raw ? (JSON.parse(raw) as MatchMemory) : null;
		} catch {
			return null;
		}
	}
	function writeMemory(org: string, memory: MatchMemory) {
		try {
			localStorage.setItem(memoryKey(org), JSON.stringify(memory));
		} catch {
			// Stockage indisponible (navigation privée) : l'alerte pourra revenir, rien d'autre.
		}
	}

	$effect(() => {
		const id = organizations.activeId;
		if (!id || !enabled) return;
		const today = toIsoDate();
		const stops = [
			sync.watch<Row>(LOCAL_QUERIES.clientSearches, [id], (rows) => (searches = rows.map(toClientSearch))),
			sync.watch<Row>(LOCAL_QUERIES.clientSearchUnits, [id], (rows) => (units = rentOffersFrom(rows, today))),
			sync.watch<Row>(LOCAL_QUERIES.clientSearchSaleProperties, [id], (rows) => (sales = saleOffersFrom(rows, today)))
		];
		return () => stops.forEach((stop) => stop());
	});

	// Chaque changement de la base locale : les couples (recherche, unité) qui se correspondent, et ceux à annoncer.
	$effect(() => {
		const id = organizations.activeId;
		if (!id || !enabled || units === null) return;
		const { state, announce } = noteMatchPairs(readMemory(id), matchPairs(searches, units));
		writeMemory(id, state);
		if (announce.length === 1) {
			const s = searches.find((x) => x.id === announce[0]!.searchId);
			const u = units.find((x) => x.offer.unitId === announce[0]!.unitId);
			if (s && u) notice = { id: s.id, text: t.notification(s.name, u.label) };
		} else if (announce.length > 1) {
			notice = { id: '', text: t.notificationMany(announce.length) };
		}
	});

	// Nouveautés non vues depuis la dernière ouverture de la liste, sur cet appareil (réponse du porteur).
	const count = $derived(
		enabled && units && organizations.activeId
			? unseenSearchCount(clientSearchSeen.get(organizations.activeId), offerPairs(searches, [...units, ...sales]))
			: 0
	);

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && notice) notice = null;
	}
</script>

<svelte:window onkeydown={onKeydown} />

{#if notice}
	<div
		class={cn(
			'fixed inset-x-4 bottom-24 z-40 flex items-start gap-3 rounded-xl border border-info-foreground/30 bg-info-soft p-4 shadow-lg md:inset-x-auto md:right-6 md:bottom-6 md:w-[28rem]',
			className
		)}
		role="status"
		data-testid="recherche-client-notification"
	>
		<UserSearch class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
		<div class="min-w-0 flex-1 space-y-1">
			<p class="text-base font-semibold break-words">{notice.text}</p>
			<a
				class="inline-flex min-h-11 items-center text-base font-medium underline"
				href={notice.id ? resolve('/app/recherches-clients/[id]', { id: notice.id }) : resolve('/app/recherches-clients')}
				onclick={() => (notice = null)}>{notice.id ? t.open : t.openAll}</a
			>
		</div>
		<button
			type="button"
			class="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-md px-2 text-sm font-medium hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2"
			onclick={() => (notice = null)}
		>
			<X class="size-4" aria-hidden="true" />{t.close}
		</button>
	</div>
{/if}
{#if count > 0}
	<a
		class={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-info-foreground underline', className)}
		href={resolve('/app/recherches-clients')}
		data-testid="recherches-clients-pastille"
	>
		<UserSearch class="size-4" aria-hidden="true" />{t.badge(count)}
	</a>
{/if}
