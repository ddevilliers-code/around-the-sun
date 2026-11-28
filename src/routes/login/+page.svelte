<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<main>
	<h1>Log in</h1>

	{#if form?.linkSent}
		<p>If that email has an account, a login link is on its way to <strong>{form.email}</strong>.</p>
		<p>Open the link on <strong>this device, in this browser</strong>. It works once and expires after a while.</p>
		<p><a href="/login">Use a different email</a></p>
	{:else}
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
	input, button { font: inherit; padding: 0.6rem 0.75rem; border-radius: 0.5rem; border: 1px solid #c9c2b6; }
	button { background: #1f2a44; color: #fbf8f3; border: none; cursor: pointer; }
	[role='alert'] { color: #9b2c2c; }
</style>
