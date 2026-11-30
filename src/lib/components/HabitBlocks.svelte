<script lang="ts">
	// Filled-in squares for habits: one row per routine, one square per habit due, filled when ticked.
	interface Props {
		routines: { value: string; label: string; habits: { habit: { id: string; name: string }; rating: number | null }[] }[];
	}
	let { routines }: Props = $props();

	const done = $derived(routines.reduce((a, r) => a + r.habits.filter((h) => h.rating !== null).length, 0));
	const total = $derived(routines.reduce((a, r) => a + r.habits.length, 0));
	const pad = (n: number) => String(n).padStart(2, '0');
</script>

{#if total}
	<div class="head"><span>{pad(done)}/{pad(total)} TODAY</span></div>
	<div class="panel">
		{#each routines as r (r.value)}
			{@const n = r.habits.filter((h) => h.rating !== null).length}
			<div class="row">
				<div class="name">{r.label}</div>
				<div class="cells">
					{#each r.habits as h (h.habit.id)}
						<span class="cell" class:on={h.rating !== null} title="{h.habit.name}{h.rating !== null ? ' · done' : ''}"></span>
					{/each}
				</div>
				<div class="count">{n}/{r.habits.length}</div>
			</div>
		{/each}
	</div>
{/if}

<style>
	.head { display: flex; justify-content: flex-end; font-family: var(--font-mono); font-size: 0.7rem; letter-spacing: 0.14em; color: var(--muted); margin-bottom: 0.4rem; }
	.panel { display: grid; gap: 0.4rem; border: 1px solid var(--line); background: var(--panel); padding: 0.6rem 0.75rem; }
	.row { display: flex; align-items: center; gap: 0.6rem; min-height: 1.4rem; }
	.name { width: 4.5rem; font-size: 0.85rem; font-weight: 500; }
	.cells { display: flex; flex-wrap: wrap; gap: 4px; flex: 1; }
	.cell { width: 18px; height: 18px; box-sizing: border-box; border: 1px solid var(--line); }
	.cell.on { background: var(--accent); border-color: var(--accent); }
	.count { font-family: var(--font-mono); font-size: 0.7rem; color: var(--muted); }
</style>
