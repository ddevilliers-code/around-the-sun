// The Dump now lives on the Plan screen (Dave, 30 Nov 2026). Old links and
// home-screen shortcuts to /dump land there.
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => redirect(308, '/plan');
