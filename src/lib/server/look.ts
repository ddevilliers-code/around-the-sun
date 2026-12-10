// Batch O-1: the cookie that carries your look to the very first paint. Readable by the
// page (it only holds eight plain words, e.g. "green.forest.clean…"), kept for about a year.
export const LOOK_COOKIE = { path: '/', maxAge: 60 * 60 * 24 * 400, httpOnly: false, sameSite: 'lax' } as const;
