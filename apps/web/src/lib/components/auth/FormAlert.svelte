<script lang="ts">
	/** Message d'un formulaire : erreur (role="alert"), information ou réussite (role="status"). */
	import { CircleAlert, CircleCheck, Info } from '@lucide/svelte';

	let {
		message,
		tone = 'error',
		testid = tone === 'error' ? 'erreur-formulaire' : 'info-formulaire'
	}: { message?: string | null; tone?: 'error' | 'info' | 'success'; testid?: string } = $props();
</script>

{#if message}
	{#if tone === 'error'}
		<p role="alert" class="flex items-start gap-2 rounded-lg bg-danger-soft p-3 text-base text-destructive" data-testid={testid}>
			<CircleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true" />{message}
		</p>
	{:else if tone === 'success'}
		<p
			role="status"
			class="flex items-center gap-3 rounded-lg bg-success-soft p-3 text-base font-medium text-secondary-foreground"
			data-testid={testid}
		>
			<CircleCheck class="size-6 shrink-0 text-primary" aria-hidden="true" />{message}
		</p>
	{:else}
		<p role="status" class="flex items-start gap-2 rounded-lg bg-info-soft p-3 text-base text-info-foreground" data-testid={testid}>
			<Info class="mt-0.5 size-5 shrink-0" aria-hidden="true" />{message}
		</p>
	{/if}
{/if}
