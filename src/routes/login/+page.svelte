<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<main>
	{#if form?.linkSent}
		<h1>Check your email and click the link</h1>
		<p class="small">
			We've sent it to <strong>{form.email}</strong> if it has an account. Open it on
			<strong>this device, in this browser</strong>. It works once and expires after an hour.
		</p>
		<p><a href="/login">Use a different email</a></p>
	{:else}
		<h1>Log in</h1>
		{#if data.linkFailed}
			<p role="alert">That login link didn’t work. It may have expired, been used already, or been opened in a different browser. Ask for a new one below.</p>
		{/if}
		<form method="POST" action="?/sendLink">
			<label>
				Email
				<input name="email" type="email" autocomplete="email" value={form?.email ?? ''} required />
			</label>
			<button>Email me a login link</button>
		</form>
	{/if}

	{#if form?.error}<p role="alert">{form.error}</p>{/if}
</main>

<style>
	main { max-width: 24rem; margin: 4rem auto; padding: 0 1.5rem; }
	form { display: grid; gap: 1rem; }
	label { display: grid; gap: 0.35rem; }
	input, button { font: inherit; padding: 0.6rem 0.75rem; border-radius: var(--radius); border: 1px solid var(--line); }
	button { background: var(--accent); color: var(--on-accent); border: none; cursor: pointer; }
	[role='alert'] { color: var(--danger); }
	.small { font-size: 0.9rem; color: var(--muted); }
</style>
