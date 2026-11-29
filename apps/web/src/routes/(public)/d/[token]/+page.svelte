<script lang="ts">
	import { resolve } from '$app/paths';
	/**
	 * Page personnelle d'une demande (lot 12 bis, D31) : résumé, état, annonces signalées avec « Ça m'intéresse » et
	 * « Pas pour moi », pause, relance, « Je ne suis plus intéressé », « Arrêter tous mes messages », notifications du
	 * navigateur. Fonctionne sans JavaScript ; seul le bouton des notifications a besoin d'un petit script, sans
	 * bibliothèque (`/demande-notifications.js`).
	 */
	import { Bell, CircleCheck, CircleSlash } from '@lucide/svelte';
	import { searchSummaryText } from '@ziga/shared/search-messages';
	import ListingCard from '#lib/components/showcase/ListingCard.svelte';
	import { fr } from '#lib/i18n/fr.ts';

	let { data, form } = $props();
	const t = fr.searchRequest;
	const r = $derived(data.request);
	const open = $derived(r?.status === 'active' || r?.status === 'paused');
	const summary = $derived(
		r
			? searchSummaryText({
					operation: r.criteria.operation,
					placeNames: r.placeNames,
					bedroomsMin: r.criteria.bedroomsMin,
					budgetMax: r.criteria.budgetMax
				})
			: ''
	);
	const interest = $derived(
		form?.interest as { matchId: string; result: { lead: string; contact?: { phone: string | null; whatsapp: string | null } } } | undefined
	);
	const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-primary-foreground';
	const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 font-semibold';
</script>

