<script lang="ts">
	import { enhance } from '$app/forms';
	import { instant } from '#lib/optimistic.ts';
	import { fade } from 'svelte/transition';
	import Notice from '#lib/components/Notice.svelte';
	import { rankLabel } from '#lib/ranking.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Items leave the list straight away when moved or deleted.
	let gone = $state<Record<string, true>>({});
	const leave = (id: string) => instant(() => (gone[id] = true), () => delete gone[id]);
	const quiet = instant(() => {}, () => {});
	const left = $derived(data.leftovers.filter((t) => !gone[t.id]));
</script>

<main>
	<p><a href="/plan">← Plan</a></p>
	<h1>Nightly review</h1>
	<ol class="steps">
		<li class="now">Leftovers</li>
		<li>Plan tomorrow</li>
		<li>Load check</li>
		<li>Confirm</li>
	</ol>
	<Notice {form} />

	<section>
		<h2>1. Today’s leftovers</h2>
		{#if left.length === 0}
			<p>Nothing left over from today. 🎉</p>
		{:else}
			<p class="small">For each one: bump it up, reduce it, delete it, or move it straight to tomorrow. Anything you leave goes back to the Dump.</p>
			<ul>
				{#each left as t (t.id)}
					<li out:fade={{ duration: 200 }}>
						<div class="title">{t.title}</div>
						<div class="meta">{rankLabel(t.rank)}</div>
						<div class="btns">
							<form method="POST" action="?/shiftRank" use:enhance={quiet}>
								<input type="hidden" name="id" value={t.id} /><input type="hidden" name="direction" value="up" />
								<button class="plain">Bump up</button>
							</form>
							<form method="POST" action="?/shiftRank" use:enhance={quiet}>
								<input type="hidden" name="id" value={t.id} /><input type="hidden" name="direction" value="down" />
								<button class="plain">Reduce</button>
							</form>
							<form method="POST" action="?/planOn" use:enhance={leave(t.id)}>
								<input type="hidden" name="id" value={t.id} /><input type="hidden" name="day" value="tomorrow" />
								<button>Tomorrow</button>
							</form>
							<form method="POST" action="?/remove" use:enhance={leave(t.id)}>
								<input type="hidden" name="id" value={t.id} />
								<button class="plain danger">Delete</button>
							</form>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<a class="next" href="/plan?day=tomorrow">Next: plan tomorrow →</a>
	<p class="small">On the next screen, bump things across from the Dump, crown the frog, watch the load check, then press Confirm tomorrow.</p>
</main>

<style>
	main { max-width: 40rem; margin: 0 auto; padding: 0 1.5rem; }
	.steps { display: flex; gap: 0.75rem; padding: 0; list-style: none; font-size: 0.85rem; color: #4a5468; flex-wrap: wrap; }
	.steps li { border: none; padding: 0; }
	.steps li::before { content: '○ '; }
	.steps .now { color: #1f2a44; font-weight: 600; }
	.steps .now::before { content: '● '; }
	ul { padding: 0; margin: 0; }
	li { list-style: none; padding: 0.6rem 0; border-bottom: 1px solid #eee7dc; }
	.title { font-weight: 500; }
	.meta, .small { font-size: 0.85rem; color: #4a5468; }
	.btns { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.4rem; }
	button { font: inherit; font-size: 0.85rem; padding: 0.35rem 0.7rem; border-radius: 0.5rem; border: none; background: #1f2a44; color: #fbf8f3; cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid #c9c2b6; }
	button.danger { color: #9b2c2c; border-color: #e0b4b4; }
	.next { display: block; margin-top: 1.5rem; text-align: center; padding: 0.7rem; border-radius: 0.5rem; background: #2f6b3a; color: #fbf8f3; text-decoration: none; font-weight: 600; }
</style>
