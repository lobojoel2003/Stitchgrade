// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
	/** Semantic version from package.json */
	const __APP_VERSION__: string;
	/** CI run number, or "local" */
	const __BUILD_NUMBER__: string;
	/** Short commit hash */
	const __COMMIT__: string;
	/** ISO timestamp of the build */
	const __BUILT_AT__: string;

	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
