import { describe, expect, it } from 'vitest';
import { harborPullover } from '../src/examples.js';
import {
	createChartRow,
	createComment,
	createPattern,
	createSize,
	createValue,
	defaultGauge,
	defaultRounding,
	newId
} from '../src/factory.js';
import { mergeComments, mergePatterns, newer } from '../src/merge.js';
import {
	normalizePattern,
	parsePatternJson,
	PatternFormatError,
	stringifyPattern
} from '../src/normalize.js';

describe('factory', () => {
	it('creates ids, patterns and values', () => {
		expect(newId('p_')).toMatch(/^p_[0-9a-z]{10}$/);
		expect(newId()).not.toBe(newId());
		const p = createPattern({ title: 'Test', units: 'cm', sizes: ['1', '2'], designer: 'Me' });
		expect(p.sizes.map((s) => s.label)).toEqual(['1', '2']);
		expect(p.gauge.over).toBe(10);
		expect(p.yarn.lengthUnit).toBe('m');
		expect(p.formatting.paper).toBe('a4');
		expect(p.chart.map((r) => r.key)).toEqual(['bust', 'ease']);
		expect(createPattern().units).toBe('in');
		expect(defaultGauge('in').over).toBe(4);
		const s = createValue({ key: 'dec', kind: 'shaping' });
		expect(s.shaping).toMatchObject({ perRow: 2, minEvery: 2, step: 1 });
		expect(s.min).toBeNull();
		expect(createValue({ key: 'x' }).min).toBe(1);
		expect(defaultRounding('length')).toBe('none');
		expect(createSize('XL', 'id1')).toEqual({ id: 'id1', label: 'XL' });
		const row = createChartRow('x', 'X', p.sizes, [1], false);
		expect(Object.values(row.values)).toEqual([1, null]);
		const c = createComment(
			{ valueId: 'v', sizeId: 's' },
			'Ana',
			'Hi',
			null,
			new Date('2026-02-02T00:00:00Z')
		);
		expect(c).toMatchObject({
			author: 'Ana',
			body: 'Hi',
			resolved: false,
			createdAt: '2026-02-02T00:00:00.000Z'
		});
	});
});

describe('normalizePattern', () => {
	it('round-trips the example', () => {
		const p = harborPullover();
		expect(parsePatternJson(stringifyPattern(p))).toEqual(p);
	});

	it('rejects things that are not patterns', () => {
		expect(() => normalizePattern(null)).toThrow(PatternFormatError);
		expect(() => normalizePattern([])).toThrow(/expected an object/);
		expect(() => normalizePattern({ format: 'other', sizes: [] })).toThrow(/unknown format/);
		expect(() => normalizePattern({ version: 99, sizes: [] })).toThrow(/newer Stitchgrade/);
		expect(() => normalizePattern({ title: 'x' })).toThrow(/no sizes or values/);
		expect(() => parsePatternJson('{nope')).toThrow(/not valid JSON/);
	});

	it('repairs partial and messy input', () => {
		const p = normalizePattern({
			units: 'cm',
			title: '',
			sizes: [{ id: 'a', label: 'One' }, { id: 'a' }, 'junk'],
			chart: [{ key: 'bust', values: { a: 80, x: 1, b: 'no' } }, 'junk'],
			values: [
				{ key: 'k', kind: 'weird', rounding: 'sideways', repeat: { multiple: 0 } },
				{ key: 'f', finished: { label: 'F' }, repeat: { multiple: 4 } },
				{ id: 'v_s', key: 's', kind: 'shaping', shaping: { perRow: 0, order: 'nope' } }
			],
			overrides: { v_s: { a: 3, zz: 1, b: 'x' }, ghost: { a: 1 }, nope: 1 },
			comments: [
				{ target: { valueId: 'v_s', sizeId: 'a' }, body: 'hi', resolved: true, parent: 'c_1' },
				{ body: 'no target' }
			],
			formatting: { groupSize: -3, fractions: 'eighth', paper: 'a4' },
			yarn: { lengthUnit: 'yd', swatch: { weight: 12 } },
			schematic: { dims: { chest: 'bust', hem: '  ', bogus: 'x', cuff: 3 } },
			deletedAt: '2026-01-01T00:00:00Z'
		});
		expect(p.title).toBe('Untitled pattern');
		expect(p.units).toBe('cm');
		expect(p.sizes).toHaveLength(2);
		expect(p.sizes[1]!.id).not.toBe('a');
		expect(p.sizes[1]!.label).toBe('Size 2');
		expect(p.chart).toHaveLength(1);
		expect(p.chart[0]!.values).toEqual({ a: 80, [p.sizes[1]!.id]: null });
		expect(p.values[0]).toMatchObject({ kind: 'stitches', rounding: 'nearest', repeat: null });
		expect(p.values[1]!.repeat).toEqual({ multiple: 4, plus: 0 });
		expect(p.values[1]!.finished).toEqual({ label: 'F', factor: 1 });
		expect(p.values[2]!.shaping).toMatchObject({ perRow: 2, order: 'frequent-first', from: '' });
		expect(p.overrides).toEqual({ v_s: { a: 3 } });
		expect(p.comments).toHaveLength(1);
		expect(p.comments[0]).toMatchObject({ author: 'Anonymous', resolved: true, parent: 'c_1' });
		expect(p.formatting).toEqual({
			groupSize: 0,
			collapseEqual: true,
			fractions: 'eighth',
			paper: 'a4'
		});
		expect(p.yarn.swatch).toEqual({ width: 15, height: 15, weight: 12 });
		expect(p.yarn.lengthUnit).toBe('yd');
		expect(p.gauge.over).toBe(10);
		expect(p.schematic.dims).toEqual({ chest: 'bust' });
		expect(p.deletedAt).toBe('2026-01-01T00:00:00Z');
		expect(normalizePattern({ sizes: [], yarn: { lengthUnit: 'm' } }).yarn.lengthUnit).toBe('m');
	});
});

describe('merge', () => {
	const base = () => harborPullover();

	it('picks the newer copy by revision, then time', () => {
		const a = base();
		const b = { ...base(), rev: 2 };
		expect(newer(a, b)).toBe(b);
		const c = { ...base(), updatedAt: '2027-01-01T00:00:00Z' };
		expect(newer(a, c)).toBe(c);
		expect(newer(c, a)).toBe(c);
		const bad = { ...base(), updatedAt: 'not a date' };
		expect(newer(bad, a)).toBe(a);
	});

	it('keeps everybody’s comments', () => {
		const a = base();
		const b = { ...base(), rev: 3, title: 'Renamed' };
		a.comments.push(
			createComment({ valueId: 'v_body_sts', sizeId: 's_m' }, 'Editor', 'Check this')
		);
		const m = mergePatterns(a, b);
		expect(m.title).toBe('Renamed');
		expect(m.comments).toHaveLength(2);
		expect(m.rev).toBe(4);
		expect(a.comments).toHaveLength(2);
		expect(b.comments).toHaveLength(1);
	});

	it('takes the latest edit of a comment and leaves equal copies alone', () => {
		const a = base();
		const b = base();
		b.comments = [{ ...b.comments[0]!, resolved: true, updatedAt: '2026-06-01T00:00:00Z' }];
		expect(mergeComments(a.comments, b.comments)[0]!.resolved).toBe(true);
		expect(mergeComments(b.comments, a.comments)[0]!.resolved).toBe(true);
		const same = mergePatterns(base(), base());
		expect(same.rev).toBe(1);
		expect(() => mergePatterns(base(), { ...base(), id: 'other' })).toThrow(/different patterns/);
	});
});
