// "Recently deleted" (batch L-2): the list, Restore, and the once-a-day removal for good.
// Row-level security: only your own rows. The database (0028) refuses to remove anything
// deleted 90 days ago or less, so a bug here can't remove something newer.
import type { SupabaseClient } from '@supabase/supabase-js';
import { purgeAllowed, purgeCutoff } from '../deleted.ts';
import { backupStatus } from './backup/status.ts';
import { isPaused, writeLog } from './safety/shared.ts';
import { undo } from './tasks.ts';
import { undoRemoveEvent } from './plan.ts';
import { UUID } from '../checks.ts';
import { no, type Result } from './result.ts';

export interface DeletedItem {
	kind: 'task' | 'event';
	id: string;
	title: string;
	deleted_at: string;
	/** For events: the day it was on. */
	day: string | null;
}

/** Your deleted tasks and events, newest first. null = couldn't read them. */
export async function loadDeleted(db: SupabaseClient): Promise<DeletedItem[] | null> {
	const [tasks, events] = await Promise.all([
		db.from('tasks').select('id, title, deleted_at').not('deleted_at', 'is', null).order('deleted_at', { ascending: false }).limit(300),
		db.from('events').select('id, title, day, deleted_at').not('deleted_at', 'is', null).order('deleted_at', { ascending: false }).limit(300)
	]);
	if (tasks.error || events.error) return null;
	return [
		...(tasks.data ?? []).map((t) => ({ kind: 'task' as const, id: t.id, title: t.title, deleted_at: t.deleted_at as string, day: null })),
		...(events.data ?? []).map((e) => ({ kind: 'event' as const, id: e.id, title: e.title, deleted_at: e.deleted_at as string, day: e.day }))
	].sort((a, b) => b.deleted_at.localeCompare(a.deleted_at));
}

/** Restore: the same "bring it back" as Undo. */
export async function restoreDeleted(db: SupabaseClient, f: FormData): Promise<Result> {
	const id = String(f.get('id') ?? '');
	const kind = f.get('kind');
	if (!UUID.test(id)) return no('Which item?');
	if (kind === 'task') return undo(db, 'delete', id);
	if (kind === 'event') return undoRemoveEvent(db, id);
	return no('Which item?');
}

/**
 * Once a day (called from Today): removes your own items deleted more than 90 days ago, for
 * good. Only after a checked backup in the last 2 days, never while paused, and logged first
 * (an unlogged action must not happen). Returns how many were removed. Never throws.
 */
export async function purgeOldDeleted(db: SupabaseClient, today: string, now = new Date()): Promise<number> {
	try {
		const [paused, backup, profile] = await Promise.all([isPaused(db), backupStatus(db, now.getTime()), db.from('profiles').select('purged_on').maybeSingle()]);
		if (profile.error) return 0;
		const allowed = purgeAllowed({ paused, lastOkBackup: backup.lastOk, purgedOn: profile.data?.purged_on ?? null, today, now });
		if (!allowed.ok) return 0;
		const cutoff = purgeCutoff(now);
		const [oldTasks, oldEvents] = await Promise.all([
			db.from('tasks').select('id').not('deleted_at', 'is', null).lt('deleted_at', cutoff),
			db.from('events').select('id').not('deleted_at', 'is', null).lt('deleted_at', cutoff)
		]);
		if (oldTasks.error || oldEvents.error) return 0;
		const taskIds = (oldTasks.data ?? []).map((t) => t.id);
		const eventIds = (oldEvents.data ?? []).map((e) => e.id);
		let removed = 0;
		if (taskIds.length || eventIds.length) {
			await writeLog(db, {
				agent: 'app',
				action: 'remove_old_deleted',
				result: 'done',
				detail: `Removing for good ${taskIds.length} task(s) and ${eventIds.length} event(s) deleted before ${cutoff.slice(0, 10)} (kept 90 days; last checked backup ${backup.lastOk?.slice(0, 16)} UTC).`
			});
			if (taskIds.length) {
				const r = await db.from('tasks').delete().in('id', taskIds).not('deleted_at', 'is', null).lt('deleted_at', cutoff).select('id');
				removed += r.data?.length ?? 0;
			}
			if (eventIds.length) {
				const r = await db.from('events').delete().in('id', eventIds).not('deleted_at', 'is', null).lt('deleted_at', cutoff).select('id');
				removed += r.data?.length ?? 0;
			}
		}
		await db.from('profiles').update({ purged_on: today }).not('id', 'is', null);
		return removed;
	} catch {
		return 0;
	}
}
