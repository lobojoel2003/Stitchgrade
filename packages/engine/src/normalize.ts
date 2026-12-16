import {
	createValue,
	defaultFormatting,
	defaultGauge,
	defaultShaping,
	defaultYarn,
	newId
} from './factory.js';
import type {
	ChartRow,
	Comment,
	Pattern,
	SchematicDim,
	Size,
	Units,
	ValueDef,
	ValueKind
} from './model.js';
import { FORMAT_VERSION, SCHEMATIC_DIMS } from './model.js';

export class PatternFormatError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'PatternFormatError';
	}
}

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d);
const numOr = <T>(v: unknown, d: T): number | T =>
	typeof v === 'number' && Number.isFinite(v) ? v : d;
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
/** a whole number ≥ 1, or the default */
const count = (v: unknown, d: number): number =>
	typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.round(v) : d;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const KINDS: ValueKind[] = ['stitches', 'rows', 'count', 'length', 'number', 'shaping'];
const ROUNDINGS = ['nearest', 'up', 'down', 'even', 'odd', 'none'] as const;

function oneOf<T extends string>(v: unknown, options: readonly T[], d: T): T {
	return typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : d;
}

/**
 * Accept a pattern from storage, a file or the network and return a complete,
 * well-typed Pattern. Missing fields get defaults; wrong types are repaired
 * where possible. Throws PatternFormatError if the input is not a pattern.
 */
