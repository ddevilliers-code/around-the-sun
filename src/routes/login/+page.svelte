<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form: reply }: PageProps = $props();
	// Every reply is one of these fields or another; read them all the same way.
	type Reply = { email?: string; error?: string; locked?: boolean; pasteError?: string; linkSent?: boolean } | null | undefined;
	const form = $derived(reply as Reply);
	const email = $derived(form?.email ?? data.email);
	// Locked (3 wrong PINs) or no PIN on this server: the email link and paste box come first.
	const locked = $derived(!!(form?.locked ?? data.locked));
	const linkFirst = $derived(!data.pinOn || locked);
</script>

{#snippet linkForm()}
	<form method="POST" action="?/sendLink">
		<label>
			Email
			<input name="email" type="email" autocomplete="email" value={email} required />
		</label>
		<button>Email me a login link</button>
	</form>
{/snippet}

{#snippet pasteForm()}
	<form method="POST" action="?/paste" class="paste">
		<label>
			Paste your login link
			<textarea name="link" rows="3" required placeholder="https://…" autocomplete="off" spellcheck="false"></textarea>
		</label>
		<p class="small">On a phone the link in the email opens your browser, not this app. Instead: ask for the link from this app, then in the email press and hold the link, tap Copy, and paste it here.</p>
		<button>Log in with this link</button>
	</form>
	{#if form?.pasteError}<p role="alert">{form.pasteError}</p>{/if}
{/snippet}

<main>
	{#if form?.linkSent}
		<h1>Check your email</h1>
		<p class="small">
			We've sent a link to <strong>{form.email}</strong> if it has an account. It works once and expires after an hour.
		</p>
		<p class="small"><strong>Using the app from your home screen?</strong> Don’t tap the link: press and hold it, tap Copy, and paste it here.</p>
		{@render pasteForm()}
		<p><a href="/login">Back</a></p>
	{:else}
		<h1>Log in</h1>
		{#if data.linkFailed}
			<p role="alert">That login link didn’t work. It may have expired, been used already, or been opened in a different browser or app. Ask for a new one below, or paste it in.</p>
		{/if}

		{#if locked}
			<p role="alert">Your PIN is locked after 3 wrong tries. Log in with an email link to unlock it.</p>
		{/if}

		{#if linkFirst}
			{@render linkForm()}
			<details open={locked || !!form?.pasteError}>
				<summary>Got a link already? Paste it</summary>
				{@render pasteForm()}
			</details>
		{:else}
			<form method="POST" action="?/pin">
				<label>
					Email
					<input name="email" type="email" autocomplete="email" value={email} required />
				</label>
				<label>
					PIN
					<input class="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{'{'}4{'}'}" minlength="4" maxlength="4" autocomplete="off" required aria-describedby="pin-help" />
				</label>
				<button>Log in</button>
			</form>
			<p class="small" id="pin-help">Your 4-digit PIN from Settings → Account. 3 wrong tries lock it until you log in with an email link.</p>
			{#if form?.error && !locked}<p role="alert">{form.error}</p>{/if}
			<details open={!!form?.pasteError}>
				<summary>Other ways to log in</summary>
				{@render linkForm()}
				{@render pasteForm()}
			</details>
		{/if}
	{/if}

	{#if form?.error && linkFirst && !form?.locked}<p role="alert">{form.error}</p>{/if}
</main>

<style>
	main { max-width: 24rem; margin: 4rem auto; padding: 0 1.5rem; display: grid; gap: 1rem; align-content: start; }
	form { display: grid; gap: 1rem; }
	label { display: grid; gap: 0.35rem; }
	input, textarea, button { font: inherit; padding: 0.6rem 0.75rem; border-radius: var(--radius); border: 1px solid var(--line); }
	textarea { resize: vertical; font-size: 0.9rem; }
	.pin { letter-spacing: 0.5em; font-size: 1.4rem; max-width: 9rem; }
	button { background: var(--accent); color: var(--on-accent); border: none; cursor: pointer; }
	details { display: grid; gap: 1rem; }
	details > :global(form) { margin-top: 1rem; }
	summary { cursor: pointer; color: var(--muted); }
	[role='alert'] { color: var(--danger); }
	.small { font-size: 0.9rem; color: var(--muted); margin: 0; }
	h1 { margin: 0; }
</style>
