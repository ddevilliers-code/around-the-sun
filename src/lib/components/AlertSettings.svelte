<script lang="ts">
	// Settings → Alerts (batch O-4, Dave, 11 Dec 2026). Everything is off until you switch it
	// on. Three parts: this device (the phone asks you to allow alerts, once), your choices
	// (morning check-in, things due today, quiet hours) and "Send me a test alert".
	import { onMount } from 'svelte';
	import { deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { SubmitFunction } from '$app/forms';
	import { saveForm } from '#lib/forms.ts';
	import { ALERT_DAYS, type AlertSettings } from '#lib/alerts.ts';
	import { shortDate } from '#lib/days.ts';

	type Device = { id: string; label: string; added_at: string; endpoint: string };
	let { settings, devices, publicKey, paused, lastSent }: { settings: AlertSettings; devices: Device[]; publicKey: string | null; paused: boolean; lastSent: { morning: string; due: string } } = $props();

	let supported = $state(false);
	let checked = $state(false);
	let iphoneNotInstalled = $state(false);
	let thisEndpoint = $state<string | null>(null);
	let busy = $state(false);
	let note = $state('');

	const onHere = $derived(!!thisEndpoint && devices.some((d) => d.endpoint === thisEndpoint));

	async function currentSubscription(): Promise<PushSubscription | null> {
		const reg = await navigator.serviceWorker.getRegistration();
		return (await reg?.pushManager.getSubscription()) ?? null;
	}

	onMount(async () => {
		supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
		const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
		iphoneNotInstalled = /iphone|ipad/i.test(navigator.userAgent) && !standalone;
		if (supported) thisEndpoint = (await currentSubscription().catch(() => null))?.endpoint ?? null;
		checked = true;
	});

	const keyBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
	const within = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

	async function turnOn() {
		if (!publicKey || busy) return;
		busy = true;
		note = '';
		try {
			const permission = await Notification.requestPermission();
			if (permission !== 'granted') {
				note = 'Alerts are blocked for this app on this device. Allow them in the device’s own settings, then try again.';
				return;
			}
			const reg = await within(navigator.serviceWorker.ready, 8000);
			const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
			const keys = sub.toJSON().keys ?? {};
			const body = new FormData();
			body.set('endpoint', sub.endpoint);
			body.set('p256dh', keys.p256dh ?? '');
			body.set('auth', keys.auth ?? '');
			const result = deserialize(await (await fetch('?/alertDeviceAdd', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } })).text());
			if (result.type === 'success') {
				thisEndpoint = sub.endpoint;
				await invalidateAll();
				note = 'Alerts are on for this device.';
			} else {
				await sub.unsubscribe().catch(() => null);
				const m = result.type === 'failure' ? (result.data as { message?: string } | undefined)?.message : null;
				note = m ?? 'Couldn’t turn alerts on here. Try again.';
			}
		} catch {
			note = 'Couldn’t turn alerts on here. Close the app fully, open it again and try once more.';
		} finally {
			busy = false;
		}
	}

	// Removing this device also tells the browser to stop listening.
	const removeForm =
		(d: Device): SubmitFunction =>
		(input) => {
			const after = saveForm(input);
			return async (opts) => {
				if (opts.result.type === 'success' && d.endpoint === thisEndpoint) {
					await (await currentSubscription().catch(() => null))?.unsubscribe().catch(() => null);
					thisEndpoint = null;
				}
				if (typeof after === 'function') await after(opts);
			};
		};
</script>

