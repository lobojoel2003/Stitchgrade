<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		parseTemplate,
		renderCombined,
		renderForSize,
		segmentsToBlocks,
		type Run
	} from '@stitchgrade/engine';
	import { getEditor } from '#lib/state/editor.svelte.ts';

	let { sizeId = null }: { sizeId?: string | null } = $props();
	const editor = getEditor();
	const p = $derived(editor.pattern);

	const blocks = $derived.by(() => {
		const parsed = parseTemplate(p.text);
		const segs = sizeId
			? renderForSize(parsed, editor.grade, sizeId)
			: renderCombined(parsed, editor.grade);
		return segmentsToBlocks(segs);
	});

	function jump(run: Run) {
		const id = run.value?.valueId;
		if (!id) return;
		const flagged = p.sizes.find((s) => editor.grade.cells[id]?.[s.id]?.issues.length);
		editor.selectCell(id, sizeId ?? flagged?.id ?? p.sizes[0]!.id);
		void goto(resolve('/p/[id]', { id: p.id }));
	}
</script>

{#snippet line(runs: Run[])}
	{#each runs as r, i (i)}
		{#if r.value}
			<button
				type="button"
				class="v"
				class:flag={r.value.flagged}
				class:b={r.bold}
				title={r.value.error ??
					`{${r.value.src}}${r.value.flagged ? ' — flagged, click to fix' : ''}`}
				onclick={() => jump(r)}
				disabled={!r.value.valueId}
			>
				{r.text}
			</button>
		{:else if r.bold}<strong>{r.text}</strong>{:else}{r.text}{/if}
	{/each}
{/snippet}

<article class="preview" data-testid="preview">
	{#each blocks as b, i (i)}
		{#if b.type === 'h1'}
			<h2>{@render line(b.lines[0]!)}</h2>
		{:else if b.type === 'h2'}
			<h3>{@render line(b.lines[0]!)}</h3>
		{:else if b.type === 'h3'}
			<h4>{@render line(b.lines[0]!)}</h4>
		{:else if b.type === 'li' || b.type === 'ol'}
			<p class="li"><span class="marker">{b.marker}</span>{@render line(b.lines[0]!)}</p>
		{:else}
			<p>
				{#each b.lines as l, k (k)}{#if k > 0}<br />{/if}{@render line(l)}{/each}
			</p>
		{/if}
	{:else}
		<p class="muted">Your pattern text will appear here, with every number filled in.</p>
	{/each}
</article>

<style>
	.preview {
		font-family: var(--serif);
		font-size: 1.02rem;
		line-height: 1.65;
		color: var(--ink);
	}
	h2 {
		font-size: 1.35rem;
		color: var(--accent-ink);
		margin: 1.4rem 0 0.4rem;
		padding-bottom: 0.25rem;
		border-bottom: 1px solid var(--line);
	}
	h3 {
		font-size: 1.12rem;
		margin: 1.1rem 0 0.3rem;
	}
	h4 {
		font-size: 1rem;
		font-family: var(--sans);
		margin: 0.9rem 0 0.2rem;
	}
	.preview > :first-child {
		margin-top: 0;
	}
	p {
		margin: 0 0 0.75rem;
	}
	.li {
		display: flex;
		gap: 0.5rem;
		margin-bottom: 0.25rem;
	}
	.marker {
		color: var(--muted);
		min-width: 1.2rem;
	}
	.v {
		font: inherit;
		font-family: var(--sans);
		font-size: 0.93em;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		color: var(--note);
		background: var(--note-soft);
		border: 0;
		border-radius: 4px;
		padding: 0 0.25rem;
		cursor: pointer;
	}
	.v:disabled {
		cursor: default;
	}
	.v.flag {
		color: var(--error);
		background: var(--error-soft);
		box-shadow: inset 0 -2px 0 var(--error);
	}
</style>
