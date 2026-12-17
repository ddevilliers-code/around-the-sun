<script lang="ts">
	// Batch O-1: the one "done / not done" button used everywhere (tasks, habits, sorting).
	// How it looks when done comes from the look's "Done mark" part (theme.css .mark):
	// Lit (filled and shining), Filled, or Tick. A real button either way, and screen
	// readers hear "pressed" / "not pressed", so it never depends on colour alone.
	import type { HTMLButtonAttributes } from 'svelte/elements';

	interface Props extends HTMLButtonAttributes {
		on: boolean;
		/** What a screen reader says, e.g. "Tick done: Call Mum". */
		label: string;
		/** Batch T-1: skipped on purpose. Its own colour and a dash, so it never relies on colour alone. */
		skipped?: boolean;
		/** The larger size (habit blocks). */
		big?: boolean;
	}
	let { on, label, big = false, skipped = false, ...rest }: Props = $props();
</script>

<button {...rest} class="mark hit" class:on class:skipped={skipped && !on} class:big aria-label={label} aria-pressed={on}>
	<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d={skipped && !on ? 'M6 12h12' : 'M5 12.5l4.5 4.5L19 7.5'} /></svg>
</button>
