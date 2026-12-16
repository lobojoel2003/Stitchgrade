<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Pattern } from '@stitchgrade/engine';
	import Icon, { type IconName } from './Icon.svelte';
	import { Editor, setEditor } from '#lib/state/editor.svelte.ts';
	import { contentSignature, library } from '#lib/state/library.svelte.ts';
	import { timeAgo } from '#lib/time.ts';

	let { pattern, children }: { pattern: Pattern; children: Snippet } = $props();

	// The editor is created once per pattern; the layout re-keys on id.
	// svelte-ignore state_referenced_locally
	const editor = new Editor(pattern);
	setEditor(editor);

	$effect(() => {
		editor.changed(contentSignature(editor.pattern));
	});

	const id = $derived(editor.pattern.id);
	const tabs = $derived([
		{ href: resolve('/p/[id]', { id }), route: '/p/[id]', label: 'Grade', icon: 'grid' },
		{ href: resolve('/p/[id]/write', { id }), route: '/p/[id]/write', label: 'Write', icon: 'pen' },
		{
			href: resolve('/p/[id]/chart', { id }),
			route: '/p/[id]/chart',
			label: 'Sizes & gauge',
			icon: 'ruler'
		},
		{
			href: resolve('/p/[id]/schematic', { id }),
			route: '/p/[id]/schematic',
			label: 'Schematic',
			icon: 'shirt'
		},
		{
			href: resolve('/p/[id]/export', { id }),
			route: '/p/[id]/export',
			label: 'Export',
			icon: 'download'
		}
	] satisfies { href: string; route: string; label: string; icon: IconName }[]);

	const counts = $derived(editor.grade.counts);

	function onkeydown(e: KeyboardEvent) {
		const mod = e.metaKey || e.ctrlKey;
		if (!mod) return;
		const t = e.target as HTMLElement | null;
		const typing = t?.closest('input, textarea, select, [contenteditable]');
		if (typing) return;
		const key = e.key.toLowerCase();
		if (key === 'z' && !e.shiftKey) {
			e.preventDefault();
			editor.undo();
		} else if ((key === 'z' && e.shiftKey) || key === 'y') {
			e.preventDefault();
			editor.redo();
		}
	}

	let now = $state(Date.now());
	$effect(() => {
		const t = setInterval(() => (now = Date.now()), 15_000);
		return () => clearInterval(t);
	});
</script>

<svelte:window {onkeydown} />

<svelte:head>
	<title>{editor.pattern.title} · Stitchgrade</title>
</svelte:head>

<div class="editor">
	<div class="bar">
		<div class="title">
			<a class="back btn ghost small" href={resolve('/')} aria-label="All patterns">
				<Icon name="left" />
			</a>
			<input
				class="name"
				aria-label="Pattern title"
				bind:value={editor.pattern.title}
				spellcheck="false"
			/>
			<span class="status small muted" aria-live="polite">
				{#if library.saving}
					Saving…
				{:else if library.storageError}
					<span class="err">{library.storageError}</span>
				{:else}
					Saved {timeAgo(editor.pattern.updatedAt, now)}
				{/if}
			</span>
		</div>
		<div class="row tools">
			{#if counts.errors}
				<a class="badge error" href={resolve('/p/[id]', { id })} title="Flagged cells">
					<Icon name="alert" size={12} />
					{counts.flaggedCells} flagged
				</a>
			{:else if editor.pattern.values.length}
				<span class="badge ok"><Icon name="check" size={12} /> All sizes work</span>
			{/if}
			{#if editor.openComments}
				<span class="badge note"><Icon name="comment" size={12} /> {editor.openComments} open</span>
			{/if}
			<button
				type="button"
				class="btn ghost small"
				disabled={!editor.history.canUndo}
				onclick={() => editor.undo()}
				title="Undo (Ctrl+Z)"
			>
				<Icon name="undo" label="Undo" />
			</button>
			<button
				type="button"
				class="btn ghost small"
				disabled={!editor.history.canRedo}
				onclick={() => editor.redo()}
				title="Redo (Ctrl+Shift+Z)"
			>
				<Icon name="redo" label="Redo" />
			</button>
		</div>
	</div>
	<nav class="tabs" aria-label="Pattern sections">
		{#each tabs as t (t.route)}
			<a
				href={t.href}
				class:active={page.route.id === t.route}
				aria-current={page.route.id === t.route ? 'page' : undefined}
			>
				<Icon name={t.icon} />
				{t.label}
			</a>
		{/each}
	</nav>
	<div class="content">
		{@render children()}
	</div>
</div>

<style>
	.editor {
		display: grid;
		grid-template-rows: auto auto 1fr;
		min-height: 100%;
	}
	.bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
		padding: 0.8rem 1.25rem 0.3rem;
	}
	.title {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-width: 0;
		flex: 1;
	}
	.name {
		font-family: var(--serif);
		font-size: 1.55rem;
		font-weight: 600;
		border: 1px solid transparent;
		background: transparent;
		padding: 0.1rem 0.35rem;
		min-width: 6ch;
		width: min(100%, 28ch);
	}
	.name:hover {
		border-color: var(--line);
	}
	.status {
		white-space: nowrap;
	}
	.status .err {
		color: var(--error);
	}
	.tools .badge {
		text-decoration: none;
	}
	.tabs {
		display: flex;
		gap: 0.1rem;
		padding: 0 1.25rem;
		border-bottom: 1px solid var(--line);
		overflow-x: auto;
	}
	.tabs a {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.55rem 0.85rem;
		color: var(--ink-2);
		text-decoration: none;
		font-weight: 500;
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
		white-space: nowrap;
	}
	.tabs a:hover {
		color: var(--ink);
	}
	.tabs a.active {
		color: var(--accent-ink);
		border-bottom-color: var(--accent);
	}
	.content {
		min-width: 0;
	}
</style>
