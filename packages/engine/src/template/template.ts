/**
 * The Stitchgrade template language.
 *
 *   Cast on {hem_sts} sts.                      a graded value
 *   Work until piece measures {body_length}.    lengths print with their unit
 *   Dec every {sleeve_dec.every | ord} rnd.     filters: len num in cm int ord abs fixed:N plain
 *   Place marker after {body_sts / 2} sts.      any formula
 *   {#sizes 1X..5X}Work 2 short rows.{/sizes}   text for some sizes only
 *   {#if bust > 50}…{:else}…{/if}               text chosen per size
 *   {! a note to yourself, never exported }
 *   {{ and }}                                   literal braces
 */
import {
	collectRefs,
	evaluate,
	ExpressionError,
	parseExpression,
	refRoot
} from '../expr/expression.js';
import type { Node } from '../expr/expression.js';
import type { GradeResult } from '../grade.js';
import {
	convertLength,
	formatLengthNumber,
	formatPlain,
	joinSizes,
	listJoin,
	ordinal,
	trimNumber
} from '../format.js';
import type { Pattern, Size } from '../model.js';

export interface Filter {
	name: string;
	arg: string | null;
}

export type TNode =
	| { type: 'text'; text: string; start: number; end: number }
	| {
			type: 'expr';
			src: string;
			expr: Node | null;
			filters: Filter[];
			error: string | null;
			start: number;
			end: number;
	  }
	| {
			type: 'block';
			kind: 'sizes' | 'if';
			arg: string;
			sizeRefs: string[];
			cond: Node | null;
			body: TNode[];
			alt: TNode[] | null;
			error: string | null;
			start: number;
			end: number;
	  };

export interface TemplateError {
	message: string;
	start: number;
	end: number;
	line: number;
	column: number;
}

export interface ParsedTemplate {
	nodes: TNode[];
	errors: TemplateError[];
	/** every name referenced by placeholders and conditions */
	refs: Set<string>;
}

export const FILTERS: Record<string, string> = {
	len: 'length with its unit (14½ in)',
	num: 'length without its unit (14½)',
	in: 'convert to inches',
	cm: 'convert to centimetres',
	int: 'round to a whole number',
	ord: 'ordinal (6th)',
	abs: 'drop the sign',
	plain: 'plain number',
	fixed: 'fixed decimals, e.g. fixed:1'
};

function lineCol(src: string, offset: number) {
	let line = 1;
	let col = 1;
	for (let i = 0; i < offset && i < src.length; i++) {
		if (src[i] === '\n') {
			line++;
			col = 1;
		} else col++;
	}
	return { line, column: col };
}

