<script lang="ts">
	/**
	 * Fiche d'un prospect (lot 12) : coordonnées (Appeler, WhatsApp), message, annonce ; suivi enregistré sur
	 * l'appareil et envoyé à la synchronisation (statut selon les passages permis, agent affecté par la direction ou la
	 * gestion, notes). Le serveur revérifie tout ; un refus apparaît dans « Modifications non acceptées ».
	 */
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { MessageCircle, Phone } from '@lucide/svelte';
	import { updateLeadSchema, whatsappUrl, type LeadStatus } from '@ziga/shared/listings';
	import { can } from '@ziga/shared/permissions';
	import { formatPhone } from '@ziga/shared/phone';
	import FormAlert from '#lib/components/auth/FormAlert.svelte';
	import FeatureGate from '#lib/components/FeatureGate.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatusBadge from '#lib/components/properties/StatusBadge.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { messageOf } from '#lib/auth/forms.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { leadReceived, leadStatusChoices, leadTone, toLead, type LeadItem } from '#lib/listings/views.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { LOCAL_QUERIES } from '#lib/sync/queries.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';
	import { updateLead } from '#lib/sync/writes.ts';

	type Row = Record<string, unknown>;
	const t = fr.leads;
	const id = $derived(page.params.id ?? '');
	const role = $derived(organizations.active?.role);
	const allowed = $derived(can(role, 'lead.manage'));
	const canAssign = $derived(role === 'director' || role === 'manager');
	const select = 'min-h-12 w-full rounded-lg border-2 border-input bg-card px-3 text-base';

	let lead = $state<(LeadItem & { listingTitle: string | null }) | null>(null);
	let loaded = $state(false);
	let agents = $state<{ userId: string; name: string }[]>([]);
	let message = $state<string | null>(null);
	let info = $state<string | null>(null);
	let status = $state<LeadStatus>('new');
	let assigned = $state('');
	let notes = $state('');
	let synced = '';

	onMount(() => {
		if (!allowed) return;
		const org = organizations.activeId;
		const onError = (error: Error) => (message = messageOf(error));
		const stops = [
			sync.watch<Row>(
				LOCAL_QUERIES.lead,
				[org, id],
				(rows) => {
					lead = rows[0] ? { ...toLead(rows[0]), listingTitle: rows[0].listing_title ? String(rows[0].listing_title) : null } : null;
					loaded = true;
				},
				onError
			),
			sync.watch<Row>(
				LOCAL_QUERIES.members,
				[org],
				(rows) =>
					(agents = rows
						.filter((r) => r.role !== 'viewer')
						.map((r) => ({ userId: String(r.user_id), name: String(r.display_name ?? '') }))),
				onError
			)
		];
		return () => stops.forEach((stop) => stop());
	});

	// Formulaire remis à la valeur de l'appareil quand la fiche change (synchronisation, autre appareil).
	$effect(() => {
		const l = lead;
		if (!l) return;
		const key = `${l.id}:${l.updatedAt}:${l.status}:${l.assignedMemberId}:${l.notes}`;
		if (key === synced) return;
		synced = key;
		status = l.status;
		assigned = l.assignedMemberId ?? '';
		notes = l.notes ?? '';
	});

	const wa = $derived(lead ? whatsappUrl(lead.phone, '') : null);

	async function save(e: SubmitEvent) {
		e.preventDefault();
		message = null;
		info = null;
		const l = lead;
		const org = organizations.activeId;
		if (!l || !org) return;
		const parsed = updateLeadSchema.safeParse({
			...(status !== l.status ? { status } : {}),
			...(canAssign && (assigned || null) !== l.assignedMemberId ? { assignedMemberId: assigned || null } : {}),
			...((notes.trim() || null) !== l.notes ? { notes } : {})
		});
		if (!parsed.success) return void (message = parsed.error.issues[0]?.message ?? null);
		try {
			await updateLead(sync.db ?? (await sync.start()), org, l.id, parsed.data);
			info = t.saved;
		} catch (error) {
			message = messageOf(error);
		}
	}
