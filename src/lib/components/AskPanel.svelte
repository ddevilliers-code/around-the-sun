<script lang="ts">
	// Ask, on every screen (batch J-0): say (or type) anything. The AI sorts it into answers,
	// things to do, app ideas and changes. NOTHING happens by itself:
	//   things to do  → added only when you press "Put in the Dump" (the dump agent, through
	//                   the safety gate, as with the voice dump)
	//   app ideas     → saved only when you press "Save ideas" (Settings → App ideas)
	//   changes       → batch L-2: tasks ("Change my tasks", G-0); batch M-0: also food,
	//                   habits and workouts, the in-app calendar and invoices (life-editor).
	//                   Only the ones you tick change, when you press Apply (each area's own
	//                   agent, through the safety gate), with Undo all.
	import { page } from '$app/state';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import { makeListener, type Listener } from '#lib/speech.ts';

	interface Todo {
		kind: string;
		title: string;
		day: string | null;
		starts: string | null;
		due_date: string | null;
		[k: string]: unknown;
	}
	interface Asked {
		answers: { question: string; answer: string }[];
		todos: Todo[];
		ideas: string[];
		changes: string[];
		containedInstructions: boolean;
	}

	let open = $state(false);
	let words = $state('');
	let busy = $state(false);
	let listening = $state(false);
	let message = $state('');
	let asked = $state<Asked | null>(null);
	let todoTicks = $state<boolean[]>([]);
	let ideaTicks = $state<boolean[]>([]);
	let copied = $state(-1);
	interface Edit {
		id: string;
		title: string;
		set: Record<string, unknown>;
		done: boolean;
		delete: boolean;
		lines: string[];
	}
	interface LifeChange {
		kind: string;
		id: string | null;
		title: string;
		lines: string[];
		params: Record<string, unknown>;
		unticked: boolean;
	}
	let edits = $state<{ edits: Edit[]; life: LifeChange[]; questions: string[]; containedInstructions: boolean } | null>(null);
	let editTicks = $state<boolean[]>([]);
	let lifeTicks = $state<boolean[]>([]);
	let undoList = $state<{ undo: unknown[]; lifeUndo: unknown[] } | null>(null);
	let listener: Listener | null = $state(null);
	let before = '';
	let askWhenStopped = false;

	onMount(() => {
		listener = makeListener({
			heard: (w) => (words = before && w ? `${before} ${w}` : before || w),
			ended: () => {
				listening = false;
				if (askWhenStopped) {
					askWhenStopped = false;
					ask();
				}
			},
			problem: (m) => {
				listening = false;
				message = m;
			}
		});
	});

	function toggleMic() {
		if (!listener) return;
		message = '';
		if (listening) listener.stop();
		else {
			before = words.trim();
			listening = listener.start();
		}
	}

	async function post(body: Record<string, unknown>) {
		const res = await fetch('/api/voice', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ ...body, screen: page.url.pathname })
		});
		const r = await res.json().catch(() => ({ message: 'Something went wrong. Try again.' }));
		return { ok: res.ok, r };
	}

	async function ask() {
		if (listening) {
			askWhenStopped = true;
			listener?.stop();
			return;
		}
		if (!words.trim() || busy) return;
		busy = true;
		message = '';
		try {
			const { ok, r } = await post({ job: 'ask', words });
			if (!ok) {
				message = r.message ?? 'Something went wrong. Try again.';
				return;
			}
			asked = r as Asked;
			edits = null;
			undoList = null;
			todoTicks = asked.todos.map(() => true);
			ideaTicks = asked.ideas.map(() => true);
			words = '';
			if (!asked.answers.length && !asked.todos.length && !asked.ideas.length && !asked.changes.length) message = 'Nothing to do with that one. Try saying it another way.';
		} catch {
			message = 'Offline or couldn’t reach the app. Your words are still in the box.';
		} finally {
			busy = false;
		}
	}

	async function putInDump() {
		if (!asked) return;
		const todos = asked.todos.filter((_, i) => todoTicks[i]);
		busy = true;
		const { r } = await post({ job: 'dump', todos }).finally(() => (busy = false));
		message = r.message ?? '';
		if (asked) asked = { ...asked, todos: [] };
	}

	async function saveIdeas() {
		if (!asked) return;
		const ideas = asked.ideas.filter((_, i) => ideaTicks[i]);
		busy = true;
		const { r } = await post({ job: 'ideas', ideas }).finally(() => (busy = false));
		message = r.message ?? '';
		if (asked) asked = { ...asked, ideas: [] };
	}

	async function findChanges() {
		if (!asked) return;
		busy = true;
		message = '';
		try {
			const { ok, r } = await post({ job: 'edit', changes: asked.changes });
			if (!ok) {
				message = r.message ?? 'Something went wrong. Try again.';
				return;
			}
			edits = { edits: r.edits ?? [], life: r.life ?? [], questions: r.questions ?? [], containedInstructions: !!r.containedInstructions };
			editTicks = edits.edits.map(() => true);
			lifeTicks = edits.life.map((c) => !c.unticked);
			if (!edits.edits.length && !edits.life.length && !edits.questions.length) message = 'Couldn’t match that to anything in the app. Nothing changed.';
		} catch {
			message = 'Offline or couldn’t reach the app. Nothing changed.';
		} finally {
			busy = false;
		}
	}

	async function applyChanges() {
		if (!edits) return;
		const ticked = edits.edits.filter((_, i) => editTicks[i]).map((e) => ({ id: e.id, set: e.set, done: e.done, delete: e.delete }));
		const life = edits.life.filter((_, i) => lifeTicks[i]).map((c) => ({ kind: c.kind, id: c.id, params: c.params }));
		busy = true;
		const { r } = await post({ job: 'applyEdits', edits: ticked, life }).finally(() => (busy = false));
		message = r.message ?? '';
		const undo = Array.isArray(r.undo) ? r.undo : [];
		const lifeUndo = Array.isArray(r.lifeUndo) ? r.lifeUndo : [];
		undoList = undo.length || lifeUndo.length ? { undo, lifeUndo } : null;
		edits = null;
		if (asked) asked = { ...asked, changes: [] };
		// Show the changed tasks on the screen behind (Plan, Today…).
		await invalidateAll();
	}

	async function undoAll() {
		if (!undoList) return;
		busy = true;
		const { r } = await post({ job: 'undoEdits', undo: undoList.undo, lifeUndo: undoList.lifeUndo }).finally(() => (busy = false));
		message = r.message ?? '';
		undoList = null;
		await invalidateAll();
	}

	async function copy(i: number, text: string) {
		try {
			await navigator.clipboard.writeText(text);
			copied = i;
		} catch {
			message = 'Couldn’t copy on this device. Select the text and copy it instead.';
		}
	}

	function close() {
		if (listening) listener?.stop();
		open = false;
	}

	const when = (t: Todo) => (t.kind === 'event' && t.day ? ` · ${t.day} ${t.starts ?? ''}` : t.due_date ? ` · due ${t.due_date}` : '');
	const todoCount = $derived(todoTicks.filter(Boolean).length);
	const ideaCount = $derived(ideaTicks.filter(Boolean).length);
	const editCount = $derived(editTicks.filter(Boolean).length + lifeTicks.filter(Boolean).length);
