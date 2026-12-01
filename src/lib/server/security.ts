/**
 * Standard safety headers on every response (batch E-0, ADD-LATER 44). The content
 * security policy itself comes from SvelteKit's `csp` setting in vite.config.ts.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze({
	// Never shown inside another website (stops "clickjacking"; older browsers).
	'X-Frame-Options': 'DENY',
	// Other sites aren't told which page of the app you came from.
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	// Files are only treated as what they say they are.
	'X-Content-Type-Options': 'nosniff',
	// The microphone is allowed for the voice dump (the app only); camera and location are off.
	'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()'
});
