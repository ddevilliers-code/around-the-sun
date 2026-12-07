// Starts the local app on http://localhost:5174 pointed at the TEST project
// (made-up users only), never the real one. The browser preview uses it through
// .claude/launch.json ("dev-test-project").
// Run: node scripts/dev-test.ts      (plain `npm run dev` uses .env = the REAL project)
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { testEnv } from '../tests/test-supabase.ts';

const { url, publishable, pinPepper } = testEnv(); // refuses if .env.test points at the real project
const port = process.env.PORT ?? '5174';
if (!/^\d{2,5}$/.test(port)) throw new Error(`PORT must be a number, got "${port}".`);

// One command string (not an args list) so Node doesn't warn about shell arguments.
const child = spawn(`npx vite dev --port ${port} --strictPort --bypass-lock`, {
	cwd: resolve(import.meta.dirname, '..'),
	shell: true,
	stdio: 'inherit',
	env: { ...process.env, PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishable, PIN_PEPPER: pinPepper }
});
child.on('exit', (code) => process.exit(code ?? 0));