<svelte:head>
	<title>{fr.app.pageTitle(t.pageTitle)}</title>
	<meta name="robots" content="noindex, nofollow" />
	{#if r && open && data.pushKey}<script src="/demande-notifications.js" defer></script>{/if}
</svelte:head>

<main class="mx-auto max-w-3xl space-y-6 px-4 pt-6 pb-12 md:px-6 md:pt-10" data-testid="demande-page">
	<h1 class="font-display text-3xl md:text-4xl">{t.pageTitle}</h1>

	{#if !r}
		<p class="rounded-lg bg-warning-soft p-3 font-medium" role="status" data-testid="demande-revoquee">{t.revoked}</p>
		<a class={secondary} href={resolve('/(public)/d/[token]/stop', { token: data.token })}>{t.stopButton}</a>
	{:else}
		{#if data.confirmed}
			<div class="space-y-1 rounded-lg bg-success-soft p-3" role="status" data-testid="demande-confirmee">
				<p class="font-medium">{t.confirmed}</p>
				<p class="text-base">{t.keepLink}</p>
			</div>
		{/if}
		{#if form?.error}<p class="rounded-lg bg-danger-soft p-3" role="alert">{form.error}</p>{/if}
		{#if form?.done === 'stopAll'}<p class="rounded-lg bg-success-soft p-3" role="status" data-testid="demande-tout-arrete">
				{t.stopAllDone(form.stopped ?? 1)}
			</p>{/if}
		{#if form?.done === 'resume' && form.days}<p class="rounded-lg bg-success-soft p-3" role="status">{t.yesDone(form.days)}</p>{/if}

		<section class="space-y-2 rounded-xl border p-4" data-testid="demande-resume">
			<p class="text-lg font-semibold">{summary}</p>
			<p class="text-base" data-testid="demande-statut">{t.statuses[r.status]}</p>
			{#if r.status === 'stopped'}<p class="text-base">{t.stoppedNotice}</p>{/if}
			{#if r.reconfirmPending && r.status === 'active'}
				<form method="POST" action="?/resume" class="space-y-2">
					<p class="font-medium">{t.reconfirmQuestion}</p>
					<button class={primary}>{t.yes}</button>
				</form>
			{/if}
		</section>

		<section class="space-y-3">
			<h2 class="text-xl font-semibold">{t.matchesTitle}</h2>
			{#if r.matches.length === 0}
				<p class="text-base" data-testid="demande-aucune-annonce">{t.noMatches}</p>
			{:else}
				<ul class="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="demande-annonces">
					{#each r.matches as m (m.id)}
						<li class="space-y-2" data-testid="demande-annonce" data-state={m.state}>
							{#if m.listing}
								<ListingCard card={m.listing} apiBase={data.apiBase} />
							{:else}
								<p class="rounded-xl border p-4 font-medium text-muted-foreground" data-testid="demande-plus-disponible">{t.gone}</p>
							{/if}
							{#if m.kind === 'similar'}
								<p class="text-base"><span class="font-semibold">{t.similar}</span>{m.detail ? ` : ${m.detail}` : ''}</p>
							{/if}
							{#if interest?.matchId === m.id}
								{#if interest.result.lead === 'created'}
									<p class="flex items-start gap-2 rounded-lg bg-success-soft p-3" role="status" data-testid="demande-interet-transmis">
										<CircleCheck class="mt-0.5 size-5 shrink-0" aria-hidden="true" />{t.interestedDone}
									</p>
								{:else}
									<div class="space-y-2 rounded-lg bg-warning-soft p-3" role="status">
										<p>{t.interestedUnavailable}</p>
										<!-- eslint-disable svelte/no-navigation-without-resolve -- liens externes (wa.me, tel:) -->
										<div class="flex flex-wrap gap-2">
											{#if interest.result.contact?.whatsapp}<a class={secondary} href={interest.result.contact.whatsapp}>{t.whatsapp}</a
												>{/if}
											{#if interest.result.contact?.phone}<a class={secondary} href="tel:{interest.result.contact.phone}">{t.call}</a>{/if}
										</div>
										<!-- eslint-enable svelte/no-navigation-without-resolve -->
									</div>
								{/if}
							{:else if m.state === 'interested'}
								<p class="flex items-start gap-2 text-base">
									<CircleCheck class="mt-0.5 size-5 shrink-0" aria-hidden="true" />{t.interestedDone}
								</p>
							{:else if m.listing && r.status === 'active' && (m.state === 'sent' || m.state === 'shown')}
								<div class="flex flex-wrap gap-2">
									<form method="POST" action="?/interested">
										<input type="hidden" name="match" value={m.id} />
										<button class={primary} data-testid="demande-interesse">{t.interested}</button>
									</form>
									<form method="POST" action="?/dismiss">
										<input type="hidden" name="match" value={m.id} />
										<button class={secondary} data-testid="demande-pas-pour-moi">{t.dismiss}</button>
									</form>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		{#if open && data.pushKey}
			<section
				class="space-y-2 rounded-xl border p-4"
				data-testid="demande-notifications"
				data-push-key={data.pushKey}
				data-endpoint="/d/{data.token}/notifications"
				data-text-enabled={t.notificationsEnabled}
				data-text-denied={t.notificationsDenied}
				data-text-unsupported={t.notificationsUnsupported}
				data-text-iphone={t.notificationsIphone}
			>
				<h2 class="flex items-center gap-2 text-lg font-semibold"><Bell class="size-5" aria-hidden="true" />{t.notificationsTitle}</h2>
				<button type="button" class={secondary} hidden data-notifications-enable>{t.notificationsEnable}</button>
				<p class="text-base" role="status" data-notifications-status></p>
				<noscript><p class="text-base">{t.notificationsUnsupported}</p></noscript>
			</section>
		{/if}

		{#if open}
			<section class="flex flex-wrap gap-2" data-testid="demande-actions">
				{#if r.status === 'active'}
					<form method="POST" action="?/pause"><button class={secondary}>{t.pause}</button></form>
				{:else}
					<form method="POST" action="?/resume"><button class={primary}>{t.resume}</button></form>
				{/if}
				<a class={secondary} href={resolve('/(public)/d/[token]/stop', { token: data.token })} data-testid="demande-arreter"
					><CircleSlash class="size-5" aria-hidden="true" />{t.stop}</a
				>
				<form method="POST" action="?/stopAll"><button class={secondary} data-testid="demande-tout-arreter">{t.stopAll}</button></form>
			</section>
		{:else}
			<a class={primary} href={resolve('/(public)/demande')}>{t.newRequest}</a>
		{/if}
	{/if}
</main>
