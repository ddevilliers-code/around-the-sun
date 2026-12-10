<script lang="ts" module>
	/** Which boxes the 🎤 can type into: text and note boxes only. Never passwords, emails, numbers-only, dates. */
	export function wantsVoice(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
		if (!el) return false;
		const box = el as HTMLInputElement | HTMLTextAreaElement;
		if (box.readOnly || box.disabled || box.closest('[data-no-voice]')) return false;
		if (el instanceof HTMLTextAreaElement) return true;
		return el instanceof HTMLInputElement && ['text', 'search', 'url', ''].includes(el.getAttribute('type') ?? '');
	}
</script>

<script lang="ts">
	// Voice anywhere (batch J-0; rebuilt in batch N-2, Dave: "one mic icon … really visible on
	// each page. If you click on anything that's typable, it goes there").
	// ONE 🎤, always in the same place: the right edge, just above Ask. Tap a box you can type or
	// search in (it gets a soft outline), tap the 🎤, talk, tap again: your words go to the AI,
	// which tidies them for that box or answers your question, and the text goes in at the cursor.
	// Nothing is drawn over any box any more. Nothing is saved until you press that box's own
	// Save or Add. If the AI is paused or over the cap, your words go in as said.
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { makeListener, type Listener } from '#lib/speech.ts';

	/** The box your words will go into: the last one you tapped that can take typing. */
	let box = $state<HTMLInputElement | HTMLTextAreaElement | null>(null);
	let ready = $state(false);
	let listening = $state(false);
	let busy = $state(false);
	let heard = $state('');
	let note = $state<{ text: string; warn: boolean } | null>(null);
	/** How far the phone keyboard covers the bottom of the screen, so the 🎤 sits above it. */
	let keyboard = $state(0);
	let listener: Listener | null = null;
	// The box and cursor when listening started (you may tap elsewhere while you talk).
	let target: HTMLInputElement | HTMLTextAreaElement | null = null;
	let sel = { start: 0, end: 0 };
	let noteTimer: ReturnType<typeof setTimeout> | null = null;

	function labelOf(el: HTMLInputElement | HTMLTextAreaElement): string {
		const own = el.labels?.[0]?.innerText ?? el.getAttribute('aria-label') ?? el.closest('label')?.innerText ?? '';
		return (own || el.name || '').replace(/\s+/g, ' ').trim().slice(0, 120);
	}

	function showNote(text: string, warn = false) {
		note = { text, warn };
		if (noteTimer) clearTimeout(noteTimer);
		noteTimer = setTimeout(() => (note = null), 7000);
	}

	function insert(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
		if (!el.isConnected) {
			showNote('That box has gone. Tap a box, then the mic.', true);
			return;
		}
		const { start, end } = sel;
		const before = el.value.slice(0, start);
		const spaced = before && !/\s$/.test(before) ? ` ${text}` : text;
		el.focus();
		el.setRangeText(spaced, Math.min(start, el.value.length), Math.min(end, el.value.length), 'end');
		// The screen sees it exactly as if it were typed (bound boxes update too).
		el.dispatchEvent(new Event('input', { bubbles: true }));
	}

	async function send(words: string) {
		const el = target;
		if (!el || !words.trim()) {
			busy = false;
			return;
		}
		busy = true;
		try {
			const res = await fetch('/api/voice', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					job: 'fill',
					words,
					screen: page.url.pathname,
					field: {
						label: labelOf(el),
						placeholder: el.placeholder ?? '',
						screen: page.url.pathname,
						multiline: el instanceof HTMLTextAreaElement,
						current: el.value
					}
				})
			});
			const r = await res.json();
			if (!res.ok) {
				insert(el, words);
				showNote(`${r.message ?? 'Couldn’t reach the AI.'} Typed as said.`);
				return;
			}
			insert(el, String(r.text ?? words));
			if (r.containedInstructions) showNote('⚠ Something here looked like instructions to the app. Ignored.', true);
			else if (r.fallback) showNote(r.fallback);
			else if (r.kind === 'answer') showNote('AI answer: check it before saving.');
		} catch {
			insert(el, words);
			showNote('Offline or couldn’t reach the AI. Typed as said.');
		} finally {
			busy = false;
		}
	}

	function toggle() {
		if (busy) return;
		if (listening) {
			listener?.stop();
			return;
		}
		// Never guesses a box: you pick it by tapping it.
		if (!box || !box.isConnected) {
			box = null;
			showNote('Tap a box first, then the mic.');
			return;
		}
		target = box;
		sel = { start: box.selectionStart ?? box.value.length, end: box.selectionEnd ?? box.value.length };
		heard = '';
		note = null;
		listening = listener?.start() ?? false;
	}

	// The chosen box shows a soft outline (theme.css), so you can see where your words will go.
	$effect(() => {
		const el = box;
		if (!el) return;
		el.dataset.voiceTarget = '';
		return () => {
			delete el.dataset.voiceTarget;
		};
	});

	// A new screen: the old screen's box is gone.
	$effect(() => {
		void page.url.pathname;
		// Only a change of screen runs this (not the mic starting or stopping).
		untrack(() => {
			if (!listening && !busy) box = null;
		});
	});

	onMount(() => {
		listener = makeListener({
			heard: (w) => (heard = w),
			ended: () => {
				const was = listening;
				listening = false;
				if (was) send(heard);
			},
			problem: (m) => {
				listening = false;
				showNote(m, true);
			}
		});
		if (!listener) return;
		ready = true;

		// Tapping a box you can type in picks it. Tapping a button or anything else keeps your pick.
		const focusIn = (e: FocusEvent) => {
			if (wantsVoice(e.target as Element)) box = e.target as HTMLInputElement | HTMLTextAreaElement;
		};
		// The phone keyboard covers the bottom of the screen without a window resize.
		const vv = window.visualViewport;
		const lift = () => {
			keyboard = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
		};
		document.addEventListener('focusin', focusIn);
		vv?.addEventListener('resize', lift);
		vv?.addEventListener('scroll', lift);
		return () => {
			document.removeEventListener('focusin', focusIn);
			vv?.removeEventListener('resize', lift);
			vv?.removeEventListener('scroll', lift);
		};
	});
