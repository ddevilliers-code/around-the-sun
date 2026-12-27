<script lang="ts">
	// A section that can be folded away (batch B; every section folds from batch N-0).
	// Tap the heading to fold or unfold it. Remembered on this device only (not saved anywhere else).
	// `level="h3"` makes a smaller fold inside a bigger one. `keep` hides the inside instead of
	// removing it, for forms that must keep what you typed while folded.
	// Batch Y-1: the address can name sections to open ("?fold=settings-alerts"), which is how
	// search lands on one; and a search result being shown inside a fold opens it. Both are for
	// this visit only: neither is remembered.
	// Batch Z-1 (24 Dec 2026): a section is a card, in the look Money's cards have: a panel with
	// a thin line, a small capital label, the note beside it in plain words. A smaller fold
	// inside one (level h3) stays plain, under a thin line. Nothing else about it changed.
	// Batch Z-2: a section can be one step of a guided screen (the nightly and weekly reviews):
	// the step you are on is open and the others are folded, and moving on folds one and opens the
	// next. You can still fold or open any step yourself. Nothing about a guided step is remembered,
	// so the review starts at the right step every time.
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import { remember, remembered } from '#lib/device.ts';
	import { onReveal } from '#lib/show-hit.ts';
	import { foldAll } from '#lib/fold-all.svelte.ts';
	import { foldList } from '#lib/fold-list.ts';
	import SafePart from './SafePart.svelte';

	interface Props {
		/** Unique name, used to remember the choice. */
		key: string;
		title: string;
		/** Small extra text beside the heading (e.g. "// awaiting you"). */
		note?: string;
		/** Open the first time (before anything is remembered). */
		open?: boolean;
		/** h2 for a section, h3 for a smaller fold inside one. */
		level?: 'h2' | 'h3';
		/** Extra class on the section (e.g. "card" on the Money page). */
		class?: string;
		/** Hide the inside when folded instead of removing it (keeps typed values). */
		keep?: boolean;
		/** You were sent here for this section: open it now, whatever was remembered (batch S-1). */
		show?: boolean;
		/** Things on the heading line that aren't part of the toggle (e.g. a link). */
		aside?: Snippet;
		/** A step of a guided screen: true = the step you are on (open), false = another step (folded). Leave out for an ordinary section. */
		guide?: boolean;
		children: Snippet;
	}
	let { key, title, note = '', open = true, level = 'h2', class: cls = '', keep = false, show = false, aside, guide: step, children }: Props = $props();

	// Batch Z-3: on a screen with a list of its sections (Settings on a PC), the picked one is
	// open and the others are away. The list works like a guided screen: nothing is remembered.
	// svelte-ignore state_referenced_locally
	const list = level === 'h2' ? foldList() : null;
	const guide = $derived(step ?? (list?.on ? list.at === key : undefined));

	const uid = $props.id();
	const bodyId = `fold-${uid}`;
	/** The sections the address names, as written ("a,b"). */
	const named = $derived(page.url.searchParams.get('fold') ?? '');
	const isNamed = (list: string) => list.split(',').includes(key);
	// svelte-ignore state_referenced_locally
	let isOpen = $state((guide === undefined ? open : guide) || isNamed(untrack(() => named)));
	let section = $state<HTMLElement>();
	const storeKey = $derived(`ats-fold-${key}`);
	onMount(() => {
		foldAll.folds += 1;
		const saved = remembered(storeKey);
		if (show) {
			isOpen = true;
			if (level === 'h3') tick().then(() => section?.scrollIntoView({ block: 'start' }));
		} else if (isNamed(named)) isOpen = true;
		else if (guide !== undefined) isOpen = guide;
		else if (saved === 'open') isOpen = true;
		else if (saved === 'closed') isOpen = false;
		return () => {
			foldAll.folds -= 1;
		};
	});
	// A later page change that names this section (a second search from the same page) opens it too.
	// Only when what's named changes, so folding it yourself afterwards sticks.
	// svelte-ignore state_referenced_locally
	let seenNamed = named;
	$effect(() => {
		const list = named;
		if (list === seenNamed) return;
		seenNamed = list;
		if (isNamed(list)) isOpen = true;
	});
	// The page's Collapse all / Expand all (not on first draw: only when the button is pressed).
	// svelte-ignore state_referenced_locally
	let seenStamp = foldAll.stamp;
	$effect(() => {
		const stamp = foldAll.stamp;
		if (stamp === seenStamp) return;
		seenStamp = stamp;
		isOpen = foldAll.open;
		if (guide === undefined) remember(storeKey, isOpen ? 'open' : 'closed');
	});
	// A guided screen moved on: the step you are now on opens (and comes into view), the one you left folds.
	// svelte-ignore state_referenced_locally
	let seenGuide = guide;
	$effect(() => {
		const now = guide;
		if (now === seenGuide) return;
		seenGuide = now;
		if (now === undefined) return;
		isOpen = now;
		if (now) tick().then(() => section?.scrollIntoView({ block: 'nearest' }));
	});
	function toggle() {
		isOpen = !isOpen;
		if (guide === undefined) remember(storeKey, isOpen ? 'open' : 'closed');
	}
	// The note is written "// today" in many places (the older look); the slashes are dropped here.
	const noteText = $derived(note.replace(/^\/\/\s*/, ''));
