<script lang="ts">
	import {
		describePlan,
		formatDelta,
		formatLength,
		formatPlain,
		type Suggestion
	} from '@stitchgrade/engine';
	import Icon from './Icon.svelte';
	import { parseFraction, getEditor } from '#lib/state/editor.svelte.ts';
	import { library } from '#lib/state/library.svelte.ts';
	import { valueUnit } from '#lib/cells.ts';
	import { timeAgo } from '#lib/time.ts';

	let { valueId, sizeId }: { valueId: string; sizeId: string } = $props();

	const editor = getEditor();
	const p = $derived(editor.pattern);
	const def = $derived(editor.value(valueId));
	const cell = $derived(editor.grade.cells[valueId]?.[sizeId]);
	const sizeLabel = $derived(editor.sizeLabel(sizeId));
	const comments = $derived(editor.commentsFor(valueId, sizeId));
	const units = $derived(p.units);
	const fr = $derived(p.formatting.fractions);

	let manual = $state('');
	let draft = $state('');
	let name = $state(library.settings.name);

	function fmtValue(n: number) {
		if (!def) return String(n);
		return def.kind === 'length'
			? formatLength(n, units, fr)
			: `${formatPlain(n)} ${valueUnit(def, n, units)}`.trim();
	}

	function setManual(e: Event) {
		e.preventDefault();
		const n = parseFraction(manual);
		if (n === null) return;
		editor.setOverride(valueId, sizeId, n);
		manual = '';
	}

	function apply(s: Suggestion) {
		editor.apply(s);
	}

	function comment(e: Event) {
		e.preventDefault();
		if (!draft.trim()) return;
		if (name.trim() !== library.settings.name) {
			library.settings.name = name.trim();
			library.saveSettings();
		}
		editor.addComment(valueId, sizeId, draft);
		draft = '';
	}
</script>

