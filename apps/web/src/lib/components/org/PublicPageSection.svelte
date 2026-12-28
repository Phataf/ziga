<script lang="ts">
	/**
	 * Lot 12, en ligne, directeur seulement (les autres lisent) :
	 * - agence : adresse et présentation de sa page sur la vitrine (Q9 ; mots réservés refusés, l'ancienne adresse
	 *   redirige) ;
	 * - bailleur particulier : accord pour afficher son numéro sur ses annonces (Q4), journalisé, modifiable ; sans
	 *   accord, formulaire de contact seulement. Un bailleur n'a pas de page publique.
	 */
	import { onMount } from 'svelte';
	import { publicPageSchema, type PublicPageView } from '@ziga/shared/listings';
	import FormAlert from '#lib/components/auth/FormAlert.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { messageOf } from '#lib/auth/forms.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { organizations } from '#lib/org/organizations.svelte.ts';
	import { sync } from '#lib/sync/sync.svelte.ts';

	let { editable }: { editable: boolean } = $props();
	const t = fr.publicPage;
	const agency = $derived(organizations.active?.type === 'agency');

	let view = $state<PublicPageView | null>(null);
	let slug = $state('');
	let presentation = $state('');
	let phoneVisible = $state(false);
	let message = $state<string | null>(null);
	let info = $state<string | null>(null);
	let busy = $state(false);

	function apply(v: PublicPageView) {
		view = v;
		slug = v.publicSlug ?? '';
		presentation = v.publicPresentation ?? '';
		phoneVisible = v.publicPhoneVisible;
	}

	onMount(async () => {
		if (!sync.online) return;
		try {
			apply(await organizations.call<PublicPageView>('GET', '/organization/public-page'));
		} catch (error) {
			message = messageOf(error);
		}
	});

	async function send(action: () => Promise<PublicPageView>, done: string) {
		message = null;
		info = null;
		busy = true;
		try {
			apply(await action());
			info = done;
		} catch (error) {
			message = messageOf(error);
		} finally {
			busy = false;
		}
	}

	function savePage(e: SubmitEvent) {
		e.preventDefault();
		const parsed = publicPageSchema.safeParse({ publicSlug: slug.trim() || null, publicPresentation: presentation });
		if (!parsed.success) return void (message = parsed.error.issues[0]!.message);
		void send(() => organizations.call<PublicPageView>('PUT', '/organization/public-page', parsed.data), t.saved);
	}

	function savePhone() {
		void send(() => organizations.call<PublicPageView>('PUT', '/organization/public-phone', { visible: phoneVisible }), t.phoneSaved);
	}
</script>

<section class="space-y-3 rounded-2xl border bg-card p-4 md:p-6" aria-labelledby="titre-page-publique" data-testid="page-publique-reglages">
	<h2 id="titre-page-publique" class="text-lg font-semibold">{agency ? t.title : t.phone}</h2>
	<p class="text-base text-muted-foreground">{agency ? t.hint : t.phoneHint}</p>
	<FormAlert {message} />
	{#if info}<FormAlert message={info} tone="success" />{/if}
	{#if !sync.online}
		<FormAlert message={t.onlineOnly} tone="info" />
	{:else if view}
		{#if !editable}<p class="text-base text-muted-foreground">{t.directorOnly}</p>{/if}
		{#if agency}
			<form class="space-y-4" onsubmit={savePage}>
				<div class="space-y-1">
					<label for="adresse-page" class="text-base font-medium">{t.slug}</label>
					<div class="flex items-center gap-1">
						<span class="text-base text-muted-foreground">/agence/</span>
						<Input
							id="adresse-page"
							bind:value={slug}
							maxlength={60}
							disabled={!editable}
							autocapitalize="none"
							data-testid="adresse-page"
						/>
					</div>
					<p class="text-base text-muted-foreground">{t.slugHint}</p>
				</div>
				<div class="space-y-1">
					<label for="presentation-page" class="text-base font-medium">{t.presentation}</label>
					<textarea
						id="presentation-page"
						bind:value={presentation}
						rows="4"
						maxlength="1000"
						disabled={!editable}
						class="block w-full rounded-lg border-2 border-input bg-card px-3 py-2 text-base"></textarea>
				</div>
				<div class="flex flex-wrap gap-3">
					{#if editable}<Button type="submit" disabled={busy}>{t.save}</Button>{/if}
					{#if view.publicSlug}
						<!-- eslint-disable svelte/no-navigation-without-resolve -- page publique de la vitrine, ouverte dans un autre onglet -->
						<Button variant="outline" href={`/agence/${view.publicSlug}`} target="_blank" rel="noopener">{t.view}</Button>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					{/if}
				</div>
			</form>
		{:else}
			<label class="flex items-start gap-3 text-base">
				<input type="checkbox" class="mt-1 size-5 shrink-0" bind:checked={phoneVisible} disabled={!editable} data-testid="numero-visible" />
				<span class="font-medium">{t.phoneOn}</span>
			</label>
			{#if editable}<Button variant="outline" onclick={savePhone} disabled={busy || phoneVisible === view.publicPhoneVisible}
					>{t.savePhone}</Button
				>{/if}
		{/if}
	{/if}
</section>
