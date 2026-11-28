<script lang="ts">
	import { resolve } from '$app/paths';
	/**
	 * Contact d'une annonce : WhatsApp (message pré-rempli avec la référence), Appeler, formulaire de contact. Un seul
	 * arbre : sur téléphone, les deux boutons sont fixés en bas de l'écran ; sur tablette et ordinateur, la carte entière
	 * reste visible à côté de l'annonce (collante). Bailleur sans accord pour son numéro : formulaire seul (Q4). Un clic
	 * sur WhatsApp ne crée aucun prospect.
	 */
	import { BadgeCheck, MessageCircle, Phone, ShieldCheck } from '@lucide/svelte';
	import { whatsappUrl, type ShowcaseListingView } from '@ziga/shared/listings';
	import { formatPhone } from '@ziga/shared/phone';
	import { priceLabel, whatsappMessage } from '#lib/showcase/view.ts';
	import { fr } from '#lib/i18n/fr.ts';

	let {
		listing,
		pageUrl,
		result
	}: {
		listing: ShowcaseListingView;
		pageUrl: string;
		result: { sent?: boolean; error?: string; values?: { name?: string; phone?: string; message?: string } } | null;
	} = $props();
	const t = fr.showcase;
	const org = $derived(listing.organization);
	const wa = $derived(org.phone ? whatsappUrl(org.phone, whatsappMessage(listing, pageUrl)) : null);
	const recipient = $derived(org.type === 'agency' && org.displayName ? org.displayName : t.ownerOrganization);
	const field = 'mt-1 block min-h-11 w-full rounded-lg border-2 border-input bg-card px-3 text-base';
</script>

<aside class="space-y-4 rounded-2xl border bg-card p-5 md:sticky md:top-24" aria-labelledby="titre-contact" data-testid="contact">
	<h2 id="titre-contact" class="sr-only">{t.contactTitle}</h2>
	<p class="hidden text-2xl font-bold tabular-nums md:block">{priceLabel(listing)}</p>
	<div class="space-y-1">
		{#if org.type === 'agency'}
			<p class="flex items-start gap-2 font-medium" data-testid="mention-mandat">
				<ShieldCheck class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />{t.managedBy(org.displayName ?? '')}
			</p>
			{#if org.verified}
				<p class="flex items-center gap-1 text-primary" data-testid="agence-verifiee">
					<BadgeCheck class="size-5" aria-hidden="true" />{t.verified}
				</p>
			{/if}
			{#if org.publicSlug}
				<a href={resolve('/(public)/agence/[slug]', { slug: org.publicSlug })} class="text-primary underline-offset-4 hover:underline"
					>{t.agencyPage}</a
				>
			{/if}
		{:else}
			<p class="font-medium" data-testid="mention-proprietaire">{t.byOwner}</p>
		{/if}
		{#if org.phone}<p class="text-muted-foreground tabular-nums">{formatPhone(org.phone)}</p>{/if}
	</div>

	{#if org.phone}
		<div
			class="fixed inset-x-0 bottom-0 z-30 mb-0 grid grid-cols-2 gap-2 border-t bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:static md:grid-cols-1 md:border-0 md:bg-transparent md:p-0"
			data-testid="boutons-contact"
		>
			{#if wa}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- lien externe (wa.me) -->
				<a
					href={wa}
					target="_blank"
					rel="noopener"
					class="inline-flex min-h-14 items-center justify-center gap-2 rounded-lg bg-[#1a7a42] px-4 text-lg font-semibold text-white hover:bg-[#156636]"
					data-testid="contact-whatsapp"
				>
					<MessageCircle class="size-6" aria-hidden="true" /><span class="md:hidden">{t.whatsappShort}</span><span class="hidden md:inline"
						>{t.whatsapp}</span
					>
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/if}
			<a
				href="tel:{org.phone}"
				class="inline-flex min-h-14 items-center justify-center gap-2 rounded-lg border-2 border-input bg-card px-4 text-lg font-semibold hover:bg-accent"
				data-testid="contact-appel"
			>
				<Phone class="size-6" aria-hidden="true" />{t.call}
			</a>
		</div>
	{/if}

	{#if listing.contactForm}
		<form method="POST" class="space-y-3 border-t pt-4" data-testid="formulaire-contact">
			<h3 class="font-semibold">{t.formTitle}</h3>
			{#if result?.sent}
				<p class="rounded-lg bg-success-soft p-3 font-medium" role="status" data-testid="contact-envoye">{t.formSent}</p>
			{:else}
				{#if result?.error}<p class="rounded-lg bg-danger-soft p-3" role="alert" data-testid="contact-erreur">{result.error}</p>{/if}
				<label class="block font-medium"
					>{t.formName}<input
						name="name"
						required
						minlength="2"
						maxlength="80"
						autocomplete="name"
						value={result?.values?.name ?? ''}
						class={field}
					/></label
				>
				<label class="block font-medium"
					>{t.formPhone}<input
						name="phone"
						type="tel"
						required
						inputmode="tel"
						autocomplete="tel"
						value={result?.values?.phone ?? ''}
						class={field}
					/></label
				>
				<label class="block font-medium"
					>{t.formMessage}<textarea name="message" maxlength="1000" rows="3" placeholder={t.formMessagePlaceholder} class="{field} py-2"
						>{result?.values?.message ?? ''}</textarea
					></label
				>
				<!-- Champ piège : invisible pour une personne, rempli par les robots. -->
				<div class="absolute -left-[9999px]" aria-hidden="true">
					<label>{t.formWebsite}<input name="website" tabindex="-1" autocomplete="off" value="" /></label>
				</div>
				<input type="hidden" name="token" value={listing.contactForm.token} />
				<button
					type="submit"
					class="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground"
					>{t.formSend}</button
				>
				<p class="text-base text-muted-foreground" data-testid="contact-confidentialite">{t.formPrivacy(recipient)}</p>
			{/if}
		</form>
	{/if}
</aside>
