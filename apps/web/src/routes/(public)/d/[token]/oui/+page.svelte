<script lang="ts">
	import { resolve } from '$app/paths';
	/** « Toujours en recherche ? » (lot 12 bis) : un seul bouton ; rien ne change à l'ouverture. */
	import { page } from '$app/state';
	import { fr } from '#lib/i18n/fr.ts';

	let { form } = $props();
	const token = $derived(page.params.token ?? '');
	const t = fr.searchRequest;
</script>

<svelte:head>
	<title>{fr.app.pageTitle(t.reconfirmQuestion)}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="mx-auto max-w-md space-y-5 px-4 pt-6 pb-12 md:pt-10" data-testid="demande-oui">
	<h1 class="font-display text-3xl">{t.reconfirmQuestion}</h1>
	{#if form?.confirmed}
		<p class="rounded-lg bg-success-soft p-3 font-medium" role="status" data-testid="demande-oui-fait">{t.yesDone(form.days)}</p>
		<a class="inline-flex min-h-11 items-center text-base underline" href={resolve('/(public)/d/[token]', { token })}>{t.pageTitle}</a>
	{:else}
		{#if form?.error}<p class="rounded-lg bg-danger-soft p-3" role="alert">{form.error}</p>{/if}
		<form method="POST">
			<button
				type="submit"
				class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground"
				>{t.yes}</button
			>
		</form>
		<a class="inline-flex min-h-11 items-center text-base underline" href={resolve('/(public)/d/[token]/stop', { token })}>{t.stopButton}</a
		>
	{/if}
</main>
