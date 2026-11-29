<script lang="ts">
	import { resolve } from '$app/paths';
	/** Arrêt par le lien « Stop » d'un SMS (lot 12 bis) : un seul bouton ; rien ne s'arrête à l'ouverture. */
	import { fr } from '#lib/i18n/fr.ts';

	let { form } = $props();
	const t = fr.searchRequest;
</script>

<svelte:head>
	<title>{fr.app.pageTitle(t.stopTitle)}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="mx-auto max-w-md space-y-5 px-4 pt-6 pb-12 md:pt-10" data-testid="demande-stop">
	<h1 class="font-display text-3xl">{t.stopTitle}</h1>
	{#if form?.stopped}
		<p class="rounded-lg bg-success-soft p-3 font-medium" role="status" data-testid="demande-stop-fait">{t.stopDone}</p>
		<a class="inline-flex min-h-11 items-center text-base underline" href={resolve('/(public)/demande')}>{t.newRequest}</a>
	{:else}
		{#if form?.error}<p class="rounded-lg bg-danger-soft p-3" role="alert">{form.error}</p>{/if}
		<p class="text-base">{t.stopText}</p>
		<form method="POST">
			<button
				type="submit"
				class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground"
				>{t.stopButton}</button
			>
		</form>
	{/if}
</main>
