<script lang="ts">
	import CellInspector from '#lib/components/CellInspector.svelte';
	import Grid from '#lib/components/Grid.svelte';
	import Overview from '#lib/components/Overview.svelte';
	import ValueEditor from '#lib/components/ValueEditor.svelte';
	import { getEditor } from '#lib/state/editor.svelte.ts';

	const editor = getEditor();
</script>

<div class="grade">
	<section class="main" aria-label="Grading grid">
		<Grid />
	</section>
	<aside class="side card" aria-label="Inspector">
		{#if editor.cell && editor.value(editor.cell.valueId)}
			{#key `${editor.cell.valueId}:${editor.cell.sizeId}`}
				<CellInspector valueId={editor.cell.valueId} sizeId={editor.cell.sizeId} />
			{/key}
		{:else if editor.valueId && editor.value(editor.valueId)}
			{#key editor.valueId}
				<ValueEditor valueId={editor.valueId} />
			{/key}
		{:else}
			<Overview />
		{/if}
	</aside>
</div>

<style>
	.grade {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 380px;
		gap: 1rem;
		padding: 1rem 1.25rem 1.5rem;
		align-items: start;
	}
	.side {
		padding: 1rem 1.1rem;
		position: sticky;
		top: 64px;
		max-height: calc(100vh - 80px);
		overflow: auto;
	}
	@media (max-width: 1000px) {
		.grade {
			grid-template-columns: 1fr;
		}
		.side {
			position: static;
			max-height: none;
		}
	}
</style>
