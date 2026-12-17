import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { compareDump, needsSorting } from '#lib/ranking.ts';
import { sortDay } from '#lib/dump-sort.ts';
import { freeMinutes, loadCheck, habitBlocks, habitTimesOf, pastBedtime } from '#lib/load-check.ts';
import { addDays, habitDueOn, weekStart, weekday } from '#lib/recurrence.ts';
import { TASK_COLUMNS, todayFor, type Task } from '#lib/server/tasks.ts';
import { HABIT_COLUMNS, inOrder, loadSkips, loadTicks, type Habit } from '#lib/server/habits.ts';
import { dayInfo, eventsOn, todayAndTomorrow } from '#lib/server/plan.ts';
import { loadCategories, loadCategoryUse, planActions, taskActions, workActions } from '#lib/server/task-actions.ts';
import { loadBlocks } from '#lib/server/work.ts';
import { googleEventsFor, googleState } from '#lib/server/google/sync.ts';
import { lengthBlocks, timedBlocks } from '#lib/work.ts';
import { timingHistory } from '#lib/server/timers.ts';
import { linkableGoals } from '#lib/server/goals.ts';
import { budget } from '#lib/server/ai/claude.ts';
import { sortDump, type DumpSource } from '#lib/server/ai/dump-sorter.ts';
import { applyEdits, applySuggestions, editsMessage, readEditUndo, readTickedEdits, undoEdits, undoMessage } from '#lib/server/ai/apply.ts';
import { suggestEdits } from '#lib/server/ai/task-editor.ts';
import { loadTracker } from '#lib/server/load.ts';
import { DAY_NAMES } from '#lib/days.ts';
import { askStillWant, dumpShelf } from '#lib/focus-helpers.ts';


export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const { today, tomorrow } = await todayAndTomorrow(db);
	const which: 'today' | 'tomorrow' = url.searchParams.get('day') === 'tomorrow' ? 'tomorrow' : 'today';
	const day = which === 'today' ? today : tomorrow;

	const track = loadTracker();
	const [categories, info, events, onDayRead, openRead, habitsRead, ticks, timing, goals, ai, used, blocks, profile, google, googleSync, skips] = await Promise.all([
		loadCategories(db, track),
		dayInfo(db, day),
		eventsOn(db, day, track),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).eq('planned_for', day).returns<Task[]>(),
		db.from('tasks').select(TASK_COLUMNS).is('deleted_at', null).is('done_at', null).returns<Task[]>(),
		db.from('habits').select(HABIT_COLUMNS).eq('active', true).returns<Habit[]>(),
		loadTicks(db, weekStart(day), day, track),
		timingHistory(db),
		linkableGoals(db),
		budget(db),
		loadCategoryUse(db),
		loadBlocks(db, day, day, today, track),
		db.from('profiles').select('work_mode, morning_habits_at, midday_habits_at, night_habits_at').maybeSingle(),
		googleEventsFor(db, day, day),
		googleState(db),
		loadSkips(db, day, day, track)
	]);

	// A failed read is noted (shown as "Couldn't load… nothing is lost"), never just empty.
	const onDay = track.rows(onDayRead, 'tasks for the day');
	const open = track.rows(openRead, 'Dump');
	const habitRows = track.rows(habitsRead, 'habits');
	const dayTasks = timing.apply(onDay);
	// The Dump: same as the Dump screen's ranked list (sorted items not on today or later).
	// Batch L-1: "waiting on someone" and Someday items sit on their own folded shelves.
	const offDay = timing.apply(open).filter((t) => !t.planned_for || t.planned_for < today);
	const dump = offDay.filter((t) => !needsSorting(t) && dumpShelf(t) === 'dump').sort(compareDump);
	const waiting = offDay.filter((t) => dumpShelf(t) === 'waiting').sort((a, b) => a.created_at.localeCompare(b.created_at));
	const someday = offDay.filter((t) => dumpShelf(t) === 'someday').sort((a, b) => a.title.localeCompare(b.title));
	// One quiet "Still want this?" at a time, oldest first.
	const stillWant = dump.filter((t) => askStillWant(t, today)).sort((a, b) => (a.kept_at ?? a.created_at).localeCompare(b.kept_at ?? b.created_at))[0] ?? null;
	// Unsorted items (To sort) show in the Dump column too, marked "needs sorting".
	const unsorted = offDay
		.filter((t) => needsSorting(t) && dumpShelf(t) === 'dump')
		.sort((a, b) => a.created_at.localeCompare(b.created_at));

	// Load check: unfinished tasks on the day + time allowances of habits due that day.
	// In your own order, without the ones you skipped (batch T-1).
	const skippedOn = (id: string) => skips.some((s) => s.habit_id === id) && !ticks.some((t) => t.habit_id === id && t.day === day);
	const dueHabits = inOrder(habitRows).filter((h) =>
		!skippedOn(h.id) && habitDueOn(h, day, ticks.filter((t) => t.habit_id === h.id && t.day >= weekStart(day)).map((t) => t.day))
	);
	// Work blocks with set times count like fixed events; length-only blocks are planned time.
	const googleTimed = google.filter((e) => e.starts && e.ends).map((e) => ({ ...e, starts: e.starts as string, ends: e.ends as string }));
	// Batch L-2 (Dave, 7 Dec): habits sit in the day as morning / midday / night blocks at set
	// times; each block comes out of free time like a timed work block. A routine with no time
	// set counts as planned time instead. Each habit is counted once.
	const habitDay = habitBlocks(
		dueHabits.map((h) => ({ name: h.name, routine: h.routine, minutes: h.allowance_minutes, ticked: ticks.some((t) => t.habit_id === h.id && t.day === day), at: h.at_time })),
		habitTimesOf(profile.data)
	);
	const free = freeMinutes(info.wake, info.sleep, [...events, ...timedBlocks(blocks), ...googleTimed, ...habitDay.blocks]);
	const check = loadCheck(
		free,
		// Uses the best estimate for each: you set → learned → 30-min default (still labelled).
		// Tasks tucked into a block add nothing extra: the block's own time covers them.
		[
			...dayTasks.filter((t) => !t.done_at && !t.block_id).map((t) => ({ estimate_minutes: t.estimate.source === 'default' ? null : t.estimate.minutes })),
			...lengthBlocks(blocks)
		],
		habitDay.untimedMinutes ? [habitDay.untimedMinutes] : []
	);

	return {
		which,
		day,
		today,
		tomorrow,
		yesterdayOfDay: addDays(day, -1),
		categories,
		used,
		goals,
		ai: { on: ai.capUsd > 0, percent: ai.percent, resetsOn: ai.resetsOn },
		info,
		events,
		blocks,
		google,
		googleDue: !!googleSync?.due,
		// New blocks start from the work mode in Settings.
		workKind: profile.data?.work_mode === 'self_employed' ? 'own' : profile.data?.work_mode === 'hybrid' ? 'hybrid' : 'shift',
		// Tasks tucked into a block (shown inside it, not in the day list).
		nested: dayTasks.filter((t) => t.block_id).map((t) => ({ id: t.id, title: t.title, done_at: t.done_at, block_id: t.block_id as string })),
		dayTasks: sortDay(dayTasks.filter((t) => !t.done_at && !t.block_id)),
		doneCount: dayTasks.filter((t) => t.done_at).length,
		dump,
		unsorted,
		waiting,
		someday,
		stillWant,
		// Batch L-2 (Dave's 6 Dec card): each habit due, with its time, so the total is visible.
		habits: habitDay,
		pastBed: pastBedtime(habitDay.blocks, info.wake, info.sleep),
		check,
		couldNotLoad: track.list
	};
};

