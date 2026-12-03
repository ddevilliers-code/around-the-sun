<script lang="ts">
	// When a page can't be shown (batch I-0): say what happened in plain words, in the
	// app's own look, with a way back. Nothing technical is shown.
	import { page } from '$app/state';

	const notFound = $derived(page.status === 404);
	const offline = $derived(typeof navigator !== 'undefined' && navigator.onLine === false);
</script>

<svelte:head><title>{notFound ? 'Not found' : 'Something went wrong'} · Around the Sun</title></svelte:head>

<main>
	<p class="code">{page.status}</p>
	<h1>{notFound ? 'That page isn’t here' : 'Something went wrong'}</h1>
	<p>
		{#if notFound}
			The link may be old, or the thing it pointed to was deleted.
		{:else if offline}
			You look to be offline. Your data is safe: try again once you’re connected.
		{:else}
			This page couldn’t load just now. Your data is safe: nothing was changed. Trying again usually fixes it.
		{/if}
	</p>
	{#if page.error?.message && notFound && page.error.message !== 'Not Found'}<p class="small">{page.error.message}</p>{/if}
	<div class="row">
		{#if !notFound}<button type="button" onclick={() => location.reload()}>Try again</button>{/if}
		<a class="btn" class:plain={!notFound} href="/today">Go to Today</a>
	</div>
</main>

<style>
	main { max-width: 32rem; margin: 4rem auto; padding: 0 1.5rem; }
	.code { font-family: var(--font-mono); font-size: 0.8rem; letter-spacing: 0.08em; color: var(--muted); margin: 0; }
	h1 { margin: 0.25rem 0 0.75rem; }
	p { color: var(--text); }
	.small { font-size: 0.85rem; color: var(--muted); }
	.row { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-top: 1.25rem; }
	button, .btn {
		display: inline-flex; align-items: center; min-height: 2.5rem; padding: 0 1rem; font: inherit; font-size: 0.95rem;
		border: 1px solid var(--accent); border-radius: var(--radius); background: var(--accent); color: var(--on-accent);
		text-decoration: none; cursor: pointer;
	}
	.btn.plain { background: none; color: var(--text); border-color: var(--line); }
</style>
