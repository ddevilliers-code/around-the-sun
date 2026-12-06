// The Dev board (batch K-0, Dave, 4 Dec 2026): the kinds of request and the statuses a card
// can have, with their plain-language labels. Shared by the screen and the server.
// A status is information only: it never approves anything. Approvals ("plan approved",
// "ship it") only ever come from Dave in the Claude app chat.

export const REQUEST_KINDS = ['later', 'build'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export const KIND_LABELS: Record<RequestKind, string> = { later: 'Add later', build: 'Build this' };

export const STATUSES = ['new', 'queued', 'planned', 'building', 'testing', 'live', 'filed', 'parked'] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABELS: Record<Status, string> = {
	new: 'New',
	queued: 'Queued for Claude: say “check the board” in the Claude app',
	planned: 'Plan ready: approve it in the Claude app',
	building: 'Building',
	testing: 'Ready to try: reply “ship it” in the Claude app',
	live: 'Live',
	filed: 'On the do-later list',
	parked: 'Parked'
};

/** Short labels for a card's heading row. */
export const STATUS_SHORT: Record<Status, string> = {
	new: 'New',
	queued: 'Queued',
	planned: 'Plan ready',
	building: 'Building',
	testing: 'Ready to try',
	live: 'Live',
	filed: 'Do-later list',
	parked: 'Parked'
};

/** Where a card sits on the board (Dave, 6 Dec 2026): Planned, In progress, Done, Parked. */
export type Group = 'planned' | 'in-progress' | 'done' | 'parked';
export const GROUP_OF: Record<Status, Group> = {
	new: 'planned',
	queued: 'planned',
	planned: 'planned',
	filed: 'planned',
	building: 'in-progress',
	testing: 'in-progress',
	live: 'done',
	parked: 'parked'
};

/** Statuses where Dave has to reply in the Claude app chat: these glow. */
export const NEEDS_DAVE: readonly Status[] = ['planned', 'testing'];

/** Cards that can still be queued for Claude with the Build button. */
export const CAN_QUEUE: readonly Status[] = ['new', 'filed', 'parked'];

/** The most cards one "Build these together" can queue. */
export const MAX_BATCH = 50;
export const MAX_BATCH_NAME = 60;

/** A card's heading: your words up to the first ": " or line break, cut to about 70 characters. */
export function subjectOf(text: string): string {
	const first = text.split(/\r?\n/)[0];
	const colon = first.search(/:\s/);
	const head = (colon > 3 && colon <= 90 ? first.slice(0, colon) : first).trim();
	return head.length > 70 ? `${head.slice(0, 68).trimEnd()}…` : head;
}

export const MAX_REQUEST = 2000;
export const MAX_REPORT = 4000;

/** A test-version link: empty, or a private Vercel address (https://….vercel.app/…). */
export const TEST_URL = /^https:\/\/[a-z0-9-]+\.vercel\.app(\/\S*)?$/;

export const isKind = (v: unknown): v is RequestKind => (REQUEST_KINDS as readonly unknown[]).includes(v);
export const isStatus = (v: unknown): v is Status => (STATUSES as readonly unknown[]).includes(v);

/** One card on the board. */
export interface Card {
	id: string;
	text: string;
	screen: string;
	kind: RequestKind;
	status: Status;
	report: string;
	test_url: string;
	batch: string;
	created_at: string;
	updated_at: string;
}
