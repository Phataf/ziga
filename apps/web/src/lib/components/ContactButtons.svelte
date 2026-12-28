<script lang="ts">
	/** Joindre quelqu'un en un appui : appeler, ou écrire sur WhatsApp avec un message déjà rédigé. */
	import { MessageCircle, Phone } from '@lucide/svelte';
	import { formatPhone } from '@ziga/shared/phone';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import { whatsappLink } from '#lib/payments/views.ts';

	let { phone, name, message }: { phone: string; name: string; message: string } = $props();
</script>

<div class="grid grid-cols-2 gap-2">
	<Button size="lg" class="px-2 text-base" variant="outline" href="tel:{phone}" aria-label="{fr.ui.call} {name} ({formatPhone(phone)})">
		<Phone class="size-5" aria-hidden="true" />{fr.ui.call}
	</Button>
	<Button
		size="lg"
		class="px-2 text-base"
		variant="whatsapp"
		href={whatsappLink(phone, message)}
		target="_blank"
		rel="noopener"
		aria-label="{fr.ui.whatsapp} : {name}"
	>
		<MessageCircle class="size-5" aria-hidden="true" />{fr.ui.whatsapp}
	</Button>
</div>
