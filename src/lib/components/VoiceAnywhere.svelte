<script lang="ts" module>
	/** Which boxes get a 🎤: text and note boxes only. Never passwords, emails, numbers, dates. */
	export function wantsVoice(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
		if (!el) return false;
		const box = el as HTMLInputElement | HTMLTextAreaElement;
		if (box.readOnly || box.disabled || box.closest('[data-no-voice]')) return false;
		if (el instanceof HTMLTextAreaElement) return true;
		return el instanceof HTMLInputElement && ['text', 'search', 'url', ''].includes(el.getAttribute('type') ?? '');
	}
</script>

<script lang="ts">
	// Voice anywhere, part 1 (batch J-0): a small 🎤 beside whichever text box you're in.
	// Tap it, talk, tap again: your words go to the AI, which either tidies them for the box
	// ("tomatoes") or answers your question. The text goes into the box at the cursor; nothing
	// is saved until you press that box's own Save or Add. If the AI is paused or over the cap,
	// your words go in as said. Added once in the app layout, so every screen has it.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { makeListener, type Listener } from '#lib/speech.ts';

	let box = $state<HTMLInputElement | HTMLTextAreaElement | null>(null);
	let pos = $state({ top: 0, right: 0 });
	let listening = $state(false);
	let busy = $state(false);
	let heard = $state('');
	let note = $state<{ text: string; warn: boolean } | null>(null);
	let listener: Listener | null = null;
	// The box and cursor when listening started (focus may move while you talk).
	let target: HTMLInputElement | HTMLTextAreaElement | null = null;
	let sel = { start: 0, end: 0 };
	let noteTimer: ReturnType<typeof setTimeout> | null = null;
	let hideTimer: ReturnType<typeof setTimeout> | null = null;

	// Set for a moment when your finger lands on the 🎤, so nothing moves it under your finger.
	let pressing = false;
	let pressTimer: ReturnType<typeof setTimeout> | null = null;
	function press() {
		pressing = true;
		if (pressTimer) clearTimeout(pressTimer);
		pressTimer = setTimeout(() => {
			pressing = false;
			place();
		}, 700);
	}

	/** Room the drop-down arrow takes at the right end of a box with a list. */
	const ARROW_PX = 26;

	function place() {
		// While it listens or works, the 🎤 keeps the spot it had when you tapped it (batch L-1,
		// Dave: "if I click on it, it just bounces to the outside of the box"). On a phone the
		// keyboard closing and the page settling used to move it mid-tap.
		if (!box || listening || busy || pressing) return;
		const r = box.getBoundingClientRect();
		const size = 36;
		// Always inside the right end of the box (batch L-0): just outside it, the 🎤 covered the
		// next control at iPad width (the meal Save, a shift's "Ends", Invoices' unit). The box
		// gets room on the right while it has the 🎤 (data-mic, theme.css), so words don't run under it.
		// A box with a drop-down list (category boxes) shows an arrow at its right end on a PC: the
		// 🎤 sits just left of it, not on top of it (batch N-1, Dave).
		const arrow = box.hasAttribute('list') ? ARROW_PX : 0;
		const left = r.right - size - 2 - arrow;
		// Anchored on the right, so the note under the 🎤 opens leftwards with room to read.
		pos = { top: Math.max(4, r.top + Math.min(r.height, 44) / 2 - size / 2), right: Math.max(0, window.innerWidth - left - size) };
	}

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
		const { start, end } = sel;
		const before = el.value.slice(0, start);
		const spaced = before && !/\s$/.test(before) ? ` ${text}` : text;
		el.focus();
		el.setRangeText(spaced, start, end, 'end');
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
			place(); // catch up with the box now it may move again
		}
	}

	function toggle() {
		if (busy) return;
		if (listening) {
			listener?.stop();
			return;
		}
		if (!box) return;
		target = box;
		sel = { start: box.selectionStart ?? box.value.length, end: box.selectionEnd ?? box.value.length };
		heard = '';
		note = null;
		listening = listener?.start() ?? false;
	}

	// The box with the 🎤 keeps room on its right for it; taken off when the 🎤 moves on.
	$effect(() => {
		const el = box;
		if (!el) return;
		el.dataset.mic = '';
		// Batch L-1: some forms open up when you tap into them, so the box grows or moves after
		// it gets focus. Follow it (the 🎤 used to stay where the box had been, outside it).
		const follow = new ResizeObserver(() => place());
		follow.observe(el);
		follow.observe(document.body);
		const frame = requestAnimationFrame(() => place());
		return () => {
			follow.disconnect();
			cancelAnimationFrame(frame);
			delete el.dataset.mic;
		};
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

		const focusIn = (e: FocusEvent) => {
			if (hideTimer) clearTimeout(hideTimer);
			if (wantsVoice(e.target as Element)) {
				box = e.target as HTMLInputElement | HTMLTextAreaElement;
				place();
			} else if (!listening && !busy) box = null;
		};
		const focusOut = () => {
			// Hide a moment later unless focus came straight back (or you're talking).
			hideTimer = setTimeout(() => {
				if (!listening && !busy && !wantsVoice(document.activeElement)) box = null;
			}, 200);
		};
		const move = () => place();
		document.addEventListener('focusin', focusIn);
		document.addEventListener('focusout', focusOut);
		window.addEventListener('scroll', move, true);
		window.addEventListener('resize', move);
		// The phone keyboard opening or closing moves what you see without a window resize.
		window.visualViewport?.addEventListener('resize', move);
		return () => {
			window.visualViewport?.removeEventListener('resize', move);
			document.removeEventListener('focusin', focusIn);
			document.removeEventListener('focusout', focusOut);
			window.removeEventListener('scroll', move, true);
			window.removeEventListener('resize', move);
		};
	});
