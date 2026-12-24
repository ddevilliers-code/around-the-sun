// The Money dashboard in words (batch X-1, 23 Dec 2026): the lines under the big numbers, and
// the shape of what the server sends for one side. Pure functions (tests/x1.test.ts). The sums
// themselves are in money-month.ts.
import { formatMoney, type Area, type IncomeType } from './money.ts';
import { BOX_TITLES, boxWords, monthLabel, type Box, type Clock, type Fmt, type MoneyIn, type SideMonth } from './money-month.ts';
import type { Jobs } from './money-plan.ts';
import { shortDate } from './days.ts';

/**
 * Whole dollars, as the dashboard writes money ("$2,480"): calmer to read at a glance than cents.
 * An amount under a dollar keeps its cents, so a small overspend never reads as "$0". The exact
 * figure, with cents, is always one hover or one tap away.
 */
export function wholeDollars(cents: number): string {
	if (cents !== 0 && Math.abs(cents) < 100) return formatMoney(cents);
	return `${cents < 0 ? '-' : ''}$${Math.round(Math.abs(cents) / 100).toLocaleString('en-AU')}`;
}

/** One real amount, exactly: "$45" when it has no cents, "$17.99" when it does. */
export const exactMoney = (cents: number) => (cents % 100 === 0 ? wholeDollars(cents) : formatMoney(cents));

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Dec" for 2026-12 (or any date in it): a graph's month label. */
export const monthShort = (month: string) => MON[Number(month.slice(5, 7)) - 1] ?? '';
/** "2 Nov" for 2026-11-02: a graph's week label. */
export const dayMonth = (day: string) => `${Number(day.slice(8, 10))} ${monthShort(day)}`;

/**
 * A round step for a graph's amount lines, in cents, so there are about four of them:
 * 1, 2 or 5 times a power of ten ("$500", "$1,000", "$2,000").
 */
