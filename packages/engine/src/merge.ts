/**
 * Merging two copies of the same pattern (for sync, or for importing a file
 * that a tech editor commented on). The newer copy wins for content; comment
 * threads are combined so nobody's notes are lost.
 */
import type { Comment, Pattern } from './model.js';

const time = (s: string | null | undefined) => {
	const t = s ? Date.parse(s) : NaN;
	return Number.isNaN(t) ? 0 : t;
};

/** Which copy is newer: by revision first, then by timestamp. */
export function newer(a: Pattern, b: Pattern): Pattern {
	if (a.rev !== b.rev) return a.rev > b.rev ? a : b;
	return time(b.updatedAt) > time(a.updatedAt) ? b : a;
}

export function mergeComments(a: Comment[], b: Comment[]): Comment[] {
	const byId = new Map<string, Comment>();
	for (const c of [...a, ...b]) {
		const prev = byId.get(c.id);
		if (!prev || time(c.updatedAt) > time(prev.updatedAt)) byId.set(c.id, c);
	}
	return [...byId.values()].sort((x, y) => time(x.createdAt) - time(y.createdAt));
}

/**
 * Merge two copies of a pattern. Returns a new object; inputs are untouched.
 * `rev` moves past both copies when the merge produced something new.
 */
export function mergePatterns(a: Pattern, b: Pattern): Pattern {
	if (a.id !== b.id) throw new Error('Cannot merge two different patterns');
	const winner = newer(a, b);
	const comments = mergeComments(a.comments, b.comments);
	const commentsChanged = JSON.stringify(comments) !== JSON.stringify(winner.comments);
	return {
		...structuredClone(winner),
		comments: structuredClone(comments),
		rev: commentsChanged ? Math.max(a.rev, b.rev) + 1 : winner.rev
	};
}
