// Money's dashboard (batch X-1, 23 Dec 2026). Old links that named a tab (/money?tab=income)
// land on the screen that tab became. The loader and the form actions are shared by all of
// Money's screens. Nothing here moves money.
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { loadMoney } from '#lib/server/money/load.ts';
import { OLD_TAB_HOME } from '#lib/money-screens.ts';

export { moneyActions as actions } from '#lib/server/money/actions.ts';

/** BankSync allows 10 requests a minute, so reading 5 accounts takes about a minute and a half. */
export const config = { maxDuration: 150 };

export const load = ((e) => {
	const old = OLD_TAB_HOME[e.url.searchParams.get('tab') ?? ''];
	if (old && old !== '/money') redirect(307, old);
	return loadMoney(e);
}) satisfies PageServerLoad;
