import { describe, expect, it } from 'vitest';
import {
	bareRef,
	collectRefs,
	evaluateExpression,
	ExpressionError,
	parseExpression,
	refRoot,
	round,
	roundToRepeat
} from '../src/expr/expression.js';

const scope =
	(vars: Record<string, number>) =>
	(name: string): number | undefined =>
		vars[name];
const ev = (src: string, vars: Record<string, number> = {}, sizeIndex = 0) =>
	evaluateExpression(src, { scope: scope(vars), sizeIndex });

describe('expressions', () => {
	it('follows arithmetic precedence', () => {
		expect(ev('1 + 2 * 3')).toBe(7);
		expect(ev('(1 + 2) * 3')).toBe(9);
		expect(ev('2 ^ 3 ^ 2')).toBe(512);
		expect(ev('-2 ^ 2')).toBe(-4);
		expect(ev('10 % 4')).toBe(2);
		expect(ev('.5 + 1.25e1')).toBe(13);
		expect(ev('+3')).toBe(3);
	});

	it('resolves names, including dotted ones', () => {
		expect(ev('(bust + ease) * sts_per_in', { bust: 36, ease: 4, sts_per_in: 5 })).toBe(200);
		expect(ev('sleeve.every * 2', { 'sleeve.every': 6 })).toBe(12);
	});

	it('supports comparisons, logic and the ternary operator', () => {
		expect(ev('3 > 2 && 2 >= 2')).toBe(1);
		expect(ev('1 == 1.0000000001')).toBe(1);
		expect(ev('1 != 2 || 0')).toBe(1);
		expect(ev('2 < 1')).toBe(0);
		expect(ev('2 <= 1')).toBe(0);
		expect(ev('!0')).toBe(1);
		expect(ev('x > 50 ? 2 : 1', { x: 54 })).toBe(2);
		expect(ev('x > 50 ? 2 : x > 40 ? 1 : 0', { x: 44 })).toBe(1);
		expect(ev('if(x > 50, 2, 1)', { x: 10 })).toBe(1);
		expect(ev('if(1, 2, 3)')).toBe(2);
	});

	it('has knitting-friendly rounding functions', () => {
		expect(ev('round(2.5)')).toBe(3);
		expect(ev('round(-2.5)')).toBe(-3);
		expect(ev('round(17, 4)')).toBe(16);
		expect(ev('floor(7.9)')).toBe(7);
		expect(ev('ceil(7.1)')).toBe(8);
		expect(ev('ceil(17, 4)')).toBe(20);
		expect(ev('floor(17, 4)')).toBe(16);
		expect(ev('roundTo(187, 8)')).toBe(184);
		expect(ev('roundTo(189, 8, 2)')).toBe(186);
		expect(ev('roundUpTo(185, 8)')).toBe(192);
		expect(ev('roundDownTo(191, 8)')).toBe(184);
		expect(ev('even(7.2)')).toBe(8);
		expect(ev('even(6.6)')).toBe(6);
		expect(ev('even(7)')).toBe(8);
		expect(ev('odd(8)')).toBe(9);
		expect(ev('odd(7.4)')).toBe(7);
		expect(ev('odd(6.2)')).toBe(7);
		expect(ev('odd(5.8)')).toBe(5);
		expect(ev('min(3, 1, 2) + max(3, 9)')).toBe(10);
		expect(ev('abs(-4) + sqrt(9)')).toBe(7);
		expect(ev('clamp(12, 0, 10)')).toBe(10);
	});

	it('pick() chooses a value per size', () => {
		expect(ev('pick(1, 2, 3)', {}, 0)).toBe(1);
		expect(ev('pick(1, 2, 3)', {}, 2)).toBe(3);
		expect(ev('pick(1, 2, 3)', {}, 8)).toBe(3);
		expect(() => ev('pick()')).toThrow(/at least one/);
	});

	it('tolerates floating point noise when rounding', () => {
		expect(round(0.1 * 25)).toBe(3);
		expect(round(2.4999999)).toBe(2);
		expect(roundToRepeat(10, 0)).toBe(10);
		expect(roundToRepeat(13, 4, 0, 'up')).toBe(16);
		expect(roundToRepeat(13, 4, 0, 'down')).toBe(12);
	});

	it('reports helpful errors with positions', () => {
		const err = (src: string, vars: Record<string, number> = {}) => {
			try {
				ev(src, vars);
			} catch (e) {
				expect(e).toBeInstanceOf(ExpressionError);
				return e as ExpressionError;
			}
			throw new Error('expected an error');
		};
		expect(err('').message).toBe('Empty formula');
		expect(err('1 +').message).toMatch(/ended unexpectedly/);
		expect(err('(1 + 2').message).toMatch(/Expected "\)"/);
		expect(err('1 2').message).toBe('Unexpected input');
		expect(err('1 $ 2').message).toBe('Unexpected character "$"');
		expect(err('nope + 1').message).toBe('Unknown name "nope"');
		expect(err('nope + 1').start).toBe(0);
		expect(err('bust', { bust: Number.NaN }).message).toMatch(/no value for this size/);
		expect(err('frob(1)').message).toBe('Unknown function "frob"');
		expect(err('round()').message).toBe('round() takes 1–2 arguments');
		expect(err('abs(1, 2)').message).toBe('abs() takes 1 argument');
		expect(err('1 / 0').message).toBe('Division by zero');
		expect(err('sqrt(-1)').message).toBe('The result is not a number');
		expect(err(')').message).toBe('Unexpected ")"');
		expect(err('1 ? 2').message).toMatch(/Expected ":"/);
	});

	it('collects references and helpers', () => {
		const refs = collectRefs(parseExpression('a + max(b, c.d) - (e ? f : -g) + 2'));
		expect([...refs].sort()).toEqual(['a', 'b', 'c.d', 'e', 'f', 'g']);
		expect(refRoot('sleeve.every')).toBe('sleeve');
		expect(refRoot('sleeve')).toBe('sleeve');
		expect(bareRef(' body_sts ')).toBe('body_sts');
		expect(bareRef('body_sts + 1')).toBeNull();
		expect(bareRef('(')).toBeNull();
	});

	it('memoises parsed expressions', () => {
		expect(parseExpression('a + 1')).toBe(parseExpression('a + 1'));
	});
});
