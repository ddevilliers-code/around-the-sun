// Batch P-1: Body & Mind is a set of tabs (Habits, Goals, Food, Workout); it opens on Habits.
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	redirect(303, '/habits');
};