</script>

<section bind:this={section} class="fold {cls}" class:sub={level === 'h3'} class:lead={guide === true} class:away={!!list && list.at !== key} data-fold={key} use:onReveal={() => (isOpen = true)}>
	<div class="head">
		<svelte:element this={level}>
			<button type="button" onclick={toggle} aria-expanded={isOpen} aria-controls={bodyId}>
				<span class="arrow" aria-hidden="true">{isOpen ? '▾' : '▸'}</span><span class="name">{title}</span>{#if noteText}<span class="note">{noteText}</span>{/if}
			</button>
		</svelte:element>
		{#if aside}{@render aside()}{/if}
	</div>
	{#if keep}
		<div id={bodyId} class="body" hidden={!isOpen}><SafePart what={title}>{@render children()}</SafePart></div>
	{:else if isOpen}
		<div id={bodyId} class="body"><SafePart what={title}>{@render children()}</SafePart></div>
	{:else}
		<div id={bodyId} hidden></div>
	{/if}
</section>

<style>
	.fold { box-sizing: border-box; min-width: 0; margin-top: var(--gap-3); padding: 0.35rem 1rem; scroll-margin-top: 4.5rem; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
	/* The step you are on, on a guided screen: its line is lit. */
	.fold.lead { border-color: var(--pick-line); }
	/* Listed beside (a PC), and not the one picked. */
	@media (min-width: 900px) { .fold.away { display: none; } }
	.fold.sub { margin-top: var(--gap-2); padding: 0.15rem 0 0; background: none; border: none; border-top: 1px solid var(--line); border-radius: 0; }
	.head { display: flex; align-items: center; justify-content: space-between; gap: var(--gap-2); min-width: 0; }
	.head :global(h2), .head :global(h3) { margin: 0; min-width: 0; }
	.head button { display: inline-flex; align-items: baseline; align-content: center; flex-wrap: wrap; column-gap: 0.5rem; min-height: var(--ctl-sm); padding: 0; border: none; background: none; color: inherit; font: inherit; text-align: left; text-transform: inherit; letter-spacing: inherit; cursor: pointer; }
	.arrow { flex: none; width: 0.9em; color: var(--muted); }
	.note { color: var(--muted); font-family: var(--font); font-size: var(--t-small); font-weight: 500; letter-spacing: 0; text-transform: none; }
	.body:not([hidden]) { padding: 0.15rem 0 0.5rem; }
	/* A first line of words sits right under its heading, not a blank line below it. */
	.body > :global(p:first-child) { margin-top: 0; }
</style>
