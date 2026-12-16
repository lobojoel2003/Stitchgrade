import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['test/**/*.test.ts'],
		coverage: {
			provider: 'v8',
			include: ['src/**/*.ts'],
			exclude: ['src/cli.ts', 'src/version.ts'],
			reporter: ['text', 'json-summary', 'lcov'],
			thresholds: { lines: 90, functions: 90, branches: 80, statements: 90 }
		}
	}
});
