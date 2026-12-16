/**
 * Editing state for one open pattern: the live grade, the selected cell or
 * value, undo/redo history and every editing action.
 */
import { createContext } from 'svelte';
import {
	bestFixes,
	createChartRow,
	createComment,
	createSize,
	createValue,
	defaultRounding,
	defaultShaping,
	gradePattern,
	KEY_PATTERN,
	newId,
	type Comment,
	type Pattern,
	type Suggestion,
	type ValueDef,
	type ValueKind
} from '@stitchgrade/engine';
import { contentSignature, library } from './library.svelte';

const HISTORY_LIMIT = 200;
const COALESCE_MS = 700;

class History {
	past: string[] = [];
	future: string[] = [];
	current: string;
	lastAt = 0;
	canUndo = $state(false);
	canRedo = $state(false);

	constructor(initial: string) {
		this.current = initial;
	}

	record(sig: string) {
		if (sig === this.current) return;
		const now = Date.now();
		if (now - this.lastAt > COALESCE_MS || !this.past.length) {
			this.past.push(this.current);
			if (this.past.length > HISTORY_LIMIT) this.past.shift();
		}
		this.current = sig;
		this.future = [];
		this.lastAt = now;
		this.sync();
	}

	/** Force the next change to start a new undo step. */
	checkpoint() {
		this.lastAt = 0;
	}

	undo(): string | null {
		const prev = this.past.pop();
		if (prev === undefined) return null;
		this.future.push(this.current);
		this.current = prev;
		this.lastAt = 0;
		this.sync();
		return prev;
	}

	redo(): string | null {
		const next = this.future.pop();
		if (next === undefined) return null;
		this.past.push(this.current);
		this.current = next;
		this.lastAt = 0;
		this.sync();
		return next;
	}

	private sync() {
		this.canUndo = this.past.length > 0;
		this.canRedo = this.future.length > 0;
	}
}

export type Selection = { valueId: string; sizeId: string } | null;

export class Editor {
	pattern: Pattern;
	grade = $derived.by(() => gradePattern(this.pattern));
	/** selected grid cell */
	cell = $state<Selection>(null);
	/** value whose definition is open in the inspector */
	valueId = $state<string | null>(null);
	/** size used by the schematic and single-size previews */
	sizeId = $state<string>('');
	history: History;

	constructor(pattern: Pattern) {
		this.pattern = pattern;
		this.history = new History(contentSignature(pattern));
		const sizes = pattern.sizes;
		this.sizeId = sizes[Math.floor((sizes.length - 1) / 2)]?.id ?? '';
	}

	/** Called from an effect whenever the pattern's content changes. */
	changed(sig: string) {
		if (sig === this.history.current) return;
		this.history.record(sig);
		library.touch(this.pattern);
	}

	private restore(sig: string) {
		const data = JSON.parse(sig) as Omit<Pattern, 'updatedAt' | 'rev'>;
		Object.assign(this.pattern, data);
		library.touch(this.pattern);
	}

	undo() {
		const sig = this.history.undo();
		if (sig) this.restore(sig);
	}

	redo() {
		const sig = this.history.redo();
		if (sig) this.restore(sig);
	}

	// ---- lookups ----------------------------------------------------------------

	value(id: string | null): ValueDef | undefined {
		return id ? this.pattern.values.find((v) => v.id === id) : undefined;
	}

	sizeLabel(id: string): string {
		return this.pattern.sizes.find((s) => s.id === id)?.label ?? '?';
	}

	commentsFor(valueId: string, sizeId: string): Comment[] {
		return this.pattern.comments.filter(
			(c) => c.target.valueId === valueId && c.target.sizeId === sizeId
		);
	}

	openComments = $derived.by(() => this.pattern.comments.filter((c) => !c.resolved).length);

	// ---- selection --------------------------------------------------------------

	selectCell(valueId: string, sizeId: string) {
		this.cell = { valueId, sizeId };
		this.valueId = null;
		this.sizeId = sizeId;
	}

	selectValue(valueId: string) {
		this.valueId = valueId;
		this.cell = null;
	}

	clearSelection() {
		this.cell = null;
		this.valueId = null;
	}

	// ---- overrides and suggestions -----------------------------------------------

	setOverride(valueId: string, sizeId: string, n: number) {
		this.history.checkpoint();
		const computed = this.grade.cells[valueId]?.[sizeId]?.computed;
		if (computed === n) return this.clearOverride(valueId, sizeId);
		(this.pattern.overrides[valueId] ??= {})[sizeId] = n;
	}

	clearOverride(valueId: string, sizeId: string) {
		this.history.checkpoint();
		const per = this.pattern.overrides[valueId];
		if (!per) return;
		delete per[sizeId];
		if (!Object.keys(per).length) delete this.pattern.overrides[valueId];
	}

