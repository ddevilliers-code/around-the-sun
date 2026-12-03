// The Dev tab (batch K-0, Dave, 4 Dec 2026): requests for the app and how each one is going.
// Only for people on the developer list; anyone else gets "That page isn't here" (404),
// from the page and from every button, so nothing relies on the link being hidden.
import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { formAction, formId, type Work } from '#lib/server/form-action.ts';
import { addRequest, isDeveloper, loadBoard, updateRequest } from '#lib/server/dev-board.ts';
import { deleteIdea } from '#lib/server/app-ideas.ts';

const NOT_HERE = 'That page isn’t here.';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	if (!(await isDeveloper(locals.supabase))) error(404, NOT_HERE);
	return { cards: await loadBoard(locals.supabase).catch(() => null) };
};

/** Every button checks you're a developer too. */
const devOnly =
	(work: Work): Work =>
	async (db, f, event) => {
		if (!(await isDeveloper(db))) error(404, NOT_HERE);
		return work(db, f, event);
	};

export const actions: Actions = {
	add: formAction(devOnly((db, f) => addRequest(db, f.get('text'), f.get('kind')))),
	update: formAction(
		devOnly((db, f) =>
			updateRequest(db, { id: formId(f), text: f.get('text'), kind: f.get('kind'), status: f.get('status'), report: f.get('report'), test_url: f.get('test_url') })
		)
	),
	remove: formAction(devOnly((db, f) => deleteIdea(db, formId(f))))
};
