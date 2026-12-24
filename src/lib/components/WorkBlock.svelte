<script lang="ts">
	// One work block (batch C): a box with a tick, its title and time, and the tasks tucked
	// inside it. Ticking the block sends anything not ticked inside back to the Dump.
	import { enhance } from '$app/forms';
	import { keepForm } from '#lib/forms.ts';
	import type { SubmitFunction } from '$app/forms';
	import { blockLabel } from '#lib/work.ts';
	import Icon from './Icon.svelte';
	import WorkForm from './WorkForm.svelte';

	interface Props {
		block: { id: string; kind: string; title: string; day: string; starts: string | null; ends: string | null; minutes: number | null; series_id: string | null; done_at: string | null };
		tasks?: { id: string; title: string; done_at: string | null }[];
		query?: string;
		/** Shown as the frog (a shift on a day with no frog picked). */
		frog?: boolean;
	}
	let { block, tasks = [], query = '', frog = false }: Props = $props();

	let open = $state<'' | 'edit' | 'delete'>('');
	let doneNow = $state<boolean | null>(null);
	const done = $derived(doneNow ?? !!block.done_at);
	const act = (name: string) => `?${query}/${name}`;
	const quiet: SubmitFunction = keepForm;
	const ticking: SubmitFunction = () => {
		doneNow = !done;
		return async ({ update }) => {
			await update({ reset: false });
			doneNow = null;
		};
	};
	const open_ = (which: typeof open) => (open = open === which ? '' : which);
	const unticked = $derived(tasks.filter((t) => !t.done_at).length);
</script>

<div class="block {block.kind}" class:done class:frog class:attention={frog && !done}>
	<div class="line">
		<form method="POST" action={act(done ? 'untickBlock' : 'tickBlock')} use:enhance={ticking}>
			<input type="hidden" name="id" value={block.id} />
			<button
				class="tick hit"
				title={done ? 'Not done' : unticked ? `Done (${unticked} not ticked inside go back to the Dump)` : 'Done'}
				aria-label="{done ? 'Untick' : 'Tick done'}: {block.title}">{done ? '✓' : ''}</button
			>
		</form>
		<span class="title">{frog ? '🐸 ' : ''}{block.title}</span>
		<span class="when">{blockLabel(block)}{block.series_id ? ' · ↻' : ''}</span>
		<span class="icons">
			<button type="button" onclick={() => open_('edit')} aria-expanded={open === 'edit'} title="Change" aria-label="Change: {block.title}"><Icon name="pen" size={16} /></button>
			<button type="button" class="bin" onclick={() => open_('delete')} aria-expanded={open === 'delete'} title="Delete" aria-label="Delete: {block.title}"><Icon name="bin" size={16} /></button>
		</span>
	</div>

	{#if open === 'edit'}
		<WorkForm day={block.day} {block} {query} onclose={() => (open = '')} />
	{:else if open === 'delete'}
		<form method="POST" action={act('deleteBlock')} use:enhance={quiet} class="del">
			<input type="hidden" name="id" value={block.id} />
			{#if block.series_id}
				<span>Delete which?</span>
				<button name="scope" value="one">This day only</button>
				<button name="scope" value="later" class="later">This and all later ones</button>
			{:else}
				<span>Delete this block?{tasks.length ? ' Tasks inside stay on the day.' : ''}</span>
				<button name="scope" value="one">Delete</button>
			{/if}
			<button type="button" class="plain" onclick={() => (open = '')}>Cancel</button>
		</form>
	{/if}

	{#if tasks.length}
		<ul class="inside">
			{#each tasks as t (t.id)}
				<li class:done={!!t.done_at}>
					<form method="POST" action={act('tick')} use:enhance={quiet}>
						<input type="hidden" name="id" value={t.id} />
						<button class="tick small hit" disabled={!!t.done_at} aria-label="Tick done: {t.title}">{t.done_at ? '✓' : ''}</button>
					</form>
					<span class="t">{t.title}</span>
					{#if !t.done_at}
						<form method="POST" action={act('unnestTask')} use:enhance={quiet}>
							<input type="hidden" name="id" value={t.id} />
							<button class="out" title="Take out of the block" aria-label="Take out of {block.title}: {t.title}">⤒</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.block { border: 1px solid var(--line); border-left: 3px solid var(--accent); border-radius: var(--radius); padding: 0.35rem 0.5rem; margin: 0.4rem 0; background: var(--panel); }
	.block.shift { border-left-color: var(--hot); }
	.block.done { opacity: 0.6; }
	.block.done .title { text-decoration: line-through; }
	.line { display: flex; flex-wrap: wrap; align-items: center; gap: 0.1rem 0.45rem; }
	.title { font-weight: 600; font-size: var(--t-head); }
	.when { font-size: var(--t-small); color: var(--muted); font-variant-numeric: tabular-nums; }
	.icons { display: flex; margin-left: auto; }
	.icons button { display: grid; place-items: center; width: 1.6rem; height: var(--ctl-sm); min-height: 0; padding: 0; border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer; }
	.icons button.bin { color: var(--danger); }
	.icons button[aria-expanded='true'] { background: var(--line); color: var(--text); }
	@media (max-width: 600px) { .icons button { width: 2rem; height: var(--ctl-sm); min-height: 0; } }
	.tick { width: 1.3rem; height: 1.3rem; padding: 0; border-radius: 0; border: 2px solid var(--muted); background: none; color: var(--accent-text); font-weight: 700; cursor: pointer; }
	.tick.small { width: 1.1rem; height: 1.1rem; }
	.inside { list-style: none; padding: 0 0 0 1.2rem; margin: 0.3rem 0 0; display: grid; gap: 0.15rem; }
	.inside li { display: flex; align-items: center; gap: 0.4rem; font-size: var(--t-body); }
	.inside li.done .t { text-decoration: line-through; color: var(--muted); }
	.inside .t { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.out { border: none; background: none; color: var(--muted); cursor: pointer; padding: 0 0.3rem; font-size: var(--t-head); }
	.del { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin-top: 0.4rem; font-size: var(--t-body); }
	.del button { min-height: var(--ctl-sm); padding: 0 0.6rem; border-color: var(--danger); background: var(--danger); color: var(--on-accent); font-size: var(--t-small); }
	.del button.plain { border-color: var(--line); background: var(--panel-2); color: var(--text); }
</style>
