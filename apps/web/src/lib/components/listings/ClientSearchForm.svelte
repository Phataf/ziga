<script lang="ts">
	/**
	 * Recherche d'un client (lot 12 bis) : le même formulaire que la vitrine, sans code SMS, plus le prospect lié, l'agent
	 * affecté (direction et gestion) et la mention « Le client accepte d'être recontacté ». Validation par le schéma
	 * partagé ; l'enregistrement se fait sur l'appareil (synchronisé ensuite).
	 */
	import { untrack } from 'svelte';
	import { newId } from '@ziga/shared/ids';
	import { PROPERTY_TYPES, UNIT_TYPES } from '@ziga/shared/properties';
	import { clientSearchCreateSchema, type ClientSearchCreateData, type SearchCriteria } from '@ziga/shared/search-match';
	import PhoneField from '#lib/components/auth/PhoneField.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { phoneOf } from '#lib/auth/forms.ts';
	import { fr } from '#lib/i18n/fr.ts';
	import type { ClientSearchItem } from '#lib/listings/client-searches.ts';

	interface Place {
		id: string;
		name: string;
	}
	let {
		initial = null,
		communes,
		neighborhoods,
		members,
		leads,
		canAssign,
		submitLabel,
		onsubmit,
		oncancel
	}: {
		initial?: ClientSearchItem | null;
		communes: Place[];
		neighborhoods: (Place & { communeId: string })[];
		members: { userId: string; name: string }[];
		leads: { id: string; name: string }[];
		canAssign: boolean;
		submitLabel: string;
		onsubmit: (data: ClientSearchCreateData) => Promise<void> | void;
		oncancel: () => void;
	} = $props();

	const t = fr.clientSearches;
	const r = fr.searchRequest;
	const select = 'min-h-12 w-full rounded-lg border-2 border-input bg-card px-3 text-base';
	const box = 'flex min-h-11 items-center gap-3 text-base';

	// Formulaire initialisé une fois, à l'ouverture : il ne suit pas les changements de la ligne pendant la saisie.
	const init = untrack(() => initial);
	const start = (): SearchCriteria | null => init?.criteria ?? null;
	let operation = $state<'rent' | 'sale'>(start()?.operation ?? 'rent');
	let places = $state<string[]>(
		(start()?.places ?? []).map((p) => (p.neighborhoodId ? `${p.communeId}:${p.neighborhoodId}` : p.communeId))
	);
	let types = $state<string[]>(start()?.types ?? []);
	let bedroomsMin = $state(start()?.bedroomsMin ? String(start()?.bedroomsMin) : '');
	let budgetMax = $state(start()?.budgetMax ? String(start()?.budgetMax) : '');
	let furnished = $state<'any' | 'yes' | 'no'>(start()?.furnished ?? 'any');
	let moveInBy = $state(start()?.moveInBy ?? '');
	let name = $state(init?.name ?? '');
	let phone = $state(init?.phone ?? '');
	let country = $state('226');
	let consent = $state(!!init?.contactConsentAt);
	let leadId = $state(init?.leadId ?? '');
	let agentId = $state(init?.assignedMemberId ?? '');
	let errors = $state<Record<string, string>>({});

	const typeList = $derived(
		operation === 'rent'
			? UNIT_TYPES.map((k) => ({ key: k, label: fr.properties.unitTypes[k as keyof typeof fr.properties.unitTypes] ?? k }))
			: PROPERTY_TYPES.map((k) => ({ key: k, label: fr.properties.types[k as keyof typeof fr.properties.types] ?? k }))
	);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		errors = {};
		let phoneE164: string | null = null;
		if (phone.trim()) {
			const p = phoneOf(phone, country);
			if ('error' in p) return void (errors = { phone: p.error });
			phoneE164 = p.phone;
		}
		const parsed = clientSearchCreateSchema.safeParse({
			id: initial?.id ?? newId(),
			criteria: {
				operation,
				places: places.map((v) => {
					const [communeId, neighborhoodId] = v.split(':');
					return { communeId, neighborhoodId: neighborhoodId ?? null };
				}),
				types: types.filter((k) => typeList.some((x) => x.key === k)),
				bedroomsMin: bedroomsMin === '' ? null : Number(bedroomsMin),
				budgetMax: Number(budgetMax.replace(/\D/g, '') || 0),
				furnished: operation === 'rent' ? furnished : 'any',
				moveInBy: operation === 'rent' && moveInBy ? moveInBy : null
			},
			name,
			phone: phoneE164,
			leadId: leadId || null,
			assignedMemberId: canAssign ? agentId || null : (initial?.assignedMemberId ?? null),
			// Mention gardée à sa date d'origine ; cochée maintenant : datée de maintenant.
			contactConsentAt: consent ? (initial?.contactConsentAt ?? new Date().toISOString()) : null
		});
		if (!parsed.success) {
			errors = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path.find((p) => p !== 'criteria') ?? ''), i.message]));
			return;
		}
		await onsubmit(parsed.data);
	}
</script>

