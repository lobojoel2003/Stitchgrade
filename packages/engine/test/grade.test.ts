import { describe, expect, it } from 'vitest';
import { harborPullover } from '../src/examples.js';
import { bestFixes, builtinNames, flaggedCells, gradePattern } from '../src/grade.js';
import { tiny } from './helpers.js';

describe('gradePattern', () => {
	it('grades the example and finds the five planted problems', () => {
		const p = harborPullover();
		const g = gradePattern(p);
		expect(g.problems).toEqual([]);
		expect(g.counts).toEqual({ errors: 5, warnings: 0, flaggedCells: 5 });
		const flagged = flaggedCells(g).map((c) => `${c.key}@${c.sizeId}:${c.issues[0]!.code}`);
		expect(flagged).toEqual([
			'body_sts@s_s:repeat',
			'body_sts@s_4x:repeat',
			'armhole_dec@s_s:shaping-uneven',
			'armhole_dec@s_4x:shaping-uneven',
			'sleeve_inc@s_5x:shaping-rate'
		]);
	});

	it('suggests the nearest workable number and how the finished size moves', () => {
		const p = harborPullover();
		const g = gradePattern(p);
		const cell = g.cells.v_body_sts!.s_s!;
		expect(cell.value).toBe(190);
		expect(cell.finished).toBe(38);
		const [up, down] = cell.issues[0]!.suggestions;
		expect(up).toMatchObject({ kind: 'set', value: 192, label: '192 sts', finishedLabel: 'Chest' });
		expect(up!.finishedDelta).toBeCloseTo(0.4);
		expect(up!.finishedAfter).toBeCloseTo(38.4);
		expect(down!.value).toBe(188);
	});

	it('explains impossible shaping with two ways out', () => {
		const g = gradePattern(harborPullover());
		const cell = g.cells.v_sleeve_inc!.s_5x!;
		expect(cell.shaping?.impossible).toBe(true);
		const [narrower, longer] = cell.issues[0]!.suggestions;
		expect(narrower).toMatchObject({
			key: 'upper_arm_sts',
			value: 106,
			valueId: 'v_upper_arm_sts'
		});
		expect(narrower!.finishedDelta).toBeCloseTo(-0.4);
		expect(longer).toMatchObject({ key: 'sleeve_rows', value: 104, kind: 'set' });
		expect(longer!.finishedDelta).toBeCloseTo(3 / 7);
	});

	it('knows which flags are caused by upstream values', () => {
		const g = gradePattern(harborPullover());
		expect(g.cells.v_armhole_dec!.s_s!.upstream).toEqual(['body_sts']);
		expect(g.cells.v_armhole_dec!.s_m!.upstream).toEqual([]);
	});

	it('applies overrides and propagates them downstream', () => {
		const p = harborPullover();
		p.overrides = { v_body_sts: { s_s: 192, s_4x: 320 } };
		const g = gradePattern(p);
		const cell = g.cells.v_body_sts!.s_s!;
		expect(cell.computed).toBe(190);
		expect(cell.value).toBe(192);
		expect(cell.overridden).toBe(true);
		expect(g.cells.v_half_sts!.s_s!.value).toBe(96);
		// fixing the body also fixes the armhole decreases
		expect(g.counts.flaggedCells).toBe(1);
	});

	it('applying every best fix clears the example', () => {
		const p = harborPullover();
		for (let round = 0; round < 3; round++) {
			for (const fix of bestFixes(gradePattern(p))) {
				(p.overrides[fix.valueId!] ??= {})[fix.sizeId] = fix.value;
			}
		}
		expect(gradePattern(p).counts.errors).toBe(0);
	});

	it('rounds by mode', () => {
		const modes = ['nearest', 'up', 'down', 'even', 'odd', 'none'] as const;
		const p = tiny(
			modes.map((m) => ({ key: `x_${m}`, formula: 'bust / 4.1', rounding: m, kind: 'number' }))
		);
		const g = gradePattern(p);
		// 36 / 4.1 = 8.78
		expect(modes.map((m) => g.cells[`v_x_${m}`]!.s_s!.value)).toEqual([9, 9, 8, 8, 9, 36 / 4.1]);
		const odd = gradePattern(tiny([{ key: 'o', formula: '7.6', rounding: 'odd' }]));
		expect(odd.cells.v_o!.s_s!.value).toBe(7);
		const ev = gradePattern(tiny([{ key: 'e', formula: '9.4', rounding: 'even' }]));
		expect(ev.cells.v_e!.s_s!.value).toBe(10);
	});

	it('flags non-whole stitch counts and values below the minimum', () => {
		const p = tiny([
			{ key: 'a', formula: 'bust / 8', rounding: 'none' },
			{ key: 'b', formula: 'bust - 40' },
			{ key: 'c', formula: 'bust - 50', kind: 'count', min: 0 }
		]);
		const g = gradePattern(p);
		expect(g.cells.v_a!.s_s!.issues[0]!.code).toBe('not-whole');
		expect(g.cells.v_a!.s_s!.issues[0]!.suggestions.map((s) => s.value)).toEqual([5, 4]);
		expect(g.cells.v_b!.s_s!.issues[0]).toMatchObject({ code: 'below-min', severity: 'error' });
		expect(g.cells.v_c!.s_s!.issues[0]).toMatchObject({ code: 'below-min', severity: 'warning' });
	});

	it('handles repeats with edge stitches', () => {
		const g = gradePattern(
			tiny([{ key: 'lace', formula: 'bust * 5', repeat: { multiple: 8, plus: 2 } }])
		);
		// 180 → 8k+2: 178 or 186
		const cell = g.cells.v_lace!.s_s!;
		expect(cell.issues[0]!.message).toMatch(/multiple of 8 \+ 2/);
		expect(cell.issues[0]!.suggestions.map((s) => s.value)).toEqual([178, 186]);
		expect(cell.issues[0]!.suggestions[0]!.finishedLabel).toBe('Width');
		expect(g.cells.v_lace!.s_l!.issues[0]!.suggestions.map((s) => s.value)).toEqual([218, 226]);
	});

	it('reports formula errors per cell', () => {
		const g = gradePattern(
			tiny([
				{ key: 'a', formula: 'missing * 2' },
				{ key: 'b', formula: '' },
				{ key: 'c', formula: '1 +' },
				{ key: 'd', formula: 'a + 1' }
			])
		);
		expect(g.cells.v_a!.s_s!.error).toBe('Unknown name "missing"');
		expect(g.cells.v_b!.s_s!.error).toBe('No formula');
		expect(g.cells.v_c!.s_s!.error).toMatch(/ended unexpectedly/);
		expect(g.cells.v_d!.s_s!.error).toMatch(/"a" has no value/);
		expect(g.counts.errors).toBe(12);
	});

	it('reports structural problems and cycles', () => {
		const p = tiny([
			{ key: 'a', formula: 'b + 1' },
			{ key: 'b', formula: 'a + 1' },
			{ key: 'self', formula: 'self' },
			{ key: 'bust', formula: '1' },
			{ key: '9bad', formula: '1' },
			{ key: '', formula: '1' },
			{ key: 'size_index', formula: '1' }
		]);
		p.values.push({ ...p.values[0]!, id: 'v_dup' });
		p.chart.push(
			{ ...p.chart[0]!, id: 'r_dup' },
			{ ...p.chart[0]!, id: 'r_bad', key: 'bad key' },
			{ ...p.chart[0]!, id: 'r_shadow', key: 'gauge_sts' }
		);
		const g = gradePattern(p);
		const messages = g.problems.map((x) => x.message);
		expect(messages).toEqual(
			expect.arrayContaining([
				'"bust" is used twice in the size chart',
				'Size chart name "bad key" is not a valid name',
				'"gauge_sts" hides the built-in name of the same name',
				'"bust" is both a size chart row and a value',
				expect.stringMatching(/"9bad" is not a valid name/),
				'A value has no name',
				'"size_index" hides a built-in name',
				'"a" is defined twice',
				expect.stringMatching(/Circular formulas: a, b, self/)
			])
		);
		expect(g.cells.v_a!.s_s!.error).toBe('This value depends on itself');
	});

	it('exposes built-in names and gauge conversions', () => {
		const p = tiny([
			{ key: 'spi', formula: 'sts_per_in', kind: 'number' },
			{ key: 'spc', formula: 'sts_per_cm', kind: 'number' },
			{ key: 'rpi', formula: 'rows_per_in', kind: 'number' },
			{ key: 'rpc', formula: 'rows_per_cm', kind: 'number' },
			{ key: 'gs', formula: 'gauge_sts + gauge_rows + gauge_over', kind: 'number' },
			{ key: 'idx', formula: 'size_index * 10 + size_count', kind: 'number' },
			{ key: 'su', formula: 'sts_per_unit + rows_per_unit', kind: 'number' }
		]);
		const g = gradePattern(p);
		const val = (k: string) => g.cells[`v_${k}`]!.s_s!.value;
		expect(val('spi')).toBe(5);
		expect(val('spc')).toBeCloseTo(5 / 2.54);
		expect(val('rpi')).toBe(7);
		expect(val('rpc')).toBeCloseTo(7 / 2.54);
		expect(val('gs')).toBe(52);
		expect(val('su')).toBe(12);
		expect(g.cells.v_idx!.s_l!.value).toBe(23);
		expect(Object.keys(builtinNames(p))).toContain('size_index');

		const cm = { ...p, units: 'cm' as const, gauge: { ...p.gauge, over: 10 } };
		const gc = gradePattern(cm);
		expect(gc.cells.v_spc!.s_s!.value).toBe(2);
		expect(gc.cells.v_spi!.s_s!.value).toBeCloseTo(5.08);
		expect(gc.cells.v_rpi!.s_s!.value).toBeCloseTo(7.112);
		expect(gc.cells.v_rpc!.s_s!.value).toBeCloseTo(2.8);
	});

	it('looks up shaping fields and finished measurements', () => {
		const g = gradePattern(harborPullover());
		const m = 's_m';
		expect(g.lookup(m, 'sleeve_inc')).toBe(13);
		expect(g.lookup(m, 'sleeve_inc.times')).toBe(13);
		expect(g.lookup(m, 'sleeve_inc.from')).toBe(40);
		expect(g.lookup(m, 'sleeve_inc.to')).toBe(66);
		expect(g.lookup(m, 'sleeve_inc.per_row')).toBe(2);
		expect(g.lookup(m, 'sleeve_inc.change')).toBe(26);
		expect(g.lookup(m, 'sleeve_inc.rows')).toBe(91);
		const used = g.lookup(m, 'sleeve_inc.rows_used')!;
		expect(used + g.lookup(m, 'sleeve_inc.remaining')!).toBe(91);
		expect(g.lookup(m, 'body_sts.finished')).toBeCloseTo(42.4);
		expect(g.lookup(m, 'body_sts.nope')).toBeUndefined();
		expect(g.lookup(m, 'rib_rows.finished')).toBeNaN();
		expect(g.lookup(m, 'unknown_thing')).toBeUndefined();
		expect(g.lookup('no-size', 'body_sts')).toBeNaN();
	});

	it('reports shaping with negative rows and missing formulas', () => {
		const g = gradePattern(
			tiny([
				{
					key: 'neg',
					kind: 'shaping',
					shaping: {
						from: '40',
						to: '30',
						over: '-4',
						perRow: 2,
						minEvery: 2,
						step: 1,
						order: 'frequent-first'
					}
				},
				{
					key: 'empty',
					kind: 'shaping',
					shaping: {
						from: '',
						to: '30',
						over: '4',
						perRow: 2,
						minEvery: 2,
						step: 1,
						order: 'frequent-first'
					}
				},
				{
					key: 'literal',
					kind: 'shaping',
					shaping: {
						from: '40',
						to: '31',
						over: '40',
						perRow: 2,
						minEvery: 2,
						step: 1,
						order: 'frequent-first'
					}
				},
				{
					key: 'tight',
					kind: 'shaping',
					shaping: {
						from: '40',
						to: '20',
						over: '10',
						perRow: 2,
						minEvery: 2,
						step: 1,
						order: 'frequent-first'
					}
				}
			])
		);
		expect(g.cells.v_neg!.s_s!.issues[0]!.code).toBe('shaping-rows');
		expect(g.cells.v_empty!.s_s!.error).toBe('No “from” formula');
		const lit = g.cells.v_literal!.s_s!.issues[0]!;
		expect(lit.code).toBe('shaping-uneven');
		expect(lit.suggestions.every((s) => s.kind === 'info')).toBe(true);
		const tight = g.cells.v_tight!.s_s!.issues[0]!;
		expect(tight.code).toBe('shaping-rate');
		expect(tight.suggestions[1]).toMatchObject({
			kind: 'info',
			label: '20 rows',
			finishedLabel: 'Length'
		});
	});
});
