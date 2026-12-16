<script lang="ts">
	import { formatLengthNumber, joinSizes, yarnPerArea } from '@stitchgrade/engine';
	import Icon from '#lib/components/Icon.svelte';
	import { getEditor, parseFraction } from '#lib/state/editor.svelte.ts';
	import { toasts } from '#lib/toast.svelte.ts';

	const editor = getEditor();
	const p = $derived(editor.pattern);
	const units = $derived(p.units);
	const perArea = $derived(yarnPerArea(p));
	const sample = $derived(
		joinSizes(
			p.sizes.map((_, i) => String(96 + i * 8)),
			p.formatting
		)
	);

	function cellValue(n: number | null | undefined) {
		if (n === null || n === undefined) return '';
		return units === 'in' ? formatLengthNumber(n, 'in', 'eighth') : String(n);
	}

	function setCell(rowId: string, sizeId: string, text: string) {
		const row = p.chart.find((r) => r.id === rowId);
		if (!row) return;
		const n = parseFraction(text);
		if (n === null && text.trim()) {
			toasts.show(`“${text}” is not a number`, 'error');
			return;
		}
		row.values[sizeId] = n;
	}

	function onpaste(e: ClipboardEvent, r: number, c: number) {
		const text = e.clipboardData?.getData('text/plain') ?? '';
		if (!/[\t\n]/.test(text.trim())) return;
		e.preventDefault();
		const n = editor.pasteChart(r, c, text);
		toasts.show(`Pasted ${n} measurement${n === 1 ? '' : 's'}`, 'ok');
	}
</script>

