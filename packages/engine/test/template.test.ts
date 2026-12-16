import { describe, expect, it } from 'vitest';
import { harborPullover } from '../src/examples.js';
import { gradePattern } from '../src/grade.js';
import { segmentsToBlocks, runsText } from '../src/template/doc.js';
import {
	assertTemplate,
	parseTemplate,
	renderCombined,
	renderForSize,
	segmentsToText,
	sizeRefErrors,
	unknownRefs
} from '../src/template/template.js';
import { tiny } from './helpers.js';

const grade = () => {
	const p = tiny([
		{ key: 'cast_on', formula: 'bust * 5' },
		{ key: 'len', formula: 'bust / 2.4', kind: 'length' },
		{ key: 'same', formula: '8' },
		{ key: 'bad', formula: 'bust * 5', repeat: { multiple: 16, plus: 0 } }
	]);
	return gradePattern(p);
};
const combined = (src: string) => segmentsToText(renderCombined(src, grade()));
const single = (src: string, size = 's_m') => segmentsToText(renderForSize(src, grade(), size));

describe('template parsing', () => {
	it('parses text, placeholders, filters and blocks', () => {
		const t = parseTemplate('Cast on {cast_on | int} sts.{#sizes S}x{:else}y{/sizes}{! note }');
		expect(t.errors).toEqual([]);
		expect(t.nodes.map((n) => n.type)).toEqual(['text', 'expr', 'text', 'block']);
		expect([...t.refs]).toEqual(['cast_on']);
	});

	it('reports problems with line and column, without throwing', () => {
		const t = parseTemplate(
			'Line one\nCast on {cast_on | wat} and {1 +} {} {#loop}{/if}{:else} }{#if x}'
		);
		const msgs = t.errors.map((e) => e.message);
		expect(msgs).toEqual(
			expect.arrayContaining([
				expect.stringMatching(/Unknown filter "wat"/),
				expect.stringMatching(/\{1 \+\}: The formula ended unexpectedly/),
				'Empty placeholder',
				'Unknown block "#loop" (use #sizes or #if)',
				'"{/if}" has no opening block',
				'"{:else}" outside a block',
				'Unmatched "}" (write "}}" for a literal brace)',
				'"{#if}" is never closed'
			])
		);
		expect(t.errors[0]!.line).toBe(2);
		expect(t.errors[0]!.column).toBe(9);
		expect(() => assertTemplate('{oops')).toThrow(/Unclosed "\{".*line 1, column 1/);
		expect(assertTemplate('fine {x}').errors).toEqual([]);
	});

	it('catches block mistakes', () => {
		const msgs = parseTemplate(
			'{#sizes}{/sizes}{#if 1 +}{/if}{#if 1}{:else}{:else}{/sizes}{/if}'
		).errors.map((e) => e.message);
		expect(msgs).toEqual(
			expect.arrayContaining([
				'#sizes needs at least one size, e.g. {#sizes S, M}',
				expect.stringMatching(/^#if: /),
				'Only one "{:else}" per block',
				'"{/sizes}" closes "{#if}" — expected "{/if}"'
			])
		);
	});

	it('supports literal braces and the || operator inside placeholders', () => {
		expect(combined('{{x}} {0 || 1}')).toBe('{x} 1');
	});
});

describe('template rendering', () => {
	it('renders every size in parentheses, collapsing equal values', () => {
		expect(combined('Cast on {cast_on} sts, then {same}.')).toBe(
			'Cast on 180 (200, 220) sts, then 8.'
		);
	});

	it('formats lengths with units, and filters', () => {
		expect(combined('{len}')).toBe('15 (16¾, 18¼) in');
		expect(combined('{len | num}')).toBe('15 (16¾, 18¼)');
		expect(combined('{len | cm}')).toBe('38.1 (42.3, 46.6) cm');
		expect(combined('{len | in}')).toBe('15 (16¾, 18¼) in');
		expect(combined('{bust}')).toBe('36 (40, 44) in');
		expect(combined('{bust | plain}')).toBe('36 (40, 44)');
		expect(combined('{cast_on / 7 | fixed:1}')).toBe('25.7 (28.6, 31.4)');
		expect(combined('{cast_on / 7 | fixed}')).toBe('25.7 (28.6, 31.4)');
		expect(combined('{cast_on / 7 | int}')).toBe('26 (29, 31)');
		expect(combined('{size_index + 1 | ord}')).toBe('1st (2nd, 3rd)');
		expect(combined('{0 - same | abs}')).toBe('8');
		expect(combined('{cast_on / 7}')).toBe('25.71 (28.57, 31.43)');
		expect(combined('{size}')).toBe('S (M, L)');
	});

	it('mixes units when filters differ per size', () => {
		expect(combined('{size_index > 0 ? 1 : 2}')).toBe('2 (1, 1)');
	});

	it('renders one size at a time', () => {
		expect(single('Cast on {cast_on} sts for size {size}.')).toBe('Cast on 200 sts for size M.');
		expect(single('{len}', 's_l')).toBe('18¼ in');
		expect(segmentsToText(renderForSize('x', grade(), 'nope'))).toBe('');
	});

	it('handles #sizes and #if blocks', () => {
		const src = '{#sizes M, L}Work short rows.{:else}Skip.{/sizes}';
		expect(combined(src)).toBe('Sizes M and L only: Work short rows.Size S only: Skip.');
		expect(single(src, 's_s')).toBe('Skip.');
		expect(single(src, 's_l')).toBe('Work short rows.');
		expect(combined('{#sizes S..L}All of them.{/sizes}')).toBe('All of them.');
		expect(combined('{#sizes L..M}x {cast_on}{/sizes}')).toBe('Sizes M and L only: x 200 (220)');
		expect(combined('{#if bust > 100}never{/if}')).toBe('');
		expect(combined('{#if missing > 1}never{/if}')).toBe('');
		expect(combined('\n## {#if bust > 38}Big{/if}')).toBe('\n## Sizes M and L only: Big');
		expect(combined('{#if bust > 38}\n- Bullet {cast_on}{/if}')).toBe(
			'\n- Sizes M and L only: Bullet 200 (220)'
		);
		expect(combined('{#if bust > 38}{cast_on} sts{/if}')).toBe('Sizes M and L only: 200 (220) sts');
		expect(combined('{#if bust > 38}   {/if}')).toBe('   ');
	});

	it('marks flagged and broken values', () => {
		const segs = renderCombined('{bad} {cast_on} {nope} {bad + 1}', grade());
		const values = segs.filter((s) => s.type === 'value');
		expect(values.map((v) => v.flagged)).toEqual([true, false, true, true]);
		expect(values[2]!.error).toBe('Unknown name "nope"');
		expect(values[2]!.text).toBe('?');
		expect(values[0]!.valueId).toBe('v_bad');
		expect(values[3]!.valueId).toBeNull();
		const broken = renderCombined('{1 +}', grade()).find((s) => s.type === 'value')!;
		expect(broken.flagged).toBe(true);
	});

	it('finds unknown names and bad size references', () => {
		const g = grade();
		expect(unknownRefs(parseTemplate('{cast_on} {nope} {#if other}{/if}'), g)).toEqual([
			'nope',
			'other'
		]);
		expect(
			sizeRefErrors(
				parseTemplate('{#sizes S, XXL}{#sizes S..Q}{/sizes}{:else}{#sizes M}{/sizes}{/sizes}'),
				g.pattern
			)
		).toEqual(['Unknown size "XXL"', 'Unknown size in "S..Q"']);
		const empty = gradePattern({ ...g.pattern, sizes: [] });
		expect(unknownRefs(parseTemplate('{x}'), empty)).toEqual([]);
	});

	it('renders the example for every size without errors', () => {
		const g = gradePattern(harborPullover());
		const parsed = assertTemplate(g.pattern.text);
		expect(unknownRefs(parsed, g)).toEqual([]);
		const text = segmentsToText(renderCombined(parsed, g));
		expect(text).toContain('cast on 172 (190, 212, 232, 252) [276, 296, 318, 340] sts');
		expect(text).toContain('Sizes 3X, 4X and 5X only: Work 4 short rows');
		expect(text).not.toContain('?');
		for (const s of g.sizes) {
			const one = segmentsToText(renderForSize(parsed, g, s.id));
			expect(one).not.toMatch(/[?()[\]]\s*\d/);
		}
	});
});

describe('document blocks', () => {
	it('turns text into headings, paragraphs and lists', () => {
		const blocks = segmentsToBlocks(
			renderCombined(
				'# Body\nCast on {cast_on} sts.\nKnit **every** round.\n\n- one\n2. two\n### Small',
				grade()
			)
		);
		expect(blocks.map((b) => b.type)).toEqual(['h1', 'p', 'li', 'ol', 'h3']);
		expect(runsText(blocks[1]!.lines[0]!)).toBe('Cast on 180 (200, 220) sts.');
		expect(blocks[1]!.lines).toHaveLength(2);
		const bold = blocks[1]!.lines[1]!;
		expect(bold.map((r) => [r.text, r.bold])).toEqual([
			['Knit ', false],
			['every', true],
			[' round.', false]
		]);
		expect(blocks[3]!.marker).toBe('2.');
		const value = blocks[1]!.lines[0]!.find((r) => r.value);
		expect(value?.value?.src).toBe('cast_on');
	});

	it('keeps values bold inside bold text', () => {
		const blocks = segmentsToBlocks(renderCombined('**Cast on {cast_on}** sts', grade()));
		expect(blocks[0]!.lines[0]!.map((r) => r.bold)).toEqual([true, true, false]);
	});

	it('drops list markers across runs', () => {
		const blocks = segmentsToBlocks(renderCombined('- {cast_on} sts', grade()));
		expect(blocks[0]!.type).toBe('li');
		expect(runsText(blocks[0]!.lines[0]!)).toBe('180 (200, 220) sts');
	});
});
