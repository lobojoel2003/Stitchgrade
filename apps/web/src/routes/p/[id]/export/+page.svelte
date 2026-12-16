<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		buildDocument,
		documentToText,
		estimateYardage,
		slugify,
		stringifyPattern
	} from '@stitchgrade/engine';
	import Icon from '#lib/components/Icon.svelte';
	import { copyText, download, pickTextFile } from '#lib/download.ts';
	import { getEditor } from '#lib/state/editor.svelte.ts';
	import { library } from '#lib/state/library.svelte.ts';
	import { toasts } from '#lib/toast.svelte.ts';

	const editor = getEditor();
	const p = $derived(editor.pattern);
	const g = $derived(editor.grade);
	const text = $derived(documentToText(buildDocument(g)));
	const yardage = $derived(new Map(estimateYardage(g).map((y) => [y.sizeId, y])));
	let busy = $state<string | null>(null);

	async function pdf(sizeId: string | null) {
		busy = sizeId ?? 'all';
		try {
			const { patternPdf, pdfName } = await import('#lib/pdf.ts');
			const bytes = await patternPdf(g, sizeId);
			download(pdfName(g, sizeId), new Blob([bytes as BlobPart], { type: 'application/pdf' }));
		} catch (e) {
			toasts.show(`PDF export failed: ${(e as Error).message}`, 'error');
		} finally {
			busy = null;
		}
	}

	async function zipAll() {
		busy = 'zip';
		try {
			const [{ patternPdf, pdfName }, { zipSync }] = await Promise.all([
				import('#lib/pdf.ts'),
				import('fflate')
			]);
			const files: Record<string, Uint8Array> = {};
			for (const s of p.sizes) files[pdfName(g, s.id)] = await patternPdf(g, s.id);
			files[pdfName(g, null)] = await patternPdf(g, null);
			const zip = zipSync(files, { level: 6 });
			download(`${slugify(p.title)}-pdfs.zip`, new Blob([zip], { type: 'application/zip' }));
			toasts.show(`Downloaded ${p.sizes.length + 1} PDFs`, 'ok');
		} catch (e) {
			toasts.show(`Export failed: ${(e as Error).message}`, 'error');
		} finally {
			busy = null;
		}
	}

	async function copy() {
		toasts.show(
			(await copyText(text)) ? 'Copied the pattern text' : 'Copy failed — select the text instead',
			'info'
		);
	}

	function patternFile() {
		download(
			`${slugify(p.title)}.stitchgrade.json`,
			stringifyPattern($state.snapshot(p)),
			'application/json'
		);
	}

	async function importComments() {
		const file = await pickTextFile();
		if (!file) return;
		try {
			const data = JSON.parse(file.text) as { id?: string };
			if (data.id !== p.id) {
				toasts.show(
					'That file is a different pattern. Import it from the library instead.',
					'error'
				);
				return;
			}
			const { newComments } = library.importJson(data);
			toasts.show(
				newComments
					? `Merged ${newComments} new comment${newComments === 1 ? '' : 's'}`
					: 'Merged — no new comments',
				'ok'
			);
		} catch (e) {
			toasts.show(`Could not read ${file.name}: ${(e as Error).message}`, 'error');
		}
	}
</script>

