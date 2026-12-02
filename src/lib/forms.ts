// Shared helpers for the screens' forms (clean-up pass 2, 3 Dec 2026: this was repeated
// in 7 files). Plain `use:enhance` clears the form after saving; use
// `use:enhance={keepForm}` to keep what's typed (editing something, ticking, nudging).
import type { SubmitFunction } from '$app/forms';

/** After saving, keep what's in the form instead of clearing it. */
export const keepForm: SubmitFunction = () => async ({ update }) => update({ reset: false });
