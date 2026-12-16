/** Build metadata injected by Vite (see vite.config.ts). */
export const build = {
	version: __APP_VERSION__,
	number: __BUILD_NUMBER__,
	commit: __COMMIT__,
	builtAt: __BUILT_AT__,
	/** "1.0.0 (build 42 · 1a2b3c4)" */
	get label(): string {
		return `${this.version} (build ${this.number} · ${this.commit})`;
	}
};

export const REPO_URL = 'https://github.com/lobojoel2003/Stitchgrade';
