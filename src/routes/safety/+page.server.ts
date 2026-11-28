import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createGate } from '#lib/server/safety/gate.ts';
import { findAction } from '#lib/server/safety/registry.ts';
import {
	confirmProposal,
	rejectProposal,
	runConfirmed,
	setPaused
} from '#lib/server/safety/user-controls.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;

	const [settings, proposals, log] = await Promise.all([
		db.from('safety_settings').select('ai_paused, changed_at').maybeSingle(),
		db
			.from('proposals')
			.select('id, agent, action, summary, confirmations_needed, confirmations_given, status, expires_at')
			.in('status', ['pending', 'confirmed'])
			.order('created_at', { ascending: false })
			.limit(20),
		db
			.from('activity_log')
			.select('id, at, agent, action, result, detail')
			.order('at', { ascending: false })
			.limit(50)
	]);

	const now = Date.now();
	return {
		// If the switch can't be read, show it as paused (agents treat it that way too).
		paused: settings.data ? settings.data.ai_paused : true,
		proposals: (proposals.data ?? []).map((p) => ({ ...p, expired: Date.parse(p.expires_at) <= now })),
		log: log.data ?? []
	};
};

const field = async (request: Request, name: string) =>
	String((await request.formData()).get(name) ?? '');

export const actions: Actions = {
	pause: async ({ locals }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await setPaused(locals.supabase, true);
		return r.ok ? { message: r.message } : fail(500, { message: r.message });
	},

	resume: async ({ locals }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await setPaused(locals.supabase, false);
		return r.ok ? { message: r.message } : fail(500, { message: r.message });
	},

	// The practice agent asks to do something. It goes through the gate like any agent would.
	practice: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const action = await field(request, 'action');
		if (!findAction(action)?.agent.startsWith('practice')) return fail(400, { message: 'Unknown practice action.' });
		const r = await createGate(locals.supabase, 'practice').run(action);
		const message =
			r.status === 'done' ? r.message
			: r.status === 'proposed' ? 'The practice agent made a proposal. It waits for your OK below.'
			: r.reason;
		return { message };
	},

	confirm: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const id = String(form.get('id') ?? '');
		const step = Number(form.get('step'));
		// The second OK for a destructive action needs the word "confirm" typed in.
		if (step === 2 && String(form.get('typed') ?? '').trim().toLowerCase() !== 'confirm') {
			return fail(400, { message: 'Type the word confirm to give the second OK.' });
		}
		const r = await confirmProposal(locals.supabase, id, step);
		return r.ok ? { message: r.message } : fail(400, { message: r.message });
	},

	reject: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await rejectProposal(locals.supabase, await field(request, 'id'));
		return r.ok ? { message: r.message } : fail(400, { message: r.message });
	},

	// Runs a proposal you already fully confirmed (for example, one held back while paused).
	run: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await runConfirmed(locals.supabase, await field(request, 'id'));
		return r.ok ? { message: r.message } : fail(400, { message: r.message });
	}
};
