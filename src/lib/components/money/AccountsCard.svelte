<script lang="ts">
	// One side's accounts on the Money dashboard (batch X-1): each balance with where it came
	// from and when, Cash with its two buttons, and the figures that used to sit on the old
	// Overview: safe to spend till payday, this week against your allowance, invoices owed, and
	// the tax put aside against what's needed. Nothing here moves money.
	import { enhance } from '$app/forms';
	import { JOB_WORD, formatIn, formatMoney, type Area } from '#lib/money.ts';
	import { addForm } from '#lib/forms.ts';
	import { shortDate } from '#lib/days.ts';
	import type { DashData } from '#lib/server/money/dashboard.ts';
	import CashForms from './CashForms.svelte';
	import StatusBar from './StatusBar.svelte';
	import StatusIcon from './StatusIcon.svelte';

	let { data, side, label }: { data: DashData; side: Area; label: string } = $props();

	const year = $derived(Number(data.today.slice(0, 4)));
	const day = (iso: string) => shortDate(iso, year);
	type Account = DashData['accounts'][number];
	const mine = $derived(data.accounts.filter((a) => a.area === side && !a.parent_id));
	const pocketsOf = (id: string) => data.accounts.filter((a) => a.parent_id === id);
	const cashOf = (id: string) => data.cash.find((c) => c.id === id) ?? null;
	const hasCash = $derived(mine.some((a) => a.job === 'cash'));
	// Any cash account at all, on either side: then the allowance line says cash is kept out of it.
	const hasAnyCash = $derived(data.cash.length > 0);
	// Cash taken out at an ATM is offered on this side's cash, or on the only cash there is.
	const cashSides = $derived(new Set(data.cash.map((c) => c.area)));
	const outs = $derived(data.cashOuts.filter((o) => o.area === side || !cashSides.has(o.area)));
	const firstCash = $derived(mine.find((a) => a.job === 'cash')?.id ?? null);
	const source = (a: Account) => [a.currency !== 'AUD' ? 'not in the totals' : '', a.from && a.on ? `${a.from === 'bank' ? 'from the bank' : 'typed by you'}, ${day(a.on)}` : a.job === 'cash' ? '' : 'no balance yet'].filter(Boolean).join(' · ');

	const tax = $derived(data.tax.check);
	const safe = $derived(data.safe);
	const week = $derived(data.week);
</script>

