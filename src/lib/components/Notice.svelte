<script lang="ts">
	interface Props {
		form: { message?: string; undo?: { kind: string; id: string } | null } | null | undefined;
	}
	let { form }: Props = $props();
</script>

{#if form?.message}
	<div class="note" role="status">
		<span>{form.message}</span>
		{#if form.undo}
			<form method="POST" action="?/undo">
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
		background: #eef3ea; padding: 0.6rem 0.9rem; border-radius: 0.5rem; margin: 0.5rem 0 1rem;
	}
	button { font: inherit; background: none; border: 1px solid #1f2a44; border-radius: 0.5rem; padding: 0.3rem 0.8rem; cursor: pointer; }
</style>
