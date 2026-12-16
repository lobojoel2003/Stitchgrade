/**
 * Parametric garment schematics. Dimensions come from expressions evaluated
 * per size; the geometry is plain data (paths in pattern units, y pointing
 * down) so it can be drawn as SVG, in a PDF, or anywhere else.
 */
import { evaluate, parseExpression } from './expr/expression.js';
import { formatLength } from './format.js';
import type { GradeResult } from './grade.js';
import type { FormatOptions, Pattern, SchematicDim } from './model.js';
import { SCHEMATIC_DIMS } from './model.js';

export type Dims = Record<SchematicDim, number>;

export interface DimsResult {
	dims: Dims;
	/** which dimensions were given (true) or estimated from the others (false) */
	given: Record<SchematicDim, boolean>;
	errors: Partial<Record<SchematicDim, string>>;
}

/** Evaluate the schematic dimensions for one size, filling sensible estimates for gaps. */
export function schematicDims(grade: GradeResult, sizeId: string): DimsResult {
	const p = grade.pattern;
	const sizeIndex = p.sizes.findIndex((s) => s.id === sizeId);
	const given = {} as Record<SchematicDim, boolean>;
	const errors: Partial<Record<SchematicDim, string>> = {};
	const raw: Partial<Record<SchematicDim, number>> = {};
	for (const { key } of SCHEMATIC_DIMS) {
		const src = p.schematic.dims[key];
		given[key] = false;
		if (!src?.trim()) continue;
		try {
			const v = evaluate(parseExpression(src), {
				scope: (n) => grade.lookup(sizeId, n),
				sizeIndex
			});
			if (Number.isFinite(v) && v >= 0) {
				raw[key] = v;
				given[key] = true;
			} else errors[key] = 'Must be a positive length';
		} catch (e) {
			errors[key] = (e as Error).message;
		}
	}
	const chest = raw.chest ?? (p.units === 'in' ? 40 : 100);
	const half = chest / 2;
	const armholeDepth = raw.armholeDepth ?? chest * 0.2;
	const shoulderWidth = Math.min(raw.shoulderWidth ?? half, half);
	const upperArm = raw.upperArm ?? chest * 0.35;
	const dims: Dims = {
		chest,
		hem: raw.hem ?? chest,
		bodyLength: raw.bodyLength ?? chest * 0.37,
		armholeDepth,
		shoulderWidth,
		neckWidth: Math.min(raw.neckWidth ?? shoulderWidth * 0.45, shoulderWidth * 0.95),
		neckDepth: raw.neckDepth ?? armholeDepth * 0.35,
		upperArm,
		cuff: Math.min(raw.cuff ?? upperArm * 0.6, upperArm * 1.5),
		sleeveLength: raw.sleeveLength ?? chest * 0.45,
		capHeight: raw.capHeight ?? (shoulderWidth < half - 1e-9 ? armholeDepth * 0.6 : 0)
	};
	return { dims, given, errors };
}

export type PathCmd =
	| ['M', number, number]
	| ['L', number, number]
	| ['Q', number, number, number, number]
	| ['C', number, number, number, number, number, number]
	| ['Z'];

export interface DimLine {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	text: string;
	/** where the label sits relative to the line */
	side: 'above' | 'below' | 'left' | 'right';
	dim: SchematicDim;
}

export interface Outline {
	sizeId: string;
	label: string;
	selected: boolean;
	body: PathCmd[];
	sleeve: PathCmd[];
}

export interface Drawing {
	/** viewport in pattern units */
	width: number;
	height: number;
	outlines: Outline[];
	dims: DimLine[];
	/** size of label text, in pattern units */
	fontSize: number;
	labels: { x: number; y: number; text: string }[];
}