<form class="space-y-4 rounded-2xl border bg-card p-4 md:p-6" onsubmit={submit} data-testid="formulaire-recherche-client">
	<fieldset class="space-y-2">
		<legend class="font-medium">{t.operation}</legend>
		<div class="flex flex-wrap gap-4">
			<label class={box}><input type="radio" name="operation" value="rent" bind:group={operation} class="size-5" />{fr.nav.rent}</label>
			<label class={box}><input type="radio" name="operation" value="sale" bind:group={operation} class="size-5" />{fr.nav.buy}</label>
		</div>
	</fieldset>

	<fieldset class="space-y-2">
		<legend class="font-medium">{r.places}</legend>
		<p class="text-base text-muted-foreground">{r.placesHint}</p>
		{#if errors.places}<p class="text-base text-destructive" role="alert">{errors.places}</p>{/if}
		{#each communes as c (c.id)}
			<details class="rounded-lg border px-3" open={places.some((p) => p.startsWith(c.id))}>
				<summary class="flex min-h-11 cursor-pointer items-center font-medium">{c.name}</summary>
				<div class="grid grid-cols-1 gap-1 pb-2 sm:grid-cols-2">
					<label class={box}><input type="checkbox" value={c.id} bind:group={places} class="size-5" />{r.wholeCommune(c.name)}</label>
					{#each neighborhoods.filter((n) => n.communeId === c.id) as n (n.id)}
						<label class={box}><input type="checkbox" value={`${c.id}:${n.id}`} bind:group={places} class="size-5" />{n.name}</label>
					{/each}
				</div>
			</details>
		{/each}
	</fieldset>

	<fieldset class="space-y-2">
		<legend class="font-medium">{operation === 'rent' ? r.typesRent : r.typesSale}</legend>
		<div class="grid grid-cols-1 gap-1 sm:grid-cols-2">
			{#each typeList as type (type.key)}
				<label class={box}><input type="checkbox" value={type.key} bind:group={types} class="size-5" />{type.label}</label>
			{/each}
		</div>
	</fieldset>

	<div class="grid gap-4 md:grid-cols-2">
		<div class="space-y-1">
			<label for="rc-chambres" class="block font-medium">{r.bedrooms}</label>
			<select id="rc-chambres" class={select} bind:value={bedroomsMin}>
				<option value="">{r.bedroomsAny}</option>
				{#each [1, 2, 3, 4, 5] as n (n)}<option value={String(n)}>{n}</option>{/each}
			</select>
		</div>
		<div class="space-y-1">
			<label for="rc-budget" class="block font-medium">{operation === 'rent' ? r.budgetRent : r.budgetSale}</label>
			<Input
				id="rc-budget"
				bind:value={budgetMax}
				inputmode="numeric"
				autocomplete="off"
				aria-invalid={errors.budgetMax ? 'true' : undefined}
			/>
			{#if errors.budgetMax}<p class="text-base text-destructive">{errors.budgetMax}</p>{/if}
		</div>
		{#if operation === 'rent'}
			<div class="space-y-1">
				<label for="rc-meuble" class="block font-medium">{r.furnished}</label>
				<select id="rc-meuble" class={select} bind:value={furnished}>
					{#each ['any', 'yes', 'no'] as const as f (f)}<option value={f}>{r.furnishedOptions[f]}</option>{/each}
				</select>
			</div>
			<div class="space-y-1">
				<label for="rc-entree" class="block font-medium">{r.moveInBy}</label>
				<Input id="rc-entree" type="date" bind:value={moveInBy} />
			</div>
		{/if}
	</div>

	<div class="grid gap-4 md:grid-cols-2">
		<div class="space-y-1">
			<label for="rc-nom" class="block font-medium">{t.name}</label>
			<Input id="rc-nom" bind:value={name} autocomplete="off" aria-invalid={errors.name ? 'true' : undefined} />
			{#if errors.name}<p class="text-base text-destructive">{errors.name}</p>{/if}
		</div>
		<PhoneField id="rc-telephone" label={t.phone} bind:value={phone} bind:country error={errors.phone} />
	</div>

	<label class="flex min-h-11 items-start gap-3 text-base" data-testid="recherche-client-accord"
		><input type="checkbox" bind:checked={consent} class="mt-1 size-5 shrink-0" />{t.consent}</label
	>

	<div class="grid gap-4 md:grid-cols-2">
		{#if leads.length}
			<div class="space-y-1">
				<label for="rc-prospect" class="block font-medium">{t.lead}</label>
				<select id="rc-prospect" class={select} bind:value={leadId}>
					<option value="">{t.noLead}</option>
					{#each leads as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
				</select>
			</div>
		{/if}
		{#if canAssign}
			<div class="space-y-1">
				<label for="rc-agent" class="block font-medium">{t.agent}</label>
				<select id="rc-agent" class={select} bind:value={agentId}>
					<option value="">{t.noAgent}</option>
					{#each members as m (m.userId)}<option value={m.userId}>{m.name}</option>{/each}
				</select>
			</div>
		{/if}
	</div>

	<div class="flex flex-wrap gap-3">
		<Button type="submit">{submitLabel}</Button>
		<Button type="button" variant="outline" onclick={oncancel}>{t.cancel}</Button>
	</div>
</form>
