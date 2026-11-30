// Encrypts the Google key before it's stored (batch C part 2). AES-256-GCM, using
// TOKEN_ENCRYPTION_KEY, which lives only in Vercel's encrypted settings and .env:
// never in the database, the code or chat. A wrong key, or a changed value, can't be read.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const PREFIX = 'v1.';

export function tokenKey(base64: string | undefined): Buffer {
	const key = Buffer.from(base64 ?? '', 'base64');
	if (key.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY must be 32 random bytes, base64-encoded.');
	return key;
}

/** "v1." + base64(nonce · tag · ciphertext) */
export function encryptToken(plain: string, key: Buffer): string {
	const iv = randomBytes(12);
	const c = createCipheriv('aes-256-gcm', key, iv);
	const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
	return PREFIX + Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}

export function decryptToken(stored: string, key: Buffer): string {
	if (!stored.startsWith(PREFIX)) throw new Error('Not an encrypted key.');
	const raw = Buffer.from(stored.slice(PREFIX.length), 'base64');
	const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
	d.setAuthTag(raw.subarray(12, 28));
	return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
}
