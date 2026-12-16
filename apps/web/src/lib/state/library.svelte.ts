/**
 * The pattern library, kept in the browser (localStorage). Patterns are
 * deeply reactive: editing a field anywhere in the app updates the grid,
 * schematic and previews, and is saved a moment later.
 */
import {
	createPattern,
	harborPullover,
	mergePatterns,
	newId,
	normalizePattern,
	type Pattern
} from '@stitchgrade/engine';

const PATTERNS_KEY = 'stitchgrade:patterns:v1';
const SETTINGS_KEY = 'stitchgrade:settings:v1';

export interface Settings {
	/** shown on comments */
	name: string;
	syncUrl: string;
	syncToken: string;
	lastSync: string | null;
	/** show finished measurements under grid values */
	showFinished: boolean;
	/** the example has been offered once */
	seeded: boolean;
}

const DEFAULT_SETTINGS: Settings = {
	name: '',
	syncUrl: '',
	syncToken: '',
	lastSync: null,
	showFinished: true,
	seeded: false
};

function storage(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

/** A signature of a pattern's content, ignoring bookkeeping fields. */
export function contentSignature(p: Pattern): string {
	const { updatedAt: _u, rev: _r, ...rest } = $state.snapshot(p);
	return JSON.stringify(rest);
}

class Library {
	patterns = $state<Pattern[]>([]);
	settings = $state<Settings>({ ...DEFAULT_SETTINGS });
	ready = $state(false);
	saving = $state(false);
	lastSaved = $state<string | null>(null);
	storageError = $state<string | null>(null);

	#timer: ReturnType<typeof setTimeout> | null = null;

	/** Patterns that are not deleted, most recently changed first. */
	visible = $derived(
		this.patterns
			.filter((p) => !p.deletedAt)
			.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
	);

	load() {
		if (this.ready) return;
		const s = storage();
		try {
			const raw = s?.getItem(SETTINGS_KEY);
			if (raw) this.settings = { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
		} catch {
			/* ignore broken settings */
		}
		const loaded: Pattern[] = [];
		try {
			const raw = s?.getItem(PATTERNS_KEY);
			const list = raw ? (JSON.parse(raw) as unknown[]) : [];
			for (const item of Array.isArray(list) ? list : []) {
				try {
					loaded.push(normalizePattern(item));
				} catch {
					/* skip a broken entry rather than lose the library */
				}
			}
		} catch {
			this.storageError = 'Saved patterns could not be read.';
		}
		if (!loaded.length && !this.settings.seeded) {
			loaded.push(harborPullover(new Date()));
			this.settings.seeded = true;
		}
		this.patterns = loaded;
		this.ready = true;
		this.persistNow();
	}

	get(id: string): Pattern | undefined {
		return this.patterns.find((p) => p.id === id && !p.deletedAt);
	}

	/** Mark a pattern as changed and save soon. */
	touch(p: Pattern) {
		p.updatedAt = new Date().toISOString();
		p.rev += 1;
		this.persist();
	}

	add(p: Pattern): Pattern {
		this.patterns.push(p);
		this.persist();
		return this.patterns[this.patterns.length - 1]!;
	}

	createBlank(units: 'in' | 'cm' = 'in'): Pattern {
		return this.add(createPattern({ units, designer: this.settings.name }));
	}

	createExample(): Pattern {
		const p = harborPullover(new Date());
		p.id = newId('p_');
		p.title = this.patterns.some((x) => x.title === p.title && !x.deletedAt)
			? `${p.title} (copy)`
			: p.title;
		return this.add(p);
	}

	duplicate(id: string): Pattern | undefined {
		const src = this.get(id);
		if (!src) return undefined;
		const copy = normalizePattern($state.snapshot(src));
		const now = new Date().toISOString();
		copy.id = newId('p_');
		copy.title = `${src.title} (copy)`;
		copy.createdAt = now;
		copy.updatedAt = now;
		copy.rev = 0;
		return this.add(copy);
	}

	/** Soft delete so the deletion can sync; the pattern disappears from the library. */
	remove(id: string) {
		const p = this.patterns.find((x) => x.id === id);
		if (!p) return;
		p.deletedAt = new Date().toISOString();
		this.touch(p);
	}

	restore(id: string) {
		const p = this.patterns.find((x) => x.id === id);
		if (!p) return;
		p.deletedAt = null;
		this.touch(p);
	}

	/**
	 * Import a pattern file. If the pattern is already in the library, the two
	 * copies are merged (keeping everybody's comments).
	 */
	importJson(input: unknown): { pattern: Pattern; merged: boolean; newComments: number } {
		const incoming = normalizePattern(input);
		const existing = this.patterns.find((p) => p.id === incoming.id);
		if (existing) {
			const before = existing.comments.length;
			const merged = mergePatterns($state.snapshot(existing), incoming);
			merged.deletedAt = null;
			Object.assign(existing, merged);
			this.persist();
			return { pattern: existing, merged: true, newComments: merged.comments.length - before };
		}
		return { pattern: this.add(incoming), merged: false, newComments: incoming.comments.length };
	}

	/** Replace or add a pattern that came from sync. */
	upsert(p: Pattern) {
		const i = this.patterns.findIndex((x) => x.id === p.id);
		if (i === -1) this.patterns.push(p);
		else Object.assign(this.patterns[i]!, p);
		this.persist();
	}

	saveSettings() {
		try {
			storage()?.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
		} catch {
			/* settings are not critical */
		}
	}

	persist() {
		if (this.#timer) clearTimeout(this.#timer);
		this.saving = true;
		this.#timer = setTimeout(() => this.persistNow(), 350);
	}

	persistNow() {
		if (this.#timer) clearTimeout(this.#timer);
		this.#timer = null;
		try {
			storage()?.setItem(PATTERNS_KEY, JSON.stringify($state.snapshot(this.patterns)));
			this.saveSettings();
			this.lastSaved = new Date().toISOString();
			this.storageError = null;
		} catch (e) {
			this.storageError =
				e instanceof DOMException && e.name === 'QuotaExceededError'
					? 'Browser storage is full. Download your patterns to keep them safe.'
					: 'Could not save to browser storage.';
		} finally {
			this.saving = false;
		}
	}
}

export const library = new Library();
