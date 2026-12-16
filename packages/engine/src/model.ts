/** Data model for a Stitchgrade pattern. Everything here is plain JSON. */

export type Units = 'in' | 'cm';

export interface Size {
	id: string;
	/** What the knitter sees: "XS", "1X", "36", "Child 4" … */
	label: string;
}

/** A row of the size chart: one number per size (body measurement, ease, or any per-size input). */
export interface ChartRow {
	id: string;
	/** Name used in formulas, e.g. `bust` */
	key: string;
	label: string;
	/** True when the row is a length in pattern units (affects default formatting). */
	length: boolean;
	values: Record<string, number | null>;
}

export interface Gauge {
	/** stitches over `over` units */
	stitches: number;
	/** rows (or rounds) over `over` units */
	rows: number;
	/** gauge square size in pattern units, usually 4 (in) or 10 (cm) */
	over: number;
	/** stitch pattern and needle, for display only */
	stitch: string;
	needle: string;
}

export interface Swatch {
	/** swatch size in pattern units */
	width: number;
	height: number;
	/** swatch weight in grams */
	weight: number;
}

export interface Yarn {
	name: string;
	/** yarn put-up: `length` (in `lengthUnit`) per skein of `weight` grams */
	skeinLength: number;
	lengthUnit: 'yd' | 'm';
	skeinWeight: number;
	swatch: Swatch;
	/** extra yarn for seaming, weaving in and swatching, in percent */
	allowance: number;
}

export type ValueKind = 'stitches' | 'rows' | 'count' | 'length' | 'number' | 'shaping';

export type Rounding = 'nearest' | 'up' | 'down' | 'even' | 'odd' | 'none';

export interface RepeatRule {
	/** stitches in one repeat */
	multiple: number;
	/** extra stitches outside the repeat (edge or balancing stitches) */
	plus: number;
}

export interface FinishedRule {
	/** What the finished measurement is called, e.g. "Chest" */
	label: string;
	/** finished = value × factor ÷ gauge. Use 2 for a flat half-piece, 0.5 for a doubled count, … */
	factor: number;
}

export interface ShapingRule {
	/** stitch count before shaping (expression) */
	from: string;
	/** stitch count after shaping (expression) */
	to: string;
	/** rows or rounds available for shaping (expression) */
	over: string;
	/** stitches increased or decreased on each shaping row (2 for "dec 1 st each end") */
	perRow: number;
	/** shaping rows may not be closer together than this many rows */
	minEvery: number;
	/** intervals must be multiples of this (2 = right-side rows only) */
	step: number;
	/** which interval is worked first when two are needed */
	order: 'frequent-first' | 'spaced-first';
}

export interface ValueDef {
	id: string;
	/** Name used in formulas and in the pattern text, e.g. `chest_sts` */
	key: string;
	label: string;
	/** Optional grouping in the grid ("Body", "Sleeves" …) */
	group: string;
	kind: ValueKind;
	/** Expression evaluated per size (unused for shaping values). */
	formula: string;
	rounding: Rounding;
	repeat: RepeatRule | null;
	finished: FinishedRule | null;
	shaping: ShapingRule | null;
	/** Smallest acceptable value; below it the cell is flagged */
	min: number | null;
	note: string;
}

export type SchematicDim =
	| 'chest'
	| 'hem'
	| 'bodyLength'
	| 'armholeDepth'
	| 'shoulderWidth'
	| 'neckWidth'
	| 'neckDepth'
	| 'upperArm'
	| 'cuff'
	| 'sleeveLength'
	| 'capHeight';

export interface SchematicSpec {
	garment: 'pullover';
	/** Expressions (in pattern units) evaluated for every size. */
	dims: Partial<Record<SchematicDim, string>>;
}

export interface CellRef {
	valueId: string;
	sizeId: string;
}

export interface Comment {
	id: string;
	target: CellRef;
	author: string;
	body: string;
	createdAt: string;
	updatedAt: string;
	resolved: boolean;
	/** id of the comment this replies to */
	parent: string | null;
}

export interface FormatOptions {
	/**
	 * Sizes after the first are grouped: "1 (2, 3, 4) [5, 6, 7, 8]".
	 * 0 puts every other size in one pair of parentheses.
	 */
	groupSize: number;
	/** Print a single number when every size has the same value. */
	collapseEqual: boolean;
	/** How inch lengths are printed: ¼ fractions, ⅛ fractions or decimals. */
	fractions: 'quarter' | 'eighth' | 'decimal';
	/** Paper for PDF export. */
	paper: 'letter' | 'a4';
}

export interface Pattern {
	format: 'stitchgrade';
	version: 1;
	id: string;
	title: string;
	designer: string;
	description: string;
	units: Units;
	createdAt: string;
	updatedAt: string;
	/** Incremented on every saved change; used by sync. */
	rev: number;
	/** Set when the pattern is deleted, so the deletion can sync. */
	deletedAt: string | null;
	sizes: Size[];
	chart: ChartRow[];
	gauge: Gauge;
	yarn: Yarn;
	values: ValueDef[];
	schematic: SchematicSpec;
	text: string;
	/** Manual per-cell values, e.g. an applied suggestion: overrides[valueId][sizeId] */
	overrides: Record<string, Record<string, number>>;
	comments: Comment[];
	formatting: FormatOptions;
}

export const FORMAT_VERSION = 1 as const;

export const SCHEMATIC_DIMS: { key: SchematicDim; label: string; hint: string }[] = [
	{ key: 'chest', label: 'Chest', hint: 'Finished chest circumference' },
	{ key: 'hem', label: 'Hem', hint: 'Finished circumference at the hem' },
	{ key: 'bodyLength', label: 'Body length', hint: 'Hem to underarm' },
	{ key: 'armholeDepth', label: 'Armhole depth', hint: 'Underarm to shoulder' },
	{ key: 'shoulderWidth', label: 'Shoulder width', hint: 'Across both shoulders' },
	{ key: 'neckWidth', label: 'Neck width', hint: 'Across the back neck' },
	{ key: 'neckDepth', label: 'Neck depth', hint: 'Front neck drop' },
	{ key: 'upperArm', label: 'Upper arm', hint: 'Sleeve circumference at the underarm' },
	{ key: 'cuff', label: 'Cuff', hint: 'Sleeve circumference at the cuff' },
	{ key: 'sleeveLength', label: 'Sleeve length', hint: 'Underarm to cuff edge' },
	{ key: 'capHeight', label: 'Cap height', hint: 'Sleeve cap, 0 for a drop shoulder' }
];
