<script lang="ts">
	// The three boxes as columns on Money's plan page (batch X-2, Dave's plan of 23 Dec 2026):
	// Bills, Everyday, Now and then, each with what is inside it. The figures are the dashboard's
	// own (src/lib/money-month.ts `sideMonth`), worked out on the server. From here you can:
	//  - change a limit where it is shown (it changes that budget line's amount and nothing else),
	//  - answer "you usually spend about …" (use it, or keep yours): a suggestion, never a change
	//    the app makes by itself,
	//  - see later costs with a suggested amount to put by (estimates from the dates alone).
	// Nothing here moves money, and no transaction is rewritten.
	import { enhance } from '$app/forms';
	import { keepForm } from '#lib/forms.ts';
	import CategoryBox from '#lib/components/CategoryBox.svelte';
	import { formatMoney } from '#lib/money.ts';
	import { shortDate } from '#lib/days.ts';
	import { rowWords, statusWord, type Box, type Row } from '#lib/money-month.ts';
	import { boxNote, exactMoney, monthWords, usualMonths, wholeDollars } from '#lib/money-dash.ts';
	import { dueMonthWords, putByAmount, roundAt, usualKey } from '#lib/money-plan.ts';
	import { billHome, budgetLineHome } from '#lib/search-links.ts';
	import type { PlanData, PlanSide } from '#lib/server/money/plan.ts';
	import StatusBar from './StatusBar.svelte';
	import StatusIcon from './StatusIcon.svelte';
	import StatusTag from './StatusTag.svelte';

	interface Props {
		plan: PlanData;
		p: PlanSide;
		today: string;
		categories: readonly string[];
	}
	let { plan, p, today, categories }: Props = $props();

	const fmt = wholeDollars;
	const clock = $derived(p.month.clock);
	const year = $derived(Number(today.slice(0, 4)));
	const when = $derived(monthWords(clock, today));
	const monthWord = $derived(plan.monthName.split(' ')[0]);
	const boxOf = (id: Box['id']) => p.month.boxes.find((b) => b.id === id) as Box;
	const bills = $derived(boxOf('bills'));
	const everyday = $derived(boxOf('everyday'));
	const later = $derived(boxOf('later'));
	/** A finished month is measured against today's limits, so it is looked at, not changed. */
	const canEdit = $derived(!clock.finished);
	/** A line added from here is dated today in the month we're in, else that month's first day. */
	const planDay = $derived(plan.isThisMonth ? today : plan.bounds.from);
	const dollars = (cents: number) => (cents / 100).toFixed(2);
	const HOW: Record<string, string> = { weekly: 'a week', fortnightly: 'a fortnight', monthly: 'a month', quarterly: 'a quarter', yearly: 'a year', once: 'one-off' };
	const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

	// Where an even pace would be today: only Everyday has a pace, and only in the month we're in.
	const pointer = $derived(everyday.limit > 0 && !clock.finished && clock.day > 0 ? Math.round((everyday.limit * clock.day) / clock.days) : null);
	const loud = (r: { status: string }) => r.status === 'warn' || r.status === 'over';
	const allPaid = (r: Row) => !!r.dues?.length && r.dues.every((d) => d.paid);
	const partPaid = (r: Row) => r.limit > 0 && r.spent > 0 && r.spent !== r.limit;
	const limited = $derived(everyday.rows.filter((r) => r.kind === 'category').length);
	const usualOver = $derived(usualMonths(p.usualMonths));
	const savedFrom = (a: { from: 'bank' | 'typed' | null; on: string | null }) => (a.from && a.on ? `${a.from === 'bank' ? 'from the bank' : 'typed by you'}, ${shortDate(a.on, year)}` : 'no balance yet');

	let newCat = $state('');
	let laterCat = $state('');
</script>

