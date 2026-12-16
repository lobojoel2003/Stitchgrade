<script lang="ts">
	import { pathData, type Drawing } from '@stitchgrade/engine';

	let {
		drawing,
		compact = false,
		title = 'Schematic',
		onpick
	}: {
		drawing: Drawing;
		/** thumbnail mode: no dimensions or labels */
		compact?: boolean;
		title?: string;
		/** called when a ghost outline is clicked */
		onpick?: (sizeId: string) => void;
	} = $props();

	const fs = $derived(drawing.fontSize);
	const tick = $derived(drawing.fontSize * 0.35);
	const r = (n: number) => Math.round(n * 100) / 100;
</script>

<svg
	class="schematic"
	class:compact
	viewBox="0 0 {r(drawing.width)} {r(drawing.height)}"
	role="img"
	aria-label={title}
>
	<title>{title}</title>
	{#each drawing.outlines as ol (ol.sizeId)}
		{#if onpick && !ol.selected}
			<g
				class="outline pickable"
				data-size={ol.label}
				role="button"
				tabindex="0"
				aria-label="Show size {ol.label}"
				onclick={() => onpick(ol.sizeId)}
				onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && onpick(ol.sizeId)}
			>
				<title>Size {ol.label}</title>
				<path d={pathData(ol.body)} />
				<path d={pathData(ol.sleeve)} />
			</g>
		{:else}
			<g class="outline" class:selected={ol.selected} data-size={ol.label}>
				<title>Size {ol.label}</title>
				<path d={pathData(ol.body)} />
				<path d={pathData(ol.sleeve)} />
			</g>
		{/if}
	{/each}
	{#if !compact}
		{#each drawing.dims as d (d.dim)}
			{@const vertical = Math.abs(d.x1 - d.x2) < 1e-9}
			{@const mx = (d.x1 + d.x2) / 2}
			{@const my = (d.y1 + d.y2) / 2}
			<g class="dim" data-dim={d.dim}>
				<line x1={r(d.x1)} y1={r(d.y1)} x2={r(d.x2)} y2={r(d.y2)} />
				{#each [[d.x1, d.y1], [d.x2, d.y2]] as [x, y], i (i)}
					{#if vertical}
						<line x1={r(x! - tick)} y1={r(y!)} x2={r(x! + tick)} y2={r(y!)} />
					{:else}
						<line x1={r(x!)} y1={r(y! - tick)} x2={r(x!)} y2={r(y! + tick)} />
					{/if}
				{/each}
				{#if vertical}
					{@const dx = d.side === 'left' ? -fs * 0.5 : fs * 0.5}
					<text
						x={r(mx + dx)}
						y={r(my)}
						font-size={r(fs)}
						text-anchor="middle"
						transform="rotate({d.side === 'left' ? -90 : 90} {r(mx + dx)} {r(my)})"
					>
						{d.text}
					</text>
				{:else}
					<text
						x={r(mx)}
						y={r(my + (d.side === 'above' ? -fs * 0.45 : fs * 1.15))}
						font-size={r(fs)}
						text-anchor="middle"
					>
						{d.text}
					</text>
				{/if}
			</g>
		{/each}
		{#each drawing.labels as l (l.text)}
			<text class="piece" x={r(l.x)} y={r(l.y)} font-size={r(fs * 1.1)} text-anchor="middle">
				{l.text}
			</text>
		{/each}
	{/if}
</svg>

<style>
	.schematic {
		width: 100%;
		height: auto;
		display: block;
		font-family: var(--sans);
	}
	.outline path {
		fill: none;
		stroke: var(--line-2);
		stroke-width: 0.9;
		vector-effect: non-scaling-stroke;
		stroke-linejoin: round;
		transition: stroke 0.15s;
	}
	.outline.pickable {
		cursor: pointer;
	}
	.outline.pickable:hover path {
		stroke: var(--muted);
		stroke-width: 1.4;
	}
	.outline.selected path {
		stroke: var(--ink);
		stroke-width: 1.8;
		fill: color-mix(in srgb, var(--accent) 8%, transparent);
	}
	.compact .outline.selected path {
		stroke-width: 1.4;
	}
	.dim line {
		stroke: var(--accent);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}
	.dim text {
		fill: var(--ink);
		font-variant-numeric: tabular-nums;
	}
	.piece {
		fill: var(--muted);
		font-style: italic;
		font-family: var(--serif);
		opacity: 0.7;
	}
</style>
