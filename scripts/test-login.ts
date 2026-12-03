// Prints a one-time login address for a made-up test user (TEST project only). Open the
// printed address in the browser and you're logged in. No email is sent.
// Run: node scripts/test-login.ts          (Test Alice, local test app, see scripts/dev-test.ts)
//      node scripts/test-login.ts bob      (Test Bob)
//      node scripts/test-login.ts --url https://….vercel.app   (a private test version, batch K-0)
// Tip for Dave: add  | Set-Clipboard  to put it on the clipboard instead of the screen.
import { adminClient, TEST_USERS, type TestUser } from '../tests/test-supabase.ts';

const args = process.argv.slice(2);
const at = args.indexOf('--url');
const url = at >= 0 ? args[at + 1] : undefined;
const plain = args.filter((a, i) => !a.startsWith('--') && !(at >= 0 && i === at + 1));
const who = (plain[0] ?? 'alice') as TestUser;
if (!Object.hasOwn(TEST_USERS, who)) throw new Error('Use alice or bob.');

// Only the local test app or a private Vercel test version: test logins never go anywhere else.
let base = `http://localhost:${process.env.PORT ?? '5174'}`;
if (url !== undefined) {
	if (!/^https:\/\/[a-z0-9-]+\.vercel\.app\/?$/.test(url ?? '')) throw new Error('--url must be a test version address: https://….vercel.app');
	base = url.replace(/\/$/, '');
}

const { data, error } = await adminClient().auth.admin.generateLink({ type: 'magiclink', email: TEST_USERS[who].email });
if (error) throw error;
console.log(`${base}/auth/callback?token_hash=${data.properties.hashed_token}&type=magiclink`);