export const actions: Actions = {
	...taskActions,
	...planActions,
	...workActions,

	// Voice dump / paste in (moved here from the old Dump screen, unchanged): the AI
	// suggests items; only the dump agent (through the safety gate) adds them, and
	// only to your own Dump or in-app calendar.
	voiceDump: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const db = locals.supabase;
		const form = await request.formData();
		const source: DumpSource = form.get('source') === 'paste' ? 'paste' : 'voice';
		const text = String(form.get('text') ?? '');
		const [today, categories] = await Promise.all([todayFor(db), loadCategories(db)]);

		const sorted = await sortDump(db, {
			text,
			source,
			today,
			weekday: DAY_NAMES[weekday(today) - 1],
			categoryNames: categories.filter((c) => !c.hidden).map((c) => c.name)
		});
		if (!sorted.ok) return fail(sorted.blocked ? 403 : 400, { message: sorted.reason, voice: null });

		const items = await applySuggestions(db, sorted.items, source);
		return {
			message: '',
			voice: { items, containedInstructions: sorted.containedInstructions, costUsd: sorted.costUsd, source }
		};
},

	// Batch G-0: "Change my tasks". Your own words only (there is no paste option here).
	// The AI only SUGGESTS changes; nothing changes until you tick them and tap Apply.
	// New things you mention are added to To sort the usual way.
	voiceEdit: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const db = locals.supabase;
		const form = await request.formData();
		const [today, categories] = await Promise.all([todayFor(db), loadCategories(db)]);
		const r = await suggestEdits(db, {
			text: String(form.get('text') ?? ''),
			today,
			weekday: DAY_NAMES[weekday(today) - 1],
			categories: categories.filter((c) => !c.hidden).map((c) => ({ id: c.id, name: c.name }))
		});
		if (!r.ok) return fail(r.blocked ? 403 : 400, { message: r.reason, voice: null });
		const added = r.newItems.length ? await applySuggestions(db, r.newItems, 'voice') : [];
		return {
			message: '',
			voice: null,
			edits: { edits: r.edits, added, questions: r.questions, containedInstructions: r.containedInstructions, leftOut: r.leftOut, costUsd: r.costUsd }
		};
	},

	// Apply only the changes you ticked (your tap is the OK), each through the safety gate.
	applyEdits: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const ticked = readTickedEdits((await request.formData()).get('edits'));
		if (!ticked.length) return fail(400, { message: 'Nothing ticked, so nothing changed.', voice: null });
		const r = await applyEdits(locals.supabase, ticked);
		return { message: editsMessage(r), voice: null, applied: { changed: r.changed, undo: r.undo } };
	},

	undoEdits: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const list = readEditUndo((await request.formData()).get('undo'));
		const r = await undoEdits(locals.supabase, list);
		return { message: undoMessage(r), voice: null };
	}
};
