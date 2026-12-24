// Money → Plan (batch X-1, 23 Dec 2026): what were the Budget and Bills tabs, as two tabs of one screen.
// The loader and the form actions are shared by all of Money's screens. Batch X-2: this screen
// also asks for the month's plan (every dollar gets a job, the three boxes, saving up).
import type { PageServerLoad } from './$types';
import { loadMoney } from '#lib/server/money/load.ts';

export { moneyActions as actions } from '#lib/server/money/actions.ts';

/** BankSync allows 10 requests a minute, so reading 5 accounts takes about a minute and a half. */
export const config = { maxDuration: 150 };

export const load = ((e) => loadMoney(e, { plan: true })) satisfies PageServerLoad;
