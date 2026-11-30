import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { setPaused } from '#lib/server/safety/user-controls.ts';
import { addBoost, budget, monthStartIso } from '#lib/server/ai/claude.ts';
import { aiModel, PRICES, PRICE_SOURCE } from '#lib/server/ai/pricing.ts';
import { dayInfo, setAwake, todayAndTomorrow } from '#lib/server/plan.ts';
import { backupStatus } from '#lib/server/backup/status.ts';
import { loadCategories } from '#lib/server/task-actions.ts';
import { setCategoryHidden } from '#lib/server/tasks.ts';

const THEMES = ['system', 'dark', 'light'] as const;
const LOOKS = ['sci-fi', 'clean'] as const;
const WORK_MODES = ['employee', 'self_employed', 'hybrid'] as const;
const PAY_CYCLES = ['weekly', 'fortnightly', 'monthly'] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const { today } = await todayAndTomorrow(db);
	const [profile, safety, ai, usage, info, backup, categories] = await Promise.all([
		db.from('profiles').select('theme, look, work_mode, pay_cycle, pay_anchor, food_likes, food_dislikes').maybeSingle(),
		db.from('safety_settings').select('ai_paused').maybeSingle(),
		budget(db),
		db.from('ai_usage').select('feature, input_tokens, output_tokens, cost_usd').gte('at', monthStartIso()),
		dayInfo(db, today),
		backupStatus(db),
		loadCategories(db)
	]);
	const byFeature = new Map<string, { calls: number; tokens: number; cost: number }>();
	for (const c of usage.data ?? []) {
		const f = byFeature.get(c.feature) ?? { calls: 0, tokens: 0, cost: 0 };
		byFeature.set(c.feature, { calls: f.calls + 1, tokens: f.tokens + c.input_tokens + c.output_tokens, cost: f.cost + Number(c.cost_usd) });
	}
	const model = aiModel();
	return {
		email: locals.user.email ?? '',
		backup,
		categories,
		settings: {
			theme: profile.data?.theme ?? 'system',
			look: profile.data?.look ?? 'sci-fi',
			work_mode: profile.data?.work_mode ?? 'employee',
			pay_cycle: profile.data?.pay_cycle ?? 'fortnightly',
			pay_anchor: profile.data?.pay_anchor ?? '',
			food_likes: profile.data?.food_likes ?? '',
			food_dislikes: profile.data?.food_dislikes ?? ''
		},
		usualWake: info.usualWake,
		usualSleep: info.usualSleep,
		// If the switch can't be read, show it as paused (agents treat it that way too).
		paused: safety.data ? safety.data.ai_paused : true,
		ai: {
			...ai,
			model,
			price: PRICES[model] ?? null,
			priceSource: PRICE_SOURCE,
			byFeature: [...byFeature.entries()].map(([feature, v]) => ({ feature, ...v }))
		},
		// Outside accounts: none are connected yet. They arrive with the Calendar, Email and Money sections,
		// each with a two-step Disconnect, and stay switched off until all 7 safety tests are signed off.
		accounts: [
			{ name: 'Google Calendar', status: 'Not connected yet' },
			{ name: 'Gmail', status: 'Not connected yet' },
			{ name: 'Bank feed (Basiq)', status: 'Not connected yet' },
			{ name: 'Xero', status: 'Not connected yet' }
		]
	};
};

async function saveProfile(locals: App.Locals, changes: Record<string, unknown>) {
	const { data } = await locals.supabase.from('profiles').update(changes).not('id', 'is', null).select('id');
	return !!data && data.length === 1;
}

