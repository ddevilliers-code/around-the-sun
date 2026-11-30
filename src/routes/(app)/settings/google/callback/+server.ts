// Google sends you back here after sign-in (batch C part 2). The state must match the
// one we set; then the key is stored ENCRYPTED. Nothing syncs until you approve in Settings.
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { exchangeCode, googleConfig } from '#lib/server/google/client.ts';
import { saveConnection } from '#lib/server/google/sync.ts';
import { checkState } from '#lib/server/google/state.ts';
import { writeLog } from '#lib/server/safety/shared.ts';

export const GET: RequestHandler = async ({ locals, url, cookies }) => {
	if (!locals.user) redirect(303, '/login');
	const expected = cookies.get('g_state');
	cookies.delete('g_state', { path: '/settings/google' });
	if (!checkState(url.searchParams.get('state'), expected)) redirect(303, '/settings?google=refused');
	const code = url.searchParams.get('code');
	const c = await googleConfig();
	if (!c || !code) redirect(303, '/settings?google=cancelled');
	try {
		const t = await exchangeCode(c, code, `${url.origin}/settings/google/callback`);
		await saveConnection(locals.supabase, c, t.refresh, t.access);
		await writeLog(locals.supabase, { agent: 'calendar', action: 'calendar.connect', result: 'done', detail: 'You connected Google Calendar. Nothing syncs until you approve.' });
	} catch {
		redirect(303, '/settings?google=failed');
	}
	redirect(303, '/settings?google=connected');
};
