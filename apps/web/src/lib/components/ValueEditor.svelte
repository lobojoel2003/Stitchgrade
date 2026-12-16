<script lang="ts">
	import {
		builtinNames,
		FUNCTION_DOCS,
		formatLengthNumber,
		formatPlain,
		KEY_PATTERN,
		type ValueKind
	} from '@stitchgrade/engine';
	import Icon from './Icon.svelte';
	import { KIND_LABELS } from '#lib/cells.ts';
	import { getEditor } from '#lib/state/editor.svelte.ts';

	let { valueId }: { valueId: string } = $props();
	const editor = getEditor();
	const p = $derived(editor.pattern);
	const def = $derived(editor.value(valueId));
	const groups = $derived([...new Set(p.values.map((v) => v.group).filter(Boolean))]);
	const problems = $derived(editor.grade.problems.filter((x) => x.valueId === valueId));
	const cells = $derived(editor.grade.cells[valueId] ?? {});
	const builtins = $derived(builtinNames(p));

	// a draft of the name, reset whenever the value's real name changes
	let keyDraft = $derived(def?.key ?? '');
	let showNames = $state(false);

	const keyError = $derived.by(() => {
		if (!keyDraft) return 'Give the value a name';
		if (!KEY_PATTERN.test(keyDraft))
			return 'Use letters, digits and _ only, starting with a letter';
		const clash =
			p.values.some((v) => v.id !== valueId && v.key === keyDraft) ||
			p.chart.some((r) => r.key === keyDraft);
		return clash ? `“${keyDraft}” is already used` : null;
	});

	function commitKey() {
		if (!def || keyError) return;
		editor.history.checkpoint();
		editor.renameValue(valueId, keyDraft);
	}

	function preview(sizeId: string) {
		const c = cells[sizeId];
		if (!def || !c) return '';
		if (c.error) return '—';
		if (c.value === null) return '—';
		return def.kind === 'length'
			? formatLengthNumber(c.value, p.units, p.formatting.fractions)
			: formatPlain(c.value);
	}

	function insert(name: string) {
		if (!def || def.kind === 'shaping') return;
		def.formula = def.formula.trim() ? `${def.formula} ${name}` : name;
	}

	const otherNames = $derived([
		...p.chart.map((r) => ({ name: r.key, doc: r.label || 'size chart' })),
		...p.values
			.filter((v) => v.id !== valueId)
			.map((v) => ({ name: v.key, doc: v.label || v.kind })),
		...Object.entries(builtins).map(([name, doc]) => ({ name, doc }))
	]);
</script>

