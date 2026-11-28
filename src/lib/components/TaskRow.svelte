<script lang="ts">
	import { RANKS, rankLabel } from '#lib/ranking.ts';
	import { shortDate } from '#lib/days.ts';

	interface Props {
		task: {
			id: string;
			title: string;
			category_id: string | null;
			rank: string | null;
			due_date: string | null;
			is_frog: boolean;
			done_at: string | null;
		};
		categories: { id: string; name: string }[];
		/** Where it's shown: changes which buttons appear. */
		place: 'to-sort' | 'dump' | 'today';
	}

	let { task, categories, place }: Props = $props();

	const categoryName = $derived(categories.find((c) => c.id === task.category_id)?.name ?? 'No category');
</script>

<li class:done={task.done_at} class:frog={task.is_frog}>
	<div class="line">
		<form method="POST" action="?/tick" class="tick">
			<input type="hidden" name="id" value={task.id} />
			<button aria-label="Tick done: {task.title}" disabled={!!task.done_at}>{task.done_at ? '✓' : ''}</button>
		</form>
		<div class="text">
			<span class="title">{task.is_frog ? '🐸 ' : ''}{task.title}</span>
			{#if place !== 'to-sort'}
				<span class="meta">
					{categoryName} · {rankLabel(task.rank)}{task.due_date ? ` · due ${shortDate(task.due_date)}` : ''}
				</span>
			{/if}
		</div>
	</div>

	{#if place === 'to-sort'}
		<form method="POST" action="?/update" class="sort">
			<input type="hidden" name="id" value={task.id} />
			<select name="category_id" required aria-label="Category">
				<option value="" disabled selected={!task.category_id}>Category…</option>
				{#each categories as c (c.id)}
					<option value={c.id} selected={c.id === task.category_id}>{c.name}</option>
				{/each}
			</select>
			<select name="rank" required aria-label="Rank">
				<option value="" disabled selected={!task.rank}>Rank…</option>
				{#each RANKS as r (r.value)}
					<option value={r.value} selected={r.value === task.rank}>{r.label}</option>
				{/each}
			</select>
			<input type="date" name="due_date" value={task.due_date ?? ''} aria-label="Due date (optional)" />
			<button>Sort it</button>
		</form>
	{/if}

	{#if !task.done_at}
		<div class="buttons">
			{#if place === 'dump'}
				<form method="POST" action="?/today"><input type="hidden" name="id" value={task.id} /><button class="plain">Do today</button></form>
			{/if}
			{#if place === 'today'}
				{#if !task.is_frog}
					<form method="POST" action="?/frog"><input type="hidden" name="id" value={task.id} /><button class="plain">Make frog 🐸</button></form>
				{/if}
				<form method="POST" action="?/offToday"><input type="hidden" name="id" value={task.id} /><button class="plain">Not today</button></form>
			{/if}
			<details>
				<summary>Edit</summary>
				<form method="POST" action="?/update" class="edit">
					<input type="hidden" name="id" value={task.id} />
					<label>Title <input name="title" value={task.title} maxlength="200" required /></label>
					<label>
						Category
						<select name="category_id">
							<option value="" selected={!task.category_id}>None (back to To sort)</option>
							{#each categories as c (c.id)}
								<option value={c.id} selected={c.id === task.category_id}>{c.name}</option>
							{/each}
						</select>
					</label>
					{#if place !== 'to-sort'}
						<label>
							Rank
							<select name="rank">
								{#each RANKS as r (r.value)}
									<option value={r.value} selected={r.value === task.rank}>{r.label}</option>
								{/each}
							</select>
						</label>
						<label>Due date <input type="date" name="due_date" value={task.due_date ?? ''} /></label>
					{/if}
					<div class="buttons">
						<button>Save</button>
						<button formaction="?/remove" class="plain danger">Delete</button>
					</div>
				</form>
			</details>
		</div>
	{/if}
</li>

<style>
	li { border-bottom: 1px solid #eee7dc; padding: 0.6rem 0; list-style: none; }
	li.frog { background: #f1f6ec; border-radius: 0.5rem; padding: 0.6rem; }
	.line { display: flex; gap: 0.75rem; align-items: flex-start; }
	.tick button {
		width: 1.6rem; height: 1.6rem; border-radius: 50%; border: 2px solid #1f2a44;
		background: none; cursor: pointer; padding: 0; color: #2f6b3a; font-weight: 700;
	}
	.text { display: grid; }
	.title { font-weight: 500; }
	li.done .title { text-decoration: line-through; color: #4a5468; }
	.meta { font-size: 0.85rem; color: #4a5468; }
	.buttons { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-top: 0.4rem; padding-left: 2.35rem; }
	.edit .buttons { padding-left: 0; }
	.sort, .edit { display: grid; gap: 0.5rem; margin-top: 0.5rem; padding-left: 2.35rem; }
	.edit { padding-left: 0; }
	label { display: grid; gap: 0.2rem; font-size: 0.9rem; }
	summary { cursor: pointer; color: #4a5468; font-size: 0.9rem; }
	button, input, select { font: inherit; padding: 0.4rem 0.7rem; border-radius: 0.5rem; border: 1px solid #c9c2b6; }
	button { background: #1f2a44; color: #fbf8f3; border: none; cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid #c9c2b6; font-size: 0.9rem; }
	button.danger { color: #9b2c2c; border-color: #e0b4b4; }
</style>
