<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import EditorShell from '#lib/components/EditorShell.svelte';
	import { library } from '#lib/state/library.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	const pattern = $derived(library.get(page.params.id ?? ''));
</script>

{#if pattern}
	{#key pattern.id}
		<EditorShell {pattern}>{@render children()}</EditorShell>
	{/key}
{:else}
	<div class="missing">
		<h1>Pattern not found</h1>
		<p class="muted">It may have been deleted, or it lives in another browser.</p>
		<a class="btn" href={resolve('/')}>Back to your patterns</a>
	</div>
{/if}

<style>
	.missing {
		padding: 4rem 1.5rem;
		text-align: center;
	}
	.missing p {
		margin: 0.5rem 0 1.2rem;
	}
</style>
