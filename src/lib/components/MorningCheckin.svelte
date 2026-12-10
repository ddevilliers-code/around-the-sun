<script lang="ts">
	// Batch O-3: the morning check-in. It shows at the top of Today on your first open after
	// your wake time, once a day: what's fixed, light up your three, dump anything new, then
	// "Start my day". Skip closes it for today. No alert (alerts come with batch O-4).
	import { enhance } from '$app/forms';
	import { keepForm } from '#lib/forms.ts';
	import { LIGHT_UP_MAX } from '#lib/checkin.ts';

	interface Props {
		picks: { id: string; title: string }[];
		onToday: number;
		fixed: { starts: string; ends: string; title: string }[];
	}
	let { picks, onToday, fixed }: Props = $props();

	let lit = $state<string[]>([]);
	const toggle = (id: string) => (lit = lit.includes(id) ? lit.filter((x) => x !== id) : lit.length < LIGHT_UP_MAX ? [...lit, id] : lit);
</script>

<section class="checkin" aria-label="Morning check-in">
	<h2>Morning check-in</h2>

	<div class="step">
		<h3>1 · Fixed today</h3>
		{#if fixed.length}
			<ul class="fixed">{#each fixed as e (e.starts + e.title)}<li><span class="when">{e.starts}–{e.ends}</span> {e.title}</li>{/each}</ul>
		{:else}
			<p class="small">Nothing fixed. The day is yours.</p>
		{/if}
	</div>

	<div class="step">
		<h3>2 · Light up your three</h3>
		{#if picks.length}
			<p class="small">From this week's picks. {lit.length} of {LIGHT_UP_MAX} lit{onToday ? `; ${onToday} already on today` : ''}.</p>
			<ul class="picks">
				{#each picks as t (t.id)}
					<li><button type="button" class="pick" class:on={lit.includes(t.id)} aria-pressed={lit.includes(t.id)} disabled={!lit.includes(t.id) && lit.length >= LIGHT_UP_MAX} onclick={() => toggle(t.id)}><span class="mark" class:on={lit.includes(t.id)} aria-hidden="true"></span><span>{t.title}</span></button></li>
				{/each}
			</ul>
		{:else}
			<p class="small">Nothing picked for this week yet{onToday ? ` (${onToday} already on today)` : ''}. Pull some in on the <a href="/week">week board</a>.</p>
		{/if}
	</div>

	<div class="step">
		<h3>3 · Anything new?</h3>
		<form method="POST" action="?/capture" class="dump" use:enhance={keepForm}>
			<input name="title" placeholder="Dump it here; sort it later" maxlength="200" autocomplete="off" required aria-label="New item" />
			<button>Add</button>
		</form>
	</div>

	<div class="end">
		<form method="POST" action="?/checkinSkip" use:enhance={keepForm}><button class="quiet">Skip today</button></form>
		<form method="POST" action="?/lightUp" use:enhance={keepForm}>
			{#each lit as id (id)}<input type="hidden" name="ids" value={id} />{/each}
			<button class="go">Start my day</button>
		</form>
	</div>
</section>

<style>
	.checkin { border: 1px solid var(--accent); border-radius: var(--radius); padding: 1rem; margin: 0.75rem 0 1.25rem; background: var(--panel); box-shadow: 0 0 var(--lit) -6px var(--accent); display: grid; gap: 0.9rem; }
	h2 { margin: 0; font-size: 1.1rem; }
	h3 { margin: 0 0 0.35rem; font-size: 0.75rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
	.small { margin: 0 0 0.35rem; font-size: 0.8rem; color: var(--muted); }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
	.fixed li { font-size: 0.9rem; }
	.when { font-family: var(--font-mono); font-size: 0.8rem; color: var(--muted); margin-right: 0.4rem; }
	.pick { display: flex; align-items: center; gap: 0.6rem; width: 100%; min-height: 2.75rem; padding: 0.3rem 0.6rem; text-align: left; font: inherit; cursor: pointer; color: var(--text); background: none; border: 1px solid var(--line); border-radius: var(--radius); }
	.pick.on { border-color: var(--accent); }
	.pick:disabled { opacity: 0.5; cursor: default; }
	.pick .mark { pointer-events: none; flex: none; }
	.dump { display: flex; gap: 0.5rem; }
	.dump input { flex: 1; min-width: 0; min-height: 2.75rem; padding: 0 0.7rem; font: inherit; color: var(--text); background: var(--bg); border: 1px solid var(--line); border-radius: var(--radius); }
	.dump button, .quiet { min-height: 2.75rem; padding: 0 0.9rem; font: inherit; cursor: pointer; color: var(--text); background: none; border: 1px solid var(--line); border-radius: var(--radius); }
	.end { display: flex; justify-content: space-between; gap: 0.6rem; flex-wrap: wrap; }
	.go { min-height: 2.9rem; padding: 0 1.4rem; font: inherit; font-weight: 700; cursor: pointer; border: none; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); box-shadow: 0 0 var(--lit) -2px var(--accent); }
</style>
