// The daily bank read, started quietly by the Money screen when it's due (batch D-1).
// It runs as you (your own login), through the gate as the money agent: the pause switch
// and your standing approval are checked every time. Read only.
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createGate } from '#lib/server/safety/gate.ts';
import { syncIfDue } from '#lib/server/money/bank.ts';

/** BankSync allows 10 requests a minute, so reading 5 accounts takes about a minute and a half. */
export const config = { maxDuration: 150 };

export const POST: RequestHandler = async ({ locals }) => {
	if (!locals.user) error(401, 'Not signed in.');
	try {
		const note = await syncIfDue(locals.supabase, createGate(locals.supabase, 'money'));
		return json({ ran: note !== null, note });
	} catch {
		return json({ ran: false, note: 'Sync failed.' });
	}
};
