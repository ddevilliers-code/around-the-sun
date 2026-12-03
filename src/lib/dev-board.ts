// The Dev board (batch K-0, Dave, 4 Dec 2026): the kinds of request and the statuses a card
// can have, with their plain-language labels. Shared by the screen and the server.
// A status is information only: it never approves anything. Approvals ("plan approved",
// "ship it") only ever come from Dave in the Claude app chat.

export const REQUEST_KINDS = ['later', 'build'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export const KIND_LABELS: Record<RequestKind, string> = { later: 'Add later', build: 'Build this' };

export const STATUSES = ['new', 'planned', 'building', 'testing', 'live', 'filed', 'parked'] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABELS: Record<Status, string> = {
	new: 'New',
	planned: 'Plan ready: approve it in the Claude app',
	building: 'Building',
	testing: 'Ready to try: reply “ship it” in the Claude app',
	live: 'Live',
	filed: 'On the do-later list',
	parked: 'Parked'
};

/** Where a card sits on the board. "Needs you" glows. */
export type Group = 'needs-you' | 'in-progress' | 'done' | 'parked';
export const GROUP_OF: Record<Status, Group> = {
	planned: 'needs-you',
	testing: 'needs-you',
	new: 'in-progress',
	building: 'in-progress',
	live: 'done',
	filed: 'done',
	parked: 'parked'
};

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
	created_at: string;
	updated_at: string;
}
