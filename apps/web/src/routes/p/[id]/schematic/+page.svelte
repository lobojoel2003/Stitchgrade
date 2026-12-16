<script lang="ts">
	import {
		buildSchematic,
		estimateYardage,
		formatLengthNumber,
		SCHEMATIC_DIMS,
		schematicDims,
		schematicSvg,
		slugify
	} from '@stitchgrade/engine';
	import Icon from '#lib/components/Icon.svelte';
	import Schematic from '#lib/components/Schematic.svelte';
	import { download } from '#lib/download.ts';
	import { getEditor } from '#lib/state/editor.svelte.ts';

	const editor = getEditor();
	const p = $derived(editor.pattern);
	const g = $derived(editor.grade);
	let nest = $state(true);

	const sizeId = $derived(
		p.sizes.some((s) => s.id === editor.sizeId) ? editor.sizeId : (p.sizes[0]?.id ?? '')
	);
	const drawing = $derived(buildSchematic(g, sizeId, nest ? {} : { only: sizeId }));
	const dimsBySize = $derived(new Map(p.sizes.map((s) => [s.id, schematicDims(g, s.id)])));
	const selected = $derived(dimsBySize.get(sizeId));
	const yardage = $derived(estimateYardage(g));
	const fmt = (n: number) => formatLengthNumber(n, p.units, p.formatting.fractions);
	const label = $derived(p.sizes.find((s) => s.id === sizeId)?.label ?? '');

	function downloadSvg() {
		const svg = schematicSvg(buildSchematic(g, sizeId, nest ? {} : { only: sizeId }), {
			background: '#fffdf8',
			title: `${p.title} — size ${label}`
		});
		download(`${slugify(p.title)}-schematic-${slugify(label)}.svg`, svg, 'image/svg+xml');
	}
</script>

