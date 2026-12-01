// Prints a one-time login address for a made-up test user on the local test app
// (TEST project only, see scripts/dev-test.ts). Open the printed address in the
// browser and you're logged in. No email is sent.
// Run: node scripts/test-login.ts          (Test Alice)
//      node scripts/test-login.ts bob      (Test Bob)
import { adminClient, TEST_USERS, type TestUser } from '../tests/test-supabase.ts';

const who = (process.argv[2] ?? 'alice') as TestUser;
if (!Object.hasOwn(TEST_USERS, who)) throw new Error('Use alice or bob.');
const port = process.env.PORT ?? '5174';

const { data, error } = await adminClient().auth.admin.generateLink({ type: 'magiclink', email: TEST_USERS[who].email });
if (error) throw error;
console.log(`http://localhost:${port}/auth/callback?token_hash=${data.properties.hashed_token}&type=magiclink`);
