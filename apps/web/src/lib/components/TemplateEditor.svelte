<script lang="ts">
	import { parseExpression, collectRefs, FILTERS } from '@stitchgrade/engine';
	import { getEditor } from '#lib/state/editor.svelte.ts';
	import type { TemplateEditorApi } from '#lib/types.ts';

	let { api = $bindable() }: { api?: TemplateEditorApi } = $props();

	const editor = getEditor();
	const p = $derived(editor.pattern);

	let textarea: HTMLTextAreaElement | undefined = $state();
	let backdrop: HTMLPreElement | undefined = $state();

	const known = $derived.by(() => {
		const first = p.sizes[0]?.id;
		return (name: string) => (first ? editor.grade.lookup(first, name) !== undefined : true);
	});

	type Piece = { text: string; cls: string; title?: string };

	/** Split the text into plain runs and highlighted tags. */
	const pieces = $derived.by(() => {
		const src = p.text;
		const out: Piece[] = [];
		const re = /\{\{|\}\}|\{[^{}]*\}/g;
		let last = 0;
		for (let m = re.exec(src); m; m = re.exec(src)) {
			if (m.index > last) out.push({ text: src.slice(last, m.index), cls: '' });
			const tag = m[0];
			if (tag === '{{' || tag === '}}') out.push({ text: tag, cls: 'esc' });
			else {
				const inner = tag.slice(1, -1).trim();
				if (inner.startsWith('!')) out.push({ text: tag, cls: 'note' });
				else if (/^[#:/]/.test(inner)) out.push({ text: tag, cls: 'block' });
				else {
					const [expr = '', ...filters] = inner.split(/(?<!\|)\|(?!\|)/);
					let title: string | undefined;
					try {
						if (expr.trim() !== 'size') {
							const refs = [...collectRefs(parseExpression(expr.trim()))].filter((r) => !known(r));
							if (refs.length) title = `Unknown: ${refs.join(', ')}`;
						}
						const bad = filters.map((f) => f.split(':')[0]!.trim()).find((f) => !(f in FILTERS));
						if (bad) title = `Unknown filter “${bad}”`;
					} catch (e) {
						title = (e as Error).message;
					}
					out.push({ text: tag, cls: title ? 'expr bad' : 'expr', title });
				}
			}
			last = m.index + tag.length;
		}
		if (last < src.length) out.push({ text: src.slice(last), cls: '' });
		// keep the trailing newline visible so heights match
		out.push({ text: '\n', cls: '' });
		return out;
	});

	function syncScroll() {
		if (textarea && backdrop) {
			backdrop.scrollTop = textarea.scrollTop;
			backdrop.scrollLeft = textarea.scrollLeft;
		}
	}

	/** Insert text at the caret (used by the palette). */
	function insert(text: string) {
		if (!textarea) {
			p.text += text;
			return;
		}
		textarea.focus();
		textarea.setRangeText(text, textarea.selectionStart, textarea.selectionEnd, 'end');
		p.text = textarea.value;
	}

	api = { insert };
</script>

<div class="te">
	<pre
		class="backdrop"
		bind:this={backdrop}
		aria-hidden="true">{#each pieces as piece, i (i)}{#if piece.cls}<mark
					class={piece.cls}
					title={piece.title}>{piece.text}</mark
				>{:else}{piece.text}{/if}{/each}</pre>
	<textarea
		bind:this={textarea}
		bind:value={p.text}
		onscroll={syncScroll}
		spellcheck="true"
		aria-label="Pattern text"
		data-testid="template"
		placeholder={'# Body\nCast on {body_sts} sts. Join to work in the round…'}></textarea>
</div>

<style>
	.te {
		position: relative;
		border: 1px solid var(--line-2);
		border-radius: var(--radius);
		background: var(--card);
		min-height: 420px;
		height: 100%;
		overflow: hidden;
	}
	.te:focus-within {
		border-color: var(--focus);
		outline: 2px solid color-mix(in srgb, var(--focus) 25%, transparent);
	}
	.backdrop,
	textarea {
		margin: 0;
		position: absolute;
		inset: 0;
		padding: 0.9rem 1rem;
		font-family: var(--mono);
		font-size: 0.86rem;
		line-height: 1.6;
		white-space: pre-wrap;
		overflow-wrap: break-word;
		word-break: normal;
		tab-size: 2;
		border: 0;
		letter-spacing: 0;
	}
	.backdrop {
		color: var(--ink);
		overflow: hidden;
		pointer-events: none;
	}
	textarea {
		width: 100%;
		height: 100%;
		resize: none;
		background: transparent;
		color: transparent;
		caret-color: var(--ink);
		overflow: auto;
		outline: none !important;
	}
	textarea::placeholder {
		color: var(--muted);
	}
	textarea::selection {
		background: color-mix(in srgb, var(--focus) 25%, transparent);
		color: transparent;
	}
	mark {
		color: inherit;
		background: none;
		border-radius: 3px;
	}
	mark.expr {
		background: var(--note-soft);
		color: var(--note);
	}
	mark.expr.bad {
		background: var(--error-soft);
		color: var(--error);
		text-decoration: wavy underline;
	}
	mark.block {
		background: var(--warn-soft);
		color: var(--warn);
	}
	mark.note {
		color: var(--muted);
		font-style: italic;
	}
	mark.esc {
		color: var(--muted);
	}
</style>
