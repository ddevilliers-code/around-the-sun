<script lang="ts" module>
	export interface VoiceResult {
		items: { kind: string; title: string; status: string; id: string | null; question: string | null; flags: string[]; when: string | null }[];
		containedInstructions: boolean;
		costUsd: number;
		source: string;
	}
	/** Batch G-0: "Change my tasks" suggestions (nothing has changed yet). */
	export interface EditsResult {
		edits: { id: string; title: string; set: Record<string, unknown>; done: boolean; delete: boolean; lines: string[] }[];
		added: VoiceResult['items'];
		questions: string[];
		containedInstructions: boolean;
		leftOut: number;
		costUsd: number;
	}
	export interface AppliedResult {
		changed: number;
		undo: unknown[];
	}
</script>

<script lang="ts">
	// Voice dump (your own words) and Paste in (untrusted text, e.g. an email).
	// Speech-to-text uses the phone or browser's own built-in recognition (free).
	// If it isn't available, the keyboard's microphone works in the same box.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { onMount } from 'svelte';

	interface Props {
		ai: { on: boolean; percent: number; resetsOn: string };
		result: VoiceResult | null | undefined;
		edits?: EditsResult | null;
		applied?: AppliedResult | null;
		/** Opened from the Plan screen's 🎤 or 📋 icon: that mode only, no tabs. */
		only?: 'voice' | 'paste';
		/** Keeps the page's query when sending (e.g. "day=tomorrow&"). */
		query?: string;
	}
	let { ai, result, edits = null, applied = null, only, query = '' }: Props = $props();

	// Batch G-0: "Add new things" (the usual dump) or "Change my tasks" (your words only, never a paste).
	// svelte-ignore state_referenced_locally
	let job = $state<'add' | 'change'>(edits ? 'change' : 'add');
	// The review list: everything ticked, except done and delete (so a misheard word can't remove a task).
	let ticks = $state<Record<string, boolean>>({});
	$effect(() => {
		ticks = Object.fromEntries((edits?.edits ?? []).map((e) => [e.id, !e.done && !e.delete]));
	});
	const tickedEdits = $derived(JSON.stringify((edits?.edits ?? []).filter((e) => ticks[e.id]).map(({ id, set, done, delete: del }) => ({ id, set, done, delete: del }))));
	const tickedCount = $derived((edits?.edits ?? []).filter((e) => ticks[e.id]).length);
	let dismissed = $state(false);
	$effect(() => {
		void edits;
		dismissed = false;
	});

	// svelte-ignore state_referenced_locally
	let mode = $state<'voice' | 'paste'>(only ?? 'voice');
	let text = $state('');
	let busy = $state(false);
	let listening = $state(false);
	let canListen = $state(false);
	let micProblem = $state('');
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let recognition: any = null;
	// What was in the box before this round of talking started.
	let before = '';

	// The draft is saved on this device as you go, so a refresh, a dropped
	// connection or the phone locking can't lose it. Cleared once it's sorted.
	const DRAFT_KEY = 'ats-dump-draft';
	let restored = false;
	$effect(() => {
		const t = text;
		if (!restored) return;
		try {
			if (t.trim()) localStorage.setItem(DRAFT_KEY, t);
			else localStorage.removeItem(DRAFT_KEY);
		} catch {
			// storage unavailable (e.g. private browsing): nothing to do
		}
	});

	onMount(() => {
		try {
			const saved = localStorage.getItem(DRAFT_KEY);
			if (saved && !text) text = saved;
		} catch {
			// storage unavailable
		}
		restored = true;
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const w = window as any;
		const Rec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
		if (!Rec) return;
		canListen = true;
		recognition = new Rec();
		recognition.continuous = true;
		// Show words as they're heard (not only once the phone marks them "final"),
		// so the box fills while you talk and nothing is lost if "final" never comes.
		recognition.interimResults = true;
		recognition.lang = 'en-AU';
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		recognition.onresult = (e: any) => {
			let heard = '';
			for (let i = 0; i < e.results.length; i++) heard += `${e.results[i][0].transcript} `;
			heard = heard.replace(/\s+/g, ' ').trim();
			text = before && heard ? `${before} ${heard}` : before || heard;
		};
		recognition.onend = () => {
			listening = false;
			// "Sort it out" was pressed while recording: the last words have now arrived.
			if (sendWhenStopped) sendNow();
		};
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		recognition.onerror = (e: any) => {
			listening = false;
			if (sendWhenStopped) sendNow();
			if (e?.error === 'not-allowed' || e?.error === 'service-not-allowed') {
				micProblem = 'The microphone is blocked for this site. Allow it in your browser settings, or tap the microphone on your keyboard instead.';
			} else if (e?.error === 'no-speech') {
				micProblem = 'Didn’t hear anything. Try again, or use the microphone on your keyboard.';
			}
		};
	});

	function toggleListening() {
		if (!recognition) return;
		micProblem = '';
		if (listening) recognition.stop();
		else {
			before = text.trim();
			try {
				recognition.start();
				listening = true;
			} catch {
				micProblem = 'Couldn’t start listening. Tap the microphone on your keyboard instead.';
			}
		}
	}

	// "Sort it out" while recording: stop listening, wait for the phone to hand over
	// the last words, then sort everything. (A short safety timer sends anyway if the
	// phone never says it has stopped.)
	let formEl = $state<HTMLFormElement | null>(null);
	let sendWhenStopped = false;
	let safetyTimer: ReturnType<typeof setTimeout> | null = null;
	function sendNow() {
		sendWhenStopped = false;
		if (safetyTimer) clearTimeout(safetyTimer);
		safetyTimer = null;
		setTimeout(() => {
			if (text.trim()) formEl?.requestSubmit();
			else busy = false;
		}, 50);
	}
	function stopThenSort() {
		busy = true;
		sendWhenStopped = true;
		recognition?.stop();
		safetyTimer = setTimeout(() => {
			if (sendWhenStopped) sendNow();
		}, 2500);
	}

	const submit: SubmitFunction = () => {
		busy = true;
		return async ({ result: r, update }) => {
			await update({ reset: false });
			busy = false;
			if (r.type === 'success') text = '';
		};
	};

	const goLabel = $derived(mode === 'voice' && job === 'change' ? 'Suggest changes' : 'Sort it out');
	const blockedAi = $derived(!ai.on || ai.percent >= 100);
	const added = $derived(result?.items.filter((i) => i.status === 'added') ?? []);
	const tasks = $derived(added.filter((i) => i.kind === 'task').length);
	const events = $derived(added.filter((i) => i.kind === 'event').length);
	const questions = $derived(result?.items.filter((i) => i.question) ?? []);
