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

/** A text field from the form, trimmed and cut to `max` characters ("" if missing). */
export const formText = (f: FormData, key: string, max: number) => String(f.get(key) ?? '').trim().slice(0, max);

/**
 * For a page about one thing (/invoices/[id], /food/recipes/[id]): the id in the address
 * bar is always the one being changed, never an id sent in the form.
 */
export const withPageId =
	(work: (db: Db, f: FormData) => Promise<Result>): Work =>
	(db, f, event) => {
		f.set('id', event.params.id ?? '');
		return work(db, f);
	};
