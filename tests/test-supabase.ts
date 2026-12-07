// Shared helpers for tests and the seed script. These ONLY ever talk to the
// test project (around-the-sun-test) and refuse to run against the real one.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

function readEnvFile(name: string): Record<string, string> {
	const file = resolve(root, name);
	if (!existsSync(file)) return {};
	const out: Record<string, string> = {};
	for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
		const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
		if (m) out[m[1]] = m[2];
	}
	return out;
}

export function testEnv() {
	const test = { ...readEnvFile('.env.test'), ...process.env };
	const app = readEnvFile('.env');
	const url = test.TEST_SUPABASE_URL;
	const publishable = test.TEST_SUPABASE_PUBLISHABLE_KEY;
	const secret = test.TEST_SUPABASE_SECRET_KEY;
	if (!url || !publishable || !secret) {
		throw new Error('Test project keys missing: fill in .env.test (see .env.example).');
	}
	// Safety lock: never run tests against the real app project.
	if (app.PUBLIC_SUPABASE_URL && app.PUBLIC_SUPABASE_URL === url) {
		throw new Error('Refusing to run: .env.test points at the REAL project. Use around-the-sun-test.');
	}
	// Batch M-0: on GitHub there is no .env to compare with, so also refuse the real project by
	// its address, and insist on the test project's address there.
	if (url.includes('aecdagwibuzczratkotf')) throw new Error('Refusing to run: that is the REAL project.');
	if (test.CI && !url.includes('tamiwjcadugggtfjdapg')) throw new Error('Refusing to run on GitHub: not the TEST project.');
	// Batch L-3: a TEST-ONLY pepper for PIN logins (made locally; the real one lives only in Vercel).
	const pinPepper = test.TEST_PIN_PEPPER ?? '';
	return { url, publishable, secret, pinPepper };
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

/** Full-power client for setting up tests. Test project only. */
export function adminClient(): SupabaseClient {
	const { url, secret } = testEnv();
	return createClient(url, secret, noSession);
}

/** A client exactly like a logged-out visitor's browser. */
export function anonClient(): SupabaseClient {
	const { url, publishable } = testEnv();
	return createClient(url, publishable, noSession);
}

export const TEST_USERS = {
	alice: { email: 'test-alice@example.com', display_name: 'Test Alice' },
	bob: { email: 'test-bob@example.com', display_name: 'Test Bob' }
} as const;

export type TestUser = keyof typeof TEST_USERS;

/** Creates Test Alice and Test Bob if they don't exist yet, and resets their profiles. Returns their ids. */
export async function ensureTestUsers(): Promise<Record<TestUser, string>> {
	const admin = adminClient();
	const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
	if (error) throw error;

	const ids = {} as Record<TestUser, string>;
	for (const key of Object.keys(TEST_USERS) as TestUser[]) {
		const u = TEST_USERS[key];
		let user = data.users.find((x) => x.email === u.email);
		if (!user) {
			const created = await admin.auth.admin.createUser({
				email: u.email,
				email_confirm: true,
				user_metadata: { display_name: u.display_name }
			});
			if (created.error) throw created.error;
			user = created.data.user;
		}
		ids[key] = user.id;
		const up = await admin.from('profiles').upsert({ id: user.id, display_name: u.display_name });
		if (up.error) throw up.error;
	}
	return ids;
}

/** Logs in as a test user with a one-time code, like a real person would, without sending an email. */
export async function signInAs(who: TestUser): Promise<SupabaseClient> {
	const email = TEST_USERS[who].email;
	const link = await adminClient().auth.admin.generateLink({ type: 'magiclink', email });
	if (link.error) throw link.error;
	const client = anonClient();
	const { error } = await client.auth.verifyOtp({
		email,
		token: link.data.properties.email_otp,
		type: 'email'
	});
	if (error) throw error;
	return client;
}
