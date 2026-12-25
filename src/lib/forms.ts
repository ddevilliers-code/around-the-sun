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
	show(formElement, saidAfter(result));
}

function show(formElement: HTMLFormElement, said: { text: string; bad: boolean } | null) {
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

/**
 * The one-line "add" boxes you may use several times in a row (batch Z-2): Capture's, Today's, the
 * day planner's and the morning check-in's. The box clears as you press Enter and the cursor stays
 * in it, so the next thing can follow straight on. If the save doesn't work, your words go back in
 * the box and the screen stays as it is: a dropped connection never costs you what you typed.
 *
 * About the cursor: when a save works, the framework moves the cursor off the form, or to a box
 * marked `autofocus` if there is one. So the box carries that mark while it saves, and loses it
 * the moment you leave the box yourself: it never pulls you back.
 */
export const addLine =
	(o: { start?: (title: string) => void; end?: (title: string) => void; confirm?: boolean } = {}): SubmitFunction =>
	({ formData, formElement }) => {
		const title = String(formData.get('title') ?? '').trim();
		const box = formElement.querySelector<HTMLInputElement>('input[name="title"]');
		// The day planner's box is marked all the time (it opens with the cursor in it), so it is left alone.
		const mine = box && !box.autofocus ? box : null;
		const unmark = () => {
			if (mine) mine.autofocus = false;
		};
		if (mine) {
			mine.focus({ preventScroll: true });
			mine.autofocus = true;
			mine.addEventListener('blur', unmark, { once: true });
		}
		if (title) o.start?.(title);
		formElement.reset();
		return async ({ update, result }) => {
			try {
				if (result.type !== 'success' && box && !box.value) box.value = title;
				if (result.type === 'error') show(formElement, { text: `Couldn’t save “${title}”. Try again.`, bad: true });
				else await update({ reset: false });
				if (o.confirm) say(formElement, result);
			} finally {
				mine?.removeEventListener('blur', unmark);
				unmark();
				o.end?.(title);
			}
		};
	};

/** For "add" forms that clear after saving (like plain `use:enhance`), plus the same confirmation. */
export const addForm: SubmitFunction = ({ formElement }) => async ({ update, result }) => {
	await update();
	say(formElement, result);
};
