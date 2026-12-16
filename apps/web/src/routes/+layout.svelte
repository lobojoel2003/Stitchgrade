<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Logo from '#lib/components/Logo.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Toasts from '#lib/components/Toasts.svelte';
	import { build, REPO_URL } from '#lib/build.ts';
	import { library } from '#lib/state/library.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		library.load();
		const flush = () => library.persistNow();
		window.addEventListener('pagehide', flush);
		return () => window.removeEventListener('pagehide', flush);
	});

	const onSettings = $derived(page.route.id === '/settings');
</script>

<div class="app">
	<header class="top">
		<a class="brand" href={resolve('/')} aria-label="Stitchgrade — your patterns">
			<Logo />
			<span class="word">Stitch<em>grade</em></span>
		</a>
		<nav aria-label="Main">
			<a href={resolve('/')} class:active={page.route.id === '/'}>Patterns</a>
			<a href={resolve('/settings')} class:active={onSettings}>
				<Icon name="settings" /> Settings
			</a>
		</nav>
	</header>

	<main>
		{#if library.ready}
			{@render children()}
		{:else}
			<p class="loading muted">Loading your patterns…</p>
		{/if}
	</main>

	<footer class="foot">
		<span>
			Stitchgrade <span class="tabular" title={`Built ${build.builtAt}`}>v{build.version}</span>
			<span class="muted">· build {build.number} · {build.commit}</span>
		</span>
		<span class="muted">
			Your patterns stay in this browser.
			<a href={REPO_URL} rel="external noopener" target="_blank">Source</a> (AGPL-3.0)
		</span>
	</footer>
</div>

<Toasts />

<style>
	.app {
		min-height: 100vh;
		display: grid;
		grid-template-rows: auto 1fr auto;
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.55rem 1.25rem;
		border-bottom: 1px solid var(--line);
		background: color-mix(in srgb, var(--card) 85%, transparent);
		backdrop-filter: blur(8px);
		position: sticky;
		top: 0;
		z-index: 30;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		text-decoration: none;
		color: var(--ink);
	}
	.word {
		font-family: var(--serif);
		font-size: 1.3rem;
		font-weight: 600;
		letter-spacing: -0.01em;
	}
	.word em {
		color: var(--accent);
		font-style: italic;
	}
	nav {
		display: flex;
		gap: 0.25rem;
	}
	nav a {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.35rem 0.7rem;
		border-radius: var(--radius-sm);
		color: var(--ink-2);
		text-decoration: none;
		font-weight: 500;
	}
	nav a:hover {
		background: var(--paper-2);
	}
	nav a.active {
		background: var(--accent-soft);
		color: var(--accent-ink);
	}
	main {
		min-width: 0;
	}
	.loading {
		padding: 3rem;
		text-align: center;
	}
	.foot {
		display: flex;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.5rem;
		padding: 0.8rem 1.25rem;
		font-size: 0.8rem;
		border-top: 1px solid var(--line);
		color: var(--ink-2);
	}
</style>
