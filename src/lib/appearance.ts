// The look setting (Dave, 30 Nov 2026): four plain choices, no "follow my phone".
// Plain code: turns one choice into the saved style (look) and colours (theme).

export const APPEARANCES = [
	{ value: 'clean-dark', look: 'clean', theme: 'dark', label: 'Clean dark' },
	{ value: 'clean-light', look: 'clean', theme: 'light', label: 'Clean light' },
	{ value: 'sci-fi-dark', look: 'sci-fi', theme: 'dark', label: 'Sci-fi dark' },
	{ value: 'sci-fi-light', look: 'sci-fi', theme: 'light', label: 'Sci-fi light' }
] as const;
export type Appearance = (typeof APPEARANCES)[number];

export const parseAppearance = (v: unknown): Appearance | null => APPEARANCES.find((a) => a.value === v) ?? null;

/** Which of the four is showing. An old "follow my phone" setting shows as dark. */
export function currentAppearance(look: string | null | undefined, theme: string | null | undefined): Appearance {
	const l = look === 'clean' ? 'clean' : 'sci-fi';
	const t = theme === 'light' ? 'light' : 'dark';
	return APPEARANCES.find((a) => a.look === l && a.theme === t)!;
}
