<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		buildSchematic,
		gradePattern,
		slugify,
		stringifyPattern,
		type Pattern
	} from '@stitchgrade/engine';
	import Icon from '#lib/components/Icon.svelte';
	import Schematic from '#lib/components/Schematic.svelte';
	import { download, pickTextFile } from '#lib/download.ts';
	import { library } from '#lib/state/library.svelte.ts';
	import { timeAgo } from '#lib/time.ts';
	import { toasts } from '#lib/toast.svelte.ts';

	function open(p: Pattern) {
		void goto(resolve('/p/[id]', { id: p.id }));
	}

	function summary(p: Pattern) {
		const g = gradePattern(p);
		const mid = p.sizes[Math.floor((p.sizes.length - 1) / 2)];
		const drawing = mid ? buildSchematic(g, mid.id, { only: mid.id }) : null;
		return { g, drawing };
	}

	async function importFile() {
		const file = await pickTextFile();
		if (!file) return;
		try {
			const { pattern, merged, newComments } = library.importJson(JSON.parse(file.text));
			toasts.show(
				merged
					? `Merged “${pattern.title}”${newComments ? ` — ${newComments} new comment${newComments === 1 ? '' : 's'}` : ''}`
					: `Imported “${pattern.title}”`,
				'ok'
			);
		} catch (e) {
			toasts.show(`Could not import ${file.name}: ${(e as Error).message}`, 'error');
		}
	}

	function remove(p: Pattern) {
		library.remove(p.id);
		toasts.show(`Deleted “${p.title}”`, 'info', {
			label: 'Undo',
			run: () => library.restore(p.id)
		});
	}
</script>

<svelte:head>
	<title>Your patterns · Stitchgrade</title>
</svelte:head>

<section class="hero">
	<div>
		<h1>Write it once. <em>Grade every size.</em></h1>
		<p class="lede">
			Name your numbers — <code>Cast on &lbrace;body_sts&rbrace; stitches</code> — and Stitchgrade works
			them out for every size, flags the ones that break a stitch repeat or need an impossible shaping
			rate, and suggests the nearest number that works.
		</p>
	</div>
	<div class="actions">
		<button type="button" class="btn primary" onclick={() => open(library.createBlank())}>
			<Icon name="plus" /> New pattern
		</button>
		<button type="button" class="btn" onclick={() => open(library.createExample())}>
			<Icon name="sparkle" /> Open the example
		</button>
		<button type="button" class="btn" onclick={importFile}>
			<Icon name="upload" /> Import file
		</button>
	</div>
</section>