<section class="mcard side-edge" class:side-personal={side === 'personal'} class:side-business={side === 'business'} aria-label="{label} accounts">
	<div class="head">
		<h2 class="mlabel side-mark">{label} accounts</h2>
		{#if data.bank.problems.length || data.bank.feedProblem}
			<a class="feed" href="/money/setup"><StatusIcon status="warn" size={12} /> Bank feed needs a look</a>
		{:else if data.bank.approved && data.bank.lastRead}
			<span class="feed">Bank read {day(data.bank.lastRead)}</span>
		{/if}
	</div>

	{#each mine as a (a.id)}
		{@const c = a.job === 'cash' ? cashOf(a.id) : null}
		<div class="acct" id={a.id === data.cash[0]?.id ? 'cash' : undefined}>
			<div class="line">
				<span class="who"><strong>{a.label}</strong>{#if a.real}{' '}<span class="quiet">{a.real}</span>{/if}{' '}<span class="quiet">· {JOB_WORD[a.job]}{a.job === 'tax' ? ' · can’t touch' : ''}</span></span>
				<span class="fig bal">{c && c.expected !== null ? formatIn(c.expected, a.currency) : (a.balance ?? '—')}</span>
			</div>
			{#if c}
				<p class="src">
					{#if c.countedCents !== null && c.countedOn}
						What should be in your hand: your count of {formatIn(c.countedCents, a.currency)} on {day(c.countedOn)}{c.since ? `, ${c.since < 0 ? 'less' : 'plus'} ${formatIn(Math.abs(c.since), a.currency)} you’ve recorded since` : ', nothing recorded since'}.
					{:else}Not counted yet.{/if}
					{a.currency !== 'AUD' ? ' Not in the totals.' : ''}
				</p>
				<CashForms account={{ id: a.id, label: a.label }} cash={c} outs={a.id === firstCash ? outs : []} categories={data.categories} today={data.today} />
			{:else}
				<p class="src">{source(a)}</p>
			{/if}
			{#if a.job === 'tax' && a.id === data.tax.accountId && (tax.state === 'short' || tax.state === 'even' || tax.state === 'ahead') && tax.actual !== null}
				<div class="tax">
					<StatusBar spent={Math.min(tax.actual, tax.should)} limit={tax.should} status={tax.state === 'short' ? 'warn' : 'ok'} size="small" />
					<p class="say"><StatusIcon status={tax.state === 'short' ? 'warn' : 'ok'} size={13} /><span>{formatMoney(tax.actual)} put aside of {formatMoney(tax.should)} needed{tax.state === 'short' ? `: ${formatMoney(-tax.diff)} to move` : tax.state === 'ahead' ? `: ${formatMoney(tax.diff)} more than needed` : ''}. <span class="quiet">An estimate, not tax advice.</span> <a href="/money/tax">See Tax</a></span></p>
				</div>
			{/if}
			{#if pocketsOf(a.id).length}
				{@const ps = pocketsOf(a.id)}
				<details class="pockets">
					<summary>{ps.every((p) => p.currency !== 'AUD') ? `${ps.length} other currenc${ps.length === 1 ? 'y' : 'ies'}` : `${ps.length} pocket${ps.length === 1 ? '' : 's'}`}</summary>
					{#each ps as p (p.id)}
						<div class="line pocket"><span class="who">{p.label}{' '}<span class="quiet">· {p.currency !== 'AUD' ? 'not in the totals' : p.currency}</span></span><span class="fig">{p.balance ?? '—'}</span></div>
					{/each}
				</details>
			{/if}
		</div>
	{:else}
		<p class="mnote none">No {side === 'personal' ? 'personal' : 'business'} accounts yet. <a href="/money/setup">Add one on Setup</a></p>
	{/each}

	{#if !hasCash}
		<form method="POST" action="?/saveAccount" use:enhance={addForm} class="addcash" id={!data.cash.length && side === 'personal' ? 'cash' : undefined}>
			<input type="hidden" name="name" value={side === 'personal' ? 'Cash' : 'Business cash'} />
			<input type="hidden" name="job" value="cash" />
			<input type="hidden" name="area" value={side} />
			<button class="mbtn small">＋ Add {side === 'personal' ? 'a cash account' : 'business cash'}</button>
			<span class="mnote">{side === 'personal' ? 'For cash you keep at home: you type what you spend and count it once a week.' : 'Only if you pay business costs in cash.'}</span>
		</form>
	{/if}

	{#if side === 'personal'}
		<div class="note">
			{#if safe.cents === null}
				<p><strong>Safe to spend till payday:</strong> <span class="quiet">{safe.why}</span></p>
			{:else}
				<p><strong>Safe to spend till payday{safe.payday ? ` (${day(safe.payday)})` : ''}:</strong> <span class="fig big">{formatMoney(safe.cents)}</span>{#if safe.cents < 0} <span class="below"><StatusIcon status="over" size={12} /> below zero</span>{/if}</p>
				<details>
					<summary>How it’s worked out</summary>
					<dl class="sum">
						<dt>{data.spendingName} balance</dt><dd class="fig">{formatMoney(safe.balance ?? 0)}</dd>
						<dt>Bills due from it before payday</dt><dd class="fig">−{formatMoney(safe.billsCents)}</dd>
						<dt>Minimum buffer</dt><dd class="fig">−{formatMoney(safe.buffer)}</dd>
						<dt>Set aside</dt><dd class="fig">−{formatMoney(safe.setAside)}</dd>
					</dl>
				</details>
				{#if data.superMonthly > 0}
					<!-- Batch N-3: shown beside it, never taken off without you seeing it. -->
					<p class="quiet after-super">After this month’s super ({formatMoney(data.superMonthly)}, from Tax): <strong>{formatMoney(safe.cents - data.superMonthly)}</strong>{safe.cents - data.superMonthly < 0 ? ' (below zero)' : ''}</p>
				{/if}
				<p class="quiet">
					{safe.payday ? '' : `${safe.why} `}{safe.typed ? `Based on the balance you entered${safe.balanceAt ? ` on ${day(safe.balanceAt.slice(0, 10))}` : ''}.` : `Balance from the bank${safe.balanceAt ? `, ${day(safe.balanceAt.slice(0, 10))}` : ''}.`} Cash isn’t counted in it.
				</p>
			{/if}
			<p>
				<strong>This week:</strong> spent <span class="fig">{formatMoney(week.spent)}</span>{#if week.allowance}{' '}of your {formatMoney(week.allowance)} allowance.{' '}<span class="quiet">{week.spent > week.allowance ? `${formatMoney(week.spent - week.allowance)} over.` : `${formatMoney(week.allowance - week.spent)} left.`}</span>{:else}.{' '}<span class="quiet">Set your weekly allowance on <a href="/money/setup">Setup</a>.</span>{/if}
				<span class="quiet">{data.spendingName ? `From ${data.spendingName}, since ${day(week.start)}.` : ''}{hasAnyCash ? ' Cash isn’t counted in it: not when you take it out for your wallet, and not when you spend it.' : ''}</span>
			</p>
		</div>
	{:else}
		<div class="note">
			<dl class="sum">
				<dt>Owed to you (invoices sent, not paid)</dt><dd class="fig">{formatMoney(data.business.owed)}</dd>
				<dt>Overdue invoices</dt><dd class="fig">{data.business.overdue}</dd>
				<dt>Tax to set aside this year (estimate)</dt><dd class="fig">{formatMoney(data.tax.yearCents)}</dd>
			</dl>
			<p><a href="/invoices">Open Invoices →</a></p>
		</div>
	{/if}
</section>

<style>
	.head { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; flex-wrap: wrap; }
	.feed { font-size: 0.75rem; color: var(--muted); display: inline-flex; align-items: center; gap: 0.3rem; }
	.acct { padding: 0.7rem 0; border-bottom: 1px solid var(--line); scroll-margin-top: 5rem; }
	.line { display: flex; justify-content: space-between; align-items: baseline; gap: 0.75rem; }
	.who { min-width: 0; font-size: 0.88rem; }
	.who strong { font-weight: 700; }
	.quiet { font-size: 0.78rem; color: var(--muted); }
	.bal { font-size: 0.95rem; font-weight: 600; white-space: nowrap; }
	.src { margin: 0.2rem 0 0; font-size: 0.75rem; color: var(--muted); }
	.tax { margin-top: 0.6rem; }
	.say { margin: 0.45rem 0 0; font-size: 0.8rem; display: flex; align-items: flex-start; gap: 0.4rem; }
	.say :global(svg) { margin-top: 0.15rem; }
	.pockets { margin-top: 0.4rem; font-size: 0.8rem; }
	.pockets summary { cursor: pointer; color: var(--muted); }
	.pocket { padding: 0.3rem 0 0 0.75rem; font-size: 0.82rem; }
	.none { padding: 0.7rem 0; }
	.addcash { display: flex; align-items: center; gap: 0.5rem 0.75rem; flex-wrap: wrap; padding: 0.7rem 0; border-bottom: 1px solid var(--line); scroll-margin-top: 5rem; }
	.mbtn.small { min-height: 2.25rem; font-size: 0.8rem; }
	.note { margin-top: 0.75rem; font-size: 0.85rem; }
	.note p { margin: 0 0 0.45rem; }
	.note details { margin: 0 0 0.45rem; font-size: 0.8rem; }
	.note summary { cursor: pointer; color: var(--muted); }
	.big { font-size: 1.05rem; font-weight: 600; }
	.below { display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.78rem; font-weight: 700; white-space: nowrap; }
	.sum { display: grid; grid-template-columns: 1fr auto; gap: 0.3rem 1rem; margin: 0.4rem 0; }
	.sum dt { color: var(--muted); }
	.sum dd { margin: 0; text-align: right; }
</style>
