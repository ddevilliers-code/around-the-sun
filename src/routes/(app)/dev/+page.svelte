<script lang="ts">
	// The Dev tab (batch K-0, Dave, 4 Dec 2026). Ask for changes to the app; see how each
	// one is going. Claude updates the cards. Buttons here can never approve anything:
	// plans and "ship it" are only ever approved in the Claude app chat.
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Fold from '#lib/components/Fold.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import { keepForm } from '#lib/forms.ts';
	import { GROUP_OF, KIND_LABELS, MAX_REPORT, MAX_REQUEST, REQUEST_KINDS, STATUSES, STATUS_LABELS, type Card } from '#lib/dev-board.ts';

	let { data, form }: PageProps = $props();

	const cards = $derived(data.cards ?? []);
	const inGroup = (g: string) => cards.filter((c) => GROUP_OF[c.status] === g);
	const needsYou = $derived(inGroup('needs-you'));
	const inProgress = $derived(inGroup('in-progress'));
	const done = $derived(inGroup('done'));
	const parked = $derived(inGroup('parked'));

	const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
</script>

{#snippet card(c: Card, glow: boolean)}
	<article class:attention={glow}>
		<p class="text">{c.text}</p>
		<p class="meta">{KIND_LABELS[c.kind]} · <strong>{STATUS_LABELS[c.status]}</strong> · {when(c.updated_at)}</p>
		{#if c.report}<p class="report">{c.report}</p>{/if}
		{#if c.test_url}<p><a href={c.test_url} target="_blank" rel="noopener noreferrer">Open test version ↗</a></p>{/if}
		<details>
			<summary>Edit</summary>
			<form method="POST" action="?/update" use:enhance={keepForm} class="grid">
				<input type="hidden" name="id" value={c.id} />
				<label>Request <textarea name="text" rows="3" maxlength={MAX_REQUEST} required>{c.text}</textarea></label>
				<label>Kind
					<select name="kind" value={c.kind}>
						{#each REQUEST_KINDS as k (k)}<option value={k}>{KIND_LABELS[k]}</option>{/each}
					</select>
				</label>
				<label>Status
					<select name="status" value={c.status}>
						{#each STATUSES as s (s)}<option value={s}>{STATUS_LABELS[s]}</option>{/each}
					</select>
				</label>
				<label>Report <textarea name="report" rows="4" maxlength={MAX_REPORT}>{c.report}</textarea></label>
				<label>Test version link <input name="test_url" type="url" value={c.test_url} placeholder="https://….vercel.app" /></label>
				<div class="row"><button>Save card</button></div>
			</form>
			<form method="POST" action="?/remove" use:enhance class="row">
				<input type="hidden" name="id" value={c.id} />
				<button class="plain">Delete card</button>
			</form>
		</details>
	</article>
{/snippet}

<main>
	<h1>Dev</h1>
	<p class="small">Ask for changes to the app. Claude plans, builds and tests them, and keeps these cards up to date. <strong>Buttons here can’t approve anything:</strong> approve plans and say “ship it” in the Claude app.</p>

	<Notice {form} />

	<form method="POST" action="?/add" use:enhance class="new">
		<label for="new-request">New request</label>
		<textarea id="new-request" name="text" rows="3" maxlength={MAX_REQUEST} required placeholder="e.g. “Make the save button on Food bigger”"></textarea>
		<div class="row">
			<button name="kind" value="later" class="plain">Add to do-later</button>
			<button name="kind" value="build">Build this</button>
		</div>
	</form>

	{#if data.cards === null}
		<p class="warn">Couldn’t load the board just now. Nothing is lost; try again in a moment.</p>
	{:else}
		<section>
			<h2>Needs you</h2>
			{#each needsYou as c (c.id)}{@render card(c, true)}{:else}<p class="small">Nothing waiting for you.</p>{/each}
		</section>

		<section>
			<h2>In progress</h2>
			{#each inProgress as c (c.id)}{@render card(c, false)}{:else}<p class="small">Nothing in progress.</p>{/each}
		</section>

		<Fold key="dev-done" title="Done" note={done.length ? `// ${done.length}` : ''} open={false}>
			{#each done as c (c.id)}{@render card(c, false)}{:else}<p class="small">Nothing yet.</p>{/each}
		</Fold>

		<Fold key="dev-parked" title="Parked" note={parked.length ? `// ${parked.length}` : ''} open={false}>
			{#each parked as c (c.id)}{@render card(c, false)}{:else}<p class="small">Nothing parked.</p>{/each}
		</Fold>
	{/if}
</main>

<style>
	main { max-width: 40rem; margin: 2rem auto 4rem; padding: 0 1.5rem; font-family: var(--font-mono); }
	h1 { font-family: var(--font); }
	section { margin-top: 1.5rem; }
	article { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.75rem 1rem; margin-bottom: 0.75rem; background: var(--panel); }
	.text { margin: 0 0 0.35rem; white-space: pre-wrap; font-family: var(--font); }
	.meta { margin: 0 0 0.4rem; font-size: 0.8rem; color: var(--muted); }
	.meta strong { color: var(--text); font-weight: 500; }
	.report { margin: 0 0 0.5rem; padding: 0.5rem 0.7rem; border-left: 2px solid var(--line); font-size: 0.85rem; white-space: pre-wrap; }
	details summary { cursor: pointer; color: var(--muted); font-size: 0.8rem; min-height: 2rem; display: flex; align-items: center; }
	.new { display: grid; gap: 0.5rem; margin-top: 1rem; }
	.new label { font-size: 0.8rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.1em; }
	.grid { display: grid; gap: 0.6rem; margin: 0.5rem 0; }
	.grid label { display: grid; gap: 0.25rem; font-size: 0.8rem; color: var(--muted); }
	.row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	textarea, input, select { font: inherit; font-family: var(--font); padding: 0.5rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg); color: var(--text); box-sizing: border-box; width: 100%; }
	button { font: inherit; min-height: 2.75rem; padding: 0 0.9rem; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); border: none; cursor: pointer; }
	button.plain { background: none; color: var(--text); border: 1px solid var(--line); }
	.small { font-size: 0.85rem; color: var(--muted); }
	.warn { color: var(--danger); }
</style>
