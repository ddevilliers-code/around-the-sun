<script lang="ts">
	// "Couldn't load your tasks. Nothing is lost." instead of a scary empty list
	// (batch E-0, ADD-LATER 43). Shows only when something failed to load.
	import { invalidateAll } from '$app/navigation';

	interface Props {
		/** What couldn't be loaded, e.g. ['tasks', 'habits']. */
		items: string[] | undefined;
	}
	let { items = [] }: Props = $props();

	const words = $derived(
		items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
	);
	let trying = $state(false);
	async function retry() {
		trying = true;
		await invalidateAll();
		trying = false;
	}
</script>

{#if items.length}
	<div class="problem" role="alert">
		<span>Couldn't load your {words}. Nothing is lost.</span>
		<button type="button" onclick={retry} disabled={trying}>{trying ? 'Trying…' : 'Try again'}</button>
	</div>
{/if}

<style>
	.problem {
		display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;
		background: var(--danger-soft); border: 1px solid var(--danger); color: var(--text);
		padding: 0.6rem 0.9rem; border-radius: var(--radius); margin: 0.5rem 0 1rem;
	}
	button {
		font: inherit; background: none; color: var(--text); border: 1px solid var(--muted);
		border-radius: var(--radius); padding: 0.35rem 0.9rem; cursor: pointer; min-height: var(--ctl);
	}
</style>
