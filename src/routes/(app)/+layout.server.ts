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

// Every screen inside the menu needs a logged-in person.
// (Each page's own load and actions also check, so nothing relies on this alone.)
// Also loads the running timer for the bar at the top of every screen, and the
// To-sort count that glows on the Dump tab.
// Batch Z-1: and the quiet number beside Money in the menu (transactions still to sort). It is
// the same number Money's own Sort door shows; if it can't be counted, the menu shows nothing.
export const load: LayoutServerLoad = async ({ locals, cookies }) => {
	if (!locals.user) redirect(303, '/login');
	const { VERCEL_ENV } = await import('$app/env/private');
	const [timer, toSort, backup, db, developer, prof, safety, moneyToSort] = await Promise.all([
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
		todayFor(locals.supabase)
			.then((today) => countToSort(locals.supabase, today))
			.catch(() => null)
	]);
	// Batch O-1: your saved mix follows you to a new device. If this device's cookie is
	// missing or different, it's corrected here (the page applies it straight away).
	let lookParts: string | null = null;
	if (prof.data) {
		const saved = partsCookie(parseParts(prof.data.look_parts, partsFromOld(prof.data.theme)));
		if (cookies.get('parts') !== saved) cookies.set('parts', saved, LOOK_COOKIE);
		lookParts = saved;
	}
	return { timer, toSortCount: toSort.count ?? 0, moneyToSort, backup, db, developer, paused: safety.data ? !!safety.data.ai_paused : true, lookParts, testVersion: isTestVersion(VERCEL_ENV) };
};
