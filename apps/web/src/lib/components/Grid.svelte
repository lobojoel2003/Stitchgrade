<script lang="ts">
	import { tick } from 'svelte';
	import type { ValueDef, ValueKind } from '@stitchgrade/engine';
	import Icon from './Icon.svelte';
	import { cellText, KIND_LABELS, KIND_SHORT } from '#lib/cells.ts';
	import { getEditor } from '#lib/state/editor.svelte.ts';
	import { library } from '#lib/state/library.svelte.ts';
	import { toasts } from '#lib/toast.svelte.ts';

	const editor = getEditor();
	const p = $derived(editor.pattern);
	const g = $derived(editor.grade);

	let onlyFlagged = $state(false);
	let addOpen = $state(false);

	const rows = $derived(
		p.values.filter(
			(v) => !onlyFlagged || p.sizes.some((s) => (g.cells[v.id]?.[s.id]?.issues.length ?? 0) > 0)
		)
	);

	/** Rows with a group header inserted whenever the group changes. */
	const grouped = $derived.by(() => {
		const out: (
			{ type: 'group'; name: string } | { type: 'value'; def: ValueDef; index: number }
		)[] = [];
		let last: string | null = null;
		rows.forEach((def, index) => {
			if (def.group !== last && (def.group || last !== null)) {
				out.push({ type: 'group', name: def.group || 'Other' });
				last = def.group;
			}
			out.push({ type: 'value', def, index });
		});
		return out;
	});

	const commentIndex = $derived.by(() => {
		const m = new Map<string, { open: number; total: number }>();
		for (const c of p.comments) {
			const k = `${c.target.valueId}:${c.target.sizeId}`;
			const e = m.get(k) ?? { open: 0, total: 0 };
			e.total++;
			if (!c.resolved) e.open++;
			m.set(k, e);
		}
		return m;
	});

	const fixable = $derived(
		p.values.reduce(
			(n, v) =>
				n +
				p.sizes.filter((s) =>
					g.cells[v.id]?.[s.id]?.issues.some((i) => i.suggestions.some((x) => x.kind === 'set'))
				).length,
			0
		)
	);

	async function focusCell(r: number, c: number) {
		const v = rows[r];
		const s = p.sizes[c];
		if (!v || !s) return;
		editor.selectCell(v.id, s.id);
		await tick();
		document.querySelector<HTMLButtonElement>(`[data-pos="${r}:${c}"]`)?.focus();
	}

	function onkeydown(e: KeyboardEvent) {
		const target = e.target as HTMLElement;
		const pos = target.dataset.pos;
		if (!pos) return;
		const [r, c] = pos.split(':').map(Number) as [number, number];
		const moves: Record<string, [number, number]> = {
			ArrowUp: [-1, 0],
			ArrowDown: [1, 0],
			ArrowLeft: [0, -1],
			ArrowRight: [0, 1]
		};
		const m = moves[e.key];
		if (m) {
			e.preventDefault();
			void focusCell(r + m[0], c + m[1]);
		} else if (e.key === 'Escape') {
			editor.clearSelection();
		}
	}

	function applyAll() {
		const n = editor.applyAll();
		toasts.show(
			n ? `Applied ${n} suggestion${n === 1 ? '' : 's'}` : 'Nothing to apply',
			n ? 'ok' : 'info',
			n ? { label: 'Undo', run: () => editor.undo() } : undefined
		);
	}

	function add(kind: ValueKind) {
		addOpen = false;
		const group = editor.value(editor.valueId ?? editor.cell?.valueId ?? null)?.group ?? '';
		editor.addValue(kind, group);
	}
</script>

