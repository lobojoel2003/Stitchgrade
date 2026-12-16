#!/usr/bin/env node
/**
 * Print the CHANGELOG.md section for a version (default: the current one),
 * for use as GitHub release notes.
 *
 *   node scripts/release-notes.mjs [1.2.3]
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = (
	process.argv[2] ?? JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
).replace(/^v/, '');
const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
const lines = changelog.split('\n');
const start = lines.findIndex((l) => l.startsWith(`## [${version}]`));
if (start === -1) {
	console.error(`CHANGELOG.md has no section for ${version}`);
	process.exit(1);
}
let end = lines.findIndex(
	(l, i) => i > start && (l.startsWith('## [') || /^\[[^\]]+\]:\s/.test(l))
);
if (end === -1) end = lines.length;
console.log(
	lines
		.slice(start + 1, end)
		.join('\n')
		.trim()
);
