// The ONLY settings the app is allowed to read. Anything not listed here
// (for example a Supabase secret key) cannot be imported by app code at all.
import { defineEnvVars } from '@sveltejs/kit/env';

const required = (name: string) => (value: string | undefined) => {
	if (!value) throw new Error(`${name} is missing: add it to .env (local) or Vercel settings.`);
	return value;
};

export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: {
		public: true,
		description: 'Address of the Supabase project (public).',
		schema: required('PUBLIC_SUPABASE_URL')
	},
	PUBLIC_SUPABASE_PUBLISHABLE_KEY: {
		public: true,
		description: 'Supabase publishable key (public; row-level security protects the data).',
		schema: (value) => {
			const v = required('PUBLIC_SUPABASE_PUBLISHABLE_KEY')(value);
			if (v.startsWith('sb_secret_')) throw new Error('That is a SECRET key. Use the publishable key.');
			return v;
		}
	},
	// Private: server only, never sent to the browser. Set in Vercel (encrypted)
	// and in the local .env file. If it's missing, the AI simply stays off.
	ANTHROPIC_API_KEY: {
		description: 'Claude API key (secret, server only). Missing = AI off.',
		schema: (value) => (value ? value : undefined)
	},
	// Google Calendar (batch C part 2). Missing = the Google button says it isn't set up yet.
	GOOGLE_CLIENT_ID: {
		description: 'Google OAuth client id (server only). Missing = Google not set up.',
		schema: (value) => (value ? value : undefined)
	},
	GOOGLE_CLIENT_SECRET: {
		description: 'Google OAuth client secret (secret, server only).',
		schema: (value) => (value ? value : undefined)
	},
	// Set by Vercel itself: "production" on the live app, "preview" on a private test
	// version (batch K-0). Missing when running on a computer.
	VERCEL_ENV: {
		description: 'Which Vercel environment this is (set by Vercel). Missing = not on Vercel.',
		schema: (value) => (value ? value : undefined)
	},
	// Batch L-3: mixes a 4-digit PIN into a long password, so PINs can only be tried through
	// the app (3 tries, then locked). Optional: missing = made from the backup key (login.ts).
	PIN_PEPPER: {
		description: 'Optional secret for PIN logins (server only). Missing = made from BACKUP_ENCRYPTION_KEY; neither = PIN login off.',
		schema: (value) => (value && value.length >= 32 ? value : undefined)
	},
	TOKEN_ENCRYPTION_KEY: {
		description: 'Encrypts stored Google keys: 32 random bytes, base64 (secret, server only).',
		schema: (value) => (value ? value : undefined)
	}
});
