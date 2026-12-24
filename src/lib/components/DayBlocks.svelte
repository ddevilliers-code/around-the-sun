<script lang="ts">
	// One square per waking hour: done · fixed · now (glowing) · free. Updates every minute.
	import { onMount } from 'svelte';
	import { dayBlocks, minutesNowIn } from '#lib/day-blocks.ts';

	interface Props {
		wake: string;
		sleep: string;
		events: { title: string; starts: string; ends: string }[];
		timeZone: string;
	}
	let { wake, sleep, events, timeZone }: Props = $props();

	let now = $state<number | null>(null);
	onMount(() => {
		now = minutesNowIn(timeZone);
		const t = setInterval(() => (now = minutesNowIn(timeZone)), 60_000);
		return () => clearInterval(t);
	});

	const blocks = $derived(dayBlocks(wake, sleep, events, now));
	const pad = (h: number) => String(h % 24).padStart(2, '0');
	// A few labels under the strip: start, the first two events, now, end.
	const labels = $derived.by(() => {
		const out: { at: number; text: string }[] = [];
		const n = blocks.length;
		if (!n) return out;
		const firstEvents = blocks.filter((b, i) => b.label && (i === 0 || blocks[i - 1].label !== b.label)).slice(0, 2);
		for (const b of firstEvents) out.push({ at: blocks.indexOf(b), text: b.label!.slice(0, 10).toUpperCase() });
		const nowAt = blocks.findIndex((b) => b.state === 'now');
		if (nowAt >= 0) out.push({ at: nowAt, text: 'NOW' });
		return out;
	});
</script>

<div class="strip" aria-label="Your day, one block per hour">
	<div class="blocks" style="grid-template-columns: repeat({blocks.length}, minmax(0, 1fr))">
		{#each blocks as b (b.hour)}
			<div class="b {b.state}" class:attention={b.state === 'now'} title="{pad(b.hour)}:00{b.label ? ` · ${b.label}` : ''}"></div>
		{/each}
	</div>
	<div class="labels" style="grid-template-columns: repeat({blocks.length}, minmax(0, 1fr))">
		{#if blocks.length}<span style="grid-column: 1">{pad(blocks[0].hour)}</span>{/if}
		{#each labels as l (l.at + l.text)}<span class="mid" class:first={l.at === 0} style="grid-column: {l.at + 1}">{l.text}</span>{/each}
		{#if blocks.length}<span class="end" style="grid-column: {blocks.length}">{pad(blocks[blocks.length - 1].hour + 1)}</span>{/if}
	</div>
	<div class="key">
		<span><i class="past"></i>DONE</span>
		<span><i class="fixed"></i>FIXED</span>
		<span><i class="free"></i>FREE</span>
	</div>
</div>

<style>
	.strip { display: grid; gap: 0.35rem; margin: 0.25rem 0 0.75rem; }
	.blocks, .labels { display: grid; gap: 3px; }
	.b { height: 16px; box-sizing: border-box; border: 1px solid var(--line); }
	.b.past { background: var(--past); border-color: var(--past); }
	.b.fixed { background: var(--accent); border-color: var(--accent); }
	.b.now { border: 2px solid var(--hot); background: transparent; }
	.labels { font-family: var(--font-mono); font-size: var(--t-small); color: var(--muted); }
	.labels span { white-space: nowrap; overflow: visible; }
	.labels .mid { justify-self: center; }
	/* A label in the first hour starts at the edge instead of running off it (batch L-2). */
	.labels .mid.first { justify-self: start; }
	.labels .end { justify-self: end; }
	.key { display: flex; gap: 0.9rem; font-family: var(--font-mono); font-size: var(--t-small); color: var(--muted); }
	.key span { display: flex; align-items: center; gap: 0.3rem; }
	.key i { width: 8px; height: 8px; display: inline-block; box-sizing: border-box; }
	.key i.past { background: var(--past); }
	.key i.fixed { background: var(--accent); }
	.key i.free { border: 1px solid var(--line); }
</style>
