// Batch Z-2 (25 Dec 2026): the day. Release 2 of 3 of "One frame" (Z-1 the frame, Z-2 the day,
// Z-3 the areas), from the plan Dave approved on 24 Dec 2026.
//
// What this release promises, and the test for each:
//   one sum, two places   the number beside Do in the menu, the small strip in the top bar and
//                         the numbers on the screens come from the same sums (hand-worked here)
//   the day strip         its words never run into each other
//   calm rows             a resting row shows one main button and "more"; every other action is
//                         still in the page, one step away: the mouse, the keyboard, or "more"
//   rank without colour   a rank's edge differs in height as well as colour, and says its rank
//   quick add             one line on Today, and the search box's last line. Both are the plain
//                         add (your own words, no AI), and no helper gains a power
//   one next step         Capture, Plan, Do and Review each end with one next step
//   guided reviews        one step at a time; every step keeps its name, still folds, and can be
//                         opened directly
// No database is needed here. On the TEST database (the menu's number equals the screen's own,
// Test Bob sees none of Test Alice's, a quick add lands on today and in To sort): tests/z2-db.test.ts.
// "Nothing is lost" (every action and link from before the frame) is still held by tests/z1.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { APP, PARTS, markupOf, rulesOf, valueOf } from './frame-scale.ts';
import { awakeHours, dayCount, fixedLeft, fixedThings, freeLeft, habitCount, habitNote, stripEvents, weekWords } from '../src/lib/today.ts';
import { EVENT_ROOM, NOW_ROOM, clock, dayBlocks, hourMarks, minutesNowIn, stripLabels } from '../src/lib/day-blocks.ts';
import { waitsToSort } from '../src/lib/capture.ts';
import { rankLabel } from '../src/lib/ranking.ts';
import { SEARCH_MIN } from '../src/lib/search.ts';
import { SAID_FOR_MS, addLine } from '../src/lib/forms.ts';
import { timeline } from '../src/lib/load-check.ts';
import { dayTurned } from '../src/lib/days.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';

const read = (f: string) => readFileSync(f, 'utf8');
const TODAY = '2026-12-25';

// A made-up day: awake 07:00 to 22:00, three fixed things.
const DAY = [
	{ title: 'Dentist', starts: '09:30', ends: '10:15' },
	{ title: 'Lunch with Sam', starts: '12:30', ends: '13:30' },
	{ title: 'Drinks', starts: '18:00', ends: '20:00' }
];

