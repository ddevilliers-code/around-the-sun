<script lang="ts">
	// Cash in your hand (batch X-1; Dave, 23 Dec 2026: "a cash account that I can update manually
	// because I have cash at home… I'll just keep receipts. And then go through that once a week").
	// Three small forms on the Cash account's row: Spent cash, Count it, and "this was cash for my
	// wallet" on money taken out at an ATM. They only make typed records: nothing moves money.
	import { enhance } from '$app/forms';
	import { formatMoney, parseMoney } from '#lib/money.ts';
	import { addForm, keepForm } from '#lib/forms.ts';
	import { shortDate } from '#lib/days.ts';
	import type { DashData } from '#lib/server/money/dashboard.ts';
	import CategoryBox from '#lib/components/CategoryBox.svelte';

	interface Props {
		account: { id: string; label: string };
		cash: DashData['cash'][number];
		/** Money out that reads like a cash withdrawal and isn't sorted yet. */
		outs: DashData['cashOuts'];
		categories: string[];
		today: string;
	}
	let { account, cash, outs, categories, today }: Props = $props();

	const year = $derived(Number(today.slice(0, 4)));
	let open = $state<'' | 'spent' | 'count'>('');
	const toggle = (which: 'spent' | 'count') => (open = open === which ? '' : which);

	// Count it: the difference shows as you type. The server works it out again itself.
	let typed = $state('');
	const counted = $derived(parseMoney(typed));
	const gap = $derived(counted !== null && cash.expected !== null ? counted - cash.expected : null);
	const since = $derived(cash.since === 0 ? 'nothing recorded since' : cash.since < 0 ? `less ${formatMoney(-cash.since)} recorded as spent since` : `plus ${formatMoney(cash.since)} recorded since`);
</script>

<div class="cash">
	<div class="btns">
		<button type="button" class="mbtn small" class:on={open === 'spent'} aria-expanded={open === 'spent'} onclick={() => toggle('spent')}>＋ Spent cash</button>
		<button type="button" class="mbtn small" class:on={open === 'count'} aria-expanded={open === 'count'} onclick={() => toggle('count')}>Count it</button>
	</div>

	{#if open === 'spent'}
		<form method="POST" action="?/cashSpent" use:enhance={addForm} class="form">
			<input type="hidden" name="account_id" value={account.id} />
			<label><span class="lab">Amount</span><input name="amount" inputmode="decimal" placeholder="12.50" autocomplete="off" required /></label>
			<label class="wide"><span class="lab">What</span><input name="description" maxlength="120" placeholder="Coffee" required /></label>
			<label><span class="lab">Date</span><input type="date" name="posted_on" value={today} max={today} required /></label>
			<div class="wide"><span class="lab">Category</span><CategoryBox name="category" {categories} label="Category for this cash" empty="Sort it later" /></div>
			<div class="wide"><button class="mbtn on">Add</button></div>
		</form>
		<p class="mnote">It’s added to {account.label} as money out, on the day you pick. Money that came in as cash: add it by hand on <a href="/money/sort">Sort</a>.</p>
	{:else if open === 'count'}
		<form method="POST" action="?/cashCount" use:enhance={keepForm} class="form">
			<input type="hidden" name="account_id" value={account.id} />
			<p class="wide say">
				{#if cash.expected !== null && cash.countedCents !== null && cash.countedOn}
					The app expects <strong class="fig">{formatMoney(cash.expected)}</strong>: your count of {formatMoney(cash.countedCents)} on {shortDate(cash.countedOn, year)}, {since}.
				{:else}
					Not counted yet. Count it once, and from then on the app keeps a running figure from what you record.
				{/if}
			</p>
			<label><span class="lab">In your hand now</span><input name="amount" inputmode="decimal" placeholder="85.50" autocomplete="off" required bind:value={typed} /></label>
			{#if gap !== null}
				<p class="wide say" role="status">
					{#if gap < 0}That’s <strong>{formatMoney(-gap)} less</strong> than expected. You can record the difference as cash spent, to sort later.
					{:else if gap > 0}That’s <strong>{formatMoney(gap)} more</strong> than expected. If cash came in, add it by hand on Sort afterwards.
					{:else}That matches.{/if}
				</p>
			{/if}
			<div class="wide btns">
				<button class="mbtn on">Save count</button>
				{#if gap !== null && gap < 0}<button class="mbtn" name="record_gap" value="on">Save, and record {formatMoney(-gap)} as cash spent</button>{/if}
			</div>
		</form>
	{/if}

	{#if outs.length}
		<ul class="outs" aria-label="Money out that looks like cash taken out">
			{#each outs as o (o.id)}
				<li>
					<span class="what">
						<strong class="fig">{formatMoney(o.cents)}</strong> taken out {shortDate(o.on, year)}
						<span class="desc">{#if o.flagged}<span class="flag" title="This text contained instructions. They were ignored: it’s just a description.">⚠</span>{' '}{/if}{o.description}</span>
					</span>
					<form method="POST" action="?/cashFromAtm" use:enhance={keepForm}>
						<input type="hidden" name="tx_id" value={o.id} />
						<input type="hidden" name="cash_id" value={account.id} />
						<button class="mbtn small">This was cash for my wallet</button>
					</form>
				</li>
			{/each}
		</ul>
		<p class="mnote">Pressing it moves that amount into {account.label} as a move between your own accounts, so it isn’t counted as spending twice. If it wasn’t cash, sort it on Sort as usual.</p>
	{/if}
</div>

<style>
	.cash { margin-top: 0.55rem; display: flex; flex-direction: column; gap: 0.6rem; }
	.btns { display: flex; gap: 0.5rem; flex-wrap: wrap; }
	.mbtn.small { min-height: 2.25rem; font-size: 0.8rem; }
	.form { display: grid; grid-template-columns: 1fr 1fr; gap: 0.55rem; padding: 0.75rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel-2); }
	.wide { grid-column: 1 / -1; }
	.lab { display: block; font-size: 0.75rem; color: var(--muted); margin-bottom: 0.2rem; }
	input:not([type='hidden']) { width: 100%; box-sizing: border-box; font: inherit; padding: 0.45rem; min-height: 2.5rem; border: 1px solid var(--line); border-radius: var(--radius); }
	.say { margin: 0; font-size: 0.82rem; }
	.outs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
	.outs li { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem 0.75rem; flex-wrap: wrap; font-size: 0.82rem; }
	.what { min-width: 0; }
	.desc { display: block; font-size: 0.75rem; color: var(--muted); overflow-wrap: anywhere; }
	.flag { color: var(--text); }
	@media (max-width: 420px) { .form { grid-template-columns: 1fr; } }
</style>
