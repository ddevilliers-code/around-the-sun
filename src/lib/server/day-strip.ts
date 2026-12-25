// Batch Z-2: the small day strip in the PC's top bar, and the count beside Do in the menu.
// Read with your own sign-in (row-level security), like every other screen. If any part of it
// can't be read the answer is null and the bar shows nothing: never a strip with a piece
// missing, never a wrong number.
// Work blocks are read as they stand: a repeating shift's days are filled in by the screens
// that show work (Today, the day planner, the week board, the Calendar), eight weeks ahead,
// so this never writes anything.
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_DAY_END, DEFAULT_TIME_ZONE } from '../days.ts';
import { habitTimesOf } from '../load-check.ts';
import { weekStart } from '../recurrence.ts';
import { awakeHours, dayCount, fixedThings, stripEvents } from '../today.ts';
import { dueRoutines, habitDayOf, HABIT_COLUMNS, loadSkips, loadTicks, type Habit } from './habits.ts';
import { EVENT_COLUMNS, type EventRow } from './plan.ts';
import { BLOCK_COLUMNS, type Block } from './work.ts';
import { googleEventsFor } from './google/sync.ts';
import { loadTracker } from './load.ts';

export interface DayStrip {
	/** The day it is for (your "today"). */
	day: string;
	wake: string;
	sleep: string;
	events: { title: string; starts: string; ends: string }[];
	timeZone: string;
	/** When your day ends ("03:00"): until then a late night still belongs to this day. */
	dayEndsAt: string;
}

/** Today's awake hours and fixed things, the same ones Today's own strip shows. */
export async function dayStrip(db: SupabaseClient, today: string): Promise<DayStrip | null> {
	const track = loadTracker();
	const [profile, planRead, eventsRead, blocksRead, google, habitsRead, ticks, skips] = await Promise.all([
		db.from('profiles').select('usual_wake, usual_sleep, time_zone, morning_habits_at, midday_habits_at, night_habits_at, day_ends_at').maybeSingle(),
		db.from('day_plans').select('day, wake, sleep').eq('day', today),
		db.from('events').select(EVENT_COLUMNS).is('deleted_at', null).eq('day', today).returns<EventRow[]>(),
		db.from('work_blocks').select(BLOCK_COLUMNS).is('deleted_at', null).eq('day', today).returns<Block[]>(),
		googleEventsFor(db, today, today),
		db.from('habits').select(HABIT_COLUMNS).eq('active', true).order('created_at').returns<Habit[]>(),
		loadTicks(db, weekStart(today), today, track),
		loadSkips(db, today, today, track)
	]);
	if (profile.error || !profile.data) return null;
	const plans = track.rows(planRead, 'day plan');
	const events = track.rows(eventsRead, 'events');
	const blocks = track.rows(blocksRead, 'work blocks');
	const habits = track.rows(habitsRead, 'habits');
	if (track.list.length) return null;
	const habitDay = habitDayOf(dueRoutines(habits, ticks, today, skips), habitTimesOf(profile.data));
	return {
		day: today,
		...awakeHours(plans[0], profile.data),
		events: stripEvents(fixedThings({ events, blocks, google, habitBlocks: habitDay.blocks })),
		timeZone: profile.data.time_zone ?? DEFAULT_TIME_ZONE,
		dayEndsAt: String(profile.data.day_ends_at ?? DEFAULT_DAY_END).slice(0, 5)
	};
}

/**
 * Done of total for today: every task of yours planned for today, the same list Today counts.
 * Null when it can't be read (the menu then shows nothing).
 */
export async function dayCounts(db: SupabaseClient, today: string): Promise<{ done: number; total: number } | null> {
	const { data, error } = await db.from('tasks').select('done_at').is('deleted_at', null).eq('planned_for', today);
	return error || !data ? null : dayCount(data);
}
