// The one answer shape for anything a person asks the app to do (save, tick, delete…):
// either ok, with a short message (and sometimes an Undo or the id of something new),
// or not ok, with a plain-language reason. Clean-up, 2 Dec 2026: this used to be
// copied into every file.

/** What an Undo button can put back. */
export type UndoKind = 'delete' | 'tick' | 'event' | 'reach' | 'letgo' | 'someday' | 'skip';
export type Undo = { kind: UndoKind; id: string };

export type Result = { ok: true; message: string; undo?: Undo; id?: string } | { ok: false; message: string };

export const ok = (message: string, undo?: Undo): Result => ({ ok: true, message, undo });
export const no = (message: string): Result => ({ ok: false, message });
