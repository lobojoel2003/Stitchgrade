import { describe, expect, it } from 'vitest';
import { describePlan, ordinal, planShaping } from '../src/shaping.js';

const opts = { perRow: 2, minEvery: 2, step: 1, order: 'frequent-first' as const };

describe('planShaping', () => {
	it('spreads shaping over the rows with two intervals', () => {
		const p = planShaping(100, 76, 80, opts);
		expect(p.direction).toBe('dec');
		expect(p.times).toBe(12);
		expect(p.every * p.reps + p.every2 * p.reps2).toBe(80);
		expect(p.reps + p.reps2).toBe(12);
		expect([p.every, p.every2]).toEqual([6, 7]);
		expect(p.remaining).toBe(0);
		expect(p.impossible).toBe(false);
		expect(describePlan(p)).toBe('dec 2 sts every 6th row 4 times, then every 7th row 8 times');
	});

	it('can put the spaced interval first', () => {
		const p = planShaping(100, 76, 80, { ...opts, order: 'spaced-first' });
		expect([p.every, p.reps, p.every2, p.reps2]).toEqual([7, 8, 6, 4]);
	});

	it('uses one interval when the rows divide evenly', () => {
		const p = planShaping(40, 60, 60, opts);
		expect(p.direction).toBe('inc');
		expect([p.every, p.reps, p.every2, p.reps2]).toEqual([6, 10, 0, 0]);
		expect(describePlan(p, 'round')).toBe('inc 2 sts every 6th round 10 times');
	});

	it('respects right-side-only shaping (step 2)', () => {
		const p = planShaping(100, 76, 80, { ...opts, step: 2 });
		expect(p.every % 2).toBe(0);
		expect(p.every2 % 2).toBe(0);
		expect(p.rowsUsed).toBe(80);
		expect(p.reps + p.reps2).toBe(12);
	});

	it('flags impossible rates and reports what would fit', () => {
		const p = planShaping(108, 56, 101, { ...opts, minEvery: 4 });
		expect(p.times).toBe(26);
		expect(p.impossible).toBe(true);
		expect(p.maxTimes).toBe(25);
		expect(p.rowsNeeded).toBe(104);
		expect(p.every).toBe(4);
	});

	it('flags uneven stitch differences', () => {
		const p = planShaping(85, 76, 30, opts);
		expect(p.uneven).toBe(true);
		expect(p.times).toBe(4);
	});

	it('handles no shaping and singular wording', () => {
		const none = planShaping(50, 50, 20, opts);
		expect(none.direction).toBe('none');
		expect(none.remaining).toBe(20);
		expect(describePlan(none)).toBe('no shaping');
		const once = planShaping(50, 49, 10, { ...opts, perRow: 1 });
		expect(describePlan(once)).toBe('dec 1 st every 10th row once');
	});

	it('writes ordinals', () => {
		expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
			'1st',
			'2nd',
			'3rd',
			'4th',
			'11th',
			'12th',
			'13th',
			'21st',
			'22nd',
			'23rd',
			'101st',
			'111th'
		]);
	});
});
