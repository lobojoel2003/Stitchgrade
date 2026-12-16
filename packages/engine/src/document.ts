/**
 * Assemble a complete, printable pattern — header facts, finished
 * measurements, gauge, yarn and the instructions — for all sizes at once
 * (classic parentheses) or for a single size.
 */
import { formatLength, formatLengthNumber, joinSizes, formatYardage } from './format.js';
import type { GradeResult } from './grade.js';
import type { Size } from './model.js';
import { SCHEMATIC_DIMS } from './model.js';
import { schematicDims } from './schematic.js';
import { segmentsToBlocks } from './template/doc.js';
import type { Block } from './template/doc.js';
import { parseTemplate, renderCombined, renderForSize } from './template/template.js';
import { estimateYardage } from './yardage.js';

export interface Fact {
	label: string;
	value: string;
}

export interface PatternDocument {
	title: string;
	designer: string;
	description: string;
	/** null for the all-sizes document */
	size: Size | null;
	facts: Fact[];
	measurements: Fact[];
	blocks: Block[];
}

function perSize(grade: GradeResult, sizes: Size[], f: (s: Size) => string, unit = ''): string {
	const parts = sizes.map(f);
	const s = joinSizes(parts, grade.pattern.formatting);
	return unit ? `${s} ${unit}` : s;
}

export function buildDocument(grade: GradeResult, sizeId: string | null = null): PatternDocument {
	const p = grade.pattern;
	const size = sizeId ? (p.sizes.find((s) => s.id === sizeId) ?? null) : null;
	const sizes = size ? [size] : p.sizes;
	const units = p.units;
	const fr = p.formatting.fractions;

	const measurements: Fact[] = [];
	const dimsBySize = new Map(sizes.map((s) => [s.id, schematicDims(grade, s.id)]));
	for (const { key, label } of SCHEMATIC_DIMS) {
		if (!sizes.every((s) => dimsBySize.get(s.id)!.given[key])) continue;
		if (key === 'capHeight' && sizes.every((s) => dimsBySize.get(s.id)!.dims.capHeight === 0))
			continue;
		measurements.push({
			label,
			value: perSize(
				grade,
				sizes,
				(s) => formatLengthNumber(dimsBySize.get(s.id)!.dims[key], units, fr),
				units
			)
		});
	}
	if (!measurements.length) {
		for (const v of p.values) {
			if (!v.finished) continue;
			const ok = sizes.every((s) => grade.cells[v.id]?.[s.id]?.finished != null);
			if (!ok) continue;
			measurements.push({
				label: v.finished.label || v.label || v.key,
				value: perSize(
					grade,
					sizes,
					(s) => formatLengthNumber(grade.cells[v.id]![s.id]!.finished!, units, fr),
					units
				)
			});
		}
	}

	const facts: Fact[] = [];
	facts.push({
		label: size ? 'Size' : 'Sizes',
		value: size
			? size.label
			: joinSizes(
					p.sizes.map((s) => s.label),
					{ ...p.formatting, collapseEqual: false }
				)
	});
	const g = p.gauge;
	facts.push({
		label: 'Gauge',
		value: `${g.stitches} sts and ${g.rows} rows = ${formatLength(g.over, units, fr)}${g.stitch ? ` over ${g.stitch}` : ''}${g.needle ? `, using ${g.needle} needles` : ''}`
	});
	const y = p.yarn;
	const est = estimateYardage(grade);
	const bySize = new Map(est.map((e) => [e.sizeId, e]));
	if (y.swatch.weight > 0 && y.skeinLength > 0) {
		const yd = perSize(
			grade,
			sizes,
			(s) => formatYardage(bySize.get(s.id)!.yards, 'yd').replace(' yd', ''),
			'yd'
		);
		const m = perSize(
			grade,
			sizes,
			(s) => formatYardage(bySize.get(s.id)!.meters, 'm').replace(' m', ''),
			'm'
		);
		const skeins = perSize(grade, sizes, (s) => String(bySize.get(s.id)!.skeins));
		const putUp = `${y.skeinLength} ${y.lengthUnit} / ${y.skeinWeight} g`;
		facts.push({
			label: 'Yarn',
			value: `${y.name ? `${y.name} (${putUp})` : putUp}: ${skeins} skein${sizes.length === 1 && skeins === '1' ? '' : 's'}`
		});
		facts.push({ label: 'Yardage', value: `${yd} / ${m}` });
	}

	const parsed = parseTemplate(p.text);
	const segs = size ? renderForSize(parsed, grade, size.id) : renderCombined(parsed, grade);
	return {
		title: p.title,
		designer: p.designer,
		description: p.description,
		size,
		facts,
		measurements,
		blocks: segmentsToBlocks(segs)
	};
}

/** Markdown-flavoured plain text for a document. */
export function documentToText(doc: PatternDocument): string {
	const out: string[] = [];
	out.push(`# ${doc.title}${doc.size ? ` — size ${doc.size.label}` : ''}`);
	if (doc.designer) out.push(`by ${doc.designer}`);
	out.push('');
	if (doc.description) out.push(doc.description, '');
	for (const f of doc.facts) out.push(`**${f.label}:** ${f.value}`);
	if (doc.measurements.length) {
		out.push('', '## Finished measurements', '');
		for (const m of doc.measurements) out.push(`- ${m.label}: ${m.value}`);
	}
	out.push('');
	for (const b of doc.blocks) {
		const lines = b.lines.map((l) =>
			l.map((r) => (r.bold && !r.value ? `**${r.text}**` : r.text)).join('')
		);
		switch (b.type) {
			case 'h1':
				out.push(`## ${lines[0]}`, '');
				break;
			case 'h2':
				out.push(`### ${lines[0]}`, '');
				break;
			case 'h3':
				out.push(`#### ${lines[0]}`, '');
				break;
			case 'li':
				out.push(`- ${lines[0]}`);
				break;
			case 'ol':
				out.push(`${b.marker} ${lines[0]}`);
				break;
			default:
				out.push(...lines, '');
		}
	}
	return (
		out
			.join('\n')
			.replace(/\n{3,}/g, '\n\n')
			.trim() + '\n'
	);
}

/** "Harbor Pullover" → "harbor-pullover" */
export function slugify(s: string): string {
	return (
		s
			.normalize('NFKD')
			.replace(/[̀-ͯ]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'pattern'
	);
}