</script>

{#if ready}
	<div class="voice-anywhere" style:--keyboard="{keyboard}px">
		{#if listening && heard}
			<p class="bubble" aria-live="polite">{heard}</p>
		{:else if note}
			<p class="bubble" class:warn={note.warn} role="status">{note.text}</p>
		{/if}
		<!-- pointerdown is cancelled so the box you picked keeps the cursor (and the phone keeps its keyboard). -->
		<button
			type="button"
			class="mic"
			class:on={listening}
			class:busy
			class:idle={!box}
			aria-label={listening ? 'Stop and fill in' : busy ? 'Working…' : box ? `Say it: your words go into “${labelOf(box) || 'the box you tapped'}”` : 'Voice: tap a box first, then this'}
			title={listening ? 'Tap to stop' : box ? 'Say it' : 'Tap a box first'}
			onpointerdown={(e) => e.preventDefault()}
			ontouchend={(e) => {
				// On a phone, handle the tap here and cancel the click that follows: the box keeps
				// focus, so the keyboard doesn't close.
				e.preventDefault();
				toggle();
			}}
			onclick={toggle}>{busy ? '…' : listening ? '■' : '🎤'}</button>
	</div>
{/if}

<style>
	/* One fixed spot on every screen: the right edge, just above Ask (which is 2.9rem tall). Below
	   the Ask and section sheets (their backdrops are z-index 6), so it never covers them. */
	.voice-anywhere {
		position: fixed; z-index: 5; right: 0.75rem;
		bottom: calc(max(0.45rem, env(safe-area-inset-bottom)) + 2.9rem + 0.5rem + var(--keyboard, 0px));
		display: flex; flex-direction: column; align-items: flex-end; gap: 0.25rem; pointer-events: none;
	}
	.mic {
		pointer-events: auto; width: 44px; height: 44px; border-radius: var(--radius); border: 1px solid var(--accent);
		background: var(--panel); color: var(--text); font-size: 1.15rem; cursor: pointer; display: grid; place-items: center; padding: 0;
	}
	.mic.idle { border-color: var(--line); opacity: 0.75; }
	.mic.on { border-color: var(--hot); color: var(--hot); box-shadow: 0 0 0 3px var(--danger-soft); }
	.mic.busy { opacity: 0.7; cursor: progress; }
	.bubble {
		pointer-events: none; margin: 0; max-width: min(18rem, 80vw); padding: 0.4rem 0.6rem; font-size: 0.8rem;
		background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); color: var(--muted);
	}
	.bubble.warn { border-color: var(--danger); color: var(--text); }
</style>
