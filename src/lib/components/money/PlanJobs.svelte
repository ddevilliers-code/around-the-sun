<script lang="ts">
	// "Every dollar gets a job" on Money's plan page (batch X-2, Dave's plan of 23 Dec 2026). One
	// side, one month: the real money that has landed, the jobs it already has (tax to put aside,
	// the three boxes, anything already spent outside the plan, savings you marked) and what has
	// no job yet. The sum is src/lib/money-plan.ts `monthJobs`, worked out on the server; the
	// dashboard's "spare" line is the same figure. Nothing here moves money: giving money a job
	// adds a one-off budget line for the month, through the same "save a budget line" form as
	// the list below. Less landed than the plan needs is said plainly, with no colour.
	import { enhance } from '$app/forms';
	import { keepFormThen } from '#lib/forms.ts';
	import CategoryBox from '#lib/components/CategoryBox.svelte';
	import { formatMoney, fyLabel } from '#lib/money.ts';
	import { shortDate } from '#lib/days.ts';
	import { exactMoney, inWords, monthWords, usualMonths, wholeDollars } from '#lib/money-dash.ts';
	import { PUT_BY_ITEM, SAVINGS_CATEGORY, dueNowWords, jobsHeadline, putByAmount, putByWords } from '#lib/money-plan.ts';
	import type { PlanData, PlanSide } from '#lib/server/money/plan.ts';

	interface Props {
		plan: PlanData;
		p: PlanSide;
		today: string;
		categories: readonly string[];
	}
	let { plan, p, today, categories }: Props = $props();

	const fmt = wholeDollars;
	const j = $derived(p.jobs);
	const clock = $derived(p.month.clock);
	const business = $derived(p.side === 'business');
	const when = $derived(monthWords(clock, today));
	const monthWord = $derived(plan.monthName.split(' ')[0]);
	/** A line added from here is dated today in the month we're in, else that month's first day. */
	const planDay = $derived(plan.isThisMonth ? today : plan.bounds.from);
	const dollars = (cents: number) => (cents / 100).toFixed(2);

	// The jobs, in the order they are handed out. How strong each one's tint is stays with the job
	// itself (never its place in the row), so a job that drops out doesn't repaint the others.
	type Seg = { id: string; label: string; cents: number; note: string; tint: number };
	const segs = $derived.by((): Seg[] => {
		const out: Seg[] = [];
		if (j.tax !== null && (business || j.tax > 0))
			out.push({ id: 'tax', label: business ? 'Tax and super to put aside' : 'Tax top-up to put aside', cents: j.tax, note: `An estimate, from the Tax page, on what landed ${when}. ${business ? 'The business’s first job.' : 'The part of Centrelink’s tax that isn’t taken out already.'}`, tint: 100 });
		if (j.movedOut > 0) out.push({ id: 'moved', label: business ? 'Paid yourself' : 'Put into the business', cents: j.movedOut, note: `Moved to ${business ? 'your personal accounts' : 'the business'}. Not a cost, but no longer here to hand out.`, tint: 86 });
		out.push({ id: 'bills', label: 'Bills', cents: j.boxes.bills, note: 'What falls due this month, from your bills list.', tint: 72 });
		out.push({ id: 'everyday', label: 'Everyday', cents: j.boxes.everyday, note: 'Your weekly to monthly limits, as a month’s worth.', tint: 60 });
		out.push({ id: 'later', label: 'Now and then', cents: j.boxes.later, note: 'Quarterly, yearly and one-off costs that fall due this month.', tint: 50 });
		if (j.outside > 0) out.push({ id: 'outside', label: 'Already spent outside the plan', cents: j.outside, note: 'Spending over a limit, or on something that has no limit. It has gone, so it isn’t shown as free.', tint: 40 });
		if (j.setAside > 0) out.push({ id: 'aside', label: 'Savings and put by', cents: j.setAside, note: 'What you have marked for savings this month. A note only: nothing is moved.', tint: 32 });
		return out;
	});
	const tint = (pct: number) => `color-mix(in srgb, var(--data) ${pct}%, var(--panel))`;
	const drawn = $derived(segs.filter((s) => s.cents > 0));
	/** Where "what has landed" falls along the bar when the plan needs more than that. */
	const landedAt = $derived(j.left < 0 && j.in > 0 && j.jobs > 0 ? Math.round((j.in / j.jobs) * 1000) / 10 : null);

	// ---- give it a job: three choices, each a one-off budget line for this month ----
	let giving = $state<'' | 'limit' | 'cost' | 'save'>('');
	// What worked is kept here, because the form that did it goes away. A save that failed stays in
	// its own form, which is still on screen and says so beside its button.
	let said = $state('');
	// "Take it back" asks first. The page moves when something is saved, so a quick second tap could
	// land on it; and where the first button was, the second step shows "Keep it", never "Yes".
	let taking = $state('');
	const done = keepFormThen((s) => {
		said = s && !s.bad ? s.text : '';
		taking = '';
		if (s && !s.bad) giving = '';
	});
	const limitRows = $derived(p.month.boxes.filter((b) => b.id !== 'bills').flatMap((b) => b.rows.filter((r) => r.kind === 'category').map((r) => r.label)));
	let raiseCat = $state('');
	let costCat = $state('');
	const canAdd = $derived(!clock.finished);
	/** Later costs falling due this month are named while the month is still open... */
	const dueSaid = $derived(p.dueNow.length > 0 && !clock.finished);
	/** ...out in the open only when this month's own money doesn't cover the plan, or none has landed yet. */
	const dueOpen = $derived(dueSaid && (j.in <= 0 || j.left < 0));
	const leftDollars = $derived(j.left > 0 ? dollars(j.left) : '');

	// ---- saving up: one suggestion a month, counted only once you add it ----
	const putBy = $derived(canAdd ? putByWords(p.saving, plan.month, exactMoney) : '');
	const hasPutBy = $derived(p.aside.some((a) => a.putBy));

	/** What was added for this month only, so each can be taken back. */
	const added = $derived([
		...p.extras.map((e) => ({ id: e.id, label: e.item, sub: `${e.category || 'no category'} · ${shortDate(e.due)}`, cents: e.cents })),
		...p.aside.filter((a) => a.once).map((a) => ({ id: a.id, label: a.item, sub: a.putBy ? 'for later costs' : 'savings', cents: a.cents }))
	]);