export function normalizePattern(input: unknown): Pattern {
	if (!isObj(input)) throw new PatternFormatError('Not a Stitchgrade pattern (expected an object)');
	if (input.format !== undefined && input.format !== 'stitchgrade')
		throw new PatternFormatError('Not a Stitchgrade pattern (unknown format)');
	if (typeof input.version === 'number' && input.version > FORMAT_VERSION)
		throw new PatternFormatError(
			`This pattern was saved by a newer Stitchgrade (format ${input.version}). Please update.`
		);
	if (!Array.isArray(input.sizes) && !Array.isArray(input.values))
		throw new PatternFormatError('Not a Stitchgrade pattern (no sizes or values)');

	const units: Units = input.units === 'cm' ? 'cm' : 'in';
	const now = new Date().toISOString();

	const seenSize = new Set<string>();
	const sizes: Size[] = [];
	for (const s of arr(input.sizes)) {
		if (!isObj(s)) continue;
		let id = str(s.id) || newId('s_');
		if (seenSize.has(id)) id = newId('s_');
		seenSize.add(id);
		sizes.push({ id, label: str(s.label, `Size ${sizes.length + 1}`) });
	}

	const chart: ChartRow[] = arr(input.chart)
		.filter(isObj)
		.map((r) => {
			const vals = isObj(r.values) ? r.values : {};
			return {
				id: str(r.id) || newId('r_'),
				key: str(r.key),
				label: str(r.label),
				length: bool(r.length, true),
				values: Object.fromEntries(sizes.map((s) => [s.id, numOr(vals[s.id], null)]))
			};
		});

	const values: ValueDef[] = arr(input.values)
		.filter(isObj)
		.map((v) => {
			const kind = oneOf(v.kind, KINDS, 'stitches');
			const base = createValue({ key: str(v.key), kind, id: str(v.id) || undefined });
			const rep = isObj(v.repeat) ? v.repeat : null;
			const fin = isObj(v.finished) ? v.finished : null;
			const sh = isObj(v.shaping) ? v.shaping : null;
			const shDefaults = defaultShaping();
			return {
				...base,
				label: str(v.label),
				group: str(v.group),
				formula: str(v.formula),
				rounding: oneOf(v.rounding, ROUNDINGS, base.rounding),
				repeat:
					rep && numOr(rep.multiple, 0) > 0
						? { multiple: numOr(rep.multiple, 1), plus: numOr(rep.plus, 0) }
						: null,
				finished: fin ? { label: str(fin.label), factor: numOr(fin.factor, 1) } : null,
				shaping:
					kind === 'shaping'
						? {
								from: str(sh?.from),
								to: str(sh?.to),
								over: str(sh?.over),
								perRow: count(sh?.perRow, shDefaults.perRow),
								minEvery: count(sh?.minEvery, shDefaults.minEvery),
								step: count(sh?.step, shDefaults.step),
								order: oneOf(
									sh?.order,
									['frequent-first', 'spaced-first'] as const,
									shDefaults.order
								)
							}
						: null,
				min: numOr(v.min, base.min),
				note: str(v.note)
			};
		});

	const g = isObj(input.gauge) ? input.gauge : {};
	const gd = defaultGauge(units);
	const y = isObj(input.yarn) ? input.yarn : {};
	const yd = defaultYarn(units);
	const sw = isObj(y.swatch) ? y.swatch : {};
	const f = isObj(input.formatting) ? input.formatting : {};
	const fd = defaultFormatting(units);
	const sc = isObj(input.schematic) ? input.schematic : {};
	const scDims = isObj(sc.dims) ? sc.dims : {};
	const dims: Partial<Record<SchematicDim, string>> = {};
	for (const { key } of SCHEMATIC_DIMS) {
		const e = scDims[key];
		if (typeof e === 'string' && e.trim()) dims[key] = e;
	}

	const valueIds = new Set(values.map((v) => v.id));
	const sizeIds = new Set(sizes.map((s) => s.id));
	const overrides: Pattern['overrides'] = {};
	if (isObj(input.overrides)) {
		for (const [vid, per] of Object.entries(input.overrides)) {
			if (!valueIds.has(vid) || !isObj(per)) continue;
			for (const [sid, n] of Object.entries(per)) {
				if (sizeIds.has(sid) && typeof n === 'number' && Number.isFinite(n)) {
					(overrides[vid] ??= {})[sid] = n;
				}
			}
		}
	}

	const comments: Comment[] = arr(input.comments)
		.filter(isObj)
		.filter((c) => isObj(c.target) && typeof c.body === 'string')
		.map((c) => {
			const t = c.target as Obj;
			const created = str(c.createdAt, now);
			return {
				id: str(c.id) || newId('c_'),
				target: { valueId: str(t.valueId), sizeId: str(t.sizeId) },
				author: str(c.author, 'Anonymous'),
				body: str(c.body),
				createdAt: created,
				updatedAt: str(c.updatedAt, created),
				resolved: bool(c.resolved, false),
				parent: typeof c.parent === 'string' ? c.parent : null
			};
		});

	return {
		format: 'stitchgrade',
		version: FORMAT_VERSION,
		id: str(input.id) || newId('p_'),
		title: str(input.title, 'Untitled pattern') || 'Untitled pattern',
		designer: str(input.designer),
		description: str(input.description),
		units,
		createdAt: str(input.createdAt, now),
		updatedAt: str(input.updatedAt, now),
		rev: numOr(input.rev, 0),
		deletedAt: typeof input.deletedAt === 'string' ? input.deletedAt : null,
		sizes,
		chart,
		gauge: {
			stitches: numOr(g.stitches, gd.stitches),
			rows: numOr(g.rows, gd.rows),
			over: numOr(g.over, gd.over),
			stitch: str(g.stitch, gd.stitch),
			needle: str(g.needle, gd.needle)
		},
		yarn: {
			name: str(y.name),
			skeinLength: numOr(y.skeinLength, yd.skeinLength),
			lengthUnit: y.lengthUnit === 'm' ? 'm' : y.lengthUnit === 'yd' ? 'yd' : yd.lengthUnit,
			skeinWeight: numOr(y.skeinWeight, yd.skeinWeight),
			swatch: {
				width: numOr(sw.width, yd.swatch.width),
				height: numOr(sw.height, yd.swatch.height),
				weight: numOr(sw.weight, yd.swatch.weight)
			},
			allowance: numOr(y.allowance, yd.allowance)
		},
		values,
		schematic: { garment: 'pullover', dims },
		text: str(input.text),
		overrides,
		comments,
		formatting: {
			groupSize: Math.max(0, Math.floor(numOr(f.groupSize, fd.groupSize))),
			collapseEqual: bool(f.collapseEqual, fd.collapseEqual),
			fractions: oneOf(f.fractions, ['quarter', 'eighth', 'decimal'] as const, fd.fractions),
			paper: oneOf(f.paper, ['letter', 'a4'] as const, fd.paper)
		}
	};
}

/** Parse a `.stitchgrade.json` file. */
export function parsePatternJson(json: string): Pattern {
	let data: unknown;
	try {
		data = JSON.parse(json);
	} catch {
		throw new PatternFormatError('The file is not valid JSON');
	}
	return normalizePattern(data);
}

/** Serialise a pattern for saving or sharing. */
export function stringifyPattern(p: Pattern): string {
	return JSON.stringify(p, null, '\t') + '\n';
}
