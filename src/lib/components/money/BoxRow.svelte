<script lang="ts">
	// One box (Bills, Everyday, Now and then) on the Money dashboard (batch X-1). Closed, it shows
	// its total, a bar and one line of words. Tap it and it opens to show what's inside: each bill
	// as paid or still to come, or each category with its own bar. Whether it's open is remembered
	// on this device only. Batch X-2: a category's sub-categories are added into its row (the sums
	// do that), and listed under it here with what each has spent.
	import { onMount } from 'svelte';
	import { formatMoney, type Area } from '#lib/money.ts';
	import { rowWords, statusWord, type Box, type Clock, type Row } from '#lib/money-month.ts';
	import { boxNote, exactMoney, wholeDollars } from '#lib/money-dash.ts';
	import { remember, remembered } from '#lib/device.ts';
	import StatusBar from './StatusBar.svelte';
	import StatusIcon from './StatusIcon.svelte';
	import StatusTag from './StatusTag.svelte';

	let { box, side, clock, year }: { box: Box; side: Area; clock: Clock; year: number } = $props();

	const key = $derived(`ats-money-box-${side}-${box.id}`);
	let open = $state(false);
	onMount(() => {
		open = remembered(key) === 'open';
	});
	const toggled = (e: Event) => {
		open = (e.currentTarget as HTMLDetailsElement).open;
		remember(key, open ? 'open' : null);
	};

	const fmt = wholeDollars;
	// Where an even pace would be today: only Everyday has a pace, and only in the month we're in.
	// What a closed box flags about its insides ("1 over · 1 heading over inside").
	const flags = $derived(
		[
			box.over ? { tone: 'over', text: `${box.over} over` } : null,
			box.close ? { tone: 'warn', text: `${box.close} close to the limit` } : null,
			box.pace ? { tone: 'warn', text: `${box.pace} heading over` } : null
		].filter((f) => f !== null)
	);
	const pointer = $derived(box.id === 'everyday' && box.limit > 0 && !clock.finished && clock.day > 0 ? Math.round((box.limit * clock.day) / clock.days) : null);
	const allPaid = (r: Row) => !!r.dues?.length && r.dues.every((d) => d.paid);
	/** A bill that is part paid (3 of 5 weeks), or that came in at a different amount: both figures are shown. */
	const partPaid = (r: Row) => r.limit > 0 && r.spent > 0 && r.spent !== r.limit;
	const loud = (r: { status: string }) => r.status === 'warn' || r.status === 'over';
	// A row with nothing to add says its few words beside the figures; anything longer goes underneath.
	const longWords = (r: Row) => loud(r) || !!r.lumps?.length;
</script>

