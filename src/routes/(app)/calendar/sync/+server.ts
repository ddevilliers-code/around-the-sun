// The Google Calendar sync, started quietly by a screen once it's open and a sync is due
// (batch S-1). It runs as you (your own login), through the gate as the calendar agent: the
// pause switch and your standing approval are checked every time.
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createGate } from '#lib/server/safety/gate.ts';
import { syncIfDue } from '#lib/server/google/sync.ts';

/** The first sync writes 8 weeks of work blocks one by one, so it can take a while. */
export const config = { maxDuration: 150 };

export const POST: RequestHandler = async ({ locals }) => {
	if (!locals.user) error(401, 'Not signed in.');
	try {
		const outcome = await syncIfDue(locals.supabase, createGate(locals.supabase, 'calendar'));
		return json({ ran: outcome === 'done' || outcome === 'failed' });
	} catch {
		return json({ ran: false });
	}
};