</script>

{#if box || note}
	<div class="voice-anywhere" style:top="{pos.top}px" style:right="{pos.right}px">
		{#if box}
			<!-- pointerdown is cancelled so the box keeps focus (and the phone keeps its keyboard). -->
			<button
				type="button"
				class="mic"
				class:on={listening}
				class:busy
				aria-label={listening ? 'Stop and fill in' : busy ? 'Working…' : 'Say it (voice to this box)'}
				title={listening ? 'Tap to stop' : 'Say it'}
				onpointerdown={(e) => {
					e.preventDefault();
					press();
				}}
				ontouchend={(e) => {
					// On a phone, handle the tap here and cancel the click that follows: the box keeps
					// focus, so the keyboard doesn't close and shift the page under the 🎤.
					e.preventDefault();
					toggle();
				}}
				onclick={toggle}>{busy ? '…' : listening ? '■' : '🎤'}</button>
		{/if}
		{#if listening && heard}
			<p class="bubble" aria-live="polite">{heard}</p>
		{:else if note}
			<p class="bubble" class:warn={note.warn} role="status">{note.text}</p>
		{/if}
	</div>
{/if}

<style>
	.voice-anywhere { position: fixed; z-index: 60; display: flex; flex-direction: column; align-items: flex-end; gap: 0.25rem; pointer-events: none; }
	.mic {
		pointer-events: auto; width: 36px; height: 36px; border-radius: var(--radius); border: 1px solid var(--line);
		background: var(--panel); color: var(--text); font-size: 1rem; cursor: pointer; display: grid; place-items: center; padding: 0;
	}
	.mic.on { border-color: var(--hot); color: var(--hot); box-shadow: 0 0 0 3px var(--danger-soft); }
	.mic.busy { opacity: 0.7; cursor: progress; }
	.bubble {
		pointer-events: none; margin: 0; max-width: min(18rem, 80vw); padding: 0.4rem 0.6rem; font-size: 0.8rem;
		background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); color: var(--muted);
	}
	.bubble.warn { border-color: var(--danger); color: var(--text); }
</style>
