// Model prices, with their source and date (CLAUDE.md §8: figures show their source).
// Source: Anthropic's model price list as cached on 3 Nov 2026 (US dollars per
// million tokens, for prompts up to 100K tokens). Check monthly with the cost review.

export const AI_MODEL = 'claude-haiku-5-5';

export const PRICES: Record<string, { inputPerMTok: number; outputPerMTok: number }> = {
	'claude-haiku-5-5': { inputPerMTok: 0.1, outputPerMTok: 0.5 }
};

export const PRICE_SOURCE = 'Anthropic price list, 3 Nov 2026';

/** Cost in US dollars of a call, from the tokens it used. */
export function costUsd(model: string, inputTokens: number, outputTokens: number): number {
	const p = PRICES[model];
	if (!p) throw new Error(`No price for ${model}: add it to pricing.ts before using it.`);
	return (inputTokens * p.inputPerMTok + outputTokens * p.outputPerMTok) / 1_000_000;
}

/**
 * The most a call could cost: its input (estimated generously from its length)
 * plus the full output allowance. Used to refuse calls that might go over the cap.
 */
export function worstCaseUsd(model: string, inputChars: number, maxOutputTokens: number): number {
	const inputTokensGuess = Math.ceil(inputChars / 2) + 200; // generous: real text is ~4 characters per token
	return costUsd(model, inputTokensGuess, maxOutputTokens);
}
