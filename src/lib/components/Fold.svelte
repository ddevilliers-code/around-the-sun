<script lang="ts">
	// A section that can be folded away (batch B; every section folds from batch N-0).
	// Tap the heading to fold or unfold it. Remembered on this device only (not saved anywhere else).
	// `level="h3"` makes a smaller fold inside a bigger one. `keep` hides the inside instead of
	// removing it, for forms that must keep what you typed while folded.
	// Batch Y-1: the address can name sections to open ("?fold=settings-alerts"), which is how
	// search lands on one; and a search result being shown inside a fold opens it. Both are for
	// this visit only: neither is remembered.
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import { remember, remembered } from '#lib/device.ts';
	import { onReveal } from '#lib/show-hit.ts';
	import { foldAll } from '#lib/fold-all.svelte.ts';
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
		children: Snippet;
	}
	let { key, title, note = '', open = true, level = 'h2', class: cls = '', keep = false, show = false, aside, children }: Props = $props();

	const uid = $props.id();
	const bodyId = `fold-${uid}`;
	/** The sections the address names, as written ("a,b"). */
	const named = $derived(page.url.searchParams.get('fold') ?? '');
	const isNamed = (list: string) => list.split(',').includes(key);
	// svelte-ignore state_referenced_locally
	let isOpen = $state(open || isNamed(untrack(() => named)));
	let section = $state<HTMLElement>();
	const storeKey = $derived(`ats-fold-${key}`);
	onMount(() => {
		foldAll.folds += 1;
		const saved = remembered(storeKey);
		if (show) {
			isOpen = true;
			if (level === 'h3') tick().then(() => section?.scrollIntoView({ block: 'start' }));
		} else if (isNamed(named)) isOpen = true;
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
		remember(storeKey, isOpen ? 'open' : 'closed');
	});
	function toggle() {
		isOpen = !isOpen;
		remember(storeKey, isOpen ? 'open' : 'closed');
	}
</script>

<section bind:this={section} class="fold {cls}" class:sub={level === 'h3'} data-fold={key} use:onReveal={() => (isOpen = true)}>
	<div class="head">
		<svelte:element this={level}>
			<button type="button" onclick={toggle} aria-expanded={isOpen} aria-controls={bodyId}>
				<span class="arrow" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>{title}{#if note}<span class="note">{note}</span>{/if}
			</button>
		</svelte:element>
		{#if aside}{@render aside()}{/if}
	</div>
	{#if keep}
		<div id={bodyId} hidden={!isOpen}><SafePart what={title}>{@render children()}</SafePart></div>
	{:else if isOpen}
		<div id={bodyId}><SafePart what={title}>{@render children()}</SafePart></div>
	{:else}
		<div id={bodyId} hidden></div>
	{/if}
</section>

<style>
	.fold { margin-top: 1.25rem; scroll-margin-top: 4.5rem; }
	.fold.sub { margin-top: 0.6rem; }
	.head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; }
	.head :global(h2), .head :global(h3) { margin: 0 0 0.4rem; }
	.head button { font: inherit; color: inherit; background: none; border: none; padding: 0; cursor: pointer; text-align: left; text-transform: inherit; letter-spacing: inherit; min-height: 2rem; }
	.arrow { display: inline-block; width: 1.1em; color: var(--muted); }
	.note { margin-left: 0.4rem; color: var(--muted); font-weight: 400; }
</style>