	apply(s: Suggestion) {
		if (s.kind !== 'set' || !s.valueId) return;
		this.setOverride(s.valueId, s.sizeId, s.value);
	}

	/** Apply the best suggestion for every flagged cell (repeating while fixes cascade). */
	applyAll(): number {
		this.history.checkpoint();
		let applied = 0;
		for (let round = 0; round < 4; round++) {
			const fixes = bestFixes(gradePattern($state.snapshot(this.pattern)));
			if (!fixes.length) break;
			for (const f of fixes) {
				(this.pattern.overrides[f.valueId!] ??= {})[f.sizeId] = f.value;
				applied++;
			}
		}
		return applied;
	}

	clearAllOverrides() {
		this.history.checkpoint();
		this.pattern.overrides = {};
	}

	// ---- values -----------------------------------------------------------------

	uniqueKey(base: string): string {
		const taken = new Set([
			...this.pattern.values.map((v) => v.key),
			...this.pattern.chart.map((r) => r.key)
		]);
		let clean = base.replace(/[^A-Za-z0-9_]/g, '_').replace(/^(?=\d)/, '_') || 'value';
		if (!KEY_PATTERN.test(clean)) clean = 'value';
		if (!taken.has(clean)) return clean;
		for (let i = 2; ; i++) if (!taken.has(`${clean}_${i}`)) return `${clean}_${i}`;
	}

	addValue(kind: ValueKind = 'stitches', group = ''): ValueDef {
		this.history.checkpoint();
		const key = this.uniqueKey(
			kind === 'shaping' ? 'shaping' : kind === 'rows' ? 'rows' : 'new_value'
		);
		const v = createValue({
			key,
			kind,
			group,
			formula: kind === 'shaping' ? '' : kind === 'rows' ? '1 * rows_per_unit' : '0'
		});
		this.pattern.values.push(v);
		this.selectValue(v.id);
		return v;
	}

	duplicateValue(id: string) {
		const src = this.value(id);
		if (!src) return;
		this.history.checkpoint();
		const copy: ValueDef = {
			...$state.snapshot(src),
			id: newId('v_'),
			key: this.uniqueKey(src.key)
		};
		const i = this.pattern.values.findIndex((v) => v.id === id);
		this.pattern.values.splice(i + 1, 0, copy);
		this.selectValue(copy.id);
	}

	removeValue(id: string) {
		this.history.checkpoint();
		this.pattern.values = this.pattern.values.filter((v) => v.id !== id);
		delete this.pattern.overrides[id];
		this.pattern.comments = this.pattern.comments.filter((c) => c.target.valueId !== id);
		if (this.valueId === id) this.valueId = null;
		if (this.cell?.valueId === id) this.cell = null;
	}

	moveValue(id: string, delta: -1 | 1) {
		const list = this.pattern.values;
		const i = list.findIndex((v) => v.id === id);
		const j = i + delta;
		if (i < 0 || j < 0 || j >= list.length) return;
		this.history.checkpoint();
		const [item] = list.splice(i, 1);
		list.splice(j, 0, item!);
	}

	/** Rename a value and update every formula, schematic dimension and the pattern text. */
	renameValue(id: string, next: string) {
		const v = this.value(id);
		if (!v || v.key === next) return;
		const prev = v.key;
		v.key = next;
		this.replaceRef(prev, next);
	}

	/** Rename a size chart row, updating every reference to it. */
	renameChartRow(id: string, next: string) {
		const row = this.pattern.chart.find((r) => r.id === id);
		if (!row || row.key === next) return;
		this.history.checkpoint();
		const prev = row.key;
		row.key = next;
		this.replaceRef(prev, next);
	}

	private replaceRef(prev: string, next: string) {
		if (!KEY_PATTERN.test(prev) || !KEY_PATTERN.test(next)) return;
		const re = new RegExp(`(?<![A-Za-z0-9_.])${prev}(?![A-Za-z0-9_])`, 'g');
		const swap = (s: string) => s.replace(re, next);
		for (const other of this.pattern.values) {
			other.formula = swap(other.formula);
			if (other.shaping) {
				other.shaping.from = swap(other.shaping.from);
				other.shaping.to = swap(other.shaping.to);
				other.shaping.over = swap(other.shaping.over);
			}
		}
		const dims = this.pattern.schematic.dims;
		for (const k of Object.keys(dims) as (keyof typeof dims)[]) {
			const e = dims[k];
			if (e) dims[k] = swap(e);
		}
		this.pattern.text = this.pattern.text.replace(
			/\{([^{}]*)\}/g,
			(_m, inner: string) => `{${swap(inner)}}`
		);
	}