<div class="export">
	{#if g.counts.errors}
		<p class="preflight" role="alert">
			<Icon name="alert" />
			<span>
				{g.counts.flaggedCells} cell{g.counts.flaggedCells === 1 ? ' is' : 's are'} still flagged. You
				can export anyway, but knitters will get those numbers.
			</span>
			<a class="btn small" href={resolve('/p/[id]', { id: p.id })}>Review</a>
		</p>
	{:else}
		<p class="preflight ok">
			<Icon name="check" /> Every size fits its repeats and shaping. Ready to publish.
		</p>
	{/if}

	<section class="card block">
		<div class="head">
			<div>
				<h2 class="section-title">Classic — all sizes</h2>
				<p class="small muted">
					Every number written “96 (104, 112, 120)”, the way most patterns are published.
				</p>
			</div>
			<div class="row">
				<button type="button" class="btn small" onclick={copy}><Icon name="copy" /> Copy</button>
				<button
					type="button"
					class="btn small"
					onclick={() => download(`${slugify(p.title)}.md`, text, 'text/markdown')}
				>
					<Icon name="download" /> Markdown
				</button>
				<button
					type="button"
					class="btn small primary"
					disabled={busy !== null}
					onclick={() => pdf(null)}
					data-testid="pdf-all"
				>
					<Icon name="file" />
					{busy === 'all' ? 'Building…' : 'PDF'}
				</button>
			</div>
		</div>
		<pre class="text" data-testid="classic-text">{text}</pre>
	</section>

	<section class="card block">
		<div class="head">
			<div>
				<h2 class="section-title">One clean PDF per size</h2>
				<p class="small muted">
					Only that size’s numbers, its finished measurements, schematic and yardage.
				</p>
			</div>
			<button
				type="button"
				class="btn small primary"
				disabled={busy !== null}
				onclick={zipAll}
				data-testid="zip-all"
			>
				<Icon name="download" />
				{busy === 'zip' ? 'Building…' : `All ${p.sizes.length + 1} PDFs (.zip)`}
			</button>
		</div>
		<ul class="sizes">
			{#each p.sizes as s (s.id)}
				{@const y = yardage.get(s.id)}
				<li>
					<div>
						<strong class="size">{s.label}</strong>
						{#if y}<span class="small muted tabular">
								{Math.round(y.yards).toLocaleString('en-US')} yd · {y.skeins} skeins
							</span>{/if}
					</div>
					<button
						type="button"
						class="btn small"
						disabled={busy !== null}
						onclick={() => pdf(s.id)}
						data-testid="pdf-size-{s.label}"
						aria-label="PDF for size {s.label}"
					>
						<Icon name="file" />
						{busy === s.id ? '…' : 'PDF'}
					</button>
				</li>
			{/each}
		</ul>
	</section>

	<section class="card block">
		<h2 class="section-title">Share for tech editing</h2>
		<p class="small muted">
			Send the pattern file to your tech editor. They open it in Stitchgrade, comment on individual
			cells and send it back; importing it merges their comments with yours.
		</p>
		<div class="row">
			<button type="button" class="btn" onclick={patternFile}>
				<Icon name="download" /> Pattern file (.stitchgrade.json)
			</button>
			<button type="button" class="btn" onclick={importComments}>
				<Icon name="upload" /> Import comments
			</button>
		</div>
		<p class="small muted">
			Or check it from a terminal with the Stitchgrade CLI: <code>
				stitchgrade check {slugify(p.title)}.stitchgrade.json
			</code>
		</p>
	</section>
</div>

<style>
	.export {
		display: grid;
		grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
		gap: 1rem;
		padding: 1rem 1.25rem 1.5rem;
		align-items: start;
	}
	.preflight {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin: 0;
		padding: 0.6rem 0.9rem;
		border-radius: var(--radius);
		background: var(--error-soft);
		color: var(--error);
	}
	.preflight span {
		flex: 1;
	}
	.preflight.ok {
		background: var(--ok-soft);
		color: var(--ok);
	}
	.block {
		padding: 1rem 1.1rem;
		display: grid;
		gap: 0.7rem;
	}
	.block:first-of-type {
		grid-row: span 2;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 0.8rem;
		flex-wrap: wrap;
	}
	.head p,
	.block > p {
		margin: 0;
	}
	.text {
		margin: 0;
		max-height: 70vh;
		overflow: auto;
		white-space: pre-wrap;
		font-family: var(--mono);
		font-size: 0.8rem;
		line-height: 1.55;
		background: var(--paper);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		padding: 0.8rem 1rem;
	}
	.sizes {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
		gap: 0.4rem;
	}
	.sizes li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.4rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		padding: 0.4rem 0.4rem 0.4rem 0.7rem;
	}
	.sizes li div {
		display: grid;
	}
	.size {
		font-family: var(--serif);
		font-size: 1.05rem;
	}
	@media (max-width: 1000px) {
		.export {
			grid-template-columns: 1fr;
		}
		.block:first-of-type {
			grid-row: auto;
		}
	}
</style>
