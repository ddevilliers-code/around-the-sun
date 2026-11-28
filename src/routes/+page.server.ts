import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// The home address opens Today (or the login page when logged out).
export const load: PageServerLoad = ({ locals }) => {
	redirect(303, locals.user ? '/today' : '/login');
};
