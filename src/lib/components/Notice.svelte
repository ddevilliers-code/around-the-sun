<script lang="ts">
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';

	interface Props {
		form: { message?: string; undo?: { kind: string; id: string } | null } | null | undefined;
		/** Start of the Undo button's address, to keep the page's own settings (e.g. "?day=tomorrow&"). */
		base?: string;
	}
	let { form, base = '?' }: Props = $props();

	// Pressing Undo hides this note straight away; the refreshed screen shows the task back.
	let undoing = $state(false);
	const undo = instant(() => (undoing = true), () => (undoing = false));
</script>

{#if form?.message && !undoing}
	<div class="note" role="status">
		<span>{form.message}</span>
		{#if form.undo}
			<form method="POST" action="{base}/undo" use:enhance={undo}>
				<input type="hidden" name="kind" value={form.undo.kind} />
				<input type="hidden" name="id" value={form.undo.id} />
				<button>Undo</button>
			</form>
		{/if}
	</div>
{/if}

<style>
	.note {
		display: flex; justify-content: space-between; align-items: center; gap: 1rem;
		background: var(--panel); padding: 0.6rem 0.9rem; border-radius: var(--radius); margin: 0.5rem 0 1rem;
	}
	button { font: inherit; background: none; border: 1px solid var(--muted); border-radius: var(--radius); padding: 0.3rem 0.8rem; cursor: pointer; }
</style>