</script>

<PageHeader title={lead?.name ?? t.title} back="app/prospects" backLabel={t.back} />

<main class="page max-w-3xl space-y-4 pt-3 pb-10" data-testid="fiche-prospect">
	{#if !allowed}
		<FormAlert message={t.noAccess} />
	{:else}
		<FeatureGate key="leads.contact_form">
			<FormAlert {message} />
			{#if info}<FormAlert message={info} tone="info" />{/if}
			{#if loaded && !lead}
				<FormAlert message={t.notFound} />
			{:else if lead}
				<section class="space-y-3 rounded-2xl border bg-card p-4 md:p-6">
					<div class="flex flex-wrap items-center gap-2">
						<StatusBadge label={t.statuses[lead.status]} tone={leadTone(lead.status)} />
						<span class="text-base text-muted-foreground">{t.sources[lead.source]} · {leadReceived(lead)}</span>
					</div>
					<p class="text-lg font-semibold tabular-nums" data-testid="prospect-telephone">{formatPhone(lead.phone)}</p>
					<div class="flex flex-wrap gap-2">
						<!-- eslint-disable svelte/no-navigation-without-resolve -- liens externes (tel:, wa.me) -->
						<Button href={`tel:${lead.phone}`} data-testid="prospect-appeler"><Phone aria-hidden="true" />{t.call}</Button>
						{#if wa}
							<Button variant="whatsapp" href={wa} target="_blank" rel="noopener"><MessageCircle aria-hidden="true" />{t.whatsapp}</Button>
						{/if}
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</div>
					<div class="space-y-1">
						<h2 class="font-medium">{t.listing}</h2>
						{#if lead.listingId}
							<a class="text-base underline-offset-2 hover:underline" href={resolve('/app/annonces/[id]', { id: lead.listingId })}
								>{lead.listingTitle ?? t.listing}</a
							>
						{:else}
							<p class="text-base text-muted-foreground">{t.noListing}</p>
						{/if}
					</div>
					<div class="space-y-1">
						<h2 class="font-medium">{t.message}</h2>
						<p class="text-base break-words whitespace-pre-line" data-testid="prospect-message">{lead.message ?? t.noMessage}</p>
					</div>
				</section>

				<form class="space-y-4 rounded-2xl border bg-card p-4 md:p-6" onsubmit={save} data-testid="suivi-prospect">
					<div class="grid gap-4 md:grid-cols-2">
						<div class="space-y-1">
							<label for="prospect-statut" class="block font-medium">{t.status}</label>
							<select id="prospect-statut" class={select} bind:value={status} data-testid="prospect-statut">
								{#each leadStatusChoices(lead.status) as s (s)}<option value={s}>{t.statuses[s]}</option>{/each}
							</select>
						</div>
						{#if canAssign}
							<div class="space-y-1">
								<label for="prospect-agent" class="block font-medium">{t.assigned}</label>
								<select id="prospect-agent" class={select} bind:value={assigned} data-testid="prospect-agent">
									<option value="">{t.assignNone}</option>
									{#each agents as a (a.userId)}<option value={a.userId}>{a.name}</option>{/each}
								</select>
							</div>
						{/if}
					</div>
					<div class="space-y-1">
						<label for="prospect-notes" class="block font-medium">{t.notes}</label>
						<textarea
							id="prospect-notes"
							bind:value={notes}
							rows="4"
							maxlength="2000"
							class="block w-full rounded-lg border-2 border-input bg-card px-3 py-2 text-base"></textarea>
						<p class="text-base text-muted-foreground">{t.notesHint}</p>
					</div>
					<Button type="submit" data-testid="prospect-enregistrer">{t.save}</Button>
				</form>
			{/if}
			{#snippet fallback()}<FormAlert message={t.disabled} />{/snippet}
		</FeatureGate>
	{/if}
</main>
