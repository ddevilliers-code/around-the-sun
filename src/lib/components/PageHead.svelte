<script lang="ts">
	// The title row every screen starts with (batch Z-1, 24 Dec 2026): the screen's name on the
	// left, a short line beside it (a date, a range), and the screen's own actions on the right.
	// The same spot on every screen. It also carries the one small button that folds every
	// section away or opens them all (it replaced the "Collapse all · Expand all" line of batch
	// N-1; each fold still remembers its own choice on this device).
	import type { Snippet } from 'svelte';
	import { foldAll, setAllFolds } from '#lib/fold-all.svelte.ts';

	interface Props {
		title: string;
		/** A short line beside the name: a date, a range. */
		sub?: string;
		/** A way back, for a screen that sits inside another ("Settings"). */
		back?: { href: string; label: string };
		/** The screen's own actions, on the right. */
		actions?: Snippet;
		/** Batch Z-2: the actions are one small button, so on a phone they stay beside the name instead of taking the next line. */
		inline?: boolean;
	}
	let { title, sub = '', back, actions, inline = false }: Props = $props();

	// What the button does next. The first press folds everything away.
	let folded = $state(false);
	function flip() {
		folded = !folded;
		setAllFolds(!folded);
	}
</script>

<header class="phd" class:inline>
	{#if back}<a class="back" href={back.href}>← {back.label}</a>{/if}
	<div class="row">
		<div class="name">
			<h1>{title}</h1>
			{#if sub}<span class="sub">{sub}</span>{/if}
		</div>
		<span class="sp"></span>
		{#if actions}<div class="acts">{@render actions()}</div>{/if}
		{#if foldAll.folds >= 3}
			<button type="button" class="all" onclick={flip} title={folded ? 'Open every section' : 'Fold every section away'} aria-label={folded ? 'Open every section' : 'Fold every section away'}>
				<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					{#if folded}<path d="M7 10 L12 5 L17 10 M7 14 L12 19 L17 14" />{:else}<path d="M7 5 L12 10 L17 5 M7 19 L12 14 L17 19" />{/if}
				</svg>
			</button>
		{/if}
	</div>
</header>

<style>
	.phd { padding: 0.75rem 0 0.25rem; }
	.back { display: inline-flex; align-items: center; min-height: 1.75rem; color: var(--muted); font-size: var(--t-small); text-decoration: none; }
	.back:hover { color: var(--text); }
	/* The name sits in the same spot on every screen: its box is always one control tall with the
	   name centred in that height, whether the screen's actions share the line, drop to the next
	   one (a phone), or the date wraps under a long name. */
	.row { display: flex; align-items: flex-start; flex-wrap: wrap; gap: var(--gap-2) var(--gap-3); }
	.name { box-sizing: border-box; display: flex; align-items: baseline; align-content: flex-start; flex-wrap: wrap; gap: 0 var(--gap-3); min-width: 0; min-height: var(--ctl); padding-top: calc((var(--ctl) - var(--t-title) * 1.15) / 2); }
	h1 { margin: 0; min-width: 0; font-size: var(--t-title); line-height: 1.15; overflow-wrap: anywhere; }
	.sub { color: var(--muted); font-size: var(--t-body); font-weight: 600; font-variant-numeric: tabular-nums; }
	.sp { flex: 1; }
	.acts { display: flex; align-items: center; flex-wrap: wrap; gap: var(--gap-2); min-height: var(--ctl); }
	.all { display: grid; place-items: center; flex: none; width: var(--ctl); min-height: var(--ctl); padding: 0; border-color: transparent; background: none; color: var(--muted); }
	.all:hover { color: var(--text); }
	/* On a phone the fold button stays up beside the title: a long title's date wraps under the
	   name instead of pushing the button down, and the screen's own actions take the next line. */
	@media (max-width: 599px) {
		.name { flex: 1 1 0; }
		.sp { display: none; }
		.acts { order: 1; flex: 1 1 100%; }
		.phd.inline .acts { order: 0; flex: none; }
	}
</style>