{#snippet head(b: Box, n: number, blurb: string)}
	<h3 class="mlabel">{n} · {b.title}</h3>
	<p class="mnote blurb">{blurb}</p>
	<p class="b-fig" title="{formatMoney(b.spent)} {b.id === 'bills' ? 'paid' : 'spent'}{b.limit > 0 ? ` of ${formatMoney(b.limit)}` : ''}">
		<span class="fig n">{fmt(b.spent)}</span>
		<span class="w">{b.id === 'bills' ? 'paid' : 'spent'}{#if b.limit > 0}{' '}of <span class="fig lim">{fmt(b.limit)}</span>{/if}{b.id === 'later' ? ` due ${when}` : ''}</span>
	</p>
	<StatusBar spent={b.spent} limit={b.limit} status={b.status} pointer={b.id === 'everyday' ? pointer : null} />
	<p class="b-words" class:loud={loud(b)}>{#if loud(b)}<StatusIcon status={b.status} size={13} />{/if}<span>{boxNote(b, clock, year, fmt)}</span></p>
{/snippet}

{#snippet billRow(r: Row)}
	<div class="bill">
		{#if r.status === 'over'}<StatusIcon status="over" size={13} />{:else}<i class="tick" class:paid={allPaid(r)}>{#if allPaid(r)}<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.6 6.3l2.2 2.2 4.6-5" /></svg>{/if}</i>{/if}
		<span class="what">
			{#if r.billId}<a class="name" href={billHome({ id: r.billId }, p.side)}>{r.label}</a>{:else}<strong>{r.label}</strong>{/if}
			<span class="when">{rowWords(r, year, exactMoney)}</span>
		</span>
		<span class="amt" title="{formatMoney(r.spent)} paid{r.limit > 0 ? ` of ${formatMoney(r.limit)} due` : ''}">
			{#if partPaid(r)}<span class="fig">{exactMoney(r.spent)}</span>{' '}<span class="word">of</span>{' '}{/if}<span class="fig">{exactMoney(partPaid(r) ? r.limit : r.limit || r.spent)}</span>
		</span>
	</div>
{/snippet}

{#snippet catRow(r: Row)}
	{@const lines = p.rowLines[r.key] ?? []}
	{#if r.kind === 'tosort'}
		<div class="row flat">
			<span class="r-top"><span class="r-name">{r.label}</span><span class="of" title="{formatMoney(r.spent)} spent"><span class="fig">{fmt(r.spent)}</span></span></span>
			<span class="r-words"><span>{rowWords(r, year, fmt)}. It counts in the total, with no limit of its own.</span> <a href="/money/sort?side={p.side}">Sort them</a></span>
		</div>
	{:else}
		<details class="row">
			<summary>
				<span class="r-top">
					<span class="r-name">
						<svg class="chev" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7" /></svg>
						{r.label}
					</span>
					<span class="of" title="{formatMoney(r.spent)} spent{r.limit > 0 ? ` of ${formatMoney(r.limit)}` : ''}">
						<span class="fig">{fmt(r.spent)}</span>{#if r.limit > 0}{' '}<span class="word">of</span>{' '}<span class="fig lim">{fmt(r.limit)}</span>{/if}
					</span>
				</span>
				{#if r.limit > 0}<StatusBar spent={r.spent} limit={r.limit} status={r.status} size="small" />{/if}
				<span class="r-words">{#if loud(r)}<StatusTag status={r.status} text={statusWord(r)} />{/if}<span>{rowWords(r, year, fmt)}</span></span>
			</summary>
			<div class="inside">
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
				{#if !canEdit}
					<p class="mnote">A finished month is measured against today’s limits. Step to this month to change one.</p>
				{:else if lines.length}
					<p class="lab">{lines.length === 1 ? 'Its limit' : `Its ${lines.length} budget lines`}: change an amount here.</p>
					{#each lines as l (l.id)}
						<form method="POST" action="?/lineAmount" use:enhance={keepForm} class="limit">
							<input type="hidden" name="id" value={l.id} />
							<span class="l-what">{l.item}{#if l.category && l.category.toLowerCase() !== r.label.toLowerCase() && l.category.toLowerCase() !== l.item.toLowerCase()}{' '}<span class="sub">({l.category})</span>{/if}</span>
							<span class="l-amt">
								<span class="cur" aria-hidden="true">$</span>
								<input name="amount" inputmode="decimal" value={dollars(l.cents)} aria-label="Amount for {l.item}, {l.frequency === 'once' ? 'one-off' : HOW[l.frequency]}" required />
								<span class="per">{l.frequency === 'once' ? `one-off${l.next_due ? `, due ${shortDate(l.next_due, year)}` : ', no date yet'}` : HOW[l.frequency]}</span>
							</span>
							<button class="mbtn small">Save</button>
							<a class="more" href={budgetLineHome({ id: l.id }, p.side)}>More</a>
						</form>
						{#if l.linked}<p class="mnote">{plural(l.linked, 'bill')} linked to this line: {l.linked === 1 ? 'its amount comes' : 'their amounts come'} off it here, so each bill is counted once, in Bills.</p>{/if}
					{/each}
				{:else}
					<form method="POST" action="?/saveLine" use:enhance={keepForm} class="limit">
						<input type="hidden" name="item" value={r.label} />
						<input type="hidden" name="category" value={r.label} />
						<input type="hidden" name="flow" value="expense" />
						<input type="hidden" name="area" value={p.side} />
						<span class="l-what">Give {r.label} a limit</span>
						<span class="l-amt">
							<span class="cur" aria-hidden="true">$</span>
							<input name="amount" inputmode="decimal" aria-label="A limit for {r.label}" required />
							<select name="frequency" aria-label="For each">
								<option value="monthly">a month</option>
								<option value="fortnightly">a fortnight</option>
								<option value="weekly">a week</option>
							</select>
						</span>
						<button class="mbtn small">Set it</button>
					</form>
				{/if}
			</div>
		</details>
	{/if}
{/snippet}

<div class="heading">
	<p class="mlabel">The three boxes, and what is inside each one</p>
	<p class="key" aria-label="What the colours mean">
		<span><StatusIcon status="ok" size={12} />On track</span>
		<span><StatusIcon status="warn" size={12} />Heading over</span>
		<span><StatusIcon status="over" size={12} />Over</span>
	</p>
</div>

<div class="cols">
	<!-- ============ 1 · Bills ============ -->
	<section class="mcard col" aria-label="Bills, {p.label}, {plan.monthName}">
		{@render head(bills, 1, 'Fixed costs. These come straight from your bills list, so nothing is typed twice.')}
		<div class="rows">
			{#each bills.rows as r (r.key)}
				{@render billRow(r)}
			{:else}
				<p class="mnote">No bills fall due {when}.</p>
			{/each}
		</div>
		<p class="foot"><a href="/money/plan?tab=bills&side={p.side}">Add or change a bill</a></p>
	</section>

	<!-- ============ 2 · Everyday ============ -->
	<section class="mcard col" aria-label="Everyday, {p.label}, {plan.monthName}">
		{@render head(everyday, 2, `Flexible spending. Each category gets its share, and the box is them added up${limited ? ` (${plural(limited, 'category', 'categories')} with a limit)` : ''}.`)}

		{#if canEdit && p.hints.length}
			<div class="hints">
				<p class="mlabel">Limits to check ({p.hints.length})</p>
				{#each p.hints as h (h.key)}
					<div class="hint">
						<p>
							You usually spend about <strong class="fig">{fmt(h.usual)}</strong> a month on <strong>{h.label}</strong> (an estimate: the average of {usualOver}){#if h.kind === 'none'}, and it has no limit.{:else}; your limit is <strong class="fig">{fmt(h.limit)}</strong>.{/if}
						</p>
						<div class="acts">
							{#if h.line}
								{@const to = roundAt(h.usual, h.line.frequency)}
								<form method="POST" action="?/lineAmount" use:enhance={keepForm}>
									<input type="hidden" name="id" value={h.line.id} />
									<input type="hidden" name="amount" value={dollars(to)} />
									<button class="mbtn small on">Use {exactMoney(to)} {HOW[h.line.frequency]}</button>
								</form>
							{:else if h.kind === 'none' && h.lines === 0}
								{@const to = roundAt(h.usual, 'monthly')}
								<form method="POST" action="?/saveLine" use:enhance={keepForm}>
									<input type="hidden" name="item" value={h.label} />
									<input type="hidden" name="category" value={h.label} />
									<input type="hidden" name="flow" value="expense" />
									<input type="hidden" name="frequency" value="monthly" />
									<input type="hidden" name="area" value={p.side} />
									<input type="hidden" name="amount" value={dollars(to)} />
									<button class="mbtn small on">Set {exactMoney(to)} a month</button>
								</form>
							{:else}
								<span class="mnote">{h.lines > 1 ? `It has ${h.lines} budget lines` : 'Its budget line has bills linked to it'}: open {h.label} below to change it.</span>
							{/if}
							<form method="POST" action="?/keepLimit" use:enhance={keepForm}>
								<input type="hidden" name="key" value={usualKey(p.side, h.key.slice(4), h.usual)} />
								<button class="mbtn small">{h.kind === 'none' ? 'Leave it' : 'Keep mine'}</button>
							</form>
						</div>
					</div>
				{/each}
			</div>
		{/if}

		<div class="rows">
			{#each everyday.rows as r (r.key)}
				{@render catRow(r)}
			{:else}
				<p class="mnote">Nothing here yet. Add a category with a weekly, fortnightly or monthly limit.</p>
			{/each}
		</div>
		{#if canEdit}
			<details class="addone">
				<summary>Add a category</summary>
				<form method="POST" action="?/saveLine" use:enhance={keepForm} class="fields">
					<input type="hidden" name="item" value={newCat} />
					<input type="hidden" name="flow" value="expense" />
					<input type="hidden" name="area" value={p.side} />
					<div class="field"><span class="lab">Category</span><CategoryBox name="category" bind:value={newCat} {categories} label="Category for the new limit" /></div>
					<label><span class="lab">Limit</span><input name="amount" inputmode="decimal" required /></label>
					<label><span class="lab">For each</span>
						<select name="frequency">
							<option value="monthly">Month</option>
							<option value="fortnightly">Fortnight</option>
							<option value="weekly">Week</option>
						</select></label>
					<button class="mbtn small on" disabled={!newCat.trim()}>Add it</button>
				</form>
			</details>
		{/if}
	</section>

	<!-- ============ 3 · Now and then ============ -->
	<section class="mcard col" aria-label="Now and then, {p.label}, {plan.monthName}">
		{@render head(later, 3, 'Big ones that don’t come every month. Put a bit by each month so they never hurt.')}

		<p class="mlabel sub-head">Due {when}</p>
		<div class="rows">
			{#each later.rows as r (r.key)}
				{#if r.kind === 'bill'}{@render billRow(r)}{:else}{@render catRow(r)}{/if}
			{:else}
				<p class="mnote">Nothing falls due {when}.</p>
			{/each}
		</div>

		<p class="mlabel sub-head">Coming later: saving up</p>
		{#if p.saving.costs.length}
			<ul class="saving">
				{#each p.saving.costs as c (`${c.kind}-${c.id}`)}
					<li>
						<span class="r-top">
							<span class="r-name"><a class="name" href={c.kind === 'bill' ? billHome({ id: c.id }, p.side) : budgetLineHome({ id: c.id }, p.side)}>{c.label}</a> <span class="sub">· {dueMonthWords(c.due ?? '', plan.month)}</span></span>
							<span class="of" title={formatMoney(c.cents)}><span class="fig">{exactMoney(c.cents)}</span></span>
						</span>
						<span class="track" aria-hidden="true"><span style:width="{c.cents > 0 ? Math.round((c.soFar / c.cents) * 100) : 0}%"></span></span>
						<span class="r-words"><span>Put by about {exactMoney(c.perMonth)} a month. By the end of {monthWord} you’d want about {fmt(c.soFar)} put by.</span></span>
					</li>
				{/each}
			</ul>
			<p class="mnote">Estimates, from the dates alone: each cost is spread evenly over the months before it falls due. The app doesn’t track which dollar is for what.</p>
		{:else}
			<p class="mnote">{#if canEdit}No later costs with a date yet. Add a yearly, quarterly or one-off cost and it shows here with an amount to put by each month.{:else}No later costs were on your list yet in {monthWord}: one added since wasn’t known then.{/if}</p>
		{/if}

		{#if p.saving.undated.length}
			<p class="mlabel sub-head">No date yet ({p.saving.undated.length})</p>
			<ul class="undated">
				{#each p.saving.undated as u (`${u.kind}-${u.id}`)}
					<li>
						<span class="what"><strong>{u.label}</strong> <span class="sub">· {exactMoney(u.cents)} {HOW[u.frequency]}</span></span>
						{#if canEdit}
							<form method="POST" action={u.kind === 'bill' ? '?/billDue' : '?/lineDue'} use:enhance={keepForm} class="acts">
								<input type="hidden" name="id" value={u.id} />
								<input type="date" name="next_due" aria-label="When {u.label} is next due" required />
								<button class="mbtn small">Save the date</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
			<p class="mnote">Until it has a date a later cost sits in no month’s limit and has nothing to put by.</p>
		{/if}

		<div class="tally">
			{#if p.saving.costs.length}
				<p>To put by: about <strong class="fig">{exactMoney(putByAmount(p.saving.perMonth))}</strong> a month. Wanted by the end of {monthWord}: about <strong class="fig">{fmt(p.saving.soFar)}</strong>. Both are estimates.</p>
			{/if}
			{#if p.savings && p.savings.cents !== null}
				<p>
					Your savings {p.savings.accounts.length === 1 ? 'account holds' : 'accounts hold'} <strong class="fig" title={formatMoney(p.savings.cents)}>{fmt(p.savings.cents)}</strong>
					<span class="sub">({#each p.savings.accounts as a, i (i)}{i ? '; ' : ''}{a.label}{a.cents === null ? '' : ` ${fmt(a.cents)}`}, {savedFrom(a)}{/each}).</span>
				</p>
			{:else if p.savings}
				<!-- A balance nobody has given yet is said in words: never a made-up $0. -->
				<p class="sub">Your savings {p.savings.accounts.length === 1 ? 'account has' : 'accounts have'} no balance yet ({p.savings.accounts.map((a) => a.label).join('; ')}). Type one in <a href="/money/setup">Setup</a>, or connect the bank feed, and what {p.savings.accounts.length === 1 ? 'it holds' : 'they hold'} shows here.</p>
			{:else}
				<p class="sub">No account on this side has the Savings job yet. Give one that job on <a href="/money/setup">Setup</a> and what it holds shows here.</p>
			{/if}
		</div>

		{#if canEdit}
			<details class="addone">
				<summary>Add one</summary>
				<form method="POST" action="?/saveLine" use:enhance={keepForm} class="fields">
					<input type="hidden" name="flow" value="expense" />
					<input type="hidden" name="area" value={p.side} />
					<label><span class="lab">What is it?</span><input name="item" maxlength="80" required placeholder="e.g. Car rego" /></label>
					<div class="field"><span class="lab">Category</span><CategoryBox name="category" bind:value={laterCat} {categories} label="Category for the later cost" /></div>
					<label><span class="lab">Amount</span><input name="amount" inputmode="decimal" required /></label>
					<label><span class="lab">How often</span>
						<select name="frequency">
							<option value="yearly">Yearly</option>
							<option value="quarterly">Quarterly</option>
							<option value="once">One-off (on a date)</option>
						</select></label>
					<label><span class="lab">When it’s next due</span><input type="date" name="next_due" min={planDay} /></label>
					<button class="mbtn small on">Add it</button>
				</form>
				<p class="mnote">A one-off cost needs its date. A yearly or quarterly one can get its date later, but it counts in no month until it has one.</p>
			</details>
		{/if}
	</section>
</div>

<style>
	.heading { display: flex; align-items: center; justify-content: space-between; gap: 0.3rem 1rem; flex-wrap: wrap; margin: 0.35rem 0 -0.15rem; }
	.key { margin: 0; display: inline-flex; gap: 0.9rem; flex-wrap: wrap; font-size: 0.78rem; color: var(--muted); }
	.key span { display: inline-flex; align-items: center; gap: 0.3rem; white-space: nowrap; }
	.cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.9rem; align-items: start; }
	@media (max-width: 1099px) { .cols { grid-template-columns: minmax(0, 1fr); } }
	.col { display: flex; flex-direction: column; gap: 0.6rem; }
	h3 { color: var(--text); }
	.blurb { min-height: 2.2em; }
	.b-fig { margin: 0.2rem 0 0; display: flex; align-items: baseline; gap: 0.45rem; flex-wrap: wrap; }
	.n { font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1; }
	.w { font-size: 0.85rem; color: var(--muted); }
	.lim { color: var(--text); font-weight: 600; }
	.b-words { margin: 0; display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem; color: var(--muted); }
	.b-words.loud { color: var(--text); }
	.sub-head { margin-top: 0.5rem; }
	.rows { display: flex; flex-direction: column; border-top: 1px solid var(--line); }
	.rows > :global(*) { border-bottom: 1px solid var(--line); }
	.rows > .mnote { padding: 0.6rem 0; }

	.bill { display: flex; align-items: center; gap: 0.6rem; padding: 0.55rem 0; font-size: 0.85rem; }
	.tick { display: inline-block; flex: none; width: 13px; height: 13px; box-sizing: border-box; border: 1px solid var(--muted); border-radius: 2px; }
	.tick.paid { border-color: var(--ok); background: var(--ok); }
	.tick svg { display: block; width: 100%; height: 100%; fill: none; stroke: var(--panel); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
	.what { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 0.1rem; }
	.name { font-weight: 700; color: var(--text); text-decoration: none; }
	.name:hover, .name:focus-visible { text-decoration: underline; }
	.when { font-size: 0.76rem; color: var(--muted); }
	.amt { white-space: nowrap; font-weight: 500; }
	.word { color: var(--muted); font-size: 0.85em; }

	.row { padding: 0.6rem 0; }
	.row summary { display: flex; flex-direction: column; gap: 0.35rem; list-style: none; cursor: pointer; }
	.row summary::-webkit-details-marker { display: none; }
	.row summary:focus-visible { outline: 2px solid var(--text); outline-offset: 3px; }
	.row.flat { display: flex; flex-direction: column; gap: 0.35rem; }
	.r-top { display: flex; justify-content: space-between; align-items: baseline; gap: 0.25rem 0.6rem; flex-wrap: wrap; }
	.r-name { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.88rem; font-weight: 700; min-width: 0; }
	.chev { flex: none; color: var(--muted); transition: transform 0.12s ease; }
	details[open] > summary .chev { transform: rotate(90deg); }
	.of { white-space: nowrap; font-size: 0.85rem; }
	.of .fig { font-weight: 500; }
	.of .lim { color: var(--muted); font-weight: 500; }
	.r-words { display: flex; align-items: center; gap: 0.3rem 0.5rem; flex-wrap: wrap; font-size: 0.76rem; color: var(--muted); }
	.inside { margin: 0.6rem 0 0.2rem 0.3rem; padding-left: 0.8rem; border-left: 1px solid var(--line); display: flex; flex-direction: column; gap: 0.5rem; }
	.kids { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.3rem; }
	.kids li { display: flex; align-items: baseline; gap: 0.5rem; font-size: 0.8rem; }
	.k-name { flex: 1 1 auto; min-width: 0; }
	.k-flag { display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.74rem; white-space: nowrap; }
	.lab { margin: 0; font-size: 0.78rem; color: var(--muted); }
	.limit { display: flex; align-items: center; gap: 0.4rem 0.6rem; flex-wrap: wrap; font-size: 0.82rem; }
	.l-what { flex: 1 1 8rem; min-width: 0; font-weight: 600; }
	.l-amt { display: inline-flex; align-items: center; gap: 0.3rem; }
	.l-amt input { width: 6.2rem; }
	.cur, .per { color: var(--muted); font-size: 0.8rem; white-space: nowrap; }
	.more { font-size: 0.78rem; }
	input:not([type='hidden']), select { font: inherit; min-height: 2.25rem; box-sizing: border-box; padding: 0 0.45rem; border: 1px solid var(--line); border-radius: var(--radius); }
	.mbtn.small { min-height: 2.25rem; font-size: 0.8rem; }
	.mbtn:disabled { opacity: 0.55; cursor: default; }

	.hints { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.7rem; display: flex; flex-direction: column; gap: 0.6rem; }
	.hint { display: flex; flex-direction: column; gap: 0.45rem; }
	.hint + .hint { border-top: 1px solid var(--line); padding-top: 0.6rem; }
	.hint p { margin: 0; font-size: 0.82rem; }
	.acts { display: inline-flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }

	.saving, .undated { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
	.saving li { display: flex; flex-direction: column; gap: 0.35rem; padding: 0.6rem 0; border-bottom: 1px solid var(--line); }
	.undated li { display: flex; align-items: center; justify-content: space-between; gap: 0.4rem 0.8rem; flex-wrap: wrap; padding: 0.55rem 0; border-bottom: 1px solid var(--line); font-size: 0.82rem; }
	.undated .what { flex: 1 1 9rem; }
	.track { display: block; height: 6px; background: var(--track); border-radius: 2px; }
	.track span { display: block; height: 100%; border-radius: 2px; background: var(--data); }
	.sub { color: var(--muted); font-weight: 400; }
	.tally { display: flex; flex-direction: column; gap: 0.35rem; font-size: 0.82rem; }
	.tally p { margin: 0; }
	.foot { margin: 0.2rem 0 0; font-size: 0.82rem; font-weight: 700; }
	.addone summary { cursor: pointer; font-size: 0.82rem; font-weight: 700; text-decoration: underline; text-underline-offset: 0.15em; }
	.addone summary:focus-visible { outline: 2px solid var(--text); outline-offset: 3px; }
	.addone summary::before { content: '+ '; }
	.fields { display: flex; align-items: flex-end; gap: 0.6rem; flex-wrap: wrap; margin: 0.6rem 0 0.4rem; }
	.fields label, .fields .field { flex: 1 1 9rem; min-width: 0; display: flex; flex-direction: column; gap: 0.2rem; }
	.fields input:not([type='hidden']), .fields select { width: 100%; }
	@media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
</style>
