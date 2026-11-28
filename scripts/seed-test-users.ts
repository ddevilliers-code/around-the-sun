// Creates the made-up test users (Test Alice, Test Bob) in the TEST project only.
// Run with:  npm run seed:test
import { ensureTestUsers } from '../tests/test-supabase.ts';

const ids = await ensureTestUsers();
console.log('Test users ready in around-the-sun-test:');
for (const [name, id] of Object.entries(ids)) console.log(`  ${name}: ${id}`);