function bodyPath(d: Dims, cx: number, base: number): PathCmd[] {
	const W = d.chest / 2;
	const H = d.hem / 2;
	const L = d.bodyLength;
	const A = d.armholeDepth;
	const S = d.shoulderWidth;
	const N = d.neckWidth;
	const D = Math.min(d.neckDepth, A + L * 0.5);
	const y = (v: number) => base - v; // y up → y down
	const top = L + A;
	const right: PathCmd[] = [];
	right.push(['L', cx + H / 2, y(0)]);
	right.push(['L', cx + W / 2, y(L)]);
	if (S < W - 1e-9) {
		const inset = (W - S) / 2;
		right.push(['L', cx + W / 2 - inset * 0.45, y(L)]);
		right.push(['Q', cx + S / 2, y(L), cx + S / 2, y(L + Math.min(A * 0.4, inset * 2.5))]);
	}
	right.push(['L', cx + S / 2, y(top)]);
	right.push(['L', cx + N / 2, y(top)]);
	return [
		['M', cx - H / 2, y(0)],
		...right,
		['C', cx + N / 2, y(top - D * 0.75), cx + N * 0.25, y(top - D), cx, y(top - D)],
		['C', cx - N * 0.25, y(top - D), cx - N / 2, y(top - D * 0.75), cx - N / 2, y(top)],
		['L', cx - S / 2, y(top)],
		...(S < W - 1e-9
			? ([
					['L', cx - S / 2, y(L + Math.min(A * 0.4, ((W - S) / 2) * 2.5))] as PathCmd,
					['Q', cx - S / 2, y(L), cx - W / 2 + ((W - S) / 2) * 0.45, y(L)] as PathCmd
				] as PathCmd[])
			: []),
		['L', cx - W / 2, y(L)],
		['Z']
	];
}

function sleevePath(d: Dims, cx: number, base: number): PathCmd[] {
	const U = d.upperArm;
	const C = d.cuff;
	const SL = d.sleeveLength;
	const CH = d.capHeight;
	const y = (v: number) => base - v;
	if (CH <= 1e-9) {
		return [
			['M', cx - C / 2, y(0)],
			['L', cx + C / 2, y(0)],
			['L', cx + U / 2, y(SL)],
			['L', cx - U / 2, y(SL)],
			['Z']
		];
	}
	const T = U * 0.28; // cap top width
	return [
		['M', cx - C / 2, y(0)],
		['L', cx + C / 2, y(0)],
		['L', cx + U / 2, y(SL)],
		[
			'C',
			cx + U * 0.42,
			y(SL + CH * 0.35),
			cx + T * 0.9,
			y(SL + CH * 0.95),
			cx + T / 2,
			y(SL + CH)
		],
		['L', cx - T / 2, y(SL + CH)],
		['C', cx - T * 0.9, y(SL + CH * 0.95), cx - U * 0.42, y(SL + CH * 0.35), cx - U / 2, y(SL)],
		['Z']
	];
}

export interface DrawingOptions {
	/** show only this size instead of the graded nest */
	only?: string;
	fractions?: FormatOptions['fractions'];
}