<div class="grid-wrap">
	<div class="toolbar">
		<div class="row">
			<strong class="tabular">{p.values.length}</strong>
			<span class="muted">values ×</span>
			<strong class="tabular">{p.sizes.length}</strong>
			<span class="muted">sizes</span>
			{#if g.counts.errors}
				<span class="badge error" data-testid="error-count">
					<Icon name="alert" size={12} />
					{g.counts.flaggedCells} cell{g.counts.flaggedCells === 1 ? '' : 's'} flagged
				</span>
			{:else if p.values.length}
				<span class="badge ok" data-testid="error-count">
					<Icon name="check" size={12} /> Every size works
				</span>
			{/if}
			{#if g.problems.length}
				<span class="badge warn">
					{g.problems.length} formula problem{g.problems.length === 1 ? '' : 's'}
				</span>
			{/if}
		</div>
		<div class="row">
			<label class="toggle small">
				<input type="checkbox" bind:checked={onlyFlagged} /> Only flagged
			</label>
			<label class="toggle small">
				<input
					type="checkbox"
					bind:checked={library.settings.showFinished}
					onchange={() => library.saveSettings()}
				/> Finished sizes
			</label>
			{#if fixable}
				<button type="button" class="btn small" onclick={applyAll}>
					<Icon name="wand" /> Apply {fixable} suggestion{fixable === 1 ? '' : 's'}
				</button>
			{/if}
			<div class="add">
				<button
					type="button"
					class="btn small primary"
					aria-expanded={addOpen}
					onclick={() => (addOpen = !addOpen)}
				>
					<Icon name="plus" /> Add value
				</button>
				{#if addOpen}
					<div class="menu card" role="menu">
						{#each Object.entries(KIND_LABELS) as [kind, label] (kind)}
							<button type="button" role="menuitem" onclick={() => add(kind as ValueKind)}>
								{label}
							</button>
						{/each}
					</div>
				{/if}
			</div>
		</div>
	</div>

	{#if p.values.length === 0}
		<div class="empty">
			<h3>No values yet</h3>
			<p class="muted">
				A value is a number that changes by size, like <code>body_sts</code> =
				<code>(bust + ease) * sts_per_in</code>. Add one, then use it in your pattern text as
				<code>&lbrace;body_sts&rbrace;</code>.
			</p>
			<button type="button" class="btn primary" onclick={() => add('stitches')}>
				<Icon name="plus" /> Add a stitch count
			</button>
		</div>
	{:else}
		<div class="scroller">
			<table class="grid" role="grid" aria-label="Values by size" {onkeydown}>
				<thead>
					<tr>
						<th class="corner" scope="col">Value</th>
						{#each p.sizes as s (s.id)}
							<th scope="col" class:focus={editor.cell?.sizeId === s.id}>{s.label}</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each grouped as item (item.type === 'group' ? `g:${item.name}` : item.def.id)}
						{#if item.type === 'group'}
							<tr class="group">
								<th colspan={p.sizes.length + 1} scope="rowgroup">{item.name}</th>
							</tr>
						{:else}
							{@const def = item.def}
							{@const rowFlagged = p.sizes.some(
								(s) => (g.cells[def.id]?.[s.id]?.issues.length ?? 0) > 0
							)}
							<tr class:selected-row={editor.valueId === def.id || editor.cell?.valueId === def.id}>
								<th scope="row" class="head">
									<button
										type="button"
										class="value-head"
										class:active={editor.valueId === def.id}
										onclick={() => editor.selectValue(def.id)}
										title={def.kind === 'shaping'
											? `${def.shaping?.from} → ${def.shaping?.to} over ${def.shaping?.over}`
											: def.formula}
									>
										<span class="key mono" class:flag={rowFlagged}>{def.key || '(unnamed)'}</span>
										<span class="kind" title={KIND_LABELS[def.kind]}>{KIND_SHORT[def.kind]}</span>
										{#if def.label}<span class="label">{def.label}</span>{/if}
									</button>
								</th>
								{#each p.sizes as s, c (s.id)}
									{@const cell = g.cells[def.id]?.[s.id]}
									{@const t = cellText(def, cell, p, library.settings.showFinished)}
									{@const err = cell?.issues.some((i) => i.severity === 'error')}
									{@const warn = !err && (cell?.issues.length ?? 0) > 0}
									{@const com = commentIndex.get(`${def.id}:${s.id}`)}
									<td>
										<button
											type="button"
											class="cell"
											class:error={err}
											class:warn
											class:overridden={cell?.overridden}
											class:selected={editor.cell?.valueId === def.id &&
												editor.cell?.sizeId === s.id}
											data-pos="{item.index}:{c}"
											data-cell="{def.key}:{s.label}"
											aria-label="{def.key}, size {s.label}: {t.main}{err ? ', flagged' : ''}{com
												? `, ${com.total} comment${com.total === 1 ? '' : 's'}`
												: ''}"
											title={cell?.issues[0]?.message ?? cell?.error ?? undefined}
											onclick={() => editor.selectCell(def.id, s.id)}
										>
											<span class="main tabular">{t.main}</span>
											{#if t.sub}<span class="sub tabular">{t.sub}</span>{/if}
											{#if com}<span class="comment-dot" class:resolved={!com.open}></span>{/if}
											{#if cell?.overridden}<span class="pin" aria-hidden="true">✎</span>{/if}
										</button>
									</td>
								{/each}
							</tr>
						{/if}
					{/each}
				</tbody>
			</table>
		</div>
		<p class="legend small muted">
			<span><i class="sw error"></i> breaks a repeat or shaping rule</span>
			<span><i class="sw warn"></i> warning</span>
			<span><i class="sw over"></i> set by hand</span>
			<span><i class="sw dot"></i> has comments</span>
			<span>Arrow keys move between cells.</span>
		</p>
	{/if}
</div>

<style>
	.grid-wrap {
		display: grid;
		gap: 0.6rem;
		min-width: 0;
	}
	.toolbar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.6rem;
		flex-wrap: wrap;
	}
	.toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		cursor: pointer;
	}
	.add {
		position: relative;
	}
	.menu {
		position: absolute;
		right: 0;
		top: calc(100% + 4px);
		z-index: 20;
		display: grid;
		min-width: 170px;
		padding: 0.3rem;
	}
	.menu button {
		text-align: left;
		background: none;
		border: 0;
		padding: 0.4rem 0.6rem;
		border-radius: var(--radius-sm);
		cursor: pointer;
	}
	.menu button:hover {
		background: var(--paper-2);
	}
	.scroller {
		overflow: auto;
		max-height: calc(100vh - 230px);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--card);
		box-shadow: var(--shadow);
	}
	.grid {
		border-collapse: separate;
		border-spacing: 0;
		width: 100%;
		font-variant-numeric: tabular-nums;
	}
	thead th {
		position: sticky;
		top: 0;
		z-index: 3;
		background: var(--paper-2);
		font-family: var(--serif);
		font-weight: 600;
		font-size: 0.95rem;
		padding: 0.45rem 0.5rem;
		border-bottom: 1px solid var(--line);
		text-align: center;
		min-width: 64px;
	}
	thead th.focus {
		color: var(--accent-ink);
	}
	thead th.corner {
		left: 0;
		z-index: 4;
		text-align: left;
		font-family: var(--sans);
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
	}
	tr.group th {
		position: sticky;
		left: 0;
		text-align: left;
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--muted);
		padding: 0.7rem 0.75rem 0.25rem;
		background: var(--card);
	}
	th.head {
		position: sticky;
		left: 0;
		z-index: 2;
		background: var(--card);
		border-right: 1px solid var(--line);
		padding: 0;
		text-align: left;
		min-width: 210px;
	}
	.value-head {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: baseline;
		gap: 0 0.5rem;
		width: 100%;
		padding: 0.35rem 0.75rem;
		border: 0;
		background: none;
		cursor: pointer;
		text-align: left;
	}
	.value-head:hover,
	.value-head.active,
	tr.selected-row .value-head {
		background: var(--paper-2);
	}
	.value-head.active {
		box-shadow: inset 3px 0 0 var(--accent);
	}
	.key {
		font-weight: 600;
		font-size: 0.86rem;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.key.flag {
		color: var(--error);
	}
	.kind {
		font-size: 0.68rem;
		color: var(--muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}
	.label {
		grid-column: 1 / -1;
		font-size: 0.78rem;
		color: var(--muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 26ch;
	}
	td {
		padding: 2px;
		border-bottom: 1px solid color-mix(in srgb, var(--line) 60%, transparent);
	}
	.cell {
		position: relative;
		display: grid;
		place-items: center;
		gap: 0;
		width: 100%;
		min-height: 40px;
		padding: 0.25rem 0.4rem;
		border: 1px solid transparent;
		border-radius: 5px;
		background: none;
		cursor: pointer;
		transition: background 0.1s;
	}
	.cell:hover {
		background: var(--paper-2);
	}
	.cell .main {
		font-weight: 550;
		font-size: 0.95rem;
	}
	.cell .sub {
		font-size: 0.7rem;
		color: var(--muted);
		line-height: 1.1;
	}
	.cell.error {
		background: var(--error-soft);
		color: var(--error);
		border-color: color-mix(in srgb, var(--error) 30%, transparent);
	}
	.cell.error .sub {
		color: color-mix(in srgb, var(--error) 75%, var(--muted));
	}
	.cell.warn {
		background: var(--warn-soft);
		color: var(--warn);
	}
	.cell.overridden .main {
		font-style: italic;
		text-decoration: underline dotted color-mix(in srgb, currentColor 50%, transparent);
	}
	.cell.selected {
		border-color: var(--focus);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus) 30%, transparent);
	}
	.comment-dot {
		position: absolute;
		top: 3px;
		right: 3px;
		width: 0;
		height: 0;
		border-style: solid;
		border-width: 0 8px 8px 0;
		border-color: transparent var(--note) transparent transparent;
	}
	.comment-dot.resolved {
		border-right-color: var(--line-2);
	}
	.pin {
		position: absolute;
		left: 4px;
		top: 1px;
		font-size: 0.6rem;
		opacity: 0.55;
	}
	.legend {
		display: flex;
		gap: 1rem;
		flex-wrap: wrap;
		margin: 0;
	}
	.sw {
		display: inline-block;
		width: 10px;
		height: 10px;
		border-radius: 3px;
		margin-right: 0.25rem;
		vertical-align: -1px;
	}
	.sw.error {
		background: var(--error-soft);
		border: 1px solid var(--error);
	}
	.sw.warn {
		background: var(--warn-soft);
		border: 1px solid var(--warn);
	}
	.sw.over {
		border-bottom: 2px dotted var(--ink-2);
		border-radius: 0;
	}
	.sw.dot {
		background: var(--note);
		clip-path: polygon(0 0, 100% 0, 100% 100%);
		border-radius: 0;
	}
	.empty {
		padding: 2.5rem 1rem;
		text-align: center;
		border: 1px dashed var(--line-2);
		border-radius: var(--radius);
	}
	.empty p {
		max-width: 52ch;
		margin: 0.5rem auto 1rem;
	}
</style>
