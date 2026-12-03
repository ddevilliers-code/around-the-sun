// The "ship it" catch (batch K-0, Dave, 4 Dec 2026). A Claude Code hook on Dave's PC
// (.claude/settings.json) that makes the release rule real, not just written:
//
//   node scripts/hooks/ship-it.ts prompt   (on every message Dave sends)
//     A message that is exactly "ship it" writes a one-time ticket, valid for 3 hours.
//   node scripts/hooks/ship-it.ts tool     (before every command or file edit Claude makes)
//     - Pushing only dev/… branches (private test versions): always allowed.
//     - Any other push (anything that could reach the live app) or a merge on GitHub:
//       blocked unless there's a ticket; the push uses the ticket up (one ship it = one release).
//     - Force-pushes: always blocked.
//     - Claude making or touching the ticket itself: always blocked.
//
// What it is NOT: a lock against a determined bypass, and it doesn't cover the Vercel or
// Supabase dashboards (the release routine in RELEASES.md covers those). It catches
// mistakes and planted instructions: a web page or a board card can't send a chat message.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const TICKET_NAME = 'ship-it.ticket';
export const TICKET_HOURS = 3;

/** Exactly "ship it" (any capitals, punctuation or emoji around it). "don't ship it yet" is not. */
export function isShipIt(message: string): boolean {
	const words = message.toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
	return words === 'ship it';
}

export type CommandKind = 'none' | 'dev' | 'gated' | 'force' | 'ticket';

const FORCE = /(^|\s)(-f|--force|--force-with-lease(=\S*)?|--force-if-includes|--mirror|-d|--delete)(\s|$)/;

/** One "git push …" piece: dev (only dev/… branches) or gated (anything else). */
function pushKind(args: string[]): 'dev' | 'gated' | 'force' {
	const rest = args.join(' ');
	if (FORCE.test(` ${rest} `) || args.some((a) => a.startsWith('+') || a.startsWith(':'))) return 'force';
	const words = args.filter((a) => a !== '-u' && a !== '--set-upstream');
	// Only "git push [-u] origin <branch>[:<branch>]…" where every destination is dev/…
	if (words.length < 2 || words[0] !== 'origin') return 'gated';
	for (const spec of words.slice(1)) {
		if (spec.startsWith('-')) return 'gated';
		const [src, dst] = spec.includes(':') ? spec.split(':') : [spec, spec];
		if (!src || !/^dev\/[a-z0-9][a-z0-9._/-]*$/i.test(dst) || (dst !== src && !/^(dev\/\S+|HEAD)$/.test(src))) return 'gated';
	}
	return 'dev';
}

/** What a shell command would do, as far as releases go. */
export function classifyCommand(command: string): CommandKind {
	if (command.includes(TICKET_NAME)) return 'ticket';
	let result: CommandKind = 'none';
	const rank = { none: 0, dev: 1, gated: 2, force: 3, ticket: 4 };
	for (const piece of command.split(/;|&&|\|\||\||\r?\n|`/)) {
		const tokens = piece.trim().replace(/["']/g, '').split(/\s+/).filter(Boolean);
		const git = tokens.indexOf('git');
		let kind: CommandKind = 'none';
		if (git >= 0 && tokens[git + 1] === 'push') kind = pushKind(tokens.slice(git + 2));
		// Options between "git" and "push" (like git -C somewhere push) aren't the simple form: gated.
		else if (git >= 0 && tokens[git + 1]?.startsWith('-') && tokens.includes('push')) kind = 'gated';
		else if (tokens.includes('gh') && tokens.includes('pr') && tokens.includes('merge')) kind = 'gated';
		if (rank[kind] > rank[result]) result = kind;
	}
	return result;
}

export interface Decision {
	allow: boolean;
	useTicket: boolean;
	reason: string;
}

const NEEDS_TICKET = 'Blocked by the ship-it catch: this push could reach the live app, and it needs Dave to send exactly “ship it” in the Claude app chat first (one ship it = one release). Pushing dev/… branches needs nothing.';

/** Decides one tool call. `ticketOk` = there's an unused ticket younger than 3 hours. */
export function decide(toolName: string, input: Record<string, unknown>, ticketOk: boolean): Decision {
	const allow: Decision = { allow: true, useTicket: false, reason: '' };
	if (['Write', 'Edit', 'NotebookEdit', 'MultiEdit'].includes(toolName)) {
		const path = String(input.file_path ?? input.notebook_path ?? '');
		return path.includes(TICKET_NAME) ? { allow: false, useTicket: false, reason: 'Blocked: only Dave’s “ship it” message makes a ticket.' } : allow;
	}
	if (toolName !== 'Bash' && toolName !== 'PowerShell') return allow;
	const kind = classifyCommand(String(input.command ?? ''));
	switch (kind) {
		case 'ticket':
			return { allow: false, useTicket: false, reason: 'Blocked: only Dave’s “ship it” message makes or removes a ticket.' };
		case 'force':
			return { allow: false, useTicket: false, reason: 'Blocked by the ship-it catch: force-pushes and branch deletes are never allowed.' };
		case 'gated':
			return ticketOk ? { allow: true, useTicket: true, reason: '' } : { allow: false, useTicket: false, reason: NEEDS_TICKET };
		default:
			return allow;
	}
}

// ---- the ticket file ----------------------------------------------------------------

export const ticketPath = (projectDir: string) => resolve(projectDir, '.claude', TICKET_NAME);

export function writeTicket(projectDir: string, now = new Date()) {
	const path = ticketPath(projectDir);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, now.toISOString());
}

export function ticketIsFresh(projectDir: string, now = new Date()): boolean {
	const path = ticketPath(projectDir);
	if (!existsSync(path)) return false;
	const made = Date.parse(readFileSync(path, 'utf8').trim());
	return Number.isFinite(made) && now.getTime() - made >= 0 && now.getTime() - made < TICKET_HOURS * 3_600_000;
}

export const useTicket = (projectDir: string) => rmSync(ticketPath(projectDir), { force: true });

// ---- running as a hook -----------------------------------------------------------------

async function main(mode: string) {
	let raw = '';
	for await (const chunk of process.stdin) raw += chunk;
	const event = JSON.parse(raw || '{}') as { prompt?: string; tool_name?: string; tool_input?: Record<string, unknown>; cwd?: string };
	const projectDir = process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
	if (mode === 'prompt') {
		if (isShipIt(event.prompt ?? '')) writeTicket(projectDir);
		return; // never blocks a message
	}
	const d = decide(event.tool_name ?? '', event.tool_input ?? {}, ticketIsFresh(projectDir));
	if (!d.allow) {
		process.stderr.write(d.reason);
		process.exit(2); // exit code 2 = Claude Code blocks the call and shows Claude the reason
	}
	if (d.useTicket) useTicket(projectDir);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
	const mode = process.argv[2] ?? '';
	main(mode).catch((e) => {
		// A message from Dave is never blocked. For a command, if the catch itself breaks,
		// the command is blocked rather than let through.
		if (mode === 'prompt') return;
		process.stderr.write(`The ship-it catch failed (${e instanceof Error ? e.message : e}); blocking to be safe.`);
		process.exit(2);
	});
}