</script>

<button type="button" class="ask-button" aria-haspopup="dialog" aria-expanded={open} onclick={() => (open ? close() : (open = true))}>
	Ask
</button>

{#if open}
	<button type="button" class="backdrop" aria-label="Close Ask" onclick={close}></button>
	<div class="sheet" role="dialog" aria-label="Ask or tell the app" data-no-voice>
		<h2>Ask or tell</h2>
		<p class="hint">A question, things to remember, a change (“move the dentist to Friday”, “rice is low”, “I did gym yesterday”), or an idea for the app. Nothing changes until you press a button below.</p>
		<form
			onsubmit={(e) => {
				e.preventDefault();
				ask();
			}}>
			<textarea bind:value={words} rows="3" maxlength="2000" placeholder="e.g. “What tomato is best for sauce? Remind me to call Mum. Make the save button bigger.”"></textarea>
			<div class="row">
				{#if listener}
					<button type="button" class="mic" class:on={listening} onclick={toggleMic}>{listening ? '■ Stop' : '🎤 Talk'}</button>
				{/if}
				<button type="submit" class="go" disabled={busy || (!words.trim() && !listening)}>{busy ? 'Working…' : 'Ask'}</button>
			</div>
		</form>

		{#if message}<p class="message" role="status">{message}</p>{/if}
		{#if undoList}<button type="button" class="quiet undo" disabled={busy} onclick={undoAll}>Undo all</button>{/if}

		{#if asked}
			{#if asked.containedInstructions}
				<p class="warn">⚠ Part of that looked like instructions to the app to do something risky. It was ignored.</p>
			{/if}

			{#each asked.answers as a, i (i)}
				<section class="part">
					<h3>AI answer <span class="tag">check it</span></h3>
					{#if a.question}<p class="q">{a.question}</p>{/if}
					<p class="a">{a.answer}</p>
					<button type="button" class="small" onclick={() => copy(i, a.answer)}>{copied === i ? 'Copied' : 'Copy'}</button>
				</section>
			{/each}

			{#if asked.todos.length}
				<section class="part">
					<h3>Things to do</h3>
					{#each asked.todos as t, i (i)}
						<label class="tick"><input type="checkbox" bind:checked={todoTicks[i]} /> {t.title}<span class="when">{when(t)}</span></label>
					{/each}
					<button type="button" class="go" disabled={busy || !todoCount} onclick={putInDump}>Put {todoCount} in the Dump</button>
				</section>
			{/if}

			{#if asked.ideas.length}
				<section class="part">
					<h3>Ideas for the app</h3>
					{#each asked.ideas as idea, i (i)}
						<label class="tick"><input type="checkbox" bind:checked={ideaTicks[i]} /> {idea}</label>
					{/each}
					<button type="button" class="go" disabled={busy || !ideaCount} onclick={saveIdeas}>Save {ideaCount} {ideaCount === 1 ? 'idea' : 'ideas'}</button>
				</section>
			{/if}

			{#if asked.changes.length}
				<section class="part">
					<h3>Changes you asked for</h3>
					<ul>
						{#each asked.changes as c, i (i)}<li>{c}</li>{/each}
					</ul>
					{#if !edits}
						<p class="hint">Tasks, food, habits, workouts, your in-app calendar and invoices. Nothing changes until you tick and press Apply.</p>
						<button type="button" class="go" disabled={busy} onclick={findChanges}>{busy ? 'Working…' : 'Find these in the app'}</button>
					{:else}
						{#if edits.containedInstructions}<p class="warn">⚠ Part of that looked like instructions to the app to do something risky. It was ignored.</p>{/if}
						{#each edits.edits as e, i (e.id)}
							<label class="tick edit"><input type="checkbox" bind:checked={editTicks[i]} /> <span><strong>{e.title}</strong>{#each e.lines as l, n (n)}<span class="line">{l}</span>{/each}</span></label>
						{/each}
						{#each edits.life as c, i (i)}
							<label class="tick edit" class:danger={c.unticked}><input type="checkbox" bind:checked={lifeTicks[i]} /> <span><strong>{c.title}</strong>{#each c.lines as l, n (n)}<span class="line">{l}</span>{/each}</span></label>
						{/each}
						{#each edits.questions as q, n (n)}<p class="hint">❓ {q}</p>{/each}
						{#if edits.edits.length || edits.life.length}<button type="button" class="go" disabled={busy || !editCount} onclick={applyChanges}>Apply {editCount} change{editCount === 1 ? '' : 's'}</button>{/if}
					{/if}
				</section>
			{/if}
		{/if}

		<div class="row"><button type="button" class="quiet" onclick={close}>Close</button></div>
	</div>
{/if}

<style>
	.ask-button {
		/* Batch O-2: in the top bar, at the right. */
		position: fixed; z-index: 5; right: 0.75rem; top: calc(env(safe-area-inset-top) + 0.25rem);
		min-height: var(--ctl-lg); padding: 0 0.75rem; border: 1px solid var(--line); border-radius: var(--radius);
		background: var(--panel); color: var(--text); font: inherit; font-size: var(--t-small); font-weight: 600;
		letter-spacing: 0.06em; text-transform: uppercase; cursor: pointer;
	}
	.backdrop { position: fixed; inset: 0; z-index: 6; border: none; padding: 0; background: var(--backdrop, rgba(0, 0, 0, 0.45)); cursor: default; }
	.sheet {
		position: fixed; left: 50%; bottom: 0; z-index: 7; transform: translateX(-50%);
		width: min(30rem, 100%); max-height: 85vh; overflow-y: auto; box-sizing: border-box;
		padding: 1rem 1rem max(1rem, env(safe-area-inset-bottom));
		background: var(--bg); border: 1px solid var(--line); border-bottom: none; border-radius: var(--radius) var(--radius) 0 0;
	}
	h2 { margin: 0 0 0.25rem; font-size: var(--t-head); }
	h3 { margin: 0 0 0.4rem; font-size: var(--t-body); }
	.hint { margin: 0 0 0.6rem; font-size: var(--t-small); color: var(--muted); }
	textarea { width: 100%; box-sizing: border-box; font: inherit; padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel); color: var(--text); }
	.row { display: flex; gap: 0.6rem; margin-top: 0.6rem; }
	.row button, .part > button { min-height: var(--ctl-lg); font: inherit; border-radius: var(--radius); cursor: pointer; }
	.row button { flex: 1; }
	.go { border: none; background: var(--accent); color: var(--on-accent); font-weight: 600; padding: 0 0.9rem; }
	.go:disabled { opacity: 0.5; cursor: default; }
	.mic, .quiet, .small { background: none; border: 1px solid var(--line); color: var(--text); }
	.mic.on { border-color: var(--hot); color: var(--hot); }
	.small { min-height: 2rem !important; padding: 0 0.7rem; font-size: var(--t-small) !important; }
	.part { margin-top: 0.9rem; padding-top: 0.7rem; border-top: 1px solid var(--line); }
	.q { margin: 0 0 0.25rem; color: var(--muted); font-size: var(--t-body); }
	.a { margin: 0 0 0.5rem; white-space: pre-wrap; }
	.tag { font-weight: 400; font-size: var(--t-small); color: var(--muted); margin-left: 0.3rem; }
	.tick { display: flex; gap: 0.5rem; align-items: center; min-height: 2rem; margin-bottom: 0.25rem; }
	.when { color: var(--muted); font-size: var(--t-small); }
	.message { margin: 0.6rem 0 0; font-size: var(--t-body); }
	.warn { margin: 0.6rem 0 0; padding: 0.5rem; border: 1px solid var(--danger); border-radius: var(--radius); font-size: var(--t-body); }
	ul { margin: 0 0 0.4rem; padding-left: 1.2rem; }
	.tick.edit { align-items: flex-start; }
	.tick.edit input { margin-top: 0.25rem; }
	.line { display: block; font-size: var(--t-small); color: var(--muted); }
	.tick.danger .line, .tick.danger strong { color: var(--danger); }
	.undo { margin-top: 0.4rem; min-height: 2.75rem; padding: 0 0.9rem; font: inherit; border-radius: var(--radius); cursor: pointer; }
</style>
