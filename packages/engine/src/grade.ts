import {
	collectRefs,
	evaluate,
	ExpressionError,
	parseExpression,
	refRoot,
	round,
	roundToRepeat,
	bareRef
} from './expr/expression.js';
import type { Node } from './expr/expression.js';
import type { Pattern, Rounding, Size, ValueDef } from './model.js';
import { planShaping } from './shaping.js';
import type { ShapingPlan } from './shaping.js';

export type IssueCode =
	| 'formula'
	| 'repeat'
	| 'not-whole'
	| 'below-min'
	| 'shaping-rate'
	| 'shaping-uneven'
	| 'shaping-rows';

export interface Suggestion {
	/** 'set' suggestions can be applied as an override on `valueId`/`sizeId` */
	kind: 'set' | 'info';
	valueId: string | null;
	sizeId: string;
	key: string;
	value: number;
	/** Short human label, e.g. "184 sts" */
	label: string;
	/** How the finished measurement moves, in pattern units (null when unknown) */
	finishedDelta: number | null;
	finishedLabel: string | null;
	finishedAfter: number | null;
	/** extra explanation shown under the suggestion */
	detail: string;
}

export interface Issue {
	code: IssueCode;
	severity: 'error' | 'warning';
	message: string;
	suggestions: Suggestion[];
}

export interface Cell {
	valueId: string;
	sizeId: string;
	key: string;
	/** formula result before rounding */
	raw: number | null;
	/** after rounding */
	computed: number | null;
	/** final value (override applied) used everywhere downstream */
	value: number | null;
	overridden: boolean;
	error: string | null;
	/** finished measurement in pattern units, when the value has a finished rule */
	finished: number | null;
	shaping: ShapingPlan | null;
	issues: Issue[];
	/** keys of flagged values (same size) this cell depends on, directly or not */
	upstream: string[];
}

export interface PatternProblem {
	severity: 'error' | 'warning';
	message: string;
	valueId?: string;
	rowId?: string;
}

export interface GradeResult {
	pattern: Pattern;
	sizes: Size[];
	/** value ids in evaluation order */
	order: string[];
	cells: Record<string, Record<string, Cell>>;
	problems: PatternProblem[];
	counts: { errors: number; warnings: number; flaggedCells: number };
	/** Resolve a name for a size, as formulas and templates see it. */
	lookup(sizeId: string, name: string): number | undefined;
	/** Gauge per one pattern unit. */
	stsPerUnit: number;
	rowsPerUnit: number;
}

export const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export const SHAPING_FIELDS = [
	'times',
	'every',
	'reps',
	'every2',
	'reps2',
	'rows',
	'rows_used',
	'remaining',
	'per_row',
	'change',
	'from',
	'to'
] as const;

/** Names every formula can use, with a description. */
export function builtinNames(p: Pattern): Record<string, string> {
	const unit = p.units;
	return {
		sts_per_unit: `stitches per ${unit} (from the gauge)`,
		rows_per_unit: `rows per ${unit} (from the gauge)`,
		sts_per_in: 'stitches per inch',
		rows_per_in: 'rows per inch',
		sts_per_cm: 'stitches per cm',
		rows_per_cm: 'rows per cm',
		gauge_sts: `stitches in the gauge square (${p.gauge.over} ${unit})`,
		gauge_rows: `rows in the gauge square (${p.gauge.over} ${unit})`,
		gauge_over: `gauge square size in ${unit}`,
		size_index: 'position of the size, starting at 0',
		size_count: 'number of sizes'
	};
}

function gaugePerUnit(p: Pattern) {
	const over = p.gauge.over > 0 ? p.gauge.over : 1;
	return { sts: p.gauge.stitches / over, rows: p.gauge.rows / over };
}

function applyRounding(x: number, mode: Rounding): number {
	switch (mode) {
		case 'nearest':
			return round(x);
		case 'up':
			return Math.ceil(x - 1e-9);
		case 'down':
			return Math.floor(x + 1e-9);
		case 'even': {
			const r = round(x);
			return r % 2 === 0 ? r : x >= r ? r + 1 : r - 1;
		}
		case 'odd': {
			const r = round(x);
			return Math.abs(r % 2) === 1 ? r : x >= r ? r + 1 : r - 1;
		}
		case 'none':
			return x;
	}
}

const isWholeKind = (v: ValueDef) =>
	v.kind === 'stitches' || v.kind === 'rows' || v.kind === 'count';

function unitWord(v: ValueDef, n: number): string {
	const one = Math.abs(n) === 1;
	switch (v.kind) {
		case 'stitches':
			return one ? 'st' : 'sts';
		case 'rows':
			return one ? 'row' : 'rows';
		default:
			return '';
	}
}