/** Build the schematic for a selected size, nested over every other size. */
export function buildSchematic(
	grade: GradeResult,
	selectedSizeId: string,
	opts: DrawingOptions = {}
): Drawing {
	const p: Pattern = grade.pattern;
	const fractions = opts.fractions ?? p.formatting.fractions;
	const sizes = opts.only ? p.sizes.filter((s) => s.id === opts.only) : p.sizes;
	const all = sizes.map((s) => ({ size: s, dims: schematicDims(grade, s.id).dims }));
	const sel = all.find((a) => a.size.id === selectedSizeId) ?? all[0];
	if (!sel) return { width: 1, height: 1, outlines: [], dims: [], fontSize: 1, labels: [] };

	const max = (f: (d: Dims) => number) => Math.max(...all.map((a) => f(a.dims)));
	const bodyW = max((d) => Math.max(d.chest, d.hem) / 2);
	const bodyH = max((d) => d.bodyLength + d.armholeDepth);
	const sleeveW = max((d) => Math.max(d.upperArm, d.cuff));
	const sleeveH = max((d) => d.sleeveLength + d.capHeight);
	const scale = Math.max(bodyW + sleeveW, Math.max(bodyH, sleeveH));
	const fontSize = scale * 0.032;
	const pad = fontSize * 4.2;
	const gap = fontSize * 7;

	const bodyCx = pad + bodyW / 2;
	const sleeveCx = pad + bodyW + gap + sleeveW / 2;
	const contentH = Math.max(bodyH, sleeveH);
	const base = pad + contentH + fontSize * 0.5;
	const width = sleeveCx + sleeveW / 2 + pad;
	const height = base + pad * 0.9;

	const outlines: Outline[] = all.map((a) => ({
		sizeId: a.size.id,
		label: a.size.label,
		selected: a.size.id === sel.size.id,
		body: bodyPath(a.dims, bodyCx, base),
		sleeve: sleevePath(a.dims, sleeveCx, base)
	}));
	// selected size drawn last so it sits on top
	outlines.sort((a, b) => Number(a.selected) - Number(b.selected));

	const d = sel.dims;
	const fmt = (n: number) => formatLength(n, p.units, fractions);
	const y = (v: number) => base - v;
	const off = fontSize * 1.6;
	const top = d.bodyLength + d.armholeDepth;
	const dims: DimLine[] = [
		{
			dim: 'chest',
			x1: bodyCx - d.chest / 4,
			y1: y(d.bodyLength) + off * 0.9,
			x2: bodyCx + d.chest / 4,
			y2: y(d.bodyLength) + off * 0.9,
			text: `${fmt(d.chest)} chest`,
			side: 'below'
		},
		{
			dim: 'hem',
			x1: bodyCx - d.hem / 4,
			y1: base + off,
			x2: bodyCx + d.hem / 4,
			y2: base + off,
			text: `${fmt(d.hem)} hem`,
			side: 'below'
		},
		{
			dim: 'bodyLength',
			x1: bodyCx - bodyW / 2 - off,
			y1: base,
			x2: bodyCx - bodyW / 2 - off,
			y2: y(d.bodyLength),
			text: fmt(d.bodyLength),
			side: 'left'
		},
		{
			dim: 'armholeDepth',
			x1: bodyCx - bodyW / 2 - off,
			y1: y(d.bodyLength),
			x2: bodyCx - bodyW / 2 - off,
			y2: y(top),
			text: fmt(d.armholeDepth),
			side: 'left'
		},
		{
			dim: 'shoulderWidth',
			x1: bodyCx - d.shoulderWidth / 2,
			y1: y(top) - off,
			x2: bodyCx + d.shoulderWidth / 2,
			y2: y(top) - off,
			text: `${fmt(d.shoulderWidth)} shoulders`,
			side: 'above'
		},
		{
			dim: 'neckWidth',
			x1: bodyCx - d.neckWidth / 2,
			y1: y(top) + off * 0.6,
			x2: bodyCx + d.neckWidth / 2,
			y2: y(top) + off * 0.6,
			text: `${fmt(d.neckWidth)} neck`,
			side: 'below'
		},
		{
			dim: 'upperArm',
			x1: sleeveCx - d.upperArm / 2,
			y1: y(d.sleeveLength) + off * 0.9,
			x2: sleeveCx + d.upperArm / 2,
			y2: y(d.sleeveLength) + off * 0.9,
			text: `${fmt(d.upperArm)} upper arm`,
			side: 'below'
		},
		{
			dim: 'cuff',
			x1: sleeveCx - d.cuff / 2,
			y1: base + off,
			x2: sleeveCx + d.cuff / 2,
			y2: base + off,
			text: `${fmt(d.cuff)} cuff`,
			side: 'below'
		},
		{
			dim: 'sleeveLength',
			x1: sleeveCx + sleeveW / 2 + off,
			y1: base,
			x2: sleeveCx + sleeveW / 2 + off,
			y2: y(d.sleeveLength),
			text: fmt(d.sleeveLength),
			side: 'right'
		}
	];
	if (d.capHeight > 0)
		dims.push({
			dim: 'capHeight',
			x1: sleeveCx + sleeveW / 2 + off,
			y1: y(d.sleeveLength),
			x2: sleeveCx + sleeveW / 2 + off,
			y2: y(d.sleeveLength + d.capHeight),
			text: fmt(d.capHeight),
			side: 'right'
		});

	const labels = [
		{ x: bodyCx, y: y(d.bodyLength * 0.45), text: 'Body' },
		{ x: sleeveCx, y: y(d.sleeveLength * 0.45), text: 'Sleeve' }
	];
	return { width, height, outlines, dims, fontSize, labels };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** SVG path data for a list of commands. */
export function pathData(cmds: PathCmd[]): string {
	return cmds.map(([c, ...n]) => (n.length ? `${c}${n.map(r2).join(' ')}` : c)).join(' ');
}

export interface SvgOptions {
	/** output width in px (height follows) */
	px?: number;
	ink?: string;
	accent?: string;
	ghost?: string;
	background?: string;
	font?: string;
	title?: string;
}

function esc(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/** A standalone SVG document for a drawing. */
export function schematicSvg(d: Drawing, o: SvgOptions = {}): string {
	const px = o.px ?? 760;
	const ink = o.ink ?? '#2b2420';
	const accent = o.accent ?? '#b4472f';
	const ghost = o.ghost ?? '#c9b8a6';
	const font = o.font ?? 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
	const fs = r2(d.fontSize);
	const h = Math.round((px * d.height) / d.width);
	const out: string[] = [];
	out.push(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r2(d.width)} ${r2(d.height)}" width="${px}" height="${h}" font-family='${font}'>`
	);
	if (o.title) out.push(`<title>${esc(o.title)}</title>`);
	if (o.background) out.push(`<rect width="100%" height="100%" fill="${o.background}"/>`);
	for (const ol of d.outlines) {
		const stroke = ol.selected ? ink : ghost;
		const sw = ol.selected ? 1.6 : 0.8;
		const fill = ol.selected ? `fill="${accent}" fill-opacity="0.07"` : 'fill="none"';
		for (const path of [ol.body, ol.sleeve]) {
			out.push(
				`<path d="${pathData(path)}" ${fill} stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`
			);
		}
	}
	const tick = d.fontSize * 0.35;
	for (const dl of d.dims) {
		const vertical = Math.abs(dl.x1 - dl.x2) < 1e-9;
		out.push(
			`<line x1="${r2(dl.x1)}" y1="${r2(dl.y1)}" x2="${r2(dl.x2)}" y2="${r2(dl.y2)}" stroke="${accent}" stroke-width="1" vector-effect="non-scaling-stroke"/>`
		);
		for (const [x, y] of [
			[dl.x1, dl.y1],
			[dl.x2, dl.y2]
		] as const) {
			const t = vertical
				? `x1="${r2(x - tick)}" y1="${r2(y)}" x2="${r2(x + tick)}" y2="${r2(y)}"`
				: `x1="${r2(x)}" y1="${r2(y - tick)}" x2="${r2(x)}" y2="${r2(y + tick)}"`;
			out.push(
				`<line ${t} stroke="${accent}" stroke-width="1" vector-effect="non-scaling-stroke"/>`
			);
		}
		const mx = (dl.x1 + dl.x2) / 2;
		const my = (dl.y1 + dl.y2) / 2;
		if (vertical) {
			const dx = dl.side === 'left' ? -fs * 0.5 : fs * 0.5;
			const rot = dl.side === 'left' ? -90 : 90;
			out.push(
				`<text x="${r2(mx + dx)}" y="${r2(my)}" font-size="${fs}" fill="${ink}" text-anchor="middle" transform="rotate(${rot} ${r2(mx + dx)} ${r2(my)})">${esc(dl.text)}</text>`
			);
		} else {
			const dy = dl.side === 'above' ? -fs * 0.45 : fs * 1.15;
			out.push(
				`<text x="${r2(mx)}" y="${r2(my + dy)}" font-size="${fs}" fill="${ink}" text-anchor="middle">${esc(dl.text)}</text>`
			);
		}
	}
	for (const l of d.labels) {
		out.push(
			`<text x="${r2(l.x)}" y="${r2(l.y)}" font-size="${r2(fs * 1.1)}" fill="${ghost}" text-anchor="middle" font-style="italic">${esc(l.text)}</text>`
		);
	}
	out.push('</svg>');
	return out.join('\n');
}
