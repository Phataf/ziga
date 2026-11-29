<script lang="ts">
	import { resolve } from '$app/paths';
	/** « Retrouver mes demandes » (lot 12 bis) : numéro, code, nouveaux liens. */
	import { fr } from '#lib/i18n/fr.ts';

	let { data, form } = $props();
	const t = fr.searchRequest;
	const field = 'mt-1 block min-h-11 w-full rounded-lg border bg-background px-3 text-base';
	const button = 'inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground';
</script>

<svelte:head>
	<title>{fr.app.pageTitle(t.findTitle)}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-md space-y-5 px-4 pt-6 pb-12 md:pt-10" data-testid="demande-retrouver">
	<h1 class="font-display text-3xl">{t.findTitle}</h1>
	{#if form?.error}<p class="rounded-lg bg-danger-soft p-3" role="alert">{form.error}</p>{/if}
	{#if form?.requests}
		<h2 class="text-xl font-semibold">{t.findResults}</h2>
		{#if form.requests.length === 0}
			<p class="text-base">{t.findNone}</p>
		{:else}
			<p class="text-base">{t.findOldLinks}</p>
			<ul class="space-y-2" data-testid="demande-liens">
				{#each form.requests as r (r.id)}
					<li class="flex items-center justify-between gap-3 rounded-lg border p-3">
						<span>{t.statuses[r.status as keyof typeof t.statuses] ?? r.status}</span>
						<a class="inline-flex min-h-11 items-center font-semibold underline" href={resolve('/(public)/d/[token]', { token: r.token })}
							>{t.open}</a
						>
					</li>
				{/each}
			</ul>
		{/if}
	{:else if form?.sent}
		<p class="rounded-lg bg-success-soft p-3" role="status">{t.findSent}</p>
		<form method="POST" action="?/verify" class="space-y-4">
			<input type="hidden" name="phone" value={form.phone} />
			<label class="block font-medium"
				>{t.codeLabel}<input
					name="code"
					inputmode="numeric"
					autocomplete="one-time-code"
					pattern={'[0-9]{6}'}
					maxlength="6"
					required
					class={field}
				/></label
			>
			<button type="submit" class={button}>{t.findVerify}</button>
		</form>
	{:else}
		<p class="text-base">{t.findHint}</p>
		<form method="POST" action="?/find" class="space-y-4">
			<label class="block font-medium"
				>{t.phone}<input
					name="phone"
					type="tel"
					inputmode="tel"
					autocomplete="tel"
					required
					value={form?.phone ?? ''}
					class={field}
				/></label
			>
			<div class="absolute -left-[9999px]" aria-hidden="true">
				<label>{fr.showcase.formWebsite}<input name="website" tabindex="-1" autocomplete="off" value="" /></label>
			</div>
			<input type="hidden" name="token" value={data.token} />
			<button type="submit" class={button}>{t.findSubmit}</button>
		</form>
	{/if}
</main>