<details class="bx" bind:open ontoggle={toggled}>
	<summary>
		<span class="top">
			<span class="name">
				<svg class="chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7" /></svg>
				{box.title}
			</span>
			<span class="of" title="{formatMoney(box.spent)} spent{box.limit > 0 ? ` of ${formatMoney(box.limit)}` : ''}">
				<span class="fig">{fmt(box.spent)}</span>{#if box.limit > 0}{' '}<span class="word">of</span>{' '}<span class="fig lim">{fmt(box.limit)}</span>{/if}
			</span>
		</span>
		<StatusBar spent={box.spent} limit={box.limit} status={box.status} {pointer} />
		<span class="under">
			<span class="note" class:loud={loud(box)}>{#if loud(box)}<StatusIcon status={box.status} size={13} />{/if}<span>{boxNote(box, clock, year, fmt)}</span></span>
			{#if box.over || box.close || box.pace}
				<span class="flags">
					{#each flags as f, i (f.text)}<span><i class="sq {f.tone}"></i>{f.text}{i === flags.length - 1 ? ' inside' : ''}</span>{/each}
				</span>
			{/if}
		</span>
	</summary>
	<div class="inside" class:bills={box.id === 'bills'}>
		{#each box.rows as r (r.key)}
			{#if r.kind === 'bill'}
				<div class="bill">
					{#if r.status === 'over'}<StatusIcon status="over" size={13} />{:else}<i class="tick" class:paid={allPaid(r)}>{#if allPaid(r)}<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.6 6.3l2.2 2.2 4.6-5" /></svg>{/if}</i>{/if}
					<span class="what"><strong>{r.label}</strong>{' '}<span class="when">· {rowWords(r, year, exactMoney)}</span></span>
					<span class="amt" title="{formatMoney(r.spent)} paid{r.limit > 0 ? ` of ${formatMoney(r.limit)} due` : ''}">
						{#if partPaid(r)}<span class="fig">{exactMoney(r.spent)}</span>{' '}<span class="word">of</span>{' '}{/if}<span class="fig">{exactMoney(partPaid(r) ? r.limit : r.limit || r.spent)}</span>
					</span>
				</div>
			{:else}
				<div class="cat">
					<div class="cat-top">
						<span class="cat-name">{r.label}</span>
						<span class="cat-right">
							{#if loud(r)}<StatusTag status={r.status} text={statusWord(r)} />{:else if !longWords(r)}<span class="quiet">{rowWords(r, year, fmt)}</span>{/if}
							{#if r.kind === 'tosort'}<a class="go" href="/money/sort">Sort them</a>{/if}
							<span class="of" title="{formatMoney(r.spent)} spent{r.limit > 0 ? ` of ${formatMoney(r.limit)}` : ''}">
								<span class="fig">{fmt(r.spent)}</span>{#if r.limit > 0}{' '}<span class="word">of</span>{' '}<span class="fig lim">{fmt(r.limit)}</span>{/if}
							</span>
						</span>
					</div>
					{#if r.limit > 0}<StatusBar spent={r.spent} limit={r.limit} status={r.status} size="small" />{/if}
					{#if longWords(r)}<p class="more">{rowWords(r, year, fmt)}</p>{/if}
					{#if r.children?.length}
						<ul class="kids" aria-label="Inside {r.label}">
							{#each r.children as c (c.key)}
								<li>
									<span class="k-name">{c.label}</span>
									{#if loud(c)}<span class="k-flag"><StatusIcon status={c.status} size={12} />{statusWord(c)}</span>{/if}
									<span class="of" title="{formatMoney(c.spent)} spent{c.limit > 0 ? ` of ${formatMoney(c.limit)}` : ''}"><span class="fig">{fmt(c.spent)}</span>{#if c.limit > 0}{' '}<span class="word">of</span>{' '}<span class="fig lim">{fmt(c.limit)}</span>{/if}</span>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			{/if}
		{:else}
			<p class="quiet">Nothing in here {clock.finished ? 'that month' : 'this month'}.</p>
		{/each}
	</div>
</details>

<style>
	summary { display: block; list-style: none; cursor: pointer; }
	summary::-webkit-details-marker { display: none; }
	summary:focus-visible { outline: 2px solid var(--text); outline-offset: 4px; }
	.top { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.6rem; }
	.name { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; font-weight: 700; }
	.chev { flex: none; color: var(--muted); transition: transform 0.12s ease; }
	details[open] .chev { transform: rotate(90deg); }
	.of { white-space: nowrap; font-size: 0.9rem; }
	.of .fig { font-weight: 500; }
	.word { color: var(--muted); font-size: 0.85em; }
	.lim { color: var(--muted); }
	.under { display: flex; align-items: center; justify-content: space-between; gap: 0.25rem 0.9rem; flex-wrap: wrap; margin-top: 0.45rem; font-size: 0.8rem; color: var(--muted); }
	.note { display: inline-flex; align-items: center; gap: 0.4rem; min-width: 0; }
	.note.loud { color: var(--text); }
	.flags { display: inline-flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
	.flags span { display: inline-flex; align-items: center; gap: 0.3rem; white-space: nowrap; }
	.sq { display: inline-block; width: 8px; height: 8px; border-radius: 2px; }
	.sq.over { background: var(--over); }
	.sq.warn { background: var(--warn); }
	.inside { display: flex; flex-direction: column; gap: 0.7rem; margin: 0.75rem 0 0.15rem 0.3rem; padding-left: 0.8rem; border-left: 1px solid var(--line); }
	.inside.bills { gap: 0.5rem; }
	.bill { display: flex; align-items: baseline; gap: 0.55rem; font-size: 0.82rem; }
	.bill :global(svg) { align-self: center; }
	.tick { display: inline-block; flex: none; align-self: center; width: 12px; height: 12px; box-sizing: border-box; border: 1px solid var(--muted); border-radius: 2px; }
	.tick.paid { border-color: var(--ok); }
	.tick svg { display: block; width: 100%; height: 100%; fill: none; stroke: var(--ok); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
	.what { flex: 1 1 auto; min-width: 0; }
	.when { color: var(--muted); }
	.amt { white-space: nowrap; font-weight: 500; }
	.cat-top { display: flex; justify-content: space-between; align-items: center; gap: 0.25rem 0.5rem; flex-wrap: wrap; margin-bottom: 0.3rem; }
	.cat-name { font-size: 0.82rem; font-weight: 600; }
	.cat-right { display: inline-flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; justify-content: flex-end; }
	.cat .of { font-size: 0.82rem; }
	.quiet { font-size: 0.75rem; color: var(--muted); margin: 0; }
	.more { margin: 0.3rem 0 0; font-size: 0.75rem; color: var(--muted); }
	.kids { list-style: none; margin: 0.4rem 0 0; padding: 0 0 0 0.7rem; border-left: 1px solid var(--line); display: flex; flex-direction: column; gap: 0.25rem; }
	.kids li { display: flex; align-items: baseline; gap: 0.5rem; font-size: 0.78rem; }
	.k-name { flex: 1 1 auto; min-width: 0; color: var(--muted); }
	.k-flag { display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.72rem; white-space: nowrap; }
	.kids .of { font-size: 0.78rem; }
	.go { font-size: 0.75rem; }
	@media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
</style>
