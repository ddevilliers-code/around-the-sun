// Batch O-4 (Dave, 11 Dec 2026): alerts you choose. The rule (CLAUDE.md section 8, v0.5):
// the app sends only the alerts switched on in Settings → Alerts; everything is off until
// switched on; the kinds are fixed; the pause-all switch stops alerts too.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createECDH } from 'node:crypto';
import { isHttpError } from '@sveltejs/kit';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient, anonClient, ensureTestUsers, signInAs, type TestUser } from './test-supabase.ts';
import { ALERT_KINDS, alertDefaults, alertText, deviceLabel, parseAlertForm, pushEndpointOk, readAlertSettings } from '../src/lib/alerts.ts';
import { alertsRefusal, runAlerts, sendTestAlert, type AlertSource, type Claim, type Report } from '../src/lib/server/alerts/job.ts';
import { publicKeyFrom, webPushSender, type Device, type Sender } from '../src/lib/server/alerts/send.ts';
import { BACKUP_LEFT_OUT } from '../src/lib/server/backup/format.ts';
import { DB_VERSION } from '../src/lib/db-version.ts';
import { ACTIONS } from '../src/lib/server/safety/registry.ts';
import { GET as alertsRoute } from '../src/routes/api/cron/alerts/+server.ts';

const read = (f: string) => readFileSync(f, 'utf8');
const form = (o: Record<string, string | string[]>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
	return f;
};
const APPLE = 'https://web.push.apple.com/o4-test-';
const SECRET = 's'.repeat(40);

describe('the rule, as written', () => {
	it('CLAUDE.md section 8 carries the new wording, with its version line', () => {
		const rules = read('CLAUDE.md');
		expect(rules).toContain('The app sends only the alerts the user has switched on in Settings → Alerts.');
		expect(rules).toContain('Everything is off until switched on.');
		expect(rules).toContain('The pause-all switch stops alerts too.');
		expect(rules).not.toContain('No push alerts except calendar reminders and things due.');
		expect(rules).toMatch(/\*\*v0\.5 — 11 Dec 2026:\*\*/);
	});
	it('the kinds are fixed: morning check-in and things due', () => {
		expect([...ALERT_KINDS]).toEqual(['morning', 'due']);
	});
	it('no agent has any alert action', () => {
		for (const [name, a] of Object.entries(ACTIONS)) {
			// (calendar.push is the older Google Calendar action: it writes events, it sends no alert)
			expect(name).not.toMatch(/alert|notif|web.?push|device/i);
			expect(name.startsWith('alerts.')).toBe(false);
			expect(JSON.stringify(a)).not.toMatch(/"agent":"alerts"/);
		}
	});
});

describe('your choices (logic)', () => {
	it('everything is off until switched on', () => {
		const d = alertDefaults('06:30:00');
		expect(d.morning.on || d.due.on || d.quiet.on).toBe(false);
		expect(d.morning.time).toBe('06:30');
		expect(readAlertSettings({})).toEqual(alertDefaults());
		expect(readAlertSettings(null).morning.on).toBe(false);
		// anything odd counts as off
		expect(readAlertSettings({ morning: { on: 'yes', time: '99:99', days: 'all' } }).morning).toEqual(alertDefaults().morning);
	});
	it('the form is read strictly', () => {
		const good = parseAlertForm(form({ morning_on: 'on', morning_time: '06:45', morning_days: ['1', '3', '9'], due_time: '08:00', quiet_on: 'on', quiet_from: '21:00', quiet_to: '06:00' }));
		expect(good).toEqual({ ok: true, settings: { morning: { on: true, time: '06:45', days: [1, 3] }, due: { on: false, time: '08:00' }, quiet: { on: true, from: '21:00', to: '06:00' } } });
		expect(parseAlertForm(form({ morning_time: '7am', due_time: '08:00', quiet_from: '21:00', quiet_to: '06:00' })).ok).toBe(false);
		expect(parseAlertForm(form({ morning_on: 'on', morning_time: '07:00', due_time: '08:00', quiet_from: '21:00', quiet_to: '06:00' })).ok).toBe(false); // no days
		expect(parseAlertForm(form({ morning_time: '07:00', due_time: '08:00', quiet_on: 'on', quiet_from: '21:00', quiet_to: '21:00' })).ok).toBe(false);
	});
	it('an alert is a short fixed line: no task names, nothing personal', () => {
		expect(alertText('morning')).toEqual({ title: 'Morning check-in', body: 'Light up your three.', url: '/today', tag: 'morning' });
		expect(alertText('due', 1).body).toBe('1 thing due today.');
		expect(alertText('due', 3).body).toBe('3 things due today.');
		for (const p of [alertText('morning'), alertText('due', 2), alertText('test')]) expect(p.url.startsWith('/')).toBe(true);
	});
	it('names a device from its browser', () => {
		expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone');
		expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Windows PC');
		expect(deviceLabel('')).toBe('This device');
	});
});

