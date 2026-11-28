// Timer buttons post to /timer but stay on the screen they're on, then refresh it.
import { invalidateAll } from '$app/navigation';
import type { SubmitFunction } from '$app/forms';

export function timerSubmit(opts: { before?: () => void; after?: (result: { stoppedId?: string | null; ok: boolean }) => void } = {}): SubmitFunction {
	return () => {
		opts.before?.();
		return async ({ result }) => {
			const ok = result.type === 'success';
			const data = (result.type === 'success' || result.type === 'failure' ? result.data : undefined) as
				| { stoppedId?: string | null }
				| undefined;
			await invalidateAll();
			opts.after?.({ ok, stoppedId: data?.stoppedId ?? null });
		};
	};
}
