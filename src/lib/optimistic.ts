// Makes a form feel instant: change the screen straight away, save in the
// background, then refresh the data from the server. Either way the instant
// change is then dropped: on success the fresh data shows the same thing; on
// failure the screen goes back to how it was and the error message shows.
import type { SubmitFunction } from '$app/forms';

export function instant(apply: () => void, done: () => void, opts: { reset?: boolean } = {}): SubmitFunction {
	return () => {
		apply();
		return async ({ update }) => {
			try {
				await update({ reset: opts.reset ?? false });
			} finally {
				done();
			}
		};
	};
}
