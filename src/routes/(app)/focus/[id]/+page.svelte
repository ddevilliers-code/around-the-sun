<script lang="ts">
	// Focus mode (batch L-1): just this task and its timer. Done ticks it; Leave goes back.
	import { enhance } from '$app/forms';
	import { addForm } from '#lib/forms.ts';
	import { page } from '$app/state';
	import { timerSubmit } from '#lib/timer-forms.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const timing = $derived(page.data.timer?.task_id === data.task.id);
	let busy = $state(false);
	const timerForm = timerSubmit({ before: () => (busy = true), after: () => (busy = false) });
</script>

<main class="focus">
	<p class="label">FOCUS</p>
	<h1>{data.task.title}</h1>
	{#if data.task.done_at}
		<p class="small">This one is already done.</p>
	{/if}
	{#if form?.message}<p class="small problem" role="alert">{form.message}</p>{/if}
	<div class="btns">
		{#if !data.task.done_at}
			<form method="POST" action={timing ? '/timer?/stop' : '/timer?/start'} use:enhance={timerForm}>
				<input type="hidden" name="task" value={data.task.id} />
				<button class="timer" class:on={timing} disabled={busy}>{timing ? 'Stop timer' : 'Start timer'}</button>
			</form>
			<form method="POST" action="?/done" use:enhance={addForm}>
				<button class="done">Done ✓</button>
			</form>
		{/if}
		<a class="leave" href="/today">Leave</a>
	</div>
	<p class="small">Just this. Everything else will still be there.</p>
</main>

<style>
	.focus { max-width: 36rem; margin: 12vh auto 0; padding: 0 1.5rem; text-align: center; }
	.label { font-family: var(--font-mono); font-size: var(--t-small); letter-spacing: 0.2em; color: var(--muted); margin: 0; }
	h1 { font-size: clamp(1.6rem, 6vw, 2.4rem); margin: 0.75rem 0 2rem; overflow-wrap: anywhere; }
	.btns { display: flex; gap: 0.75rem; justify-content: center; flex-wrap: wrap; margin-bottom: 1.5rem; }
	form { display: contents; }
	button, .leave {
		font: inherit; min-height: var(--ctl-lg); padding: 0.6rem 1.4rem; border-radius: var(--radius); cursor: pointer;
		border: 1px solid var(--line); background: none; color: var(--text); text-decoration: none; display: inline-grid; place-items: center;
	}
	.timer.on { background: var(--danger); border-color: var(--danger); color: var(--on-accent); }
	.done { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
	.small { font-size: var(--t-body); color: var(--muted); }
	.problem { color: var(--danger); }
</style>
