<script lang="ts">
	import { page, updated } from '$app/state';
	import TimerBar from '#lib/components/TimerBar.svelte';
	import SectionWheel from '#lib/components/SectionWheel.svelte';
	import VoiceAnywhere from '#lib/components/VoiceAnywhere.svelte';
	import AskPanel from '#lib/components/AskPanel.svelte';
	import FoldAll from '#lib/components/FoldAll.svelte';
	import SavedNote from '#lib/components/SavedNote.svelte';
	import type { LayoutProps } from './$types';
	import SafePart from '#lib/components/SafePart.svelte';
	import { onMount } from 'svelte';
	import { startScrollHold } from '#lib/scroll-hold.ts';
	import { applyParts, parseParts } from '#lib/appearance.ts';

	let { data, children }: LayoutProps = $props();

	// Batch L-1: a button press never throws the page back to the top.
	onMount(() => startScrollHold());

	// Batch O-1: a look saved on another device shows here straight away.
	onMount(() => {
		if (data.lookParts) applyParts(document.documentElement, parseParts(data.lookParts));
	});
</script>

<header>
	<span class="name">Around the Sun</span>
	<nav class="small-links">
		<a href="/settings" aria-current={page.url.pathname === '/settings' ? 'page' : undefined}>
			{#if data.backup.state === 'problem'}<span class="dot" title={data.backup.detail} aria-label={data.backup.detail}></span>{/if}Settings
		</a>
		<a href="/safety" aria-current={page.url.pathname === '/safety' ? 'page' : undefined}>Safety</a>
		{#if data.developer}<a href="/dev" aria-current={page.url.pathname === '/dev' ? 'page' : undefined}>Dev</a>{/if}
		<!-- Log out lives at the bottom of Settings now, with a "Log out?" check (batch I-0). -->
	</nav>
</header>

{#if data.testVersion}
	<!-- Batch K-0: a private test version on Vercel, on the TEST database. -->
	<p class="strip test-strip" role="note">Test version: test data only. Your real app is unchanged.</p>
{/if}
{#if !data.db.ok}
	<!-- Batch E-0: a missing database update shows as a clear to-do, not empty lists. -->
	<p class="strip warn-strip" role="alert">{data.db.message}</p>
{/if}
{#if updated.current}
	<!-- Batch E-0: a new version is out. One quiet line, no alert (the app is silent). -->
	<button type="button" class="strip update-strip" onclick={() => location.reload()}>Update ready: tap to refresh</button>
{/if}

<TimerBar timer={data.timer} />

<div class="content">
	<FoldAll />
	<!-- Batch L-0: a screen that fails to draw shows a calm line; the bars and Ask keep working. -->
	<SafePart what="this screen">{@render children()}</SafePart>
</div>

<SectionWheel toSortCount={data.toSortCount} favourites={data.wheelFavourites} />
<!-- Batch J-0: voice anywhere. A 🎤 beside any text box, and Ask on every screen. -->
<AskPanel />
<!-- Batch N-1: every save says so, even when its form closes or the message is off screen. -->
<SavedNote />
<VoiceAnywhere />

<style>
	header {
		display: flex; justify-content: space-between; align-items: center; gap: 0.75rem;
		max-width: 72rem; margin: 0 auto; padding: 0.75rem 1.25rem;
		padding-top: max(0.75rem, env(safe-area-inset-top));
	}
	.name { font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; font-size: 0.8rem; white-space: nowrap; }
	.small-links { display: flex; gap: 0.25rem; align-items: center; font-family: var(--font-mono); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.06em; }
	/* Easy to hit with a thumb: at least 36px tall (batch I-0). */
	.small-links a { color: var(--muted); text-decoration: none; display: inline-flex; align-items: center; min-height: 36px; padding: 0 0.5rem; }
	.small-links a[aria-current='page'] { color: var(--accent-text); }
	/* Room below the last control for Ask and the 🎤 above it (batch N-2). */
	.content { padding-bottom: 7.5rem; }
	.strip {
		display: block; box-sizing: border-box; width: calc(100% - 2.5rem); max-width: 69.5rem; margin: 0 auto 0.5rem;
		padding: 0.6rem 0.9rem; border-radius: var(--radius); font: inherit; font-size: 0.9rem; text-align: left;
	}
	.warn-strip { background: var(--danger-soft); border: 1px solid var(--danger); color: var(--text); }
	.test-strip { background: var(--hot-soft); border: 1px dashed var(--hot); color: var(--hot-text); font-family: var(--font-mono); font-size: 0.8rem; }
	.update-strip { background: var(--accent-soft); border: 1px solid var(--accent); color: var(--accent-text); cursor: pointer; min-height: 2.5rem; }
	.dot { display: inline-block; width: 7px; height: 7px; background: var(--hot); margin-right: 0.35rem; vertical-align: middle; }
</style>
