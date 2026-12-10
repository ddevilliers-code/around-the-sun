// "Anything due?" Called every 5 minutes by the schedule in Supabase (0039, alerts_ping).
// Only the live app answers, and only to a caller with the secret ALERTS_SECRET; the
// database checks the same secret again before it hands anything out.
import { error, json } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';
import type { RequestHandler } from './$types';
import { alertsRefusal, rpcSource, runAlerts } from '#lib/server/alerts/job.ts';
import { webPushSender } from '#lib/server/alerts/send.ts';

export const GET: RequestHandler = async ({ request, url }) => {
	const env = process.env;
	const refused = alertsRefusal(env, request.headers.get('authorization'));
	if (refused) error(refused.status, refused.message);
	const send = webPushSender(env.VAPID_PRIVATE_KEY, url.origin);
	if (!send) error(503, 'Alerts are not set up yet.');
	// No login here: the database functions open with the secret, nothing else.
	const db = createClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
	return json(await runAlerts(rpcSource(db, env.ALERTS_SECRET!), send));
};
