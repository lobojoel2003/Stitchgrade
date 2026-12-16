import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
	version: string;
};

function git(cmd: string): string {
	try {
		return execSync(`git ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] })
			.toString()
			.trim();
	} catch {
		return '';
	}
}

// Build metadata: CI sets STITCHGRADE_BUILD to the workflow run number.
const commit = (process.env.GITHUB_SHA ?? git('rev-parse HEAD')).slice(0, 7) || 'dev';
const build = process.env.STITCHGRADE_BUILD ?? 'local';
const builtAt = new Date().toISOString();
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({ strict: true }),
			router: { type: 'hash' },
			paths: { base },
			version: { name: `${pkg.version}+${build}.${commit}`, pollInterval: 0 }
		})
	],
	define: {
		__APP_VERSION__: JSON.stringify(pkg.version),
		__BUILD_NUMBER__: JSON.stringify(build),
		__COMMIT__: JSON.stringify(commit),
		__BUILT_AT__: JSON.stringify(builtAt)
	},
	test: {
		expect: { requireAssertions: true },
		include: ['src/**/*.{test,spec}.{js,ts}'],
		environment: 'node'
	}
});