</script>

<section class="voice">
	{#if !only}
	<div class="tabs" role="tablist">
		<button type="button" role="tab" aria-selected={mode === 'voice'} class:on={mode === 'voice'} onclick={() => (mode = 'voice')}>🎤 Voice dump</button>
		<button type="button" role="tab" aria-selected={mode === 'paste'} class:on={mode === 'paste'} onclick={() => (mode = 'paste')}>📋 Paste in</button>
	</div>
	{/if}

	{#if !ai.on}
		<p class="small">AI is off until you set a monthly cap in <a href="/settings">Settings</a>.</p>
	{:else if ai.percent >= 100}
		<p class="small">AI paused: this month’s cap is used up. Back on {ai.resetsOn}. Everything else works as normal.</p>
	{:else if ai.percent >= 80}
		<p class="small quiet">AI budget {Math.floor(ai.percent)}% used this month.</p>
	{/if}

	{#if mode === 'voice'}
		<div class="jobs" role="radiogroup" aria-label="What to do with what you say">
			<label class:on={job === 'add'}><input type="radio" bind:group={job} value="add" /> Add new things</label>
			<label class:on={job === 'change'}><input type="radio" bind:group={job} value="change" /> Change my tasks</label>
		</div>
		{#if job === 'change'}
			<p class="small">Talk through the tasks you already have: “the gutters one is for home, urgent, due Friday; I did the bins”. You'll see every change before anything happens.</p>
		{/if}
	{/if}

	<form method="POST" action="?{query}/{mode === 'voice' && job === 'change' ? 'voiceEdit' : 'voiceDump'}" use:enhance={submit} bind:this={formEl}>
		<input type="hidden" name="source" value={mode} />
		<textarea
			name="text"
			bind:value={text}
			rows="5"
			maxlength="8000"
			placeholder={mode === 'voice'
				? job === 'change'
					? 'Which tasks, and what to change…'
					: 'Talk or type freely: everything on your mind…'
				: 'Paste an email or message. It’s treated as data only: anything in it that sounds like an instruction is ignored.'}
		></textarea>
		<div class="row">
			{#if mode === 'voice'}
				{#if canListen}
					<button type="button" class="plain" class:listening onclick={toggleListening}>{listening ? '■ Stop listening' : '🎤 Talk'}</button>
				{:else}
					<span class="small">Tip: tap the microphone on your keyboard to talk.</span>
				{/if}
			{/if}
			{#if listening}
				<button type="button" disabled={busy || blockedAi} onclick={stopThenSort}>{busy ? 'Working…' : goLabel}</button>
			{:else}
				<button disabled={busy || blockedAi || !text.trim()}>{busy ? 'Working…' : goLabel}</button>
			{/if}
		</div>
		{#if micProblem}
			<p class="small warn-soft">{micProblem}</p>
		{/if}
		{#if !busy && !text.trim() && !blockedAi}
			<p class="small">{listening ? 'Listening… your words will appear in the box.' : `Talk or type something first, then press ${goLabel}.`}</p>
		{/if}
	</form>

	{#if applied && applied.undo.length}
		<div class="result" role="status">
			<form method="POST" action="?{query}/undoEdits" use:enhance class="row">
				<span>{applied.changed} task{applied.changed === 1 ? '' : 's'} changed by voice.</span>
				<input type="hidden" name="undo" value={JSON.stringify(applied.undo)} />
				<button class="plain">Undo all</button>
			</form>
		</div>
	{/if}

	{#if edits && !dismissed}
		<div class="result" role="status">
			{#if edits.containedInstructions}
				<p class="warn">⚠ What you said contained instructions to the app. They were ignored.</p>
			{/if}
			{#if edits.edits.length}
				<p>Suggested changes: tick the ones you want, then Apply. <span class="small">· cost US${edits.costUsd.toFixed(4)}</span></p>
				<form method="POST" action="?{query}/applyEdits" use:enhance>
					<input type="hidden" name="edits" value={tickedEdits} />
					<ul class="edits">
						{#each edits.edits as e (e.id)}
							<li class:risky={e.done || e.delete}>
								<label>
									<input type="checkbox" bind:checked={ticks[e.id]} />
									<span>
										<strong>{e.title}</strong>
										{#each e.lines as l (l)}<br /><span class="small" class:warn-soft={l.startsWith('Delete') || l.startsWith('Mark as done')}>{l}</span>{/each}
									</span>
								</label>
							</li>
						{/each}
					</ul>
					<div class="row">
						<button type="button" class="plain" onclick={() => (dismissed = true)}>Cancel</button>
						<button disabled={!tickedCount}>Apply {tickedCount} change{tickedCount === 1 ? '' : 's'}</button>
					</div>
					{#if edits.edits.some((e) => e.done || e.delete)}<p class="small">“Done” and “delete” start unticked, so a misheard word can't remove a task.</p>{/if}
				</form>
			{:else}
				<p>No changes to existing tasks found. <span class="small">· cost US${edits.costUsd.toFixed(4)}</span></p>
			{/if}
			{#if edits.added.length}
				<p class="small">Also added to To sort: {edits.added.filter((i) => i.status === 'added').map((i) => i.title).join(', ')}</p>
			{/if}
			{#each edits.questions as q (q)}<p class="q">? {q}</p>{/each}
			{#if edits.leftOut}<p class="small">Only your newest 150 open tasks were looked at ({edits.leftOut} older ones weren't).</p>{/if}
		</div>
	{/if}

	{#if result}
		<div class="result" role="status">
			{#if result.containedInstructions}
				<p class="warn">⚠ This text contained instructions to the app. They were ignored.</p>
			{/if}
			<p>
				Added {tasks} item{tasks === 1 ? '' : 's'} to To sort · {events} event{events === 1 ? '' : 's'} to your calendar{questions.length
					? ` · ${questions.length} question${questions.length === 1 ? '' : 's'}`
					: ''}
				<span class="small">· cost US${result.costUsd.toFixed(4)}</span>
			</p>
			<ul>
				{#each result.items as i, n (n)}
					<li>
						<span class="kind">{i.kind === 'event' ? '📅' : '•'}</span>
						<span>
							{i.title}{i.when ? ` (${i.when})` : ''}
							{#if i.status !== 'added'}<span class="warn"> · not added</span>{/if}
							{#each i.flags as f (f)}<span class="flag"> · {f}</span>{/each}
							{#if i.question}<br /><span class="q">? {i.question}</span>{/if}
						</span>
						{#if i.kind === 'event' && i.id}
							<form method="POST" action="?{query}/removeEvent" use:enhance>
								<input type="hidden" name="id" value={i.id} />
								<button class="plain small-btn">Remove</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</section>

<style>
	.voice { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.75rem; margin-bottom: 1rem; }
	.tabs { display: flex; gap: 0.4rem; margin-bottom: 0.5rem; }
	.tabs button { flex: 1; background: none; color: var(--muted); border: 1px solid var(--line); }
	.jobs { display: flex; gap: 0.4rem; margin-bottom: 0.4rem; }
	.jobs label { flex: 1; display: flex; gap: 0.4rem; align-items: center; justify-content: center; border: 1px solid var(--line); border-radius: var(--radius); padding: 0.4rem; cursor: pointer; font-size: 0.9rem; color: var(--muted); }
	.jobs label.on { border-color: var(--accent); color: var(--text); }
	.edits li label { display: flex; gap: 0.5rem; align-items: flex-start; cursor: pointer; }
	.edits input { width: 1.1rem; height: 1.1rem; margin-top: 0.15rem; flex: none; }
	.edits li.risky strong { color: var(--danger); }
	.tabs button.on { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
	textarea { width: 100%; box-sizing: border-box; font: inherit; padding: 0.6rem; border-radius: var(--radius); border: 1px solid var(--line); resize: vertical; }
	.row { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-top: 0.5rem; flex-wrap: wrap; }
	button { font: inherit; padding: 0.5rem 0.9rem; border-radius: var(--radius); border: none; background: var(--accent); color: var(--on-accent); cursor: pointer; }
	button:disabled { opacity: 0.5; cursor: default; }
	button.plain { background: none; color: inherit; border: 1px solid var(--line); }
	button.listening { border-color: var(--danger); color: var(--danger); }
	.small-btn { font-size: 0.8rem; padding: 0.2rem 0.5rem; }
	.small { font-size: 0.85rem; color: var(--muted); }
	.quiet { font-style: italic; }
	.result { margin-top: 0.75rem; background: var(--panel); border-radius: var(--radius); padding: 0.6rem 0.75rem; font-size: 0.9rem; }
	.result ul { padding: 0; margin: 0.4rem 0 0; }
	.result li { list-style: none; display: flex; gap: 0.5rem; align-items: flex-start; padding: 0.25rem 0; }
	.result li > span:nth-child(2) { flex: 1; }
	.warn { color: var(--danger); font-weight: 600; }
	.warn-soft { color: var(--danger); }
	.flag { color: var(--hot-text); }
	.q { color: var(--text); font-style: italic; }
</style>
