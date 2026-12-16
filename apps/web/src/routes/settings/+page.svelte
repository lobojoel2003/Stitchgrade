<script lang="ts">
	import { stringifyPattern } from '@stitchgrade/engine';
	import Icon from '#lib/components/Icon.svelte';
	import { build, REPO_URL } from '#lib/build.ts';
	import { download, pickTextFile } from '#lib/download.ts';
	import { library } from '#lib/state/library.svelte.ts';
	import { syncPatterns, SyncError } from '#lib/sync.ts';
	import { formatDateTime } from '#lib/time.ts';
	import { toasts } from '#lib/toast.svelte.ts';

	let syncing = $state(false);
	let syncStatus = $state<string | null>(null);

	function save() {
		library.saveSettings();
	}

	async function syncNow() {
		if (!library.settings.syncUrl.trim()) return;
		syncing = true;
		syncStatus = null;
		try {
			const r = await syncPatterns(
				{ url: library.settings.syncUrl.trim(), token: library.settings.syncToken.trim() },
				$state.snapshot(library.patterns),
				(p) => library.upsert(p)
			);
			library.settings.lastSync = new Date().toISOString();
			save();
			syncStatus = `Sent ${r.pushed}, received ${r.pulled}${r.merged ? `, merged ${r.merged}` : ''}.`;
			toasts.show('Sync complete', 'ok');
		} catch (e) {
			syncStatus = e instanceof SyncError ? e.message : `Sync failed: ${(e as Error).message}`;
			toasts.show(syncStatus, 'error');
		} finally {
			syncing = false;
		}
	}

	async function backupAll() {
		const { zipSync, strToU8 } = await import('fflate');
		const files: Record<string, Uint8Array> = {};
		for (const p of library.visible) {
			files[`${p.title.replace(/[^\w.-]+/g, '-')}-${p.id}.stitchgrade.json`] = strToU8(
				stringifyPattern($state.snapshot(p))
			);
		}
		const zip = zipSync(files);
		download(`stitchgrade-backup-${new Date().toISOString().slice(0, 10)}.zip`, new Blob([zip]));
	}

	async function restore() {
		const file = await pickTextFile();
		if (!file) return;
		try {
			const { pattern, merged } = library.importJson(JSON.parse(file.text));
			toasts.show(`${merged ? 'Merged' : 'Imported'} “${pattern.title}”`, 'ok');
		} catch (e) {
			toasts.show(`Could not import: ${(e as Error).message}`, 'error');
		}
	}
</script>

<svelte:head>
	<title>Settings · Stitchgrade</title>
</svelte:head>

<div class="settings">
	<h1>Settings</h1>

	<section class="card block">
		<h2 class="section-title">You</h2>
		<label class="field">
			<span>Your name <span class="hint">shown on the comments you leave</span></span>
			<input
				bind:value={library.settings.name}
				onchange={save}
				placeholder="e.g. Sam (tech editor)"
				data-testid="settings-name"
			/>
		</label>
	</section>

	<section class="card block">
		<h2 class="section-title"><Icon name="sync" /> Sync <span class="badge">optional</span></h2>
		<p class="small muted">
			Patterns are saved in this browser. To share them between computers or with a tech editor,
			point Stitchgrade at a sync server — the small one in <code>apps/sync-server</code> runs anywhere
			Node does.
		</p>
		<div class="grid-2">
			<label class="field">
				<span>Server URL</span>
				<input
					bind:value={library.settings.syncUrl}
					onchange={save}
					placeholder="https://sync.example.com"
					inputmode="url"
				/>
			</label>
			<label class="field">
				<span>Access token</span>
				<input
					type="password"
					bind:value={library.settings.syncToken}
					onchange={save}
					autocomplete="off"
				/>
			</label>
		</div>
		<div class="row">
			<button
				type="button"
				class="btn primary"
				disabled={syncing || !library.settings.syncUrl.trim()}
				onclick={syncNow}
			>
				<Icon name="sync" />
				{syncing ? 'Syncing…' : 'Sync now'}
			</button>
			{#if syncStatus}<span class="small">{syncStatus}</span>{/if}
			{#if library.settings.lastSync}
				<span class="small muted">Last synced {formatDateTime(library.settings.lastSync)}</span>
			{/if}
		</div>
	</section>

	<section class="card block">
		<h2 class="section-title">Your data</h2>
		<p class="small muted">
			{library.visible.length} pattern{library.visible.length === 1 ? '' : 's'} in this browser{library.lastSaved
				? `, last saved ${formatDateTime(library.lastSaved)}`
				: ''}.
		</p>
		<div class="row">
			<button type="button" class="btn" onclick={backupAll}>
				<Icon name="download" /> Back up everything (.zip)
			</button>
			<button type="button" class="btn" onclick={restore}>
				<Icon name="upload" /> Import a pattern file
			</button>
		</div>
	</section>

	<section class="card block about">
		<h2 class="section-title">About</h2>
		<dl class="tabular">
			<dt>Version</dt>
			<dd data-testid="version">{build.version}</dd>
			<dt>Build</dt>
			<dd>{build.number}</dd>
			<dt>Commit</dt>
			<dd><code>{build.commit}</code></dd>
			<dt>Built</dt>
			<dd>{formatDateTime(build.builtAt)}</dd>
		</dl>
		<p class="small muted">
			The app is free software under the GNU AGPL-3.0; the grading engine is MIT licensed.
			<a href={REPO_URL} target="_blank" rel="external noopener">
				Source code <Icon name="external" size={12} />
			</a>
			·
			<a href="{REPO_URL}/releases" target="_blank" rel="external noopener">Releases</a> ·
			<a href="{REPO_URL}/issues" target="_blank" rel="external noopener">Report a problem</a>
		</p>
	</section>
</div>

<style>
	.settings {
		max-width: 760px;
		margin: 0 auto;
		padding: 1.5rem 1.25rem 3rem;
		display: grid;
		gap: 1rem;
	}
	.block {
		padding: 1rem 1.1rem;
		display: grid;
		gap: 0.7rem;
	}
	.block p {
		margin: 0;
	}
	.section-title {
		display: flex;
		gap: 0.4rem;
		align-items: center;
		margin: 0;
	}
	dl {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 0.25rem 1rem;
		margin: 0;
	}
	dt {
		color: var(--muted);
	}
	dd {
		margin: 0;
	}
</style>