export const actions: Actions = {
	// Show or hide a category in the pickers (only your own; tasks keep it either way).
	categoryHidden: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const f = await request.formData();
		const r = await setCategoryHidden(locals.supabase, f.get('id'), f.get('hidden') === 'on');
		return r.ok ? { message: r.message } : fail(400, { message: r.message });
	},

	// Dark / light / follow phone. Saved to the profile (all devices) and a cookie (first paint).
	theme: async ({ locals, request, cookies }) => {
		if (!locals.user) redirect(303, '/login');
		const theme = String((await request.formData()).get('theme') ?? '');
		if (!(THEMES as readonly string[]).includes(theme)) return fail(400, { message: 'Pick dark, light or follow my phone.' });
		if (!(await saveProfile(locals, { theme }))) return fail(500, { message: 'Could not save that.' });
		cookies.set('theme', theme, { path: '/', maxAge: 60 * 60 * 24 * 400, httpOnly: false, sameSite: 'lax' });
		return { message: 'Look saved.' };
	},

	// Sci-fi or Clean. Saved to the profile (all devices) and a cookie (first paint).
	look: async ({ locals, request, cookies }) => {
		if (!locals.user) redirect(303, '/login');
		const look = String((await request.formData()).get('look') ?? '');
		if (!(LOOKS as readonly string[]).includes(look)) return fail(400, { message: 'Pick Sci-fi or Clean.' });
		if (!(await saveProfile(locals, { look }))) return fail(500, { message: 'Could not save that.' });
		cookies.set('look', look, { path: '/', maxAge: 60 * 60 * 24 * 400, httpOnly: false, sameSite: 'lax' });
		return { message: 'Look saved.' };
	},

	// Usual awake hours (each day can still be changed on the Plan screen).
	awake: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const f = await request.formData();
		const { today } = await todayAndTomorrow(locals.supabase);
		const r = await setAwake(locals.supabase, today, f.get('wake'), f.get('sleep'), true);
		return r.ok ? { message: r.message } : fail(400, { message: r.message });
	},

	work: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const f = await request.formData();
		const work_mode = String(f.get('work_mode') ?? '');
		const pay_cycle = String(f.get('pay_cycle') ?? '');
		const anchor = String(f.get('pay_anchor') ?? '');
		if (!(WORK_MODES as readonly string[]).includes(work_mode)) return fail(400, { message: 'Pick a work mode.' });
		if (!(PAY_CYCLES as readonly string[]).includes(pay_cycle)) return fail(400, { message: 'Pick a pay cycle.' });
		if (anchor && !DATE.test(anchor)) return fail(400, { message: 'That payday doesn’t look right.' });
		if (!(await saveProfile(locals, { work_mode, pay_cycle, pay_anchor: anchor || null }))) return fail(500, { message: 'Could not save that.' });
		return { message: 'Work and pay saved.' };
	},

	food: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const f = await request.formData();
		const likes = String(f.get('food_likes') ?? '').trim().slice(0, 1000);
		const dislikes = String(f.get('food_dislikes') ?? '').trim().slice(0, 1000);
		if (!(await saveProfile(locals, { food_likes: likes, food_dislikes: dislikes }))) return fail(500, { message: 'Could not save that.' });
		return { message: 'Food likes and dislikes saved.' };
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

	// The in-app AI cap (US dollars). Set it to the same figure as the hard limit in Anthropic's console.
	aiCap: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const cap = Number((await request.formData()).get('cap'));
		if (!Number.isFinite(cap) || cap < 0 || cap > 1000) return fail(400, { message: 'The cap must be between US$0 and US$1000.' });
		if (!(await saveProfile(locals, { ai_monthly_cap_usd: Math.round(cap * 100) / 100 }))) return fail(500, { message: 'Could not save the cap.' });
		return { message: cap > 0 ? `AI cap set to US$${cap.toFixed(2)} a month.` : 'AI is now off (cap US$0).' };
	},

	// "+US$1 this month": money, so it needs the second confirmation step to be ticked.
	aiBoost: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		if ((await request.formData()).get('confirm') !== 'yes') return fail(400, { message: 'Confirm the extra US$1 first.' });
		const r = await addBoost(locals.supabase);
		return r.ok ? { message: r.message } : fail(400, { message: r.message });
	}
};
