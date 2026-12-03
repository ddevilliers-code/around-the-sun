<script lang="ts">
	// The rank flag (batch A): tap to rank, no dropdown. Grey outline = no rank yet;
	// each tap fills it and moves on: red time-sensitive → yellow important →
	// green less important → red… A faint coloured outline is the AI's guess.
	import { enhance } from '$app/forms';
	import { nextRank, rankLabel } from '#lib/ranking.ts';

	interface Props {
		id: string;
		rank: string | null;
		/** The AI's guess, shown faintly until you tap. */
		guess?: string | null;
		title: string;
		/** Keeps the page's query when saving (e.g. "day=tomorrow&"). */
		query?: string;
		size?: number;
		/** Told about the new rank straight away (before the save finishes). */
		onrank?: (rank: string) => void;
		/** Told when the save has finished (worked or not). */
		onsaved?: () => void;
	}
	let { id, rank, guess = null, title, query = '', size = 16, onrank, onsaved }: Props = $props();

	let local = $state<string | null>(null);
	const shown = $derived(local ?? rank);
	const next = $derived(nextRank(shown));
	const tone = $derived(shown ?? guess ?? 'none');
	const label = $derived(
		shown ? `Rank: ${rankLabel(shown)}. Tap for ${rankLabel(next)}` : guess ? `No rank yet (AI guess: ${rankLabel(guess)}). Tap for ${rankLabel(next)}` : `No rank yet. Tap for ${rankLabel(next)}`
	);
</script>

<form
	method="POST"
	action="?{query}/update"
	use:enhance={() => {
		local = next;
		onrank?.(next);
		return async ({ update }) => {
			await update({ reset: false });
			local = null;
			onsaved?.();
		};
	}}
>
	<input type="hidden" name="id" value={id} />
	<input type="hidden" name="rank" value={next} />
	<button class="flag rank-{tone}" class:filled={!!shown} class:guess={!shown && !!guess} title={label} aria-label="{label}: {title}">
		<svg width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M4 22V4" fill="none" />
			<path d="M4 4h12l-2 4 2 4H4" fill={shown ? 'currentColor' : 'none'} />
		</svg>
	</button>
</form>

<style>
	form { display: contents; }
	.flag {
		display: grid; place-items: center; width: 1.6rem; height: 1.9rem; padding: 0;
		border: none; background: none; color: var(--muted); border-radius: var(--radius); cursor: pointer; flex: none;
	}
	.flag.guess { opacity: 0.55; }
	@media (max-width: 600px) { .flag { width: 2rem; height: 2rem; } }
	.flag:focus-visible { outline: 2px solid var(--accent); }
</style>
