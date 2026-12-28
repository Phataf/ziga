<script lang="ts">
	/**
	 * Mon logement (lot 10 ter, étape 3c) : chaque bail en cours (en vigueur ou en préavis), toutes organisations
	 * confondues : ce que je dois d'abord, en grand, puis la prochaine échéance et le contact de l'organisation. « Payer par Mobile Money » est
	 * désactivé, avec l'explication, tant que `payments.direct` est coupée pour l'organisation (décidé par le serveur).
	 */
	import { onMount } from 'svelte';
	import {
		CalendarDays,
		CircleAlert,
		CircleCheck,
		FolderOpen,
		History,
		KeyRound,
		LogOut,
		Receipt,
		ShieldCheck,
		Smartphone,
		Wrench
	} from '@lucide/svelte';
	import { formatDate, toIsoDate } from '@ziga/shared/dates';
	import { formatFcfa } from '@ziga/shared/money';
	import ContactButtons from '#lib/components/ContactButtons.svelte';
	import ListenButton from '#lib/components/ListenButton.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import RemoteState from '#lib/components/portals/RemoteState.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import EmptyState from '#lib/components/ui/empty/EmptyState.svelte';
	import ActionTile from '#lib/components/ui/tile/ActionTile.svelte';
	import { device } from '#lib/device.svelte.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { Remote } from '#lib/portals/remote.svelte.ts';
	import { placeLabel, type TenantHome } from '#lib/portals/tenant.ts';
	import { cn } from '#lib/utils.ts';
	import { spokenAmount, spokenDate } from '#lib/voice/speech.ts';

	const t = fr.tenantSpace;
	const today = toIsoDate();
	const remote = new Remote<{ homes: TenantHome[] }>('/me/portal/tenant/home');
	onMount(() => void remote.load());
	const homes = $derived(remote.data?.homes ?? []);
	const tiles = [
		{ path: 'espace/locataire/recus', icon: Receipt, label: t.tile.receipts },
		{ path: 'espace/locataire/signalements', icon: Wrench, label: t.tile.requests },
		{ path: 'espace/locataire/caution', icon: ShieldCheck, label: t.tile.deposit },
		{ path: 'espace/locataire/contrats', icon: FolderOpen, label: t.tile.contracts },
		{ path: 'espace/locataire/historique', icon: History, label: t.tile.history },
		{ path: 'espace/locataire/preavis', icon: LogOut, label: t.tile.notice }
	] as const;
</script>

<PageHeader title={t.homeTitle} subtitle={t.homeSubtitle} />

<main class="page space-y-4 pt-3 pb-10" data-testid="logement">
	<RemoteState {remote}>
		{#if !homes.length}
			<EmptyState icon={KeyRound} data-testid="logement-vide">{t.noHome}</EmptyState>
		{:else}
			<div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
				{#each homes as h (h.organizationId + h.leaseId)}
					<article
						class="space-y-4 rounded-xl border bg-card p-4 md:p-6"
						data-testid="logement-actuel"
						data-organisation={h.organizationName}
					>
						<div class="space-y-1">
							<div class="flex flex-wrap items-center gap-2">
								<h2 class="text-lg font-semibold break-words">{placeLabel(h)}</h2>
								{#if h.status === 'notice'}<Badge variant="warning">{t.inNotice}</Badge>{/if}
							</div>
							<p class="text-base break-words text-muted-foreground">{t.managedBy(h.organizationName)}</p>
						</div>
						<!-- Le chiffre de l'écran : ce que je dois (docs/UX.md §2). Couleur, icône et mot disent la même chose. -->
						<div
							class={cn(
								'flex items-center gap-3 rounded-xl p-3 sm:p-4',
								h.balance > 0 ? 'bg-danger-soft text-destructive' : 'bg-success-soft text-secondary-foreground'
							)}
						>
							{#if h.balance > 0}<CircleAlert class="size-10 shrink-0 sm:size-12" aria-hidden="true" />{:else}<CircleCheck
									class="size-10 shrink-0 sm:size-12"
									aria-hidden="true"
								/>{/if}
							<div class="min-w-0">
								<p class="text-base font-medium">{t.balance}</p>
								<p class="text-2xl leading-tight font-bold tabular-nums sm:text-3xl" data-testid="solde">
									{h.balance > 0 ? formatFcfa(h.balance) : t.upToDate}
								</p>
							</div>
						</div>
						<div class="flex items-start gap-3">
							<CalendarDays class="mt-0.5 size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
							<div class="min-w-0 text-base">
								<p class="text-muted-foreground">{h.nextDue && h.nextDue.dueOn < today ? t.lateDue : t.nextDue}</p>
								<p class="font-semibold tabular-nums" data-testid="prochaine-echeance">
									{h.nextDue ? t.nextDueOn(formatDate(h.nextDue.dueOn), formatFcfa(h.nextDue.remaining)) : t.noNextDue}
								</p>
							</div>
						</div>
						<ListenButton
							class="w-full"
							text={t.speech(
								h.balance > 0 ? spokenAmount(h.balance) : null,
								h.nextDue
									? { amount: spokenAmount(h.nextDue.remaining), date: spokenDate(h.nextDue.dueOn), late: h.nextDue.dueOn < today }
									: null
							)}
						/>
						{#if h.organizationPhone}
							<ContactButtons phone={h.organizationPhone} name={h.organizationName} message={t.whatsappMessage(placeLabel(h))} />
						{/if}
						<div class="space-y-2 border-t pt-4">
							<p class="flex flex-wrap justify-between gap-x-3 text-base">
								<span class="text-muted-foreground">{t.rent}</span>
								<span class="font-medium tabular-nums">{t.perMonth(formatFcfa(h.rent + h.charges))}</span>
							</p>
							<Button
								class="w-full"
								variant={h.directPayment.enabled ? 'default' : 'outline'}
								disabled={!h.directPayment.enabled}
								aria-describedby="paiement-{h.leaseId}"
								data-testid="payer-mobile-money"
							>
								<Smartphone class="size-5" aria-hidden="true" />{t.payMobileMoney}
							</Button>
							{#if h.directPayment.reason}
								<p id="paiement-{h.leaseId}" class="text-base text-muted-foreground" data-testid="paiement-explication">
									{h.directPayment.reason}
								</p>
							{/if}
						</div>
					</article>
				{/each}
			</div>
		{/if}
	</RemoteState>
	{#if device.isPhone}
		<nav class="space-y-2" aria-labelledby="titre-actions" data-testid="actions-locataire">
			<h2 id="titre-actions" class="text-lg font-semibold">{t.tiles}</h2>
			<ul class="grid grid-cols-2 gap-3">
				{#each tiles as tile (tile.path)}<li><ActionTile {...tile} /></li>{/each}
			</ul>
		</nav>
	{/if}
</main>
