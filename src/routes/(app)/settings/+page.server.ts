import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { setPaused } from '#lib/server/safety/user-controls.ts';
import { addBoost, budget, monthStartIso } from '#lib/server/ai/claude.ts';
import { aiModel, PRICES, PRICE_SOURCE } from '#lib/server/ai/pricing.ts';
import { dayInfo, setAwake, todayAndTomorrow } from '#lib/server/plan.ts';
import { backupStatus } from '#lib/server/backup/status.ts';
import { loadCategories } from '#lib/server/task-actions.ts';
import { setCategoryHidden } from '#lib/server/tasks.ts';
import { PART_NAMES, isParts, modeOf, parseParts, partsCookie, partsFromOld, describeParts } from '#lib/appearance.ts';
import { LOOK_COOKIE } from '#lib/server/look.ts';
import { googleConfig, SIGN_IN_AGAIN } from '#lib/server/google/client.ts';
import { getConnection, syncIfDue, withdrawApproval } from '#lib/server/google/sync.ts';
import { createGate } from '#lib/server/safety/gate.ts';
import { confirmProposal, rejectProposal } from '#lib/server/safety/user-controls.ts';
import { DATE } from '#lib/checks.ts';
import { habitTimesOf } from '#lib/load-check.ts';
import { DAY_END_CHOICES, dayEndLabel, DEFAULT_DAY_END, DEFAULT_TIME_ZONE, isTimeZoneChoice, timeNowIn, timeZoneLabel } from '#lib/days.ts';
import { deleteIdea, loadIdeas } from '#lib/server/app-ideas.ts';
import { formAction, formId } from '#lib/server/form-action.ts';
import { pinOff, serverPepper, setPin } from '#lib/server/login.ts';
import { alertActions, loadAlerts } from '#lib/server/alerts/actions.ts';

