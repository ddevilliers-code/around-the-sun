// Batch O-3: the line under the Capture box. Nothing is sorted without you: a dumped item
// with a full suggestion (category and rank) takes one tap; the rest need you to pick.
export interface CaptureSummary {
	total: number;
	/** Have a category and rank suggested: "Accept all" sorts them in one tap. */
	suggested: number;
	/** No full suggestion: you pick. */
	needYou: number;
	text: string;
}

export function captureSummary(unsorted: { ai_suggestion?: { category_id: string | null; rank: string | null } | null }[]): CaptureSummary {
	const suggested = unsorted.filter((t) => t.ai_suggestion?.category_id && t.ai_suggestion?.rank).length;
	const needYou = unsorted.length - suggested;
	const text = !unsorted.length
		? 'Nothing to sort. All clear.'
		: suggested && needYou
			? `${suggested} ready to accept, ${needYou} need${needYou === 1 ? 's' : ''} you.`
			: suggested
				? `${suggested} ready to accept in one tap.`
				: `${needYou} need${needYou === 1 ? 's' : ''} you.`;
	return { total: unsorted.length, suggested, needYou, text };
}