<div class="alerts">
	<p class="small">
		The app sends only the alerts you switch on here. Each one is a short line with no task names or personal details, one a day at most.
	</p>
	{#if paused}
		<p class="small warn" role="status">Everything is paused, so no alerts go out until you switch it back on.</p>
	{/if}

	<fieldset>
		<legend>This device</legend>
		{#if !publicKey}
			<p class="small">Alerts aren’t set up on this version of the app yet. Your choices below are still saved.</p>
		{:else if !checked}
			<p class="small">Checking this device…</p>
		{:else if !supported}
			<p class="small">
				{#if iphoneNotInstalled}
					On an iPhone or iPad, alerts only reach the app once it’s on your Home Screen: tap Share, then “Add to Home Screen”, and open it from there.
				{:else}
					This browser can’t receive alerts from the app.
				{/if}
			</p>
		{:else if onHere}
			<p class="small">Alerts are on for this device.</p>
			<form method="POST" action="?/alertTest" use:enhance={saveForm}>
				<input type="hidden" name="endpoint" value={thisEndpoint} />
				<button class="plain">Send me a test alert</button>
			</form>
		{:else}
			<button type="button" onclick={turnOn} disabled={busy}>{busy ? 'Turning on…' : 'Turn on alerts on this device'}</button>
			<p class="small">Your device will ask you to allow them, once.</p>
		{/if}
		{#if note}<p class="small" role="status">{note}</p>{/if}

		{#if devices.length}
			<ul class="devices">
				{#each devices as d (d.id)}
					<li>
						<span>{d.label}{d.endpoint === thisEndpoint ? ' (this one)' : ''} <span class="small">· added {shortDate(d.added_at.slice(0, 10))}</span></span>
						<form method="POST" action="?/alertDeviceRemove" use:enhance={removeForm(d)}>
							<input type="hidden" name="id" value={d.id} />
							<button class="plain">Remove</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</fieldset>

	<form method="POST" action="?/alertSave" use:enhance={saveForm} class="choices">
		<fieldset>
			<legend>Morning check-in</legend>
			<div class="line">
				<label class="check"><input type="checkbox" name="morning_on" checked={settings.morning.on} /> On</label>
				<label>Time <input type="time" name="morning_time" value={settings.morning.time} required /></label>
			</div>
			<div class="days" role="group" aria-label="Days for the morning check-in">
				{#each ALERT_DAYS as d (d.n)}
					<label class="check"><input type="checkbox" name="morning_days" value={d.n} checked={settings.morning.days.includes(d.n)} /> {d.label}</label>
				{/each}
			</div>
			<p class="small">One a day. Skipped if you’ve already done the check-in. Tapping it opens Today.</p>
			<!-- Batch Q-1: from your own alert history. -->
			<p class="small last">{lastSent.morning}</p>
		</fieldset>

		<fieldset>
			<legend>Things due today</legend>
			<div class="line">
				<label class="check"><input type="checkbox" name="due_on" checked={settings.due.on} /> On</label>
				<label>Time <input type="time" name="due_time" value={settings.due.time} required /></label>
			</div>
			<p class="small">One a day, only when something is due: “3 things due today.”</p>
			<p class="small last">{lastSent.due}</p>
		</fieldset>

		<fieldset>
			<legend>Calendar reminders</legend>
			<p class="small">Coming later.</p>
		</fieldset>

		<fieldset>
			<legend>Quiet hours</legend>
			<div class="line">
				<label class="check"><input type="checkbox" name="quiet_on" checked={settings.quiet.on} /> On</label>
				<label>From <input type="time" name="quiet_from" value={settings.quiet.from} required /></label>
				<label>To <input type="time" name="quiet_to" value={settings.quiet.to} required /></label>
			</div>
			<p class="small">Nothing is sent inside these hours.</p>
		</fieldset>

		<div><button>Save</button></div>
		<p class="small">Alerts arrive within about 5 minutes of the time you set, on your own clock (your time zone is under Awake hours).</p>
	</form>
</div>

<style>
	.alerts,
	.choices { display: grid; gap: var(--s-3, 0.75rem); }
	fieldset { border: 1px solid var(--line); border-radius: var(--radius); padding: var(--s-3, 0.75rem); margin: 0; display: grid; gap: var(--s-2, 0.5rem); min-width: 0; }
	legend { padding: 0 0.35rem; font-weight: 600; }
	.line,
	.days { display: flex; flex-wrap: wrap; gap: var(--s-3, 0.75rem); align-items: center; }
	.check { min-height: 32px; color: var(--text); }
	.small { font-size: 0.85rem; color: var(--muted); margin: 0; }
	/* Same controls as the rest of Settings (each screen styles its own). */
	label { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.85rem; color: var(--muted); }
	input[type='time'] { font: inherit; font-size: 0.95rem; padding: 0.45rem 0.55rem; border: 1px solid var(--line); border-radius: var(--radius); color: var(--text); }
	input[type='checkbox'] { accent-color: var(--accent); width: 1.1rem; height: 1.1rem; }
	button { font: inherit; font-size: 0.9rem; padding: 0.5rem 0.9rem; border: none; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); cursor: pointer; min-height: 32px; }
	button.plain { background: none; color: var(--text); border: 1px solid var(--line); }
	button:disabled { opacity: 0.6; cursor: default; }
	.warn { color: var(--text); }
	.devices { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--s-2, 0.5rem); }
	.devices li { display: flex; flex-wrap: wrap; gap: var(--s-2, 0.5rem); align-items: center; justify-content: space-between; }
</style>
