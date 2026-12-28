<script lang="ts">
	/**
	 * Back-office des demandes de recherche de la vitrine (lot 12 bis) : réglages des alertes (lus par tout le
	 * back-office, modifiés par l'administrateur général, motif journalisé), chiffres du mois sans aucune donnée
	 * personnelle, assistance à un visiteur (administrateur général et assistance : demandes d'un numéro, arrêt, renvoi
	 * du lien, chaque geste avec son motif). Aucune organisation ne voit ces demandes.
	 */
	import { onMount } from 'svelte';
	import { formatDate } from '@ziga/shared/dates';
	import { formatFcfa } from '@ziga/shared/money';
	import { SEARCH_ALERT_DEFAULTS, searchAlertSettingsSchema, type SearchAlertSettings } from '@ziga/shared/search-match';
	import FormAlert from '#lib/components/auth/FormAlert.svelte';
	import PhoneField from '#lib/components/auth/PhoneField.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { adminCall, allowed } from '#lib/admin/admin.ts';
	import { messageOf, phoneOf } from '#lib/auth/forms.ts';
	import { fr } from '#lib/i18n/fr.ts';

	interface Stats {
		month: string;
		[key: string]: number | string;
	}
	interface SupportRow {
		id: string;
		status: 'pending_verification' | 'active' | 'paused' | 'stopped' | 'anonymized';
		operation: 'rent' | 'sale';
		createdAt: string;
		messagesSent: number;
	}
	const t = fr.searchAdmin;
	const canSettings = $derived(allowed('search_alerts.settings'));
	const canSupport = $derived(allowed('search_alerts.support'));
	const KEYS = Object.keys(SEARCH_ALERT_DEFAULTS) as (keyof SearchAlertSettings)[];
	const STAT_KEYS = [
		'active',
		'paused',
		'pending',
		'stopped',
		'stoppedThisMonth',
		'anonymized',
		'messages',
		'sms',
		'push',
		'matchesSent',
		'interested'
	] as const;

	let settings = $state<Record<string, string>>({});
	let reason = $state('');
	let month = $state(new Date().toISOString().slice(0, 7));
	let stats = $state<Stats | null>(null);
	let phone = $state('');
	let country = $state('226');
	let supportReason = $state('');
	let found = $state<SupportRow[] | null>(null);
	let message = $state<string | null>(null);
	let info = $state<string | null>(null);
	let busy = $state(false);

	async function load() {
		try {
			const s = await adminCall<{ settings: SearchAlertSettings }>('GET', '/search-alerts/settings');
			settings = Object.fromEntries(KEYS.map((k) => [k, String(s.settings[k])]));
			await loadStats();
		} catch (error) {
			message = messageOf(error);
		}
	}
	async function loadStats() {
		stats = await adminCall<Stats>('GET', `/search-alerts/stats?month=${month}`);
	}
	onMount(load);

	async function run(action: () => Promise<void>, done: string) {
		message = null;
		info = null;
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

	function saveSettings(e: SubmitEvent) {
		e.preventDefault();
		const parsed = searchAlertSettingsSchema.safeParse(Object.fromEntries(KEYS.map((k) => [k, Number(settings[k])])));
		if (!parsed.success) return void (message = parsed.error.issues[0]?.message ?? fr.searchRequest.errorInvalid);
		void run(async () => {
			await adminCall('PUT', '/search-alerts/settings', { settings: parsed.data, reason });
			reason = '';
		}, t.saved);
	}

	function lookup(e: SubmitEvent) {
		e.preventDefault();
		const p = phoneOf(phone, country);
		if ('error' in p) return void (message = p.error);
		void run(async () => {
			found = (await adminCall<{ requests: SupportRow[] }>('POST', '/search-alerts/lookup', { phone: p.phone, reason: supportReason }))
				.requests;
		}, '');
	}

	const act = (id: string, action: 'stop' | 'resend-link') =>
		run(
			async () => {
				await adminCall('POST', `/search-alerts/requests/${id}/${action}`, { reason: supportReason });
				if (action === 'stop' && found) found = found.map((r) => (r.id === id ? { ...r, status: 'stopped' } : r));
			},
			action === 'stop' ? t.stopped : t.resent
		);
	const statValue = (k: string) => Number(stats?.[k] ?? 0);
</script>

<PageHeader title={t.title} subtitle={t.subtitle} />

<main class="page space-y-6 pt-3 pb-10" data-testid="admin-demandes">
	<FormAlert {message} />
	{#if info}<FormAlert message={info} tone="info" />{/if}

	<section class="space-y-3 rounded-2xl border bg-card p-4 md:p-6" data-testid="admin-demandes-chiffres">
		<div class="flex flex-wrap items-end justify-between gap-3">
			<h2 class="text-xl font-semibold">{t.statsTitle}</h2>
			<label class="block font-medium"
				>{t.month}<Input type="month" bind:value={month} onchange={() => void loadStats().catch((e) => (message = messageOf(e)))} /></label
			>
		</div>
		{#if stats}
			<dl class="grid grid-cols-2 gap-3 md:grid-cols-4">
				{#each STAT_KEYS as k (k)}
					<div class="rounded-xl border p-3">
						<dt class="text-base text-muted-foreground">{t.stats[k]}</dt>
						<dd class="text-xl font-semibold tabular-nums">{statValue(k)}</dd>
					</div>
				{/each}
				<div class="rounded-xl border p-3">
					<dt class="text-base text-muted-foreground">{t.stats.costFcfa}</dt>
					<dd class="text-xl font-semibold tabular-nums">{formatFcfa(statValue('costFcfa'))}</dd>
				</div>
			</dl>
			<p class="text-base text-muted-foreground">{t.statsNote}</p>
		{/if}
	</section>

	<form class="space-y-3 rounded-2xl border bg-card p-4 md:p-6" onsubmit={saveSettings} data-testid="admin-demandes-reglages">
		<h2 class="text-xl font-semibold">{t.settingsTitle}</h2>
		<p class="text-base">{t.settingsScope}</p>
		{#if !canSettings}<p class="text-base text-muted-foreground">{t.settingsReadOnly}</p>{/if}
		<div class="grid gap-3 md:grid-cols-2">
			{#each KEYS as k (k)}
				<label class="block font-medium"
					>{t.settings[k]}<Input bind:value={settings[k]} inputmode="numeric" disabled={!canSettings} /></label
				>
			{/each}
		</div>
		{#if canSettings}
			<label class="block font-medium"
				>{t.reason}<Input bind:value={reason} required minlength={5} /><span class="block text-base text-muted-foreground"
					>{t.reasonHint}</span
				></label
			>
			<Button type="submit" disabled={busy}>{t.save}</Button>
		{/if}
	</form>

	<section class="space-y-3 rounded-2xl border bg-card p-4 md:p-6" data-testid="admin-demandes-assistance">
		<h2 class="text-xl font-semibold">{t.supportTitle}</h2>
		{#if !canSupport}
			<p class="text-base text-muted-foreground">{t.noAccess}</p>
		{:else}
			<p class="text-base">{t.supportHint}</p>
			<form class="grid gap-3 md:grid-cols-2" onsubmit={lookup}>
				<PhoneField id="assistance-numero" label={t.phone} bind:value={phone} bind:country />
				<label class="block font-medium"
					>{t.reason}<Input bind:value={supportReason} required minlength={5} /><span class="block text-base text-muted-foreground"
						>{t.reasonHint}</span
					></label
				>
				<div><Button type="submit" disabled={busy}>{t.lookup}</Button></div>
			</form>
			{#if found}
				{#if !found.length}
					<p class="text-base" data-testid="admin-demandes-aucune">{t.none}</p>
				{:else}
					<ul class="space-y-2" data-testid="admin-demandes-resultats">
						{#each found as r (r.id)}
							<li class="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
								<span class="text-base"
									>{fr.searchRequest.statuses[r.status]} · {r.operation === 'sale' ? fr.nav.buy : fr.nav.rent} · {t.created(
										formatDate(r.createdAt)
									)} ·
									{t.messagesSent(r.messagesSent)}</span
								>
								{#if r.status === 'active' || r.status === 'paused'}
									<span class="flex flex-wrap gap-2">
										<Button variant="outline" disabled={busy} onclick={() => act(r.id, 'resend-link')}>{t.resend}</Button>
										<Button variant="outline" disabled={busy} onclick={() => act(r.id, 'stop')}>{t.stop}</Button>
									</span>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		{/if}
	</section>
</main>
