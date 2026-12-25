<script lang="ts">
	// The day strip: one block per half hour you're awake: done · fixed · now (glowing) · free.
	// Updates every minute.
	// Batch Z-2: half-hour blocks; the hours are written over the strip, and "now" and each
	// event's start under it, placed so they never run into each other (src/lib/day-blocks.ts).
	// `mini` is the small strip in the PC's top bar: the blocks and the time, no words.
	import { onMount } from 'svelte';
	import { clock, dayBlocks, hourMarks, minutesNowIn, stripLabels } from '#lib/day-blocks.ts';

	interface Props {
		wake: string;
		sleep: string;
		events: { title: string; starts: string; ends: string }[];
		timeZone: string;
		/** When your day ends ("03:00"): until then a late night still belongs to this day. */
		dayEndsAt: string;
		mini?: boolean;
		/** For the small strip: the date written beside the time ("Fri 25 Dec"). */
		day?: string;
	}
	let { wake, sleep, events, timeZone, dayEndsAt, mini = false, day = '' }: Props = $props();

	let now = $state<number | null>(null);
	onMount(() => {
		const look = () => (now = minutesNowIn(timeZone, new Date(), dayEndsAt));
		look();
		const t = setInterval(look, 60_000);
		return () => clearInterval(t);
	});

	const blocks = $derived(dayBlocks(wake, sleep, events, now, 30));
	const marks = $derived(mini ? [] : hourMarks(blocks));
	const labels = $derived(mini ? [] : stripLabels(blocks, events, now));
	const cols = $derived(`grid-template-columns: repeat(${blocks.length}, minmax(0, 1fr))`);
	// On a narrow screen only an event's first word shows; the rest is the first thing cut.
	const words = (text: string) => {
		const at = text.indexOf(' ');
		return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at)];
	};
	// One sentence for a screen reader, in place of thirty unnamed squares.
	const fixedCount = $derived(new Set(events.map((e) => `${e.starts} ${e.title}`)).size);
	const said = $derived(
		`Your day, ${wake} to ${sleep}, in half-hour blocks. ${fixedCount ? `${fixedCount} fixed: ${[...events].sort((a, b) => a.starts.localeCompare(b.starts)).map((e) => `${e.starts.slice(0, 5)} ${e.title}`).join('; ')}.` : 'Nothing fixed.'}${now === null ? '' : ` Now ${clock(now)}.`}`
	);
</script>

<div class="day" class:mini role="img" aria-label={said}>
	{#if !mini}
		<div class="marks" style={cols}>
			{#each marks as m (m.from)}<span class="l" class:end={m.end} style="grid-column: {m.from + 1} / {m.to + 1}">{m.text}</span>{/each}
		</div>
	{/if}
	<div class="blocks" style={mini ? undefined : cols}>
		{#each blocks as b (b.at)}
			<div class="b {b.state}" class:attention={b.state === 'now' && !mini} title="{clock(b.at)}{b.label ? ` · ${b.label}` : ''}"></div>
		{/each}
	</div>
	{#if mini}
		<span class="clock">{day}{#if now !== null}{day ? ' ' : ''}<b>{clock(now)}</b>{/if}</span>
	{:else}
		<div class="labels" style={cols}>
			{#each labels as l (l.from)}
				{@const [head, tail] = words(l.text)}
				<span class="l" class:now={l.now} class:end={l.end} style="grid-column: {l.from + 1} / {l.to + 1}">{#if l.now}<b>now</b>{' '}{/if}<span class="t">{l.time}</span>{#if l.text}{' '}<span class="w">{head}</span><span class="rest">{tail}</span>{/if}</span>
			{/each}
		</div>
	{/if}
</div>

<style>
	.day { display: grid; gap: 0.2rem; margin: 0 0 var(--gap-3); }
	.blocks, .marks, .labels { display: grid; column-gap: 2px; }
	.b { height: 1.1rem; box-sizing: border-box; border: 1px solid var(--line); }
	.b.past { background: var(--past); border-color: var(--past); }
	.b.fixed { background: color-mix(in srgb, var(--accent) 55%, transparent); border-color: var(--accent); }
	.b.now { border: 2px solid var(--hot); background: transparent; }
	/* The hours over the strip and the words under it. Each is cut off where the next begins. */
	.marks, .labels { font-family: var(--font-mono); font-size: var(--t-label); color: var(--muted); line-height: 1.3; }
	.l { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.marks .end, .labels .end { text-align: right; }
	.labels { min-height: 0.95rem; }
	.labels .w, .labels .rest { font-family: var(--font); color: var(--text); }
	.labels .now b { color: var(--hot-text); }
	.labels .now .t { color: var(--hot-text); }
	@media (max-width: 599px) {
		.labels .t, .labels .rest { display: none; }
	}

	/* The small strip in the top bar. */
	.day.mini { display: flex; align-items: center; gap: var(--gap-3); margin: 0; }
	.mini .blocks { grid-auto-flow: column; grid-auto-columns: 0.4rem; }
	.mini .b { height: 0.75rem; }
	.mini .b.now { border-width: 1px; }
	.clock { font-family: var(--font-mono); font-size: var(--t-label); letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); white-space: nowrap; }
	.clock b { color: var(--hot-text); font-weight: 700; }
</style>
