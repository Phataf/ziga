<script lang="ts">
	/** Tuile d'action : une grande icône et un mot, pour reconnaître une action sans lire une liste. */
	import { House } from '@lucide/svelte';
	import type { Path } from '$app/types';
	import { resolvePath } from '#lib/nav.ts';

	let { path, icon: Icon, label, testid }: { path: Path; icon: typeof House; label: string; testid?: string } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- resolvePath() appelle resolve() de $app/paths (src/lib/nav.ts) -->
<a
	href={resolvePath(path)}
	class="flex h-full min-h-28 press flex-col items-center justify-center gap-2 rounded-xl border bg-card p-3 text-center hover:bg-accent"
	data-testid={testid}
>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
	<span class="flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground" aria-hidden="true"
		><Icon class="size-6" /></span
	>
	<span class="max-w-full leading-tight font-semibold break-words">{label}</span>
</a>