{#if library.storageError}
	<p class="banner" role="alert"><Icon name="alert" /> {library.storageError}</p>
{/if}

<section class="library" aria-label="Your patterns">
	{#each library.visible as p (p.id)}
		{@const s = summary(p)}
		<article class="pattern card">
			<a class="thumb" href={resolve('/p/[id]', { id: p.id })} aria-label="Open {p.title}">
				{#if s.drawing && s.drawing.outlines.length}
					<Schematic drawing={s.drawing} compact title="{p.title} schematic" />
				{/if}
			</a>
			<div class="body">
				<h2><a href={resolve('/p/[id]', { id: p.id })}>{p.title}</a></h2>
				<p class="muted small">
					{p.designer ? `${p.designer} · ` : ''}{p.sizes.length} sizes · {p.values.length} values · edited
					{timeAgo(p.updatedAt)}
				</p>
				<div class="row status">
					{#if s.g.counts.errors}
						<span class="badge error">
							<Icon name="alert" size={12} />
							{s.g.counts.flaggedCells} flagged
						</span>
					{:else if p.values.length}
						<span class="badge ok"><Icon name="check" size={12} /> All sizes work</span>
					{:else}
						<span class="badge">Empty</span>
					{/if}
					{#if p.comments.some((c) => !c.resolved)}
						<span class="badge note">
							<Icon name="comment" size={12} />
							{p.comments.filter((c) => !c.resolved).length} open
						</span>
					{/if}
				</div>
			</div>
			<div class="tools">
				<button
					type="button"
					class="btn ghost small"
					title="Duplicate"
					onclick={() => library.duplicate(p.id)}
				>
					<Icon name="copy" label="Duplicate {p.title}" />
				</button>
				<button
					type="button"
					class="btn ghost small"
					title="Download .stitchgrade.json"
					onclick={() =>
						download(
							`${slugify(p.title)}.stitchgrade.json`,
							stringifyPattern($state.snapshot(p)),
							'application/json'
						)}
				>
					<Icon name="download" label="Download {p.title}" />
				</button>
				<button
					type="button"
					class="btn ghost small danger"
					title="Delete"
					onclick={() => remove(p)}
				>
					<Icon name="trash" label="Delete {p.title}" />
				</button>
			</div>
		</article>
	{:else}
		<div class="empty card">
			<h2>No patterns yet</h2>
			<p class="muted">
				Start from scratch or open the nine-size example pullover to see how grading works.
			</p>
			<div class="row">
				<button type="button" class="btn primary" onclick={() => open(library.createBlank())}>
					New pattern
				</button>
				<button type="button" class="btn" onclick={() => open(library.createExample())}>
					Open the example
				</button>
			</div>
		</div>
	{/each}
</section>

<section class="how">
	<div>
		<h3><Icon name="grid" /> A grid of every number</h3>
		<p>
			Each named value, for each size. Cells that break the repeat or the shaping turn red, with a
			fix one click away.
		</p>
	</div>
	<div>
		<h3><Icon name="shirt" /> Live schematics</h3>
		<p>
			The schematic redraws as you type, with every size nested behind the one you are checking.
		</p>
	</div>
	<div>
		<h3><Icon name="file" /> Classic or per-size PDFs</h3>
		<p>
			Export “96 (104, 112, 120)” the classic way, or one clean PDF per size with only that size’s
			numbers.
		</p>
	</div>
	<div>
		<h3><Icon name="comment" /> Tech-edit in place</h3>
		<p>
			Comments live on individual cells, so a tech editor can point at exactly the number that is
			wrong.
		</p>
	</div>
</section>

<style>
	.hero {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: 2rem;
		flex-wrap: wrap;
		padding: 2.6rem 1.5rem 1.6rem;
		max-width: 1200px;
		margin: 0 auto;
	}
	.hero h1 {
		font-size: clamp(1.8rem, 3.6vw, 2.6rem);
		max-width: 30ch;
	}
	.hero h1 em {
		color: var(--accent);
	}
	.lede {
		max-width: 60ch;
		color: var(--ink-2);
		font-size: 1.05rem;
		margin: 0.8rem 0 0;
	}
	.lede code {
		background: var(--paper-2);
		padding: 0.05rem 0.35rem;
		border-radius: 4px;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.banner {
		max-width: 1200px;
		margin: 0 auto 1rem;
		padding: 0.6rem 1rem;
		background: var(--error-soft);
		color: var(--error);
		border-radius: var(--radius);
	}
	.library {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
		gap: 1rem;
		padding: 0 1.5rem 2rem;
		max-width: 1200px;
		margin: 0 auto;
	}
	.pattern {
		display: grid;
		grid-template-rows: auto 1fr;
		overflow: hidden;
		position: relative;
		transition:
			transform 0.12s,
			box-shadow 0.12s;
	}
	.pattern:hover {
		transform: translateY(-2px);
		box-shadow: var(--shadow-lg);
	}
	.thumb {
		display: block;
		background:
			radial-gradient(circle at 1px 1px, var(--line) 1px, transparent 0) 0 0 / 14px 14px,
			var(--paper-2);
		padding: 0.6rem 1.4rem 0.2rem;
		height: 150px;
	}
	.thumb :global(svg) {
		height: 100%;
	}
	.body {
		padding: 0.8rem 1rem 1rem;
	}
	.body h2 {
		font-size: 1.2rem;
	}
	.body h2 a {
		color: var(--ink);
		text-decoration: none;
	}
	.body h2 a:hover {
		color: var(--accent-ink);
	}
	.body p {
		margin: 0.25rem 0 0.6rem;
	}
	.tools {
		position: absolute;
		top: 0.4rem;
		right: 0.4rem;
		display: flex;
		gap: 0.1rem;
		opacity: 0;
		transition: opacity 0.12s;
		background: var(--card);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow);
	}
	.pattern:hover .tools,
	.pattern:focus-within .tools {
		opacity: 1;
	}
	.empty {
		padding: 2rem;
		grid-column: 1 / -1;
		text-align: center;
	}
	.empty .row {
		justify-content: center;
	}
	.how {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
		gap: 1.5rem;
		max-width: 1200px;
		margin: 0 auto;
		padding: 1rem 1.5rem 3rem;
	}
	.how h3 {
		font-size: 1.02rem;
		display: flex;
		gap: 0.4rem;
		align-items: center;
		color: var(--accent-ink);
	}
	.how p {
		margin: 0.35rem 0 0;
		color: var(--ink-2);
		font-size: 0.92rem;
	}
	@media (hover: none) {
		.tools {
			opacity: 1;
		}
	}
</style>