export function axisStep(topCents: number): number {
	const raw = Math.max(topCents, 100) / 4;
	const pow = 10 ** Math.floor(Math.log10(raw));
	const n = raw / pow;
	return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

/** Everything the dashboard shows for one side (Personal or Business) in one month. */
export interface DashSide {
	side: Area;
	/** "Personal", or the business's own name. */
	label: string;
	month: SideMonth;
	moneyIn: MoneyIn;
	/** "Every dollar gets a job" for this side and month (batch X-2): the same sum the plan page shows. */
	jobs: Jobs;
	/** "A usual month brings in about …": an estimate, or null without enough history. */
	usual: { cents: number; months: string[] } | null;
	share: { rows: { label: string; cents: number; rest?: number }[]; total: number };
	pace: { limit: number; points: { day: number; spent: number | null; even: number }[] };
	months: { month: string; inCents: number; outCents: number }[];
	weeks: { from: string; inCents: number; outCents: number }[];
}

/** "this month", or "in November 2026" for any other month. */
export const monthWords = (clock: Clock, today: string) => (clock.month === today.slice(0, 7) ? 'this month' : `in ${monthLabel(clock.month)}`);

/** The line under a side's bar: "$720.00 left this month", "$183.00 left overall, but Everyday is over by $82.00". */
export function leftLine(s: SideMonth, today: string, fmt: Fmt = formatMoney): string {
	const when = monthWords(s.clock, today);
	if (s.reason === 'nobudget') return s.spent ? `${fmt(s.spent)} spent ${when}, with no budget to measure it against` : `Nothing spent ${when}`;
	if (s.reason === 'over') return `Over by ${fmt(s.spent - s.limit)} ${when}`;
	const left = fmt(s.limit - s.spent);
	const overBox = s.boxes.find((b) => b.status === 'over');
	if (overBox) return `${left} ${s.clock.finished ? 'under' : 'left'} overall, but ${BOX_TITLES[overBox.id]} ${s.clock.finished ? 'went' : 'is'} over by ${fmt(overBox.spent - overBox.limit)}`;
	if (s.clock.finished) return `${left} under ${when}`;
	return `${left} left ${when}`;
}

export interface PlanLine {
	/** spare: more has landed than the plan needs. short: less has. none: no budget, or nothing in yet. */
	kind: 'spare' | 'short' | 'none';
	cents: number;
	words: string;
}

/**
 * "If you stick to the plan": what has landed against every job it has this month. From batch
 * X-2 this is the plan page's own sum (money-plan.ts `monthJobs`), so the dashboard's "spare" and
 * the plan page's "No job yet" are always the same figure: the three boxes at their limits, what
 * has already been spent outside the plan, tax to put aside, money moved to your other side and
 * savings you have marked. Never a colour: before the month's money is all in, being short of
 * the plan is not a judgement.
 */
export function planLine(j: Jobs, s: SideMonth): PlanLine {
	if (s.limit <= 0) return { kind: 'none', cents: 0, words: 'No budget yet, so nothing to compare the money in with' };
	if (j.left >= 0) return { kind: 'spare', cents: j.left, words: j.outside > 0 ? 'spare if you stick to the rest of the plan' : 'spare if you stick to the plan' };
	return { kind: 'short', cents: -j.left, words: s.clock.finished ? 'less came in than the plan needed' : 'less has landed so far than the plan needs' };
}

/**
 * What the "spare" figure has already taken off, beyond the three boxes, so the line can say so:
 * "after $420 tax to put aside and $1,000 paid to yourself". Empty when it is the boxes alone.
 */
export function planCounted(j: Jobs, side: Area, fmt: Fmt = formatMoney): string {
	const parts = [
		j.outside > 0 ? `${fmt(j.outside)} already spent outside the plan` : '',
		j.tax ? `${fmt(j.tax)} tax to put aside` : '',
		j.movedOut > 0 ? `${fmt(j.movedOut)} ${side === 'business' ? 'paid to yourself' : 'put into the business'}` : '',
		j.setAside > 0 ? `${fmt(j.setAside)} for savings` : ''
	].filter(Boolean);
	return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The months a "usual month" estimate was averaged over: "October and November". */
export function usualMonths(months: string[]): string {
	const names = months.map((m) => monthLabel(m).split(' ')[0]);
	return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Under the pace graph: "$29.00 under an even pace." No estimate: just two figures compared. */
export function paceNote(pace: DashSide['pace'], clock: Clock, fmt: Fmt = formatMoney): string {
	if (pace.limit <= 0) return 'No everyday limit on this side yet, so there is no pace to compare with.';
	if (clock.day <= 0) return 'This month hasn’t started yet.';
	const now = pace.points[Math.min(clock.day, pace.points.length) - 1];
	const spent = now?.spent ?? 0;
	const even = now?.even ?? 0;
	const past = spent > pace.limit ? ', and past the month’s limit' : '';
	if (clock.finished) return spent > pace.limit ? `Finished ${fmt(spent - pace.limit)} over the everyday limit.` : `Finished ${fmt(pace.limit - spent)} under the everyday limit.`;
	if (spent > even) return `${fmt(spent - even)} over an even pace${past}.`;
	if (spent < even) return `${fmt(even - spent)} under an even pace.`;
	return 'Right on an even pace.';
}

/** What's left to spend a day in a box that still has days to run: "about $43.33 a day for 9 days". */
export function perDayLeft(spent: number, limit: number, clock: Clock, fmt: Fmt = formatMoney): string {
	const days = clock.days - clock.day;
	if (clock.finished || clock.day <= 0 || days <= 0 || limit <= spent) return '';
	return `about ${fmt(Math.round((limit - spent) / days))} a day for ${days} ${days === 1 ? 'day' : 'days'}`;
}

/**
 * The line under a closed box. Bills: what is still to come and when ("$270.00 still to come:
 * Phone Mon 28 Dec, Insurance Wed 30 Dec"). Everyday: what's left, and about how much a day.
 */
export function boxNote(b: Box, clock: Clock, year: number, fmt: Fmt = formatMoney): string {
	if (b.id !== 'bills' || b.limit <= 0 || b.status === 'over') {
		const perDay = b.id === 'everyday' && b.status === 'ok' ? perDayLeft(b.spent, b.limit, clock, fmt) : '';
		return boxWords(b, fmt) + (perDay ? `, ${perDay}` : '');
	}
	const open = b.rows
		.flatMap((r) => (r.dues ?? []).filter((d) => !d.paid).map((d) => ({ label: r.label, due: d.due, late: d.late, cents: Math.round(r.limit / (r.dues?.length || 1)) })))
		.sort((x, y) => x.due.localeCompare(y.due) || x.label.localeCompare(y.label));
	// A bill with no due date: whatever of its usual month's worth hasn't been paid yet.
	const loose = b.rows.filter((r) => r.undated && r.limit > r.spent);
	const cents = open.reduce((a, o) => a + o.cents, 0) + loose.reduce((a, r) => a + r.limit - r.spent, 0);
	if (!cents) return clock.finished ? 'All paid' : 'All paid for this month';
	const late = open.filter((o) => o.late).length;
	const named = open.slice(0, 2).map((o) => `${o.label} ${shortDate(o.due, year)}`);
	const more = open.length - named.length + loose.length;
	const list = more > 0 ? `${named.join(', ')} and ${more} more` : named.join(', ');
	const head = clock.finished ? `${fmt(cents)} not seen` : `${fmt(cents)} still to come`;
	return `${head}${named.length ? `: ${list}` : ''}${late && !clock.finished ? ` · ${late} not seen yet` : ''}`;
}

const IN_WORD: Record<IncomeType | 'untagged', string> = { social_security: 'Centrelink', employee: 'wages', sole_trader: 'sole trader income', other: 'other income', untagged: 'not tagged yet' };

/** One source of money in as a heading: "Centrelink", "Wages", "Not tagged yet". */
export const inLabel = (type: IncomeType | 'untagged') => IN_WORD[type][0].toUpperCase() + IN_WORD[type].slice(1);

/** Where a month's money in came from, in words: "Centrelink $900.00 · wages $250.00 · from your business $1,500.00". */
export function inWords(i: MoneyIn, side: Area, fmt: Fmt = formatMoney): string {
	const bits = i.byType.map((t) => `${IN_WORD[t.type]} ${fmt(t.cents)}`);
	if (i.fromOtherSide) bits.push(`from your ${side === 'personal' ? 'business' : 'personal accounts'} ${fmt(i.fromOtherSide)}`);
	return bits.join(' · ');
}
