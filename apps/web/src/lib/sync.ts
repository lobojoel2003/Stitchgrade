/**
 * Optional sync with a Stitchgrade sync server (see apps/sync-server).
 *
 * Protocol (JSON over HTTPS, bearer token):
 *   GET  {url}/v1/patterns            → [{ id, rev, updatedAt, deletedAt }]
 *   GET  {url}/v1/patterns/:id        → Pattern
 *   PUT  {url}/v1/patterns/:id        ← Pattern  (409 + current copy when the server is newer)
 */
import { mergePatterns, normalizePattern, type Pattern } from '@stitchgrade/engine';

export interface RemoteEntry {
	id: string;
	rev: number;
	updatedAt: string;
	deletedAt: string | null;
}

export interface SyncResult {
	pulled: number;
	pushed: number;
	merged: number;
}

export class SyncError extends Error {}

export interface SyncTarget {
	url: string;
	token: string;
	fetch?: typeof fetch;
}

function endpoint(t: SyncTarget, path: string) {
	return `${t.url.replace(/\/+$/, '')}/v1/patterns${path}`;
}

async function call(t: SyncTarget, path: string, init: RequestInit = {}): Promise<Response> {
	const f = t.fetch ?? fetch;
	let res: Response;
	try {
		res = await f(endpoint(t, path), {
			...init,
			headers: {
				Accept: 'application/json',
				...(init.body ? { 'Content-Type': 'application/json' } : {}),
				...(t.token ? { Authorization: `Bearer ${t.token}` } : {})
			}
		});
	} catch {
		throw new SyncError('Could not reach the sync server.');
	}
	if (res.status === 401 || res.status === 403)
		throw new SyncError('The sync server refused the token.');
	return res;
}

/**
 * Two-way sync: newer copies win, comments are merged, deletions travel as
 * tombstones. `local` is read but not modified; `apply` receives each
 * pattern that should replace or join the local copy.
 */
export async function syncPatterns(
	t: SyncTarget,
	local: Pattern[],
	apply: (p: Pattern) => void
): Promise<SyncResult> {
	const listRes = await call(t, '');
	if (!listRes.ok) throw new SyncError(`The sync server answered ${listRes.status}.`);
	const remote = (await listRes.json()) as RemoteEntry[];
	const remoteById = new Map(remote.map((r) => [r.id, r]));
	const result: SyncResult = { pulled: 0, pushed: 0, merged: 0 };

	const push = async (p: Pattern): Promise<void> => {
		const res = await call(t, `/${encodeURIComponent(p.id)}`, {
			method: 'PUT',
			body: JSON.stringify(p)
		});
		if (res.status === 409) {
			const theirs = normalizePattern(await res.json());
			// the merged copy is a new revision that supersedes both
			const merged = { ...mergePatterns(p, theirs), rev: Math.max(p.rev, theirs.rev) + 1 };
			apply(merged);
			result.merged++;
			const again = await call(t, `/${encodeURIComponent(p.id)}`, {
				method: 'PUT',
				body: JSON.stringify(merged)
			});
			if (!again.ok) throw new SyncError(`Could not save "${p.title}" (${again.status}).`);
			return;
		}
		if (!res.ok) throw new SyncError(`Could not save "${p.title}" (${res.status}).`);
		result.pushed++;
	};

	for (const p of local) {
		const r = remoteById.get(p.id);
		if (!r || p.rev > r.rev) await push(p);
		else if (r.rev > p.rev) {
			const res = await call(t, `/${encodeURIComponent(p.id)}`);
			if (!res.ok) throw new SyncError(`Could not fetch "${p.title}" (${res.status}).`);
			const theirs = normalizePattern(await res.json());
			const merged = mergePatterns(p, theirs);
			apply(merged);
			result.pulled++;
			if (merged.rev > theirs.rev) await push(merged);
		}
		remoteById.delete(p.id);
	}
	for (const r of remoteById.values()) {
		const res = await call(t, `/${encodeURIComponent(r.id)}`);
		if (!res.ok) continue;
		apply(normalizePattern(await res.json()));
		result.pulled++;
	}
	return result;
}
