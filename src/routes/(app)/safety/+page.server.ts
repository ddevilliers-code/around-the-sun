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
import { addBoost, budget, monthStartIso } from '#lib/server/ai/claude.ts';
import { AI_MODEL, PRICES, PRICE_SOURCE } from '#lib/server/ai/pricing.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;

	const [settings, proposals, log, ai, usage] = await Promise.all([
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
			.limit(50),
		budget(db),
		db
			.from('ai_usage')
			.select('at, feature, input_tokens, output_tokens, cost_usd, outcome')
			.gte('at', monthStartIso())
			.order('at', { ascending: false })
	]);
	const calls = usage.data ?? [];
	const byFeature = new Map<string, { calls: number; tokens: number; cost: number }>();
	for (const c of calls) {
		const f = byFeature.get(c.feature) ?? { calls: 0, tokens: 0, cost: 0 };
		byFeature.set(c.feature, { calls: f.calls + 1, tokens: f.tokens + c.input_tokens + c.output_tokens, cost: f.cost + Number(c.cost_usd) });
	}

	const now = Date.now();
	return {
		// If the switch can't be read, show it as paused (agents treat it that way too).
		paused: settings.data ? settings.data.ai_paused : true,
		proposals: (proposals.data ?? []).map((p) => ({ ...p, expired: Date.parse(p.expires_at) <= now })),
		log: log.data ?? [],
		ai: {
			...ai,
			model: AI_MODEL,
			price: PRICES[AI_MODEL],
			priceSource: PRICE_SOURCE,
			byFeature: [...byFeature.entries()].map(([feature, v]) => ({ feature, ...v })),
			recent: calls.slice(0, 20)
		}
	};
};

const field = async (request: Request, name: string) =>
	String((await request.formData()).get(name) ?? '');

export const actions: Actions = {
	// "+US$1 this month": money, so it needs the second confirmation step to be ticked.
	aiBoost: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		if (form.get('confirm') !== 'yes') return fail(400, { message: 'Confirm the extra US$1 first.' });
		const r = await addBoost(locals.supabase);
		return r.ok ? { message: r.message } : fail(400, { message: r.message });
	},

	// The in-app AI cap (US dollars). Set it to the same figure as the hard limit in Anthropic's console.
	aiCap: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const raw = (await request.formData()).get('cap');
		const cap = Number(raw);
		if (!Number.isFinite(cap) || cap < 0 || cap > 1000) return fail(400, { message: 'The cap must be between US$0 and US$1000.' });
		const { data } = await locals.supabase
			.from('profiles')
			.update({ ai_monthly_cap_usd: Math.round(cap * 100) / 100 })
			.not('id', 'is', null)
			.select('id');
		if (!data || data.length !== 1) return fail(500, { message: 'Could not save the cap.' });
		return { message: cap > 0 ? `AI cap set to US$${cap.toFixed(2)} a month.` : 'AI is now off (cap US$0).' };
	},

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
