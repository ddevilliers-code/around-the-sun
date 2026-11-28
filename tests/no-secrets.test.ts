// Checks that no secret key ends up in files git would save, and that app code
// never touches a secret key.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });

// Every file git tracks or would add. Ignored files like .env are left out by git itself.
const files = git('ls-files', '--cached', '--others', '--exclude-standard')
	.split('\n')
	.filter(Boolean);
const textFiles = files.filter(
	(f) => !/\.(png|jpe?g|gif|ico|webp)$/i.test(f) && f !== 'package-lock.json'
);
const read = (f: string) => readFileSync(resolve(root, f), 'utf8');

const SECRET_PATTERNS = [
	/sb_secret_[A-Za-z0-9_-]{10,}/, // Supabase secret key
	/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, // older JWT-style Supabase keys
	/sk-ant-[A-Za-z0-9_-]{10,}/ // Anthropic API key
];

describe('Secrets stay out of the code', () => {
	it('.env and .env.test are never saved in git', () => {
		expect(files.filter((f) => /^\.env(\.|$)/.test(f) && f !== '.env.example')).toEqual([]);
	});

	it('no file git would save contains a secret key', () => {
		const leaks = textFiles.filter((f) => SECRET_PATTERNS.some((p) => p.test(read(f))));
		expect(leaks).toEqual([]);
	});

	it('app code (src/) never refers to a secret key', () => {
		const offenders = textFiles
			.filter((f) => f.startsWith('src/'))
			.filter((f) => /SECRET_KEY|service_role|SERVICE_ROLE/.test(read(f)));
		expect(offenders).toEqual([]);
	});
});
