import { describe, expect, it } from 'vitest';
import { harborPullover, type Pattern } from '@stitchgrade/engine';
import { syncPatterns, SyncError } from './sync.ts';

/** A tiny in-memory sync server speaking the same protocol as apps/sync-server. */
function fakeServer(initial: Pattern[] = [], token = 't0k') {
	const store = new Map(initial.map((p) => [p.id, structuredClone(p)]));
	const f: typeof fetch = (input, init) => Promise.resolve(handle(input, init));
	const urlOf = (input: RequestInfo | URL) =>
		new URL(input instanceof Request ? input.url : input.toString());
	const handle = (input: RequestInfo | URL, init?: RequestInit): Response => {
		const url = urlOf(input);
		if ((init?.headers as Record<string, string>)?.Authorization !== `Bearer ${token}`)
			return new Response('no', { status: 401 });
		const id = decodeURIComponent(url.pathname.split('/')[3] ?? '');
		const method = init?.method ?? 'GET';
		if (!id && method === 'GET')
			return Response.json(
				[...store.values()].map((p) => ({
					id: p.id,
					rev: p.rev,
					updatedAt: p.updatedAt,
					deletedAt: p.deletedAt
				}))
			);
		if (method === 'GET') {
			const p = store.get(id);
			return p ? Response.json(p) : new Response('missing', { status: 404 });
		}
		const body = JSON.parse(init?.body as string) as Pattern;
		const cur = store.get(id);
		if (cur && cur.rev >= body.rev && JSON.stringify(cur) !== JSON.stringify(body))
			return Response.json(cur, { status: 409 });
		store.set(id, body);
		return Response.json({ ok: true });
	};
	return { store, f, urlOf };
}

describe('syncPatterns', () => {
	it('pushes new local patterns and pulls new remote ones', async () => {
		const local = harborPullover();
		const remote = { ...harborPullover(), id: 'p_remote', title: 'Remote' };
		const { store, f } = fakeServer([remote]);
		const applied: Pattern[] = [];
		const r = await syncPatterns(
			{ url: 'https://sync.test/', token: 't0k', fetch: f },
			[local],
			(p) => applied.push(p)
		);
		expect(r).toEqual({ pushed: 1, pulled: 1, merged: 0 });
		expect(store.has(local.id)).toBe(true);
		expect(applied.map((p) => p.title)).toEqual(['Remote']);
	});

	it('pulls newer remote copies and merges comments', async () => {
		const local = harborPullover();
		const remote = { ...harborPullover(), rev: 5, title: 'Renamed remotely' };
		remote.comments = [
			...remote.comments,
			{ ...remote.comments[0]!, id: 'c_remote', body: 'From the editor' }
		];
		const { f } = fakeServer([remote]);
		const applied: Pattern[] = [];
		const r = await syncPatterns(
			{ url: 'https://sync.test', token: 't0k', fetch: f },
			[local],
			(p) => applied.push(p)
		);
		expect(r.pulled).toBe(1);
		expect(applied[0]!.title).toBe('Renamed remotely');
		expect(applied[0]!.comments).toHaveLength(2);
	});

	it('merges when the server reports a conflict', async () => {
		const local = { ...harborPullover(), rev: 3, title: 'Local edit' };
		const server = {
			...harborPullover(),
			rev: 3,
			title: 'Server edit',
			updatedAt: '2025-01-01T00:00:00Z'
		};
		const { store, f, urlOf } = fakeServer([server]);
		// the server lists rev 2 so the client pushes, then the PUT conflicts
		const listing: typeof fetch = async (input, init) => {
			if (!init?.method && urlOf(input).pathname.endsWith('/patterns'))
				return Response.json([
					{ id: server.id, rev: 2, updatedAt: server.updatedAt, deletedAt: null }
				]);
			return f(input, init);
		};
		const applied: Pattern[] = [];
		const r = await syncPatterns(
			{ url: 'https://sync.test', token: 't0k', fetch: listing },
			[local],
			(p) => applied.push(p)
		);
		expect(r.merged).toBe(1);
		expect(store.get(server.id)!.title).toBe('Local edit');
	});

	it('reports authentication and network problems', async () => {
		const { f } = fakeServer();
		await expect(
			syncPatterns({ url: 'https://sync.test', token: 'wrong', fetch: f }, [], () => {})
		).rejects.toThrow('refused the token');
		const down: typeof fetch = () => Promise.reject(new TypeError('offline'));
		await expect(
			syncPatterns({ url: 'https://sync.test', token: '', fetch: down }, [], () => {})
		).rejects.toBeInstanceOf(SyncError);
		const broken: typeof fetch = () => Promise.resolve(new Response('x', { status: 500 }));
		await expect(
			syncPatterns({ url: 'https://sync.test', token: '', fetch: broken }, [], () => {})
		).rejects.toThrow('500');
	});
});