const WORK_MODES = ['employee', 'self_employed', 'hybrid'] as const;
const PAY_CYCLES = ['weekly', 'fortnightly', 'monthly'] as const;

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const db = locals.supabase;
	const { today } = await todayAndTomorrow(db);
	const [profile, safety, ai, usage, info, backup, categories, gconf, gconn, gprops, ideas] = await Promise.all([
		db.from('profiles').select('theme, look_parts, work_mode, pay_cycle, pay_anchor, food_likes, food_dislikes, day_ends_at, time_zone, water_goal, morning_habits_at, midday_habits_at, night_habits_at, pin_set_at, alert_settings').maybeSingle(),
		db.from('safety_settings').select('ai_paused').maybeSingle(),
		budget(db),
		db.from('ai_usage').select('feature, input_tokens, output_tokens, cost_usd').gte('at', monthStartIso()),
		dayInfo(db, today),
		backupStatus(db),
		loadCategories(db),
		googleConfig().catch(() => null),
		getConnection(db),
		db.from('proposals').select('id, action, params, confirmations_needed, confirmations_given').eq('agent', 'calendar').eq('status', 'pending').order('created_at', { ascending: false }),
		// Batch J-0: ideas for the app saved from Ask (an unreadable list shows as "couldn't load").
		loadIdeas(db).catch(() => null)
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
		ideas,
		// Google Calendar. The key itself is never sent to the page.
		google: {
			setUp: !!gconf,
			connected: !!gconn,
			email: gconn?.account_email ?? null,
			calendars: gconn?.calendars ?? [],
			approved: gconn?.approved_calendars ?? [],
			approvedAt: gconn?.approved_at ?? null,
			lastSync: gconn?.last_sync_at ?? null,
			lastError: gconn?.last_error ?? null,
			signInAgain: gconn?.last_error === SIGN_IN_AGAIN,
			pendingApprove: (gprops.data ?? []).find((p) => p.action === 'calendar.approve') ?? null,
			pendingDisconnect: (gprops.data ?? []).find((p) => p.action === 'calendar.disconnect') ?? null,
			// After Google's sign-in page sends you back.
			note:
				{
					connected: 'Connected. Now choose which calendars to read and approve.',
					refused: 'That sign-in didn’t come from this app, so it was refused.',
					cancelled: 'Sign-in cancelled. Nothing was connected.',
					failed: 'Google sign-in didn’t work. Try again.',
					'api-off': 'Signed in, but the Google Calendar API isn’t switched on in your Google project yet. Turn it on, wait a minute, then connect again.',
					missing: 'Google didn’t give all three permissions. Connect again and tick every box on Google’s screen.',
					'not-set-up': 'Google isn’t set up on the server yet.'
				}[url.searchParams.get('google') ?? ''] ?? null
		},
		settings: {
			theme: profile.data?.theme ?? 'system',
			// Batch O-1: your mix of look parts (the eight words).
			lookParts: partsCookie(parseParts(profile.data?.look_parts, partsFromOld(profile.data?.theme))),
			work_mode: profile.data?.work_mode ?? 'employee',
			pay_cycle: profile.data?.pay_cycle ?? 'fortnightly',
			pay_anchor: profile.data?.pay_anchor ?? '',
			food_likes: profile.data?.food_likes ?? '',
			food_dislikes: profile.data?.food_dislikes ?? '',
			water_goal: Number(profile.data?.water_goal ?? 8),
			day_ends_at: String(profile.data?.day_ends_at ?? DEFAULT_DAY_END).slice(0, 5),
			// Batch M-0: your time zone, and the sections beside the section button.
			time_zone: (profile.data?.time_zone as string | undefined) ?? DEFAULT_TIME_ZONE
		},
		// Batch L-2: when the morning / midday / night habit blocks start (empty = no set time).
		habitTimes: habitTimesOf(profile.data),
		// Batch L-3: login PIN (only offered when the server has its PIN secret).
		pin: { on: !!(await serverPepper()), setAt: (profile.data?.pin_set_at as string | null) ?? null },
		// Batch O-4: your alert choices and the devices they go to.
		alerts: await loadAlerts(db, profile.data?.alert_settings, info.usualWake, profile.data?.time_zone ?? undefined),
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

const gate = (locals: App.Locals) => createGate(locals.supabase, 'calendar');
const gFail = (message: string) => fail(400, { message });

export const actions: Actions = {
	// Batch J-0: remove one saved app idea.
	deleteIdea: formAction((db, f) => deleteIdea(db, formId(f))),
	// Batch L-3: set, change or turn off the login PIN (your own press, logged in).
	setPin: formAction(async (db, f) => setPin(db, await serverPepper(), f.get('pin'), f.get('again'))),
	pinOff: formAction((db) => pinOff(db)),
	// Batch O-4: alerts you choose (your choices, your devices, a test alert).
	...alertActions,

	// ---- Google Calendar (batch C part 2) ----
	googleList: async ({ locals }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await gate(locals).run('calendar.list');
		return r.status === 'done' ? { message: r.message } : gFail(r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not done.');
	},
	// Ask to sync: becomes a proposal you confirm with "Yes, start syncing". Changing what it reads stops the old approval first.
	googleApprove: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const calendars = (await request.formData()).getAll('calendars').map(String);
		await withdrawApproval(locals.supabase);
		for (const p of (await locals.supabase.from('proposals').select('id').eq('agent', 'calendar').eq('action', 'calendar.approve').eq('status', 'pending')).data ?? []) {
			await rejectProposal(locals.supabase, p.id);
		}
		const r = await gate(locals).run('calendar.approve', { calendars });
		return r.status === 'proposed' ? { message: 'Check what it will do, then press “Yes, start syncing”.' } : gFail(r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not done.');
	},
	// Your OK (step 1, or 2 for disconnect). The last OK runs it; after approving, it syncs straight away.
	googleConfirm: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const f = await request.formData();
		const r = await confirmProposal(locals.supabase, String(f.get('id') ?? ''), Number(f.get('step') ?? 1));
		if (r.ok && f.get('then') === 'sync') await syncIfDue(locals.supabase, gate(locals), true);
		return r.ok ? { message: r.message } : gFail(r.message);
	},
	googleCancel: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await rejectProposal(locals.supabase, String((await request.formData()).get('id') ?? ''));
		return r.ok ? { message: 'Cancelled. Nothing was done.' } : gFail(r.message);
	},
	googleSyncNow: async ({ locals }) => {
		if (!locals.user) redirect(303, '/login');
		const outcome = await syncIfDue(locals.supabase, gate(locals), true);
		if (outcome === 'busy') return { message: 'A sync is already running. Give it a minute.' };
		if (outcome === 'not-due') return gFail('Not synced: everything is paused, or the sync isn’t approved.');
		const c = await getConnection(locals.supabase);
		return c?.last_error ? gFail(c.last_error) : { message: 'Synced.' };
	},
	googleDisconnect: async ({ locals }) => {
		if (!locals.user) redirect(303, '/login');
		const r = await gate(locals).run('calendar.disconnect');
		return r.status === 'proposed' ? { message: 'Disconnect needs two OKs: press both buttons below.' } : gFail(r.status === 'blocked' || r.status === 'failed' ? r.reason : 'Not done.');
	},

	// Show or hide a category in the pickers (only your own; tasks keep it either way).
	categoryHidden: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const f = await request.formData();
		const r = await setCategoryHidden(locals.supabase, f.get('id'), f.get('hidden') === 'on');
		return r.ok ? { message: r.message } : fail(400, { message: r.message });
	},

	// Batch O-1: the look, built from parts. Only a complete mix of known choices is saved,
	// to the profile (all your devices) and a cookie (so the first paint is right).
	look: async ({ locals, request, cookies }) => {
		if (!locals.user) redirect(303, '/login');
		const bits = String((await request.formData()).get('parts') ?? '').split('.');
		const p = Object.fromEntries(PART_NAMES.map((n, i) => [n, bits[i]]));
		if (bits.length !== PART_NAMES.length || !isParts(p)) return fail(400, { message: 'Pick from the choices shown.' });
		if (!(await saveProfile(locals, { look_parts: p, theme: modeOf(p) }))) return fail(500, { message: 'Could not save that.' });
		cookies.set('parts', partsCookie(p), LOOK_COOKIE);
		return { message: `Look saved: ${describeParts(p)}.` };
	},


	// Usual awake hours (each day can still be changed on the Plan screen).
	awake: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const f = await request.formData();
		const { today } = await todayAndTomorrow(locals.supabase);
		const r = await setAwake(locals.supabase, today, f.get('wake'), f.get('sleep'), true);
		return r.ok ? { message: r.message } : fail(400, { message: r.message });
	},

	// Batch L-2 (Dave, 7 Dec): when each habit block starts. Empty = that block has no set time.
	habitTimes: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const f = await request.formData();
		const t = (k: string) => String(f.get(k) ?? '').trim();
		const times = { morning_habits_at: t('morning'), midday_habits_at: t('midday'), night_habits_at: t('night') };
		if (Object.values(times).some((v) => v && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v))) return fail(400, { message: 'Those times don’t look right.' });
		const ok = await saveProfile(locals, { morning_habits_at: times.morning_habits_at || null, midday_habits_at: times.midday_habits_at || null, night_habits_at: times.night_habits_at || null });
		return ok ? { message: 'Habit times saved.' } : fail(500, { message: 'Could not save that.' });
	},

	// When your day ends (batch I-0): before this time, "today" is still yesterday.
	dayEnd: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const end = String((await request.formData()).get('day_ends_at') ?? '');
		if (!DAY_END_CHOICES.includes(end)) return fail(400, { message: 'Pick a time from midnight to 5 am.' });
		if (!(await saveProfile(locals, { day_ends_at: end }))) return fail(500, { message: 'Could not save that.' });
		return { message: `Your day now ends at ${dayEndLabel(end)}.` };
	},

	// Batch M-0: where you live, so "today", the review and reminders follow your clock.
	timeZone: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const tz = String((await request.formData()).get('time_zone') ?? '');
		if (!isTimeZoneChoice(tz)) return fail(400, { message: 'Pick a time zone from the list.' });
		if (!(await saveProfile(locals, { time_zone: tz }))) return fail(500, { message: 'Could not save that.' });
		return { message: `Time zone: ${timeZoneLabel(tz)} (it’s ${timeNowIn(tz)} there now).` };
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

	// Batch L-1: your own daily water goal, in glasses.
	water: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const goal = Number((await request.formData()).get('water_goal'));
		if (!Number.isInteger(goal) || goal < 1 || goal > 30) return fail(400, { message: 'Pick 1 to 30 glasses.' });
		if (!(await saveProfile(locals, { water_goal: goal }))) return fail(500, { message: 'Could not save that.' });
		return { message: `Water goal: ${goal} glass${goal === 1 ? '' : 'es'} a day.` };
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
