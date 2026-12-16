import type { FormatOptions, Units } from './model.js';
import { ordinal } from './shaping.js';

export { ordinal };

const QUARTERS = ['', '¼', '½', '¾'];
const EIGHTHS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'];

/** Trim a fixed-point string: 2.50 → 2.5, 3.00 → 3. */
export function trimNumber(n: number, decimals = 2): string {
	const s = n.toFixed(decimals);
	const t = s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
	return t === '-0' ? '0' : t;
}

/** A plain number: whole numbers as-is, others with up to 2 decimals. */
export function formatPlain(n: number): string {
	if (Number.isInteger(n)) return String(n);
	return trimNumber(n, 2);
}

/** A length without its unit: 14¼ (inches, quarter fractions) or 36.5 (cm). */
export function formatLengthNumber(
	n: number,
	units: Units,
	fractions: FormatOptions['fractions'] = 'quarter'
): string {
	if (units === 'cm' || fractions === 'decimal') return trimNumber(n, units === 'cm' ? 1 : 2);
	const parts = fractions === 'eighth' ? 8 : 4;
	const glyphs = fractions === 'eighth' ? EIGHTHS : QUARTERS;
	const sign = n < 0 ? '-' : '';
	const scaled = Math.round(Math.abs(n) * parts);
	const whole = Math.floor(scaled / parts);
	const frac = scaled % parts;
	if (frac === 0) return `${sign}${whole}`;
	return `${sign}${whole === 0 ? '' : whole}${glyphs[frac]}`;
}

export function formatLength(
	n: number,
	units: Units,
	fractions: FormatOptions['fractions'] = 'quarter'
): string {
	return `${formatLengthNumber(n, units, fractions)} ${units}`;
}

export function convertLength(n: number, from: Units, to: Units): number {
	if (from === to) return n;
	return from === 'in' ? n * 2.54 : n / 2.54;
}

/** A signed change in a measurement: "+0.8 in", "−1.2 cm", "±0 in". */
export function formatDelta(n: number, units: Units): string {
	const d = units === 'cm' ? 1 : 2;
	const t = trimNumber(Math.abs(n), d);
	if (t === '0') return `±0 ${units}`;
	return `${n > 0 ? '+' : '−'}${t} ${units}`;
}

export interface Grouping {
	groupSize: number;
	collapseEqual: boolean;
}

const BRACKETS: [string, string][] = [
	['(', ')'],
	['[', ']'],
	['{', '}'],
	['(', ')']
];

/**
 * Join per-size strings in the classic pattern style:
 * "96 (104, 112, 120)" or, with groupSize 4, "1 (2, 3, 4, 5) [6, 7, 8, 9]".
 */
export function joinSizes(parts: string[], g: Grouping): string {
	if (parts.length === 0) return '';
	if (parts.length === 1) return parts[0]!;
	if (g.collapseEqual && parts.every((p) => p === parts[0])) return parts[0]!;
	const [first, ...rest] = parts;
	const size = g.groupSize > 0 ? g.groupSize : rest.length;
	const groups: string[] = [];
	for (let i = 0; i < rest.length; i += size) {
		const [open, close] = BRACKETS[Math.floor(i / size) % BRACKETS.length]!;
		groups.push(`${open}${rest.slice(i, i + size).join(', ')}${close}`);
	}
	return `${first} ${groups.join(' ')}`;
}

/** "XS, S and M" */
export function listJoin(items: string[], conj = 'and'): string {
	if (items.length <= 1) return items.join('');
	return `${items.slice(0, -1).join(', ')} ${conj} ${items[items.length - 1]}`;
}

export function formatYardage(n: number, unit: 'yd' | 'm'): string {
	return `${Math.round(n).toLocaleString('en-US')} ${unit}`;
}