/** Parse a template. Never throws: problems are reported in `errors`. */
export function parseTemplate(src: string): ParsedTemplate {
	const errors: TemplateError[] = [];
	const refs = new Set<string>();
	const err = (message: string, start: number, end: number) =>
		errors.push({ message, start, end, ...lineCol(src, start) });

	type Frame = {
		node: Extract<TNode, { type: 'block' }> | null;
		target: TNode[];
	};
	const root: TNode[] = [];
	const stack: Frame[] = [{ node: null, target: root }];
	const top = () => stack[stack.length - 1]!;

	let text = '';
	let textStart = 0;
	const flush = (end: number) => {
		if (text) top().target.push({ type: 'text', text, start: textStart, end });
		text = '';
	};

	let i = 0;
	while (i < src.length) {
		const ch = src[i]!;
		if (ch === '{' && src[i + 1] === '{') {
			if (!text) textStart = i;
			text += '{';
			i += 2;
			continue;
		}
		if (ch === '}' && src[i + 1] === '}') {
			if (!text) textStart = i;
			text += '}';
			i += 2;
			continue;
		}
		if (ch === '}') {
			err('Unmatched "}" (write "}}" for a literal brace)', i, i + 1);
			if (!text) textStart = i;
			text += ch;
			i++;
			continue;
		}
		if (ch !== '{') {
			if (!text) textStart = i;
			text += ch;
			i++;
			continue;
		}
		// a tag
		const close = src.indexOf('}', i + 1);
		const nextOpen = src.indexOf('{', i + 1);
		if (close === -1 || (nextOpen !== -1 && nextOpen < close && src[nextOpen + 1] !== '{')) {
			err('Unclosed "{" (write "{{" for a literal brace)', i, i + 1);
			if (!text) textStart = i;
			text += ch;
			i++;
			continue;
		}
		flush(i);
		const start = i;
		const end = close + 1;
		const inner = src.slice(i + 1, close);
		const body = inner.trim();
		i = end;

		if (body.startsWith('!')) continue; // comment

		if (body.startsWith('#')) {
			const m = /^#(\w+)\s*([\s\S]*)$/.exec(body);
			const kind = m?.[1];
			const arg = (m?.[2] ?? '').trim();
			if (kind !== 'sizes' && kind !== 'if') {
				err(`Unknown block "#${kind ?? ''}" (use #sizes or #if)`, start, end);
				continue;
			}
			const node: Extract<TNode, { type: 'block' }> = {
				type: 'block',
				kind,
				arg,
				sizeRefs: [],
				cond: null,
				body: [],
				alt: null,
				error: null,
				start,
				end
			};
			if (kind === 'sizes') {
				node.sizeRefs = arg
					.split(',')
					.map((s) => s.trim())
					.filter(Boolean);
				if (!node.sizeRefs.length) {
					node.error = '#sizes needs at least one size, e.g. {#sizes S, M}';
					err(node.error, start, end);
				}
			} else {
				try {
					node.cond = parseExpression(arg);
					collectRefs(node.cond, refs);
				} catch (e) {
					node.error = `#if: ${(e as Error).message}`;
					err(node.error, start, end);
				}
			}
			top().target.push(node);
			stack.push({ node, target: node.body });
			continue;
		}
		if (body === ':else') {
			const frame = top();
			if (!frame.node) err('"{:else}" outside a block', start, end);
			else if (frame.node.alt) err('Only one "{:else}" per block', start, end);
			else {
				frame.node.alt = [];
				frame.target = frame.node.alt;
			}
			continue;
		}
		if (body.startsWith('/')) {
			const kind = body.slice(1).trim();
			const frame = top();
			if (!frame.node) err(`"{${body}}" has no opening block`, start, end);
			else if (frame.node.kind !== kind)
				err(
					`"{${body}}" closes "{#${frame.node.kind}}" — expected "{/${frame.node.kind}}"`,
					start,
					end
				);
			else {
				frame.node.end = end;
				stack.pop();
			}
			continue;
		}

		// expression with filters: split on single "|" (not "||")
		const pieces = inner.split(/(?<!\|)\|(?!\|)/);
		const exprSrc = pieces[0]!.trim();
		const filters: Filter[] = [];
		let error: string | null = null;
		for (const raw of pieces.slice(1)) {
			const f = raw.trim();
			const [name, arg] = f.split(':').map((x) => x.trim());
			if (!name || !(name in FILTERS)) {
				error = `Unknown filter "${f}" (try ${Object.keys(FILTERS).join(', ')})`;
				err(error, start, end);
				continue;
			}
			filters.push({ name, arg: arg ?? null });
		}
		let expr: Node | null = null;
		if (!exprSrc) {
			error = 'Empty placeholder';
			err(error, start, end);
		} else if (exprSrc !== 'size') {
			try {
				expr = parseExpression(exprSrc);
				collectRefs(expr, refs);
			} catch (e) {
				error = (e as ExpressionError).message;
				err(`{${exprSrc}}: ${error}`, start, end);
			}
		}
		top().target.push({ type: 'expr', src: exprSrc, expr, filters, error, start, end });
	}
	flush(src.length);
	while (stack.length > 1) {
		const frame = stack.pop()!;
		err(`"{#${frame.node!.kind}}" is never closed`, frame.node!.start, frame.node!.end);
	}
	return { nodes: root, errors, refs };
}

// ---------------------------------------------------------------------------
// Rendering

export type Segment =
	| { type: 'text'; text: string }
	| {
			type: 'value';
			text: string;
			src: string;
			/** value id when the placeholder is a single graded value */
			valueId: string | null;
			sizeIds: string[];
			flagged: boolean;
			error: string | null;
	  };

interface Ctx {
	pattern: Pattern;
	grade: GradeResult;
	valueByKey: Map<string, string>;
	lengthKeys: Set<string>;
}

function makeCtx(grade: GradeResult): Ctx {
	const p = grade.pattern;
	const valueByKey = new Map(p.values.map((v) => [v.key, v.id]));
	const lengthKeys = new Set<string>([
		...p.values.filter((v) => v.kind === 'length').map((v) => v.key),
		...p.chart.filter((r) => r.length).map((r) => r.key),
		...p.values.filter((v) => v.finished).map((v) => `${v.key}.finished`)
	]);
	return { pattern: p, grade, valueByKey, lengthKeys };
}