describe('one sum, two places: the sums behind Today’s numbers and the menu’s', () => {
	it('done of total counts every task on the day, done or not', () => {
		expect(dayCount([])).toEqual({ done: 0, total: 0 });
		expect(dayCount([{ done_at: null }, { done_at: '2026-12-25T01:00:00Z' }, { done_at: null }])).toEqual({ done: 1, total: 3 });
	});
	it('habits: ticked, of the ones you haven’t skipped', () => {
		// Four due: one ticked, one open, one skipped, and one ticked after being skipped (it counts as done).
		const routines = [{ habits: [{ rating: 3 }, { rating: null }, { rating: null, skipped: true }] }, { habits: [{ rating: 1, skipped: true }] }];
		expect(habitCount(routines)).toEqual({ done: 2, total: 3, skipped: 1 });
		expect(habitCount([])).toEqual({ done: 0, total: 0, skipped: 0 });
	});
	it('the habits line says which routine is done and which is next', () => {
		const open = { rating: null };
		const ticked = { rating: 3 };
		expect(habitNote([{ label: 'Morning', habits: [] }])).toBe('None due today');
		expect(habitNote([{ label: 'Morning', habits: [ticked, ticked] }, { label: 'Midday', habits: [open] }, { label: 'Night', habits: [open] }])).toBe('Morning done · midday next');
		expect(habitNote([{ label: 'Morning', habits: [open] }])).toBe('Morning next');
		expect(habitNote([{ label: 'Morning', habits: [ticked] }])).toBe('All done for today');
		// A routine you skipped is not called "done".
		expect(habitNote([{ label: 'Morning', habits: [{ rating: null, skipped: true }] }, { label: 'Night', habits: [open] }])).toBe('Night next');
	});
	it('free time left: awake time from now, minus what’s fixed in it', () => {
		// Awake 07:00 to 22:00 is 900 minutes; the three fixed things take 45 + 60 + 120 = 225.
		expect(freeLeft('07:00', '22:00', DAY, 6 * 60)).toBe(675); // before you're up: the whole day (11 h 15)
		// At 10:00: 720 minutes are left; the dentist has 15 to run, then 60 and 120. 720 - 195 = 525.
		expect(freeLeft('07:00', '22:00', DAY, 10 * 60)).toBe(525);
		expect(freeLeft('07:00', '22:00', DAY, 21 * 60)).toBe(60);
		expect(freeLeft('07:00', '22:00', DAY, 23 * 60)).toBe(0); // after bedtime
		expect(freeLeft('07:00', '22:00', [], 12 * 60)).toBe(600);
	});
	it('fixed things still to come, counting one that is under way', () => {
		expect(fixedLeft(DAY, 10 * 60)).toBe(3); // the dentist runs till 10:15
		expect(fixedLeft(DAY, 10 * 60 + 15)).toBe(2);
		expect(fixedLeft(DAY, 21 * 60)).toBe(0);
	});
	it('awake hours: that day’s own times if you set them, else your usual ones, else 07:00 to 22:00', () => {
		expect(awakeHours({ wake: '06:30:00', sleep: null }, { usual_wake: '07:00:00', usual_sleep: '22:30:00' })).toEqual({ wake: '06:30', sleep: '22:30' });
		expect(awakeHours(null, null)).toEqual({ wake: '07:00', sleep: '22:00' });
	});
	it('a day’s fixed things are the same list for Today’s strip and the top bar’s', () => {
		const fixed = fixedThings({
			events: [{ id: 'e1', title: 'Dentist', starts: '09:30:00', ends: '10:15:00' }],
			blocks: [
				{ id: 'b1', kind: 'shift', title: 'Shift', starts: '14:00:00', ends: '17:00:00', minutes: null },
				{ id: 'b2', kind: 'task', title: 'Loose work', starts: null, ends: null, minutes: 60 } // no set time: not fixed
			],
			google: [
				{ id: 'g1', title: 'Lunch', starts: '12:30:00', ends: '13:30:00' },
				{ id: 'g2', title: 'All day', starts: null, ends: null } // all-day: no place on the strip
			],
			habitBlocks: [{ id: 'habits-morning', routine: 'morning', title: 'Morning habits', minutes: 15, starts: '07:00', ends: '07:15', habits: [{ name: 'Stretch' }, { name: 'Vitamins' }] } as never]
		});
		expect(fixed.map((f) => f.title)).toEqual(['Dentist', 'Shift (work)', 'Lunch (Google)', 'Morning habits: Stretch, Vitamins']);
		// On the strip a routine's block is just "Habits".
		expect(stripEvents(fixed).map((e) => e.title)).toEqual(['Dentist', 'Shift (work)', 'Lunch (Google)', 'Habits']);
		// Both places build the day through these two, in this order.
		for (const f of [`${APP}/today/+page.server.ts`, 'src/lib/server/day-strip.ts']) expect(read(f), f).toMatch(/stripEvents\((events|fixedThings\()/);
		expect(read(`${APP}/today/+page.server.ts`)).toContain('const events = fixedThings({ events: eventsNear.filter((e) => e.day === today), blocks, google, habitBlocks: habitDay.blocks });');
		expect(read('src/lib/server/day-strip.ts')).toContain('events: stripEvents(fixedThings({ events, blocks, google, habitBlocks: habitDay.blocks })),');
	});
	it('the menu’s number and Today’s tile use the one count; the board’s To sort and Capture’s list use the one rule', () => {
		expect(read(`${APP}/today/+page.server.ts`)).toContain('counts: dayCount(all),');
		expect(read(`${APP}/today/+page.server.ts`)).toContain('const all = timing.apply(nearby.filter((t) => t.planned_for === today));');
		expect(read('src/lib/server/day-strip.ts')).toContain("const { data, error } = await db.from('tasks').select('done_at').is('deleted_at', null).eq('planned_for', today);");
		expect(read('src/lib/server/day-strip.ts')).toContain('return error || !data ? null : dayCount(data);');
		expect(read(`${APP}/capture/+page.server.ts`)).toContain('.filter((t) => waitsToSort(t, today))');
		expect(read(`${APP}/week/+page.server.ts`)).toContain('toSortAll: open.filter((t) => waitsToSort(t, today)).length');
		expect(read(`${APP}/week/+page.svelte`)).toContain('<Tile label="To sort" value={String(data.toSortAll)}');
	});
	it('what waits in To sort: unsorted, not parked, and not planned for a later day', () => {
		const t = (o: object) => ({ category_id: null, rank: null, planned_for: null, ...o }) as never;
		expect(waitsToSort(t({}), TODAY)).toBe(true);
		expect(waitsToSort(t({ planned_for: TODAY }), TODAY)).toBe(true); // added from Today's one line
		expect(waitsToSort(t({ planned_for: '2026-12-24' }), TODAY)).toBe(true); // left over from yesterday
		expect(waitsToSort(t({ planned_for: '2026-12-26' }), TODAY)).toBe(false); // planned for a later day
		expect(waitsToSort(t({ category_id: 'c1' }), TODAY)).toBe(true); // half sorted still waits
		expect(waitsToSort(t({ category_id: 'c1', rank: 'important' }), TODAY)).toBe(false);
		expect(waitsToSort(t({ waiting_on: 'Sam' }), TODAY)).toBe(false);
		expect(waitsToSort(t({ someday: true }), TODAY)).toBe(false);
	});
	it('a habit’s last seven days are said in words too', () => {
		const states = ['done', 'done', 'skipped', 'missed', 'today', 'not-due', 'before'].map((state) => ({ state }));
		expect(weekWords(states)).toBe('2 done, 1 skipped, 1 missed');
		expect(weekWords([{ state: 'today' }])).toBe('nothing yet');
		const grid = read(`${PARTS}/HabitGrid.svelte`);
		expect(grid).toContain('<span class="wk" role="img" aria-label="Last 7 days: {weekWords(h.week)}" title="Last 7 days: {weekWords(h.week)}">');
		// Done is filled, skipped is struck through, missed is an empty box: three shapes, not three colours.
		const wk = rulesOf(`${PARTS}/HabitGrid.svelte`).filter((r) => r.selector.startsWith('.wk i.'));
		expect(valueOf(wk.find((r) => r.selector === '.wk i.done')!, 'background')).toBe('var(--accent)');
		expect(valueOf(wk.find((r) => r.selector === '.wk i.skipped')!, 'background')).toContain('linear-gradient(');
		expect(valueOf(wk.find((r) => r.selector === '.wk i.missed')!, 'background')).toBeUndefined();
	});
});

describe('the day strip: half-hour blocks, and words that never run into each other', () => {
	const blocks = dayBlocks('07:00', '22:00', DAY, null, 30);
	it('half-hour blocks across the awake day', () => {
		expect(blocks).toHaveLength(30);
		expect(blocks.map((b) => b.at).slice(0, 3)).toEqual([420, 450, 480]);
		// 09:30 to 10:15 fills the 09:30 and 10:00 blocks; 10:30 is free again.
		expect(blocks.slice(4, 8).map((b) => b.state)).toEqual(['free', 'fixed', 'fixed', 'free']);
		expect(blocks[5].label).toBe('Dentist');
		// The hour blocks of before are unchanged (tests/look.test.ts holds them).
		expect(dayBlocks('07:00', '22:00', DAY, null)).toHaveLength(15);
	});
	it('each label runs from its own start to the next label’s start', () => {
		expect(stripLabels(blocks, DAY, null)).toEqual([
			{ from: 5, to: 11, end: false, time: '09:30', text: 'Dentist', now: false },
			{ from: 11, to: 22, end: false, time: '12:30', text: 'Lunch with Sam', now: false },
			{ from: 22, to: 30, end: false, time: '18:00', text: 'Drinks', now: false }
		]);
	});
	it('"now" always shows, and names what is on when that thing’s own label gave way to it', () => {
		// 09:40, during the dentist: "now" takes blocks 5 and 6, so the dentist's own label (which
		// would start at 5) is left out and its name rides beside "now".
		const at = 9 * 60 + 40;
		const now = dayBlocks('07:00', '22:00', DAY, at, 30);
		expect(stripLabels(now, DAY, at)).toEqual([
			{ from: 5, to: 11, end: false, time: '09:40', text: 'Dentist', now: true },
			{ from: 11, to: 22, end: false, time: '12:30', text: 'Lunch with Sam', now: false },
			{ from: 22, to: 30, end: false, time: '18:00', text: 'Drinks', now: false }
		]);
		// Outside the awake day there is no "now".
		expect(stripLabels(blocks, DAY, 6 * 60).some((l) => l.now)).toBe(false);
	});
	it('things packed together: the first keeps its room and the ones inside it are left out', () => {
		const packed = ['A', 'B', 'C', 'D'].map((title, i) => ({ title, starts: `${String(9 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`, ends: `${String(9 + Math.floor((i + 1) / 2)).padStart(2, '0')}:${(i + 1) % 2 ? '30' : '00'}` }));
		// 09:00, 09:30, 10:00, 10:30 are blocks 4 to 7. A keeps 4, 5 and 6; D is the next that fits.
		expect(stripLabels(dayBlocks('07:00', '22:00', packed, null, 30), packed, null).map((l) => [l.text, l.from, l.to])).toEqual([['A', 4, 7], ['D', 7, 30]]);
	});
	it('a thing at the very end of the day starts its words early enough to fit', () => {
		const late = [{ title: 'Wind down', starts: '21:30', ends: '22:00' }];
		expect(stripLabels(dayBlocks('07:00', '22:00', late, null, 30), late, null)).toEqual([{ from: 27, to: 30, end: true, time: '21:30', text: 'Wind down', now: false }]);
	});
	it('never overlaps, whatever the day holds (300 made-up days)', () => {
		// A small fixed pseudo-random run, so the same days are tried every time.
		let seed = 20261225;
		const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n);
		const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
		for (let day = 0; day < 300; day++) {
			const events = Array.from({ length: rnd(9) }, (_, i) => {
				const starts = 6 * 60 + rnd(17 * 4) * 15;
				return { title: `T${i}`, starts: hhmm(starts), ends: hhmm(Math.min(23 * 60 + 45, starts + 15 + rnd(8) * 15)) };
			});
			const now = rnd(4) === 0 ? null : 5 * 60 + rnd(19 * 60);
			const bl = dayBlocks('07:00', '22:00', events, now, 30);
			const labels = stripLabels(bl, events, now);
			for (let i = 0; i < labels.length; i++) {
				const l = labels[i];
				// Each starts where the one before ends, keeps the room it needs, and the last ends with the strip.
				expect(l.from, `day ${day}`).toBeGreaterThanOrEqual(0);
				expect(l.to, `day ${day}`).toBe(labels[i + 1]?.from ?? bl.length);
				expect(l.to - l.from, `day ${day}`).toBeGreaterThanOrEqual(l.now ? NOW_ROOM : EVENT_ROOM);
			}
			// "Now" is there whenever now is inside the awake day, and only once.
			expect(labels.filter((l) => l.now).length, `day ${day}`).toBe(now !== null && now >= 420 && now < 1320 ? 1 : 0);
		}
	});
	it('the hours over the strip: the first, every third, and the hour the day ends', () => {
		const marks = hourMarks(blocks);
		expect(marks.map((m) => m.text)).toEqual(['07', '10', '13', '16', '19', '22']);
		expect(marks.map((m) => [m.from, m.to])).toEqual([[0, 6], [6, 12], [12, 18], [18, 24], [24, 28], [28, 30]]);
		expect(marks[marks.length - 1].end).toBe(true);
	});
	it('the strip says the day in words, and the top bar’s small one has no words of its own', () => {
		const strip = read(`${PARTS}/DayBlocks.svelte`);
		expect(strip).toContain('<div class="day" class:mini role="img" aria-label={said}>');
		expect(strip).toContain('const marks = $derived(mini ? [] : hourMarks(blocks));');
		expect(strip).toContain('const labels = $derived(mini ? [] : stripLabels(blocks, events, now));');
	});
});

describe('the top bar and the menu: a small day strip, and done of total beside Do', () => {
	const nav = read(`${PARTS}/ConsoleNav.svelte`);
	const shell = read(`${APP}/+layout.svelte`);
	const server = read(`${APP}/+layout.server.ts`);
	const sums = read('src/lib/server/day-strip.ts');
	it('the count shows only when something is on today, and says its words', () => {
		expect(nav).toContain('{#if s.href === \'/today\' && !big && dayCount && dayCount.total > 0}<span class="count" aria-label="{dayCount.done} of {dayCount.total} done today">{dayCount.done}/{dayCount.total}</span>{/if}');
		expect(shell).toContain('dayCount={dayOver ? null : data.dayCount}');
	});
	it('the strip is in a PC’s top bar on every screen but Today (which has the big one), and is a way to Today', () => {
		expect(shell).toContain("{#if data.dayStrip && !dayOver && page.url.pathname !== '/today'}");
		expect(shell).toMatch(/<a class="day-mini" href="\/today" title="Your day: open Today">\s*<DayBlocks wake=\{data\.dayStrip\.wake\} sleep=\{data\.dayStrip\.sleep\} events=\{data\.dayStrip\.events\} timeZone=\{data\.dayStrip\.timeZone\} dayEndsAt=\{data\.dayStrip\.dayEndsAt\} day=\{shortDate\(data\.dayStrip\.day\)\} mini \/>/);
		const rules = rulesOf(`${APP}/+layout.svelte`);
		expect(valueOf(rules.find((r) => r.selector === '.day-mini' && !r.media)!, 'display')).toBe('none');
		expect(valueOf(rules.find((r) => r.selector === '.day-mini' && r.media === '@media (min-width: 1100px)')!, 'display')).toBe('inline-flex');
	});
	it('both are read with your own sign-in, and either one that can’t be read shows nothing', () => {
		expect(server).toContain('today.then((day) => dayCounts(locals.supabase, day)).catch(() => null),');
		// A phone's top bar has no room for the strip, so its reads aren't made there.
		expect(server).toContain('phone ? null : today.then((day) => dayStrip(locals.supabase, day)).catch(() => null)');
		expect(server).not.toMatch(/adminClient|service_role|SERVICE_ROLE/);
		expect(sums).not.toMatch(/adminClient|service_role|SERVICE_ROLE/);
		// Never a strip with a piece missing, never a wrong number.
		expect(sums).toContain('if (profile.error || !profile.data) return null;');
		expect(sums).toContain('if (track.list.length) return null;');
	});
	it('they only read, and they are quiet: nothing is written, nothing pings', () => {
		expect(sums).not.toMatch(/\.(insert|update|upsert|delete|rpc)\(/);
		for (const text of [nav, read(`${PARTS}/DayBlocks.svelte`), read(`${PARTS}/Tile.svelte`)]) expect(text).not.toMatch(/Notification|pushManager|showNotification|role="alert"/);
	});
});

describe('calm rows: one main button and "more" at rest; everything else one step away', () => {
	const ROWS = [
		{ file: `${PARTS}/TaskRow.svelte`, group: 'rest' },
		{ file: `${PARTS}/SortRow.svelte`, group: 'rest' },
		{ file: `${PARTS}/QuickTools.svelte`, group: 'tools' },
		{ file: `${APP}/plan/+page.svelte`, group: 'rest' }
	];
	for (const { file, group } of ROWS) {
		const inner = `.${group}-in`;
		it(`${file}: the other actions are hidden at rest, and come back three ways`, () => {
			const rules = rulesOf(file);
			// At rest: out of sight, and not pressable by accident.
			const base = rules.find((r) => !r.media && r.selector === inner)!;
			expect(valueOf(base, 'opacity')).toBe('0');
			expect(valueOf(base, 'pointer-events')).toBe('none');
			// 1. The keyboard: reaching any of them shows them all.
			const keys = rules.find((r) => !r.media && r.selector.includes(`${inner}:focus-within`) && /li:has\(:focus-visible\)\)? /.test(r.selector) && r.selector.endsWith(inner))!;
			expect(valueOf(keys, 'opacity')).toBe('1');
			expect(valueOf(keys, 'pointer-events')).toBe('auto');
			// 2. The mouse on the row (only where there is a mouse).
			const mouse = rules.find((r) => r.media === '@media (hover: hover) and (pointer: fine)' && /li:hover\)? /.test(r.selector) && r.selector.endsWith(inner))!;
			expect(valueOf(mouse, 'opacity')).toBe('1');
			expect(valueOf(mouse, 'pointer-events')).toBe('auto');
			// 3. "More": a line of their own (this is the way on a phone).
			const shown = rules.find((r) => !r.media && r.selector === `.${group}.show ${inner}`)!;
			expect(valueOf(shown, 'opacity')).toBe('1');
			expect(valueOf(shown, 'position')).toBe('static');
			expect(valueOf(shown, 'pointer-events')).toBe('auto');
		});
		it(`${file}: they are shown and hidden, never taken out of the page; one "more" names its task`, () => {
			const markup = markupOf(read(file));
			expect(markup).toContain(`<div class="${group}" class:show={`);
			expect(markup).not.toMatch(/\{#if more\b/);
			expect(markup.match(/class="(?:act )?more"/g)).toHaveLength(1);
			// It says whether it is open, and whose "more" it is.
			const button = markup.slice(markup.search(/<button type="button" class="(?:act )?more"/)).slice(0, 420);
			expect(button).toContain('aria-expanded={more');
			expect(button).toMatch(/aria-label="More[^"]*\{(?:task\.|t\.)?title\}"/);
		});
	}
	it('a task on Today: the timer is the one button; focus, frog, not today, edit and delete are one step away', () => {
		const row = markupOf(read(`${PARTS}/TaskRow.svelte`));
		const restAt = row.indexOf('<div class="rest" class:show={more}>');
		const mainAt = row.indexOf("{#if place === 'dump'}", restAt);
		const moreAt = row.indexOf('class="act more"');
		expect(restAt).toBeGreaterThan(0);
		expect(mainAt).toBeGreaterThan(restAt);
		expect(moreAt).toBeGreaterThan(mainAt);
		const rest = row.slice(restAt, mainAt);
		for (const there of ['<RankFlag', 'href="/focus/{task.id}"', 'action="?/frog"', 'action="?/offToday"', 'aria-label="Edit: {title}"', 'action="?/remove"']) expect(rest, there).toContain(there);
		// One main button: "do today" in the dump, the timer everywhere else. Never both.
		const main = row.slice(mainAt, moreAt);
		expect([...main.matchAll(/<form method="POST" action=(?:"([^"]+)"|\{([^}]+)\}) class="main"/g)].map((m) => m[1] ?? m[2])).toEqual(['?/today', "timing ? '/timer?/stop' : '/timer?/start'"]);
		expect(main).toMatch(/^\{#if place === 'dump'\}[\s\S]*\{:else\}[\s\S]*\{\/if\}/);
		expect(main.match(/<button class="act"/g)).toHaveLength(2);
	});
	it('a task on the day planner: one arrow back to the Dump; timer, frogs, tuck and edit are one step away', () => {
		const plan = markupOf(read(`${APP}/plan/+page.svelte`));
		const restAt = plan.indexOf('<div class="rest" class:show={more === t.id}>');
		const mainAt = plan.indexOf("<form method=\"POST\" action={act('offToday')}", restAt);
		const moreAt = plan.indexOf('class="more"', mainAt);
		expect(restAt).toBeGreaterThan(0);
		expect(mainAt).toBeGreaterThan(restAt);
		expect(moreAt).toBeGreaterThan(mainAt);
		const rest = plan.slice(restAt, mainAt);
		for (const there of ["'/timer?/stop' : '/timer?/start'", "action={act('frog')}", "action={act('littleFrog')}", "action={act('nestTask')}", 'aria-label="Edit: {t.title}"']) expect(rest, there).toContain(there);
		expect(plan.slice(mainAt, moreAt)).toContain('<button class="arrow" aria-label="Back to the Dump: {t.title}" title="Back to the Dump">→</button>');
		// The Dump side: the arrow across and the tick stay; the six tools are the shared calm group.
		expect(plan).toContain('<QuickTools');
		const tools = markupOf(read(`${PARTS}/QuickTools.svelte`));
		const group = tools.slice(tools.indexOf('<div class="tools-in">'), tools.indexOf('class="more"'));
		for (const there of ['<RankFlag', "toggle('cat')", "toggle('date')", "toggle('time')", 'title="Edit everything"', "action={act('remove')}"]) expect(group, there).toContain(there);
	});
	it('the week board’s moves are arrows that keep their words', () => {
		const board = read(`${APP}/week/+page.svelte`);
		for (const words of ['This week →', '← Backlog', 'Today →', '← Not today']) expect(board, words).toContain(words);
		expect(board).toMatch(/title=\{label\}[^>]*aria-label=|aria-label=[^>]*title=\{label\}/);
	});
});

describe('rank without colour: the edge down the left of a row', () => {
	const file = `${PARTS}/RankEdge.svelte`;
	it('three ranks are three heights, and "not ranked" is a dashed line', () => {
		const rules = rulesOf(file);
		const height = (rank: string) => valueOf(rules.find((r) => r.selector === `.rank-${rank}`)!, 'height');
		expect(height('time_sensitive')).toBe('calc(100% - 0.8rem)');
		expect(height('important')).toBe('calc(66% - 0.5rem)');
		expect(height('less_important')).toBe('calc(33% - 0.25rem)');
		expect(valueOf(rules.find((r) => r.selector === '.rank-none')!, 'border-left')).toBe('1px dashed var(--muted)');
	});
	it('it says the rank in words, to a screen reader and when you point at it', () => {
		const part = read(file);
		expect(part).toContain('const said = $derived(`Rank: ${rankLabel(rank)}`);');
		expect(part).toContain('<span class="edge rank-{rank ?? \'none\'}" role="img" aria-label={said} title={said}></span>');
		expect(rankLabel(null)).toBe('Not ranked');
		expect(['time_sensitive', 'important', 'less_important'].map(rankLabel)).toEqual(['Time-sensitive', 'Important', 'Less important']);
	});
	it('every list of tasks has it', () => {
		for (const f of [`${PARTS}/TaskRow.svelte`, `${PARTS}/SortRow.svelte`, `${APP}/plan/+page.svelte`, `${APP}/week/+page.svelte`]) expect(markupOf(read(f)), f).toMatch(/<RankEdge (rank=\{|\{rank\})/);
	});
});

describe('numbers at a glance: the tiles', () => {
	const tile = read(`${PARTS}/Tile.svelte`);
	it('the bar and the blocks only repeat what the words say', () => {
		expect(tile).toContain('<span class="bar" aria-hidden="true">');
		expect(tile).toContain('<span class="sq" aria-hidden="true">');
		expect(tile).toContain('<span class="ui-fig fig">{value}</span>{#if unit}<span class="unit">{unit}</span>{/if}');
		expect(tile).toContain('{#if note}<span class="ui-note note">{note}</span>{/if}');
		// More than eight blocks is a bar's job (twelve overflowed the tile).
		expect(tile).toContain('const MAX_BLOCKS = 8;');
	});
	it('Today’s four say where they come from, and estimates say "estimate"', () => {
		const today = read(`${APP}/today/+page.svelte`);
		expect(today.match(/<Tile\b/g)).toHaveLength(4);
		expect(today).toContain("`${left} to go · about ${hoursText(data.openMinutes)} · estimate`");
		expect(today).toContain('note="{stillFixed} fixed to come · awake till {data.sleep} · estimate"');
		expect(today).toContain('note="From Money · an estimate"');
		// Money's number shows only when Money could be read: nothing rather than a wrong figure.
		expect(today).toContain('{#if data.safeCents !== null}');
		expect(read(`${APP}/today/+page.server.ts`)).toContain('moneyGlance(db, today).catch(() => null)');
	});
	it('the week board’s four, with its estimate words kept', () => {
		const board = read(`${APP}/week/+page.svelte`);
		expect(board.match(/<Tile\b/g)).toHaveLength(4);
		expect(board).toMatch(/Estimate: awake hours minus .*fixed events, work and habits/);
		expect(board).toContain('of habits from today to Sunday');
	});
});

describe('what the click-through found, held in place', () => {
	/** Every screen and part outside Money's own (Money's screens are not in this plan). */
	const outside = () => {
		const files: string[] = [];
		const walk = (dir: string) => {
			for (const f of readdirSync(dir, { withFileTypes: true })) {
				const path = `${dir}/${f.name}`;
				if (f.isDirectory()) walk(path);
				else if (f.name.endsWith('.svelte') && !path.includes('/money/')) files.push(path);
			}
		};
		walk('src');
		return files;
	};
	it('a tile’s words wrap: a note or an estimate is never cut short', () => {
		const rules = rulesOf(`${PARTS}/Tile.svelte`);
		const at = (selector: string) => rules.find((r) => r.selector === selector && !r.media)!;
		expect(valueOf(at('.note'), 'overflow-wrap')).toBe('anywhere');
		expect(valueOf(at('.v'), 'flex-wrap')).toBe('wrap');
		// The figure stays in one piece ("$1,600.55" never splits); the words under it don't have to.
		expect(valueOf(at('.note'), 'white-space')).toBeUndefined();
		expect(read(`${PARTS}/Tile.svelte`)).not.toContain('ellipsis');
	});
	it('no "·" loses the space before or after it at the edge of a condition', () => {
		const files = outside();
		expect(files.length).toBeGreaterThan(60);
		const lost = files.filter((f) => /\{(?:#if|:else if|:else)[^}]*\} +·|· +\{(?:\/if|:else)/.test(read(f)));
		expect(lost).toEqual([]);
	});
	it('the planner’s Dump is ticked with the same mark as everywhere else', () => {
		const plan = read(`${APP}/plan/+page.svelte`);
		expect(plan).toContain('<Mark on={false} label="Tick done: {t.title}" title="Tick done" />');
		expect(plan).not.toContain('.tickbox button');
	});
	it('the check-in’s third step has its name for a screen reader, though a phone shows just the box', () => {
		const card = read(`${PARTS}/MorningCheckin.svelte`);
		expect(card).toContain('<span class="words">Anything new?</span>');
		expect(card).toMatch(/\.words \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\); white-space: nowrap; \}/);
		expect(card).not.toMatch(/\.words \{[^}]*display:\s*none/);
	});
});

describe('the one-line add boxes: type, Enter, type the next one', () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	type Result = { type: string; data?: { message?: string } };
	/** A stand-in for the form and its box: only what addLine touches. */
	function send(typed: string, o: Parameters<typeof addLine>[0] = {}, marked = false) {
		const heard = new Map<string, () => void>();
		const box = {
			value: typed, autofocus: marked, focused: 0,
			focus() { this.focused += 1; },
			addEventListener: (name: string, fn: () => void) => void heard.set(name, fn),
			removeEventListener: (name: string) => void heard.delete(name)
		};
		const formElement = {
			dataset: {} as Record<string, string>, isConnected: true,
			querySelector: (sel: string) => (sel === 'input[name="title"]' ? box : null),
			reset: () => void (box.value = '')
		};
		const formData = new FormData();
		formData.set('title', typed);
		const back = (addLine(o) as unknown as (a: object) => (b: object) => Promise<void>)({ formData, formElement });
		// What the box looked like while the framework was putting the screen right.
		const seen: { marked: boolean; value: string }[] = [];
		const answer = (result: Result) => back({ result, update: async () => void seen.push({ marked: box.autofocus, value: box.value }) });
		return { box, said: formElement.dataset, seen, answer, leave: () => heard.get('blur')?.() };
	}

	it('the box clears at once and keeps the cursor; your words show as saving until they are saved', async () => {
		const log: string[] = [];
		const f = send('  Call the vet ', { start: (t) => log.push(`start ${t}`), end: (t) => log.push(`end ${t}`) });
		expect(f.box.value).toBe('');
		expect(f.box.focused).toBe(1);
		expect(log).toEqual(['start Call the vet']);
		f.box.value = 'Book the';
		await f.answer({ type: 'success', data: { message: 'Added.' } });
		// The framework moves the cursor to a marked box: this one, and only while it saves.
		expect(f.seen).toEqual([{ marked: true, value: 'Book the' }]);
		expect(f.box.autofocus).toBe(false);
		expect(f.box.value).toBe('Book the');
		expect(log).toEqual(['start Call the vet', 'end Call the vet']);
		expect(f.said).toEqual({});
	});
	it('it never pulls you back: leave the box while it saves, and the cursor is left alone', async () => {
		const f = send('Call the vet');
		f.leave();
		await f.answer({ type: 'success' });
		expect(f.seen[0].marked).toBe(false);
	});
	it('a dropped connection: your words are back in the box, the screen stays, and it says so', async () => {
		const f = send('Ring mum back');
		await f.answer({ type: 'error' });
		expect(f.box.value).toBe('Ring mum back');
		expect(f.seen).toEqual([]); // no error page: the framework is never asked to change the screen
		expect(f.said).toEqual({ said: 'Couldn’t save “Ring mum back”. Try again.', saidBad: '' });
		vi.advanceTimersByTime(SAID_FOR_MS);
		expect(f.said).toEqual({});
		expect(f.box.value).toBe('Ring mum back');
	});
	it('the app says no: your words are back, and its reason shows as usual', async () => {
		const f = send('Ring mum back');
		await f.answer({ type: 'failure', data: { message: 'Could not save.' } });
		expect(f.seen).toEqual([{ marked: true, value: 'Ring mum back' }]);
		expect(f.box.value).toBe('Ring mum back');
	});
	it('if you had already typed the next one, that is not touched; the line names what wasn’t saved', async () => {
		const f = send('Ring mum back');
		f.box.value = 'Buy milk';
		await f.answer({ type: 'error' });
		expect(f.box.value).toBe('Buy milk');
		expect(f.said.said).toContain('“Ring mum back”');
	});
	it('the check-in’s box says "added" beside itself, because the new thing isn’t on that card', async () => {
		const f = send('Buy milk', { confirm: true });
		await f.answer({ type: 'success', data: { message: 'Added “Buy milk”.' } });
		expect(f.said).toEqual({ said: 'Added “Buy milk”. ✓' });
		expect(f.box.value).toBe('');
	});
	it('the day planner’s box, which always holds the cursor, keeps its own mark', async () => {
		const f = send('Buy milk', {}, true);
		expect(f.box.focused).toBe(0);
		await f.answer({ type: 'success' });
		expect(f.box.autofocus).toBe(true);
	});
	it('all four boxes use it, and no screen keeps a copy of its own', () => {
		const screens = ['today', 'capture', 'plan'].map((s) => read(`${APP}/${s}/+page.svelte`));
		for (const s of screens) {
			expect(s).toMatch(/const (quickAdd|capture) = addLine\(\{/);
			expect(s).not.toContain('formElement.reset()');
		}
		expect(read(`${PARTS}/MorningCheckin.svelte`)).toContain('class="dump" use:enhance={addLine({ confirm: true })}>');
	});
	it('what it says goes on a line of its own, so the box never shrinks', () => {
		const css = read('src/lib/theme.css');
		expect(css).toMatch(/form\[data-said\]:has\(> input\[name='title'\]:not\(\[type='hidden'\]\)\) \{\s*flex-wrap: wrap;\s*\}/);
		expect(css).toMatch(/form\[data-said\]:has\(> input\[name='title'\]:not\(\[type='hidden'\]\)\)::after \{\s*flex: 1 0 100%;\s*\}/);
	});
});

describe('quick add: your own words, the plain add, no AI', () => {
	it('Today’s one line is Capture’s own save, plus "today"', () => {
		const today = read(`${APP}/today/+page.svelte`);
		expect(today).toMatch(/<form method="POST" action="\?\/capture" class="quick" use:enhance=\{quickAdd\}>\s*<input type="hidden" name="day" value="today" \/>/);
		expect(today).toContain('<input id="add-today" name="title" placeholder="Add a task for today" maxlength="200" autocomplete="off" required aria-label="Add a task for today" />');
		expect(read('src/lib/server/task-actions.ts')).toContain("capture: formAction((db, f) => tasks.capture(db, f.get('title'), f.get('due_date'), f.get('day') === 'today')),");
	});
	it('the save writes a title, an optional date and (from Today) today. Nothing sorts it for you, and nothing is asked of the AI', () => {
		const tasks = read('src/lib/server/tasks.ts');
		const start = tasks.indexOf('export async function capture(');
		const body = tasks.slice(start, tasks.indexOf('\n}\n', start));
		expect(body).toContain("await supabase.from('tasks').insert({ title, ...(due ? { due_date: due } : {}), ...(today ? { planned_for: today } : {}) });");
		expect(body).not.toMatch(/\/ai\/|anthropic|callAi|fetch\(|rank|category/i);
		expect(body).toContain('It still needs sorting.');
	});
	it('the search box’s last line: one plain form with one field, to the same save', () => {
		const box = read(`${PARTS}/SearchBox.svelte`);
		const at = box.indexOf('<form method="POST"');
		const form = box.slice(at, box.indexOf('</form>', at));
		expect(form).toContain('<form method="POST" action="/capture?/capture" id={addId} bind:this={adder} use:enhance={added} hidden>');
		expect(form.match(/<input /g)).toHaveLength(1);
		expect(form).toContain('<input type="hidden" name="title" value={query} />');
		// It is the last line of the list, a real button that names that form, and needs two letters.
		const list = box.slice(box.indexOf('<ul class="list"'), box.indexOf('</ul>'));
		expect(list.indexOf('{#if canAdd}')).toBeGreaterThan(list.indexOf('{/each}'));
		expect(list).toContain('<button type="submit" form={addId} class="add" tabindex="-1">');
		expect(list).toContain('<span class="title">+ Add “{query}” to the dump</span>');
		expect(box).toContain('const canAdd = $derived(query.length >= SEARCH_MIN);');
		expect(SEARCH_MIN).toBe(2);
		expect(box).toContain("placeholder = 'Search, or type something to add'");
	});
	it('it happens only when you choose that line, you stay where you are, and the answer shows under the box', () => {
		const box = read(`${PARTS}/SearchBox.svelte`);
		// With the keys: the add line picked, then Enter. Enter with nothing picked is still a search.
		expect(box).toMatch(/if \(shown && canAdd && at === addAt\) \{\s*e\.preventDefault\(\);\s*adder\?\.requestSubmit\(\);\s*return;/);
		expect(box.match(/requestSubmit\(/g)).toHaveLength(1);
		// Pressed twice in a row it still adds once: the second press is dropped while the first saves.
		expect(box).toMatch(/const added: SubmitFunction = \(\{ cancel \}\) => \{[^}]*?if \(adding\) \{\s*cancel\(\);\s*return;\s*\}\s*adding = true;/);
		expect(box).toMatch(/\} finally \{\s*adding = false;\s*\}/);
		// You stay on the screen you are on: its lists and the menu's numbers are read again.
		expect(box).toContain("if (result.type === 'success') await invalidateAll();");
		expect(box).not.toMatch(/\bupdate\(/);
		expect(box).toContain('{#if said}<p class="said" class:bad={said.bad} role="status">{said.text}</p>{/if}');
		// A problem keeps your words in the box.
		expect(box).toMatch(/if \(answer && !answer\.bad\) \{\s*typed = '';\s*things = \[\];/);
		// And the search screen says so honestly.
		expect(read(`${APP}/search/+page.svelte`)).toContain('Nothing you type here is kept or sent anywhere, unless you press “Add … to the dump” at the end of the list: that saves your words as a task to sort.');
	});
	it('the morning check-in keeps its three actions', () => {
		const checkin = read(`${PARTS}/MorningCheckin.svelte`);
		for (const action of ['action="?/capture"', 'action="?/lightUp"', 'action="?/checkinSkip"']) expect(checkin, action).toContain(action);
		expect(checkin.match(/<div class="step">/g)).toHaveLength(3);
		expect(checkin).toContain('<button class="go lg">Start my day →</button>');
	});
	it('no helper gains a power, and the new parts call nothing', () => {
		expect(Object.keys(ACTIONS)).toHaveLength(44);
		for (const f of ['Tile', 'NextStep', 'Seg', 'RankEdge', 'StepList'].map((n) => `${PARTS}/${n}.svelte`)) {
			expect(read(f), f).not.toMatch(/fetch\(|https?:\/\/|localStorage|sessionStorage|document\.cookie|indexedDB|sendBeacon|WebSocket|Notification|\/ai\/|anthropic|\{@html/);
			expect(read(f), f).not.toMatch(/<form|method="POST"/);
		}
	});
});

describe('one next step: each stage of the day hands you to the next', () => {
	it('Capture → Plan → Do → Review', () => {
		const capture = read(`${APP}/capture/+page.svelte`);
		expect(capture).toContain('<NextStep title="Sort the {data.summary.total} new one{data.summary.total === 1 ? \'\' : \'s\'}" note="a rank and a category each" href="#to-sort" />');
		expect(capture).toContain('<section id="to-sort" aria-label="To sort">');
		expect(read(`${APP}/week/+page.svelte`)).toMatch(/<NextStep title="Plan today" note=\{[^\n]{0,200}\} href="\/plan" \/>/);
		expect(read(`${APP}/plan/+page.svelte`)).toMatch(/\{#if data\.which === 'today'\}\s*<NextStep title="Start my day" note=\{[^\n]{0,200}\} href="\/today" \/>/);
		expect(read(`${APP}/today/+page.svelte`)).toContain('<NextStep title="Wrap up the day" note="the nightly review, tonight" href="/plan/review" />');
	});
	it('"Tomorrow is set" is only said when tomorrow’s plan is confirmed', () => {
		const nightly = read(`${APP}/plan/review/+page.svelte`);
		expect(nightly).toMatch(/\{#if data\.tomorrowSet\}\s*<NextStep done title="Tomorrow is set" note="planned and confirmed" \/>/);
		// Until then the review ends with its one filled button, the way to plan tomorrow.
		expect(nightly).toMatch(/\{:else\}\s*<a class="next ui-btn go lg" href="\/plan\?day=tomorrow">Next: plan tomorrow →<\/a>/);
		const loader = read(`${APP}/plan/review/+page.server.ts`);
		expect(loader).toContain("db.from('day_plans').select('confirmed_at').eq('day', tomorrow).maybeSingle()");
		// If it can't be read it is not "set": never said on a guess.
		expect(loader).toContain('tomorrowSet: !!tomorrowPlan.data?.confirmed_at');
		expect(read(`${APP}/plan/+page.svelte`)).toMatch(/\{#if data\.info\.confirmedAt\}\s*<NextStep done title="Tomorrow is set"/);
	});
	it('the bar is a link, never a second filled button; "done" is a tick and a word', () => {
		const part = read(`${PARTS}/NextStep.svelte`);
		const markup = markupOf(part);
		expect(markup).not.toMatch(/<button|class="[^"]*\bgo\b/);
		expect(markup).toContain('<a class="next-step" {href}><span class="lbl">Next</span>');
		expect(markup).toContain("<span class=\"lbl\">{done ? 'Done' : 'Next'}</span>");
		expect(markup).toContain('{#if done}<span class="arrow" aria-hidden="true">✓</span>{/if}');
	});
	it('the two switches are the one part: the chosen option is lit, and a link is as tall as a button', () => {
		const plan = read(`${APP}/plan/+page.svelte`);
		expect(plan).toContain('{#snippet actions()}<Seg label="Which day" options={days} current={data.which} />{/snippet}');
		expect(plan).toContain("href: '/plan'");
		expect(plan).toContain("href: '/plan?day=tomorrow'");
		expect(read(`${APP}/week/+page.svelte`)).toContain('<Seg wide label="Which column" options={tabs} current={col}');
		const seg = read(`${PARTS}/Seg.svelte`);
		expect(seg).toContain('<div class="seg" class:wide role="group" aria-label={label}>');
		expect(seg).toContain("<a class=\"opt\" href={o.href} aria-current={current === o.value ? 'page' : undefined}>");
		expect(seg).toContain('<button type="button" class="opt" aria-pressed={current === o.value} onclick={() => onpick?.(o.value)}>');
		const rules = rulesOf(`${PARTS}/Seg.svelte`);
		const opt = rules.find((r) => r.selector === '.opt')!;
		expect(valueOf(opt, 'box-sizing')).toBe('border-box');
		expect(valueOf(opt, 'min-height')).toBe('var(--ctl)');
		const chosen = rules.find((r) => r.selector === ".opt[aria-current='page'], .opt[aria-pressed='true']")!;
		expect(valueOf(chosen, 'background')).toBe('var(--pick-bg)');
		expect(valueOf(chosen, 'font-weight')).toBe('800');
	});
});

describe('guided reviews: one step at a time, and every step still its own section', () => {
	const NIGHTLY = [['nightly-checkin', 'checkin'], ['nightly-habits', 'habits'], ['nightly-food', 'food'], ['nightly-sort', 'sort'], ['nightly-leftovers', 'leftovers']];
	const WEEKLY = [['review-so-far', 'sofar'], ['review-monthly', 'monthly'], ['review-balance', 'balance'], ['review-checkins', 'checkins'], ['review-duplicates', 'duplicates'], ['review-habit-ideas', 'habit-ideas'], ['review-missed-goals', 'missed'], ['review-finish', 'finish']];
	for (const [name, file, steps] of [['nightly', `${APP}/plan/review/+page.svelte`, NIGHTLY], ['weekly', `${APP}/review/+page.svelte`, WEEKLY]] as const) {
		it(`the ${name} review: every section kept its name, in order, and is a step`, () => {
			const screen = read(file);
			let last = -1;
			for (const [key, step] of steps) {
				const at = screen.indexOf(`<Fold key="${key}" title="{numberOf('${step}')} · `);
				expect(at, key).toBeGreaterThan(last);
				last = at;
				expect(screen, key).toContain(`note={noteOf('${step}')} guide={at === '${step}'}`);
			}
			// Every section on the screen is a step (none left outside the walk).
			expect(screen.match(/<Fold /g)).toHaveLength(steps.length);
			expect(screen.match(/guide=\{at === '/g)).toHaveLength(steps.length);
			// The list beside them opens any step directly.
			expect(screen).toContain('<StepList {steps} {at} onpick={(key) => (at = key)}');
			// "Next" only moves you on: it is a plain button, not a form.
			expect(screen).toContain('<button type="button" class="lead" onclick={() => nextAfter(key)}>Next: {nextLabel(key)} →</button>');
		});
	}
	it('a guided step opens and folds with the walk, and nothing about it is remembered', () => {
		const fold = read(`${PARTS}/Fold.svelte`);
		expect(fold).toContain('let isOpen = $state((guide === undefined ? open : guide) || isNamed(untrack(() => named)));');
		// A section the address names (a search result) still opens, guided or not.
		expect(fold).toMatch(/\} else if \(isNamed\(named\)\) isOpen = true;\s*else if \(guide !== undefined\) isOpen = guide;\s*else if \(saved === 'open'\) isOpen = true;/);
		expect(fold.match(/if \(guide === undefined\) remember\(storeKey, isOpen \? 'open' : 'closed'\);/g)).toHaveLength(2);
		expect(fold.match(/remember\(storeKey/g)).toHaveLength(2);
		// You can still fold or open any step yourself.
		expect(fold).toMatch(/function toggle\(\) \{\s*isOpen = !isOpen;/);
		// The step you are on is lit, and an ordinary section is untouched.
		expect(fold).toContain('class:lead={guide === true}');
	});
	it('the list of steps says which one you are on, not by colour alone', () => {
		const list = read(`${PARTS}/StepList.svelte`);
		expect(list).toContain("aria-current={at === st.key ? 'step' : undefined}");
		const on = rulesOf(`${PARTS}/StepList.svelte`).find((r) => r.selector === "button[aria-current='step']")!;
		expect(valueOf(on, 'font-weight')).toBe('700');
		expect(valueOf(on, 'background')).toBe('var(--pick-bg)');
	});
	it('the check-in moves on only after it saved', () => {
		expect(read(`${APP}/plan/review/+page.svelte`)).toContain("use:enhance={keepFormThen((said) => { if (said && !said.bad) nextAfter('checkin'); })}");
		expect(read(`${APP}/review/+page.svelte`)).toContain("use:enhance={keepFormThen((said) => { if (said && !said.bad) nextAfter('balance'); })}");
	});
});

describe('two things at the same time', () => {
	// Found on the last read-through before the release, and in the live app too: some of the day's
	// lists named each row by its start time or its words, and the framework refuses to draw a list
	// with two rows of one name. A shift and an event both at 09:00, or one event copied by two
	// calendars, left "Couldn't show your day" where the list should be.
	const SCREENS = ['today', 'week', 'capture', 'plan', 'plan/review', 'review'].map((s) => `${APP}/${s}/+page.svelte`);
	const PARTS_USED = ['MorningCheckin', 'DayBlocks', 'HabitGrid', 'StepList', 'Seg', 'Tile', 'TaskRow', 'SortRow', 'QuickTools', 'SearchBox', 'VoiceDump', 'AskPanel'].map((n) => `${PARTS}/${n}.svelte`);
	/** Every list in a file: what it runs over, and what names each row. */
	const listsIn = (code: string) => [...code.matchAll(/\{#each ((?:[^{}]|\{[^{}]*\})+?) as (?:\[[^\]]*\]|\{[^}]*\}|\w+)(?:, \w+)?(?: \(((?:[^()]|\([^()]*\))+)\))?\}/g)].map((m) => ({ over: m[1], name: m[2] ?? '' }));
	/** A row's place, its own id, or a value that can't come twice (a day, a step, a choice, a column). */
	const SAFE = /^(i|n|id|field|\w+\.(id|key|value|day|at|from|n|category_id|routine|habit\.id|task\.id))$/;

	it('no list on the screens of the day is named by its words or its times', () => {
		let seen = 0;
		for (const f of [...SCREENS, ...PARTS_USED]) {
			for (const l of listsIn(read(f))) {
				seen++;
				expect(l.name, `${f}: ${l.over}`).toMatch(SAFE);
			}
		}
		expect(seen).toBeGreaterThan(60);
		// The check really reads for it: the two lists that broke would be caught.
		for (const bad of ['{#each data.timeline as b (b.starts + b.kind)}', '{#each fixed as e (e.starts + e.title)}', '{#each data.bankFixes as line (line)}']) {
			const [l] = listsIn(bad);
			expect(l.name).not.toBe('');
			expect(l.name).not.toMatch(SAFE);
		}
	});
	it('the day still lists both, one after the other', () => {
		const both = [
			{ id: 'a', title: 'Shift (work)', starts: '09:00', ends: '12:00' },
			{ id: 'b', title: 'Dentist (Google)', starts: '09:00', ends: '09:30' },
			{ id: 'c', title: 'Dentist (Google)', starts: '09:00', ends: '09:30' }
		];
		const day = timeline('07:00', '22:00', both);
		expect(day.map((b) => `${b.starts} ${b.kind}`)).toEqual(['07:00 free', '09:00 event', '09:00 event', '09:00 event', '12:00 free']);
		// The strip gives the place to the first; its words never name one block twice.
		const names = stripLabels(dayBlocks('07:00', '22:00', both, 600, 30), both, 600).map((l) => l.from);
		expect(new Set(names).size).toBe(names.length);
	});
});

describe('past midnight, and the app left open overnight', () => {
	/** Adelaide in December is ten and a half hours ahead of UTC. */
	const at = (day: string, time: string) => new Date(`${day}T${time}:00+10:30`);
	const HERE = 'Australia/Adelaide';
	const two = [
		{ title: 'Dentist', starts: '09:30', ends: '10:30' },
		{ title: 'Dinner', starts: '18:00', ends: '20:00' }
	];

	it('half past midnight is the end of your day, not the start of a fresh one', () => {
		const late = minutesNowIn(HERE, at('2026-12-26', '00:30'), '03:00:00');
		expect(late).toBe(24 * 60 + 30);
		expect(clock(late)).toBe('00:30');
		// No free time left, nothing still to come, every block of the strip behind you, no "now" on it.
		expect(freeLeft('07:00', '22:00', two, late)).toBe(0);
		expect(fixedLeft(two, late)).toBe(0);
		const blocks = dayBlocks('07:00', '22:00', two, late, 30);
		expect(blocks.every((b) => b.state === 'past')).toBe(true);
		expect(stripLabels(blocks, two, late).some((l) => l.now)).toBe(false);
		// What the plain clock gave: the whole day free again, and both things still to come.
		const plain = minutesNowIn(HERE, at('2026-12-26', '00:30'));
		expect(freeLeft('07:00', '22:00', two, plain)).toBe(12 * 60);
		expect(fixedLeft(two, plain)).toBe(2);
	});
	it('the count starts again when your day ends, whenever you set that', () => {
		expect(minutesNowIn(HERE, at('2026-12-26', '02:59'), '03:00')).toBe(24 * 60 + 179);
		expect(minutesNowIn(HERE, at('2026-12-26', '03:00'), '03:00')).toBe(180);
		expect(minutesNowIn(HERE, at('2026-12-26', '00:30'), '00:00')).toBe(30);
		expect(minutesNowIn(HERE, at('2026-12-26', '14:05'), '03:00')).toBe(14 * 60 + 5);
	});
	it('every place that shows the time of your day counts it that way', () => {
		expect(read(`${PARTS}/DayBlocks.svelte`)).toContain('const look = () => (now = minutesNowIn(timeZone, new Date(), dayEndsAt));');
		expect(read(`${APP}/today/+page.svelte`)).toContain('const look = () => (now = minutesNowIn(data.timeZone, new Date(), data.dayEndsAt));');
		expect(read(`${APP}/today/+page.server.ts`)).toContain('nowMinutes: minutesNowIn(timeZone, new Date(), dayEndsAt),');
		const calls = (readdirSync('src', { recursive: true }) as string[]).map((f) => `src/${f.replace(/\\/g, '/')}`).filter((f) => /\.(svelte|ts)$/.test(f)).flatMap((f) => read(f).match(/(?<!function )minutesNowIn\([^\n]*/g) ?? []);
		expect(calls).toHaveLength(3);
		for (const c of calls) expect(c).toMatch(/new Date\(\), (data\.)?dayEndsAt\)/);
	});

	it('the day on the screen is over when your day ends, not at midnight', () => {
		const evening = { today: '2026-12-25', timeZone: HERE, dayEndsAt: '03:00:00' };
		expect(dayTurned(evening, at('2026-12-25', '23:59'))).toBe(false);
		expect(dayTurned(evening, at('2026-12-26', '02:59'))).toBe(false);
		expect(dayTurned(evening, at('2026-12-26', '03:00'))).toBe(true);
		expect(dayTurned(evening, at('2026-12-28', '10:00'))).toBe(true);
		expect(dayTurned({ ...evening, dayEndsAt: '00:00:00' }, at('2026-12-26', '00:00'))).toBe(true);
		// A device whose clock runs behind never hides the day it has just been given.
		expect(dayTurned(evening, at('2026-12-24', '12:00'))).toBe(false);
	});
	it('left open overnight: yesterday’s strip and count go, and one quiet line offers the new day', () => {
		const shell = read(`${APP}/+layout.svelte`);
		expect(shell).toContain('const dayOver = $derived(!!clockAt && !!data.readFor && dayTurned(data.readFor, clockAt));');
		expect(shell).toContain('dayCount={dayOver ? null : data.dayCount}');
		expect(shell).toContain("{#if data.dayStrip && !dayOver && page.url.pathname !== '/today'}");
		// It looks each minute and whenever the app comes back into view.
		expect(shell).toMatch(/const t = setInterval\(look, 60_000\);\s*document\.addEventListener\('visibilitychange', look\);/);
		// The same quiet line as "Update ready", and never both: you tap it, nothing happens by itself.
		expect(shell).toMatch(/\{#if updated\.current\}[\s\S]{0,300}?Update ready: tap to refresh<\/button>\s*\{:else if dayOver\}[\s\S]{0,200}?<button type="button" class="strip update-strip" onclick=\{\(\) => location\.reload\(\)\}>New day: tap to refresh<\/button>\s*\{\/if\}/);
		expect(shell).not.toMatch(/Notification|invalidateAll|refreshAll/);
		expect(read(`${APP}/+layout.server.ts`)).toContain('const readFor = day && prof.data ? {');
	});
});
