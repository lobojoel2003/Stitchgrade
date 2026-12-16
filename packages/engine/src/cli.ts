#!/usr/bin/env node
/**
 * stitchgrade — command-line companion to the Stitchgrade app.
 * Check a pattern in CI, print it in classic parentheses style or for one
 * size, draw a schematic, or estimate yardage.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { buildDocument, documentToText } from './document.js';
import { harborPullover } from './examples.js';
import { formatDelta, formatLengthNumber, formatPlain } from './format.js';
import { flaggedCells, gradePattern } from './grade.js';
import type { GradeResult } from './grade.js';
import type { Pattern } from './model.js';
import { parsePatternJson, stringifyPattern } from './normalize.js';
import { buildSchematic, schematicSvg } from './schematic.js';
import { VERSION } from './version.js';
import { estimateYardage } from './yardage.js';

const HELP = `stitchgrade ${VERSION} — grade a knitting pattern across every size

Usage
  stitchgrade <command> [pattern.stitchgrade.json] [options]

Commands
  check      List cells that break a repeat or need an impossible shaping rate.
             Exits with status 1 when there are errors (handy in CI).
  grid       Print every graded value for every size.
  render     Print the pattern: all sizes in parentheses, or one size with --size.
  schematic  Write an SVG schematic for --size (to --out, or stdout).
  yardage    Estimate yarn per size from the swatch.
  example    Print the example pattern (Harbor Pullover) as JSON.

Options
  -s, --size <label>   Size to render or draw (label or id)
  -o, --out <file>     Write output to a file instead of stdout
      --json           Machine-readable output (check, grid, yardage)
  -h, --help           Show this help
  -v, --version        Show the version
`;

function fail(msg: string, code = 2): never {
	process.stderr.write(`stitchgrade: ${msg}\n`);
	process.exit(code);
}

function load(file: string | undefined): Pattern {
	if (!file) fail('missing pattern file (try `stitchgrade example > harbor.stitchgrade.json`)');
	let text: string;
	try {
		text = file === '-' ? readFileSync(0, 'utf8') : readFileSync(file, 'utf8');
	} catch {
		fail(`cannot read ${file}`);
	}
	try {
		return parsePatternJson(text);
	} catch (e) {
		fail(`${file}: ${(e as Error).message}`);
	}
}

function findSize(g: GradeResult, label: string | undefined) {
	if (!label) return null;
	const lower = label.toLowerCase();
	const s = g.sizes.find((x) => x.label.toLowerCase() === lower || x.id === label);
	if (!s) fail(`unknown size "${label}" (sizes: ${g.sizes.map((x) => x.label).join(', ')})`);
	return s;
}

function table(rows: string[][]): string {
	const widths = rows[0]!.map((_, i) => Math.max(...rows.map((r) => (r[i] ?? '').length)));
	return rows
		.map((r) =>
			r.map((c, i) => (i === 0 ? c.padEnd(widths[i]!) : c.padStart(widths[i]!))).join('  ')
		)
		.join('\n');
}

function emit(out: string | undefined, text: string) {
	if (out) writeFileSync(out, text);
	else process.stdout.write(text.endsWith('\n') ? text : text + '\n');
}

export function main(argv: string[]): number {
	let parsed;
	try {
		parsed = parseArgs({
			args: argv,
			allowPositionals: true,
			options: {
				size: { type: 'string', short: 's' },
				out: { type: 'string', short: 'o' },
				json: { type: 'boolean' },
				help: { type: 'boolean', short: 'h' },
				version: { type: 'boolean', short: 'v' }
			}
		});
	} catch (e) {
		fail((e as Error).message);
	}
	const { values: opts, positionals } = parsed;
	if (opts.version) {
		process.stdout.write(`${VERSION}\n`);
		return 0;
	}
	const [command, file] = positionals;
	if (opts.help || !command) {
		process.stdout.write(HELP);
		return command || opts.help ? 0 : 2;
	}

	if (command === 'example') {
		emit(opts.out, stringifyPattern(harborPullover()));
		return 0;
	}

	const pattern = load(file);
	const g = gradePattern(pattern);
	const units = pattern.units;

	switch (command) {
		case 'check': {
			const cells = flaggedCells(g);
			if (opts.json) {
				emit(opts.out, JSON.stringify({ counts: g.counts, problems: g.problems, cells }, null, 2));
			} else {
				const lines: string[] = [];
				for (const p of g.problems) lines.push(`${p.severity.toUpperCase()}  ${p.message}`);
				for (const c of cells) {
					const size = g.sizes.find((s) => s.id === c.sizeId)!.label;
					for (const i of c.issues) {
						lines.push(`${i.severity.toUpperCase()}  ${c.key} [${size}]: ${i.message}`);
						for (const s of i.suggestions) {
							const moves =
								s.finishedDelta !== null
									? ` — ${s.finishedLabel} ${formatDelta(s.finishedDelta, units)}`
									: '';
							lines.push(
								`         → ${s.key} = ${s.label}${moves}${s.detail ? ` (${s.detail})` : ''}`
							);
						}
					}
				}
				const { errors, warnings } = g.counts;
				lines.push(
					errors || warnings
						? `\n${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'} in ${pattern.title}`
						: `✓ ${pattern.title}: every value fits its repeat and shaping for all ${g.sizes.length} sizes`
				);
				emit(opts.out, lines.join('\n'));
			}
			return g.counts.errors > 0 ? 1 : 0;
		}
		case 'grid': {
			if (opts.json) {
				const data = Object.fromEntries(
					pattern.values.map((v) => [
						v.key,
						Object.fromEntries(g.sizes.map((s) => [s.label, g.cells[v.id]![s.id]!.value]))
					])
				);
				emit(opts.out, JSON.stringify(data, null, 2));
				return 0;
			}
			const rows = [['', ...g.sizes.map((s) => s.label)]];
			for (const v of pattern.values) {
				rows.push([
					v.key,
					...g.sizes.map((s) => {
						const c = g.cells[v.id]![s.id]!;
						if (c.value === null) return 'ERR';
						const n =
							v.kind === 'length' ? formatLengthNumber(c.value, units) : formatPlain(c.value);
						return n + (c.issues.length ? '!' : '');
					})
				]);
			}
			emit(opts.out, table(rows));
			return 0;
		}
		case 'render': {
			const size = findSize(g, opts.size);
			emit(opts.out, documentToText(buildDocument(g, size?.id ?? null)));
			return 0;
		}
		case 'schematic': {
			const size = findSize(g, opts.size) ?? g.sizes[0];
			if (!size) fail('the pattern has no sizes');
			const drawing = buildSchematic(g, size.id);
			emit(
				opts.out,
				schematicSvg(drawing, { background: '#fffdf8', title: `${pattern.title} — ${size.label}` })
			);
			return 0;
		}
		case 'yardage': {
			const est = estimateYardage(g);
			if (opts.json) {
				emit(opts.out, JSON.stringify(est, null, 2));
				return 0;
			}
			const rows = [['size', 'yards', 'meters', 'grams', 'skeins']];
			for (const e of est) {
				rows.push([
					g.sizes.find((s) => s.id === e.sizeId)!.label,
					String(Math.round(e.yards)),
					String(Math.round(e.meters)),
					String(Math.round(e.grams)),
					String(e.skeins)
				]);
			}
			emit(opts.out, table(rows));
			return 0;
		}
		default:
			fail(`unknown command "${command}"\n\n${HELP}`);
	}
}

const invoked = process.argv[1] ?? '';
if (/(?:^|[\\/])(?:cli\.js|stitchgrade)$/.test(invoked)) {
	process.exitCode = main(process.argv.slice(2));
}
