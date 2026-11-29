<script lang="ts">
	/** Code reçu par SMS (lot 12 bis) : clavier numérique, un seul champ, nouveau code sur demande. */
	import { fr } from '#lib/i18n/fr.ts';

	let { form } = $props();
	const t = fr.searchRequest;
</script>

<svelte:head>
	<title>{fr.app.pageTitle(t.codeTitle)}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-md space-y-5 px-4 pt-6 pb-12 md:pt-10" data-testid="demande-code">
	<h1 class="font-display text-3xl">{t.codeTitle}</h1>
	<p class="text-base">{t.codeHint}</p>
	{#if form?.error}<p class="rounded-lg bg-danger-soft p-3" role="alert" data-testid="demande-code-erreur">{form.error}</p>{/if}
	{#if form?.resent}<p class="rounded-lg bg-success-soft p-3" role="status">{t.resent}</p>{/if}
	<form method="POST" action="?/verify" class="space-y-4">
		<label class="block font-medium"
			>{t.codeLabel}<input
				name="code"
				inputmode="numeric"
				autocomplete="one-time-code"
				pattern={'[0-9]{6}'}
				maxlength="6"
				required
				class="mt-1 block min-h-11 w-full rounded-lg border bg-background px-3 text-center text-2xl tracking-[0.4em]"
			/></label
		>
		<button
			type="submit"
			class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground"
			>{t.confirm}</button
		>
	</form>
	<form method="POST" action="?/resend">
		<button type="submit" class="inline-flex min-h-11 items-center text-base underline">{t.resend}</button>
	</form>
</main>