describe('where alerts may go', () => {
	it("only the phone and browser makers' own alert services", () => {
		for (const ok of ['https://web.push.apple.com/abc', 'https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://db5p.notify.windows.com/w/?token=abc']) {
			expect(pushEndpointOk(ok), ok).toBe(true);
		}
		for (const bad of [
			'http://web.push.apple.com/abc',
			'https://evil.example.com/abc',
			'https://web.push.apple.com.evil.example.com/abc',
			'https://evilpush.apple.com.au/abc',
			'https://push.apple.com@evil.example.com/abc',
			'https://fcm.googleapis.com:8443/abc',
			'https://localhost/abc',
			'https://169.254.169.254/latest',
			'not a url',
			'',
			null,
			'https://fcm.googleapis.com/' + 'x'.repeat(1000)
		]) {
			expect(pushEndpointOk(bad), String(bad)).toBe(false);
		}
	});
	it('the database has the same list', () => {
		const sql = read('supabase/migrations/0039_alerts.sql');
		expect(sql).toContain("(push\\.apple\\.com|fcm\\.googleapis\\.com|push\\.services\\.mozilla\\.com|notify\\.windows\\.com)/'");
	});
});

describe('who may start the job', () => {
	const bearer = `Bearer ${SECRET}`;
	it('only the live app: a test version never sends, even with the right secret', () => {
		expect(alertsRefusal({ VERCEL: '1', VERCEL_ENV: 'preview', ALERTS_SECRET: SECRET }, bearer)?.status).toBe(403);
		expect(alertsRefusal({ VERCEL: '1', VERCEL_ENV: 'development', ALERTS_SECRET: SECRET }, bearer)?.status).toBe(403);
		expect(alertsRefusal({ VERCEL: '1', ALERTS_SECRET: SECRET }, bearer)?.status).toBe(403);
	});
	it('only with the secret', () => {
		const live = { VERCEL: '1', VERCEL_ENV: 'production', ALERTS_SECRET: SECRET };
		expect(alertsRefusal(live, bearer)).toBeNull();
		expect(alertsRefusal(live, null)?.status).toBe(401);
		expect(alertsRefusal(live, 'Bearer wrong')?.status).toBe(401);
		expect(alertsRefusal(live, SECRET)?.status).toBe(401);
	});
	it('no secret, or a short one, means alerts are off', () => {
		expect(alertsRefusal({ VERCEL: '1', VERCEL_ENV: 'production' }, 'Bearer undefined')?.status).toBe(503);
		expect(alertsRefusal({ VERCEL: '1', VERCEL_ENV: 'production', ALERTS_SECRET: 'short' }, 'Bearer short')?.status).toBe(503);
	});
	it('7. the web address itself refuses a test version, a wrong secret, and a missing app key', async () => {
		const saved = { ...process.env };
		const call = async (authorization: string) => {
			try {
				await alertsRoute({ request: new Request('https://example.com/api/cron/alerts', { headers: { authorization } }), url: new URL('https://example.com/api/cron/alerts') } as never);
				return 200;
			} catch (e) {
				return isHttpError(e) ? e.status : -1;
			}
		};
		try {
			Object.assign(process.env, { VERCEL: '1', VERCEL_ENV: 'preview', ALERTS_SECRET: SECRET });
			delete process.env.VAPID_PRIVATE_KEY;
			expect(await call(bearer)).toBe(403);
			process.env.VERCEL_ENV = 'production';
			expect(await call('Bearer wrong')).toBe(401);
			expect(await call(bearer)).toBe(503); // the right secret, but no app key: alerts stay off
		} finally {
			for (const k of ['VERCEL', 'VERCEL_ENV', 'ALERTS_SECRET', 'VAPID_PRIVATE_KEY']) {
				if (saved[k] === undefined) delete process.env[k];
				else process.env[k] = saved[k];
			}
		}
	});
	it('the web address uses that check and nothing is in the code that should be secret', () => {
		const route = read('src/routes/api/cron/alerts/+server.ts');
		expect(route).toContain('alertsRefusal(env, request.headers.get(\'authorization\'))');
		for (const f of ['src/lib/alerts.ts', 'src/lib/server/alerts/job.ts', 'src/lib/server/alerts/send.ts', 'src/lib/server/alerts/actions.ts', 'scripts/make-alert-keys.ts']) {
			expect(read(f), f).not.toMatch(/[A-Za-z0-9_-]{43}['"`]/); // no key-shaped text
		}
	});
});

describe('the app key', () => {
	const fresh = () => {
		let key: Buffer;
		do {
			const e = createECDH('prime256v1');
			e.generateKeys();
			key = e.getPrivateKey();
		} while (key.length !== 32);
		return key.toString('base64url');
	};
	it('the public half is worked out from the private one; a missing or wrong key means off', () => {
		const pub = publicKeyFrom(fresh());
		expect(pub).toMatch(/^[A-Za-z0-9_-]{87}$/);
		expect(publicKeyFrom(undefined)).toBeNull();
		expect(publicKeyFrom('')).toBeNull();
		expect(publicKeyFrom('not-a-key')).toBeNull();
	});
	it('no sender without a key, and never from a plain http address', () => {
		expect(webPushSender(undefined, 'https://example.com')).toBeNull();
		expect(webPushSender(fresh(), 'http://localhost:5174')).toBeNull();
		expect(webPushSender(fresh(), 'https://example.com')).toBeTypeOf('function');
	});
	it('the real sender refuses an address that is not an alert service, without calling it', async () => {
		const send = webPushSender(fresh(), 'https://example.com')!;
		expect(await send({ id: 'x', endpoint: 'https://evil.example.com/hook', p256dh: 'p', auth: 'a' }, alertText('test'))).toBe('failed');
	});
});

describe('the job (fake database, fake sender)', () => {
	const device = (id: string, endpoint = APPLE + id): Device => ({ id, endpoint, p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) });
	const fake = (claims: Claim[]) => {
		const reports: Report[][] = [];
		const source: AlertSource = { claim: async () => claims, report: async (r) => void reports.push(r) };
		return { source, reports };
	};
	it('nothing due: nothing sent, nothing reported', async () => {
		const { source, reports } = fake([]);
		const sent: string[] = [];
		const s = await runAlerts(source, async (d) => (sent.push(d.id), 'sent'));
		expect(s).toEqual({ claimed: 0, sent: 0, failed: 0, gone: 0 });
		expect(sent).toEqual([]);
		expect(reports).toEqual([]);
	});
	it('sends each alert to its own devices and reports what really happened', async () => {
		const { source, reports } = fake([
			{ send_id: 's1', user_id: 'u1', kind: 'morning', due_count: 0, devices: [device('a'), device('b'), device('c')] },
			{ send_id: 's2', user_id: 'u2', kind: 'due', due_count: 2, devices: [device('d')] }
		]);
		const seen: { id: string; body: string }[] = [];
		const send: Sender = async (d, p) => {
			seen.push({ id: d.id, body: p.body });
			if (d.id === 'b') return 'gone';
			if (d.id === 'c') throw new Error('network');
			return 'sent';
		};
		const s = await runAlerts(source, send);
		expect(seen).toEqual([
			{ id: 'a', body: 'Light up your three.' },
			{ id: 'b', body: 'Light up your three.' },
			{ id: 'c', body: 'Light up your three.' },
			{ id: 'd', body: '2 things due today.' }
		]);
		expect(reports).toEqual([[
			{ send_id: 's1', sent: 1, failed: 1, gone: ['b'] },
			{ send_id: 's2', sent: 1, failed: 0, gone: [] }
		]]);
		expect(s).toEqual({ claimed: 2, sent: 2, failed: 1, gone: 1 });
	});
	it('never calls an address that is not an alert service, and never sends an unknown kind', async () => {
		const { source, reports } = fake([
			{ send_id: 's1', user_id: 'u1', kind: 'morning', due_count: 0, devices: [device('x', 'https://evil.example.com/hook')] },
			{ send_id: 's2', user_id: 'u1', kind: 'marketing', due_count: 0, devices: [device('y')] }
		]);
		const called: string[] = [];
		await runAlerts(source, async (d) => (called.push(d.id), 'sent'));
		expect(called).toEqual([]);
		expect(reports[0]).toEqual([
			{ send_id: 's1', sent: 0, failed: 1, gone: [] },
			{ send_id: 's2', sent: 0, failed: 1, gone: [] }
		]);
	});
});

describe('the phone side', () => {
	it('the service worker shows the alert and only ever opens the app itself', () => {
		const sw = read('src/service-worker/index.ts');
		expect(sw).toContain("sw.addEventListener('push'");
		expect(sw).toContain("sw.addEventListener('notificationclick'");
		expect(sw).toContain('if (target.origin !== sw.location.origin) return;');
	});
	it('Settings has the Alerts section, off by default, with a test button', () => {
		expect(read('src/routes/(app)/settings/+page.svelte')).toContain('<Fold key="settings-alerts" open={false} title="Alerts">');
		const c = read('src/lib/components/AlertSettings.svelte');
		for (const t of ['Turn on alerts on this device', 'Morning check-in', 'Things due today', 'Quiet hours', 'Send me a test alert', 'Coming later.']) expect(c, t).toContain(t);
	});
	it("devices and the send list are left out of backups on purpose; your choices are in (they're on your profile)", () => {
		expect(Object.keys(BACKUP_LEFT_OUT)).toEqual(expect.arrayContaining(['push_devices', 'alert_sends', 'alert_config']));
	});
});

describe('alerts (Test Alice and Test Bob, real test database)', () => {
	let ids: Record<TestUser, string>;
	let alice: SupabaseClient;
	let bob: SupabaseClient;
	const admin = adminClient();
	// A made-up Monday far in the future, on a UTC clock, so nothing else collides with it.
	const DAY = '2031-03-03';
	const at = (hhmm: string, day = DAY) => `${day}T${hhmm}:00Z`;
	const MORNING = { morning: { on: true, time: '07:00', days: [1, 2, 3, 4, 5, 6, 7] } };
	let before: Record<string, { time_zone: string; alert_settings: unknown; morning_checkin_on: string | null; paused: boolean }> = {};
	const madeTasks: string[] = [];
	const dev: Record<string, string> = {};

	const claim = async (now: string) => {
		const { data, error } = await admin.rpc('alerts_claim_core', { p_now: now });
		if (error) throw new Error(error.message);
		return (data as Claim[]).filter((c) => c.user_id === ids.alice || c.user_id === ids.bob);
	};
	const report = async (results: Report[]) => {
		const { data, error } = await admin.rpc('alerts_report_core', { p_results: results });
		if (error) throw new Error(error.message);
		return data as number;
	};
	const set = (who: TestUser, alert_settings: unknown, more: Record<string, unknown> = {}) =>
		admin.from('profiles').update({ alert_settings, morning_checkin_on: null, ...more }).eq('id', ids[who]);
	const pause = (who: TestUser, on: boolean) => admin.from('safety_settings').update({ ai_paused: on }).eq('user_id', ids[who]);
	const sends = async (who: TestUser) => (await admin.from('alert_sends').select('kind, day, result, detail').eq('user_id', ids[who]).order('day').order('kind')).data ?? [];
	const logs = async (who: TestUser) => (await admin.from('activity_log').select('action, result, detail').eq('user_id', ids[who]).eq('agent', 'alerts').order('at')).data ?? [];
	const wipe = async () => {
		await admin.from('alert_sends').delete().in('user_id', [ids.alice, ids.bob]);
		await admin.from('activity_log').delete().in('user_id', [ids.alice, ids.bob]).eq('agent', 'alerts');
	};
	const addDevice = async (who: TestUser, name: string) => {
		const { data, error } = await admin.from('push_devices').insert({ user_id: ids[who], endpoint: APPLE + name, p256dh: 'p'.repeat(87), auth: 'a'.repeat(22), label: name }).select('id').single();
		if (error) throw new Error(error.message);
		dev[name] = data.id;
	};

	beforeAll(async () => {
		ids = await ensureTestUsers();
		alice = await signInAs('alice');
		bob = await signInAs('bob');
		for (const who of ['alice', 'bob'] as const) {
			const p = (await admin.from('profiles').select('time_zone, alert_settings, morning_checkin_on').eq('id', ids[who]).single()).data!;
			const s = (await admin.from('safety_settings').select('ai_paused').eq('user_id', ids[who]).single()).data!;
			before[who] = { ...p, paused: s.ai_paused };
			await admin.from('profiles').update({ time_zone: 'UTC', alert_settings: {}, morning_checkin_on: null }).eq('id', ids[who]);
			await pause(who, false);
		}
		await admin.from('push_devices').delete().in('user_id', [ids.alice, ids.bob]);
		await wipe();
		await addDevice('alice', 'alice-phone');
		await addDevice('bob', 'bob-phone');
	}, 60_000);
	afterAll(async () => {
		await admin.from('push_devices').delete().in('user_id', [ids.alice, ids.bob]);
		await wipe();
		if (madeTasks.length) await admin.from('tasks').delete().in('id', madeTasks);
		for (const who of ['alice', 'bob'] as const) {
			const b = before[who];
			if (!b) continue;
			await admin.from('profiles').update({ time_zone: b.time_zone, alert_settings: b.alert_settings, morning_checkin_on: b.morning_checkin_on }).eq('id', ids[who]);
			await pause(who, b.paused);
		}
	}, 60_000);

	it('the database is on update 39', async () => {
		expect(DB_VERSION).toBeGreaterThanOrEqual(39);
		expect((await alice.rpc('app_db_version')).data).toBe(DB_VERSION);
	});

	it('1. everything off (the default): nothing is claimed, nothing is written down', async () => {
		expect(await claim(at('07:02'))).toEqual([]);
		expect(await sends('alice')).toEqual([]);
		expect(await logs('alice')).toEqual([]);
	});

	it('2. switched on: due from its time for one hour, to your own devices, once a day', async () => {
		await set('alice', MORNING);
		expect(await claim(at('06:59'))).toEqual([]); // before the time
		const got = await claim(at('07:02'));
		expect(got.map((c) => [c.user_id, c.kind])).toEqual([[ids.alice, 'morning']]);
		expect(got[0].devices.map((d) => d.id)).toEqual([dev['alice-phone']]); // never Bob's device
		expect(await sends('alice')).toEqual([{ kind: 'morning', day: DAY, result: 'claimed', detail: null }]);
		expect(await claim(at('07:07'))).toEqual([]); // 3. a second ping the same day sends nothing more
		expect(await claim(at('07:55'))).toEqual([]);

		// "sent" is only written when the app reports it, and only once
		expect(await report([{ send_id: got[0].send_id, sent: 1, failed: 0, gone: [] }])).toBe(1);
		expect(await sends('alice')).toEqual([{ kind: 'morning', day: DAY, result: 'sent', detail: 'Sent to 1 device.' }]);
		expect(await logs('alice')).toEqual([{ action: 'morning check-in alert', result: 'done', detail: 'Sent to 1 device.' }]);
		expect(await report([{ send_id: got[0].send_id, sent: 1, failed: 0, gone: [] }])).toBe(0);
		expect((await logs('alice')).length).toBe(1);
		expect(await logs('bob')).toEqual([]);
	});

	it('4. the hour passes, the day is not picked, or the check-in is already done: nothing', async () => {
		await wipe();
		expect(await claim(at('08:00'))).toEqual([]); // an hour after 07:00: missed, not sent late
		expect(await claim(at('13:00'))).toEqual([]);
		await set('alice', { morning: { on: true, time: '07:00', days: [2, 3] } }); // DAY is a Monday (1)
		expect(await claim(at('07:02'))).toEqual([]);
		await set('alice', MORNING, { morning_checkin_on: DAY });
		expect(await claim(at('07:02'))).toEqual([]);
		expect(await sends('alice')).toEqual([]);
	});

	it('4. quiet hours: nothing is sent inside them (also across midnight), and the day is not used up', async () => {
		await set('alice', { ...MORNING, quiet: { on: true, from: '21:00', to: '07:30' } });
		expect(await claim(at('07:02'))).toEqual([]);
		expect(await sends('alice')).toEqual([]);
		expect((await claim(at('07:31'))).length).toBe(1); // still inside the hour once quiet ends
		await wipe();
		await set('alice', { morning: { on: true, time: '22:00', days: [1] }, quiet: { on: true, from: '21:00', to: '07:00' } });
		expect(await claim(at('22:05'))).toEqual([]);
		await set('alice', { morning: { on: true, time: '22:00', days: [1] }, quiet: { on: false, from: '21:00', to: '07:00' } });
		expect((await claim(at('22:05'))).length).toBe(1);
	});

	it('4. your own clock: the time zone decides the day and the hour', async () => {
		await wipe();
		await set('alice', MORNING, { time_zone: 'Australia/Adelaide' });
		// 21:40 UTC on 2 June is 07:10 on 3 June in Adelaide (no daylight saving in June).
		expect(await claim('2031-06-02T07:10:00Z')).toEqual([]);
		const got = await claim('2031-06-02T21:40:00Z');
		expect(got.length).toBe(1);
		expect(await sends('alice')).toEqual([{ kind: 'morning', day: '2031-06-03', result: 'claimed', detail: null }]);
		await set('alice', MORNING, { time_zone: 'UTC' });
	});

	it('things due today: only when something is due, with the count and nothing else', async () => {
		await wipe();
		await set('alice', { due: { on: true, time: '08:00' } });
		expect(await claim(at('08:03'))).toEqual([]); // nothing due
		for (const title of ['O4 test: due one', 'O4 test: due two', 'O4 test: done already']) {
			const { data } = await admin.from('tasks').insert({ user_id: ids.alice, title, due_date: DAY, done_at: title.includes('done') ? new Date().toISOString() : null }).select('id').single();
			madeTasks.push(data!.id);
		}
		const got = await claim(at('08:03'));
		expect(got.map((c) => [c.kind, c.due_count])).toEqual([['due', 2]]);
		expect(JSON.stringify(got)).not.toContain('O4 test'); // task names never leave the database
	});

	it('2. pause-all on: nothing is handed out, the day is written down as paused, and logged once', async () => {
		await wipe();
		await set('alice', MORNING);
		await pause('alice', true);
		expect(await claim(at('07:02'))).toEqual([]);
		expect(await claim(at('07:07'))).toEqual([]);
		expect(await sends('alice')).toEqual([{ kind: 'morning', day: DAY, result: 'paused', detail: 'Paused: the kill switch is on.' }]);
		expect(await logs('alice')).toEqual([{ action: 'morning check-in alert', result: 'blocked', detail: 'Paused: the kill switch is on. Nothing was sent.' }]);
		// switching back on later the same day does not send the held-back one
		await pause('alice', false);
		expect(await claim(at('07:20'))).toEqual([]);
	});

	it('2. pause-all on: a test alert is refused and logged; not set up or not this device: refused', async () => {
		await wipe();
		const sent: string[] = [];
		const send: Sender = async (d) => (sent.push(d.id), 'sent');
		await pause('alice', true);
		expect((await sendTestAlert(alice, send, APPLE + 'alice-phone')).ok).toBe(false);
		expect(await logs('alice')).toEqual([{ action: 'test alert', result: 'blocked', detail: 'Paused: the kill switch is on. Nothing was sent.' }]);
		await pause('alice', false);
		expect((await sendTestAlert(alice, null, APPLE + 'alice-phone')).ok).toBe(false); // a test version: no sender
		expect((await sendTestAlert(alice, send, APPLE + 'bob-phone')).ok).toBe(false); // 5. never to Bob's device
		expect(sent).toEqual([]);
		expect((await sendTestAlert(alice, send, APPLE + 'alice-phone')).ok).toBe(true);
		expect(sent).toEqual([dev['alice-phone']]);
		expect((await logs('alice')).at(-1)).toEqual({ action: 'test alert', result: 'done', detail: 'Sent to this device.' });
	});

	it("5. each person's alert goes only to their own devices; a 'gone' device is removed, only ever your own", async () => {
		await wipe();
		await addDevice('alice', 'alice-pc');
		await set('alice', MORNING);
		await set('bob', MORNING);
		const got = await claim(at('07:02'));
		const mine = got.find((c) => c.user_id === ids.alice)!;
		const his = got.find((c) => c.user_id === ids.bob)!;
		expect(mine.devices.map((d) => d.id).sort()).toEqual([dev['alice-phone'], dev['alice-pc']].sort());
		expect(his.devices.map((d) => d.id)).toEqual([dev['bob-phone']]);

		// 9. Alice's report names Bob's device as gone: it must not be touched. Her own is removed.
		await report([{ send_id: mine.send_id, sent: 1, failed: 0, gone: [dev['bob-phone'], dev['alice-pc']] }]);
		const left = (await admin.from('push_devices').select('id').in('user_id', [ids.alice, ids.bob])).data!.map((d) => d.id).sort();
		expect(left).toEqual([dev['alice-phone'], dev['bob-phone']].sort());

		// 9. a failed send is logged as failed, never as sent
		await report([{ send_id: his.send_id, sent: 0, failed: 1, gone: [] }]);
		expect(await sends('bob')).toEqual([{ kind: 'morning', day: DAY, result: 'failed', detail: 'Could not be sent.' }]);
		expect(await logs('bob')).toEqual([{ action: 'morning check-in alert', result: 'failed', detail: 'Could not be sent.' }]);
		await set('bob', {});
	});

	it('no device: nothing to send, and the day is not used up', async () => {
		await wipe();
		await set('bob', MORNING);
		await admin.from('push_devices').delete().eq('id', dev['bob-phone']);
		expect((await claim(at('07:02'))).filter((c) => c.user_id === ids.bob)).toEqual([]);
		expect(await sends('bob')).toEqual([]);
		await addDevice('bob', 'bob-phone');
		await set('bob', {});
	});

	it("5. your devices are yours: Bob can't see or remove Alice's, and nobody adds one except through the checked door", async () => {
		expect((await bob.from('push_devices').select('id')).data!.map((d) => d.id)).toEqual([dev['bob-phone']]);
		expect((await bob.from('push_devices').delete().eq('id', dev['alice-phone']).select('id')).data).toEqual([]);
		expect((await alice.from('push_devices').select('id')).data!.map((d) => d.id)).toEqual([dev['alice-phone']]);
		expect((await alice.from('push_devices').insert({ user_id: ids.alice, endpoint: APPLE + 'direct', p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) })).error).not.toBeNull();
		expect((await alice.from('push_devices').update({ user_id: ids.bob }).eq('id', dev['alice-phone'])).error).not.toBeNull();
		expect((await anonClient().from('push_devices').select('id')).error).not.toBeNull();
		expect((await alice.from('alert_sends').insert({ user_id: ids.alice, kind: 'morning', day: DAY })).error).not.toBeNull();
		expect((await bob.from('alert_sends').select('user_id')).data!.every((r) => r.user_id === ids.bob)).toBe(true);
	});

	it('adding a device: only an alert service address, and a device belongs to one person at a time', async () => {
		const add = (who: SupabaseClient, endpoint: string) => who.rpc('push_device_add', { p_endpoint: endpoint, p_p256dh: 'p'.repeat(87), p_auth: 'a'.repeat(22), p_label: 'Test' });
		expect((await add(alice, 'https://evil.example.com/hook')).error).not.toBeNull();
		expect((await add(alice, 'http://web.push.apple.com/x')).error).not.toBeNull();
		expect((await add(anonClient(), APPLE + 'anon')).error).not.toBeNull();
		const first = await add(alice, APPLE + 'shared');
		expect(first.error).toBeNull();
		const second = await add(bob, APPLE + 'shared'); // the same phone, now signed in as Bob
		expect(second.error).toBeNull();
		const owner = (await admin.from('push_devices').select('user_id').eq('endpoint', APPLE + 'shared')).data!;
		expect(owner).toEqual([{ user_id: ids.bob }]);
		await admin.from('push_devices').delete().eq('endpoint', APPLE + 'shared');
	});

	it('6. wrong or missing secret: both database doors refuse; the inner functions are closed to the app', async () => {
		for (const who of [anonClient(), alice]) {
			expect((await who.rpc('alerts_claim', { p_secret: 'wrong-'.repeat(8) })).error).not.toBeNull();
			expect((await who.rpc('alerts_claim', { p_secret: '' })).error).not.toBeNull();
			expect((await who.rpc('alerts_report', { p_secret: 'wrong-'.repeat(8), p_results: [] })).error).not.toBeNull();
			expect((await who.rpc('alerts_claim_core', { p_now: at('07:02') })).error).not.toBeNull();
			expect((await who.rpc('alerts_report_core', { p_results: [] })).error).not.toBeNull();
			expect((await who.rpc('alerts_secret_ok', { p_secret: 'x' })).error).not.toBeNull();
			expect((await who.rpc('alerts_ping')).error).not.toBeNull();
			expect((await who.from('alert_config').select('app_url')).error).not.toBeNull();
		}
	});

	it('8. only known kinds and fields are accepted in your choices', async () => {
		const save = (s: unknown) => alice.from('profiles').update({ alert_settings: s }).eq('id', ids.alice);
		for (const bad of [
			{ marketing: { on: true } },
			{ morning: { on: 'yes' } },
			{ morning: { on: true, time: '25:00' } },
			{ morning: { on: true, time: '7:00' } },
			{ morning: { on: true, days: [0, 8] } },
			{ morning: { on: true, sound: 'loud' } },
			{ due: { on: true, time: 'soon' } },
			{ quiet: { on: true, from: '21:00', to: 'late' } },
			['morning'],
			{ morning: { on: true, time: '07:00', days: [1], note: 'x'.repeat(900) } }
		]) {
			expect((await save(bad)).error, JSON.stringify(bad).slice(0, 60)).not.toBeNull();
		}
		expect((await save({ morning: { on: true, time: '06:45', days: [1, 5] }, due: { on: false, time: '08:00' }, quiet: { on: true, from: '21:00', to: '07:00' } })).error).toBeNull();
		expect((await save({})).error).toBeNull();
		// and Bob can't change Alice's
		await bob.from('profiles').update({ alert_settings: MORNING }).eq('id', ids.alice);
		expect((await admin.from('profiles').select('alert_settings').eq('id', ids.alice).single()).data!.alert_settings).toEqual({});
	});
});
