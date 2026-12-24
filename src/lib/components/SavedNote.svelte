<script lang="ts">
	// "Saved ✓" for every save (batch N-1, Dave: "I click save and there's never a confirmation").
	// Most forms say it beside their own button (forms.ts). This covers the rest: forms that close
	// when they save, and ones with their own handling. A brief quiet line at the top of the
	// screen; never a push alert. It shows the action's own words, or "Saved ✓" when it gave none.
	import { page } from '$app/state';
	import { lastSaidAt } from '#lib/forms.ts';

	const SHOWN_MS = 3000;
	let note = $state<{ text: string; bad: boolean } | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		const f = page.form as { message?: unknown } | null | undefined;
		const status = page.status;
		if (f === null || f === undefined || typeof f !== 'object') return;
		const m = typeof f.message === 'string' ? f.message : '';
		const bad = status >= 400;
		// Wait a moment: if the form says it beside its own button, that's enough.
		const asked = Date.now();
		const wait = setTimeout(() => {
			if (lastSaidAt() >= asked - 50) return;
			note = { text: m ? (bad || m.includes('✓') ? m : `${m} ✓`) : bad ? 'Couldn’t save that. Try again.' : 'Saved ✓', bad };
			if (timer) clearTimeout(timer);
			timer = setTimeout(() => (note = null), SHOWN_MS);
		}, 120);
		return () => clearTimeout(wait);
	});
</script>

{#if note}
	<p class="saved-note" class:bad={note.bad} role="status">{note.text}</p>
{/if}

<style>
	.saved-note {
		position: fixed; z-index: 70; left: 50%; transform: translateX(-50%);
		top: max(0.5rem, env(safe-area-inset-top)); margin: 0; max-width: min(28rem, 90vw);
		padding: 0.4rem 0.8rem; font-size: var(--t-body); background: var(--panel); color: var(--text);
		border: 1px solid var(--accent); border-radius: var(--radius); pointer-events: none;
	}
	.saved-note.bad { border-color: var(--danger); }
</style>
