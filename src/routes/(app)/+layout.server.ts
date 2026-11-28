import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

// Every screen inside the menu needs a logged-in person.
// (Each page's own load and actions also check, so nothing relies on this alone.)
export const load: LayoutServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	return {};
};
