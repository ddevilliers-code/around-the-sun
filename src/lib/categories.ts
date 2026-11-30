// Category helpers for the pickers (batch A, SPEC v0.8). Plain code, no database.

export interface Category {
	id: string;
	name: string;
	hidden?: boolean;
}

/** Categories you can pick: hidden ones are left out, except one that's already chosen. */
export const pickable = <C extends Category>(list: C[], keep?: string | null): C[] =>
	list.filter((c) => !c.hidden || c.id === keep);

/**
 * The most-used categories, for the quick buttons: counted from the person's own tasks,
 * most used first (ties keep the usual list order), hidden ones and unused ones left out.
 */
export function favouriteCategories<C extends Category>(
	list: C[],
	used: { category_id: string | null }[],
	max = 6
): C[] {
	const count = new Map<string, number>();
	for (const t of used) if (t.category_id) count.set(t.category_id, (count.get(t.category_id) ?? 0) + 1);
	return list
		.map((c, i) => ({ c, i, n: count.get(c.id) ?? 0 }))
		.filter((x) => x.n > 0 && !x.c.hidden)
		.sort((a, b) => b.n - a.n || a.i - b.i)
		.slice(0, max)
		.map((x) => x.c);
}

/** Search box: matches anywhere in the name, ignoring case and "&"/"and". */
export function searchCategories<C extends Category>(list: C[], query: string): C[] {
	const norm = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/\s+/g, ' ').trim();
	const q = norm(query);
	return q ? list.filter((c) => norm(c.name).includes(q)) : list;
}
