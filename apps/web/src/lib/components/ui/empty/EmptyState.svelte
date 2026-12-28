<script lang="ts">
	/** État vide d'une liste : une grande icône, une phrase, et au besoin l'action qui la remplit. */
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Inbox } from '@lucide/svelte';

	let {
		icon: Icon = Inbox,
		action,
		children,
		...rest
	}: HTMLAttributes<HTMLDivElement> & { icon?: typeof Inbox; action?: Snippet; children: Snippet } = $props();
</script>

<div class="flex flex-col items-center gap-3 rounded-xl border bg-card px-4 py-8 text-center" {...rest}>
	<span class="flex size-16 items-center justify-center rounded-full bg-secondary text-secondary-foreground" aria-hidden="true"
		><Icon class="size-8" /></span
	>
	<p class="max-w-prose text-base text-balance text-muted-foreground">{@render children()}</p>
	{@render action?.()}
</div>