interface Formatted {
	num: string;
	unit: string;
	error: string | null;
}

function formatFor(
	node: Extract<TNode, { type: 'expr' }>,
	size: Size,
	sizeIndex: number,
	c: Ctx
): Formatted {
	if (node.src === 'size') return { num: size.label, unit: '', error: null };
	if (!node.expr) return { num: '?', unit: '', error: node.error ?? 'Invalid placeholder' };
	let n: number;
	try {
		n = evaluate(node.expr, { scope: (name) => c.grade.lookup(size.id, name), sizeIndex });
	} catch (e) {
		return { num: '?', unit: '', error: (e as Error).message };
	}
	const units = c.pattern.units;
	const fractions = c.pattern.formatting.fractions;
	let mode: string = node.expr.type === 'ref' && c.lengthKeys.has(node.expr.name) ? 'len' : 'plain';
	let fixed = 2;
	for (const f of node.filters) {
		switch (f.name) {
			case 'int':
				n = Math.round(n);
				break;
			case 'abs':
				n = Math.abs(n);
				break;
			case 'fixed':
				mode = 'fixed';
				fixed = Math.min(6, Math.max(0, Number(f.arg ?? 1) || 0));
				break;
			default:
				mode = f.name;
		}
	}
	switch (mode) {
		case 'len':
			return { num: formatLengthNumber(n, units, fractions), unit: units, error: null };
		case 'num':
			return { num: formatLengthNumber(n, units, fractions), unit: '', error: null };
		case 'in':
			return {
				num: formatLengthNumber(convertLength(n, units, 'in'), 'in', fractions),
				unit: 'in',
				error: null
			};
		case 'cm':
			return {
				num: formatLengthNumber(convertLength(n, units, 'cm'), 'cm', fractions),
				unit: 'cm',
				error: null
			};
		case 'ord':
			return { num: ordinal(Math.round(n)), unit: '', error: null };
		case 'fixed':
			return { num: n.toFixed(fixed), unit: '', error: null };
		default:
			return { num: formatPlain(Number(trimNumber(n, 4))), unit: '', error: null };
	}
}

function isFlagged(node: Extract<TNode, { type: 'expr' }>, sizes: Size[], c: Ctx): boolean {
	if (!node.expr) return true;
	for (const ref of collectRefs(node.expr)) {
		const id = c.valueByKey.get(refRoot(ref));
		if (!id) continue;
		for (const s of sizes) if (c.grade.cells[id]?.[s.id]?.issues.length) return true;
	}
	return false;
}

function resolveSizeRefs(refs: string[], all: Size[]): { ids: Set<string>; error: string | null } {
	const ids = new Set<string>();
	const find = (r: string) => {
		const lower = r.toLowerCase();
		return all.findIndex((s) => s.label.toLowerCase() === lower || s.id === r);
	};
	for (const r of refs) {
		const range = r.split('..');
		if (range.length === 2) {
			const a = find(range[0]!.trim());
			const b = find(range[1]!.trim());
			if (a === -1 || b === -1) return { ids, error: `Unknown size in "${r}"` };
			for (let i = Math.min(a, b); i <= Math.max(a, b); i++) ids.add(all[i]!.id);
			continue;
		}
		const k = find(r);
		if (k === -1) return { ids, error: `Unknown size "${r}"` };
		ids.add(all[k]!.id);
	}
	return { ids, error: null };
}

function blockSizes(node: Extract<TNode, { type: 'block' }>, subset: Size[], c: Ctx): Set<string> {
	const all = c.pattern.sizes;
	if (node.kind === 'sizes') {
		const { ids } = resolveSizeRefs(node.sizeRefs, all);
		return new Set(subset.filter((s) => ids.has(s.id)).map((s) => s.id));
	}
	const out = new Set<string>();
	if (!node.cond) return out;
	for (const s of subset) {
		const idx = all.findIndex((x) => x.id === s.id);
		try {
			if (evaluate(node.cond, { scope: (n) => c.grade.lookup(s.id, n), sizeIndex: idx }))
				out.add(s.id);
		} catch {
			/* a failing condition excludes the size */
		}
	}
	return out;
}

function sizesPrefix(sizes: Size[]): string {
	const labels = sizes.map((s) => s.label);
	return `${labels.length === 1 ? 'Size' : 'Sizes'} ${listJoin(labels)} only: `;
}

