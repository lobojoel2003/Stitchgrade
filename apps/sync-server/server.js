#!/usr/bin/env node
// @ts-check
/**
 * Stitchgrade sync server — a tiny, dependency-free store for patterns.
 *
 *   STITCHGRADE_TOKEN=secret STITCHGRADE_DATA=./data node server.js
 *
 * Endpoints (JSON, bearer token):
 *   GET  /healthz
 *   GET  /v1/patterns          → [{ id, rev, updatedAt, deletedAt }]
 *   GET  /v1/patterns/:id      → pattern
 *   PUT  /v1/patterns/:id      ← pattern; 409 with the stored copy if it is newer
 */
import { createServer } from 'node:http';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { timingSafeEqual } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSION = '1.0.0';
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_BODY = 5 * 1024 * 1024;

/**
 * @typedef {{ id: string, rev: number, updatedAt: string, deletedAt?: string | null }} Stored
 * @typedef {{ token: string, dataDir: string, origin: string }} Options
 */

/** @param {string} a @param {string} b */
function sameToken(a, b) {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 */
function send(res, status, body) {
	const text = JSON.stringify(body);
	res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
	res.end(text);
}

/** @param {import('node:http').IncomingMessage} req @returns {Promise<string>} */
function readBody(req) {
	return new Promise((ok, fail) => {
		/** @type {Buffer[]} */
		const chunks = [];
		let size = 0;
		req.on('data', (/** @type {Buffer} */ c) => {
			size += c.length;
			if (size > MAX_BODY) {
				fail(Object.assign(new Error('Payload too large'), { status: 413 }));
				req.destroy();
			} else chunks.push(c);
		});
		req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
		req.on('error', fail);
	});
}

/** @param {Options} opts */
export function createSyncServer(opts) {
	const dir = resolve(opts.dataDir);
	const file = (/** @type {string} */ id) => join(dir, `${id}.json`);

	/** @param {string} id @returns {Promise<Stored | null>} */
	async function load(id) {
		try {
			return JSON.parse(await readFile(file(id), 'utf8'));
		} catch {
			return null;
		}
	}

	/** @param {Stored} p */
	async function save(p) {
		await mkdir(dir, { recursive: true });
		const tmp = `${file(p.id)}.${process.pid}.${Date.now()}.tmp`;
		await writeFile(tmp, JSON.stringify(p));
		await rename(tmp, file(p.id));
	}

	return createServer(async (req, res) => {
		res.setHeader('Access-Control-Allow-Origin', opts.origin);
		res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
		res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
		res.setHeader('Vary', 'Origin');
		if (req.method === 'OPTIONS') {
			res.writeHead(204).end();
			return;
		}
		const url = new URL(req.url ?? '/', 'http://localhost');
		if (url.pathname === '/healthz') return send(res, 200, { ok: true, version: VERSION });

		const auth = req.headers.authorization ?? '';
		if (opts.token && !sameToken(auth, `Bearer ${opts.token}`))
			return send(res, 401, { error: 'unauthorized' });

		try {
			const parts = url.pathname.split('/').filter(Boolean);
			if (parts[0] !== 'v1' || parts[1] !== 'patterns' || parts.length > 3)
				return send(res, 404, { error: 'not found' });

			if (parts.length === 2) {
				if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });
				await mkdir(dir, { recursive: true });
				const names = (await readdir(dir)).filter((n) => n.endsWith('.json'));
				const list = [];
				for (const n of names) {
					const p = await load(n.slice(0, -5));
					if (p)
						list.push({
							id: p.id,
							rev: p.rev,
							updatedAt: p.updatedAt,
							deletedAt: p.deletedAt ?? null
						});
				}
				return send(res, 200, list);
			}

			const id = decodeURIComponent(parts[2] ?? '');
			if (!ID.test(id)) return send(res, 400, { error: 'invalid id' });

			if (req.method === 'GET') {
				const p = await load(id);
				return p ? send(res, 200, p) : send(res, 404, { error: 'not found' });
			}
			if (req.method === 'PUT') {
				/** @type {Stored} */
				let body;
				try {
					body = JSON.parse(await readBody(req));
				} catch (e) {
					const status = /** @type {{status?: number}} */ (e).status;
					return send(res, status ?? 400, { error: status ? 'payload too large' : 'invalid JSON' });
				}
				if (!body || typeof body !== 'object' || body.id !== id || typeof body.rev !== 'number')
					return send(res, 400, { error: 'body must be a pattern with this id and a numeric rev' });
				const current = await load(id);
				if (current && current.rev >= body.rev && JSON.stringify(current) !== JSON.stringify(body))
					return send(res, 409, current);
				await save(body);
				return send(res, 200, { ok: true, rev: body.rev });
			}
			return send(res, 405, { error: 'method not allowed' });
		} catch (e) {
			console.error(e);
			return send(res, 500, { error: 'internal error' });
		}
	});
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
	const token = process.env.STITCHGRADE_TOKEN ?? '';
	if (!token && process.env.STITCHGRADE_INSECURE !== '1') {
		console.error(
			'Set STITCHGRADE_TOKEN (or STITCHGRADE_INSECURE=1 for a local, unprotected server).'
		);
		process.exit(1);
	}
	const port = Number(process.env.PORT ?? 8787);
	const server = createSyncServer({
		token,
		dataDir: process.env.STITCHGRADE_DATA ?? './data',
		origin: process.env.STITCHGRADE_ORIGIN ?? '*'
	});
	server.listen(port, () => console.log(`Stitchgrade sync ${VERSION} listening on :${port}`));
}
