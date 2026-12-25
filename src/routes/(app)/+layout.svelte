<script lang="ts">
	import { page, updated } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import { showHit } from '#lib/show-hit.ts';
	import TimerBar from '#lib/components/TimerBar.svelte';
	import ConsoleNav from '#lib/components/ConsoleNav.svelte';
	import { areaLabel } from '#lib/sections.ts';
	import VoiceAnywhere from '#lib/components/VoiceAnywhere.svelte';
	import AskPanel from '#lib/components/AskPanel.svelte';
	import SubTabs from '#lib/components/SubTabs.svelte';
	import SavedNote from '#lib/components/SavedNote.svelte';
	import type { LayoutProps } from './$types';
	import SafePart from '#lib/components/SafePart.svelte';
	import { onMount } from 'svelte';
	import { startScrollHold } from '#lib/scroll-hold.ts';
	import { applyParts, parseParts } from '#lib/appearance.ts';
	import DayBlocks from '#lib/components/DayBlocks.svelte';
	import { dayTurned, shortDate } from '#lib/days.ts';

	let { data, children }: LayoutProps = $props();

	// Batch L-1: a button press never throws the page back to the top.
	onMount(() => startScrollHold());

	// Batch Y-1: a search result opens the thing itself. After every page change, if the address
	// names a thing (or a section), it is opened, brought into view and outlined for a moment.
	afterNavigate((nav) => {
		if (nav.to) showHit(nav.to.url);
	});

	// Batch O-2: the status light's words.
	const status = $derived(
		!data.db.ok
			? { warn: true, short: 'Update needed', text: data.db.message }
			: data.paused
				? { warn: true, short: 'Paused', text: 'Everything is paused. AI and syncs are off until you switch them back on in Settings.' }
				: data.backup.state === 'problem'
					? { warn: true, short: 'Backup', text: data.backup.detail }
					: { warn: false, short: 'All good', text: 'All good: nothing is paused and the last backup was checked.' }
	);

	// Batch O-1: a look saved on another device shows here straight away.
	onMount(() => {
		if (data.lookParts) applyParts(document.documentElement, parseParts(data.lookParts));
	});

	// Batch Z-2: left open past the end of your day, the app would show yesterday's strip and count
	// beside this morning's time. They go, and one quiet line offers the new day (you tap it).
	let clockAt = $state<Date | null>(null);
	onMount(() => {
		const look = () => (clockAt = new Date());
		const t = setInterval(look, 60_000);
		document.addEventListener('visibilitychange', look);
		return () => {
			clearInterval(t);
			document.removeEventListener('visibilitychange', look);
		};
	});
	const dayOver = $derived(!!clockAt && !!data.readFor && dayTurned(data.readFor, clockAt));
</script>

<!-- Batch O-2: the console. Menu at the side (PC, iPad) or the bottom (phone); a top bar
     that says where you are, with the status light, the mic and Ask at its right. -->
<ConsoleNav toSortCount={data.toSortCount} developer={data.developer} backupProblem={data.backup.state === 'problem' ? data.backup.detail : ''} moneyToSort={data.moneyToSort} dayCount={dayOver ? null : data.dayCount} />

