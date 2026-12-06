// Shared helpers for the screens' forms (clean-up pass 2, 3 Dec 2026: this was repeated
// in 7 files). Plain `use:enhance` clears the form after saving; use
// `use:enhance={keepForm}` to keep what's typed (editing something, ticking, nudging).
import type { ActionResult, SubmitFunction } from '$app/forms';

/** How long "Saved ✓" stays beside the button (batch L-0). */
export const SAID_FOR_MS = 4000;

/**
 * The words to show beside the button after a form is sent (batch L-0): the action's own
 * message, "Saved ✓" when it gave none, or nothing for a redirect or an error page.
 */
export function saidAfter(result: ActionResult): { text: string; bad: boolean } | null {
	if (result.type === 'success') {
		const m = (result.data as { message?: unknown } | undefined)?.message;
		if (typeof m !== 'string' || !m) return { text: 'Saved ✓', bad: false };
		return { text: m.includes('✓') ? m : `${m} ✓`, bad: false };
	}
	if (result.type === 'failure') {
		const m = (result.data as { message?: unknown } | undefined)?.message;
		return { text: typeof m === 'string' && m ? m : 'Couldn’t save that. Try again.', bad: true };
	}
	return null;
}

/** After saving, keep what's in the form instead of clearing it. */
export const keepForm: SubmitFunction = () => async ({ update }) => update({ reset: false });

/**
 * For forms with a Save button (batch L-0): like keepForm, and the result shows right
 * beside the button ("Saved ✓", or the problem). Messages at the top of a long page were
 * off screen, so saves looked like they did nothing. Shown by form[data-said]::after in theme.css.
 */
export const saveForm: SubmitFunction = ({ formElement }) => async ({ update, result }) => {
	await update({ reset: false });
	const said = saidAfter(result);
	if (!said || !formElement.isConnected) return;
	formElement.dataset.said = said.text;
	if (said.bad) formElement.dataset.saidBad = '';
	else delete formElement.dataset.saidBad;
	const mine = said.text;
	setTimeout(() => {
		if (formElement.dataset.said === mine) {
			delete formElement.dataset.said;
			delete formElement.dataset.saidBad;
		}
	}, SAID_FOR_MS);
};
