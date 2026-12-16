<script lang="ts">
	import { parseTemplate, sizeRefErrors, unknownRefs, FILTERS } from '@stitchgrade/engine';
	import Icon from '#lib/components/Icon.svelte';
	import Preview from '#lib/components/Preview.svelte';
	import TemplateEditor from '#lib/components/TemplateEditor.svelte';
	import type { TemplateEditorApi } from '#lib/types.ts';
	import { getEditor } from '#lib/state/editor.svelte.ts';

	const editor = getEditor();
	const p = $derived(editor.pattern);
	let te = $state<TemplateEditorApi>();
	let previewSize = $state<string>('all');

	const parsed = $derived(parseTemplate(p.text));
	const problems = $derived([
		...parsed.errors.map((e) => `Line ${e.line}: ${e.message}`),
		...unknownRefs(parsed, editor.grade).map(
			(r) => `“${r}” is not a value, size chart row or built-in name`
		),
		...sizeRefErrors(parsed, p)
	]);
	const unused = $derived(
		p.values.filter((v) => ![...parsed.refs].some((r) => r === v.key || r.startsWith(`${v.key}.`)))
	);

	const snippets = $derived([
		{
			label: 'Some sizes only',
			text: `{#sizes ${p.sizes.at(-2)?.label ?? 'L'}..${p.sizes.at(-1)?.label ?? 'XL'}}…{/sizes}`
		},
		{ label: 'If / else', text: '{#if bust > 50}…{:else}…{/if}' },
		{ label: 'Size name', text: '{size}' },
		{ label: 'Note to self', text: '{! … }' }
	]);
</script>

<div class="write">
	<section class="left">
		<div class="head">
			<h2 class="section-title">Pattern text</h2>
			<span class="small muted">
				Write <code>&lbrace;name&rbrace;</code> wherever a number changes by size.
			</span>
		</div>
		<TemplateEditor bind:api={te} />
		{#if problems.length}
			<ul class="problems" aria-label="Problems in the text">
				{#each problems as pr, i (i)}<li><Icon name="alert" /> {pr}</li>{/each}
			</ul>
		{/if}
		<div class="palette card">
			<div>
				<h3>Values</h3>
				<div class="chips">
					{#each p.values as v (v.id)}
						<button
							type="button"
							class="chip mono"
							class:unused={unused.includes(v)}
							title={unused.includes(v) ? 'Not used in the text yet' : v.label}
							onclick={() => te?.insert(`{${v.key}}`)}
						>
							{v.key}
						</button>
					{/each}
				</div>
			</div>
			<div>
				<h3>Size chart</h3>
				<div class="chips">
					{#each p.chart as r (r.id)}
						<button type="button" class="chip mono" onclick={() => te?.insert(`{${r.key}}`)}>
							{r.key}
						</button>
					{/each}
				</div>
			</div>
			<div>
				<h3>Blocks</h3>
				<div class="chips">
					{#each snippets as s (s.label)}
						<button type="button" class="chip" onclick={() => te?.insert(s.text)}>{s.label}</button>
					{/each}
				</div>
			</div>
			<details>
				<summary class="small">Filters and formatting</summary>
				<ul class="small filters">
					{#each Object.entries(FILTERS) as [name, doc] (name)}
						<li><code>&lbrace;x | {name}&rbrace;</code> — {doc}</li>
					{/each}
					<li>
						Shaping values expose <code>.every</code>, <code>.reps</code>, <code>.every2</code>,
						<code>.reps2</code>, <code>.remaining</code> …
					</li>
					<li>Stitch counts with a finished size expose <code>.finished</code>.</li>
					<li>
						<code># Heading</code>, <code>- list item</code> and <code>**bold**</code> carry into the
						PDF.
					</li>
				</ul>
			</details>
		</div>
	</section>
	<section class="right card">
		<div class="head">
			<h2 class="section-title">Preview</h2>
			<label class="small">
				<span class="sr-only">Preview size</span>
				<select bind:value={previewSize} data-testid="preview-size">
					<option value="all">All sizes (classic)</option>
					{#each p.sizes as s (s.id)}<option value={s.id}>Size {s.label} only</option>{/each}
				</select>
			</label>
		</div>
		<Preview sizeId={previewSize === 'all' ? null : previewSize} />
	</section>
</div>

<style>
	.write {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 1rem;
		padding: 1rem 1.25rem 1.5rem;
		align-items: start;
	}
	.left {
		display: grid;
		gap: 0.7rem;
		grid-template-rows: auto minmax(460px, 62vh) auto auto;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.6rem;
		flex-wrap: wrap;
	}
	.head .section-title {
		margin: 0;
	}
	.right {
		padding: 1rem 1.4rem 1.4rem;
		position: sticky;
		top: 64px;
		max-height: calc(100vh - 80px);
		overflow: auto;
	}
	.right .head {
		margin-bottom: 0.8rem;
		position: sticky;
		top: -1rem;
		background: var(--card);
		padding: 0.4rem 0;
		z-index: 1;
	}
	.problems {
		list-style: none;
		margin: 0;
		padding: 0.6rem 0.8rem;
		background: var(--error-soft);
		color: var(--error);
		border-radius: var(--radius-sm);
		font-size: 0.86rem;
		display: grid;
		gap: 0.2rem;
	}
	.palette {
		padding: 0.8rem 1rem;
		display: grid;
		gap: 0.7rem;
	}
	.palette h3 {
		font-family: var(--sans);
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
		margin-bottom: 0.3rem;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}
	.chip {
		border: 1px solid var(--line-2);
		background: var(--paper);
		border-radius: 999px;
		padding: 0.1rem 0.55rem;
		font-size: 0.78rem;
		cursor: pointer;
	}
	.chip:hover {
		border-color: var(--accent);
		color: var(--accent-ink);
	}
	.chip.unused {
		border-style: dashed;
		color: var(--muted);
	}
	.filters {
		margin: 0.4rem 0 0;
		padding-left: 1.1rem;
		display: grid;
		gap: 0.2rem;
	}
	summary {
		cursor: pointer;
		color: var(--ink-2);
	}
	@media (max-width: 1000px) {
		.write {
			grid-template-columns: 1fr;
		}
		.right {
			position: static;
			max-height: none;
		}
	}
</style>
