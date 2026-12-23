<script lang="ts">
	// "Quick checks" on the Money dashboard (batch X-1): three short lists to clear so the totals
	// can be trusted. Until they're cleared the dashboard says its totals may be off, and why.
	// Suggestions only: nothing is linked or changed until you press, one item at a time.
	import { enhance } from '$app/forms';
	import { formatMoney } from '#lib/money.ts';
	import { noPayKey, sameKey, type FirstTime } from '#lib/money-month.ts';
	import { keepForm } from '#lib/forms.ts';

	let { first }: { first: FirstTime } = $props();

	const HOW_OFTEN: Record<string, string> = { weekly: 'a week', fortnightly: 'a fortnight', monthly: 'a month', quarterly: 'a quarter', yearly: 'a year', once: 'one-off' };
	const often = (cents: number, f: string) => (f === 'once' ? `${formatMoney(cents)}, one-off` : `${formatMoney(cents)} ${HOW_OFTEN[f] ?? f}`);
	const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
</script>

{#if first.count}
	<details class="mcard checks">
		<summary>
			<span class="mlabel">Quick checks</span>
			<span class="why">These totals may be a little off until you clear {n(first.count, 'quick check')}.</span>
			<span class="open">Show</span>
		</summary>

		{#if first.looksLikeBills.length}
			<h3>Counted twice? {n(first.looksLikeBills.length, 'budget line')} that look like a bill you already have</h3>
			<p class="mnote">Link them and the bill is counted once, in Bills, and taken off the budget line.</p>
			<ul>
				{#each first.looksLikeBills as x (x.lineId)}
					<li>
						<span class="what">Budget line <strong>{x.item}</strong> ({often(x.lineCents, x.frequency)}) looks like your bill <strong>{x.billName}</strong> ({formatMoney(x.billCents)}).</span>
						<span class="acts">
							<form method="POST" action="?/linkBill" use:enhance={keepForm}><input type="hidden" name="id" value={x.billId} /><input type="hidden" name="line_id" value={x.lineId} /><button class="mbtn small on">Link them</button></form>
							<form method="POST" action="?/hideBill" use:enhance={keepForm}><input type="hidden" name="key" value={sameKey(x.lineId, x.billId)} /><button class="mbtn small">Not the same</button></form>
						</span>
					</li>
				{/each}
			</ul>
		{/if}

		{#if first.undated.length}
			<h3>No date yet: {n(first.undated.length, 'later cost')}</h3>
			<p class="mnote">A quarterly, yearly or one-off cost counts in the month it falls due. Until it has a date it sits in no month’s limit.</p>
			<ul>
				{#each first.undated as x (`${x.kind}-${x.id}`)}
					<li>
						<span class="what"><strong>{x.label}</strong> ({often(x.cents, x.frequency)}, {x.kind === 'bill' ? 'a bill' : 'a budget line'}). When is it next due?</span>
						<form method="POST" action={x.kind === 'bill' ? '?/billDue' : '?/lineDue'} use:enhance={keepForm} class="acts">
							<input type="hidden" name="id" value={x.id} />
							<input type="date" name="next_due" aria-label="When {x.label} is next due" required />
							<button class="mbtn small on">Save the date</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}

		{#if first.unmatched.length}
			<h3>Can’t be matched: {n(first.unmatched.length, 'bill')}</h3>
			<p class="mnote">A bill is marked paid when a payment’s bank text contains its statement words. Without a match it shows as not paid, and its payment is counted under a category instead.</p>
			<ul>
				{#each first.unmatched as x (x.billId)}
					<li>
						<span class="what"><strong>{x.name}</strong>: {x.why === 'nowords' ? 'it has no statement words yet.' : 'no payment in your transactions matches its statement words.'}</span>
						<span class="acts">
							<a class="mbtn small on" href="/money/plan?tab=bills">Fix its words on Plan</a>
							<form method="POST" action="?/hideBill" use:enhance={keepForm}><input type="hidden" name="key" value={noPayKey(x.billId)} /><button class="mbtn small">It’s paid another way</button></form>
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</details>
{/if}

<style>
	summary { display: flex; align-items: center; gap: 0.4rem 0.9rem; flex-wrap: wrap; cursor: pointer; list-style: none; }
	summary::-webkit-details-marker { display: none; }
	summary:focus-visible { outline: 2px solid var(--text); outline-offset: 4px; }
	.why { flex: 1 1 14rem; font-size: 0.85rem; }
	.open { font-size: 0.8rem; font-weight: 700; text-decoration: underline; }
	details[open] .open { display: none; }
	h3 { margin: 1rem 0 0.2rem; font-family: var(--font); font-size: 0.88rem; font-weight: 700; text-transform: none; letter-spacing: 0; }
	ul { list-style: none; margin: 0.5rem 0 0; padding: 0; }
	li { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; flex-wrap: wrap; padding: 0.55rem 0; border-top: 1px solid var(--line); font-size: 0.85rem; }
	.what { flex: 1 1 16rem; min-width: 0; }
	.acts { display: inline-flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
	.mbtn.small { min-height: 2.25rem; font-size: 0.8rem; }
	input[type='date'] { font: inherit; min-height: 2.25rem; padding: 0 0.4rem; border: 1px solid var(--line); border-radius: var(--radius); box-sizing: border-box; }
</style>
