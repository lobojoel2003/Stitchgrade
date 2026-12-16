import { describe, expect, it } from 'vitest';
import { buildDocument, documentToText, slugify } from '../src/document.js';
import { harborPullover } from '../src/examples.js';
import { gradePattern } from '../src/grade.js';
import { buildSchematic, pathData, schematicDims, schematicSvg } from '../src/schematic.js';
import { estimateYardage, fabricArea, yarnPerArea } from '../src/yardage.js';
import { tiny } from './helpers.js';

describe('documents', () => {
	it('builds the classic all-sizes document', () => {
		const g = gradePattern(harborPullover());
		const doc = buildDocument(g);
		expect(doc.size).toBeNull();
		expect(doc.facts.map((f) => f.label)).toEqual(['Sizes', 'Gauge', 'Yarn', 'Yardage']);
		expect(doc.facts[0]!.value).toBe('XS (S, M, L, 1X) [2X, 3X, 4X, 5X]');
		expect(doc.facts[1]!.value).toBe(
			'20 sts and 28 rows = 4 in over stockinette, using US 7 (4.5 mm) needles'
		);
		expect(doc.measurements[0]).toEqual({
			label: 'Chest',
			value: '34½ (38, 42½, 46½, 50½) [55¼, 59¼, 63½, 68] in'
		});
		const text = documentToText(doc);
		expect(text).toMatch(/^# Harbor Pullover\nby Stitchgrade example/);
		expect(text).toContain('## Body');
		expect(text).toContain('### Back armhole');
		expect(text).toContain('**Rib round:** *K2, p2; rep from * to end.');
	});

	it('builds a single-size document', () => {
		const g = gradePattern(harborPullover());
		const doc = buildDocument(g, 's_m');
		expect(doc.size?.label).toBe('M');
		expect(doc.facts[0]).toEqual({ label: 'Size', value: 'M' });
		const text = documentToText(doc);
		expect(text).toContain('# Harbor Pullover — size M');
		expect(text).toContain('cast on 212 sts');
		expect(text).not.toContain('Sizes 3X');
	});

	it('falls back to finished values when there is no schematic', () => {
		const p = tiny([{ key: 'body', formula: 'bust * 5', finished: { label: 'Chest', factor: 1 } }]);
		p.text = '# Part\n- item\n1. first\n## Sub\n### Tiny\nPlain';
		p.yarn.swatch.weight = 0;
		const doc = buildDocument(gradePattern(p));
		expect(doc.measurements).toEqual([{ label: 'Chest', value: '36 (40, 44) in' }]);
		expect(doc.facts.map((f) => f.label)).toEqual(['Sizes', 'Gauge']);
		const text = documentToText({ ...doc, description: 'About it' });
		expect(text).toContain('About it');
		expect(text).toContain('## Part\n\n- item\n1. first\n### Sub\n\n#### Tiny\n\nPlain');
	});

	it('slugifies titles', () => {
		expect(slugify('Harbor Pullover')).toBe('harbor-pullover');
		expect(slugify('Café №2!')).toBe('cafe-no2');
		expect(slugify('***')).toBe('pattern');
	});
});

describe('schematic', () => {
	it('evaluates dimensions and estimates the gaps', () => {
		const g = gradePattern(harborPullover());
		const { dims, given, errors } = schematicDims(g, 's_m');
		expect(dims.chest).toBeCloseTo(42.4);
		expect(given.hem).toBe(false);
		expect(dims.hem).toBe(dims.chest);
		expect(errors).toEqual({});

		const p = tiny();
		p.schematic.dims = {
			chest: 'bust + 4',
			bodyLength: 'nope',
			sleeveLength: '-2',
			shoulderWidth: '100'
		};
		const t = schematicDims(gradePattern(p), 's_s');
		expect(t.dims.chest).toBe(40);
		expect(t.errors.bodyLength).toBe('Unknown name "nope"');
		expect(t.errors.sleeveLength).toBe('Must be a positive length');
		expect(t.dims.shoulderWidth).toBe(20);
		expect(t.dims.capHeight).toBe(0);
		const cm = tiny();
		cm.units = 'cm';
		expect(schematicDims(gradePattern(cm), 's_s').dims.chest).toBe(100);
	});

	it('draws a graded nest with the selected size on top', () => {
		const g = gradePattern(harborPullover());
		const d = buildSchematic(g, 's_l');
		expect(d.outlines).toHaveLength(9);
		expect(d.outlines.at(-1)!.selected).toBe(true);
		expect(d.outlines.at(-1)!.label).toBe('L');
		expect(d.dims.map((x) => x.dim)).toContain('capHeight');
		expect(d.dims.find((x) => x.dim === 'chest')!.text).toBe('46½ in chest');
		const svg = schematicSvg(d, { title: 'Harbor <L>', background: '#fff' });
		expect(svg.startsWith('<svg')).toBe(true);
		expect(svg).toContain('<title>Harbor &lt;L&gt;</title>');
		expect(svg.match(/<path /g)).toHaveLength(18);
		expect(pathData([['M', 1.234, 2], ['Z']])).toBe('M1.23 2 Z');

		const only = buildSchematic(g, 's_l', { only: 's_l' });
		expect(only.outlines).toHaveLength(1);
		const empty = buildSchematic(gradePattern({ ...g.pattern, sizes: [] }), 'x');
		expect(empty.outlines).toEqual([]);
		const fallback = buildSchematic(g, 'unknown');
		expect(fallback.outlines.at(-1)!.label).toBe('XS');
	});

	it('draws drop shoulders without a cap', () => {
		const p = tiny();
		p.schematic.dims = { chest: 'bust', shoulderWidth: 'bust / 2' };
		const d = buildSchematic(gradePattern(p), 's_m');
		expect(d.dims.some((x) => x.dim === 'capHeight')).toBe(false);
		expect(d.outlines[0]!.sleeve).toHaveLength(5);
	});
});

describe('yardage', () => {
	it('estimates yarn per size from the swatch', () => {
		const g = gradePattern(harborPullover());
		const est = estimateYardage(g);
		expect(est).toHaveLength(9);
		const yards = est.map((e) => e.yards);
		expect([...yards].sort((a, b) => a - b)).toEqual(yards);
		expect(Math.round(est[2]!.yards)).toBe(1449);
		expect(est[2]!.meters).toBeCloseTo(est[2]!.yards * 0.9144);
		expect(est[2]!.skeins).toBe(7);
		expect(yarnPerArea(g.pattern)).toBeCloseTo(((16 / 100) * 220) / 36);
	});

	it('works in metres and survives empty swatches', () => {
		const p = harborPullover();
		p.yarn = { ...p.yarn, lengthUnit: 'm', skeinLength: 200 };
		const est = estimateYardage(gradePattern(p))[0]!;
		expect(est.yards).toBeCloseTo(est.meters / 0.9144);
		p.yarn.swatch = { width: 0, height: 0, weight: 0 };
		p.yarn.skeinWeight = 0;
		const none = estimateYardage(gradePattern(p))[0]!;
		expect(none).toMatchObject({ grams: 0, yards: 0, skeins: 0 });
		expect(yarnPerArea(p)).toBe(0);
	});

	it('computes fabric area', () => {
		expect(
			fabricArea({
				chest: 40,
				hem: 40,
				bodyLength: 10,
				armholeDepth: 0,
				shoulderWidth: 20,
				neckWidth: 0,
				neckDepth: 0,
				upperArm: 10,
				cuff: 10,
				sleeveLength: 10,
				capHeight: 0
			})
		).toBe(600);
	});
});
