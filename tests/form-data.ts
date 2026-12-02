// Builds a form submission the way a browser sends one, for testing server code.
// A list value becomes several fields with the same name (like the invoice lines).
export const form = (fields: Record<string, string | string[]>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
	return f;
};