<div class="schematic-page">
	<section class="card drawing">
		<div class="toolbar">
			<div class="sizes" role="tablist" aria-label="Size">
				{#each p.sizes as s (s.id)}
					<button
						type="button"
						role="tab"
						aria-selected={s.id === sizeId}
						class:active={s.id === sizeId}
						onclick={() => (editor.sizeId = s.id)}
					>
						{s.label}
					</button>
				{/each}
			</div>
			<div class="row">
				<label class="small toggle">
					<input type="checkbox" bind:checked={nest} /> Show every size
				</label>
				<button type="button" class="btn small" onclick={downloadSvg}>
					<Icon name="download" /> SVG
				</button>
			</div>
		</div>
		<div class="canvas" data-testid="schematic">
			<Schematic
				{drawing}
				title="{p.title} schematic, size {label}"
				onpick={(id: string) => {
					editor.sizeId = id;
				}}
			/>
		</div>
		<p class="small muted">
			Size <strong>{label}</strong> is drawn in ink{nest
				? '; the other sizes are nested behind it — click one to switch'
				: ''}. Dimensions are finished measurements.
		</p>
	</section>

	<section class="card side">
		<h2 class="section-title">Yardage</h2>
		<table class="yardage tabular">
			<thead>
				<tr>
					<th scope="col">Size</th><th scope="col">yd</th><th scope="col">m</th><th scope="col">
						g
					</th><th scope="col">skeins</th>
				</tr>
			</thead>
			<tbody>
				{#each yardage as y (y.sizeId)}
					<tr class:active={y.sizeId === sizeId}>
						<th scope="row">{p.sizes.find((s) => s.id === y.sizeId)?.label}</th>
						<td>{Math.round(y.yards).toLocaleString('en-US')}</td>
						<td>{Math.round(y.meters).toLocaleString('en-US')}</td>
						<td>{Math.round(y.grams).toLocaleString('en-US')}</td>
						<td>{y.skeins}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<p class="small muted">
			From the fabric area of the schematic and your swatch ({p.yarn.swatch.width} × {p.yarn.swatch
				.height}
			{p.units},
			{p.yarn.swatch.weight} g), plus {p.yarn.allowance}% for seaming and ends.
		</p>
	</section>

	<section class="card wide">
		<h2 class="section-title">Finished measurements</h2>
		<p class="small muted">
			Each dimension is a formula in {p.units === 'in' ? 'inches' : 'centimetres'}, usually a
			value’s
			<code>.finished</code> size or a size chart row. Leave one blank to estimate it.
		</p>
		<div class="scroller">
			<table class="dims tabular">
				<thead>
					<tr>
						<th scope="col">Dimension</th>
						<th scope="col">Formula</th>
						{#each p.sizes as s (s.id)}<th scope="col" class:active={s.id === sizeId}>
								{s.label}
							</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each SCHEMATIC_DIMS as d (d.key)}
						{@const err = selected?.errors[d.key]}
						<tr>
							<th scope="row" title={d.hint}>{d.label}</th>
							<td>
								<input
									class="mono"
									class:bad={!!err}
									value={p.schematic.dims[d.key] ?? ''}
									placeholder="estimated"
									aria-label="{d.label} formula"
									title={err ?? d.hint}
									oninput={(e) => {
										const v = e.currentTarget.value;
										if (v.trim()) p.schematic.dims[d.key] = v;
										else delete p.schematic.dims[d.key];
									}}
								/>
							</td>
							{#each p.sizes as s (s.id)}
								{@const r = dimsBySize.get(s.id)}
								<td class:est={!r?.given[d.key]} class:active={s.id === sizeId}>
									{r ? fmt(r.dims[d.key]) : ''}
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="small muted">
			<span class="est-sample">Grey</span> numbers are estimates from the other measurements.
		</p>
	</section>
</div>

<style>
	.schematic-page {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 330px;
		gap: 1rem;
		padding: 1rem 1.25rem 1.5rem;
		align-items: start;
	}
	.drawing,
	.side,
	.wide {
		padding: 1rem 1.1rem;
	}
	.wide {
		grid-column: 1 / -1;
	}
	.toolbar {
		display: flex;
		justify-content: space-between;
		gap: 0.6rem;
		flex-wrap: wrap;
		align-items: center;
	}
	.sizes {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}
	.sizes button {
		border: 1px solid var(--line-2);
		background: var(--card);
		padding: 0.2rem 0.65rem;
		border-radius: 999px;
		cursor: pointer;
		font-weight: 600;
		font-size: 0.85rem;
	}
	.sizes button.active {
		background: var(--ink);
		color: var(--paper);
		border-color: var(--ink);
	}
	.toggle {
		display: inline-flex;
		gap: 0.35rem;
		align-items: center;
	}
	.canvas {
		margin: 0.8rem 0 0.4rem;
		background:
			linear-gradient(var(--line) 1px, transparent 1px) 0 0 / 24px 24px,
			linear-gradient(90deg, var(--line) 1px, transparent 1px) 0 0 / 24px 24px,
			var(--card);
		background-blend-mode: normal;
		border-radius: var(--radius-sm);
		padding: 0.5rem;
		border: 1px solid var(--line);
	}
	.canvas :global(svg) {
		max-height: 62vh;
	}
	p {
		margin: 0.4rem 0 0;
	}
	table {
		border-collapse: collapse;
		width: 100%;
		font-size: 0.88rem;
	}
	th,
	td {
		padding: 0.3rem 0.45rem;
		text-align: right;
		border-bottom: 1px solid var(--line);
	}
	th:first-child,
	.dims td:nth-child(2) {
		text-align: left;
	}
	thead th {
		font-size: 0.74rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--muted);
	}
	tr.active,
	td.active,
	th.active {
		background: var(--accent-soft);
	}
	.scroller {
		overflow-x: auto;
		margin-top: 0.6rem;
	}
	.dims th[scope='row'] {
		white-space: nowrap;
		font-weight: 600;
	}
	.dims input {
		width: 15rem;
		font-size: 0.82rem;
	}
	.dims input.bad {
		border-color: var(--error);
		color: var(--error);
	}
	td.est,
	.est-sample {
		color: var(--muted);
		font-style: italic;
	}
	@media (max-width: 1000px) {
		.schematic-page {
			grid-template-columns: 1fr;
		}
	}
</style>
