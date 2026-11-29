<script lang="ts" module>
	export interface VoiceResult {
		items: { kind: string; title: string; status: string; id: string | null; question: string | null; flags: string[]; when: string | null }[];
		containedInstructions: boolean;
		costUsd: number;
		source: string;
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
	}
	let { ai, result }: Props = $props();

	let mode = $state<'voice' | 'paste'>('voice');
	let text = $state('');
	let busy = $state(false);
	let listening = $state(false);
	let canListen = $state(false);
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let recognition: any = null;

	onMount(() => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const w = window as any;
		const Rec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
		if (!Rec) return;
		canListen = true;
		recognition = new Rec();
		recognition.continuous = true;
		recognition.interimResults = false;
		recognition.lang = 'en-AU';
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		recognition.onresult = (e: any) => {
			for (let i = e.resultIndex; i < e.results.length; i++) {
				if (e.results[i].isFinal) text = `${text}${text && !text.endsWith(' ') ? ' ' : ''}${e.results[i][0].transcript.trim()}`;
			}
		};
		recognition.onend = () => (listening = false);
		recognition.onerror = () => (listening = false);
	});

	function toggleListening() {
		if (!recognition) return;
		if (listening) recognition.stop();
		else {
			recognition.start();
			listening = true;
		}
	}

	const submit: SubmitFunction = () => {
		busy = true;
		if (listening) recognition?.stop();
		return async ({ result: r, update }) => {
			await update({ reset: false });
			busy = false;
			if (r.type === 'success') text = '';
		};
	};

	const blockedAi = $derived(!ai.on || ai.percent >= 100);
	const added = $derived(result?.items.filter((i) => i.status === 'added') ?? []);
	const tasks = $derived(added.filter((i) => i.kind === 'task').length);
	const events = $derived(added.filter((i) => i.kind === 'event').length);
	const questions = $derived(result?.items.filter((i) => i.question) ?? []);
</script>

<section class="voice">
	<div class="tabs" role="tablist">
		<button type="button" role="tab" aria-selected={mode === 'voice'} class:on={mode === 'voice'} onclick={() => (mode = 'voice')}>🎤 Voice dump</button>
		<button type="button" role="tab" aria-selected={mode === 'paste'} class:on={mode === 'paste'} onclick={() => (mode = 'paste')}>📋 Paste in</button>
	</div>

	{#if !ai.on}
		<p class="small">AI is off until you set a monthly cap on the <a href="/safety">Safety</a> page.</p>
	{:else if ai.percent >= 100}
		<p class="small">AI paused: this month’s cap is used up. Back on {ai.resetsOn}. Everything else works as normal.</p>
	{:else if ai.percent >= 80}
		<p class="small quiet">AI budget {Math.floor(ai.percent)}% used this month.</p>
	{/if}

	<form method="POST" action="?/voiceDump" use:enhance={submit}>
		<input type="hidden" name="source" value={mode} />
		<textarea
			name="text"
			bind:value={text}
			rows="5"
			maxlength="8000"
			placeholder={mode === 'voice'
				? 'Talk or type freely: everything on your mind…'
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
			<button disabled={busy || blockedAi || !text.trim()}>{busy ? 'Sorting…' : 'Sort it out'}</button>
		</div>
	</form>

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
							<form method="POST" action="?/removeEvent" use:enhance>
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
	.voice { border: 1px solid #e4ddd1; border-radius: 0.75rem; padding: 0.75rem; margin-bottom: 1rem; }
	.tabs { display: flex; gap: 0.4rem; margin-bottom: 0.5rem; }
	.tabs button { flex: 1; background: none; color: #4a5468; border: 1px solid #c9c2b6; }
	.tabs button.on { background: #1f2a44; color: #fbf8f3; border-color: #1f2a44; }
	textarea { width: 100%; box-sizing: border-box; font: inherit; padding: 0.6rem; border-radius: 0.5rem; border: 1px solid #c9c2b6; resize: vertical; }
	.row { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-top: 0.5rem; flex-wrap: wrap; }
	button { font: inherit; padding: 0.5rem 0.9rem; border-radius: 0.5rem; border: none; background: #1f2a44; color: #fbf8f3; cursor: pointer; }
	button:disabled { opacity: 0.5; cursor: default; }
	button.plain { background: none; color: inherit; border: 1px solid #c9c2b6; }
	button.listening { border-color: #9b2c2c; color: #9b2c2c; }
	.small-btn { font-size: 0.8rem; padding: 0.2rem 0.5rem; }
	.small { font-size: 0.85rem; color: #4a5468; }
	.quiet { font-style: italic; }
	.result { margin-top: 0.75rem; background: #f6f3ed; border-radius: 0.5rem; padding: 0.6rem 0.75rem; font-size: 0.9rem; }
	.result ul { padding: 0; margin: 0.4rem 0 0; }
	.result li { list-style: none; display: flex; gap: 0.5rem; align-items: flex-start; padding: 0.25rem 0; }
	.result li > span:nth-child(2) { flex: 1; }
	.warn { color: #9b2c2c; font-weight: 600; }
	.flag { color: #8a6a12; }
	.q { color: #1f2a44; font-style: italic; }
</style>