<div class="main">
<header class="top">
	<span class="where">{areaLabel(page.url.pathname)}</span>
	<!-- Batch Q-2: search. A box on a PC; on a phone a magnifier that opens the search screen.
	     A plain form, so it works even before the page's scripts load. Batch Y-1: the box
	     offers places and your things while you type (src/lib/components/SearchBox.svelte). -->
	{#if page.url.pathname !== '/search'}
		<SearchBox />
		<a class="find-link" href="/search" title="Search" aria-label="Search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg></a>
	{/if}
	<!-- Batch Z-2: your day as a small strip, with the date and time, on every screen of a PC.
	     (Today has the full strip, so it isn't repeated there. It goes to Today.) -->
	{#if data.dayStrip && !dayOver && page.url.pathname !== '/today'}
		<a class="day-mini" href="/today" title="Your day: open Today">
			<DayBlocks wake={data.dayStrip.wake} sleep={data.dayStrip.sleep} events={data.dayStrip.events} timeZone={data.dayStrip.timeZone} dayEndsAt={data.dayStrip.dayEndsAt} day={shortDate(data.dayStrip.day)} mini />
		</a>
	{/if}
	<!-- The status light: lit when all is well; amber when everything is paused or the last
	     backup has a problem. It goes to Settings, where the pause switch and backups are. -->
	<a class="status" class:warn={!!status.warn} href="/settings" title={status.text} aria-label="Status: {status.text}"><span class="lamp" aria-hidden="true"></span><span class="status-text">{status.short}</span></a>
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
{:else if dayOver}
	<!-- Batch Z-2: the day on the screen is over. The same quiet line, no alert. -->
	<button type="button" class="strip update-strip" onclick={() => location.reload()}>New day: tap to refresh</button>
{/if}

<TimerBar timer={data.timer} />

<!-- Batch Z-1: on a phone, the pages inside the area you are in, as one slim line. (On a PC the
     side menu lists them. The button that folds every section is in each screen's title row.) -->
<SubTabs />

<div class="content">
	<!-- Batch L-0: a screen that fails to draw shows a calm line; the bars and Ask keep working. -->
	<SafePart what="this screen">{@render children()}</SafePart>
</div>

</div>

<!-- Batch J-0: voice anywhere and Ask on every screen (batch O-2: both sit in the top bar). -->
<AskPanel />
<!-- Batch N-1: every save says so, even when its form closes or the message is off screen. -->
<SavedNote />
<VoiceAnywhere />

<style>
	/* The side menu's width; the page sits beside it on a PC or iPad. */
	:global(:root) { --side-w: 13.5rem; --top-h: 3.25rem; }
	@media (min-width: 900px) { .main { margin-left: var(--side-w); } }
	.top {
		position: sticky; top: 0; z-index: 3; box-sizing: border-box; height: calc(var(--top-h) + env(safe-area-inset-top));
		display: flex; align-items: center; gap: 0.75rem;
		padding: env(safe-area-inset-top) 9.2rem 0 var(--page-pad); /* room on the right for the mic and Ask */
		background: var(--bg); border-bottom: 1px solid var(--line);
	}
	.where { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--font-mono); font-size: var(--t-small); font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
	.find-link { display: none; place-items: center; width: 2.5rem; height: 2.5rem; color: var(--muted); border-radius: var(--radius); }
	@media (max-width: 899px) { .find-link { display: grid; } }
	.day-mini { display: none; flex: none; align-items: center; min-height: 2.25rem; padding: 0 0.3rem; color: var(--muted); text-decoration: none; border-radius: var(--radius); }
	.day-mini:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
	@media (min-width: 1100px) { .day-mini { display: inline-flex; } }
	.status { display: inline-flex; align-items: center; gap: 0.4rem; min-height: 2.25rem; padding: 0 0.3rem; color: var(--muted); text-decoration: none; font-size: var(--t-small); white-space: nowrap; }
	.lamp { width: 9px; height: 9px; border-radius: var(--radius); background: var(--accent); box-shadow: 0 0 var(--lit) var(--accent); }
	.status.warn { color: var(--hot-text); }
	.status.warn .lamp { background: var(--hot); box-shadow: 0 0 var(--lit) var(--hot); }
	@media (max-width: 480px) { .status:not(.warn) .status-text { display: none; } }
	/* Room below the last control for the phone's bottom bar. */
	.content { padding-bottom: 5.5rem; }
	@media (min-width: 900px) { .content { padding-bottom: 2rem; } }
	/* The notices under the top bar start at the same left edge as every screen. */
	.strip {
		display: block; box-sizing: border-box; width: calc(100% - 2 * var(--page-pad)); max-width: var(--page-wide); margin: 0.5rem var(--page-pad) 0;
		padding: 0.6rem 0.9rem; border-radius: var(--radius); font: inherit; font-size: var(--t-body); text-align: left;
	}
	.warn-strip { background: var(--danger-soft); border: 1px solid var(--danger); color: var(--text); }
	.test-strip { background: var(--hot-soft); border: 1px dashed var(--hot); color: var(--hot-text); font-family: var(--font-mono); font-size: var(--t-small); }
	.update-strip { background: var(--accent-soft); border: 1px solid var(--accent); color: var(--accent-text); cursor: pointer; min-height: 2.5rem; }
</style>
