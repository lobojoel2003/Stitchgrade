// @ts-check
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createSyncServer } from '../server.js';

/** @type {import('node:http').Server} */
let server;
let base = '';
const auth = { Authorization: 'Bearer s3cret', 'Content-Type': 'application/json' };

before(async () => {
	const dataDir = await mkdtemp(join(tmpdir(), 'sg-sync-'));
	server = createSyncServer({ token: 's3cret', dataDir, origin: 'https://app.example' });
	await new Promise((ok) => server.listen(0, () => ok(undefined)));
	const addr = server.address();
	base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
});

after(() => server.close());

const pattern = (rev = 1, title = 'Harbor') => ({
	id: 'p_harbor',
	rev,
	updatedAt: '2026-01-01T00:00:00Z',
	deletedAt: null,
	title
});

describe('sync server', () => {
	it('answers health checks without a token', async () => {
		const res = await fetch(`${base}/healthz`);
		assert.equal(res.status, 200);
		assert.equal((await res.json()).ok, true);
	});

	it('requires the token', async () => {
		assert.equal((await fetch(`${base}/v1/patterns`)).status, 401);
		assert.equal(
			(await fetch(`${base}/v1/patterns`, { headers: { Authorization: 'Bearer nope' } })).status,
			401
		);
	});

	it('handles CORS preflight', async () => {
		const res = await fetch(`${base}/v1/patterns`, { method: 'OPTIONS' });
		assert.equal(res.status, 204);
		assert.equal(res.headers.get('access-control-allow-origin'), 'https://app.example');
	});

	it('stores, lists and returns patterns', async () => {
		const put = await fetch(`${base}/v1/patterns/p_harbor`, {
			method: 'PUT',
			headers: auth,
			body: JSON.stringify(pattern())
		});
		assert.equal(put.status, 200);
		const list = await (await fetch(`${base}/v1/patterns`, { headers: auth })).json();
		assert.deepEqual(list, [
			{ id: 'p_harbor', rev: 1, updatedAt: '2026-01-01T00:00:00Z', deletedAt: null }
		]);
		const got = await (await fetch(`${base}/v1/patterns/p_harbor`, { headers: auth })).json();
		assert.equal(got.title, 'Harbor');
	});

	it('rejects stale writes with the newer copy', async () => {
		await fetch(`${base}/v1/patterns/p_harbor`, {
			method: 'PUT',
			headers: auth,
			body: JSON.stringify(pattern(3, 'v3'))
		});
		const stale = await fetch(`${base}/v1/patterns/p_harbor`, {
			method: 'PUT',
			headers: auth,
			body: JSON.stringify(pattern(2, 'v2'))
		});
		assert.equal(stale.status, 409);
		assert.equal((await stale.json()).title, 'v3');
		const same = await fetch(`${base}/v1/patterns/p_harbor`, {
			method: 'PUT',
			headers: auth,
			body: JSON.stringify(pattern(3, 'v3'))
		});
		assert.equal(same.status, 200);
	});

	it('validates input', async () => {
		const bad = (/** @type {string} */ path, /** @type {RequestInit} */ init) =>
			fetch(`${base}${path}`, { headers: auth, ...init }).then((r) => r.status);
		assert.equal(await bad('/v1/patterns/../etc', { method: 'GET' }), 404);
		assert.equal(await bad('/v1/patterns/bad%20id', { method: 'GET' }), 400);
		assert.equal(await bad('/v1/patterns/missing', { method: 'GET' }), 404);
		assert.equal(await bad('/v1/patterns/p_x', { method: 'PUT', body: '{nope' }), 400);
		assert.equal(
			await bad('/v1/patterns/p_x', { method: 'PUT', body: JSON.stringify(pattern()) }),
			400
		);
		assert.equal(await bad('/v1/patterns/p_x', { method: 'DELETE' }), 405);
		assert.equal(await bad('/v1/patterns', { method: 'PUT', body: '{}' }), 405);
		assert.equal(await bad('/v2/things', { method: 'GET' }), 404);
	});
});
