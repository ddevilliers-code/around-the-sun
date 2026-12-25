import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { runningTimer } from '#lib/server/timers.ts';
import { backupStatus } from '#lib/server/backup/status.ts';
import { checkDbVersion } from '#lib/server/load.ts';
import { isDeveloper } from '#lib/server/dev-board.ts';
import { isTestVersion } from '#lib/server/where.ts';
import { parseParts, partsCookie, partsFromOld } from '#lib/appearance.ts';
import { LOOK_COOKIE } from '#lib/server/look.ts';
import { todayFor } from '#lib/server/tasks.ts';
import { countToSort } from '#lib/server/money/money.ts';
import { dayCounts, dayStrip } from '#lib/server/day-strip.ts';
import { DEFAULT_DAY_END, DEFAULT_TIME_ZONE } from '#lib/days.ts';

// Every screen inside the menu needs a logged-in person.
// (Each page's own load and actions also check, so nothing relies on this alone.)
// Also loads the running timer for the bar at the top of every screen, and the
// To-sort count that glows on the Dump tab.
// Batch Z-1: and the quiet number beside Money in the menu (transactions still to sort). It is
// the same number Money's own Sort door shows; if it can't be counted, the menu shows nothing.
// Batch Z-2: "done of total today" beside Do in the menu (the sum Today's own tile uses), and
// the small day strip in the PC's top bar (the same day Today's own strip shows). Both are read
// with your own sign-in; either one that can't be read shows nothing.
export const load: LayoutServerLoad = async ({ locals, cookies, request }) => {
	if (!locals.user) redirect(303, '/login');
	const { VERCEL_ENV } = await import('$app/env/private');
	// Today's date where you are: one read, shared by the three sums below.
	const today = todayFor(locals.supabase);
	// A phone's top bar has no room for the strip, so its reads aren't made there.
	const phone = /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(request.headers.get('user-agent') ?? '');
	const [timer, toSort, backup, db, developer, prof, safety, moneyToSort, dayCount, strip] = await Promise.all([
		runningTimer(locals.supabase),
		locals.supabase
			.from('tasks')
			.select('id', { count: 'exact', head: true })
			.is('deleted_at', null)
			.is('done_at', null)
			.or('category_id.is.null,rank.is.null'),
		backupStatus(locals.supabase),
		// Batch E-0: has the database had every update this app needs?
		checkDbVersion(locals.supabase),
		// Batch K-0: the Dev link shows only for people on the developer list.
		isDeveloper(locals.supabase),
		// Batch O-1: your look.
		// (The whole row, so a database that hasn't had update 0037 yet still loads.)
		locals.supabase.from('profiles').select('*').maybeSingle(),
		// Batch O-2: the status light shows when everything is paused. If the switch can't be
		// read it shows as paused (agents treat it that way too).
		locals.supabase.from('safety_settings').select('ai_paused').maybeSingle(),
		today.then((day) => countToSort(locals.supabase, day)).catch(() => null),
		today.then((day) => dayCounts(locals.supabase, day)).catch(() => null),
		phone ? null : today.then((day) => dayStrip(locals.supabase, day)).catch(() => null)
	]);
	// Batch O-1: your saved mix follows you to a new device. If this device's cookie is
	// missing or different, it's corrected here (the page applies it straight away).
	let lookParts: string | null = null;
	if (prof.data) {
		const saved = partsCookie(parseParts(prof.data.look_parts, partsFromOld(prof.data.theme)));
		if (cookies.get('parts') !== saved) cookies.set('parts', saved, LOOK_COOKIE);
		lookParts = saved;
	}
	// Batch Z-2: the day all this was read for, so an app left open past the end of it can say so.
	const day = await today.catch(() => null);
	const readFor = day && prof.data ? { today: day, timeZone: String(prof.data.time_zone ?? DEFAULT_TIME_ZONE), dayEndsAt: String(prof.data.day_ends_at ?? DEFAULT_DAY_END) } : null;
	return { readFor, timer, toSortCount: toSort.count ?? 0, moneyToSort, dayCount, dayStrip: strip, backup, db, developer, paused: safety.data ? !!safety.data.ai_paused : true, lookParts, testVersion: isTestVersion(VERCEL_ENV) };
};
