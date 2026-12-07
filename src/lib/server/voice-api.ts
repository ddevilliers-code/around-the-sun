// The one door for voice anywhere (batch J-0), used by /api/voice. Logged-in people only,
// JSON only (a form or plain-text post from another site is refused, so no other site can
// make your app spend AI money), with length limits. Jobs:
//   fill   the 🎤 on a text box (tidy words or answer; nothing saved)
//   ask    the Ask panel (answers / things to do / app ideas / changes; nothing saved)
//   dump   put the ticked things to do in the Dump: re-checked here, then added only by the
//          dump agent through the safety gate (the same path as the voice dump)
//   ideas  save the ticked app ideas (your own click)
//   edit        batch L-2: the changes Ask heard, matched to your open tasks by "Change my
//               tasks" (G-0). Only suggestions come back; nothing changes.
//   applyEdits  apply only the changes you ticked (your tap is the OK), each through the
//               safety gate as the dump agent (no new permissions)
//   undoEdits   Undo all
import type { SupabaseClient } from '@supabase/supabase-js';
import { DAY_NAMES } from '../days.ts';
import { weekday } from '../recurrence.ts';
import { todayFor } from './tasks.ts';
import { loadCategories } from './task-actions.ts';
import { askAnything, fillField, readField, MAX_WORDS } from './ai/voice.ts';
import { validateSorted } from './ai/dump-sorter.ts';
import { applyEdits, applySuggestions, editsMessage, readEditUndo, readTickedEdits, undoEdits, undoMessage } from './ai/apply.ts';
import { suggestEdits } from './ai/task-editor.ts';
import { suggestLifeEdits } from './ai/life-editor.ts';
import { applyLife, lifeMessage, readLifeUndo, readTickedLife, undoLife } from './ai/life-apply.ts';
import { saveIdeas } from './app-ideas.ts';
import type { Sender } from './ai/claude.ts';

export type VoiceReply = { status: number; body: Record<string, unknown> };

const refuse = (status: number, message: string): VoiceReply => ({ status, body: { message } });

export async function voiceRequest(
	db: SupabaseClient,
	signedIn: boolean,
	contentType: string | null,
	rawBody: string,
	send?: Sender
): Promise<VoiceReply> {
	if (!signedIn) return refuse(401, 'Log in first.');
	if (!(contentType ?? '').toLowerCase().startsWith('application/json')) return refuse(415, 'Not allowed.');
	if (rawBody.length > 20_000) return refuse(413, 'That’s too long.');
	let body: Record<string, unknown>;
	try {
		const parsed = JSON.parse(rawBody);
		if (!parsed || typeof parsed !== 'object') throw new Error();
		body = parsed;
	} catch {
		return refuse(400, 'Not understood.');
	}
	const words = typeof body.words === 'string' ? body.words : '';
	if (words.length > MAX_WORDS) return refuse(413, `That’s too long for one go (up to ${MAX_WORDS} characters).`);
	const screen = typeof body.screen === 'string' ? body.screen.slice(0, 60) : '';

	switch (body.job) {
		case 'fill':
			return { status: 200, body: { ...(await fillField(db, words, readField(body.field), send)) } };
		case 'ask': {
			const [today, categories] = await Promise.all([todayFor(db), loadCategories(db)]);
			const r = await askAnything(
				db,
				{ words, screen, today, weekday: DAY_NAMES[weekday(today) - 1], categoryNames: categories.filter((c) => !c.hidden).map((c) => c.name) },
				send
			);
			if (!r.ok) return refuse(r.blocked ? 403 : 400, r.reason);
			return { status: 200, body: { ...r } };
		}
		case 'dump': {
			const categories = await loadCategories(db);
			const { items } = validateSorted({ items: body.todos }, categories.filter((c) => !c.hidden).map((c) => c.name));
			if (!items.length) return refuse(400, 'Nothing ticked, so nothing was added.');
			const added = await applySuggestions(db, items, 'voice');
			const n = added.filter((a) => a.status === 'added').length;
			return { status: 200, body: { message: n ? `Added ${n} to your Dump.` : 'Nothing could be added.', added } };
		}
		case 'edit': {
			// Tasks (L-2) and, from batch M-0, food, habits, the in-app calendar and invoices:
			// both asked at once; only suggestions come back.
			const changes = (Array.isArray(body.changes) ? body.changes : []).filter((c): c is string => typeof c === 'string').map((c) => c.trim().slice(0, 300)).filter(Boolean).slice(0, 20);
			if (!changes.length) return refuse(400, 'Nothing to change.');
			const [today, categories] = await Promise.all([todayFor(db), loadCategories(db)]);
			const text = changes.join('\n');
			const day = DAY_NAMES[weekday(today) - 1];
			const [r, l] = await Promise.all([
				suggestEdits(db, { text, today, weekday: day, categories: categories.filter((c) => !c.hidden).map((c) => ({ id: c.id, name: c.name })), feature: 'ask_change' }, send),
				body.tasksOnly === true ? null : suggestLifeEdits(db, { text, today, weekday: day }, send)
			]);
			// "You have no open tasks" isn't a problem when the change is about something else.
			const tasksOk = r.ok ? r : null;
			const lifeOk = l?.ok ? l : null;
			if (!tasksOk && !lifeOk) {
				const bad = !r.ok ? r : l && !l.ok ? l : null;
				return refuse(bad?.blocked ? 403 : 400, bad?.reason ?? 'Nothing to change.');
			}
			// New things it noticed are not added here: Ask's "Things to do" list covers those.
			return {
				status: 200,
				body: {
					edits: tasksOk?.edits ?? [],
					life: lifeOk?.changes ?? [],
					questions: [...(tasksOk?.questions ?? []), ...(lifeOk?.questions ?? [])],
					containedInstructions: !!(tasksOk?.containedInstructions || lifeOk?.containedInstructions),
					leftOut: tasksOk?.leftOut ?? 0
				}
			};
		}
		case 'applyEdits': {
			const ticked = readTickedEdits(body.edits);
			const tickedLife = readTickedLife(body.life);
			if (!ticked.length && !tickedLife.length) return refuse(400, 'Nothing ticked, so nothing changed.');
			const r = ticked.length ? await applyEdits(db, ticked) : null;
			const l = tickedLife.length ? await applyLife(db, tickedLife) : null;
			const message = [r ? editsMessage(r) : '', l ? lifeMessage(l) : ''].filter(Boolean).join(' ');
			return { status: 200, body: { message, changed: (r?.changed ?? 0) + (l?.changed ?? 0), undo: r?.undo ?? [], lifeUndo: l?.undo ?? [] } };
		}
		case 'undoEdits': {
			const r = await undoEdits(db, readEditUndo(body.undo));
			const l = await undoLife(db, readLifeUndo(body.lifeUndo));
			return { status: 200, body: { message: undoMessage({ undone: r.undone + l.undone, failed: r.failed + l.failed }) } };
		}
		case 'ideas': {
			const r = await saveIdeas(db, Array.isArray(body.ideas) ? body.ideas : [], screen);
			return { status: r.ok ? 200 : 400, body: { message: r.message } };
		}
		default:
			return refuse(400, 'Not understood.');
	}
}