	setKind(id: string, kind: ValueKind) {
		const v = this.value(id);
		if (!v || v.kind === kind) return;
		this.history.checkpoint();
		v.kind = kind;
		v.rounding = defaultRounding(kind);
		if (kind === 'shaping') v.shaping ??= defaultShaping();
		else v.shaping = null;
		if (kind !== 'stitches' && kind !== 'rows') v.finished = null;
		if (kind !== 'stitches' && kind !== 'rows' && kind !== 'count') v.repeat = null;
	}

	// ---- sizes and size chart ----------------------------------------------------

	addSize(label?: string) {
		this.history.checkpoint();
		const s = createSize(label ?? `Size ${this.pattern.sizes.length + 1}`);
		this.pattern.sizes.push(s);
		for (const r of this.pattern.chart) r.values[s.id] = null;
		return s;
	}

	removeSize(id: string) {
		if (this.pattern.sizes.length <= 1) return;
		this.history.checkpoint();
		this.pattern.sizes = this.pattern.sizes.filter((s) => s.id !== id);
		for (const r of this.pattern.chart) delete r.values[id];
		for (const per of Object.values(this.pattern.overrides)) delete per[id];
		this.pattern.comments = this.pattern.comments.filter((c) => c.target.sizeId !== id);
		if (this.sizeId === id) this.sizeId = this.pattern.sizes[0]?.id ?? '';
		if (this.cell?.sizeId === id) this.cell = null;
	}

	moveSize(id: string, delta: -1 | 1) {
		const list = this.pattern.sizes;
		const i = list.findIndex((s) => s.id === id);
		const j = i + delta;
		if (i < 0 || j < 0 || j >= list.length) return;
		this.history.checkpoint();
		const [item] = list.splice(i, 1);
		list.splice(j, 0, item!);
	}

	addChartRow() {
		this.history.checkpoint();
		const key = this.uniqueKey('measurement');
		this.pattern.chart.push(createChartRow(key, 'New measurement', this.pattern.sizes));
	}

	removeChartRow(id: string) {
		this.history.checkpoint();
		this.pattern.chart = this.pattern.chart.filter((r) => r.id !== id);
	}

	/** Paste a block of spreadsheet cells into the size chart, starting at a cell. */
	pasteChart(rowIndex: number, sizeIndex: number, text: string): number {
		const lines = text
			.replace(/\r/g, '')
			.split('\n')
			.filter((l, i, a) => l || i < a.length - 1);
		let filled = 0;
		this.history.checkpoint();
		lines.forEach((line, dr) => {
			const row = this.pattern.chart[rowIndex + dr];
			if (!row) return;
			line.split('\t').forEach((cell, dc) => {
				const size = this.pattern.sizes[sizeIndex + dc];
				if (!size) return;
				const n = parseFraction(cell);
				if (n === null && cell.trim()) return;
				row.values[size.id] = n;
				filled++;
			});
		});
		return filled;
	}

	// ---- comments -----------------------------------------------------------------

	addComment(valueId: string, sizeId: string, body: string, parent: string | null = null) {
		const text = body.trim();
		if (!text) return;
		const author = library.settings.name.trim() || 'Anonymous';
		this.pattern.comments.push(createComment({ valueId, sizeId }, author, text, parent));
	}

	toggleResolved(id: string) {
		const c = this.pattern.comments.find((x) => x.id === id);
		if (!c) return;
		c.resolved = !c.resolved;
		c.updatedAt = new Date().toISOString();
	}

	deleteComment(id: string) {
		this.pattern.comments = this.pattern.comments.filter((c) => c.id !== id && c.parent !== id);
	}
}

/** Parse "14", "14.5", "14 1/2", "14½" or "36,5" as a number. */
export function parseFraction(input: string): number | null {
	const glyphs: Record<string, number> = {
		'¼': 0.25,
		'½': 0.5,
		'¾': 0.75,
		'⅛': 0.125,
		'⅜': 0.375,
		'⅝': 0.625,
		'⅞': 0.875,
		'⅓': 1 / 3,
		'⅔': 2 / 3
	};
	let s = input
		.trim()
		.replace(/[″"]|in$|cm$/g, '')
		.trim();
	if (!s) return null;
	let extra = 0;
	const last = s.at(-1)!;
	if (last in glyphs) {
		extra = glyphs[last]!;
		s = s.slice(0, -1).trim() || '0';
	}
	const mixed = /^(-?\d+)\s+(\d+)\/(\d+)$/.exec(s);
	if (mixed) {
		const whole = Number(mixed[1]);
		const frac = Number(mixed[2]) / Number(mixed[3]);
		return whole < 0 ? whole - frac : whole + frac;
	}
	const simple = /^(-?\d+)\/(\d+)$/.exec(s);
	if (simple) return Number(simple[1]) / Number(simple[2]);
	const n = Number(s.replace(',', '.'));
	return Number.isFinite(n) ? n + extra : null;
}

export const [getEditor, setEditor] = createContext<Editor>();
