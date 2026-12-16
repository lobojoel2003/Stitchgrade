import type {
	ChartRow,
	Comment,
	FormatOptions,
	Gauge,
	Pattern,
	SchematicSpec,
	ShapingRule,
	Size,
	Units,
	ValueDef,
	ValueKind,
	Yarn
} from './model.js';
import { FORMAT_VERSION } from './model.js';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/** A short random id (10 chars, ~51 bits). */
export function newId(prefix = ''): string {
	const bytes = new Uint8Array(10);
	globalThis.crypto.getRandomValues(bytes);
	let out = '';
	for (const b of bytes) out += ALPHABET[b % 36];
	return prefix + out;
}

export function defaultGauge(units: Units): Gauge {
	return units === 'in'
		? { stitches: 20, rows: 28, over: 4, stitch: 'stockinette', needle: 'US 7 (4.5 mm)' }
		: { stitches: 20, rows: 28, over: 10, stitch: 'stockinette', needle: '4.5 mm' };
}

export function defaultYarn(units: Units): Yarn {
	return {
		name: '',
		skeinLength: units === 'in' ? 220 : 200,
		lengthUnit: units === 'in' ? 'yd' : 'm',
		skeinWeight: 100,
		swatch:
			units === 'in' ? { width: 6, height: 6, weight: 16 } : { width: 15, height: 15, weight: 16 },
		allowance: 10
	};
}

export function defaultFormatting(units: Units): FormatOptions {
	return {
		groupSize: 4,
		collapseEqual: true,
		fractions: 'quarter',
		paper: units === 'in' ? 'letter' : 'a4'
	};
}

export function defaultShaping(): ShapingRule {
	return {
		from: '',
		to: '',
		over: '',
		perRow: 2,
		minEvery: 2,
		step: 1,
		order: 'frequent-first'
	};
}

export function defaultRounding(kind: ValueKind) {
	return kind === 'length' || kind === 'number' ? ('none' as const) : ('nearest' as const);
}

export function createValue(partial: Partial<ValueDef> & { key: string }): ValueDef {
	const kind = partial.kind ?? 'stitches';
	return {
		id: partial.id ?? newId('v_'),
		key: partial.key,
		label: partial.label ?? '',
		group: partial.group ?? '',
		kind,
		formula: partial.formula ?? '',
		rounding: partial.rounding ?? defaultRounding(kind),
		repeat: partial.repeat ?? null,
		finished: partial.finished ?? null,
		shaping: kind === 'shaping' ? { ...defaultShaping(), ...(partial.shaping ?? {}) } : null,
		min: partial.min ?? (kind === 'stitches' || kind === 'rows' ? 1 : null),
		note: partial.note ?? ''
	};
}

export function createSize(label: string, id?: string): Size {
	return { id: id ?? newId('s_'), label };
}

export function createChartRow(
	key: string,
	label: string,
	sizes: Size[],
	values: (number | null)[] = [],
	length = true
): ChartRow {
	return {
		id: newId('r_'),
		key,
		label,
		length,
		values: Object.fromEntries(sizes.map((s, i) => [s.id, values[i] ?? null]))
	};
}

export function emptySchematic(): SchematicSpec {
	return { garment: 'pullover', dims: {} };
}

export interface CreatePatternOptions {
	title?: string;
	designer?: string;
	units?: Units;
	sizes?: string[];
	now?: Date;
}

/** A blank pattern with a few sizes and a starter size chart. */
export function createPattern(opts: CreatePatternOptions = {}): Pattern {
	const units = opts.units ?? 'in';
	const now = (opts.now ?? new Date()).toISOString();
	const sizes = (opts.sizes ?? ['S', 'M', 'L']).map((l) => createSize(l));
	return {
		format: 'stitchgrade',
		version: FORMAT_VERSION,
		id: newId('p_'),
		title: opts.title ?? 'Untitled pattern',
		designer: opts.designer ?? '',
		description: '',
		units,
		createdAt: now,
		updatedAt: now,
		rev: 0,
		deletedAt: null,
		sizes,
		chart: [createChartRow('bust', 'Bust / chest', sizes), createChartRow('ease', 'Ease', sizes)],
		gauge: defaultGauge(units),
		yarn: defaultYarn(units),
		values: [],
		schematic: emptySchematic(),
		text: '',
		overrides: {},
		comments: [],
		formatting: defaultFormatting(units)
	};
}

export function createComment(
	target: Comment['target'],
	author: string,
	body: string,
	parent: string | null = null,
	now: Date = new Date()
): Comment {
	const ts = now.toISOString();
	return {
		id: newId('c_'),
		target: { ...target },
		author,
		body,
		createdAt: ts,
		updatedAt: ts,
		resolved: false,
		parent
	};
}
