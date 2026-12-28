<script lang="ts">
	/** « Installer l'application » : proposé seulement quand le navigateur le permet et que Ziga n'est pas encore installé. */
	import { Download } from '@lucide/svelte';
	import { fr } from '#lib/i18n/fr.ts';
	import { install } from '#lib/pwa/install.svelte.ts';
</script>

{#if install.available}
	<button
		type="button"
		class="flex min-h-14 w-full press items-center gap-3 rounded-xl border bg-card p-4 text-left hover:bg-accent"
		onclick={() => install.ask()}
		data-testid="installer"
	>
		<Download class="size-6 shrink-0 text-primary" aria-hidden="true" />
		<span><span class="block font-semibold">{fr.ui.install}</span><span class="block text-muted-foreground">{fr.ui.installHint}</span></span
		>
	</button>
{/if}
