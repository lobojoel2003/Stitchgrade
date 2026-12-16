import { describe, expect, it } from 'vitest';
import { parseFraction } from './editor.svelte.ts';

describe('parseFraction', () => {
	it('reads the ways designers type measurements', () => {
		expect(parseFraction('14')).toBe(14);
		expect(parseFraction('14.5')).toBe(14.5);
		expect(parseFraction('36,5')).toBe(36.5);
		expect(parseFraction('14 1/2')).toBe(14.5);
		expect(parseFraction('-2 1/4')).toBe(-2.25);
		expect(parseFraction('3/4')).toBe(0.75);
		expect(parseFraction('14½')).toBe(14.5);
		expect(parseFraction('14 ¾ in')).toBe(14.75);
		expect(parseFraction('½')).toBe(0.5);
		expect(parseFraction('91 cm')).toBe(91);
		expect(parseFraction('')).toBeNull();
		expect(parseFraction('abc')).toBeNull();
	});
});