</script>

<section class="mcard jobs side-edge" aria-label="Every dollar gets a job: {p.label}, {plan.monthName}">
	<div class="head">
		<h2 class="mlabel side-mark">Every dollar gets a job</h2>
		<p class="mnote">Money that has landed {when} is handed out to the three boxes. Whatever is left over needs a job too.</p>
	</div>

	<div class="top">
		<div class="say">
			<p class="line" title="{formatMoney(j.jobs)} in jobs, {formatMoney(j.in)} landed">{jobsHeadline(j, clock, fmt)}</p>
			<p class="mnote">
				{#if j.in > 0}{clock.finished ? 'Landed' : 'Landed so far'}: {inWords(p.moneyIn, p.side, fmt)}.{:else}Real money only: nothing is guessed before it lands.{/if}
			</p>
		</div>
		<div class="left" title={formatMoney(Math.abs(j.left))}>
			{#if j.in <= 0}
				<p class="need"><span class="fig n">{fmt(j.jobs)}</span> <span class="w">planned {when}</span></p>
			{:else if j.left > 0}
				<p class="need"><span class="fig n">{fmt(j.left)}</span> <span class="w">{clock.finished ? 'had no job' : 'still needs a job'}</span></p>
			{:else if j.left === 0}
				<p class="need"><span class="w strong">Every dollar has a job</span></p>
			{:else}
				<p class="need"><span class="fig n">{fmt(-j.left)}</span> <span class="w">short</span></p>
			{/if}
			{#if canAdd}
				<button type="button" class="mbtn" class:on={!!giving} aria-expanded={!!giving} onclick={() => (giving = giving ? '' : j.left > 0 ? 'limit' : 'cost')}>{j.left > 0 ? 'Give it a job' : 'Add to this month'}</button>
			{/if}
		</div>
	</div>

	{#if j.left < 0 && j.in > 0}
		<p class="short">
			{clock.finished ? 'Less came in than the plan needed.' : 'Less has landed so far than the plan needs. That is not a judgement: the month’s money may not all be in yet.'}
			{#if p.usualIn && !clock.finished}{' '}A usual month brings in about {fmt(p.usualIn.cents)} (an estimate: the average of {usualMonths(p.usualIn.months)}).{/if}
		</p>
	{/if}

	{#if drawn.length || j.left > 0}
		<div class="bar" aria-hidden="true">
			{#each drawn as s (s.id)}<span class="seg" style:flex-grow={s.cents} style:background={tint(s.tint)}></span>{/each}
			{#if j.left > 0}<span class="seg none" style:flex-grow={j.left}></span>{/if}
			{#if landedAt !== null}<span class="landed" style:left="{landedAt}%"></span>{/if}
		</div>
	{/if}
	<!-- The parts are shown to the cent, so they always add up to what has landed (whole dollars could be a dollar out). -->
	<ul class="legend">
		{#each segs as s (s.id)}
			<li title={s.note}><i class="sq" style:background={tint(s.tint)}></i>{s.label} <span class="fig" title={formatMoney(s.cents)}>{exactMoney(s.cents)}</span></li>
		{/each}
		{#if j.left > 0}<li><i class="sq none"></i>No job yet <span class="fig" title={formatMoney(j.left)}>{exactMoney(j.left)}</span></li>{/if}
		{#if landedAt !== null}<li><i class="mark"></i>What has landed <span class="fig" title={formatMoney(j.in)}>{exactMoney(j.in)}</span></li>{/if}
	</ul>

	<!-- The month a big cost falls due is the month the plan reads short, even when it was saved for: say why, and where
	     that money is. Out in the open when the month's own money doesn't cover the plan (or none has landed yet);
	     otherwise it sits inside "How this adds up", so the card stays calm. -->
	{#snippet dueNote()}
		<p class="mnote due-now">
			<strong>Falling due {when}:</strong> {dueNowWords(p.dueNow, exactMoney)}. {p.dueNow.length === 1 ? 'It doesn’t' : 'They don’t'} come every month, so the plan counts {p.dueNow.length === 1 ? 'it' : 'them'} in full. Money you put by for {p.dueNow.length === 1 ? 'it' : 'them'} is in your savings: the app doesn’t track which dollar is for what, and moves nothing.
		</p>
	{/snippet}
	{#if dueOpen}{@render dueNote()}{/if}

	<details class="adds">
		<summary>How this adds up</summary>
		<dl class="sum">
			<dt>{clock.finished ? 'Landed' : 'Landed so far'} {when}</dt>
			<dd class="fig">{formatMoney(j.in)}</dd>
			{#each segs as s (s.id)}
				<dt class="job">{s.label}<span class="why">{s.note}</span></dt>
				<dd class="fig">− {formatMoney(s.cents)}</dd>
			{/each}
			{#if j.tax === null}
				<dt class="job">Tax to put aside<span class="why">Not worked out for this month: the Tax page covers the financial year we are in ({fyLabel(plan.taxYear)}), and this month is outside it.</span></dt>
				<dd>not counted</dd>
			{/if}
			<dt class="total">{j.left >= 0 ? 'No job yet' : 'Short of the plan'}</dt>
			<dd class="fig total">{formatMoney(Math.abs(j.left))}</dd>
		</dl>
		{#if dueSaid && !dueOpen}{@render dueNote()}{/if}
		<p class="mnote">Each side is planned by itself: Personal and the business are never added together. Money in other currencies and moves between your own accounts on the same side are left out.</p>
	</details>

	{#if putBy && !hasPutBy}
		<form method="POST" action="?/saveLine" use:enhance={done} class="suggest">
			<input type="hidden" name="item" value={PUT_BY_ITEM} />
			<input type="hidden" name="category" value={SAVINGS_CATEGORY} />
			<input type="hidden" name="flow" value="transfer" />
			<input type="hidden" name="frequency" value="once" />
			<input type="hidden" name="area" value={p.side} />
			<input type="hidden" name="next_due" value={planDay} />
			<input type="hidden" name="amount" value={dollars(putByAmount(p.saving.perMonth))} />
			<span class="what"><strong>Suggested:</strong> {putBy}. An estimate from the dates, so the big ones never hurt.</span>
			<button class="mbtn small">Add it</button>
		</form>
	{/if}

	{#if giving}
		<div class="give" role="group" aria-label="Give money a job">
			<div class="pick" role="group" aria-label="What kind of job">
				<button type="button" class="mbtn small" class:on={giving === 'limit'} onclick={() => (giving = 'limit')}>Raise a limit this month</button>
				<button type="button" class="mbtn small" class:on={giving === 'cost'} onclick={() => (giving = 'cost')}>Add a one-off cost</button>
				<button type="button" class="mbtn small" class:on={giving === 'save'} onclick={() => (giving = 'save')}>Mark it for savings</button>
			</div>
			{#if giving === 'limit'}
				{#if limitRows.length}
					<form method="POST" action="?/saveLine" use:enhance={done} class="fields">
						<input type="hidden" name="item" value={raiseCat ? `Extra for ${raiseCat} (${monthWord})` : ''} />
						<input type="hidden" name="flow" value="expense" />
						<input type="hidden" name="frequency" value="once" />
						<input type="hidden" name="area" value={p.side} />
						<input type="hidden" name="next_due" value={planDay} />
						<label><span class="lab">Which limit</span>
							<select name="category" bind:value={raiseCat} required>
								<option value="">Pick a category</option>
								{#each limitRows as c (c)}<option value={c}>{c}</option>{/each}
							</select></label>
						<label><span class="lab">How much more, this month only</span><input name="amount" inputmode="decimal" value={leftDollars} required /></label>
						<button class="mbtn on" disabled={!raiseCat}>Raise it</button>
					</form>
					<p class="mnote">That category’s limit goes up for {monthWord} only. Next month it is back to normal.</p>
				{:else}
					<p class="mnote">There are no category limits on this side yet. Add one in Everyday or Now and then below, or add a one-off cost.</p>
				{/if}
			{:else if giving === 'cost'}
				<form method="POST" action="?/saveLine" use:enhance={done} class="fields">
					<input type="hidden" name="flow" value="expense" />
					<input type="hidden" name="frequency" value="once" />
					<input type="hidden" name="area" value={p.side} />
					<label><span class="lab">What is it?</span><input name="item" maxlength="80" required placeholder="e.g. New tyres" /></label>
					<div class="field"><span class="lab">Category</span><CategoryBox name="category" bind:value={costCat} {categories} label="Category for the one-off cost" /></div>
					<label><span class="lab">Amount</span><input name="amount" inputmode="decimal" value={leftDollars} required /></label>
					<label><span class="lab">When it’s due</span><input type="date" name="next_due" value={planDay} required /></label>
					<button class="mbtn on">Add the cost</button>
				</form>
				<p class="mnote">A one-off cost counts in the month it falls due. Dated later than {monthWord}, it shows under “Coming later: saving up”.</p>
			{:else}
				<form method="POST" action="?/saveLine" use:enhance={done} class="fields">
					<input type="hidden" name="category" value={SAVINGS_CATEGORY} />
					<input type="hidden" name="flow" value="transfer" />
					<input type="hidden" name="frequency" value="once" />
					<input type="hidden" name="area" value={p.side} />
					<input type="hidden" name="next_due" value={planDay} />
					<label><span class="lab">Call it</span><input name="item" maxlength="80" required value="Savings ({monthWord})" /></label>
					<label><span class="lab">How much</span><input name="amount" inputmode="decimal" value={leftDollars} required /></label>
					<button class="mbtn on">Mark it</button>
				</form>
				<p class="mnote">This is a note in your plan, so the money stops showing as free. Nothing is moved: do the transfer yourself in your bank.</p>
			{/if}
		</div>
	{/if}
	{#if said}<p class="said" role="status">{said}</p>{/if}

	{#if added.length}
		<div class="added">
			<p class="mlabel">Added for {monthWord} only</p>
			<ul>
				{#each added as a (a.id)}
					<li>
						<span class="what"><strong>{a.label}</strong> <span class="sub">· {a.sub}</span></span>
						<span class="fig" title={formatMoney(a.cents)}>{exactMoney(a.cents)}</span>
						{#if taking === a.id}
							<form method="POST" action="?/deleteLine" use:enhance={done} class="sure">
								<input type="hidden" name="id" value={a.id} />
								<button class="mbtn small">Yes, take it back</button>
								<button type="button" class="mbtn small" onclick={() => (taking = '')}>Keep it</button>
							</form>
						{:else}
							<button type="button" class="mbtn small" onclick={() => (taking = a.id)} aria-label="Take back {a.label}">Take it back</button>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</section>

<style>
	.jobs { display: flex; flex-direction: column; gap: 0.85rem; }
	.head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.3rem 1.5rem; flex-wrap: wrap; }
	h2 { color: var(--text); }
	.top { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem 1.5rem; flex-wrap: wrap; }
	.say { flex: 1 1 18rem; min-width: 0; }
	.line { margin: 0 0 0.25rem; font-size: 1.1rem; font-weight: 700; }
	.left { display: flex; align-items: center; gap: 0.5rem 0.9rem; flex-wrap: wrap; }
	.need { margin: 0; display: flex; align-items: baseline; gap: 0.5rem; }
	.n { font-size: 1.9rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1; }
	.w { font-size: 0.95rem; font-weight: 700; }
	.w.strong { font-size: 1.05rem; }
	.short { margin: 0; font-size: 0.85rem; color: var(--muted); }
	.bar { position: relative; display: flex; gap: 2px; height: 14px; }
	.seg { flex: 1 1 0; min-width: 3px; border-radius: 2px; }
	.seg.none, .sq.none { background: none; border: 1px dashed var(--muted); box-sizing: border-box; }
	.landed { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--text); }
	.legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.35rem 1.25rem; font-size: 0.82rem; }
	.legend li { display: inline-flex; align-items: center; gap: 0.4rem; white-space: nowrap; }
	.legend .fig { font-weight: 600; }
	.sq { display: inline-block; flex: none; width: 10px; height: 10px; border-radius: 2px; }
	.mark { display: inline-block; flex: none; width: 2px; height: 12px; background: var(--text); margin: 0 4px; }
	.adds summary { cursor: pointer; font-size: 0.82rem; font-weight: 700; text-decoration: underline; text-underline-offset: 0.15em; }
	.adds summary:focus-visible { outline: 2px solid var(--text); outline-offset: 3px; }
	.sum { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.45rem 1rem; margin: 0.7rem 0; max-width: 40rem; font-size: 0.85rem; }
	.sum dt { min-width: 0; }
	.sum dd { margin: 0; text-align: right; white-space: nowrap; }
	.sum .job { padding-left: 0.9rem; }
	.why { display: block; font-size: 0.76rem; color: var(--muted); }
	.sum .total { border-top: 1px solid var(--line); padding-top: 0.45rem; font-weight: 700; }
	.adds .mnote + .mnote { margin-top: 0.5rem; }
	.suggest, .added li { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; flex-wrap: wrap; }
	.suggest { border-top: 1px solid var(--line); padding-top: 0.8rem; font-size: 0.85rem; }
	.what { flex: 1 1 16rem; min-width: 0; }
	.give { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.8rem; display: flex; flex-direction: column; gap: 0.7rem; }
	.pick { display: flex; flex-wrap: wrap; gap: 0.4rem; }
	.fields { display: flex; align-items: flex-end; gap: 0.6rem; flex-wrap: wrap; }
	.fields label, .fields .field { flex: 1 1 11rem; min-width: 0; display: flex; flex-direction: column; gap: 0.2rem; }
	.lab { font-size: 0.78rem; color: var(--muted); }
	.fields input:not([type='hidden']), .fields select { font: inherit; width: 100%; min-height: 2.5rem; box-sizing: border-box; padding: 0 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); }
	.mbtn.small { min-height: 2.25rem; font-size: 0.8rem; }
	.mbtn:disabled { opacity: 0.55; cursor: default; }
	.said { margin: 0; font-size: 0.85rem; font-weight: 700; }
	.added { border-top: 1px solid var(--line); padding-top: 0.8rem; }
	.added ul { list-style: none; margin: 0.4rem 0 0; padding: 0; }
	.added li { padding: 0.4rem 0; font-size: 0.85rem; }
	.added li + li { border-top: 1px solid var(--line); }
	.sure { display: inline-flex; gap: 0.4rem; flex-wrap: wrap; justify-content: flex-end; }
	.sub { color: var(--muted); }
</style>