{#if def}
	<div class="ve" data-testid="value-editor">
		<header>
			<div>
				<div class="eyebrow">Value</div>
				<h2 class="mono">{def.key || '(unnamed)'}</h2>
			</div>
			<div class="row">
				<button
					type="button"
					class="btn ghost small"
					title="Move up"
					onclick={() => editor.moveValue(valueId, -1)}
				>
					<Icon name="up" label="Move up" />
				</button>
				<button
					type="button"
					class="btn ghost small"
					title="Move down"
					onclick={() => editor.moveValue(valueId, 1)}
				>
					<Icon name="down" label="Move down" />
				</button>
				<button
					type="button"
					class="btn ghost small"
					title="Duplicate"
					onclick={() => editor.duplicateValue(valueId)}
				>
					<Icon name="copy" label="Duplicate" />
				</button>
				<button
					type="button"
					class="btn ghost small danger"
					title="Delete"
					onclick={() => editor.removeValue(valueId)}
				>
					<Icon name="trash" label="Delete value" />
				</button>
				<button
					type="button"
					class="btn ghost small"
					aria-label="Close"
					onclick={() => editor.clearSelection()}
				>
					<Icon name="x" />
				</button>
			</div>
		</header>

		{#each problems as pr, i (i)}
			<p class="problem small"><Icon name="alert" /> {pr.message}</p>
		{/each}

		<div class="grid-2">
			<label class="field">
				<span>Name <span class="hint">used in formulas and text</span></span>
				<input
					class="mono"
					bind:value={keyDraft}
					onchange={commitKey}
					onkeydown={(e) => e.key === 'Enter' && commitKey()}
					aria-invalid={!!keyError}
					spellcheck="false"
					data-testid="value-key"
				/>
				{#if keyError}<span class="hint err">{keyError}</span>{/if}
			</label>
			<label class="field">
				<span>Kind</span>
				<select
					value={def.kind}
					onchange={(e) => editor.setKind(valueId, e.currentTarget.value as ValueKind)}
				>
					{#each Object.entries(KIND_LABELS) as [k, label] (k)}
						<option value={k}>{label}</option>
					{/each}
				</select>
			</label>
			<label class="field">
				<span>Description</span>
				<input bind:value={def.label} placeholder="e.g. Body cast-on" />
			</label>
			<label class="field">
				<span>Group</span>
				<input bind:value={def.group} list="value-groups" placeholder="e.g. Sleeves" />
				<datalist id="value-groups">
					{#each groups as gname (gname)}<option value={gname}></option>{/each}
				</datalist>
			</label>
		</div>

		{#if def.kind === 'shaping' && def.shaping}
			<fieldset>
				<legend>Shaping</legend>
				<p class="small muted">
					Spread the change from one stitch count to another over the rows available. Stitchgrade
					works out the intervals and flags sizes where the shaping can’t fit.
				</p>
				<div class="grid-3">
					<label class="field">
						<span>From (sts)</span><input
							class="mono"
							bind:value={def.shaping.from}
							placeholder="cuff_sts"
						/>
					</label>
					<label class="field">
						<span>To (sts)</span><input
							class="mono"
							bind:value={def.shaping.to}
							placeholder="upper_arm_sts"
						/>
					</label>
					<label class="field">
						<span>Over (rows)</span><input
							class="mono"
							bind:value={def.shaping.over}
							placeholder="sleeve_rows"
						/>
					</label>
					<label class="field">
						<span>Sts per shaping row</span><input
							type="number"
							min="1"
							bind:value={def.shaping.perRow}
						/>
					</label>
					<label class="field">
						<span>At most every</span><input
							type="number"
							min="1"
							bind:value={def.shaping.minEvery}
						/><span class="hint">rows</span>
					</label>
					<label class="field">
						<span>Shape on</span>
						<select bind:value={def.shaping.step}>
							<option value={1}>any row or round</option>
							<option value={2}>right-side rows only</option>
						</select>
					</label>
				</div>
				<label class="field order">
					<span>When two intervals are needed</span>
					<select bind:value={def.shaping.order}>
						<option value="frequent-first">work the closer shaping first</option>
						<option value="spaced-first">work the wider spacing first</option>
					</select>
				</label>
			</fieldset>
		{:else}
			<label class="field">
				<span>Formula <span class="hint">evaluated for every size</span></span>
				<textarea
					class="mono formula"
					rows="2"
					bind:value={def.formula}
					spellcheck="false"
					data-testid="value-formula"></textarea>
			</label>
			<div class="results" aria-label="Results by size">
				{#each p.sizes as s (s.id)}
					{@const c = cells[s.id]}
					<span
						class="res"
						class:bad={(c?.issues.length ?? 0) > 0}
						title={c?.issues[0]?.message ?? c?.error ?? ''}
					>
						<b>{s.label}</b>
						<span class="tabular">{preview(s.id)}</span>
					</span>
				{/each}
			</div>
			<button
				type="button"
				class="btn ghost small names-toggle"
				onclick={() => (showNames = !showNames)}
			>
				<Icon name="book" />
				{showNames ? 'Hide' : 'Show'} names and functions
			</button>
			{#if showNames}
				<div class="names card">
					<div>
						<h4>Names</h4>
						<ul>
							{#each otherNames as n (n.name)}
								<li>
									<button type="button" class="mono" onclick={() => insert(n.name)}>
										{n.name}
									</button>
									<span class="muted">{n.doc}</span>
								</li>
							{/each}
						</ul>
					</div>
					<div>
						<h4>Functions</h4>
						<ul>
							{#each Object.entries(FUNCTION_DOCS) as [name, doc] (name)}
								<li><span class="muted">{doc}</span></li>
							{/each}
						</ul>
					</div>
				</div>
			{/if}

			<div class="grid-2">
				{#if def.kind !== 'length' && def.kind !== 'number'}
					<label class="field">
						<span>Rounding</span>
						<select bind:value={def.rounding}>
							<option value="nearest">nearest</option>
							<option value="up">up</option>
							<option value="down">down</option>
							<option value="even">nearest even</option>
							<option value="odd">nearest odd</option>
							<option value="none">don’t round</option>
						</select>
					</label>
				{:else}
					<label class="field">
						<span>Rounding</span>
						<select bind:value={def.rounding}>
							<option value="none">don’t round</option>
							<option value="nearest">nearest whole</option>
						</select>
					</label>
				{/if}
				<label class="field">
					<span>Minimum <span class="hint">flag anything below</span></span>
					<input
						type="number"
						value={def.min ?? ''}
						oninput={(e) => {
							const v = e.currentTarget.value;
							def.min = v === '' ? null : Number(v);
						}}
					/>
				</label>
			</div>

			{#if def.kind === 'stitches' || def.kind === 'rows' || def.kind === 'count'}
				<fieldset>
					<legend>
						<label class="check">
							<input
								type="checkbox"
								checked={!!def.repeat}
								onchange={(e) =>
									(def.repeat = e.currentTarget.checked ? { multiple: 4, plus: 0 } : null)}
								data-testid="repeat-toggle"
							/> Must fit a stitch repeat
						</label>
					</legend>
					{#if def.repeat}
						<div class="row repeat">
							a multiple of <input
								type="number"
								min="1"
								bind:value={def.repeat.multiple}
								aria-label="Repeat"
							/>
							plus
							<input
								type="number"
								min="0"
								bind:value={def.repeat.plus}
								aria-label="Extra stitches"
							/> sts
						</div>
					{/if}
				</fieldset>
			{/if}

			{#if def.kind === 'stitches' || def.kind === 'rows'}
				<fieldset>
					<legend>
						<label class="check">
							<input
								type="checkbox"
								checked={!!def.finished}
								onchange={(e) =>
									(def.finished = e.currentTarget.checked
										? { label: def.label || def.key, factor: 1 }
										: null)}
							/> Gives a finished measurement
						</label>
					</legend>
					{#if def.finished}
						<div class="grid-2">
							<label class="field">
								<span>Measurement</span><input
									bind:value={def.finished.label}
									placeholder="Chest"
								/>
							</label>
							<label class="field">
								<span>Multiply by <span class="hint">2 for a flat half piece</span></span>
								<input type="number" step="0.5" bind:value={def.finished.factor} />
							</label>
						</div>
						<p class="small muted">
							Finished size = {def.kind === 'rows' ? 'rows' : 'stitches'} × {def.finished.factor} ÷ gauge.
							Suggestions show how much it moves.
						</p>
					{/if}
				</fieldset>
			{/if}
		{/if}

		<label class="field">
			<span>Note</span>
			<textarea rows="2" bind:value={def.note} placeholder="Why this number is what it is"
			></textarea>
		</label>
	</div>
{/if}

<style>
	.ve {
		display: grid;
		gap: 0.9rem;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 0.5rem;
	}
	.eyebrow {
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--accent-ink);
		font-weight: 700;
	}
	h2 {
		font-size: 1.15rem;
		font-family: var(--mono);
		word-break: break-all;
	}
	.problem {
		margin: 0;
		color: var(--error);
		display: flex;
		gap: 0.35rem;
	}
	.err {
		color: var(--error);
	}
	.formula {
		resize: vertical;
		font-size: 0.92rem;
	}
	.results {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}
	.res {
		display: inline-flex;
		gap: 0.3rem;
		font-size: 0.8rem;
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		background: var(--paper-2);
	}
	.res b {
		color: var(--muted);
		font-weight: 600;
	}
	.res.bad {
		background: var(--error-soft);
		color: var(--error);
	}
	.names-toggle {
		justify-self: start;
	}
	.names {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.8rem;
		padding: 0.7rem;
		max-height: 260px;
		overflow: auto;
		font-size: 0.8rem;
	}
	.names h4 {
		font-family: var(--sans);
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
		margin-bottom: 0.3rem;
	}
	.names ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.2rem;
	}
	.names li button {
		background: none;
		border: 0;
		padding: 0;
		color: var(--accent-ink);
		cursor: pointer;
		margin-right: 0.35rem;
	}
	fieldset {
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		padding: 0.6rem 0.8rem 0.8rem;
		margin: 0;
		display: grid;
		gap: 0.6rem;
	}
	legend {
		font-weight: 600;
		font-size: 0.9rem;
		padding: 0 0.3rem;
	}
	.check {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		cursor: pointer;
	}
	.repeat {
		gap: 0.4rem;
	}
	.repeat input {
		width: 4.2rem;
	}
	.order {
		max-width: 22rem;
	}
	fieldset p {
		margin: 0;
	}
</style>
