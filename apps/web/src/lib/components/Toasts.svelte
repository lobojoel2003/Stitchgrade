<script lang="ts">
	import { toasts } from '#lib/toast.svelte.ts';
	import Icon from './Icon.svelte';
</script>

<div class="toasts" role="status" aria-live="polite">
	{#each toasts.items as t (t.id)}
		<div class="toast {t.kind}">
			<Icon name={t.kind === 'error' ? 'alert' : t.kind === 'ok' ? 'check' : 'info'} />
			<span>{t.message}</span>
			{#if t.action}
				<button
					type="button"
					class="btn small"
					onclick={() => {
						t.action?.run();
						toasts.dismiss(t.id);
					}}
				>
					{t.action.label}
				</button>
			{/if}
			<button
				type="button"
				class="btn ghost small"
				aria-label="Dismiss"
				onclick={() => toasts.dismiss(t.id)}
			>
				<Icon name="x" />
			</button>
		</div>
	{/each}
</div>

<style>
	.toasts {
		position: fixed;
		bottom: 1.2rem;
		left: 50%;
		transform: translateX(-50%);
		display: grid;
		gap: 0.5rem;
		z-index: 100;
		width: min(560px, calc(100vw - 2rem));
	}
	.toast {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.55rem 0.6rem 0.55rem 0.9rem;
		background: var(--ink);
		color: var(--paper);
		border-radius: var(--radius);
		box-shadow: var(--shadow-lg);
		animation: rise 0.18s ease-out;
	}
	.toast span {
		flex: 1;
	}
	.toast.error {
		background: var(--error);
		color: #fff;
	}
	.toast .btn {
		background: transparent;
		color: inherit;
		border-color: color-mix(in srgb, currentColor 35%, transparent);
	}
	.toast .btn.ghost {
		border-color: transparent;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
</style>