<div class="chart-page">
	<section class="card block wide">
		<div class="head">
			<h2 class="section-title">Sizes and size chart</h2>
			<p class="small muted">
				One column per size. Rows are body measurements, ease or any number that changes by size —
				use their names in formulas. Paste straight from a spreadsheet.
			</p>
		</div>
		<div class="scroller">
			<table class="chart">
				<thead>
					<tr>
						<th class="name-col" scope="col">Name</th>
						<th scope="col">Label</th>
						<th scope="col" title="A length in {units}">Len</th>
						{#each p.sizes as s, i (s.id)}
							<th scope="col" class="size-col">
								<input class="size-label" bind:value={s.label} aria-label="Size {i + 1} name" />
								<div class="size-tools">
									<button
										type="button"
										class="btn ghost small"
										disabled={i === 0}
										onclick={() => editor.moveSize(s.id, -1)}
									>
										<Icon name="left" size={12} label="Move {s.label} left" />
									</button>
									<button
										type="button"
										class="btn ghost small danger"
										disabled={p.sizes.length <= 1}
										onclick={() => editor.removeSize(s.id)}
									>
										<Icon name="x" size={12} label="Remove size {s.label}" />
									</button>
									<button
										type="button"
										class="btn ghost small"
										disabled={i === p.sizes.length - 1}
										onclick={() => editor.moveSize(s.id, 1)}
									>
										<Icon name="right" size={12} label="Move {s.label} right" />
									</button>
								</div>
							</th>
						{/each}
						<th scope="col">
							<button
								type="button"
								class="btn small"
								onclick={() => editor.addSize()}
								data-testid="add-size"
							>
								<Icon name="plus" /> Size
							</button>
						</th>
					</tr>
				</thead>
				<tbody>
					{#each p.chart as row, r (row.id)}
						<tr>
							<td>
								<input
									class="mono key"
									value={row.key}
									aria-label="Row name"
									spellcheck="false"
									onchange={(e) => editor.renameChartRow(row.id, e.currentTarget.value.trim())}
								/>
							</td>
							<td><input bind:value={row.label} aria-label="Row label" /></td>
							<td class="center">
								<input
									type="checkbox"
									bind:checked={row.length}
									aria-label="{row.key} is a length"
								/>
							</td>
							{#each p.sizes as s, c (s.id)}
								<td>
									<input
										class="num tabular"
										value={cellValue(row.values[s.id])}
										inputmode="decimal"
										aria-label="{row.key} for size {s.label}"
										onchange={(e) => setCell(row.id, s.id, e.currentTarget.value)}
										onpaste={(e) => onpaste(e, r, c)}
									/>
								</td>
							{/each}
							<td>
								<button
									type="button"
									class="btn ghost small danger"
									onclick={() => editor.removeChartRow(row.id)}
								>
									<Icon name="trash" label="Remove {row.key}" />
								</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<button type="button" class="btn small" onclick={() => editor.addChartRow()}>
			<Icon name="plus" /> Add a row
		</button>
	</section>

	<section class="card block">
		<h2 class="section-title">Pattern</h2>
		<div class="grid-2">
			<label class="field"><span>Designer</span><input bind:value={p.designer} /></label>
			<label class="field">
				<span>Units</span>
				<select bind:value={p.units}>
					<option value="in">Inches</option>
					<option value="cm">Centimetres</option>
				</select>
				<span class="hint">Switching units doesn’t convert numbers you’ve entered.</span>
			</label>
		</div>
		<label class="field">
			<span>Description</span><textarea rows="3" bind:value={p.description}></textarea>
		</label>
	</section>

	<section class="card block">
		<h2 class="section-title">Gauge</h2>
		<div class="grid-3">
			<label class="field">
				<span>Stitches</span><input
					type="number"
					min="0"
					step="0.5"
					bind:value={p.gauge.stitches}
				/>
			</label>
			<label class="field">
				<span>Rows</span><input type="number" min="0" step="0.5" bind:value={p.gauge.rows} />
			</label>
			<label class="field">
				<span>Over ({units})</span><input
					type="number"
					min="0"
					step="0.5"
					bind:value={p.gauge.over}
				/>
			</label>
		</div>
		<div class="grid-2">
			<label class="field">
				<span>Stitch pattern</span><input bind:value={p.gauge.stitch} placeholder="stockinette" />
			</label>
			<label class="field">
				<span>Needle</span><input bind:value={p.gauge.needle} placeholder="US 7 (4.5 mm)" />
			</label>
		</div>
		<p class="small muted tabular">
			= {(p.gauge.stitches / (p.gauge.over || 1)).toFixed(2)} sts and {(
				p.gauge.rows / (p.gauge.over || 1)
			).toFixed(2)} rows per {units}
			— use <code>sts_per_{units}</code> and <code>rows_per_{units}</code> in formulas.
		</p>
	</section>

	<section class="card block">
		<h2 class="section-title">Yarn and swatch</h2>
		<label class="field">
			<span>Yarn</span><input bind:value={p.yarn.name} placeholder="Worsted-weight wool" />
		</label>
		<div class="grid-3">
			<label class="field">
				<span>Skein length</span><input type="number" min="0" bind:value={p.yarn.skeinLength} />
			</label>
			<label class="field">
				<span>Unit</span>
				<select bind:value={p.yarn.lengthUnit}>
					<option value="yd">yards</option>
					<option value="m">metres</option>
				</select>
			</label>
			<label class="field">
				<span>Skein weight (g)</span><input type="number" min="0" bind:value={p.yarn.skeinWeight} />
			</label>
		</div>
		<div class="grid-3">
			<label class="field">
				<span>Swatch width ({units})</span><input
					type="number"
					min="0"
					step="0.25"
					bind:value={p.yarn.swatch.width}
				/>
			</label>
			<label class="field">
				<span>Swatch height ({units})</span><input
					type="number"
					min="0"
					step="0.25"
					bind:value={p.yarn.swatch.height}
				/>
			</label>
			<label class="field">
				<span>Swatch weight (g)</span><input
					type="number"
					min="0"
					step="0.5"
					bind:value={p.yarn.swatch.weight}
				/>
			</label>
		</div>
		<label class="field allowance">
			<span>Extra for seaming and ends: {p.yarn.allowance}%</span>
			<input type="range" min="0" max="30" step="1" bind:value={p.yarn.allowance} />
		</label>
		<p class="small muted tabular">
			Weigh your blocked swatch. It uses {perArea ? perArea.toFixed(2) : '—'}
			{p.yarn.lengthUnit} per square {units}; yardage per size is on the Schematic tab.
		</p>
	</section>

	<section class="card block">
		<h2 class="section-title">Formatting</h2>
		<div class="grid-2">
			<label class="field">
				<span>Group sizes in brackets every</span>
				<select bind:value={p.formatting.groupSize}>
					<option value={0}>never — one pair of parentheses</option>
					{#each [2, 3, 4, 5] as n (n)}<option value={n}>{n} sizes</option>{/each}
				</select>
			</label>
			<label class="field">
				<span>Inch lengths</span>
				<select bind:value={p.formatting.fractions}>
					<option value="quarter">¼ fractions</option>
					<option value="eighth">⅛ fractions</option>
					<option value="decimal">decimals</option>
				</select>
			</label>
			<label class="field">
				<span>PDF paper</span>
				<select bind:value={p.formatting.paper}>
					<option value="letter">US Letter</option>
					<option value="a4">A4</option>
				</select>
			</label>
			<label class="check">
				<input type="checkbox" bind:checked={p.formatting.collapseEqual} /> Print one number when every
				size is the same
			</label>
		</div>
		<p class="sample">Cast on <strong class="tabular">{sample}</strong> sts.</p>
	</section>
</div>

<style>
	.chart-page {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1rem;
		padding: 1rem 1.25rem 1.5rem;
		align-items: start;
	}
	.block {
		padding: 1rem 1.1rem;
		display: grid;
		gap: 0.75rem;
	}
	.wide {
		grid-column: 1 / -1;
	}
	.head p {
		margin: 0;
	}
	.scroller {
		overflow-x: auto;
	}
	.chart {
		border-collapse: collapse;
		font-size: 0.9rem;
	}
	.chart th,
	.chart td {
		padding: 0.2rem;
		text-align: left;
		vertical-align: middle;
	}
	.chart thead th {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--muted);
		font-family: var(--sans);
		vertical-align: bottom;
	}
	.chart .center {
		text-align: center;
	}
	.size-col {
		min-width: 76px;
	}
	.size-label {
		width: 76px;
		text-align: center;
		font-weight: 700;
		font-family: var(--serif);
		font-size: 0.95rem;
		text-transform: none;
		color: var(--ink);
	}
	.size-tools {
		display: flex;
		justify-content: center;
		opacity: 0.35;
		transition: opacity 0.12s;
	}
	.size-col:hover .size-tools,
	.size-col:focus-within .size-tools {
		opacity: 1;
	}
	.size-tools .btn {
		padding: 0.1rem 0.2rem;
	}
	.key {
		width: 9.5rem;
	}
	td input:not([type='checkbox']) {
		width: 100%;
	}
	.num {
		width: 76px !important;
		text-align: right;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.9rem;
		align-self: end;
	}
	.allowance input {
		padding: 0;
	}
	.block p {
		margin: 0;
	}
	.sample {
		padding: 0.6rem 0.8rem;
		background: var(--paper-2);
		border-radius: var(--radius-sm);
		font-family: var(--serif);
	}
	@media (max-width: 900px) {
		.chart-page {
			grid-template-columns: 1fr;
		}
	}
</style>
