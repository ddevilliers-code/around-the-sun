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
	}
});
