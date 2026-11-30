// The one-time sign-in check: Google must hand back exactly the random value we gave it.
import { timingSafeEqual } from 'node:crypto';

export function checkState(got: string | null, expected: string | undefined): boolean {
	if (!got || !expected || got.length !== expected.length || expected.length < 32) return false;
	return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}
