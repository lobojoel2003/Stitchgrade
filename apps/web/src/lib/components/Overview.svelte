<script lang="ts">
	import { flaggedCells } from '@stitchgrade/engine';
	import Icon from './Icon.svelte';
	import { getEditor } from '#lib/state/editor.svelte.ts';

	const editor = getEditor();
	const flagged = $derived(flaggedCells(editor.grade));
	const open = $derived(editor.pattern.comments.filter((c) => !c.resolved));
</script>

<div class="overview">
	{#if flagged.length}
		<h2>{flagged.length} cell{flagged.length === 1 ? '' : 's'} to check</h2>
		<ul class="list">
			{#each flagged as c (`${c.valueId}:${c.sizeId}`)}
				<li>
					<button type="button" onclick={() => editor.selectCell(c.valueId, c.sizeId)}>
						<span class="mono key">{c.key}</span>
						<span class="badge">{editor.sizeLabel(c.sizeId)}</span>
						<span class="msg small">{c.issues[0]?.message}</span>
					</button>
				</li>
			{/each}
		</ul>
	{:else if editor.pattern.values.length}
		<div class="all-good">
			<Icon name="check" size={28} />
			<h2>Every size works</h2>
			<p class="muted">Every value fits its stitch repeat and every shaping fits its rows.</p>
		</div>
	{/if}

	{#if open.length}
		<h3><Icon name="comment" /> Open comments</h3>
		<ul class="list">
			{#each open as c (c.id)}
				<li>
					<button
						type="button"
						onclick={() => editor.selectCell(c.target.valueId, c.target.sizeId)}
					>
						<span class="mono key">{editor.value(c.target.valueId)?.key ?? '?'}</span>
						<span class="badge">{editor.sizeLabel(c.target.sizeId)}</span>
						<span class="msg small"><strong>{c.author}:</strong> {c.body}</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}

	<div class="help small">
		<h3><Icon name="info" /> How grading works</h3>
		<p>
			Click a <strong>value name</strong> to edit its formula, rounding and rules. Click a
			<strong>cell</strong> to see how it was worked out for that size, apply a suggestion, or leave a
			comment.
		</p>
		<p>
			A cell turns red when it breaks its <em>stitch repeat</em>, when a shaping needs more rows
			than the piece has, or when a stitch change can’t be split evenly. Suggestions show the
			nearest number that works and how much the finished size moves.
		</p>
	</div>
</div>

<style>
	.overview {
		display: grid;
		gap: 0.8rem;
		align-content: start;
	}
	h2 {
		font-size: 1.2rem;
	}
	h3 {
		font-size: 0.95rem;
		display: flex;
		gap: 0.35rem;
		align-items: center;
	}
	.list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 0.3rem;
	}
	.list button {
		display: grid;
		grid-template-columns: auto auto 1fr;
		grid-template-rows: auto auto;
		gap: 0.1rem 0.5rem;
		align-items: center;
		width: 100%;
		text-align: left;
		background: var(--card);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		padding: 0.45rem 0.6rem;
		cursor: pointer;
	}
	.list button:hover {
		border-color: var(--line-2);
		background: var(--paper-2);
	}
	.key {
		font-weight: 600;
		font-size: 0.85rem;
	}
	.msg {
		grid-column: 1 / -1;
		color: var(--ink-2);
	}
	.all-good {
		text-align: center;
		color: var(--ok);
		padding: 1rem 0;
	}
	.all-good h2 {
		margin-top: 0.3rem;
	}
	.all-good p {
		margin: 0.3rem 0 0;
	}
	.help {
		border-top: 1px solid var(--line);
		padding-top: 0.8rem;
		color: var(--ink-2);
	}
	.help p {
		margin: 0.4rem 0 0;
	}
</style>
