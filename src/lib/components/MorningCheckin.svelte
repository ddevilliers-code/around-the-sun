<script lang="ts">
	// Batch O-3: the morning check-in. It shows at the top of Today on your first open after
	// your wake time, once a day: what's fixed, light up your three, dump anything new, then
	// "Start my day". Skip closes it for today. No alert (alerts come with batch O-4).
	// Batch Z-2 (24 Dec 2026): the three steps sit side by side on a PC, so the rest of Today is
	// on the same screen. The same three actions (add to the dump, light up, skip), nothing new.
	// On a phone each step's heading shares its line with its short note, and the third step is
	// just its box, so the frog is on the first screen too.
	import { enhance } from '$app/forms';
	import { addLine, keepForm } from '#lib/forms.ts';
	import { LIGHT_UP_MAX } from '#lib/checkin.ts';

	interface Props {
		picks: { id: string; title: string; note?: string }[];
		onToday: number;
		fixed: { starts: string; ends: string; title: string }[];
		/** How many dumped items are waiting to be sorted (the menu's own count), if known. */
		toSort?: number | null;
	}
	let { picks, onToday, fixed, toSort = null }: Props = $props();

	let lit = $state<string[]>([]);
	const toggle = (id: string) => (lit = lit.includes(id) ? lit.filter((x) => x !== id) : lit.length < LIGHT_UP_MAX ? [...lit, id] : lit);
	// A long list of picks stays short until you ask for the rest.
	const FIRST = 4;
	let all = $state(false);
	const shown = $derived(all ? picks : picks.slice(0, FIRST));
</script>

