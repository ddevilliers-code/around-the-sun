// Small checks used all over the app, kept in one place (clean-up, 2 Dec 2026).
// Shared by the screens and the server.

/** A database id (a "uuid", like 1b4e28ba-2fa1-41d2-883f-0016d3cca427). */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A date written the database's way: 2026-12-02. */
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A date written 2026-12-02 that is also a real day. */
export const isIsoDate = (s: string) => DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** Text from anywhere (a form, the AI), trimmed. Anything that isn't text becomes "". */
export const cleanText = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