function mod(a: number, m: number) {
	return ((a % m) + m) % m;
}

/** Does `n` fit the value's stitch repeat (or has no repeat)? */
function fitsRepeat(def: ValueDef | undefined, n: number): boolean {
	if (!def?.repeat || !(def.repeat.multiple > 0)) return true;
	return mod(n - def.repeat.plus, def.repeat.multiple) === 0;
}

interface Compiled {
	def: ValueDef;
	nodes: { formula?: Node; from?: Node; to?: Node; over?: Node };
	deps: Set<string>;
	parseError: string | null;
}

/** Grade every value for every size, run all checks and build suggestions. */
export function gradePattern(pattern: Pattern): GradeResult {
	const problems: PatternProblem[] = [];
	const g = gaugePerUnit(pattern);
	const builtins = builtinNames(pattern);
	const sizes = pattern.sizes;

	// ---- structural validation ------------------------------------------------
	const chartByKey = new Map(pattern.chart.filter((r) => r.key).map((r) => [r.key, r]));
	const valueByKey = new Map<string, ValueDef>();
	const seen = new Map<string, string>();
	for (const r of pattern.chart) {
		if (!r.key) continue;
		if (!KEY_PATTERN.test(r.key))
			problems.push({
				severity: 'error',
				rowId: r.id,
				message: `Size chart name "${r.key}" is not a valid name`
			});
		if (seen.has(r.key))
			problems.push({
				severity: 'error',
				rowId: r.id,
				message: `"${r.key}" is used twice in the size chart`
			});
		if (r.key in builtins)
			problems.push({
				severity: 'warning',
				rowId: r.id,
				message: `"${r.key}" hides the built-in name of the same name`
			});
		seen.set(r.key, 'chart');
	}
	for (const v of pattern.values) {
		if (!v.key) {
			problems.push({ severity: 'error', valueId: v.id, message: 'A value has no name' });
			continue;
		}
		if (!KEY_PATTERN.test(v.key))
			problems.push({
				severity: 'error',
				valueId: v.id,
				message: `"${v.key}" is not a valid name (use letters, digits and _, starting with a letter)`
			});
		if (seen.has(v.key))
			problems.push({
				severity: 'error',
				valueId: v.id,
				message:
					seen.get(v.key) === 'chart'
						? `"${v.key}" is both a size chart row and a value`
						: `"${v.key}" is defined twice`
			});
		else valueByKey.set(v.key, v);
		if (v.key in builtins)
			problems.push({
				severity: 'warning',
				valueId: v.id,
				message: `"${v.key}" hides a built-in name`
			});
		seen.set(v.key, 'value');
	}

	// ---- compile formulas -------------------------------------------------------
	const compiled = new Map<string, Compiled>();
	for (const def of pattern.values) {
		const c: Compiled = { def, nodes: {}, deps: new Set(), parseError: null };
		const parse = (src: string, label: string): Node | undefined => {
			if (!src.trim()) {
				c.parseError ??= label ? `No “${label}” formula` : 'No formula';
				return undefined;
			}
			try {
				const n = parseExpression(src);
				for (const ref of collectRefs(n)) {
					const root = refRoot(ref);
					if (valueByKey.has(root)) c.deps.add(valueByKey.get(root)!.id);
				}
				return n;
			} catch (e) {
				c.parseError ??= `${label ? label + ': ' : ''}${(e as Error).message}`;
				return undefined;
			}
		};
		if (def.kind === 'shaping' && def.shaping) {
			c.nodes.from = parse(def.shaping.from, 'from');
			c.nodes.to = parse(def.shaping.to, 'to');
			c.nodes.over = parse(def.shaping.over, 'over');
		} else {
			c.nodes.formula = parse(def.formula, '');
		}
		compiled.set(def.id, c);
	}

	// ---- topological order (Kahn), cycles reported ------------------------------
	const order: string[] = [];
	const indeg = new Map<string, number>();
	const users = new Map<string, string[]>();
	for (const id of compiled.keys()) {
		indeg.set(id, 0);
		users.set(id, []);
	}
	for (const [id, c] of compiled) {
		for (const d of c.deps) {
			if (d === id || !compiled.has(d)) continue;
			indeg.set(id, (indeg.get(id) ?? 0) + 1);
			users.get(d)!.push(id);
		}
	}
	const queue = pattern.values.map((v) => v.id).filter((id) => indeg.get(id) === 0);
	while (queue.length) {
		const id = queue.shift()!;
		order.push(id);
		for (const u of users.get(id) ?? []) {
			indeg.set(u, indeg.get(u)! - 1);
			if (indeg.get(u) === 0) queue.push(u);
		}
	}
	const cyclic = new Set<string>();
	for (const v of pattern.values) {
		const c = compiled.get(v.id)!;
		if (c.deps.has(v.id) || !order.includes(v.id)) {
			cyclic.add(v.id);
			if (!order.includes(v.id)) order.push(v.id);
		}
	}
	if (cyclic.size) {
		const names = pattern.values.filter((v) => cyclic.has(v.id)).map((v) => v.key);
		problems.push({
			severity: 'error',
			message: `Circular formulas: ${names.join(', ')} depend on each other`
		});
	}

	// ---- evaluate ---------------------------------------------------------------
	const cells: Record<string, Record<string, Cell>> = {};
	for (const v of pattern.values) cells[v.id] = {};

	const lookup = (sizeId: string, name: string): number | undefined => {
		const sizeIndex = sizes.findIndex((s) => s.id === sizeId);
		const root = refRoot(name);
		const def = valueByKey.get(root);
		if (def) {
			const cell = cells[def.id]?.[sizeId];
			if (!cell) return Number.NaN; // not evaluated yet (cycle) or unknown size
			if (name === root) return cell.value ?? Number.NaN;
			const field = name.slice(root.length + 1);
			if (field === 'finished') return cell.finished ?? Number.NaN;
			if (cell.shaping) {
				const p = cell.shaping;
				const map: Record<string, number> = {
					times: p.times,
					every: p.every,
					reps: p.reps,
					every2: p.every2,
					reps2: p.reps2,
					rows: p.rows,
					rows_used: p.rowsUsed,
					remaining: p.remaining,
					per_row: p.perRow,
					change: p.change,
					from: cellFrom(cell),
					to: cellTo(cell)
				};
				if (field in map) return map[field];
			}
			return undefined;
		}
		const row = chartByKey.get(name);
		if (row) {
			const v = row.values[sizeId];
			return v === null || v === undefined ? Number.NaN : v;
		}
		switch (name) {
			case 'sts_per_unit':
				return g.sts;
			case 'rows_per_unit':
				return g.rows;
			case 'sts_per_in':
				return pattern.units === 'in' ? g.sts : g.sts * 2.54;
			case 'rows_per_in':
				return pattern.units === 'in' ? g.rows : g.rows * 2.54;
			case 'sts_per_cm':
				return pattern.units === 'cm' ? g.sts : g.sts / 2.54;
			case 'rows_per_cm':
				return pattern.units === 'cm' ? g.rows : g.rows / 2.54;
			case 'gauge_sts':
				return pattern.gauge.stitches;
			case 'gauge_rows':
				return pattern.gauge.rows;
			case 'gauge_over':
				return pattern.gauge.over;
			case 'size_index':
				return sizeIndex;
			case 'size_count':
				return sizes.length;
		}
		return undefined;
	};

	// shaping endpoints are stashed on the cell for lookups
	const endpoints = new WeakMap<Cell, { from: number; to: number }>();
	const cellFrom = (c: Cell) => endpoints.get(c)?.from ?? Number.NaN;
	const cellTo = (c: Cell) => endpoints.get(c)?.to ?? Number.NaN;

	const finishedOf = (def: ValueDef, n: number): number | null => {
		if (!def.finished) return null;
		const per = def.kind === 'rows' ? g.rows : g.sts;
		return per > 0 ? (n * def.finished.factor) / per : null;
	};

	/** What moving `def` from `from` to `to` does to its finished measurement. */
	const movement = (def: ValueDef | undefined, from: number, to: number) => {
		if (!def) return { finishedDelta: null, finishedLabel: null, finishedAfter: null };
		if (def.finished) {
			const after = finishedOf(def, to);
			const before = finishedOf(def, from);
			return {
				finishedDelta: after !== null && before !== null ? after - before : null,
				finishedLabel: def.finished.label || def.label || def.key,
				finishedAfter: after
			};
		}
		const per = def.kind === 'rows' ? g.rows : def.kind === 'stitches' ? g.sts : 0;
		if (per > 0)
			return {
				finishedDelta: (to - from) / per,
				finishedLabel: def.kind === 'rows' ? 'Length' : 'Width',
				finishedAfter: null
			};
		return { finishedDelta: null, finishedLabel: null, finishedAfter: null };
	};

	const makeSet = (
		def: ValueDef | undefined,
		key: string,
		sizeId: string,
		current: number,
		value: number,
		detail = ''
	): Suggestion => ({
		kind: def ? 'set' : 'info',
		valueId: def?.id ?? null,
		sizeId,
		key,
		value,
		label: def ? `${value} ${unitWord(def, value)}`.trim() : `${value}`,
		...movement(def, current, value),
		detail
	});

	for (const id of order) {
		const c = compiled.get(id)!;
		const def = c.def;
		sizes.forEach((size, sizeIndex) => {
			const cell: Cell = {
				valueId: def.id,
				sizeId: size.id,
				key: def.key,
				raw: null,
				computed: null,
				value: null,
				overridden: false,
				error: null,
				finished: null,
				shaping: null,
				issues: [],
				upstream: []
			};
			cells[def.id]![size.id] = cell;

			const fail = (msg: string) => {
				cell.error = msg;
				cell.issues.push({ code: 'formula', severity: 'error', message: msg, suggestions: [] });
			};
			if (cyclic.has(def.id)) return fail('This value depends on itself');
			if (c.parseError) return fail(c.parseError);

			const ctx = { scope: (n: string) => lookup(size.id, n), sizeIndex };
			const ev = (n: Node) => evaluate(n, ctx);

			try {
				if (def.kind === 'shaping' && def.shaping) {
					const sh = def.shaping;
					const from = round(ev(c.nodes.from!));
					const to = round(ev(c.nodes.to!));
					const over = Math.floor(ev(c.nodes.over!) + 1e-9);
					const plan = planShaping(from, to, over, sh);
					endpoints.set(cell, { from, to });
					cell.shaping = plan;
					cell.raw = Math.abs(to - from) / Math.max(1, sh.perRow);
					cell.computed = plan.times;
					cell.value = plan.times;

					const toKey = bareRef(sh.to);
					const toDef = toKey ? valueByKey.get(toKey) : undefined;
					const overKey = bareRef(sh.over);
					const overDef = overKey ? valueByKey.get(overKey) : undefined;
					const sign = to >= from ? 1 : -1;
					const perRow = plan.perRow;

					if (over < 0) {
						cell.issues.push({
							code: 'shaping-rows',
							severity: 'error',
							message: `There are ${over} rows available for shaping`,
							suggestions: []
						});
					} else if (plan.impossible) {
						let k = plan.maxTimes;
						while (k > 0 && !fitsRepeat(toDef, from + sign * k * perRow)) k--;
						const reachable = from + sign * k * perRow;
						const sugg: Suggestion[] = [];
						sugg.push(
							makeSet(
								toDef,
								toKey ?? sh.to,
								size.id,
								to,
								reachable,
								`${k} shaping row${k === 1 ? '' : 's'} fit in ${plan.rows} rows at the fastest allowed rate`
							)
						);
						const more = plan.rowsNeeded - plan.rows;
						const rowsSugg = makeSet(
							overDef,
							overKey ?? sh.over,
							size.id,
							over,
							plan.rowsNeeded,
							`or keep ${to} sts and work ${more} more row${more === 1 ? '' : 's'}`
						);
						if (!overDef) {
							rowsSugg.finishedDelta = more / g.rows;
							rowsSugg.finishedLabel = 'Length';
							rowsSugg.label = `${plan.rowsNeeded} rows`;
						}
						sugg.push(rowsSugg);
						cell.issues.push({
							code: 'shaping-rate',
							severity: 'error',
							message: `${plan.times} shaping rows need at least ${plan.rowsNeeded} rows, but only ${plan.rows} are available`,
							suggestions: sugg
						});
					} else if (plan.uneven) {
						const options: number[] = [];
						for (let d = 0; d <= 24 && options.length < 2; d++) {
							for (const k of d === 0
								? [plan.times, plan.times + 1]
								: [plan.times - d, plan.times + 1 + d]) {
								const n = from + sign * k * perRow;
								if (
									k >= 0 &&
									k <= plan.maxTimes &&
									n > 0 &&
									fitsRepeat(toDef, n) &&
									!options.includes(n)
								)
									options.push(n);
							}
						}
						options.sort((a, b) => Math.abs(a - to) - Math.abs(b - to) || b - a);
						cell.issues.push({
							code: 'shaping-uneven',
							severity: 'error',
							message: `${from} → ${to} sts is not a multiple of ${perRow} sts per shaping row`,
							suggestions: options.map((n) => makeSet(toDef, toKey ?? sh.to, size.id, to, n))
						});
					}
					return;
				}

				const raw = ev(c.nodes.formula!);
				cell.raw = raw;
				const computed = applyRounding(raw, def.rounding);
				cell.computed = computed;
				const ov = pattern.overrides[def.id]?.[size.id];
				const value = ov ?? computed;
				cell.value = value;
				cell.overridden = ov !== undefined && ov !== computed;
				cell.finished = finishedOf(def, value);

				if (isWholeKind(def) && Math.abs(value - Math.round(value)) > 1e-9) {
					cell.issues.push({
						code: 'not-whole',
						severity: 'error',
						message: `${+value.toFixed(3)} is not a whole number`,
						suggestions: [Math.floor(value), Math.ceil(value)]
							.sort((a, b) => Math.abs(a - value) - Math.abs(b - value) || b - a)
							.map((n) => makeSet(def, def.key, size.id, value, n))
					});
				} else if (def.repeat && def.repeat.multiple > 0 && isWholeKind(def)) {
					const { multiple, plus } = def.repeat;
					if (!fitsRepeat(def, value)) {
						const down = roundToRepeat(value, multiple, plus, 'down');
						const up = roundToRepeat(value, multiple, plus, 'up');
						const minOk = (n: number) => def.min === null || n >= def.min;
						const options = [up, down]
							.filter(minOk)
							.sort((a, b) => Math.abs(a - value) - Math.abs(b - value));
						const rep = plus ? `a multiple of ${multiple} + ${plus}` : `a multiple of ${multiple}`;
						cell.issues.push({
							code: 'repeat',
							severity: 'error',
							message: `${value} breaks the ${multiple}-st repeat (needs ${rep})`,
							suggestions: options.map((n) => makeSet(def, def.key, size.id, value, n))
						});
					}
				}
				if (def.min !== null && value < def.min) {
					cell.issues.push({
						code: 'below-min',
						severity: def.kind === 'stitches' || def.kind === 'rows' ? 'error' : 'warning',
						message: `${+value.toFixed(3)} is below the minimum of ${def.min}`,
						suggestions: [makeSet(def, def.key, size.id, value, def.min)]
					});
				}
			} catch (e) {
				fail(e instanceof ExpressionError ? e.message : String(e));
			}
		});
	}

	// ---- upstream flags: which flagged values feed each cell ----------------------
	const ancestors = new Map<string, Set<string>>();
	for (const id of order) {
		const set = new Set<string>();
		for (const d of compiled.get(id)!.deps) {
			if (d === id) continue;
			set.add(d);
			for (const a of ancestors.get(d) ?? []) set.add(a);
		}
		ancestors.set(id, set);
	}
	const keyOf = new Map(pattern.values.map((v) => [v.id, v.key]));
	for (const v of pattern.values) {
		const anc = ancestors.get(v.id);
		if (!anc?.size) continue;
		for (const s of sizes) {
			const cell = cells[v.id]![s.id];
			if (!cell) continue;
			cell.upstream = pattern.values
				.filter((u) => anc.has(u.id) && (cells[u.id]?.[s.id]?.issues.length ?? 0) > 0)
				.map((u) => keyOf.get(u.id)!);
		}
	}

	let errors = problems.filter((p) => p.severity === 'error').length;
	let warnings = problems.length - errors;
	let flaggedCells = 0;
	for (const v of pattern.values) {
		for (const s of sizes) {
			const cell = cells[v.id]![s.id];
			if (!cell || cell.issues.length === 0) continue;
			flaggedCells++;
			for (const i of cell.issues) {
				if (i.severity === 'error') errors++;
				else warnings++;
			}
		}
	}

	return {
		pattern,
		sizes,
		order,
		cells,
		problems,
		counts: { errors, warnings, flaggedCells },
		lookup,
		stsPerUnit: g.sts,
		rowsPerUnit: g.rows
	};
}

/** All flagged cells, in grid order. */
export function flaggedCells(r: GradeResult): Cell[] {
	const out: Cell[] = [];
	for (const v of r.pattern.values)
		for (const s of r.sizes) {
			const c = r.cells[v.id]?.[s.id];
			if (c && c.issues.length) out.push(c);
		}
	return out;
}

/**
 * The best suggestion for every flagged cell that can be applied directly
 * (used by "apply all"). Only suggestions that set a value are returned.
 */
export function bestFixes(r: GradeResult): Suggestion[] {
	const out: Suggestion[] = [];
	const seen = new Set<string>();
	for (const cell of flaggedCells(r)) {
		for (const issue of cell.issues) {
			const s = issue.suggestions.find((x) => x.kind === 'set');
			if (!s || !s.valueId) continue;
			const k = `${s.valueId}:${s.sizeId}`;
			if (seen.has(k)) continue;
			seen.add(k);
			out.push(s);
			break;
		}
	}
	return out;
}
