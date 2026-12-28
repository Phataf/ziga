<script lang="ts" generics="V extends string">
	/** Choix illustré : une tuile par réponse, icône et mot. Un second appui sur la même tuile retire le choix. */
	import { Check, House } from '@lucide/svelte';
	import { cn } from '#lib/utils.ts';

	let {
		label,
		choices,
		value = $bindable(null),
		onchange,
		testid
	}: {
		label: string;
		choices: { value: V; label: string; icon: typeof House }[];
		value?: V | null;
		onchange?: (value: V | null) => void;
		testid?: string;
	} = $props();
</script>

<fieldset class="space-y-2" data-testid={testid}>
	<legend class="text-base font-medium">{label}</legend>
	<div class="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3">
		{#each choices as c (c.value)}
			{@const active = value === c.value}
			<button
				type="button"
				aria-pressed={active}
				class={cn(
					'relative flex min-h-24 press flex-col items-center justify-center gap-1.5 rounded-xl border-2 bg-card p-2 text-center text-base leading-tight font-medium',
					active ? 'border-primary bg-secondary text-secondary-foreground' : 'border-input hover:bg-accent'
				)}
				onclick={() => {
					value = active ? null : c.value;
					onchange?.(value);
				}}
			>
				{#if active}<Check class="absolute top-1.5 right-1.5 size-5 text-primary" aria-hidden="true" />{/if}
				<c.icon class="size-7 shrink-0" aria-hidden="true" />
				<span class="max-w-full break-words">{c.label}</span>
			</button>
		{/each}
	</div>
</fieldset>
