<script lang="ts">
	/**
	 * Photos d'une annonce : un seul arbre (docs/UX.md §3, vitrine sans JavaScript). Téléphone : carrousel au doigt
	 * (défilement par crans) ; tablette et ordinateur : mosaïque, la première photo en grand. La première se charge
	 * aussitôt (affichage principal), les suivantes à la demande.
	 */
	import type { ShowcasePhotoView } from '@ziga/shared/listings';
	import { photoAt, photoSrcset } from '#lib/showcase/view.ts';
	import { fr } from '#lib/i18n/fr.ts';

	let { photos, apiBase, title }: { photos: ShowcasePhotoView[]; apiBase: string; title: string } = $props();
	const t = fr.showcase;
</script>

<!-- Le carrousel du téléphone défile aussi au clavier : la liste reçoit le focus (WCAG 2.1.1). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<ul
	tabindex="0"
	class="flex snap-x snap-mandatory gap-0 overflow-x-auto focus-visible:ring-[3px] focus-visible:ring-ring/50 md:grid md:snap-none md:grid-cols-4 md:gap-2 md:overflow-visible md:rounded-2xl"
	aria-label={t.photos}
	data-testid="photos"
>
	{#each photos as p, i (p.key)}
		<li class="relative w-full shrink-0 snap-center md:w-auto {i === 0 ? 'md:col-span-2 md:row-span-2' : ''} {i > 4 ? 'md:hidden' : ''}">
			<img
				src={photoAt(apiBase, p.key, i === 0 ? 1600 : 800)}
				srcset={photoSrcset(apiBase, p.key)}
				sizes={i === 0 ? '(min-width: 768px) 50vw, 100vw' : '(min-width: 768px) 25vw, 100vw'}
				width={p.width}
				height={p.height}
				alt="{title} — {t.photo(i + 1, photos.length)}"
				loading={i === 0 ? 'eager' : 'lazy'}
				fetchpriority={i === 0 ? 'high' : 'auto'}
				decoding="async"
				class="aspect-[3/2] size-full object-cover md:aspect-auto md:h-full {i === 0
					? 'md:min-h-[26rem]'
					: 'md:max-h-[12.75rem]'} md:rounded-xl"
			/>
			<span class="absolute right-3 bottom-3 rounded-full bg-black/60 px-3 py-0.5 text-base text-white md:hidden"
				>{i + 1} / {photos.length}</span
			>
		</li>
	{/each}
</ul>
