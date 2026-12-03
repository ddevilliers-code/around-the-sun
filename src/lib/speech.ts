// Speech-to-text with the phone or browser's own built-in recognition (free, nothing to
// install, en-AU). Shared by the voice dump, the 🎤 on every text box and the Ask panel
// (batch J-0). If the browser has none, `makeListener` returns null and the keyboard's own
// microphone still works in any box.

export interface Listener {
	/** Starts listening. Returns false if it couldn't start. */
	start(): boolean;
	stop(): void;
}

export interface ListenerEvents {
	/** Everything heard so far in this round (words show as they're heard). */
	heard(words: string): void;
	/** Listening has stopped and the last words have arrived. */
	ended(): void;
	/** A plain-words problem (microphone blocked, nothing heard). */
	problem(message: string): void;
}

export const MIC_BLOCKED = 'The microphone is blocked for this site. Allow it in your browser settings, or tap the microphone on your keyboard instead.';
export const NOTHING_HEARD = 'Didn’t hear anything. Try again, or use the microphone on your keyboard.';
export const COULD_NOT_START = 'Couldn’t start listening. Tap the microphone on your keyboard instead.';

/** True when this browser has built-in speech recognition. */
export function canListen(): boolean {
	if (typeof window === 'undefined') return false;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const w = window as any;
	return !!(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

export function makeListener(on: ListenerEvents): Listener | null {
	if (!canListen()) return null;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const w = window as any;
	const Rec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
	const rec = new Rec();
	rec.continuous = true;
	// Show words as they're heard (not only once the phone marks them "final"),
	// so nothing is lost if "final" never comes.
	rec.interimResults = true;
	rec.lang = 'en-AU';
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	rec.onresult = (e: any) => {
		let heard = '';
		for (let i = 0; i < e.results.length; i++) heard += `${e.results[i][0].transcript} `;
		on.heard(heard.replace(/\s+/g, ' ').trim());
	};
	rec.onend = () => on.ended();
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	rec.onerror = (e: any) => {
		if (e?.error === 'not-allowed' || e?.error === 'service-not-allowed') on.problem(MIC_BLOCKED);
		else if (e?.error === 'no-speech') on.problem(NOTHING_HEARD);
	};
	return {
		start() {
			try {
				rec.start();
				return true;
			} catch {
				on.problem(COULD_NOT_START);
				return false;
			}
		},
		stop() {
			rec.stop();
		}
	};
}
