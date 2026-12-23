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

/**
 * For forms with a Save button (batch L-0): like keepForm, and the result shows right
 * beside the button ("Saved ✓", or the problem). Messages at the top of a long page were
 * off screen, so saves looked like they did nothing. Shown by form[data-said]::after in theme.css.
 */
let lastSaid = 0;
/** When a form last showed its own "Saved ✓" beside its button (so the top-of-screen note doesn't repeat it). */
export const lastSaidAt = () => lastSaid;

function say(formElement: HTMLFormElement, result: ActionResult) {
	const said = saidAfter(result);
	if (!said || !formElement.isConnected) return;
	lastSaid = Date.now();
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
}

export const saveForm: SubmitFunction = ({ formElement }) => async ({ update, result }) => {
	await update({ reset: false });
	say(formElement, result);
};

/**
 * After saving, keep what's in the form AND say it worked (batch N-1, Dave: "I click save and
 * there's never a confirmation"). Same as saveForm: every form that keeps its text confirms.
 */
export const keepForm: SubmitFunction = saveForm;

/**
 * keepForm, and then the result is handed back (batch X-1). For a form that goes away when it
 * works (a suggestion you answered): the words beside a button that is no longer there are never
 * seen, and the note at the top of a long screen is off the phone's screen. So the screen keeps
 * the answer itself, somewhere that stays (see CashForms.svelte).
 */
export const keepFormThen = (after: (said: { text: string; bad: boolean } | null) => void): SubmitFunction =>
	({ formElement }) => async ({ update, result }) => {
		await update({ reset: false });
		say(formElement, result);
		after(saidAfter(result));
	};

/** For "add" forms that clear after saving (like plain `use:enhance`), plus the same confirmation. */
export const addForm: SubmitFunction = ({ formElement }) => async ({ update, result }) => {
	await update();
	say(formElement, result);
};
