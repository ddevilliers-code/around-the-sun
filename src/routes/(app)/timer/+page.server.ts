// Timer buttons on every screen post here (the page itself is never shown).
import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import * as timers from '#lib/server/timers.ts';

export const load: PageServerLoad = () => redirect(303, '/today');

async function run(event: RequestEvent, work: (db: App.Locals['supabase'], f: FormData) => Promise<{ ok: boolean; message: string; stoppedId?: string | null }>) {
	if (!event.locals.user) redirect(303, '/login');
	const r = await work(event.locals.supabase, await event.request.formData());
	return r.ok ? { timerMessage: r.message, stoppedId: r.stoppedId ?? null } : fail(400, { timerMessage: r.message, stoppedId: null });
}

export const actions: Actions = {
	start: (e) => run(e, (db, f) => timers.startTimer(db, { task: f.get('task'), habit: f.get('habit') })),
	stop: (e) => run(e, (db) => timers.stopTimer(db)),
	undoStop: (e) => run(e, (db, f) => timers.undoStop(db, String(f.get('id') ?? ''))),
	removeRun: (e) => run(e, (db, f) => timers.removeRun(db, String(f.get('id') ?? '')))
};
