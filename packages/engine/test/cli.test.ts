import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from '../src/cli.js';
import { harborPullover } from '../src/examples.js';
import { stringifyPattern } from '../src/normalize.js';
import { VERSION } from '../src/version.js';

let out = '';
let err = '';
let dir = '';
let file = '';

beforeEach(() => {
	out = '';
	err = '';
	vi.spyOn(process.stdout, 'write').mockImplementation((s) => {
		out += String(s);
		return true;
	});
	vi.spyOn(process.stderr, 'write').mockImplementation((s) => {
		err += String(s);
		return true;
	});
	vi.spyOn(process, 'exit').mockImplementation((code) => {
		throw new Error(`exit ${code}`);
	});
	dir = mkdtempSync(join(tmpdir(), 'stitchgrade-'));
	file = join(dir, 'harbor.stitchgrade.json');
	writeFileSync(file, stringifyPattern(harborPullover()));
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('cli', () => {
	it('prints help and version', () => {
		expect(main(['--version'])).toBe(0);
		expect(out.trim()).toBe(VERSION);
		out = '';
		expect(main(['--help'])).toBe(0);
		expect(out).toContain('Usage');
		expect(main([])).toBe(2);
	});

	it('checks a pattern and exits 1 on errors', () => {
		expect(main(['check', file])).toBe(1);
		expect(out).toContain('body_sts [S]: 190 breaks the 4-st repeat');
		expect(out).toContain('→ body_sts = 192 sts — Chest +0.4 in');
		expect(out).toContain('5 errors, 0 warnings in Harbor Pullover');
		out = '';
		expect(main(['check', file, '--json'])).toBe(1);
		expect((JSON.parse(out) as { counts: { errors: number } }).counts.errors).toBe(5);
	});

	it('passes a clean pattern', () => {
		const p = harborPullover();
		p.overrides = {
			v_body_sts: { s_s: 192, s_4x: 320 },
			v_sleeve_rows: { s_5x: 104 }
		};
		p.values.find((v) => v.key === 'neck_sts')!.formula = 'nope';
		writeFileSync(
			file,
			stringifyPattern({
				...p,
				values: p.values.filter(
					(v) =>
						v.key !== 'neck_sts' &&
						!v.formula.includes('neck_sts') &&
						!v.formula.includes('neck_dec_reps') &&
						!v.formula.includes('shoulder_each')
				)
			})
		);
		const code = main(['check', file]);
		expect(out).toContain('✓ Harbor Pullover');
		expect(code).toBe(0);
	});

	it('prints the grid, the pattern, yardage and a schematic', () => {
		expect(main(['grid', file])).toBe(0);
		expect(out).toMatch(/body_sts\s+172\s+190!/);
		expect(out).toMatch(/armhole_to_neck\s+4\s+4½/);
		out = '';
		expect(main(['grid', file, '--json'])).toBe(0);
		expect((JSON.parse(out) as Record<string, Record<string, number>>).body_sts!.M).toBe(212);
		out = '';
		expect(main(['render', file, '--size', 'm'])).toBe(0);
		expect(out).toContain('cast on 212 sts');
		out = '';
		expect(main(['render', file])).toBe(0);
		expect(out).toContain('172 (190, 212, 232, 252) [276, 296, 318, 340]');
		out = '';
		expect(main(['yardage', file])).toBe(0);
		expect(out).toMatch(/M\s+1449\s+1325\s+659\s+7/);
		out = '';
		expect(main(['yardage', file, '--json'])).toBe(0);
		expect(JSON.parse(out)).toHaveLength(9);
		const svg = join(dir, 'l.svg');
		expect(main(['schematic', file, '-s', 'L', '-o', svg])).toBe(0);
		expect(readFileSync(svg, 'utf8')).toContain('<title>Harbor Pullover — L</title>');
		out = '';
		expect(main(['schematic', file])).toBe(0);
		expect(out).toContain('Harbor Pullover — XS');
	});

	it('writes the example', () => {
		const target = join(dir, 'out.json');
		expect(main(['example', '-o', target])).toBe(0);
		expect((JSON.parse(readFileSync(target, 'utf8')) as { title: string }).title).toBe(
			'Harbor Pullover'
		);
		expect(main(['example'])).toBe(0);
		expect(out).toContain('"format": "stitchgrade"');
	});

	it('fails clearly on bad input', () => {
		expect(() => main(['check'])).toThrow('exit 2');
		expect(err).toContain('missing pattern file');
		expect(() => main(['check', join(dir, 'missing.json')])).toThrow('exit 2');
		expect(err).toContain('cannot read');
		writeFileSync(file, '{"title": 1}');
		expect(() => main(['check', file])).toThrow('exit 2');
		expect(err).toContain('no sizes or values');
		writeFileSync(file, stringifyPattern(harborPullover()));
		expect(() => main(['render', file, '--size', 'XXL'])).toThrow('exit 2');
		expect(err).toContain('unknown size "XXL"');
		expect(() => main(['frob', file])).toThrow('exit 2');
		expect(err).toContain('unknown command "frob"');
		expect(() => main(['check', '--bogus'])).toThrow('exit 2');
		writeFileSync(file, stringifyPattern({ ...harborPullover(), sizes: [] }));
		expect(() => main(['schematic', file])).toThrow('exit 2');
		expect(err).toContain('no sizes');
	});
});