{#if def && cell}
	<div class="inspector" data-testid="cell-inspector">
		<header>
			<div>
				<div class="eyebrow">Size {sizeLabel}</div>
				<h2 class="mono">{def.key}</h2>
				{#if def.label}<p class="muted small">{def.label}</p>{/if}
			</div>
			<button
				type="button"
				class="btn ghost small"
				aria-label="Close"
				onclick={() => editor.clearSelection()}
			>
				<Icon name="x" />
			</button>
		</header>

		<section class="value">
			{#if cell.error}
				<div class="big error">—</div>
				<p class="err-text">{cell.error}</p>
			{:else if cell.value !== null}
				<div class="big tabular" class:error={cell.issues.length > 0}>{fmtValue(cell.value)}</div>
				{#if cell.finished !== null && def.finished}
					<p class="muted">
						{def.finished.label || 'Finished'}:
						<strong class="tabular">{formatLength(cell.finished, units, fr)}</strong>
					</p>
				{/if}
				{#if cell.shaping}
					<p class="plan">
						{describePlan(cell.shaping, 'row')}{cell.shaping.remaining > 0 &&
						!cell.shaping.impossible
							? `, then ${cell.shaping.remaining} row${cell.shaping.remaining === 1 ? '' : 's'} even`
							: ''}.
					</p>
					<p class="muted small">
						From
						{editor.grade.lookup(sizeId, `${def.key}.from`)} to {editor.grade.lookup(
							sizeId,
							`${def.key}.to`
						)} sts over
						{cell.shaping.rows} rows.
					</p>
				{/if}
			{/if}
		</section>

		{#if cell.overridden && cell.computed !== null}
			<section class="override">
				<Icon name="pen" />
				<span>
					Set by hand. The formula gives <strong class="tabular">{fmtValue(cell.computed)}</strong>.
				</span>
				<button
					type="button"
					class="btn small"
					onclick={() => editor.clearOverride(valueId, sizeId)}
				>
					<Icon name="reset" /> Use formula
				</button>
			</section>
		{/if}

		{#each cell.issues as issue, i (i)}
			<section class="issue {issue.severity}" data-testid="issue">
				<p class="msg"><Icon name="alert" /> {issue.message}</p>
				{#if cell.upstream.length}
					<p class="small upstream">
						This value depends on flagged {cell.upstream.length === 1 ? 'value' : 'values'}
						{#each cell.upstream as up, k (up)}
							<code>{up}</code>{k < cell.upstream.length - 1 ? ', ' : ''}
						{/each} — fixing {cell.upstream.length === 1 ? 'it' : 'them'} first may clear this.
					</p>
				{/if}
				{#if issue.suggestions.length}
					<ul class="suggestions">
						{#each issue.suggestions as s, k (k)}
							<li>
								<div class="sugg-text">
									<span class="what">
										{#if s.key !== def.key}<code>{s.key}</code> →
										{/if}<strong class="tabular">{s.label}</strong>
										{#if k === 0}<span class="badge ok">nearest</span>{/if}
									</span>
									{#if s.finishedDelta !== null}
										<span
											class="delta tabular"
											class:up={s.finishedDelta > 0}
											class:down={s.finishedDelta < 0}
										>
											{s.finishedLabel}
											{formatDelta(s.finishedDelta, units)}
											{#if s.finishedAfter !== null}<span class="after">
													→ {formatLength(s.finishedAfter, units, fr)}
												</span>{/if}
										</span>
									{/if}
									{#if s.detail}<span class="detail small muted">{s.detail}</span>{/if}
								</div>
								{#if s.kind === 'set'}
									<button
										type="button"
										class="btn small"
										onclick={() => apply(s)}
										data-testid="apply"
									>
										<Icon name="check" /> Use
									</button>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{/each}

		{#if !cell.issues.length && !cell.error}
			<p class="ok-line small">
				<Icon name="check" /> Fits {def.repeat
					? `the ${def.repeat.multiple}-st repeat`
					: 'every check'} for size {sizeLabel}.
			</p>
		{/if}

		<section class="how">
			<h3>How it’s worked out</h3>
			{#if def.kind === 'shaping' && def.shaping}
				<dl>
					<dt>From</dt>
					<dd><code>{def.shaping.from || '—'}</code></dd>
					<dt>To</dt>
					<dd><code>{def.shaping.to || '—'}</code></dd>
					<dt>Over</dt>
					<dd><code>{def.shaping.over || '—'}</code> rows</dd>
					<dt>Rule</dt>
					<dd>
						{def.shaping.perRow} sts per shaping row, at most every {def.shaping.minEvery} rows{def
							.shaping.step > 1
							? `, on every ${def.shaping.step === 2 ? 'other' : `${def.shaping.step}th`} row`
							: ''}
					</dd>
				</dl>
			{:else}
				<code class="formula">{def.formula || '—'}</code>
				{#if cell.raw !== null && cell.computed !== null && cell.raw !== cell.computed}
					<p class="small muted tabular">
						= {formatPlain(Number(cell.raw.toFixed(3)))}, rounded {def.rounding} → {formatPlain(
							cell.computed
						)}
					</p>
				{/if}
			{/if}
			<button type="button" class="btn small ghost" onclick={() => editor.selectValue(valueId)}>
				<Icon name="pen" /> Edit value
			</button>
		</section>

		{#if def.kind !== 'shaping'}
			<form class="manual" onsubmit={setManual}>
				<label class="field">
					<span>Set by hand for size {sizeLabel}</span>
					<div class="row">
						<input
							bind:value={manual}
							inputmode="decimal"
							placeholder={cell.value !== null ? String(cell.value) : ''}
							aria-label="Value for size {sizeLabel}"
						/>
						<button type="submit" class="btn small" disabled={parseFraction(manual) === null}>
							Set
						</button>
					</div>
				</label>
			</form>
		{/if}

		<section class="comments" aria-label="Comments">
			<h3>
				<Icon name="comment" /> Comments <span class="muted small">on {def.key} · {sizeLabel}</span>
			</h3>
			{#each comments as c (c.id)}
				<article class="comment" class:resolved={c.resolved}>
					<header>
						<strong>{c.author}</strong>
						<span class="muted small" title={c.createdAt}>{timeAgo(c.createdAt)}</span>
					</header>
					<p>{c.body}</p>
					<div class="row">
						<button
							type="button"
							class="btn ghost small"
							onclick={() => editor.toggleResolved(c.id)}
						>
							<Icon name={c.resolved ? 'reset' : 'check'} />
							{c.resolved ? 'Reopen' : 'Resolve'}
						</button>
						<button
							type="button"
							class="btn ghost small danger"
							onclick={() => editor.deleteComment(c.id)}
						>
							<Icon name="trash" label="Delete comment" />
						</button>
					</div>
				</article>
			{:else}
				<p class="muted small">
					No comments yet. Tech editors can leave a note on exactly this number.
				</p>
			{/each}
			<form onsubmit={comment} class="new-comment">
				{#if !library.settings.name}
					<input bind:value={name} placeholder="Your name" aria-label="Your name" />
				{/if}
				<textarea
					bind:value={draft}
					rows="2"
					placeholder="Add a comment…"
					aria-label="New comment"
					onkeydown={(e) => {
						if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) comment(e);
					}}></textarea>
				<button type="submit" class="btn small primary" disabled={!draft.trim()}>Comment</button>
			</form>
		</section>
	</div>
{/if}

<style>
	.inspector {
		display: grid;
		gap: 1rem;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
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
	}
	h3 {
		font-size: 0.95rem;
		margin-bottom: 0.4rem;
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.big {
		font-family: var(--serif);
		font-size: 2.2rem;
		font-weight: 600;
		line-height: 1.1;
	}
	.big.error,
	.err-text {
		color: var(--error);
	}
	.value p {
		margin: 0.25rem 0 0;
	}
	.plan {
		font-weight: 500;
	}
	.override {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
		padding: 0.6rem 0.75rem;
		border-radius: var(--radius-sm);
		background: var(--paper-2);
		font-size: 0.9rem;
	}
	.override span {
		flex: 1;
	}
	.issue {
		border-radius: var(--radius-sm);
		padding: 0.7rem 0.8rem;
		background: var(--error-soft);
		border: 1px solid color-mix(in srgb, var(--error) 25%, transparent);
	}
	.issue.warning {
		background: var(--warn-soft);
		border-color: color-mix(in srgb, var(--warn) 25%, transparent);
	}
	.msg {
		margin: 0;
		font-weight: 600;
		color: var(--error);
		display: flex;
		gap: 0.4rem;
		align-items: baseline;
	}
	.issue.warning .msg {
		color: var(--warn);
	}
	.upstream {
		margin: 0.4rem 0 0;
		color: var(--ink-2);
	}
	.suggestions {
		list-style: none;
		padding: 0;
		margin: 0.6rem 0 0;
		display: grid;
		gap: 0.4rem;
	}
	.suggestions li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.6rem;
		background: var(--card);
		border-radius: var(--radius-sm);
		padding: 0.45rem 0.55rem;
	}
	.sugg-text {
		display: grid;
		gap: 0.1rem;
	}
	.what {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		flex-wrap: wrap;
	}
	.delta {
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	.after {
		color: var(--muted);
		margin-left: 0.2rem;
	}
	.delta.up::before {
		content: '▲ ';
		color: var(--ok);
		font-size: 0.7em;
	}
	.delta.down::before {
		content: '▼ ';
		color: var(--warn);
		font-size: 0.7em;
	}
	.ok-line {
		color: var(--ok);
		display: flex;
		gap: 0.35rem;
		align-items: center;
		margin: 0;
	}
	.how .formula {
		display: block;
		padding: 0.5rem 0.6rem;
		background: var(--paper-2);
		border-radius: var(--radius-sm);
		white-space: pre-wrap;
		word-break: break-word;
	}
	.how p {
		margin: 0.35rem 0;
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.2rem 0.8rem;
		margin: 0 0 0.4rem;
		font-size: 0.9rem;
	}
	dt {
		color: var(--muted);
	}
	dd {
		margin: 0;
	}
	.manual input {
		flex: 1;
		width: 8ch;
	}
	.comments {
		border-top: 1px solid var(--line);
		padding-top: 0.9rem;
		display: grid;
		gap: 0.6rem;
	}
	.comment {
		background: var(--note-soft);
		border-radius: var(--radius-sm);
		padding: 0.55rem 0.7rem 0.3rem;
	}
	.comment.resolved {
		background: var(--paper-2);
		opacity: 0.75;
	}
	.comment.resolved p {
		text-decoration: line-through;
		text-decoration-color: var(--muted);
	}
	.comment header {
		align-items: baseline;
	}
	.comment p {
		margin: 0.2rem 0;
		white-space: pre-wrap;
	}
	.new-comment {
		display: grid;
		gap: 0.4rem;
	}
	.new-comment textarea {
		resize: vertical;
	}
	.new-comment button {
		justify-self: end;
	}
</style>