<section class="checkin" aria-label="Morning check-in">
	<div class="top">
		<h2>Start your day</h2>
		<span class="ui-note">three quick steps</span>
	</div>

	<div class="steps">
		<div class="step">
			<h3><span class="n" aria-hidden="true">1</span>Fixed today</h3>
			{#if fixed.length}
				<ul class="fixed">{#each fixed as e, i (i)}<li><span class="when">{e.starts}</span><span class="what">{e.title}</span></li>{/each}</ul>
				<p class="small side fixed-line">{fixed.map((e) => e.starts).join(' · ')}</p>
			{:else}
				<p class="small side">Nothing fixed. The day is yours.</p>
			{/if}
		</div>

		<div class="step">
			<h3><span class="n" aria-hidden="true">2</span>Light up your three</h3>
			{#if picks.length}
				<p class="small side">{lit.length} of {LIGHT_UP_MAX} lit{onToday ? ` · ${onToday} already on today` : ''}</p>
				<ul class="picks">
					{#each shown as t (t.id)}
						<li>
							<button type="button" class="pick" class:on={lit.includes(t.id)} aria-pressed={lit.includes(t.id)} disabled={!lit.includes(t.id) && lit.length >= LIGHT_UP_MAX} onclick={() => toggle(t.id)}>
								<span class="mark" class:on={lit.includes(t.id)} aria-hidden="true"></span><span class="t">{t.title}</span>{#if t.note}<span class="note">{t.note}</span>{/if}
							</button>
						</li>
					{/each}
				</ul>
				<p class="small">
					<span class="wide">From this week’s picks.</span>
					{#if picks.length > FIRST}<button type="button" class="more" aria-expanded={all} onclick={() => (all = !all)}>{all ? 'Show fewer' : `Show all ${picks.length}`}</button>{/if}
				</p>
			{:else}
				<p class="small">Nothing picked for this week yet{onToday ? ` (${onToday} already on today)` : ''}. Pull some in on the <a href="/week">week board</a>.</p>
			{/if}
		</div>

		<div class="step">
			<h3><span class="n" aria-hidden="true">3</span><span class="words">Anything new?</span></h3>
			<form method="POST" action="?/capture" class="dump" use:enhance={addLine({ confirm: true })}>
				<input name="title" placeholder="Dump it here; sort it later" maxlength="200" autocomplete="off" required aria-label="New item" />
				<button>Add</button>
			</form>
			{#if toSort}<p class="small wide">{toSort} waiting to be sorted · <a href="/capture">Sort them →</a></p>{/if}
		</div>
	</div>

	<form method="POST" action="?/checkinSkip" class="skip" use:enhance={keepForm}><button class="ghost">Skip today</button></form>
	<form method="POST" action="?/lightUp" class="start" use:enhance={keepForm}>
		{#each lit as id (id)}<input type="hidden" name="ids" value={id} />{/each}
		<button class="go lg">Start my day →</button>
	</form>
</section>

<style>
	.checkin {
		display: grid; grid-template-columns: 1fr auto auto; grid-template-areas: 'top skip start' 'steps steps steps'; align-items: center; gap: var(--gap-2) var(--gap-3);
		margin: var(--gap-3) 0 0; padding: 0.6rem 1rem 0.85rem; border: 1px solid var(--accent); border-radius: var(--radius); background: var(--panel); box-shadow: 0 0 var(--lit) -6px var(--accent);
	}
	.top { grid-area: top; display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.1rem 0.6rem; min-width: 0; }
	.skip { grid-area: skip; }
	.start { grid-area: start; }
	.steps { grid-area: steps; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr) minmax(0, 1.05fr); gap: var(--gap-4); align-items: start; }
	h2 { margin: 0; font-family: var(--font-mono); font-size: var(--t-label); font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--accent-text); }
	h3 { display: flex; align-items: center; gap: 0.45rem; margin: 0 0 0.35rem; font-size: var(--t-body); font-weight: 700; }
	.n { display: inline-grid; place-items: center; flex: none; width: 1.2rem; height: 1.2rem; border: 1px solid var(--accent); color: var(--accent-text); font-family: var(--font-mono); font-size: var(--t-label); font-weight: 700; }
	.small { margin: 0.3rem 0 0; font-size: var(--t-small); color: var(--muted); }
	h3 + .small { margin-top: 0; }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; }
	.fixed li { display: flex; gap: 0.55rem; align-items: baseline; font-size: var(--t-body); min-width: 0; }
	.fixed .what { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.fixed-line { display: none; }
	.when { flex: none; font-family: var(--font-mono); font-size: var(--t-small); color: var(--muted); }
	.picks { margin-top: 0.3rem; }
	.pick { display: flex; align-items: center; gap: 0.55rem; width: 100%; min-height: var(--ctl); padding: 0 0.55rem; text-align: left; font-weight: 600; background: none; }
	.pick.on { border-color: var(--pick-line); background: var(--pick-bg); }
	.pick:disabled { opacity: 0.5; cursor: default; }
	.pick .mark { pointer-events: none; flex: none; }
	.pick .t { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.pick .note { flex: none; max-width: 45%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: var(--t-small); font-weight: 500; color: var(--muted); }
	.more { min-height: 0; padding: 0; border: none; background: none; color: var(--muted); font-size: var(--t-small); font-weight: 500; text-decoration: underline; }
	.dump { display: flex; gap: 0.5rem; }
	.dump input { flex: 1; min-width: 0; color: var(--text); background: var(--bg); }
	.go { box-shadow: 0 0 var(--lit) -2px var(--accent); }
	/* An iPad standing up: the steps stack, the two buttons stay beside the heading. */
	@media (max-width: 1099px) {
		.steps { grid-template-columns: 1fr; gap: var(--gap-3); }
	}
	/* A phone: the fixed things on one line, and "Start my day" full width at the end. */
	@media (max-width: 599px) {
		.checkin { grid-template-columns: 1fr auto; grid-template-areas: 'top skip' 'steps steps' 'start start'; padding: 0.5rem 0.75rem 0.75rem; }
		.fixed { display: none; }
		.fixed-line { display: block; }
		.start button { width: 100%; }
		.pick .note { display: none; }
		/* A step's heading shares its line with its short note (the note drops under it if it is long). */
		.step { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 0.6rem; }
		.step > * { flex: 1 0 100%; min-width: 0; }
		.step > h3 { flex: 1 1 auto; margin-bottom: 0.15rem; }
		.step > .side { flex: 0 1 auto; margin: 0; text-align: right; }
		/* The bottom bar already shows how many wait to be sorted, and step 2 says how many are lit. */
		.wide { display: none; }
		.small:has(> .wide:only-child) { display: none; }
		/* The third step is its box: the number, the field, Add. Its heading is still read out. */
		.step:has(> .dump) { align-items: center; }
		.step:has(> .dump) > h3 { flex: 0 0 auto; margin: 0; }
		.step > .dump { flex: 1 1 0; }
		.words { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	}
</style>
