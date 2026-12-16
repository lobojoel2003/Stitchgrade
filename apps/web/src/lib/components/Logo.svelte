<script lang="ts">
	let { size = 30 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
	<rect width="64" height="64" rx="14" fill="var(--accent)" />
	<g fill="none" stroke="#fbf3e6" stroke-linecap="round" stroke-linejoin="round">
		<path d="M12 30l5 7 5-7" stroke-width="3.2" />
		<path d="M25 25l7 10 7-10" stroke-width="3.6" />
		<path d="M42 19l9 13 9-13" stroke-width="4" />
	</g>
	<path d="M10 47h44" stroke="#fbf3e6" stroke-width="3" stroke-linecap="round" opacity=".55" />
	<g fill="#fbf3e6">
		<circle cx="17" cy="47" r="3" />
		<circle cx="32" cy="47" r="3" />
		<circle cx="51" cy="47" r="3" />
	</g>
</svg>
