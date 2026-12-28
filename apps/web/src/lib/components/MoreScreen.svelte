<script lang="ts">
	import { resolve } from '$app/paths';
	/** Téléphone : écran « Plus », avec les entrées qui n'ont pas d'onglet : des tuiles, groupées par section. */
	import { ArrowLeftRight, ChevronRight, CircleUserRound } from '@lucide/svelte';
	import LogoutButton from './auth/LogoutButton.svelte';
	import { fr } from '#lib/i18n/fr.ts';
	import { moreSectionsOf, type Profile } from '#lib/profiles.ts';
	import InstallButton from './InstallButton.svelte';
	import PageHeader from './PageHeader.svelte';
	import ActionTile from './ui/tile/ActionTile.svelte';

	let { profile }: { profile: Profile } = $props();
	const sections = $derived(moreSectionsOf(profile));
</script>

<PageHeader title={fr.app.more} />
<main class="page space-y-5 pt-3 pb-6" data-testid="ecran-plus">
	{#each sections as [section, items] (section)}
		<section class="space-y-2">
			{#if sections.length > 1}<h2 class="text-lg font-semibold">{section}</h2>{/if}
			<ul class="grid grid-cols-2 gap-3">
				{#each items as item (item.href)}<li><ActionTile path={item.path} icon={item.icon} label={item.label} /></li>{/each}
			</ul>
		</section>
	{/each}
	<InstallButton />
	<h2 class="pt-2 text-lg font-semibold">{fr.ui.otherActions}</h2>
	<ul class="divide-y rounded-xl border bg-card">
		{#if profile.space !== 'admin'}
			<li>
				<a href={resolve('espace')} class="flex min-h-14 items-center gap-3 p-3 hover:bg-accent">
					<ArrowLeftRight class="size-6 shrink-0 text-primary" aria-hidden="true" />
					<span class="flex-1 font-semibold">{fr.app.switchSpace}</span>
					<ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
				</a>
			</li>
		{/if}
		<li>
			<a href={resolve('espace/compte')} class="flex min-h-14 items-center gap-3 p-3 hover:bg-accent">
				<CircleUserRound class="size-6 shrink-0 text-primary" aria-hidden="true" />
				<span class="flex-1 font-semibold">{fr.account.title}</span>
				<ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
			</a>
		</li>
	</ul>
	<div class="rounded-xl border bg-card p-1"><LogoutButton class="min-h-14 font-semibold" /></div>
</main>
