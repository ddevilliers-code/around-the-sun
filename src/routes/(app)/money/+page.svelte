<script lang="ts">
	// The Money section (batch D-1, Dave's plan v2, 9 Dec 2026). Everything is kept in the
	// app; the bank feed fills in transactions and balances. Nothing here moves money.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { keepForm, saidAfter } from '#lib/forms.ts';
	import CategoryBox from '#lib/components/CategoryBox.svelte';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import Notice from '#lib/components/Notice.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import LoadProblem from '#lib/components/LoadProblem.svelte';
	import BarChart from '#lib/components/BarChart.svelte';
	import { remember, remembered } from '#lib/device.ts';
	import { shortDate } from '#lib/days.ts';
	import { addDays as addDaysIso } from '#lib/recurrence.ts';
	import {
		ACCOUNT_JOBS,
		COMMON_CATEGORIES,
		FREQUENCIES,
		accountLabel,
		formatIn,
		budgetSummary,
		budgetVsActual,
		groupByShop,
		moneyWeekSteps,
		spendingByCategory,
		weeklyInOut,
		SHOP_BATCH_MAX,
		type WeekStep,
		formatMoney,
		fyLabel,
		guessColumns,
		parseCsv,
		parseMoney,
		partsOf,
		perPeriod,
		rowsFromCsv,
		ruleWordsFor,
		INCOME_TYPES,
		type CsvColumns,
		type CsvRow
	} from '#lib/money.ts';
	import { setAsideLine } from '#lib/tax-set-aside.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// ---- which view ----
	// Batch W-1: plainer names and one line saying what each view is for. The ids stay the same,
	// so links (/money?tab=income) and the view this device remembered still work.
	const TABS = [
		{ id: 'overview', label: 'Dashboard', hint: 'The big picture: what’s safe to spend, what’s due, and graphs.' },
		{ id: 'tx', label: 'Transactions', hint: 'Sort what came in and went out.' },
		{ id: 'budget', label: 'Budget', hint: 'What you plan to earn and spend.' },
		{ id: 'bills', label: 'Bills', hint: 'Regular payments and when they’re due.' },
		{ id: 'income', label: 'Income & tax', hint: 'What you’ve earned this financial year and what to put aside. Personal and business are shown together here, whichever is picked above.' },
		{ id: 'accounts', label: 'Accounts', hint: 'Your accounts, category rules and the bank feed.' }
	] as const;
	let tab = $state<string>('overview');
	let area = $state<'personal' | 'business'>('personal');
	onMount(() => {
		// Batch R-1: a link can open a tab (/money?tab=income); otherwise the one you last used.
		const asked = new URLSearchParams(location.search).get('tab');
		tab = TABS.some((t) => t.id === asked) ? (asked as string) : (remembered('ats-money-tab') ?? 'overview');
		area = remembered('ats-money-area') === 'business' ? 'business' : 'personal';
		if (remembered('ats-money-tx-view') === 'list') txView = 'list';
		// The daily bank read, quietly in the background when it's due.
		if (data.bank.syncDue) fetch('/money/sync', { method: 'POST' }).then((r) => r.json()).then((j) => j.ran && invalidateAll()).catch(() => {});
	});
	const pickTab = (id: string) => {
		tab = id;
		remember('ats-money-tab', id);
	};
	// Batch W-1: Transactions has two views. "By shop" files a whole shop in one press; "One by one" is the list as before.
	let txView = $state<'shop' | 'list'>('shop');
	const pickTxView = (v: 'shop' | 'list') => {
		txView = v;
		remember('ats-money-tx-view', v);
	};
	let tabsEl = $state<HTMLElement>();
	/** A step of "This week's money" opens the view where that work is done. */
	const openStep = (st: WeekStep) => {
		pickTab(st.tab);
		if (st.id === 'sort') pickTxView('shop');
		tabsEl?.scrollIntoView({ block: 'start', behavior: 'smooth' });
	};
	const pickArea = (a: 'personal' | 'business') => {
		area = a;
		remember('ats-money-area', a);
	};

	const money = formatMoney;
	const day = (d: string) => shortDate(d);
	/** An amount in its own account's currency (pockets aren't always dollars). */
	const moneyIn = (cents: number, accountId: string) => formatIn(Math.abs(cents), data.accounts.find((a) => a.id === accountId)?.currency ?? 'AUD');
	const keep = keepForm;
	// "Read now" shows it's working, then says what it did beside the button (batch N-1).
	let reading = $state(false);
	let readSaid = $state<{ text: string; bad: boolean } | null>(null);
	const readNow: SubmitFunction = () => {
		reading = true;
		readSaid = null;
		return async ({ update, result }) => {
			try {
				await update({ reset: false });
				// Stays beside the button until the next press (not a 4-second flash).
				readSaid = saidAfter(result);
			} finally {
				reading = false;
			}
		};
	};

	// ---- lookups ----
	const accountById = $derived(new Map(data.accounts.map((a) => [a.id, a])));
	// Pockets (batch D-4): Wise ZAR sits inside Wise. One level only.
	const pocketsOf = (id: string) => data.accounts.filter((p) => p.parent_id === id);
	const isMain = (a: (typeof data.accounts)[number]) => !a.parent_id || !accountById.has(a.parent_id);
	/** "ZAR" for "Wise ZAR" inside "Wise": the card's name isn't repeated. */
	const pocketLabel = (a: (typeof data.accounts)[number]) => {
		const own = accountLabel(a);
		const card = a.parent_id ? accountById.get(a.parent_id) : undefined;
		const word = card ? accountLabel(card).split(/\s+/)[0] : '';
		return word && own.toLowerCase().startsWith(word.toLowerCase() + ' ') ? own.slice(word.length + 1) : own;
	};
	/** "Wise · ZAR" for a pocket, the plain name for a main account. */
	const fullLabel = (a: (typeof data.accounts)[number]) => {
		const card = a.parent_id ? accountById.get(a.parent_id) : undefined;
		return card ? `${accountLabel(card)} · ${pocketLabel(a)}` : accountLabel(a);
	};
	/** The bank feed's cards with several accounts (Wise, Revolut), still to be set up as one main account with pockets. */
	const cardsToSet = $derived.by(() => {
		const found = data.bank.connection?.found ?? [];
		const groups = new Map<string, typeof found>();
		for (const f of found) {
			const b = f.ref.includes(':') ? f.ref.slice(0, f.ref.indexOf(':')) : f.ref;
			groups.set(b, [...(groups.get(b) ?? []), f]);
		}
		const bySource = new Map(data.accounts.filter((a) => a.source_ref).map((a) => [a.source_ref, a]));
		return [...groups]
			.filter(([, fs]) => fs.length > 1)
			.map(([bank, fs]) => ({ bank, name: (fs[0].name || 'Bank').split(/\s+/)[0], count: fs.length, mains: new Set(fs.map((f) => bySource.get(f.ref)).map((a) => (a ? (a.parent_id ?? a.id) : 'unlinked'))) }))
			.filter((c) => c.mains.has('unlinked') || c.mains.size > 1);
	});
	/**
	 * The bank feed's accounts grouped per bank (batch N-1, Dave: "too much"): a card with several
	 * currencies (Wise, Revolut) shows its main (AUD) account, the other currencies folded under it.
	 */
	const foundGroups = $derived.by(() => {
		const found = data.bank.connection?.found ?? [];
		const groups = new Map<string, typeof found>();
		for (const f of found) {
			const b = f.ref.includes(':') ? f.ref.slice(0, f.ref.indexOf(':')) : f.ref;
			groups.set(b, [...(groups.get(b) ?? []), f]);
		}
		const score = (f: (typeof found)[number]) => (/AUD/i.test(f.name) ? 2 : 0) + ((f.currency ?? 'AUD') === 'AUD' ? 1 : 0);
		const bySource = new Map(data.accounts.filter((a) => a.source_ref).map((a) => [a.source_ref, a]));
		return [...groups].map(([bank, fs]) => {
			const ordered = [...fs].sort((x, y) => score(y) - score(x));
			const [main, ...others] = ordered;
			// Only a currency card folds: its currencies differ, or its others are already pockets of
			// its main account. An ordinary bank's several accounts stay in plain sight.
			const mainAcc = bySource.get(main.ref);
			const mixed = new Set(fs.map((f) => f.currency ?? 'AUD')).size > 1;
			const pockets = others.length > 0 && !!mainAcc && others.every((f) => bySource.get(f.ref)?.parent_id === mainAcc.id);
			return mixed || pockets ? { bank, main, others, flat: [] as typeof found } : { bank, main, others: [] as typeof found, flat: others };
		});
	});
	/** Main accounts in order, each followed by its pockets (for pick lists). */
	const orderedAccounts = $derived(data.accounts.filter(isMain).flatMap((m) => [m, ...pocketsOf(m.id)]));
	const accName = (id: string | null) => {
		const a = id ? accountById.get(id) : undefined;
		return !id ? '—' : a ? fullLabel(a) : '?';
	};
	const areaOf = (id: string) => { const a = accountById.get(id); const m = a?.parent_id ? accountById.get(a.parent_id) : undefined; return (m ?? a)?.area ?? 'personal'; };
	const inArea = (accountId: string | null) => (accountId ? areaOf(accountId) === area : area === 'personal');
	// Batch N-3: move one category into another (asks once before it does it).
	let mergeFrom = $state('');
	let mergeTo = $state('');
	let mergeAsk = $state(false);
	const categories = $derived([...new Set([...COMMON_CATEGORIES, ...data.lines.map((l) => l.category), ...data.rules.map((r) => r.category), ...data.txs.map((t) => t.category)].filter((c) => c && c !== 'Split'))].sort());

	// ---- overview ----
	const areaTxs = $derived(data.txs.filter((t) => inArea(t.account_id)));
	const toSort = $derived(areaTxs.filter((t) => !t.category && t.kind !== 'transfer'));
	const pocketMoves = $derived(data.pocketMoves.filter((mv) => inArea(mv.out.account_id)));
	const spendingAcc = $derived(data.accounts.find((a) => a.job === 'spending'));
	const taxAcc = $derived(data.accounts.find((a) => a.job === 'tax'));
	const weekSpent = $derived(
		data.txs.filter((t) => t.account_id === spendingAcc?.id && t.posted_on >= data.weekStart && t.amount_cents < 0 && t.kind !== 'transfer').reduce((a, t) => a - t.amount_cents, 0)
	);
	// Bills due: 7, 30 or 90 days ahead (batch N-0), remembered on this device.
	const DUE_RANGES = [7, 30, 90] as const;
	let dueDays = $state<7 | 30 | 90>(7);
	onMount(() => {
		const saved = Number(remembered('ats-money-due-days'));
		if (saved === 30 || saved === 90) dueDays = saved;
	});
	const pickDue = (n: 7 | 30 | 90) => {
		dueDays = n;
		remember('ats-money-due-days', String(n));
	};
	const dueUntil = $derived(addDaysIso(data.today, dueDays));
	const areaBillsDue = $derived(data.due.filter((d) => inArea(d.account_id) && d.on <= dueUntil));
	const dueTotal = $derived(areaBillsDue.reduce((a, d) => a + d.cents, 0));
	const areaAccounts = $derived(data.accounts.filter((a) => isMain(a) && a.area === area));
	const areaSuggestions = $derived(data.suggestions.filter((s) => inArea(s.account_id)));
	// Projections follow the Personal / Business switch (batch P-2).
	const proj = $derived(data.projections[area]);
	// Batch R-1: the set-aside comes from invoice payments (worked out on the server).
	const aside = $derived(data.taxAside);
	const check = $derived(data.taxAside.check);

	// ---- transactions ----
	let onlyToSort = $state(false);
	let search = $state('');
	let shownCount = $state(60);
	const listed = $derived(
		areaTxs.filter((t) => {
			if (onlyToSort && (t.category || t.kind === 'transfer')) return false;
			const q = search.trim().toLowerCase();
			return !q || t.description.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
		})
	);

	// Statement import: read in the browser, previewed, then sent as rows.
	let fileRows = $state<string[][]>([]);
	let cols = $state<CsvColumns | null>(null);
	let manual = $state({ date: 0, description: 1, amount: 2, debit: -1, credit: -1, noHeader: false });
	let importAccount = $state('');
	let fileNote = $state('');
	function readFile(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		fileNote = '';
		fileRows = [];
		if (!file) return;
		if (file.size > 3_000_000) {
			fileNote = 'That file is over 3 MB. Export a shorter date range.';
			return;
		}
		const reader = new FileReader();
		reader.onload = () => {
			fileRows = parseCsv(String(reader.result)).slice(0, 5001);
			cols = fileRows.length ? guessColumns(fileRows[0]) : null;
			if (!fileRows.length) fileNote = 'That file has no rows.';
			else if (!cols) fileNote = 'The columns weren’t recognised: match them below.';
		};
		reader.readAsText(file);
	}
	const usedCols = $derived<CsvColumns | null>(
		cols ?? (fileRows.length ? { date: manual.date, description: manual.description, amount: manual.amount >= 0 ? manual.amount : null, debit: manual.amount >= 0 ? null : manual.debit, credit: manual.amount >= 0 ? null : manual.credit, noHeader: manual.noHeader } : null)
	);
	const preview = $derived<{ rows: CsvRow[]; skipped: number }>(usedCols ? rowsFromCsv(fileRows, usedCols) : { rows: [], skipped: 0 });
	const afterImport = () => async ({ result, update }: { result: { type: string }; update: (o?: { reset?: boolean }) => Promise<void> }) => {
		await update({ reset: false });
		if (result.type === 'success') {
			fileRows = [];
			cols = null;
		}
	};

	// Split editor: one open at a time.
	let splitting = $state<string | null>(null);
	let parts = $state<{ category: string; amount: string }[]>([]);
	function openSplit(id: string) {
		splitting = id;
		parts = [{ category: '', amount: '' }, { category: '', amount: '' }];
	}
	const partsJson = $derived(JSON.stringify(parts.map((p) => ({ category: p.category, amount_cents: parseMoney(p.amount) ?? 0 }))));

	// ---- budget ----
	let period = $state<'weekly' | 'monthly' | 'yearly'>('monthly');
	const areaLines = $derived(data.lines.filter((l) => l.area === area));
	const summary = $derived(budgetSummary(data.lines, period));
	const monthStart = $derived(data.today.slice(0, 8) + '01');
	// Totals are in dollars: money in another currency is shown in its list but left out of sums.
	const audAreaTxs = $derived(areaTxs.filter((t) => !t.account_id || accountById.get(t.account_id)?.currency === 'AUD'));
	const vsRows = $derived(budgetVsActual(areaLines, audAreaTxs, monthStart));

	// ---- batch W-1: sort by shop, graphs, this week's money ----
	const shops = $derived(groupByShop(areaTxs, (t) => !t.account_id || accountById.get(t.account_id)?.currency === 'AUD'));
	let shopsShown = $state(20);
	const TOP_CATEGORIES = 8;
	const spendRows = $derived.by(() => {
		const all = [...spendingByCategory(audAreaTxs.filter((t) => t.posted_on >= monthStart))].sort((a, b) => b[1] - a[1]);
		const rest = all.slice(TOP_CATEGORIES).reduce((a, [, v]) => a + v, 0);
		return [...all.slice(0, TOP_CATEGORIES).map(([label, value]) => ({ label, value })), ...(rest ? [{ label: `Everything else (${all.length - TOP_CATEGORIES})`, value: rest }] : [])];
	});
	const weekRows = $derived(weeklyInOut(audAreaTxs, data.today, 8).map((w, i, list) => ({ label: i === list.length - 1 ? `Week of ${day(w.from)} (so far)` : `Week of ${day(w.from)}`, value: w.inCents, second: w.outCents })));
	const budgetRows = $derived(
		vsRows
			.filter((r) => r.budget > 0)
			.sort((a, b) => b.budget - a.budget)
			.slice(0, 10)
			.map((r) => ({ label: r.category, value: r.actual, mark: r.budget, note: r.actual > r.budget ? `over by ${money(r.actual - r.budget)}` : `${money(r.budget - r.actual)} left`, hot: r.actual > r.budget }))
	);
	const dueSoon = $derived(data.due.filter((d) => inArea(d.account_id) && d.on <= addDaysIso(data.today, 14)));
	const asideThisWeek = $derived.by(() => {
		const parts = [...aside.rows.filter((r) => r.on >= data.weekStart).map((r) => r.tax + r.super), ...aside.benefits.filter((b) => b.on >= data.weekStart).map((b) => b.topUp)].filter((c) => c > 0);
		return { cents: parts.reduce((a, c) => a + c, 0), payments: parts.length };
	});
	const steps = $derived(
		moneyWeekSteps({
			toSort: toSort.length,
			shops: shops.groups.length,
			bankProblems: data.bank.problems.length + (data.bank.connection?.last_result?.startsWith('Problem') ? 1 : 0),
			billsToCheck: data.bills.filter((b) => inArea(b.account_id) && (b.check.differs || b.check.missing)).length,
			billsDue: dueSoon.length,
			billsDueCents: dueSoon.reduce((a, d) => a + d.cents, 0),
			asideCents: asideThisWeek.cents,
			asidePayments: asideThisWeek.payments,
			shortCents: check.state === 'short' ? Math.abs(check.diff) : 0,
			checkable: check.state === 'short' || check.state === 'ahead' || check.state === 'even',
			overBudget: vsRows.filter((r) => r.budget > 0 && r.actual > r.budget).length,
			weekSpentCents: weekSpent
		})
	);

	// ---- budget word dump (batch N-0): the AI suggests lines, you OK each one ----
	type Suggestion = { key: string; area: string; flow: string; category: string; item: string; amount: string; frequency: string; essential: boolean; id: string | null };
	let dumpText = $state('');
	let suggestions = $state<Suggestion[]>([]);
	let dumpFlagged = $state(false);
	let lastAdded = $state<string[]>([]);
	type Done = { result: { type: string; data?: Record<string, unknown> }; update: (o?: { reset?: boolean }) => Promise<void> };
	const afterDump = () => async ({ result, update }: Done) => {
		await update({ reset: false });
		const d = result.type === 'success' ? (result.data?.dump as { lines: { area: string; flow: string; category: string; item: string; amount_cents: number | null; frequency: string; essential: boolean }[]; containedInstructions: boolean } | null) : null;
		if (!d) return;
		suggestions = d.lines.map((l, i) => ({ ...l, key: `${Date.now()}-${i}`, amount: l.amount_cents === null ? '' : (l.amount_cents / 100).toFixed(2), id: null }));
		dumpFlagged = d.containedInstructions;
		lastAdded = [];
		dumpText = '';
	};
	const afterApply = () => async ({ result, update }: Done) => {
		await update({ reset: false });
		const added = result.type === 'success' ? (result.data?.added as { key: string; id: string }[] | null) : null;
		if (!added) return;
		for (const a of added) {
			const sg = suggestions.find((x) => x.key === a.key);
			if (sg) sg.id = a.id;
		}
		lastAdded = added.map((a) => a.id);
	};
	const afterUndo = () => async ({ result, update }: Done) => {
		await update({ reset: false });
		const undone = result.type === 'success' ? (result.data?.undone as string[] | null) : null;
		if (!undone) return;
		for (const sg of suggestions) if (sg.id && undone.includes(sg.id)) sg.id = null;
		lastAdded = [];
	};
	const ready = (sg: Suggestion) => !sg.id && !!sg.item.trim() && (parseMoney(sg.amount) ?? 0) > 0;
	const asJson = (list: Suggestion[]) => JSON.stringify(list.map((sg) => ({ key: sg.key, item: sg.item, area: sg.area, flow: sg.flow, frequency: sg.frequency, amount: sg.amount, category: sg.category, essential: sg.essential })));
	const waiting = $derived(suggestions.filter(ready));

	// ---- bills ----
	const areaBills = $derived(data.bills.filter((b) => inArea(b.account_id)));
	const proposalProvider = (p: { params: unknown }) => ((p.params as { provider?: string } | null)?.provider === 'banksync' ? 'BankSync' : 'the pretend bank (test only)');
	const freqLabel = (f: string) => FREQUENCIES.find((x) => x.value === f)?.label ?? f;
