<script lang="ts">
	// The running timer, shown at the top of every screen. The start time is saved
	// in the database, so it keeps counting through screen changes, closing the
	// app or locking the phone: this only displays "now minus start".
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import { timerSubmit } from '#lib/timer-forms.ts';

	interface Props {
		timer: { id: string; started_at: string; label: string } | null;
	}
	let { timer }: Props = $props();

	let now = $state(Date.now());
	onMount(() => {
		const t = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(t);
	});

	const elapsed = $derived.by(() => {
		if (!timer) return '';
		const s = Math.max(0, Math.floor((now - Date.parse(timer.started_at)) / 1000));
		const h = Math.floor(s / 3600);
		const m = Math.floor((s % 3600) / 60);
		const sec = s % 60;
		return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(sec).padStart(2, '0')}`;
	});

	// After stopping: a short "Stopped · Undo" in the bar.
	let stopped = $state<{ id: string; label: string } | null>(null);
	let hiding = $state(false);
	const stop = timerSubmit({
		before: () => {
			hiding = true;
			stopped = timer ? { id: '', label: timer.label } : null;
		},
		after: (r) => {
			hiding = false;
			stopped = r.ok && r.stoppedId && stopped ? { id: r.stoppedId, label: stopped.label } : null;
			if (stopped) setTimeout(() => (stopped = null), 8000);
		}
	});
	const undo = timerSubmit({ before: () => (stopped = null) });
</script>

{#if timer && !hiding}
	<div class="bar" role="status">
		<span class="label">⏱ {timer.label}</span>
		<span class="time">{elapsed}</span>
		<form method="POST" action="/timer?/stop" use:enhance={stop}><button>Stop</button></form>
	</div>
{:else if stopped?.id}
	<div class="bar done" role="status">
		<span class="label">Stopped: {stopped.label}</span>
		<form method="POST" action="/timer?/undoStop" use:enhance={undo}>
			<input type="hidden" name="id" value={stopped.id} />
			<button class="plain">Undo</button>
		</form>
	</div>
{/if}

<style>
	.bar {
		position: sticky; top: calc(var(--top-h, 0px) + env(safe-area-inset-top)); z-index: 2;
		display: flex; align-items: center; gap: 0.75rem;
		margin: 0 0 0.5rem; padding: 0.5rem 0.9rem;
		background: var(--accent); color: var(--on-accent); border-radius: 0;
		font-size: var(--t-body);
	}
	/* Batch Z-1: on a phone the bar runs edge to edge under the top bar, as before. From a tablet
	   up it starts at the same left edge as every screen and is as wide as a narrow page (it used
	   to float in the middle, which matched the old centred pages). */
	@media (min-width: 600px) { .bar { box-sizing: border-box; max-width: var(--page); margin: 0 var(--page-pad) 0.5rem; border-radius: var(--radius); } }
	.bar.done { background: var(--panel); color: var(--text); }
	.label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.time { font-variant-numeric: tabular-nums; font-weight: 600; }
	button { font: inherit; font-size: var(--t-body); padding: 0.3rem 0.8rem; border-radius: var(--radius); border: none; background: var(--danger); color: var(--on-accent); cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid var(--muted); }
</style>