/** Insert a "Sizes … only:" lead-in before the first visible text of a block. */
function prefixSegments(segs: Segment[], prefix: string): Segment[] {
	const out = [...segs];
	for (let k = 0; k < out.length; k++) {
		const s = out[k]!;
		if (s.type === 'text') {
			const m = /^(\s*(?:#{1,3}\s+|[-*]\s+)?)([\s\S]*)$/.exec(s.text)!;
			if (!m[2]) continue;
			out[k] = { type: 'text', text: m[1] + prefix + m[2] };
			return out;
		}
		out.splice(k, 0, { type: 'text', text: prefix });
		return out;
	}
	return out;
}

function renderNodes(nodes: TNode[], subset: Size[], c: Ctx): Segment[] {
	const out: Segment[] = [];
	const all = c.pattern.sizes;
	for (const node of nodes) {
		if (node.type === 'text') {
			out.push({ type: 'text', text: node.text });
			continue;
		}
		if (node.type === 'expr') {
			const parts = subset.map((s) =>
				formatFor(
					node,
					s,
					all.findIndex((x) => x.id === s.id),
					c
				)
			);
			const error = parts.find((p) => p.error)?.error ?? null;
			const units = new Set(parts.map((p) => p.unit));
			let text: string;
			if (units.size === 1) {
				const unit = [...units][0]!;
				text = joinSizes(
					parts.map((p) => p.num),
					c.pattern.formatting
				);
				if (unit) text += ` ${unit}`;
			} else {
				text = joinSizes(
					parts.map((p) => (p.unit ? `${p.num} ${p.unit}` : p.num)),
					c.pattern.formatting
				);
			}
			const valueId =
				node.expr?.type === 'ref' ? (c.valueByKey.get(refRoot(node.expr.name)) ?? null) : null;
			out.push({
				type: 'value',
				text,
				src: node.src,
				valueId,
				sizeIds: subset.map((s) => s.id),
				flagged: error !== null || isFlagged(node, subset, c),
				error
			});
			continue;
		}
		// block
		const yes = blockSizes(node, subset, c);
		const inSet = subset.filter((s) => yes.has(s.id));
		const outSet = subset.filter((s) => !yes.has(s.id));
		const branch = (body: TNode[], set: Size[]) => {
			if (!set.length) return;
			const segs = renderNodes(body, set, c);
			out.push(...(set.length === subset.length ? segs : prefixSegments(segs, sizesPrefix(set))));
		};
		branch(node.body, inSet);
		if (node.alt) branch(node.alt, outSet);
	}
	return out;
}

/** Render for every size at once, in the classic "96 (104, 112, 120)" style. */
export function renderCombined(t: ParsedTemplate | string, grade: GradeResult): Segment[] {
	const parsed = typeof t === 'string' ? parseTemplate(t) : t;
	return renderNodes(parsed.nodes, grade.sizes, makeCtx(grade));
}

/** Render for a single size. */
export function renderForSize(
	t: ParsedTemplate | string,
	grade: GradeResult,
	sizeId: string
): Segment[] {
	const parsed = typeof t === 'string' ? parseTemplate(t) : t;
	const size = grade.sizes.find((s) => s.id === sizeId);
	if (!size) return [];
	return renderNodes(parsed.nodes, [size], makeCtx(grade));
}

export function segmentsToText(segs: Segment[]): string {
	return segs.map((s) => s.text).join('');
}

/** Names used in the template that are not defined anywhere. */
export function unknownRefs(parsed: ParsedTemplate, grade: GradeResult): string[] {
	const first = grade.sizes[0];
	if (!first) return [];
	return [...parsed.refs].filter((r) => grade.lookup(first.id, r) === undefined);
}

/** Size references in #sizes blocks that do not match a size. */
export function sizeRefErrors(parsed: ParsedTemplate, pattern: Pattern): string[] {
	const out: string[] = [];
	const walk = (nodes: TNode[]) => {
		for (const n of nodes) {
			if (n.type !== 'block') continue;
			if (n.kind === 'sizes') {
				const { error } = resolveSizeRefs(n.sizeRefs, pattern.sizes);
				if (error) out.push(error);
			}
			walk(n.body);
			if (n.alt) walk(n.alt);
		}
	};
	walk(parsed.nodes);
	return out;
}

/** Throws if the template has errors. Useful in scripts and tests. */
export function assertTemplate(src: string): ParsedTemplate {
	const p = parseTemplate(src);
	if (p.errors.length) {
		const e = p.errors[0]!;
		throw new ExpressionError(`${e.message} (line ${e.line}, column ${e.column})`, e.start, e.end);
	}
	return p;
}
