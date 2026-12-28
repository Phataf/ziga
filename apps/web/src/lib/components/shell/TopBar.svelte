<script lang="ts">
	/** Ordinateur : barre du haut (profil, état de la synchronisation, date du jour). La recherche globale arrive avec les écrans métier. */
	import { formatDate } from '@ziga/shared/dates';
	import { auth } from '#lib/auth/auth.svelte.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import type { Profile } from '#lib/profiles.ts';
	import CreateButton from './CreateButton.svelte';
	import SyncIndicator from './SyncIndicator.svelte';

	let { profile }: { profile: Profile } = $props();
</script>

<header class="sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-background/95 px-8 backdrop-blur" data-testid="barre-haut">
	<p class="flex flex-wrap gap-x-2 font-medium">
		{#if auth.user}<span data-testid="nom-barre-haut">{auth.user.name}</span><span aria-hidden="true">·</span>{/if}<span
			>{profile.label}</span
		>{#if profile.space === 'agency' && organizations.active}<span aria-hidden="true">·</span><span data-testid="organisation-active"
				>{organizations.active.name}</span
			>{/if}
	</p>
	{#if profile.space === 'agency'}
		<SyncIndicator />
	{:else if auth.status === 'offline'}<p class="rounded-full bg-warning-soft px-3 py-1 text-sm text-warning-foreground" role="status">
			{fr.auth.offline}
		</p>{/if}
	<p class="ml-auto text-muted-foreground">{fr.app.today(formatDate(new Date()))}</p>
	{#if profile.space === 'agency'}<CreateButton />{/if}
</header>
