// The shared wrapper for form actions (the buttons and forms that change something).
// Every action does the same three things: check you're signed in, do the work with
// your own database connection, and answer { message, undo } or a 400 with the reason.
// Clean-up, 2 Dec 2026: this used to be copied into most screens as "run()".
import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Result } from './result.ts';

export type Db = App.Locals['supabase'];
export type Work = (db: Db, form: FormData, event: RequestEvent) => Promise<Result>;

/** Turns a piece of work into a form action. */
export function formAction(work: Work) {
	return async (event: RequestEvent) => {
		if (!event.locals.user) redirect(303, '/login');
		const r = await work(event.locals.supabase, await event.request.formData(), event);
		return r.ok ? { message: r.message, undo: r.undo ?? null } : fail(400, { message: r.message, undo: null });
	};
}

/** The form's "id" field (the thing being changed). */
export const formId = (f: FormData) => String(f.get('id') ?? '');
