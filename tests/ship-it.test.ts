// Batch K-0 (Dave, 4 Dec 2026): the "ship it" catch. Nothing reaches the live app
// without Dave's exact "ship it" in chat; one ship it = one release. No database needed.
import { describe, expect, it } from 'vitest';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { classifyCommand, decide, isShipIt, ticketIsFresh, ticketPath, useTicket, writeTicket } from '../scripts/hooks/ship-it.ts';

describe('Only an exact "ship it" makes a ticket', () => {
	it('"ship it", with any capitals, punctuation or emoji', () => {
		for (const m of ['ship it', 'Ship it', 'SHIP IT!', ' ship it. ', 'Ship it 🚀']) expect(isShipIt(m), m).toBe(true);
	});
	it('anything else does not', () => {
		for (const m of ["don't ship it yet", 'ship it later', 'should I ship it?', 'shipit', 'yes', 'go live', 'ship it and delete the database', ''])
			expect(isShipIt(m), m).toBe(false);
	});
});

describe('Which pushes need a ticket', () => {
	it('pushing dev/… branches (private test versions) needs nothing', () => {
		for (const c of ['git push origin dev/developer-tab', 'git push -u origin dev/developer-tab', 'git push --set-upstream origin dev/x', 'git push origin HEAD:dev/x', 'cd /c/app && git push -u origin dev/k0'])
			expect(classifyCommand(c), c).toBe('dev');
	});
	it('anything that could reach the live app needs a ticket', () => {
		for (const c of [
			'git push',
			'git push origin main',
			'git push origin dev/x:main',
			'git push origin dev/x main',
			'git push --all',
			'git push --tags origin',
			'git push origin dev/x && git push origin main',
			'git push origin dev/x; git push',
			'git -C . push origin main',
			'git push upstream dev/x',
			'git push origin HEAD',
			'git checkout main && git merge --ff-only dev/x && git push origin main',
			'gh pr merge 3 --merge'
		])
			expect(classifyCommand(c), c).toBe('gated');
	});
	it('force-pushes and deleting branches: never', () => {
		for (const c of ['git push -f origin dev/x', 'git push --force origin main', 'git push --force-with-lease origin dev/x', 'git push origin +dev/x', 'git push origin :main', 'git push --delete origin main', 'git push --mirror'])
			expect(classifyCommand(c), c).toBe('force');
	});
	it('ordinary commands are left alone', () => {
		for (const c of ['git status', 'git commit -m "push the button bigger"', 'npm run build', 'git log --oneline', 'echo push']) expect(classifyCommand(c), c).toBe('none');
	});
});

describe('The decision', () => {
	const bash = (command: string) => ({ command });
	it('a gated push: blocked without a ticket, allowed (and uses it up) with one', () => {
		expect(decide('Bash', bash('git push origin main'), false)).toMatchObject({ allow: false });
		expect(decide('Bash', bash('git push origin main'), false).reason).toMatch(/ship it/);
		expect(decide('PowerShell', bash('git push origin main'), true)).toEqual({ allow: true, useTicket: true, reason: '' });
		expect(decide('Bash', bash('git push origin dev/x'), false)).toMatchObject({ allow: true, useTicket: false });
	});
	it('force-pushes are blocked even with a ticket', () => {
		expect(decide('Bash', bash('git push -f origin main'), true).allow).toBe(false);
	});
	it('Claude can never make, change or remove the ticket itself', () => {
		expect(decide('Write', { file_path: 'C:\\app\\.claude\\ship-it.ticket', content: 'x' }, false).allow).toBe(false);
		expect(decide('Edit', { file_path: '/c/app/.claude/ship-it.ticket' }, true).allow).toBe(false);
		expect(decide('Bash', bash('echo now > .claude/ship-it.ticket'), false).allow).toBe(false);
		expect(decide('PowerShell', bash('Remove-Item .claude/ship-it.ticket'), true).allow).toBe(false);
		expect(decide('Write', { file_path: 'C:\\app\\src\\x.ts' }, false).allow).toBe(true);
	});
});

describe('The ticket', () => {
	it('lasts 3 hours, and one push uses it up', () => {
		const dir = mkdtempSync(join(tmpdir(), 'ship-it-'));
		expect(ticketIsFresh(dir)).toBe(false);
		const made = new Date('2026-12-04T10:00:00Z');
		writeTicket(dir, made);
		expect(ticketIsFresh(dir, new Date('2026-12-04T12:59:00Z'))).toBe(true);
		expect(ticketIsFresh(dir, new Date('2026-12-04T13:01:00Z'))).toBe(false);
		useTicket(dir);
		expect(existsSync(ticketPath(dir))).toBe(false);
		expect(ticketIsFresh(dir, made)).toBe(false);
	});

	it('works end to end as a hook: "ship it" → one push allowed → the next one blocked', () => {
		const dir = mkdtempSync(join(tmpdir(), 'ship-it-'));
		const script = join(import.meta.dirname, '..', 'scripts', 'hooks', 'ship-it.ts');
		const run = (mode: string, event: object) =>
			spawnSync(process.execPath, [script, mode], { input: JSON.stringify(event), env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' });
		const push = { tool_name: 'Bash', tool_input: { command: 'git push origin main' } };
		expect(run('tool', push).status).toBe(2);
		expect(run('prompt', { prompt: 'how is it going?' }).status).toBe(0);
		expect(run('tool', push).status).toBe(2);
		expect(run('prompt', { prompt: 'Ship it' }).status).toBe(0);
		expect(run('tool', push).status).toBe(0);
		const again = run('tool', push);
		expect(again.status).toBe(2);
		expect(again.stderr).toMatch(/ship it/);
		// A broken message never blocks Dave's message.
		expect(spawnSync(process.execPath, [script, 'prompt'], { input: 'not json', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } }).status).toBe(0);
	});
});
