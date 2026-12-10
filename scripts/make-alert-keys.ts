// Makes the two secret values the alerts need (batch O-4). Run it yourself:
//
//   node scripts/make-alert-keys.ts
//
// It shows them ONLY on your screen. Nothing is saved to a file and nothing is sent
// anywhere. Don't paste them into a chat, an email or the code: they go in two places
// only (Vercel, and one of them in Supabase). Running it again makes a fresh pair.
import { createECDH, randomBytes } from 'node:crypto';

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

let key: Buffer;
do {
	const ecdh = createECDH('prime256v1');
	ecdh.generateKeys();
	key = ecdh.getPrivateKey();
} while (key.length !== 32);

const line = '-'.repeat(60);
console.log(`
${line}
1. ALERTS_SECRET  (goes in Vercel AND in Supabase)

${b64url(randomBytes(32))}

2. VAPID_PRIVATE_KEY  (goes in Vercel only)

${b64url(key)}
${line}
Keep this window open until both are pasted in, then close it.
The steps are in RELEASES.md under "Alerts: the two secret keys".
`);
