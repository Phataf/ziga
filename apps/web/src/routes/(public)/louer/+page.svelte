<script lang="ts">
	import Results from '#lib/components/showcase/Results.svelte';

	let { data } = $props();
</script>

<Results {...data} />