</script>

<main>
	<h1>Money</h1>
	<LoadProblem items={data.couldNotLoad} />
	<Notice {form} />
	{#if form?.ruleUndo}
		<form method="POST" action="?/undoRule" use:enhance={keep} class="row rule-undo">
			<input type="hidden" name="id" value={form.ruleUndo.id} />
			<button>Undo this rule</button>
			<span class="small">Removes the rule and puts back what it sorted or marked.</span>
		</form>
	{/if}

	{#if form?.manyUndo}
		<form method="POST" action="?/undoCategoriseMany" use:enhance={keep} class="row rule-undo">
			<input type="hidden" name="ids" value={JSON.stringify(form.manyUndo.ids)} />
			<button>Undo: put {form.manyUndo.ids.length === 1 ? 'it' : `these ${form.manyUndo.ids.length}`} back in To sort</button>
		</form>
	{/if}

	<div class="switch" role="group" aria-label="Personal or business">
		<button type="button" class:on={area === 'personal'} onclick={() => pickArea('personal')}>Personal</button>
		<button type="button" class:on={area === 'business'} onclick={() => pickArea('business')}>{data.business.name || 'Business'}</button>
	</div>
	<!-- Batch W-1: the weekly money session. Each step is counted from what's recorded; none is ticked by hand. -->
	<Fold key="money-week" title={'This week’s money'} class="card week">
		<ol class="steps">
			{#each steps as st, i (st.id)}
				<li class:done={st.count === 0}>
					<button type="button" onclick={() => openStep(st)}>
						<span class="step-top"><span class="step-n">{i + 1}</span> {st.title}{#if st.count}<span class="count">{st.count}</span>{:else}<span class="step-done">Done</span>{/if}</span>
						<span class="small">{st.line}</span>
					</button>
				</li>
			{/each}
		</ol>
	</Fold>

	<nav class="tabs" aria-label="Money views" bind:this={tabsEl}>
		{#each TABS as t (t.id)}
			<button type="button" class:on={tab === t.id} onclick={() => pickTab(t.id)}>
				{t.label}{#if t.id === 'tx' && toSort.length}<span class="count">{toSort.length}</span>{/if}
			</button>
		{/each}
	</nav>

	<p class="small tab-hint">{TABS.find((t) => t.id === tab)?.hint}</p>

	{#if data.bank.connection?.last_result?.startsWith('Problem')}
		<p class="status-dot" title={data.bank.connection.last_result}><span class="dot"></span> Bank feed: {data.bank.connection.last_result}</p>
	{/if}
	{#each data.bank.problems as p (p.bank)}
		<p class="status-dot"><span class="dot"></span> {p.line}</p>
	{/each}

	{#snippet spotted()}
		{#if areaSuggestions.length}
			<Fold key="money-spotted" title={'Looks like regular bills'} class="card">
				<ul class="plain-list">
					{#each areaSuggestions as s (s.key)}
						<li class="wrap">
							<span class="grow">Looks like a {freqLabel(s.frequency).toLowerCase()} bill: <strong>{s.name} {money(s.amount_cents)}</strong> <span class="small">({s.times} times, next due {day(s.next_due)})</span></span>
							<form method="POST" action="?/acceptBill" use:enhance={keep}>
								<input type="hidden" name="name" value={s.name} />
								<input type="hidden" name="match" value={s.key} />
								<input type="hidden" name="frequency" value={s.frequency} />
								<input type="hidden" name="amount" value={(s.amount_cents / 100).toFixed(2)} />
								<input type="hidden" name="account_id" value={s.account_id} />
								<input type="hidden" name="next_due" value={s.next_due} />
								<button>Add it</button>
							</form>
							<form method="POST" action="?/hideBill" use:enhance={keep}><input type="hidden" name="key" value={s.key} /><button class="quiet">Not a bill</button></form>
						</li>
					{/each}
				</ul>
			</Fold>
		{/if}
	{/snippet}

	<!-- ================= OVERVIEW ================= -->
	{#if tab === 'overview'}
		{#if area === 'personal'}
			<Fold key="money-overview-safe" title={'Safe to spend till payday'} class="card safe">
				{#if data.safe.cents === null}
					<p class="small">{data.safe.why}</p>
				{:else}
					<p class="big" class:neg={data.safe.cents < 0}>{money(data.safe.cents)}</p>
					<details>
						<summary>How it’s worked out</summary>
						<dl class="sum">
							<dt>{spendingAcc ? accountLabel(spendingAcc) : ''} balance</dt><dd>{money(data.safe.balance ?? 0)}</dd>
							<dt>Bills due from it before payday</dt><dd>−{money(data.safe.billsCents)}</dd>
							<dt>Minimum buffer</dt><dd>−{money(data.safe.buffer)}</dd>
							<dt>Set aside</dt><dd>−{money(data.safe.setAside)}</dd>
						</dl>
					</details>
					{#if data.settings.super_monthly_cents > 0}
						<!-- Batch N-3: shown beside it, never taken off without you seeing it. -->
						<p class="small after-super">After this month’s super ({money(data.settings.super_monthly_cents)}, from Income & tax): <strong class:neg={data.safe.cents - data.settings.super_monthly_cents < 0}>{money(data.safe.cents - data.settings.super_monthly_cents)}</strong></p>
					{/if}
					<p class="small">
						{data.safe.payday ? `Next payday ${day(data.safe.payday)}.` : data.safe.why}
						{data.safe.typed ? `Based on the balance you entered${data.safe.balanceAt ? ` on ${day(data.safe.balanceAt.slice(0, 10))}` : ''}.` : `Balance from the bank${data.safe.balanceAt ? `, ${day(data.safe.balanceAt.slice(0, 10))}` : ''}.`}
					</p>
				{/if}
			</Fold>
			<Fold key="money-overview-week" title={'This week'} class="card">
				<p>
					Spent <strong>{money(weekSpent)}</strong>{#if data.settings.allowance_cents} of your {money(data.settings.allowance_cents)} allowance{/if}.
					{#if data.settings.allowance_cents}<span class="small">{weekSpent > data.settings.allowance_cents ? `${money(weekSpent - data.settings.allowance_cents)} over.` : `${money(data.settings.allowance_cents - weekSpent)} left.`}</span>{/if}
				</p>
				{#if !data.settings.allowance_cents}<p class="small">Set your weekly allowance in Accounts.</p>{/if}
			</Fold>
		{:else}
			<Fold key="money-overview-business" title={data.business.name || 'Business'} class="card">
				<dl class="sum">
					<dt>Owed to you (invoices sent, not paid)</dt><dd>{money(data.business.owed)}</dd>
					<dt>Overdue invoices</dt><dd>{data.business.overdue}</dd>
					<dt>Tax to set aside this year (estimate)</dt><dd>{money(aside.totals.tax)}</dd>
				</dl>
				<p><a href="/invoices">Open Invoices →</a></p>
			</Fold>
		{/if}

		<!-- Batch W-1: graphs, drawn from recorded transactions and budget lines only. -->
		<Fold key="money-overview-graphs" title={'Graphs'} class="card">
			<h3 class="graph-title">Spending by category, this month</h3>
			<BarChart label="Spending by category this month" rows={spendRows} format={money} empty="No spending recorded this month yet." />
			<h3 class="graph-title">Money in and out, last 8 weeks</h3>
			<BarChart label="Money in and money out for each of the last 8 weeks" rows={weekRows} format={money} names={['In', 'Out']} />
			<h3 class="graph-title">This month against your budget</h3>
			<BarChart label="This month’s spending against each budget category" rows={budgetRows} format={money} markName="Budget" empty="Add budget lines (Budget tab) to compare." />
			<p class="small">From your {area === 'personal' ? 'personal' : 'business'} transactions in dollars: this month is {day(monthStart)} to {day(data.today)}, the weeks run from {day(addDaysIso(data.weekStart, -49))}. The budget is your budget lines as a monthly amount. Transfers between your own accounts are left out. Anything not sorted yet shows as “To sort”.</p>
		</Fold>

		<Fold key="money-overview-due" title={`Bills due in the next ${dueDays} days`} class="card">
			<div class="switch small-switch" role="group" aria-label="How far ahead">
				{#each DUE_RANGES as n (n)}<button type="button" class:on={dueDays === n} onclick={() => pickDue(n)}>{n} days</button>{/each}
			</div>
			{#if areaBillsDue.length}
				<p class="small">{areaBillsDue.length} payment{areaBillsDue.length === 1 ? '' : 's'}, {money(dueTotal)} in all.</p>
				<ul class="plain-list">{#each areaBillsDue as b (b.id + b.on)}<li><span>{day(b.on)}</span><span class="grow">{b.name}</span><span class="amt">{money(b.cents)}</span></li>{/each}</ul>
			{:else}<p class="small">None.</p>{/if}
		</Fold>

		<Fold key="money-overview-balances" title={'Balances'} class="card">
			<ul class="plain-list">
				{#each areaAccounts as a (a.id)}
					<li class:wrap={pocketsOf(a.id).length > 0}>
						<span class="grow">{accountLabel(a)}{#if a.nickname} <span class="small real">{a.name}</span>{/if}{#if a.job === 'tax'} <span class="badge">can’t touch</span>{/if}</span>
						<span class="amt">{a.balance_cents === null ? '—' : formatIn(a.balance_cents, a.currency)}</span>
						<span class="small">{a.currency !== 'AUD' ? 'not in the totals · ' : ''}{a.balance_at ? `${a.balance_from === 'bank' ? 'bank' : 'typed'}, ${day(a.balance_at.slice(0, 10))}` : ''}</span>
						{#if pocketsOf(a.id).length}
							{@const ps = pocketsOf(a.id)}
							<details class="pockets">
								<summary>{ps.length} other currenc{ps.length === 1 ? 'y' : 'ies'}</summary>
								<ul class="plain-list">
									{#each ps as p (p.id)}
										<li>
											<span class="grow">{pocketLabel(p)}</span>
											<span class="amt">{p.balance_cents === null ? '—' : formatIn(p.balance_cents, p.currency)}</span>
											<span class="small">{p.currency !== 'AUD' ? 'not in the totals' : ''}</span>
										</li>
									{/each}
								</ul>
							</details>
						{/if}
					</li>
				{/each}
			</ul>
		</Fold>

		{#if toSort.length}
			<p><button type="button" class="quiet" onclick={() => { onlyToSort = true; pickTab('tx'); }}>{toSort.length} transaction{toSort.length === 1 ? '' : 's'} to sort →</button></p>
		{/if}

		<Fold key="money-overview-projections" title={'Projections'} class="card">
			{#if !proj.spend}
				<p class="small">Not enough transactions yet. Projections come from what you actually spend and earn, so they fill in once a few weeks are in.</p>
			{:else}
				{#if proj.thin}<p class="small">Only {proj.weeks} week{proj.weeks === 1 ? '' : 's'} of data so far: these will settle as more comes in.</p>{/if}
				<table class="proj">
					<thead><tr><th></th><th>Week</th><th>Month</th><th>Quarter</th><th>Year</th></tr></thead>
					<tbody>
						<tr><th>Spend</th><td>{money(proj.spend.week)}</td><td>{money(proj.spend.month)}</td><td>{money(proj.spend.quarter)}</td><td>{money(proj.spend.year)}</td></tr>
						{#if proj.earn}<tr><th>Earn</th><td>{money(proj.earn.week)}</td><td>{money(proj.earn.month)}</td><td>{money(proj.earn.quarter)}</td><td>{money(proj.earn.year)}</td></tr>{/if}
					</tbody>
				</table>
				<p class="small">An estimate: the weekly average of your own {area === 'personal' ? 'personal' : 'business'} accounts’ transactions over the last {proj.weeks} full week{proj.weeks === 1 ? '' : 's'}, transfers left out. Not a budget.</p>
				{#if proj.parts.length}
					<Fold key="money-overview-projection-parts" title="What’s in the spend figure" level="h3" open={false}>
						<p class="small">Biggest first, per week. If one of these is money moving between your own accounts (a card repayment, a top-up, savings), say so and it stops counting as spending.</p>
						<ul class="lines parts">
							{#each proj.parts as part (part.key || part.name)}
								<li class="wrap">
									<span class="grow">{part.name} <span class="small">{part.count} payment{part.count === 1 ? '' : 's'}, biggest {money(part.biggest)}</span></span>
									<span class="amt">{money(part.perWeek)} <span class="small">a week</span></span>
									{#if part.key}
										<form method="POST" action="?/transferRule" use:enhance={keep}><input type="hidden" name="match" value={part.key} /><button class="link" title="Anything with “{part.key}” in its description counts as a transfer from now on. You can undo it.">That’s a transfer, don’t count it</button></form>
									{/if}
								</li>
							{/each}
						</ul>
					</Fold>
				{/if}
			{/if}
			{#if pocketMoves.length}
				<Fold key="money-overview-pocket-moves" title="Moved between your own pockets?" level="h3">
					<p class="small">These look like money changing currency inside one card. The amounts can’t be compared (no exchange rates), so nothing is assumed: you say.</p>
					<ul class="lines parts">
						{#each pocketMoves as mv (mv.out.id)}
							<li class="wrap">
								<span class="grow">{day(mv.out.on)}: {moneyIn(mv.out.cents, mv.out.account_id)} out of {accName(mv.out.account_id)}, {moneyIn(mv.into.cents, mv.into.account_id)} into {accName(mv.into.account_id)}</span>
								<form method="POST" action="?/pocketMove" use:enhance={keep} class="row"><input type="hidden" name="out" value={mv.out.id} /><input type="hidden" name="into" value={mv.into.id} />
									<button name="on" value="yes" class="link">Yes, a transfer</button><button name="on" value="no" class="link">No</button></form>
							</li>
						{/each}
					</ul>
				</Fold>
			{/if}
		</Fold>

		{@render spotted()}
	{/if}

	<!-- ================= TRANSACTIONS ================= -->
	{#if tab === 'tx'}
		<div class="switch small-switch" role="group" aria-label="How to sort">
			<button type="button" class:on={txView === 'shop'} onclick={() => pickTxView('shop')}>By shop{#if shops.groups.length}{' '}({shops.groups.length}){/if}</button>
			<button type="button" class:on={txView === 'list'} onclick={() => pickTxView('list')}>One by one</button>
		</div>
		{#if txView === 'shop'}
			<!-- Batch W-1: a whole shop in one press. The suggestion is a count of your own past choices, never an AI guess. -->
			{#if shops.groups.length}
				<p class="small">{toSort.length} to sort, from {shops.groups.length} shop{shops.groups.length === 1 ? '' : 's'}. Pick a category and file the whole shop in one go. Undo appears at the top after each one.</p>
				<ul class="shops">
					{#each shops.groups.slice(0, shopsShown) as g (g.key)}
						{@const batch = g.rows.slice(0, SHOP_BATCH_MAX)}
						<li>
							<div class="line">
								<span class="what"><strong>{g.name}</strong>{#if g.rows.some((t) => t.flagged)}<span class="flag" title="Some of this bank text contained instructions. They were ignored: it’s just a description.">⚠</span>{/if}</span>
								<span class="small">{g.rows.length} transaction{g.rows.length === 1 ? '' : 's'}{#if g.outCents}{' '}· {money(g.outCents)} out{/if}{#if g.inCents}{' '}· {money(g.inCents)} in{/if}{#if g.uncounted}{' '}· {g.uncounted} not in dollars{/if}</span>
							</div>
							<form method="POST" action="?/categoriseMany" use:enhance={keep} class="row cat">
								<input type="hidden" name="ids" value={JSON.stringify(batch.map((t) => t.id))} />
								<input type="hidden" name="match" value={g.key} />
								<CategoryBox name="category" value={g.suggestion?.category ?? ''} {categories} label="Category for everything from {g.name}" empty="Category…" />
								<label class="check small"><input type="checkbox" name="rule" /> Always for “{g.key}”</label>
								<button class="primary">File {batch.length === 1 ? 'it' : `all ${batch.length}`}</button>
							</form>
							{#if g.suggestion}
								<p class="small">Suggested: {g.suggestion.category}. {g.suggestion.used} of the {g.suggestion.of} you’ve already sorted from this shop {g.suggestion.used === 1 ? 'is' : 'are'} there (your own past choices, not an AI guess).</p>
							{/if}
							{#if g.rows.length > SHOP_BATCH_MAX}<p class="small">The first {SHOP_BATCH_MAX} go in one press; press again for the rest.</p>{/if}
							<details class="add">
								<summary>See {g.rows.length === 1 ? 'it' : `the ${g.rows.length}`}</summary>
								<ul class="plain-list">
									{#each g.rows as t (t.id)}
										<li class="wrap">
											<span>{day(t.posted_on)}</span>
											<span class="grow">{#if t.flagged}<span class="flag" title="This text contained instructions. They were ignored: it’s just a description.">⚠</span>{/if}{t.description || '(no description)'}<span class="small"> · {accName(t.account_id)}</span></span>
											<span class="amt" class:in={t.amount_cents > 0}>{formatIn(t.amount_cents, accountById.get(t.account_id ?? '')?.currency)}</span>
										</li>
									{/each}
								</ul>
								<p class="small">To file one of these differently, use “One by one”.</p>
							</details>
						</li>
					{/each}
				</ul>
				{#if shops.groups.length > shopsShown}<button type="button" class="quiet" onclick={() => (shopsShown += 20)}>Show more shops ({shops.groups.length - shopsShown} left)</button>{/if}
			{:else}
				<p class="small">Nothing to sort by shop{toSort.length ? '' : ': everything here is sorted'}.</p>
			{/if}
			{#if shops.unnamed.length}
				<p class="small">{shops.unnamed.length} more {shops.unnamed.length === 1 ? 'has' : 'have'} no shop name in the bank’s text. <button type="button" class="link" onclick={() => { onlyToSort = true; pickTxView('list'); }}>Sort {shops.unnamed.length === 1 ? 'it' : 'them'} one by one</button></p>
			{/if}
		{:else}
		<div class="row tools">
			<label class="grow"><span class="label">Search</span><input bind:value={search} placeholder="e.g. woolworths" /></label>
			<label class="check"><input type="checkbox" bind:checked={onlyToSort} /> Only To sort ({toSort.length})</label>
			<form method="POST" action="?/tidyUp" use:enhance={keep} class="row"><button class="quiet" title="Run your rules over everything not sorted by hand">Tidy up</button></form>
		</div>
		{/if}
		<details class="add merge">
			<summary>Move one category into another</summary>
			<p class="small">Everything filed under the first (transactions, split parts, budget lines, rules) moves to the second. Nothing is deleted.</p>
			<form method="POST" action="?/moveCategory" use:enhance={keep} class="row" onsubmit={() => (mergeAsk = false)}>
				<label><span class="label">From</span>
					<select name="from" bind:value={mergeFrom} aria-label="Category to move from">
						<option value="">Pick…</option>
						{#each categories as c (c)}<option value={c}>{c}</option>{/each}
					</select>
				</label>
				<div class="field"><span class="label">Into</span><CategoryBox name="category" bind:value={mergeTo} {categories} label="Category to move into" /></div>
				{#if !mergeAsk}
					<button type="button" class="quiet" disabled={!mergeFrom || !mergeTo || mergeFrom === mergeTo} onclick={() => (mergeAsk = true)}>Move…</button>
				{:else}
					<span class="small">Move everything from “{mergeFrom}” to “{mergeTo}”?</span>
					<button>Yes, move it</button>
					<button type="button" class="quiet" onclick={() => (mergeAsk = false)}>Cancel</button>
				{/if}
			</form>
		</details>

		<details class="add">
			<summary>Add a transaction by hand</summary>
			<form method="POST" action="?/addTx" use:enhance={keep} class="grid">
				<label><span class="label">Account</span><select name="account_id" required>{#each orderedAccounts as a (a.id)}<option value={a.id}>{fullLabel(a)}</option>{/each}</select></label>
				<label><span class="label">Date</span><input type="date" name="posted_on" value={data.today} required /></label>
				<label><span class="label">Money</span><select name="direction"><option value="out">Out (spent)</option><option value="in">In (received)</option></select></label>
				<label><span class="label">Amount</span><input name="amount" inputmode="decimal" placeholder="12.50" required /></label>
				<label class="wide"><span class="label">What</span><input name="description" maxlength="300" required /></label>
				<div class="wide"><button class="primary">Add</button></div>
			</form>
		</details>

		<details class="add">
			<summary>Import a bank statement (CSV)</summary>
			<p class="small">In Westpac or ING online banking, export transactions as a CSV file, then pick it here. Anything already in the app is skipped.</p>
			<div class="grid">
				<label><span class="label">Into account</span><select bind:value={importAccount}><option value="">Pick…</option>{#each orderedAccounts as a (a.id)}<option value={a.id}>{fullLabel(a)}</option>{/each}</select></label>
				<label><span class="label">CSV file</span><input type="file" accept=".csv,text/csv" onchange={readFile} /></label>
			</div>
			{#if fileNote}<p class="warn">{fileNote}</p>{/if}
			{#if fileRows.length && !cols}
				<div class="grid match">
					<p class="wide small">First row: {fileRows[0].map((c, i) => `${i + 1}: ${c}`).join(' · ')}</p>
					<label><span class="label">Date column</span><input type="number" min="1" max={fileRows[0].length} value={manual.date + 1} oninput={(e) => (manual.date = Number(e.currentTarget.value) - 1)} /></label>
					<label><span class="label">Description column</span><input type="number" min="1" max={fileRows[0].length} value={manual.description + 1} oninput={(e) => (manual.description = Number(e.currentTarget.value) - 1)} /></label>
					<label><span class="label">Amount column (or 0 if debit and credit are separate)</span><input type="number" min="0" max={fileRows[0].length} value={manual.amount + 1} oninput={(e) => (manual.amount = Number(e.currentTarget.value) - 1)} /></label>
					{#if manual.amount < 0}
						<label><span class="label">Debit column</span><input type="number" min="1" max={fileRows[0].length} value={manual.debit + 1} oninput={(e) => (manual.debit = Number(e.currentTarget.value) - 1)} /></label>
						<label><span class="label">Credit column</span><input type="number" min="1" max={fileRows[0].length} value={manual.credit + 1} oninput={(e) => (manual.credit = Number(e.currentTarget.value) - 1)} /></label>
					{/if}
					<label class="check"><input type="checkbox" bind:checked={manual.noHeader} /> The first row is a transaction (no headings)</label>
				</div>
			{/if}
			{#if preview.rows.length}
				<p>{preview.rows.length} transaction{preview.rows.length === 1 ? '' : 's'} ready{#if preview.skipped} ({preview.skipped} row{preview.skipped === 1 ? '' : 's'} couldn’t be read and will be left out){/if}. First few:</p>
				<ul class="plain-list">{#each preview.rows.slice(0, 5) as r, i (i)}<li><span>{day(r.posted_on)}</span><span class="grow">{r.description}</span><span class="amt">{money(r.amount_cents)}</span></li>{/each}</ul>
				<form method="POST" action="?/importRows" use:enhance={afterImport}>
					<input type="hidden" name="account_id" value={importAccount} />
					<input type="hidden" name="rows" value={JSON.stringify(preview.rows)} />
					<button class="primary" disabled={!importAccount}>Import into {importAccount ? accName(importAccount) : '…'}</button>
				</form>
			{/if}
		</details>

		{#if txView === 'list'}
		<ul class="txs">
			{#each listed.slice(0, shownCount) as t (t.id)}
				<li class:transfer={t.kind === 'transfer'}>
					<div class="line">
						<span class="when">{day(t.posted_on)}</span>
						<span class="what">{#if t.flagged}<span class="flag" title="This text contained instructions. They were ignored: it’s just a description.">⚠</span>{/if}{t.description || '(no description)'}<span class="small"> · {accName(t.account_id)}</span></span>
						<span class="amt" class:in={t.amount_cents > 0}>{formatIn(t.amount_cents, accountById.get(t.account_id ?? '')?.currency)}</span>
					</div>
					{#if t.kind === 'transfer'}
						<div class="row acts small">Transfer between your accounts (not spending).
							<form method="POST" action="?/transfer" use:enhance={keep} class="inline"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="on" value="no" /><button class="link">Not a transfer</button></form>
						</div>
					{:else}
						<div class="row acts">
							{#if t.splits?.length}
								<span class="small">Split: {t.splits.map((s) => `${s.category} ${money(Math.abs(s.amount_cents))}`).join(' · ')}</span>
							{:else}
								<form method="POST" action="?/categorise" use:enhance={keep} class="row cat">
									<input type="hidden" name="id" value={t.id} />
									<input type="hidden" name="match" value={ruleWordsFor(t.description)} />
									<CategoryBox name="category" value={t.category} {categories} label="Category for {t.description || 'this transaction'}" empty="To sort" />
									{#if !t.category && ruleWordsFor(t.description)}<label class="check small"><input type="checkbox" name="rule" /> Always for “{ruleWordsFor(t.description)}”</label>{/if}
									<button>Save</button>
								</form>
							{/if}
							{#if t.amount_cents > 0}
								<form method="POST" action="?/incomeType" use:enhance={keep} class="row">
									<input type="hidden" name="id" value={t.id} />
									<select name="type" value={t.income_type ?? ''} onchange={(e) => e.currentTarget.form?.requestSubmit()} aria-label="Income type">
										<option value="">Income type…</option>
										{#each INCOME_TYPES as it (it.value)}<option value={it.value}>{it.label}</option>{/each}
									</select>
								</form>
							{/if}
							<form method="POST" action="?/transfer" use:enhance={keep}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="on" value="yes" /><button class="link">It’s a transfer</button></form>
							<button type="button" class="link" onclick={() => (splitting === t.id ? (splitting = null) : openSplit(t.id))}>Split</button>
							{#if t.source === 'typed' || t.source === 'csv'}
								<form method="POST" action="?/deleteTx" use:enhance={keep}><input type="hidden" name="id" value={t.id} /><button class="link danger">Remove</button></form>
							{/if}
						</div>
						{#if splitting === t.id}
							<form method="POST" action="?/split" use:enhance={keep} class="split">
								<input type="hidden" name="id" value={t.id} />
								<input type="hidden" name="parts" value={partsJson} />
								{#each parts as part, i (i)}
									<div class="row">
										<CategoryBox bind:value={part.category} {categories} label="Category {i + 1}" empty="Category…" />
										<input bind:value={part.amount} inputmode="decimal" placeholder="0.00" aria-label="Amount {i + 1}" />
									</div>
								{/each}
								<p class="small">The parts must add up to {money(Math.abs(t.amount_cents))}.</p>
								<div class="row">
									<button type="button" class="quiet" onclick={() => parts.push({ category: '', amount: '' })} disabled={parts.length >= 10}>Add a part</button>
									<button class="primary">Save split</button>
								</div>
							</form>
						{/if}
					{/if}
				</li>
			{:else}
				<li class="small">No transactions{onlyToSort ? ' to sort' : ''} here yet.</li>
			{/each}
		</ul>
		{#if listed.length > shownCount}<button type="button" class="quiet" onclick={() => (shownCount += 100)}>Show more ({listed.length - shownCount} left)</button>{/if}
		{/if}
	{/if}

	<!-- ================= BUDGET ================= -->
	{#if tab === 'budget'}
		<div class="switch small-switch" role="group" aria-label="Period">
			{#each ['weekly', 'monthly', 'yearly'] as const as p (p)}<button type="button" class:on={period === p} onclick={() => (period = p)}>{p[0].toUpperCase() + p.slice(1)}</button>{/each}
		</div>
		<Fold key="money-budget-dump" title="Tell me about income or costs" class="card" keep>
			{#if !data.ai.on}
				<p class="small">The AI is paused or this month’s cap is reached, so this can’t sort words right now. Add lines by hand below.</p>
			{:else}
				<form method="POST" action="?/budgetDump" use:enhance={afterDump}>
					<label><span class="label">Type or 🎤 say a few, e.g. “Netflix 23 a month, gym 15 a week, side job about 400 a fortnight”</span>
						<textarea name="text" bind:value={dumpText} rows="3" maxlength="4000"></textarea></label>
					<div class="row"><button class="primary" disabled={!dumpText.trim()}>Sort into budget lines</button><span class="small">Uses a little AI (well under a cent). Nothing is saved until you press OK.</span></div>
				</form>
			{/if}
			{#if dumpFlagged}<p class="warn">Some of that read like instructions to the app. They were ignored: only incomes and costs are suggested.</p>{/if}
			{#if suggestions.length}
				<ul class="plain-list sugg">
					{#each suggestions as sg (sg.key)}
						<li class="wrap" class:added={sg.id}>
							<input class="grow" bind:value={sg.item} maxlength="80" aria-label="Item" disabled={!!sg.id} />
							<span class="small">{sg.flow === 'income' ? 'Income' : sg.flow === 'transfer' ? 'Transfer' : 'Expense'} · {sg.area === 'business' ? data.business.name || 'Business' : 'Personal'}{sg.category ? ` · ${sg.category}` : ''} · {freqLabel(sg.frequency).toLowerCase()}{sg.essential ? ' · essential' : ''}</span>
							<input class="amount-in" class:need={!sg.amount} bind:value={sg.amount} inputmode="decimal" placeholder="amount needed" aria-label="Amount for {sg.item}" disabled={!!sg.id} />
							{#if sg.id}
								<span class="small">Added ✓</span>
							{:else}
								<form method="POST" action="?/budgetDumpApply" use:enhance={afterApply}>
									<input type="hidden" name="lines" value={asJson([sg])} />
									<button class="quiet" disabled={!ready(sg)}>OK</button>
								</form>
								<button type="button" class="link" onclick={() => (suggestions = suggestions.filter((x) => x.key !== sg.key))}>Skip</button>
							{/if}
						</li>
					{/each}
				</ul>
				<div class="row">
					<form method="POST" action="?/budgetDumpApply" use:enhance={afterApply}>
						<input type="hidden" name="lines" value={asJson(waiting)} />
						<button class="primary" disabled={!waiting.length}>OK all ({waiting.length})</button>
					</form>
					{#if lastAdded.length}
						<form method="POST" action="?/budgetDumpUndo" use:enhance={afterUndo}>
							<input type="hidden" name="ids" value={JSON.stringify(lastAdded)} />
							<button class="quiet">Undo</button>
						</form>
					{/if}
					<button type="button" class="link" onclick={() => { suggestions = []; lastAdded = []; dumpFlagged = false; }}>Clear the list</button>
				</div>
				{#if suggestions.some((x) => !x.id && !x.amount)}<p class="small">Lines with no amount: you didn’t say one, so type it in before OK.</p>{/if}
			{/if}
		</Fold>

		<Fold key="money-budget-summary" title={'Summary (both areas)'} class="card">
			<dl class="sum">
				<dt>Income</dt><dd>{money(summary.income)}</dd>
				<dt>Personal costs</dt><dd>{money(summary.personal)}</dd>
				<dt>{data.business.name || 'Business'} costs</dt><dd>{money(summary.business)}</dd>
				<dt>Net</dt><dd class:neg={summary.net < 0}>{money(summary.net)}</dd>
				<dt>Essential</dt><dd>{money(summary.essential)}</dd>
				<dt>Optional</dt><dd>{money(summary.optional)}</dd>
			</dl>
		</Fold>

		<Fold key="money-budget-vs" title={'Budget vs actual (this month)'} class="card">
			{#if vsRows.length}
				<table class="proj">
					<thead><tr><th>Category</th><th>Budget</th><th>Actual</th></tr></thead>
					<tbody>{#each vsRows as r (r.category)}<tr class:over={r.budget && r.actual > r.budget}><th>{r.category}</th><td>{money(r.budget)}</td><td>{money(r.actual)}</td></tr>{/each}</tbody>
				</table>
			{:else}<p class="small">Add budget lines and transactions to compare.</p>{/if}
		</Fold>

		{#snippet lineFields(l: (typeof data.lines)[number] | null)}
			<label><span class="label">Item</span><input name="item" value={l?.item ?? ''} maxlength="80" required /></label>
			<div class="field"><span class="label">Category</span><CategoryBox name="category" value={l?.category ?? ''} {categories} label="Category" /></div>
			<label><span class="label">Amount</span><input name="amount" inputmode="decimal" value={l ? (l.amount_cents / 100).toFixed(2) : ''} required /></label>
			<label><span class="label">How often</span><select name="frequency" value={l?.frequency ?? 'monthly'}>{#each FREQUENCIES as f (f.value)}<option value={f.value}>{f.label}</option>{/each}</select></label>
			<label><span class="label">Income or expense</span><select name="flow" value={l?.flow ?? 'expense'}><option value="expense">Expense</option><option value="income">Income</option><option value="transfer">Transfer</option></select></label>
			<label><span class="label">Personal or business</span><select name="area" value={l?.area ?? area}><option value="personal">Personal</option><option value="business">{data.business.name || 'Business'}</option></select></label>
			<label><span class="label">Account</span><select name="account_id" value={l?.account_id ?? ''}><option value="">—</option>{#each orderedAccounts as a (a.id)}<option value={a.id}>{fullLabel(a)}</option>{/each}</select></label>
			<label class="check"><input type="checkbox" name="essential" checked={l?.essential ?? false} /> Essential</label>
			<label class="wide"><span class="label">Notes</span><input name="notes" value={l?.notes ?? ''} maxlength="200" /></label>
		{/snippet}

		<Fold key="money-budget-lines" title={`${area === 'personal' ? 'Personal' : data.business.name || 'Business'} budget lines`} class="card">
			<ul class="lines">
				{#each areaLines as l (l.id)}
					<li>
						<details>
							<summary>
								<span class="grow">{l.item} <span class="small">{l.category}{l.essential ? ' · essential' : ''}</span></span>
								<span class="amt" class:in={l.flow === 'income'}>{money(l.amount_cents)} <span class="small">{freqLabel(l.frequency).toLowerCase()}</span></span>
								<span class="amt small">{money(perPeriod(l.amount_cents, l.frequency, period))}/{period.replace('ly', '')}</span>
							</summary>
							<form method="POST" action="?/saveLine" use:enhance={keep} class="grid">
								<input type="hidden" name="id" value={l.id} />
								{@render lineFields(l)}
								<div class="wide row"><button class="primary">Save</button><button formaction="?/deleteLine" class="quiet danger">Remove</button></div>
							</form>
						</details>
					</li>
				{:else}
					<li class="small">No lines yet.</li>
				{/each}
			</ul>
			<details class="add">
				<summary>Add a budget line</summary>
				<form method="POST" action="?/saveLine" use:enhance={keep} class="grid">
					{@render lineFields(null)}
					<div class="wide"><button class="primary">Add</button></div>
				</form>
			</details>
		</Fold>
	{/if}

	<!-- ================= BILLS ================= -->
	{#if tab === 'bills'}
		{@render spotted()}
		{#snippet billFields(b: (typeof data.bills)[number] | null)}
			<label><span class="label">Bill</span><input name="name" value={b?.name ?? ''} maxlength="80" required /></label>
			<label><span class="label">Paid to</span><input name="payee" value={b?.payee ?? ''} maxlength="80" /></label>
			<label><span class="label">Amount</span><input name="amount" inputmode="decimal" value={b ? (b.amount_cents / 100).toFixed(2) : ''} required /></label>
			<label><span class="label">How often</span><select name="frequency" value={b?.frequency ?? 'monthly'}>{#each FREQUENCIES as f (f.value)}<option value={f.value}>{f.label}</option>{/each}</select></label>
			<label><span class="label">Next due</span><input type="date" name="next_due" value={b?.next_due ?? ''} /></label>
			<label><span class="label">Account</span><select name="account_id" value={b?.account_id ?? ''}><option value="">—</option>{#each orderedAccounts as a (a.id)}<option value={a.id}>{fullLabel(a)}</option>{/each}</select></label>
			<label><span class="label">Words on the bank statement (to find its payments)</span><input name="match" value={b?.match ?? ''} maxlength="80" placeholder="e.g. netflix" /></label>
			<label><span class="label">Budget line</span><select name="budget_line_id" value={b?.budget_line_id ?? ''}><option value="">—</option>{#each data.lines.filter((l) => l.flow === 'expense') as l (l.id)}<option value={l.id}>{l.item}</option>{/each}</select></label>
			<label class="check"><input type="checkbox" name="variable" checked={b?.variable ?? false} /> Changes each time (e.g. power): compare quarters</label>
			<label class="check"><input type="checkbox" name="active" value="off" checked={b ? !b.active : false} /> Stopped</label>
		{/snippet}
		<Fold key="money-bills-list" title={'Bills and direct debits'} class="card">
			<ul class="lines">
				{#each areaBills as b (b.id)}
					{@const line = data.lines.find((l) => l.id === b.budget_line_id)}
					<li class:stopped={!b.active}>
						<details>
							<summary>
								<span class="grow">{b.name}{#if b.check.differs}<span class="badge" title="The last real payment isn’t the amount you entered">amount differs</span>{/if}{#if b.rise}<span class="badge hot" title="Up from {money(b.rise.from)} on {day(b.rise.on)}">price up {Math.round((b.rise.to / b.rise.from - 1) * 100)}%</span>{/if}
									<span class="small">{b.next_due ? `next ${day(b.next_due)}` : 'no due date'} · {accName(b.account_id)}</span></span>
								<span class="amt">{money(b.amount_cents)} <span class="small">{freqLabel(b.frequency).toLowerCase()}</span></span>
							</summary>
							{#if line && line.amount_cents !== b.amount_cents}<p class="small">Budget allows {money(line.amount_cents)} ({line.item}): {b.amount_cents > line.amount_cents ? `${money(b.amount_cents - line.amount_cents)} more` : `${money(line.amount_cents - b.amount_cents)} less`}.</p>{/if}
							{#if b.rise}<p class="small hot-text">Went up from {money(b.rise.from)} to {money(b.rise.to)} on {day(b.rise.on)}.</p>{/if}
							{#if b.check.differs && b.check.last}
								<div class="bill-check">
									<p class="small">You entered {money(b.amount_cents)}. The last payment was {money(b.check.last.cents)} on {day(b.check.last.on)}.</p>
									<form method="POST" action="?/billAmount" use:enhance={keep} class="row"><input type="hidden" name="id" value={b.id} /><input type="hidden" name="cents" value={b.check.last.cents} />
										<button>Update the bill to {money(b.check.last.cents)}</button><button formaction="?/billKeep" class="quiet">Keep mine</button></form>
								</div>
							{:else if b.check.last}<p class="small">Last payment: {money(b.check.last.cents)} on {day(b.check.last.on)}{b.variable ? '' : ', as entered'}.</p>
							{:else if b.match}<p class="small">No payment found yet for “{b.match}” (check the statement words).</p>{/if}
							{#if b.check.missing}<p class="small">Not seen yet: the payment due {day(b.check.missing)}.</p>{/if}
							{#if b.variable}
								<Fold key={`money-bill-quarters-${b.id}`} title="By quarter" level="h3">
									{#if b.quarters.length}
										<table class="proj"><tbody>{#each b.quarters as q, i (q.quarter)}<tr><th>{q.quarter}</th><td>{money(q.cents)}</td><td class="small">{i + 1 < b.quarters.length ? `${q.cents >= b.quarters[i + 1].cents ? '+' : ''}${money(q.cents - b.quarters[i + 1].cents)} on the quarter before` : ''}</td></tr>{/each}</tbody></table>
									{:else}<p class="small">No payments found yet (check the statement words).</p>{/if}
								</Fold>
							{/if}
							<form method="POST" action="?/saveBill" use:enhance={keep} class="grid">
								<input type="hidden" name="id" value={b.id} />
								{@render billFields(b)}
								<div class="wide row"><button class="primary">Save</button><button formaction="?/deleteBill" class="quiet danger">Remove</button></div>
							</form>
						</details>
					</li>
				{:else}
					<li class="small">No bills yet. Add them below, or say yes when one is spotted.</li>
				{/each}
			</ul>
			<details class="add">
				<summary>Add a bill</summary>
				<form method="POST" action="?/saveBill" use:enhance={keep} class="grid">
					{@render billFields(null)}
					<div class="wide"><button class="primary">Add</button></div>
				</form>
			</details>
		</Fold>
	{/if}

	<!-- ================= INCOME & TAX ================= -->
	{#if tab === 'income'}
		<Fold key="money-income-fy" title={`Income ${fyLabel(data.fy)}`} class="card">
			<dl class="sum">
				<dt>Employee wages (tax already withheld; from the bank feed)</dt><dd>{money(aside.totals.wages)}</dd>
				<dt>Sole trader income (no tax withheld; from invoice payments)</dt><dd>{money(aside.totals.income)}</dd>
				{#if aside.benefits.length}
					<dt>Social security, before tax ({money(aside.totals.socialSecurityLanded)} landed + {money(aside.totals.withheld)} already taken at {aside.socialSecurityPct}%)</dt><dd>{money(aside.totals.socialSecurity)}</dd>
				{/if}
				<dt>Total for the brackets</dt><dd>{money(aside.totals.bracketIncome)}</dd>
				{#if aside.benefits.length}
					<dt>Tax to set aside on invoice payments (ATO estimate)</dt><dd>{money(aside.totals.invoiceTax)}</dd>
					<dt>Top-ups on social security (ATO estimate, after the {aside.socialSecurityPct}% already taken)</dt><dd>{money(aside.totals.topUp)}</dd>
				{/if}
				<dt>To set aside for tax so far (ATO estimate)</dt><dd><strong>{money(aside.totals.tax)}</strong></dd>
				{#if aside.flatPct > 0}<dt>Your flat {aside.flatPct}%, to compare</dt><dd>{money(aside.totals.flat)}</dd>{/if}
				{#if aside.superPct > 0}
					<dt>Super so far ({aside.superPct}% of each payment)</dt><dd><strong>{money(aside.totals.super)}</strong></dd>
				{:else if data.settings.super_monthly_cents}
					<dt>Super set aside so far this financial year ({money(data.settings.super_monthly_cents)} × {data.superSoFar.months} month{data.superSoFar.months === 1 ? '' : 's'})</dt><dd><strong>{money(data.superSoFar.cents)}</strong></dd>
				{/if}
			</dl>
			{#if aside.superPct > 0 || data.settings.super_monthly_cents}
				<p class="small">Super: pay it in one go before 30 June (or take some out if you need it). An estimate of what you said you’d put aside, not advice: check the yearly contribution limits with your accountant.</p>
			{:else}
				<p class="small">Putting super aside? Set a percent of each payment (or a monthly amount) in Accounts → Allowance and set-aside.</p>
			{/if}
			{#if aside.bankSoleTrader !== aside.totals.received}
				<p class="small">Check: invoices recorded {money(aside.totals.received)}; bank income tagged sole trader {money(aside.bankSoleTrader)}. The sum uses the invoices. A gap can mean a payment hasn’t been recorded on its invoice, or a bank payment isn’t tagged yet.</p>
			{/if}
			<p class="small">Move set-aside money to {(taxAcc ? accountLabel(taxAcc) : 'your tax account')} yourself: the app never moves money. These are estimates, not tax advice: confirm with your accountant.</p>
			{#if !data.business.gst}<p class="small">Not registered for GST, so GST isn’t part of the set-aside.</p>{/if}
		</Fold>

		<!-- Batch R-1: is the set-aside really in the tax account? Read-only. -->
		<Fold key="money-income-check" title={'Tax account check'} class="card">
			{#if check.state === 'no_account'}
				<p class="small">No account has the job “Tax” yet. Give one that job in Accounts and this will compare what should be in it with what is.</p>
			{:else}
				<dl class="sum">
					{#if check.counted.opening}<dt>Already there for earlier years</dt><dd>{money(check.counted.opening)}</dd>{/if}
					<dt>Tax to set aside this year (ATO estimate{aside.benefits.length ? ', with social security top-ups' : ''})</dt><dd>{money(check.counted.tax)}</dd>
					{#if check.counted.super}<dt>Super kept in the same account</dt><dd>{money(check.counted.super)}</dd>{/if}
					{#if check.counted.paidOut}<dt>Paid out of the account this year</dt><dd>−{money(check.counted.paidOut)}</dd>{/if}
					<dt>Should be in {taxAcc ? accountLabel(taxAcc) : 'the tax account'}</dt><dd><strong>{money(check.should)}</strong></dd>
					{#if check.actual !== null}
						<dt>Actually there <span class="small">({aside.balanceTyped ? 'typed' : 'bank'}{aside.balanceAt ? `, ${day(aside.balanceAt.slice(0, 10))}` : ''})</span></dt><dd>{money(check.actual)}</dd>
						<dt>{check.state === 'short' ? 'Short by' : check.state === 'ahead' ? 'Ahead by' : 'Spot on'}</dt><dd><strong class:neg={check.state === 'short'}>{money(Math.abs(check.diff))}</strong></dd>
					{/if}
				</dl>
				{#if check.actual === null}<p class="small">That account has no balance yet. Type one in Accounts, or connect the bank feed, to see whether it’s short.</p>{/if}
				{#if aside.paidOut.length}
					<details>
						<summary class="small">Counted as paid out ({aside.paidOut.length})</summary>
						<ul class="plain-list">
							{#each aside.paidOut as t (t.id)}
								<li><span>{day(t.on)}</span><span class="grow">{t.description}</span><span class="amt">−{money(t.cents)}</span></li>
							{/each}
						</ul>
						<p class="small">Money that left the account and wasn’t a transfer to another of your accounts. If one of these was really a transfer, mark it as a transfer in Transactions and it stops counting.</p>
					</details>
				{/if}
				<p class="small">An estimate, not tax advice. “Already there for earlier years” and whether super sits in this account are set in Accounts → Allowance and set-aside. The app only compares: you move the money.</p>
			{/if}
		</Fold>

		{#if data.untagged.length}
			<Fold key="money-income-untagged" title={'Money in, not tagged yet'} class="card">
				<ul class="plain-list">
					{#each data.untagged as u (u.id)}
						<li class="wrap">
							<span>{day(u.on)}</span><span class="grow">{u.description} <span class="small">· {accName(u.account_id)}</span></span><span class="amt in">{money(u.cents)}</span>
							<form method="POST" action="?/incomeType" use:enhance={keep} class="row">
								<input type="hidden" name="id" value={u.id} />
								<button name="type" value="employee" class="quiet">Employee wages</button>
								<button name="type" value="sole_trader" class="quiet">Sole trader</button>
								<button name="type" value="social_security" class="quiet">Social security</button>
								<button name="type" value="other" class="quiet">Other income (not taxed)</button>
							</form>
						</li>
					{/each}
				</ul>
				<p class="small">Transfers and refunds can stay untagged: only tagged income counts.</p>
			</Fold>
		{/if}

		<Fold key="money-income-list" title={'Invoice payments this year'} class="card">
			{#if aside.rows.length}
				<ul class="plain-list">
					{#each [...aside.rows].reverse() as r (r.key)}
						<li class="wrap">
							<span>{day(r.on)}</span>
							<span class="grow">{#if r.invoice_id}<a href={`/invoices/${r.invoice_id}`}>{r.number}</a>{:else}{r.number}{/if} · {r.client}<br /><span class="small">{setAsideLine(r, aside, money)}</span></span>
							<span class="amt in">{money(r.cents)}</span>
						</li>
					{/each}
				</ul>
			{:else}<p class="small">No invoice payments recorded this financial year yet. Record one on its invoice and the amounts to put aside show here.</p>{/if}
		</Fold>

		<!-- Batch U-1: Centrelink counts at its before-tax amount, with a top-up. Read-only. -->
		{#if aside.benefits.length}
			<Fold key="money-income-benefits" title={'Centrelink this year'} class="card">
				<ul class="plain-list">
					{#each [...aside.benefits].reverse() as b (b.id)}
						<li class="wrap">
							<span>{day(b.on)}</span>
							<span class="grow">{b.description || 'Social security'}<br /><span class="small">Before tax {money(b.gross)} · already taken {money(b.withheld)} · {b.topUp > 0 ? `put aside a top-up of ${money(b.topUp)} (ATO estimate)` : 'no top-up needed (ATO estimate)'}</span></span>
							<span class="amt in">{money(b.cents)}</span>
						</li>
					{/each}
				</ul>
				<p class="small">The app takes it that Centrelink took {aside.socialSecurityPct}% out for tax before paying you (your setting, in Accounts → Allowance and set-aside), so the before-tax amount is what landed ÷ {(1 - aside.socialSecurityPct / 100).toFixed(2)}. The top-up is the estimated tax on that payment, less what was already taken. Everything tagged Social security is treated as taxable: if a payment isn’t, tag it “Other (not taxed)”. Estimates, not tax advice (tax rates: ATO, {data.brackets.active.source_date}). You move the money yourself: the app never does.</p>
			</Fold>
		{/if}

		{#if data.income.some((i) => i.type === 'employee')}
			<Fold key="money-income-wages" title={'Wages this year'} class="card">
				<ul class="plain-list">
					{#each [...data.income].reverse().filter((i) => i.type === 'employee') as i (i.id)}
						<li><span>{day(i.on)}</span><span class="grow">{i.description} <span class="small">wages</span></span><span class="amt in">{money(i.cents)}</span></li>
					{/each}
				</ul>
				<p class="small">Tax is already withheld from wages, so they only move you up the brackets.</p>
			</Fold>
		{/if}

		<Fold key="money-income-brackets" title={`Tax brackets ${fyLabel(data.brackets.active.fy)}`} class="card">
			<table class="proj">
				<tbody>
					<tr><th>Up to $18,200</th><td>Nil</td></tr>
					{#each data.brackets.active.rows as r, i (r.over)}
						<tr><th>Over ${r.over.toLocaleString('en-AU')}{i + 1 < data.brackets.active.rows.length ? ` to $${data.brackets.active.rows[i + 1].over.toLocaleString('en-AU')}` : ''}</th><td>{Math.round(r.rate * 1000) / 10}c per $1</td></tr>
					{/each}
				</tbody>
			</table>
			<p class="small">Source: <a href={data.brackets.active.source_url} target="_blank" rel="noopener noreferrer">ATO: tax rates for Australian residents</a> ({data.brackets.active.source_date}). Plus the Medicare levy of 2% if ticked below.</p>
			{#if data.brackets.pending}
				<div class="ask" role="group" aria-label="New brackets">
					<p><strong>New brackets read from the ATO page (AI-read: check against the link):</strong></p>
					<ul>{#each data.brackets.pending.rows as r (r.over)}<li>Over ${r.over.toLocaleString('en-AU')}: {Math.round(r.rate * 1000) / 10}c per $1</li>{/each}</ul>
					<form method="POST" action="?/decideBrackets" use:enhance={keep} class="row">
						<input type="hidden" name="id" value={data.brackets.pending.id} />
						<button name="decision" value="approve" class="primary">Use these</button>
						<button name="decision" value="reject" class="quiet">No, keep mine</button>
					</form>
				</div>
			{:else}
				<form method="POST" action="?/refreshBrackets" use:enhance={keep}><button class="quiet">Refresh brackets</button></form>
				<p class="small">Reads the ATO page and shows you the new brackets. They’re only used once you approve them. Uses a little AI (a cent or so).</p>
			{/if}
		</Fold>
	{/if}

	<!-- ================= ACCOUNTS ================= -->
	{#snippet foundItem(f: { ref: string; name: string; currency?: string; balance_cents?: number | null })}
	{@const mine = data.accounts.find((a) => a.source_ref === f.ref)}
							<li class="wrap">
								<span class="grow">{f.name}{#if f.balance_cents !== null && f.balance_cents !== undefined} <span class="small real">{formatIn(f.balance_cents, f.currency)}</span>{:else if f.currency && f.currency !== 'AUD'} <span class="small real">{f.currency}</span>{/if}</span>
								<form method="POST" action="?/link" use:enhance={keep} class="row">
									<input type="hidden" name="ref" value={f.ref} />
									<select name="account_id" onchange={(e) => e.currentTarget.form?.requestSubmit()} aria-label="Link {f.name}">
										<option value="" disabled selected={!mine}>Link to…</option>
										{#each orderedAccounts as a (a.id)}<option value={a.id} selected={a.id === mine?.id}>{fullLabel(a)}</option>{/each}
										{#if !mine}<option value="new">+ Add as a new account</option>{/if}
									</select>
								</form>
							</li>
{/snippet}

{#snippet accountItem(a: (typeof data.accounts)[number])}
			<li>
				<details>
					<summary><span class="grow">{a.parent_id ? pocketLabel(a) : accountLabel(a)} <span class="small">{#if a.nickname}{a.name} · {/if}{ACCOUNT_JOBS.find((j) => j.value === a.job)?.label}</span></span><span class="amt">{a.balance_cents === null ? '—' : formatIn(a.balance_cents, a.currency)}</span></summary>
					<form method="POST" action="?/saveAccount" use:enhance={keep} class="grid">
						<input type="hidden" name="id" value={a.id} />
						<label><span class="label">Account name (as the bank calls it)</span><input name="name" value={a.name} maxlength="60" required /></label>
						<label><span class="label">Nickname (optional)</span><input name="nickname" value={a.nickname} maxlength="40" placeholder="e.g. Tax Withholding" /></label>
						<label><span class="label">Bank</span><input name="bank" value={a.bank} maxlength="40" /></label>
						<label><span class="label">Currency (AUD counts in the totals)</span><input name="currency" value={a.currency} maxlength="3" autocapitalize="characters" /></label>
						<label><span class="label">Job</span><select name="job" value={a.job}>{#each ACCOUNT_JOBS as j (j.value)}<option value={j.value}>{j.label}</option>{/each}</select></label>
						{#if a.parent_id}<input type="hidden" name="area" value={a.area} />{:else}<label><span class="label">Personal or business</span><select name="area" value={a.area}><option value="personal">Personal</option><option value="business">Business</option></select></label>{/if}
						{#if !pocketsOf(a.id).length}
							<label><span class="label">Pocket of (for a card with several currencies)</span><select name="parent_id" value={a.parent_id ?? ''}><option value="">— none: a main account</option>{#each data.accounts.filter((m) => isMain(m) && m.id !== a.id) as m (m.id)}<option value={m.id}>{accountLabel(m)}</option>{/each}</select></label>
						{/if}
						<label><span class="label">Minimum buffer (never count this as free)</span><input name="buffer" inputmode="decimal" value={(a.buffer_cents / 100).toFixed(2)} /></label>
						{#if a.balance_from !== 'bank' || !a.source_ref}
							<label><span class="label">Balance now</span><input name="balance" inputmode="decimal" value={a.balance_cents === null ? '' : (a.balance_cents / 100).toFixed(2)} placeholder="e.g. 1234.56" /></label>
						{:else}
							<p class="small">Balance comes from the bank.</p>
						{/if}
						<div class="wide"><button class="primary">Save</button></div>
					</form>
					<form method="POST" action="?/deleteAccount" use:enhance={keep} class="row remove">
						<input type="hidden" name="id" value={a.id} />
						<label class="grow"><span class="label">To remove this account and its transactions, type its name</span><input name="confirm" autocomplete="off" /></label>
						<button class="quiet danger">Remove</button>
					</form>
				</details>
			</li>
	{/snippet}
	{#if tab === 'accounts'}
		<Fold key="money-accounts-list" title={'Your accounts'} class="card">
			<ul class="lines">
				{#each data.accounts.filter(isMain) as a (a.id)}
					{@render accountItem(a)}
					{#if pocketsOf(a.id).length}
						{@const ps = pocketsOf(a.id)}
						<li class="pockets-row">
							<details class="pockets">
								<summary>{accountLabel(a)}: {ps.length} other currenc{ps.length === 1 ? 'y' : 'ies'}</summary>
								<ul class="lines">
									{#each ps as p (p.id)}{@render accountItem(p)}{/each}
								</ul>
							</details>
						</li>
					{/if}
				{/each}
			</ul>
			<details class="add">
				<summary>Add an account</summary>
				<form method="POST" action="?/saveAccount" use:enhance={keep} class="grid">
					<label><span class="label">Account name (as the bank calls it)</span><input name="name" maxlength="60" required placeholder="e.g. Westpac Life" /></label>
					<label><span class="label">Nickname (optional)</span><input name="nickname" maxlength="40" /></label>
					<label><span class="label">Bank</span><input name="bank" maxlength="40" /></label>
					<label><span class="label">Job</span><select name="job">{#each ACCOUNT_JOBS as j (j.value)}<option value={j.value}>{j.label}</option>{/each}</select></label>
					<label><span class="label">Personal or business</span><select name="area"><option value="personal">Personal</option><option value="business">Business</option></select></label>
					<div class="wide"><button class="primary">Add</button></div>
				</form>
			</details>
		</Fold>

		<Fold key="money-accounts-settings" title={'Allowance and set-aside'} class="card">
			<form method="POST" action="?/settings" use:enhance={keep} class="grid">
				<label><span class="label">Weekly allowance</span><input name="allowance" inputmode="decimal" value={(data.settings.allowance_cents / 100).toFixed(2)} /></label>
				<label><span class="label">Set aside (taken off Safe to spend)</span><input name="set_aside" inputmode="decimal" value={(data.settings.set_aside_cents / 100).toFixed(2)} /></label>
				<label><span class="label">Super each month (put aside, paid before 30 June)</span><input name="super_monthly" inputmode="decimal" value={(data.settings.super_monthly_cents / 100).toFixed(2)} /></label>
				<label><span class="label">Super: % of each invoice payment (0 = use the monthly amount)</span><input name="super_pct" type="number" min="0" max="30" step="1" inputmode="numeric" value={data.settings.super_pct} /></label>
				<label><span class="label">Already in the tax account for earlier years</span><input name="tax_opening" inputmode="decimal" value={(data.settings.tax_opening_cents / 100).toFixed(2)} /></label>
				<label><span class="label">Tax Centrelink takes out: % of each payment</span><input name="social_security_pct" type="number" min="0" max="50" step="1" inputmode="numeric" value={data.settings.social_security_withheld_pct} /></label>
				<label><span class="label">Tax safety buffer</span><select name="tax_buffer_pct" value={String(data.settings.tax_buffer_pct)}><option value="5">5%</option><option value="10">10%</option><option value="20">20%</option></select></label>
				<label class="check"><input type="checkbox" name="medicare" checked={data.settings.medicare} /> Include the 2% Medicare levy</label>
				<label class="check"><input type="checkbox" name="super_in_tax_account" checked={data.settings.super_in_tax_account} /> I keep super in the tax account too</label>
				<div class="wide"><button class="primary">Save</button></div>
			</form>
		</Fold>

		<Fold key="money-accounts-rules" title={'Category rules'} class="card">
			{#if data.rules.length}
				<ul class="plain-list">
					{#each data.rules as r (r.id)}
						<li class="wrap"><span class="grow">“{r.match}” → {[r.category || INCOME_TYPES.find((it) => it.value === r.income_type)?.label || '', r.as_transfer ? 'counts as a transfer (not spending)' : ''].filter(Boolean).join(' · ')}</span>
							<details class="rule-edit">
								<summary>Change</summary>
								<form method="POST" action="?/editRule" use:enhance={keep} class="row">
									<input type="hidden" name="id" value={r.id} />
									<CategoryBox name="category" value={r.category} {categories} label="Category for {r.match}" />
									<select name="income_type" aria-label="Income type for {r.match}"><option value="">No income tag</option>{#each INCOME_TYPES as it (it.value)}<option value={it.value} selected={it.value === r.income_type}>{it.label}</option>{/each}</select>
									<button>Save</button>
								</form>
								<p class="small">Everything this rule sorted moves with it.</p>
							</details>
							<!-- Batch Q-1: the transfer switch in the list itself (the same add-rule action as the projection breakdown), and what a transfer rule marked. -->
							{#if !r.as_transfer}
								<form method="POST" action="?/transferRule" use:enhance={keep}><input type="hidden" name="match" value={r.match} /><button class="link" title="Anything with “{r.match}” in its description counts as a transfer (money between your own accounts), not spending. Undo rule puts it back.">Count as a transfer</button></form>
							{:else if data.ruleMarked[r.id]}
								{@const marked = data.ruleMarked[r.id]}
								<details class="rule-edit">
									<summary>What this marked ({marked.count})</summary>
									{#if marked.count}
										<ul class="plain-list marked">
											{#each marked.rows as t (t.id)}<li><span class="mono">{day(t.posted_on)}</span> <span class="grow">{t.description}</span> <span class="mono">{money(t.amount_cents)}</span></li>{/each}
										</ul>
										{#if marked.count > marked.rows.length}<p class="small">Showing the newest {marked.rows.length} of {marked.count}.</p>{/if}
										<p class="small">These count as transfers, not spending. “Undo rule” puts them all back.</p>
									{:else}<p class="small">Nothing yet. It will mark matching transactions as they arrive.</p>{/if}
								</details>
							{/if}
							<form method="POST" action="?/undoRule" use:enhance={keep}><input type="hidden" name="id" value={r.id} /><button class="link danger" title="Remove the rule and put what it sorted back in To sort">Undo rule</button></form>
							<form method="POST" action="?/deleteRule" use:enhance={keep}><input type="hidden" name="id" value={r.id} /><button class="link" title="Remove the rule but keep everything it sorted">Remove, keep sorted</button></form></li>
					{/each}
				</ul>
			{:else}<p class="small">None yet. When you sort a transaction, tick “Always for …” to make one.</p>{/if}
			<details class="add">
				<summary>Add a rule</summary>
				<form method="POST" action="?/addRule" use:enhance={keep} class="grid">
					<label><span class="label">When the description contains</span><input name="match" maxlength="80" required placeholder="e.g. woolworths" /></label>
					<div class="field"><span class="label">Put it in</span><CategoryBox name="category" {categories} label="Category for the new rule" /></div>
					<label><span class="label">Or tag income as</span><select name="income_type"><option value="">—</option>{#each INCOME_TYPES as it (it.value)}<option value={it.value}>{it.label}</option>{/each}</select></label>
					<div class="wide"><button class="primary">Add rule</button></div>
				</form>
			</details>
		</Fold>

		<Fold key="money-accounts-bank" title={'Bank feed'} class="card">
			{#if data.bank.pendingDisconnect}
				{@const p = data.bank.pendingDisconnect}
				<div class="ask danger-box" role="group" aria-label="Disconnect the bank feed">
					<p>Disconnect the bank feed? The app stops reading and forgets which bank accounts are linked. Transactions already here stay. (OK {p.confirmations_given + 1} of 2)</p>
					<form method="POST" action="?/confirm" use:enhance={keep} class="row">
						<input type="hidden" name="id" value={p.id} />
						<input type="hidden" name="step" value={p.confirmations_given + 1} />
						<button class="danger-fill">{p.confirmations_given === 0 ? 'Yes, disconnect' : 'Really disconnect'}</button>
						<button formaction="?/cancel" class="quiet">Cancel</button>
					</form>
				</div>
			{:else if data.bank.pendingConnect}
				{@const p = data.bank.pendingConnect}
				<div class="ask" role="group" aria-label="Approve the bank feed">
					<p><strong>Start reading from {proposalProvider(p)}?</strong> Once a day the app reads your accounts’ balances and transactions. Read only: it can’t move money or change anything at the bank. The pause switch stops it.</p>
					<form method="POST" action="?/confirm" use:enhance={keep} class="row">
						<input type="hidden" name="id" value={p.id} />
						<input type="hidden" name="step" value="1" />
						<input type="hidden" name="then" value="sync" />
						<button class="primary">Yes, start reading</button>
						<button formaction="?/cancel" class="quiet">Cancel</button>
					</form>
				</div>
			{:else if !data.bank.connection?.approved_at}
				<p class="small">Connect your banks inside BankSync’s own site first. The app then only reads from BankSync, once a day.</p>
				<form method="POST" action="?/connect" use:enhance={keep} class="row">
					{#if data.bank.providers.banksync}<button name="provider" value="banksync" class="primary">Read from BankSync</button>{:else}<button type="button" disabled>BankSync: not set up yet</button>{/if}
					{#if data.bank.providers.pretend}<button name="provider" value="pretend" class="quiet">Use the pretend bank (test only)</button>{/if}
				</form>
			{/if}
			{#if data.bank.connection?.approved_at}
				{@const c = data.bank.connection}
				<p class="small">Reading from {c.provider === 'banksync' ? 'BankSync' : 'the pretend bank'} once a day. Last read: {c.last_sync_at ? new Date(c.last_sync_at).toLocaleString('en-AU') : 'not yet'}. {c.last_result}</p>
				{#if data.bank.problems.length}
					<ul class="plain-list small bank-health">
						{#each data.bank.problems as p (p.bank)}<li>{p.line}</li>{/each}
					</ul>
					<p class="small">From the last read. The app only reads from BankSync: reconnecting a bank is done in BankSync, and the line clears on the next read once it’s fine.</p>
				{/if}
				{#if c.found.length}
					<Fold key="money-accounts-bank-link" title="Link the bank’s accounts to yours" level="h3">
					{#each cardsToSet as card (card.bank)}
						<form method="POST" action="?/link" use:enhance={keep} class="row card-add">
							<input type="hidden" name="account_id" value="card" />
							<input type="hidden" name="bank" value={card.bank} />
							<button class="quiet">Add {card.name} as one account with pockets</button>
							<span class="small">The AUD account becomes {card.name}; its other {card.count - 1} go inside it.</span>
						</form>
					{/each}
					<ul class="plain-list">
						{#each foundGroups as g (g.bank)}
							{@render foundItem(g.main)}
							{#if g.others.length}
								<li class="wrap pockets-feed">
									<details>
										<summary>{g.others.length} other {g.others.length === 1 ? 'currency' : 'currencies'}</summary>
										<ul class="plain-list">
											{#each g.others as f (f.ref)}{@render foundItem(f)}{/each}
										</ul>
									</details>
								</li>
							{/if}
							{#each g.flat as f (f.ref)}{@render foundItem(f)}{/each}
						{/each}
					</ul>
					</Fold>
				{/if}
				<div class="row">
					<form method="POST" action="?/syncNow" use:enhance={readNow}><button class="quiet" disabled={reading}>{reading ? 'Reading…' : 'Read now'}</button></form>
					{#if readSaid}<span class="small" class:neg={readSaid.bad} role="status">{readSaid.text}</span>{/if}
					{#if !data.bank.pendingDisconnect}<form method="POST" action="?/disconnect" use:enhance={keep}><button class="quiet danger">Disconnect…</button></form>{/if}
				</div>
			{/if}
		</Fold>
	{/if}
</main>

<style>
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.5rem 3rem; }
	.small { font-size: 0.85rem; color: var(--muted); }
	.real { margin-left: 0.4em; }
	.label { display: block; font-size: 0.8rem; color: var(--muted); margin-bottom: 0.2rem; }
	.row { display: flex; gap: 0.5rem; align-items: end; flex-wrap: wrap; }
	.grow { flex: 1 1 10rem; min-width: 0; }
	select, input:not([type='checkbox']):not([type='file']) {
		width: 100%; box-sizing: border-box; font: inherit; padding: 0.45rem; border: 1px solid var(--line); border-radius: var(--radius);
	}
	button { font: inherit; cursor: pointer; border-radius: var(--radius); padding: 0.45rem 0.85rem; min-height: 2.5rem; }
	.primary { border: none; background: var(--accent); color: var(--on-accent); }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.link { background: none; border: none; color: var(--accent); padding: 0.2rem 0.3rem; min-height: 2rem; }
	.danger { color: var(--danger); }
	.danger-fill { background: var(--danger); color: #fff; border: none; }
	.warn { color: var(--danger); font-size: 0.85rem; }
	.switch { display: inline-flex; border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; margin: 0.25rem 0 0.75rem; }
	.switch button { border: none; border-radius: 0; background: none; color: var(--text); min-height: 2.25rem; }
	.switch button.on { background: var(--accent); color: var(--on-accent); }
	.tabs { display: flex; gap: 0.25rem; overflow-x: auto; border-bottom: 1px solid var(--line); margin-bottom: 1rem; scrollbar-width: none; }
	.tabs button { border: none; background: none; color: var(--muted); border-bottom: 2px solid transparent; border-radius: 0; white-space: nowrap; }
	.tabs button.on { color: var(--text); border-bottom-color: var(--accent); }
	/* Batch W-1: this week's money, the shop groups, graph headings. */
	.steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.5rem; }
	.steps button { width: 100%; height: 100%; text-align: left; display: flex; flex-direction: column; gap: 0.25rem; background: none; border: 1px solid var(--line); color: var(--text); padding: 0.6rem 0.7rem; }
	.steps li.done button { color: var(--muted); }
	.step-top { font-weight: 600; display: flex; align-items: center; gap: 0.35rem; }
	.step-n { display: inline-flex; align-items: center; justify-content: center; width: 1.4rem; height: 1.4rem; border: 1px solid var(--line); border-radius: 0.3rem; font-size: 0.75rem; font-weight: 500; }
	.step-done { margin-left: 0.35rem; font-size: 0.75rem; font-weight: 500; color: var(--muted); border: 1px solid var(--line); border-radius: 0.3rem; padding: 0 0.3rem; }
	.tab-hint { margin: -0.5rem 0 0.9rem; }
	.shops { list-style: none; padding: 0; margin: 0.5rem 0; }
	.shops > li { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 0.7rem 0.9rem; margin-bottom: 0.6rem; }
	.shops .line { display: flex; gap: 0.6rem; align-items: baseline; flex-wrap: wrap; margin-bottom: 0.4rem; }
	.graph-title { font-size: 0.95rem; margin: 0.9rem 0 0.3rem; }
	.graph-title:first-of-type { margin-top: 0.2rem; }
	.count { margin-left: 0.35rem; font-size: 0.75rem; background: var(--accent); color: var(--on-accent); border-radius: 0.6rem; padding: 0 0.4rem; }
	/* The cards are Fold sections (batch N-0): the style reaches into the component. */
	main :global(.fold.card) { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 0.9rem 1rem; margin-bottom: 0.9rem; }
	.big { font-size: 2.2rem; font-weight: 700; margin: 0.2rem 0; font-variant-numeric: tabular-nums; }
	.neg { color: var(--danger); }
	.sum { display: grid; grid-template-columns: 1fr auto; gap: 0.3rem 1rem; margin: 0.4rem 0; }
	.sum dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
	.plain-list, .lines, .txs { list-style: none; padding: 0; margin: 0; }
	.plain-list li { display: flex; gap: 0.6rem; align-items: baseline; padding: 0.4rem 0; border-bottom: 1px solid var(--line); }
	.plain-list li.wrap { flex-wrap: wrap; align-items: center; }
	.amt { font-variant-numeric: tabular-nums; white-space: nowrap; text-align: right; }
	.amt.in { color: var(--rank-lo); }
	.badge { font-size: 0.7rem; border: 1px solid var(--line); border-radius: 0.3rem; padding: 0 0.3rem; margin-left: 0.3rem; color: var(--muted); white-space: nowrap; }
	.badge.hot, .hot-text { color: var(--hot-text); border-color: var(--hot-text); }
	.status-dot { font-size: 0.85rem; color: var(--muted); display: flex; gap: 0.4rem; align-items: center; }
	.dot { width: 0.5rem; height: 0.5rem; border-radius: 0.1rem; background: var(--hot-text); display: inline-block; }
	.proj { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
	.proj th, .proj td { text-align: right; padding: 0.3rem 0.4rem; border-bottom: 1px solid var(--line); font-variant-numeric: tabular-nums; }
	.proj th:first-child { text-align: left; font-weight: 500; }
	.proj tr.over td:last-child { color: var(--danger); }
	.lines li { border-bottom: 1px solid var(--line); }
	.lines summary { display: flex; gap: 0.6rem; align-items: baseline; padding: 0.5rem 0; cursor: pointer; flex-wrap: wrap; }
	.lines li.stopped { opacity: 0.6; }
	.parts li { display: flex; gap: 0.6rem; align-items: baseline; padding: 0.45rem 0; flex-wrap: wrap; }
	.bill-check { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.5rem 0.6rem; margin: 0.4rem 0; display: grid; gap: 0.4rem; }
	.bill-check p { margin: 0; }
	.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; margin: 0.5rem 0 0.8rem; }
	.wide { grid-column: 1 / -1; }
	@media (max-width: 560px) { .grid { grid-template-columns: 1fr; } }
	.check { display: flex; gap: 0.45rem; align-items: center; }
	.check input { width: 1.15rem; height: 1.15rem; }
	.add { margin: 0.6rem 0; }
	.add summary { cursor: pointer; font-weight: 600; padding: 0.3rem 0; }
	.tools { margin-bottom: 0.5rem; }
	.txs li { padding: 0.55rem 0; border-bottom: 1px solid var(--line); }
	.txs li.transfer { opacity: 0.75; }
	.txs .line { display: grid; grid-template-columns: auto 1fr auto; gap: 0.6rem; align-items: baseline; }
	.when { font-size: 0.8rem; color: var(--muted); white-space: nowrap; }
	.what { overflow-wrap: anywhere; }
	.flag { color: var(--hot-text); margin-right: 0.3rem; }
	.acts { margin-top: 0.35rem; align-items: center; }
	.cat { align-items: center; }
	.inline { display: inline; }
	.split { margin-top: 0.4rem; display: grid; gap: 0.4rem; max-width: 26rem; }
	.ask { border: 1px solid var(--accent); border-radius: var(--radius); padding: 0.7rem 0.9rem; margin: 0.5rem 0; }
	.danger-box { border-color: var(--danger); }
	.remove { margin: 0 0 0.8rem; }
	textarea { width: 100%; box-sizing: border-box; font: inherit; padding: 0.45rem; border: 1px solid var(--line); border-radius: var(--radius); margin-bottom: 0.4rem; }
	.sugg li { gap: 0.5rem; }
	.sugg li.added { opacity: 0.7; }
	.sugg .amount-in { width: 7rem; flex: 0 0 7rem; }
	.sugg input.need { border-color: var(--hot-text); }
	.match { background: var(--bg, transparent); }
	.pockets summary {
		cursor: pointer;
		font-size: 0.85rem;
		opacity: 0.8;
		padding: 0.25rem 0;
	}
	.pockets {
		flex-basis: 100%;
	}
	.pockets ul {
		margin-left: 1rem;
	}
	.pockets li:last-child {
		border-bottom: none;
	}
	.pockets-row {
		list-style: none;
	}
	/* Batch N-1: a card's other currencies fold under its main account in the bank feed list. */
	.pockets-feed details { flex-basis: 100%; }
	.pockets-feed summary { cursor: pointer; font-size: 0.85rem; color: var(--muted); padding: 0.25rem 0; }
	.pockets-feed ul { margin-left: 1rem; }
	.rule-undo { align-items: center; gap: 0.6rem; margin: -0.5rem 0 1rem; }
	.rule-edit { flex-basis: 100%; }
	.rule-edit summary { cursor: pointer; font-size: 0.85rem; color: var(--muted); }
	.card-add {
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 0.5rem;
	}
</style>
