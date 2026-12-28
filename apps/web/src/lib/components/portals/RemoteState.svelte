<script lang="ts">
	/** Chargement, erreur avec « Réessayer », puis le contenu d'un écran d'espace personnel lu en ligne. */
	import type { Snippet } from 'svelte';
	import { LoaderCircle, RotateCw } from '@lucide/svelte';
	import FormAlert from '#lib/components/auth/FormAlert.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import type { Remote } from '#lib/portals/remote.svelte.ts';

	let { remote, children }: { remote: Remote<unknown>; children: Snippet } = $props();
</script>

{#if remote.loading && !remote.data}
	<div class="space-y-3" role="status" data-testid="espace-chargement">
		<p class="flex items-center gap-2 text-base text-muted-foreground">
			<LoaderCircle class="size-5 motion-safe:animate-spin" aria-hidden="true" />{fr.ownerSpace.loading}
		</p>
		<div class="h-40 rounded-xl bg-muted" aria-hidden="true"></div>
		<div class="h-20 rounded-xl bg-muted" aria-hidden="true"></div>
	</div>
{:else if remote.error && !remote.data}
	<div class="space-y-3">
		<FormAlert message={remote.error} />
		<Button variant="outline" onclick={() => remote.load()}><RotateCw class="size-5" aria-hidden="true" />{fr.ownerSpace.retry}</Button>
	</div>
{:else}
	{@render children()}
{/if}
