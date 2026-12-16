#!/usr/bin/env node
/**
 * Collect release artifacts into ./release:
 *   stitchgrade-web-vX.Y.Z.zip           static web app (deploy anywhere)
 *   stitchgrade-engine-X.Y.Z.tgz         engine + `stitchgrade` CLI (npm install -g <file>)
 *   stitchgrade-sync-server-vX.Y.Z.zip   optional sync server
 *   harbor-pullover.stitchgrade.json     example pattern
 *   SHA256SUMS.txt
 * Expects `pnpm build` to have run. Build metadata comes from STITCHGRADE_BUILD and GITHUB_SHA.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'release');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const build = process.env.STITCHGRADE_BUILD ?? 'local';
const commit = (
	process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString()
).trim();

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const info = { name: 'Stitchgrade', version, build, commit, builtAt: new Date().toISOString() };
writeFileSync(join(root, 'apps/web/build/BUILD_INFO.json'), JSON.stringify(info, null, 2) + '\n');

const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });

run(
	'zip',
	['-qr', join(out, `stitchgrade-web-v${version}.zip`), '.'],
	join(root, 'apps/web/build')
);
run('pnpm', ['pack', '--pack-destination', out], join(root, 'packages/engine'));
for (const f of readdirSync(out))
	if (/^stitchgrade-engine-.*\.tgz$/.test(f) && f !== `stitchgrade-engine-${version}.tgz`)
		throw new Error(`unexpected engine package name ${f}`);
run(
	'zip',
	[
		'-q',
		join(out, `stitchgrade-sync-server-v${version}.zip`),
		'server.js',
		'package.json',
		'README.md',
		'Dockerfile'
	],
	join(root, 'apps/sync-server')
);
run('node', [
	join(root, 'packages/engine/dist/cli.js'),
	'example',
	'-o',
	join(out, 'harbor-pullover.stitchgrade.json')
]);
writeFileSync(join(out, 'BUILD_INFO.json'), JSON.stringify(info, null, 2) + '\n');

const sums = readdirSync(out)
	.filter((f) => f !== 'SHA256SUMS.txt')
	.sort()
	.map(
		(f) =>
			`${createHash('sha256')
				.update(readFileSync(join(out, f)))
				.digest('hex')}  ${f}`
	);
writeFileSync(join(out, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
console.log(
	`Packaged Stitchgrade ${version} (build ${build}, ${commit.slice(0, 7)}):\n${sums.join('\n')}`
);
