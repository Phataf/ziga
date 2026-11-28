<script lang="ts">
	/**
	 * Notification des nouveaux prospects (lot 12) : chaque prospect « nouveau » qui arrive par la synchronisation
	 * pendant que l'application est ouverte s'annonce, jusqu'à ce que la personne la ferme (Échap) ; tant qu'il reste
	 * des prospects « nouveaux », un lien « N nouveaux prospects ». Lu dans la base de l'appareil, pour l'organisation
	 * active et ce que la personne reçoit (l'agent de terrain : les siens ; le profil lecture : aucun).
	 */
	import { MessageSquareText, X } from '@lucide/svelte';
	import { resolve } from '$app/paths';
	import { can } from '@ziga/shared/permissions';
	import { features } from '#lib/features/features.svelte.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { arrivedLeads } from '#lib/listings/views.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { LOCAL_QUERIES } from '#lib/sync/queries.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';
	import { cn } from '#lib/utils.ts';

	let { class: className = '' }: { class?: string } = $props();
	const t = fr.leads;
	type Row = { id: string; name: string; status: string; listing_title: string | null };

	let rows = $state<Row[]>([]);
	let notice = $state<{ id: string; text: string } | null>(null);
	const enabled = $derived(can(organizations.active?.role, 'lead.manage') && features.isEnabled('leads.contact_form'));

	$effect(() => {
		const id = organizations.activeId;
		if (!id || !enabled) return;
		let seen: Set<string> | null = null;
		return sync.watch<Row>(LOCAL_QUERIES.newLeads, [id], (next) => {
			const arrived = arrivedLeads(
				seen,
				next.map((r) => ({ id: String(r.id), status: String(r.status) as 'new' }))
			);
			if (arrived.length === 1) {
				const r = next.find((x) => String(x.id) === arrived[0])!;
				notice = { id: String(r.id), text: t.notification(String(r.name), r.listing_title ? String(r.listing_title) : null) };
			} else if (arrived.length > 1) {
				notice = { id: '', text: t.notificationMany(arrived.length) };
			}
			seen = new Set([...(seen ?? []), ...next.map((r) => String(r.id))]);
			rows = next;
		});
	});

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
		data-testid="prospect-notification"
	>
		<MessageSquareText class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
		<div class="min-w-0 flex-1 space-y-1">
			<p class="text-base font-semibold break-words">{notice.text}</p>
			<a
				class="inline-flex min-h-11 items-center text-base font-medium underline"
				href={notice.id ? resolve('/app/prospects/[id]', { id: notice.id }) : resolve('/app/prospects')}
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
{#if rows.length > 0}
	<a
		class={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-info-foreground underline', className)}
		href={resolve('/app/prospects')}
		data-testid="prospects-nouveaux"
	>
		<MessageSquareText class="size-4" aria-hidden="true" />{t.newCount(rows.length)}
	</a>
{/if}
