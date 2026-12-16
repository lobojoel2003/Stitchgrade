import { describe, expect, it } from 'vitest';
import {
	convertLength,
	formatDelta,
	formatLength,
	formatLengthNumber,
	formatPlain,
	formatYardage,
	joinSizes,
	listJoin,
	trimNumber
} from '../src/format.js';

describe('format', () => {
	it('prints inch fractions', () => {
		expect(formatLengthNumber(14.25, 'in')).toBe('14¼');
		expect(formatLengthNumber(14.5, 'in')).toBe('14½');
		expect(formatLengthNumber(14.74, 'in')).toBe('14¾');
		expect(formatLengthNumber(14.9, 'in')).toBe('15');
		expect(formatLengthNumber(0.5, 'in')).toBe('½');
		expect(formatLengthNumber(-1.25, 'in')).toBe('-1¼');
		expect(formatLengthNumber(3.125, 'in', 'eighth')).toBe('3⅛');
		expect(formatLengthNumber(3.375, 'in', 'eighth')).toBe('3⅜');
		expect(formatLengthNumber(3.333, 'in', 'decimal')).toBe('3.33');
		expect(formatLength(36.54, 'cm')).toBe('36.5 cm');
		expect(formatLength(36, 'cm')).toBe('36 cm');
	});

	it('trims numbers', () => {
		expect(trimNumber(2.5)).toBe('2.5');
		expect(trimNumber(3)).toBe('3');
		expect(trimNumber(-0.001)).toBe('0');
		expect(trimNumber(12, 0)).toBe('12');
		expect(formatPlain(7)).toBe('7');
		expect(formatPlain(7.125)).toBe('7.13');
	});

	it('converts and prints deltas', () => {
		expect(convertLength(1, 'in', 'cm')).toBeCloseTo(2.54);
		expect(convertLength(2.54, 'cm', 'in')).toBeCloseTo(1);
		expect(convertLength(5, 'cm', 'cm')).toBe(5);
		expect(formatDelta(0.4, 'in')).toBe('+0.4 in');
		expect(formatDelta(-1.27, 'cm')).toBe('−1.3 cm');
		expect(formatDelta(0.0001, 'in')).toBe('±0 in');
	});

	it('joins sizes the classic way', () => {
		const g = { groupSize: 0, collapseEqual: true };
		expect(joinSizes([], g)).toBe('');
		expect(joinSizes(['96'], g)).toBe('96');
		expect(joinSizes(['96', '104', '112', '120'], g)).toBe('96 (104, 112, 120)');
		expect(joinSizes(['8', '8', '8'], g)).toBe('8');
		expect(joinSizes(['8', '8', '8'], { ...g, collapseEqual: false })).toBe('8 (8, 8)');
		expect(joinSizes(['1', '2', '3', '4', '5', '6', '7', '8', '9'], { ...g, groupSize: 4 })).toBe(
			'1 (2, 3, 4, 5) [6, 7, 8, 9]'
		);
		expect(joinSizes(['1', '2', '3', '4', '5', '6', '7'], { ...g, groupSize: 2 })).toBe(
			'1 (2, 3) [4, 5] {6, 7}'
		);
	});

	it('lists and yardage', () => {
		expect(listJoin(['XS'])).toBe('XS');
		expect(listJoin(['XS', 'S'])).toBe('XS and S');
		expect(listJoin(['XS', 'S', 'M'])).toBe('XS, S and M');
		expect(formatYardage(1234.4, 'yd')).toBe('1,234 yd');
	});
});
