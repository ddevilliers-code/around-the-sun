<script lang="ts">
	import { tick } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form: reply }: PageProps = $props();
	// Every reply is one of these fields or another; read them all the same way.
	type Reply = { email?: string; error?: string; locked?: boolean; pasteError?: string; linkSent?: boolean } | null | undefined;
	const form = $derived(reply as Reply);
	const email = $derived(form?.email ?? data.email);
	// Locked (3 wrong PINs) or no PIN on this server: the email link and paste box come first.
	const locked = $derived(!!(form?.locked ?? data.locked));
	const linkFirst = $derived(!data.pinOn || locked);

	// The emailed link opened here (often Chrome on an iPhone): its login is in the part of the
	// address after "#". Send it to the server to log this browser in, and take it out of the
	// address bar straight away.
	let sessionForm = $state<HTMLFormElement>();
	let fromLink = $state({ access: '', refresh: '' });
	$effect(() => {
		const h = new URLSearchParams(location.hash.slice(1));
		const access = h.get('access_token') ?? '';
		const refresh = h.get('refresh_token') ?? '';
		if (!access || !refresh) return;
		history.replaceState(null, '', location.pathname);
		fromLink = { access, refresh };
		tick().then(() => sessionForm?.requestSubmit());
	});
</script>

<form method="POST" action="?/session" bind:this={sessionForm} hidden>
	<input type="hidden" name="access_token" value={fromLink.access} />
	<input type="hidden" name="refresh_token" value={fromLink.refresh} />
</form>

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
		<p class="small">Tapping the link in the email logs in the browser it opens (Chrome or Safari). To use the home-screen app: log in there with the link, set a PIN in Settings → Login PIN, then log in here with your email and PIN.</p>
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
		<p class="small"><strong>Using the app from your home screen?</strong> Tap the link: it logs you in to the browser it opens. Set a PIN there in Settings → Login PIN, then come back here and log in with your email and PIN.</p>
		{@render pasteForm()}
		<p><a href="/login">Back</a></p>
	{:else}
		<h1>Log in</h1>
		{#if fromLink.access}
			<p role="status">Logging you in…</p>
		{:else if data.linkFailed}
			<p role="alert">That login link didn’t work. It may have expired, been used already, or been opened in a different browser or app. Ask for a new one below, or paste it in.</p>
		{/if}

		{#if locked}
			<p role="alert">Your PIN is locked after 3 wrong tries. Log in with an email link to unlock it.</p>
		{/if}

		<!-- Dave, 7 Dec 2026: two plain choices, no hidden "other ways": the PIN, or the email
		     link with the paste box right under it. -->
		{#if !linkFirst}
			<section aria-labelledby="pin-title">
				<h2 id="pin-title">Log in with your PIN</h2>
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
				<p class="small" id="pin-help">No PIN yet? Log in with a link below, then set one in Settings → Login PIN.</p>
				{#if form?.error}<p role="alert">{form.error}</p>{/if}
			</section>
		{/if}

		<section aria-labelledby="link-title">
			<h2 id="link-title">Log in with an email link</h2>
			{@render linkForm()}
			{@render pasteForm()}
			{#if form?.error && linkFirst && !form?.locked}<p role="alert">{form.error}</p>{/if}
		</section>
	{/if}
</main>

<style>
	main { max-width: 24rem; margin: 4rem auto; padding: 0 1.5rem; display: grid; gap: 1rem; align-content: start; }
	form { display: grid; gap: 1rem; }
	label { display: grid; gap: 0.35rem; }
	input, textarea, button { font: inherit; padding: 0.6rem 0.75rem; border-radius: var(--radius); border: 1px solid var(--line); }
	textarea { resize: vertical; font-size: 0.9rem; }
	.pin { letter-spacing: 0.5em; font-size: 1.4rem; max-width: 9rem; }
	button { background: var(--accent); color: var(--on-accent); border: none; cursor: pointer; }
	section { display: grid; gap: 1rem; }
	section + section { border-top: 1px solid var(--line); padding-top: 1.25rem; }
	h2 { margin: 0; font-size: 1.1rem; }
	[role='alert'] { color: var(--danger); }
	.small { font-size: 0.9rem; color: var(--muted); margin: 0; }
	h1 { margin: 0; }
</style>
