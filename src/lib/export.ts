// "Download my data" (batch L-1, wish list 55): one spreadsheet file (CSV) per area of
// the app, made from your own rows only. The list of areas is fixed here, so the address
// bar can't ask for any other table.
import { toCsv } from './invoices.ts';

export const EXPORT_AREAS = Object.freeze([
	{ area: 'tasks', label: 'Tasks', table: 'tasks', order: 'created_at' },
	{ area: 'habits', label: 'Habits', table: 'habits', order: 'created_at' },
	{ area: 'habit-ticks', label: 'Habit ticks', table: 'habit_ticks', order: 'day' },
	{ area: 'habit-skips', label: 'Habit skips', table: 'habit_skips', order: 'day' },
	{ area: 'goals', label: 'Goals', table: 'goals', order: 'created_at' },
	{ area: 'checkins', label: 'Check-ins', table: 'checkins', order: 'day' },
	{ area: 'meals', label: 'Meals', table: 'meals', order: 'day' },
	{ area: 'water', label: 'Water', table: 'water_days', order: 'day' },
	{ area: 'workouts', label: 'Workouts', table: 'workouts', order: 'day' },
	{ area: 'invoices', label: 'Invoices', table: 'invoices', order: 'issue_date' }
] as const);

export type ExportArea = (typeof EXPORT_AREAS)[number];

export const exportArea = (area: unknown): ExportArea | null => EXPORT_AREAS.find((a) => a.area === area) ?? null;

/** Columns left out of the file: the account id says nothing useful and is the same on every row. */
const HIDDEN = new Set(['user_id']);

const cell = (v: unknown): string | number | null => {
	if (v === null || v === undefined) return null;
	if (typeof v === 'number') return v;
	if (typeof v === 'boolean') return v ? 'yes' : 'no';
	if (typeof v === 'object') return JSON.stringify(v);
	return String(v);
};

/** Rows as CSV: a header line with every column seen, then one line per row. */
export function rowsToCsv(rows: Record<string, unknown>[]): string {
	const cols: string[] = [];
	for (const r of rows) for (const k of Object.keys(r)) if (!HIDDEN.has(k) && !cols.includes(k)) cols.push(k);
	if (!cols.length) return toCsv([['(nothing here yet)']]);
	return toCsv([cols, ...rows.map((r) => cols.map((c) => cell(r[c])))]);
}
