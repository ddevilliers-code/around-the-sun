import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { runningTimer } from '#lib/server/timers.ts';
import { backupStatus } from '#lib/server/backup/status.ts';
import { checkDbVersion } from '#lib/server/load.ts';
import { isDeveloper } from '#lib/server/dev-board.ts';
import { isTestVersion } from '#lib/server/where.ts';
import { SECTIONS } from '#lib/sections.ts';

// Every screen inside the menu needs a logged-in person.
// (Each page's own load and actions also check, so nothing relies on this alone.)
// Also loads the running timer for the bar at the top of every screen, and the
// To-sort count that glows on the Dump tab.
export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const { VERCEL_ENV } = await import('$app/env/private');
	const [timer, toSort, backup, db, developer, prof] = await Promise.all([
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
		// Batch M-0: the sections you put beside the section button.
		locals.supabase.from('profiles').select('wheel_favourites').maybeSingle()
	]);
	const favs = ((prof.data?.wheel_favourites as string[] | undefined) ?? []).filter((h) => SECTIONS.some((s) => s.href === h)).slice(0, 3);
	return { timer, toSortCount: toSort.count ?? 0, backup, db, developer, wheelFavourites: favs, testVersion: isTestVersion(VERCEL_ENV) };
};
