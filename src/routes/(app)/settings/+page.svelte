<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { MediaQuery } from 'svelte/reactivity';
	import Fold from '#lib/components/Fold.svelte';
	import WheelSelect from '#lib/components/WheelSelect.svelte';
	import LookBuilder from '#lib/components/LookBuilder.svelte';
	import AlertSettings from '#lib/components/AlertSettings.svelte';
	import type { SubmitFunction } from '$app/forms';
	import type { PageProps } from './$types';
	import { keepForm, saveForm } from '#lib/forms.ts';
	// Batch L-3: like saveForm, and the PIN boxes are emptied once it's saved.
	const pinForm: SubmitFunction = (input) => {
		const after = saveForm(input);
		return async (opts) => {
			if (typeof after === 'function') await after(opts);
			if (opts.result.type === 'success') input.formElement.reset();
		};
	};
	import { DAY_END_CHOICES, dayEndLabel, shortDate, TIME_ZONE_CHOICES } from '#lib/days.ts';
	import { GLASS_ML, WATER_GUIDE } from '#lib/food.ts';
	import { EXPORT_AREAS } from '#lib/export.ts';
	import { listFolds } from '#lib/fold-list.ts';

	let { data, form }: PageProps = $props();


	const label = (f: string) => f.replace(/_/g, ' ');
	let askLogOut = $state(false);

	// Batch Z-3: on a PC the sections are listed on the left and the open one sits beside them. On
	// a phone it is the plain list of sections it always was. The pause switch is not one of them:
	// it stays in sight whichever section is open.
	const SECTIONS = $derived([
		{ key: 'settings-look', label: 'Look' },
		{ key: 'settings-categories', label: 'Categories' },
		{ key: 'settings-awake-hours-usual', label: 'Awake hours (usual)' },
		{ key: 'settings-alerts', label: 'Alerts' },
		{ key: 'settings-work-and-pay', label: 'Work and pay' },
		{ key: 'settings-food-likes-and-dislikes', label: 'Food and water' },
		{ key: 'settings-app-ideas', label: 'App ideas' },
		{ key: 'settings-backups', label: 'Backups' },
		{ key: 'settings-connected-accounts', label: 'Connected accounts' },
		{ key: 'settings-ai-spending', label: 'AI spending' },
		...(data.pin.on ? [{ key: 'settings-pin', label: 'Login PIN' }] : []),
		{ key: 'settings-account', label: 'Account' }
	]);
	/** The section the address asks for: a search result, or the way back from Google. */
	const asked = $derived(page.url.searchParams.has('google') ? 'settings-connected-accounts' : (page.url.searchParams.get('fold') ?? '').split(',').find((k) => SECTIONS.some((s) => s.key === k)));
	// Starts at the one asked for; a new request picks again; pressing one in the list picks it.
	// Saving a form drops the request from the address: that must not move you to another section.
	// svelte-ignore state_referenced_locally
	let at = $state(asked ?? 'settings-look');
	$effect(() => {
		if (asked) at = asked;
	});
	const wide = new MediaQuery('min-width: 900px', false);
	listFolds({ get at() { return at; }, get on() { return wide.current; } });

	// Batch J-0: copy every app idea at once, to paste into a chat about building them.
	let ideasCopied = $state(false);
	async function copyIdeas() {
		const text = (data.ideas ?? []).map((i) => `- ${i.text}${i.screen ? ` (from ${i.screen})` : ''}`).join('\n');
		try {
			await navigator.clipboard.writeText(text);
			ideasCopied = true;
		} catch {
			ideasCopied = false;
		}
	}
</script>

<main class="page">
	<PageHead title="Settings" />
	{#if form?.message}<p class="note" role="status">{form.message}</p>{/if}

	<nav class="sections" aria-label="Settings sections">
		{#each SECTIONS as s (s.key)}<button type="button" class="ghost" aria-current={at === s.key ? 'true' : undefined} onclick={() => (at = s.key)}>{s.label}</button>{/each}
	</nav>

	<Fold key="settings-look" open={false} title="Look">
		<LookBuilder saved={data.settings.lookParts} />
	</Fold>

	<!-- Batch L-0: while paused, the switch stays at the top; otherwise "Pause everything"
	     sits at the end of the page, away from the Look buttons (a mis-tap paused Test Alice). -->
	{#if data.paused}{@render pauseSwitch()}{/if}

	<Fold key="settings-categories" open={false} title="Categories">
		<p class="small">Hidden ones don’t show when you pick a category. Tasks already filed under one keep it.</p>
		<ul class="cats">
			{#each data.categories as c (c.id)}
				<li class:off={c.hidden}>
					<span>{c.name}</span>
					<form method="POST" action="?/categoryHidden" use:enhance={keepForm}>
						<input type="hidden" name="id" value={c.id} />
						<input type="hidden" name="hidden" value={c.hidden ? 'off' : 'on'} />
						<button class="toggle" role="switch" aria-checked={!c.hidden} aria-label="Show {c.name}"><span class="track" aria-hidden="true"><span class="knob"></span></span></button>
					</form>
				</li>
			{/each}
		</ul>
	</Fold>

	<Fold key="settings-awake-hours-usual" open={false} title="Awake hours (usual)">
		<form method="POST" action="?/awake" use:enhance={saveForm} class="row">
			<label>Up <input type="time" name="wake" value={data.usualWake} required /></label>
			<label>Bed <input type="time" name="sleep" value={data.usualSleep} required /></label>
			<button>Save</button>
		</form>
		<p class="small">Any single day can still be changed on the Tasks screen.</p>
		<!-- Batch L-2: habits sit in the day as three blocks at these times. -->
		<form method="POST" action="?/habitTimes" use:enhance={saveForm} class="row">
			<label>Morning habits <input type="time" name="morning" value={data.habitTimes.morning ?? ''} /></label>
			<label>Midday habits <input type="time" name="midday" value={data.habitTimes.midday ?? ''} /></label>
			<label>Night habits <input type="time" name="night" value={data.habitTimes.night ?? ''} /></label>
			<button>Save</button>
		</form>
		<p class="small">Your habits sit in the day as blocks starting at these times, as long as their set times added up, so the day already has room for them. Leave one empty and those habits count as planned time instead.</p>
		<form method="POST" action="?/dayEnd" use:enhance={saveForm} class="grid day-end">
			<div class="field"><span>My day ends at</span><WheelSelect name="day_ends_at" label="My day ends at" value={data.settings.day_ends_at} options={DAY_END_CHOICES.map((t) => ({ value: t, label: dayEndLabel(t).replace(/^m/, 'M') }))} /></div>
			<div><button>Save</button></div>
		</form>
		<p class="small">Up late? Until then it still counts as the day before: ticks, the nightly review and “tomorrow” all stay with the day you haven’t slept on yet.</p>
		<!-- Batch M-0: your time zone. -->
		<form method="POST" action="?/timeZone" use:enhance={saveForm} class="grid day-end">
			<div class="field"><span>My time zone</span><WheelSelect name="time_zone" label="My time zone" value={data.settings.time_zone} options={TIME_ZONE_CHOICES.map((z) => ({ value: z.value, label: z.label }))} /></div>
			<div><button>Save</button></div>
		</form>
		<p class="small">“Today”, the nightly review and reminders follow this clock. Daylight saving is handled for you. Travelling? Change it while you’re away.</p>
	</Fold>

	<!-- Batch O-4: alerts you choose. Everything is off until you switch it on. -->
	<Fold key="settings-alerts" open={false} title="Alerts">
		<AlertSettings settings={data.alerts.settings} devices={data.alerts.devices} lastSent={data.alerts.lastSent} publicKey={data.alerts.publicKey} paused={data.paused} />
	</Fold>

	<!-- Batch M-0: up to 3 sections beside the section button. -->

	<Fold key="settings-work-and-pay" open={false} title="Work and pay">
		<form method="POST" action="?/work" use:enhance={saveForm} class="grid">
			<div class="field"><span>Work mode</span><WheelSelect name="work_mode" label="Work mode" value={data.settings.work_mode} options={[{ value: 'employee', label: 'Employee (shifts set by someone else)' }, { value: 'self_employed', label: 'Self-employed (own work blocks)' }, { value: 'hybrid', label: 'Hybrid (a job plus your own business)' }]} /></div>
			<div class="field"><span>Pay cycle</span><WheelSelect name="pay_cycle" label="Pay cycle" value={data.settings.pay_cycle} options={[{ value: 'weekly', label: 'Weekly' }, { value: 'fortnightly', label: 'Fortnightly' }, { value: 'monthly', label: 'Monthly' }]} /></div>
			<label>A recent payday <input type="date" name="pay_anchor" value={data.settings.pay_anchor} /></label>
			<div><button>Save</button></div>
		</form>
	</Fold>

	<Fold key="settings-food-likes-and-dislikes" open={false} title="Food and water">
		<form method="POST" action="?/food" use:enhance={saveForm} class="grid">
			<label>Likes <textarea name="food_likes" rows="2" maxlength="1000" placeholder="e.g. spicy food, salmon, air-fryer chips">{data.settings.food_likes}</textarea></label>
			<label>Dislikes <textarea name="food_dislikes" rows="2" maxlength="1000" placeholder="e.g. mushrooms, coriander">{data.settings.food_dislikes}</textarea></label>
			<div><button>Save</button></div>
		</form>
		<form method="POST" action="?/water" use:enhance={saveForm} class="grid">
			<label>Water goal (glasses of {GLASS_ML} mL a day) <input type="number" name="water_goal" min="1" max="30" step="1" value={data.settings.water_goal} /></label>
			<p class="small">{WATER_GUIDE.text} Source: <a href={WATER_GUIDE.url} target="_blank" rel="noopener noreferrer">{WATER_GUIDE.source}</a>, checked {shortDate(WATER_GUIDE.checked)}.</p>
			<div><button>Save</button></div>
		</form>
	</Fold>

	<Fold key="settings-app-ideas" open={false} title="App ideas">
		{#if data.developer}
			<!-- Batch K-0: for a developer, app ideas live on the Dev board. -->
			<p class="small">Your app ideas are on the <a href="/dev">Dev board</a>, with how each one is going.</p>
		{:else}
		<p class="small">Ideas for the app you saved from <strong>Ask</strong> (🎤 at the bottom right). The app never changes itself: copy them into a chat to get them built.</p>
		{/if}
		{#if data.developer}
			<!-- (the list is on the Dev board) -->
		{:else if data.ideas === null}
			<p class="warn">Couldn’t load your ideas just now. Nothing is lost; try again in a moment.</p>
		{:else if !data.ideas.length}
			<p class="small">None yet. Try Ask: “make the save button bigger”.</p>
		{:else}
			<ul class="ideas">
				{#each data.ideas as idea (idea.id)}
					<li>
						<span>{idea.text}{#if idea.screen}<span class="small"> · {idea.screen}</span>{/if}</span>
						<form method="POST" action="?/deleteIdea" use:enhance={keepForm}>
							<input type="hidden" name="id" value={idea.id} />
							<button class="plain-x" aria-label="Remove this idea">×</button>
						</form>
					</li>
				{/each}
			</ul>
			<button type="button" onclick={copyIdeas}>{ideasCopied ? 'Copied' : 'Copy all'}</button>
		{/if}
	</Fold>

	<Fold key="settings-backups" open={false} title="Backups">
		<p class:warn={data.backup.state === 'problem'}>{data.backup.detail}</p>
		{#if data.backup.lastOk}<p class="small">Last checked backup: {new Date(data.backup.lastOk).toLocaleString()}</p>{/if}
		<p class="small">Every night your data is encrypted and stored separately (Cloudflare R2). A backup only counts once it has been read back and checked.</p>
		<!-- Batch L-1: "Download my data", one spreadsheet file per area (your rows only). -->
		<Fold key="settings-download" title="Download my data" level="h3" open={false}>
		<p class="small">One spreadsheet file (CSV) per area. Opens in Excel, Numbers or Google Sheets.</p>
		<ul class="downloads">
			{#each EXPORT_AREAS as a (a.area)}<li><a href="/settings/export?area={a.area}" download data-sveltekit-reload>{a.label}</a></li>{/each}
		</ul>
		</Fold>
		<!-- Batch L-2: deleted items wait 90 days, with Restore. -->
		<Fold key="settings-deleted" title="Recently deleted" level="h3" open={false}>
		<p class="small">Deleted tasks and events wait 90 days, then they’re removed for good. <a href="/settings/deleted">See and restore them</a></p>
		</Fold>
	</Fold>

	<Fold key="settings-connected-accounts" open={false} show={page.url.searchParams.has('google')} title="Connected accounts">
		<Fold key="settings-google" title="Google Calendar" note="// your events here, your work blocks there" level="h3" open={false} show={page.url.searchParams.has('google')}>
		<div class="google">
			{#if data.google.note}<p class="note" role="status">{data.google.note}</p>{/if}
			{#if !data.google.setUp}
				<p class="small">Not set up on the server yet (the Google settings aren’t in place).</p>
			{:else if !data.google.connected}
				<p class="small">Reads events from the calendars you choose; writes your work blocks and app events only into a calendar called “Around the Sun”. You approve that before anything syncs.</p>
				<a class="btn" href="/settings/google/start" data-sveltekit-reload>Connect Google Calendar</a>
			{:else}
				<p class="small">Connected{data.google.email ? ` as ${data.google.email}` : ''}.</p>

				{#if data.google.pendingDisconnect}
					{@const p = data.google.pendingDisconnect}
					<div class="ask danger-box" role="group" aria-label="Disconnect Google Calendar">
						<p>Disconnect Google Calendar? This cancels the app’s access at Google and forgets the key and the copied events. (OK {p.confirmations_given + 1} of 2)</p>
						<form method="POST" action="?/googleConfirm" use:enhance={keepForm} class="row">
							<input type="hidden" name="id" value={p.id} />
							<input type="hidden" name="step" value={p.confirmations_given + 1} />
							<button class="danger-fill">{p.confirmations_given === 0 ? 'Yes, disconnect' : 'Really disconnect'}</button>
							<button formaction="?/googleCancel" class="plain">Cancel</button>
						</form>
					</div>
				{:else if data.google.pendingApprove}
					{@const p = data.google.pendingApprove}
					<div class="ask" role="group" aria-label="Approve Google sync">
						<p><strong>Approve this sync?</strong> Read events from: {data.google.calendars.filter((c) => ((p.params as { calendars?: string[] } | null)?.calendars ?? []).includes(c.id)).map((c) => c.name).join(', ') || 'no calendars (writing only)'}. Write your work blocks and app events into “Around the Sun” only. Nothing else. If you change what it reads, it stops and asks again.</p>
						<form method="POST" action="?/googleConfirm" use:enhance={keepForm} class="row">
							<input type="hidden" name="id" value={p.id} />
							<input type="hidden" name="step" value="1" />
							<input type="hidden" name="then" value="sync" />
							<button>Yes, start syncing</button>
							<button formaction="?/googleCancel" class="plain">Cancel</button>
						</form>
					</div>
				{:else}
					<form method="POST" action="?/googleApprove" use:enhance={keepForm} class="cals">
						<p class="small">{data.google.approvedAt ? 'Reading from (changing this stops syncing until you approve again):' : 'Choose which calendars to read from:'}</p>
						{#each data.google.calendars as c (c.id)}
							<label class="cal"><input type="checkbox" name="calendars" value={c.id} checked={data.google.approved.includes(c.id)} /> {c.name}</label>
						{:else}
							<p class="small">No calendars found yet.</p>
						{/each}
						<div class="row">
							<button>{data.google.approvedAt ? 'Change and approve again' : 'Approve…'}</button>
							<button formaction="?/googleList" class="plain">Refresh list</button>
						</div>
					</form>
				{/if}

				{#if data.google.approvedAt && !data.google.pendingApprove}
					<p class="small">
						{data.google.signInAgain ? 'Stopped.' : 'Syncing.'} Last synced: {data.google.lastSync ? new Date(data.google.lastSync).toLocaleString() : 'not yet'}.
						{#if data.google.lastError}<span class="warn">Problem: {data.google.lastError}</span>{/if}
					</p>
					<form method="POST" action="?/googleSyncNow" use:enhance={keepForm}><button class="plain">Sync now</button></form>
					{#if data.google.signInAgain}
						<a class="btn" href="/settings/google/start" data-sveltekit-reload>Sign in again</a>
						<p class="small">You’ll tick your calendars and approve again afterwards.</p>
					{/if}
				{/if}
				{#if !data.google.pendingDisconnect}
					<form method="POST" action="?/googleDisconnect" use:enhance={keepForm}><button class="plain danger">Disconnect…</button></form>
				{/if}
			{/if}
		</div>
		</Fold>
		<ul class="accounts">
			{#each data.accounts as a (a.name)}
				<li><span>{a.name}</span><span class="small">{a.status}</span></li>
			{/each}
		</ul>
		<p class="small">Real accounts are only connected after all 7 safety tests pass and you sign off. Each will have a two-step Disconnect here.</p>
	</Fold>

	<Fold key="settings-ai-spending" open={false} title="AI spending">
		{#if !data.ai.readable}
			<!-- Batch E-0: never show a made-up $0 when the spending can't be read. -->
			<p class="small warn">Couldn't check this month's AI spending, so the AI is paused for now. Everything else works. Reload to try again.</p>
		{:else}
			<p>
				This month: <strong>US${data.ai.spentUsd.toFixed(4)}</strong> of US${data.ai.capUsd.toFixed(2)}
				{#if data.ai.capUsd > 0}({Math.floor(data.ai.percent)}%){/if}
			</p>
		{/if}
		{#if !data.ai.readable}
			<!-- message above -->
		{:else if data.ai.capUsd <= 0}
			<p class="small">AI is off. Set a monthly cap to switch it on: use the same figure as the hard limit in Anthropic’s console.</p>
		{:else if data.ai.percent >= 100}
			<p class="small warn">Cap reached: AI is paused until {data.ai.resetsOn}. Everything else works as normal.</p>
		{:else if data.ai.percent >= 80}
			<p class="small attention-text">80% of this month’s AI budget is used.</p>
		{/if}
		{#if data.ai.baseCapUsd > 0}
			<p class="small">
				Your monthly cap: US${data.ai.baseCapUsd.toFixed(2)}{#if data.ai.boostUsd > 0}, plus US${data.ai.boostUsd.toFixed(2)} added this month (back to US${data.ai.baseCapUsd.toFixed(2)} on {data.ai.resetsOn}){/if}.
			</p>
			<details class="boost">
				<summary>+ US$1 this month</summary>
				<form method="POST" action="?/aiBoost" class="grid boost-form" use:enhance={saveForm}>
					<p>
						Add US$1 to this month’s AI cap? It goes from US${data.ai.capUsd.toFixed(2)} to US${(data.ai.capUsd + 1).toFixed(2)},
						for this month only. Anthropic’s console limit still applies on top.
					</p>
					<label class="check"><input type="checkbox" name="confirm" value="yes" required /> Yes, allow US$1 more this month</label>
					<div><button>Add US$1</button></div>
				</form>
			</details>
		{/if}
		<form method="POST" action="?/aiCap" class="row" use:enhance={saveForm}>
			<label>Monthly cap (US$) <input type="number" name="cap" min="0" max="1000" step="0.01" value={data.ai.capUsd > 0 ? data.ai.baseCapUsd : 0} /></label>
			<button>Save</button>
		</form>
		{#if data.ai.byFeature.length}
			<ul class="usage">
				{#each data.ai.byFeature as f (f.feature)}
					<li>{label(f.feature)}: {f.calls} call{f.calls === 1 ? '' : 's'} · {f.tokens.toLocaleString()} tokens · US${f.cost.toFixed(4)}</li>
				{/each}
			</ul>
		{/if}
		{#if data.ai.price}
			<p class="small">
				Model: {data.ai.model}, US${data.ai.price.inputPerMTok.toFixed(2)} per million input tokens and US${data.ai.price.outputPerMTok.toFixed(2)} per million
				output tokens (source: {data.ai.priceSource}). The cap resets on the 1st (UTC).
			</p>
		{/if}
	</Fold>

	{#if data.pin.on}
		<!-- Batch L-3: a 4-digit login PIN. 3 wrong tries lock it until you log in with an email link.
		     Its own section (Dave, 7 Dec 2026), open until a PIN is set. -->
		<Fold key="settings-pin" open={!data.pin.setAt} title="Login PIN">
			<p class="small">
				{data.pin.setAt ? `PIN set on ${new Date(data.pin.setAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}.` : 'No PIN yet: you log in with an email link.'}
				Log in with your email and 4 digits. 3 wrong tries lock it until you log in with an email link.
			</p>
			<form method="POST" action="?/setPin" use:enhance={pinForm} class="row">
				<label>{data.pin.setAt ? 'New PIN' : 'PIN'} <input class="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{'{'}4{'}'}" minlength="4" maxlength="4" autocomplete="new-password" required /></label>
				<label>Again <input class="pin" name="again" type="password" inputmode="numeric" pattern="[0-9]{'{'}4{'}'}" minlength="4" maxlength="4" autocomplete="new-password" required /></label>
				<button>{data.pin.setAt ? 'Change PIN' : 'Set PIN'}</button>
			</form>
			{#if data.pin.setAt}
				<form method="POST" action="?/pinOff" use:enhance={saveForm}>
					<button class="plain" onclick={(e) => { if (!confirm('Turn the PIN off? You’ll log in with an email link instead.')) e.preventDefault(); }}>Turn PIN off</button>
				</form>
			{/if}
		</Fold>
	{/if}

	<Fold key="settings-account" open={false} title="Account">
		<p class="small">Logged in as {data.email}. Passkeys (Face ID / fingerprint) come in a later section; the email link stays as a backup.</p>
		<p class="small"><a href="/safety">Safety: activity log and actions waiting for your OK →</a></p>
		{#if askLogOut}
			<div class="ask-out log-out" role="group" aria-label="Log out">
				<p>Log out of Around the Sun on this device? You’ll need your PIN or a new email link to get back in.</p>
				<div class="row">
					<form method="POST" action="/logout"><button>Yes, log out</button></form>
					<button type="button" class="plain" onclick={() => (askLogOut = false)}>Cancel</button>
				</div>
			</div>
		{:else}
			<div class="log-out"><button type="button" class="plain" onclick={() => (askLogOut = true)}>Log out…</button></div>
		{/if}
	</Fold>

	{#if !data.paused}{@render pauseSwitch()}{/if}
</main>

{#snippet pauseSwitch()}
	<section class:paused={data.paused} class="panel switch" class:attention={data.paused}>
		<h2>Pause all AI and syncs</h2>
		{#if data.paused}
			<p><strong>Paused.</strong> No agent, sync or scheduled job can do anything until you switch it back on.</p>
			<form method="POST" action="?/resume" use:enhance={keepForm}><button>Switch AI and syncs back on</button></form>
		{:else}
			<p class="small">AI and syncs are on. One press stops every agent, sync and scheduled job.</p>
			<form method="POST" action="?/pause" use:enhance={keepForm}><button class="stop">Pause everything</button></form>
		{/if}
	</section>
{/snippet}


<style>
	section { margin-top: 1.5rem; }
	.sections { display: none; }
	@media (min-width: 900px) {
		/* The list, with the pause switch right under it; the open section beside them. */
		main { display: grid; grid-template-columns: 13rem minmax(0, var(--page)); grid-template-rows: repeat(4, auto) 1fr; column-gap: var(--gap-3); align-items: start; }
		main > :global(*) { grid-column: 1 / -1; }
		.sections { grid-column: 1; grid-row: 3; display: grid; gap: 0.1rem; margin-top: var(--gap-3); }
		.sections button { justify-content: flex-start; width: 100%; padding: 0 0.7rem; text-align: left; }
		main > :global(.fold) { grid-column: 2; grid-row: 3 / span 3; }
		main > section.switch { grid-column: 1; grid-row: 4; margin-top: var(--gap-3); }
		/* One section shows at a time, so "fold them all" has nothing to do here. */
		main > :global(.phd .all) { display: none; }
	}
	h2 { margin: 0 0 0.5rem; }
	input.pin { width: 5.5rem; letter-spacing: 0.4em; }
	.panel { background: var(--panel); border: 1px solid var(--line); padding: 0.75rem 1rem; }
	.switch.paused { border-color: var(--hot); }
	.cats { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: 0 1rem; }
	.cats li { display: flex; justify-content: space-between; align-items: center; padding: 0.3rem 0; border-bottom: 1px solid var(--line); font-size: var(--t-body); }
	.cats li.off span { color: var(--muted); }
	/* Batch L-0: quiet on/off switches instead of 15 bright "Shown" buttons. */
	.cats .toggle { display: grid; place-items: center; min-height: var(--ctl-sm); padding: 0.35rem 0.2rem; border: none; background: none; }
	.cats .track { position: relative; width: 2.1rem; height: 1.15rem; border-radius: var(--radius); border: 1px solid var(--line); background: var(--accent-soft, var(--panel)); transition: background 0.15s; }
	.cats .knob { position: absolute; top: 2px; left: calc(100% - 0.85rem - 2px); width: 0.85rem; height: 0.85rem; border-radius: 2px; background: var(--accent); transition: left 0.15s; }
	.cats li.off .track { background: none; }
	.cats li.off .knob { left: 2px; background: var(--muted); }
	.ideas { list-style: none; padding: 0; margin: 0 0 0.6rem; }
	.ideas li { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; padding: 0.3rem 0; border-bottom: 1px solid var(--line); font-size: var(--t-body); }
	.plain-x { min-width: 2rem; min-height: var(--ctl-sm); padding: 0; border: none; background: none; color: var(--muted); font-size: var(--t-head); }
	.google { display: grid; gap: 0.5rem; margin-bottom: 1rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--line); }
	.google .row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.google .btn { box-sizing: border-box; justify-self: start; display: inline-flex; align-items: center; min-height: var(--ctl); padding: 0 0.8rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel-2); color: var(--text); font-size: var(--t-body); font-weight: 700; text-decoration: none; }
	.google .ask { border: 1px solid var(--accent); padding: 0.6rem 0.75rem; display: grid; gap: 0.4rem; }
	.google .ask p { margin: 0; font-size: var(--t-body); }
	.google .danger-box { border-color: var(--danger); background: var(--danger-soft); }
	.google .cals { display: grid; gap: 0.3rem; }
	.google .cal { display: flex; gap: 0.4rem; align-items: center; font-size: var(--t-body); }
	.google .warn { color: var(--danger); }
	.google button.danger-fill { border-color: var(--danger); background: var(--danger); color: var(--on-accent); }
	.google button.plain.danger { color: var(--danger); border-color: var(--danger); justify-self: start; }
	.row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: flex-end; }
	.grid { display: grid; gap: 0.6rem; }
	label, .field { display: grid; gap: 0.25rem; font-size: var(--t-small); color: var(--muted); min-width: 0; }
	button.stop { border-color: var(--hot); background: var(--hot); color: var(--on-hot); }
	/* Paused: switching back on is the one thing to press here, so it keeps its fill. */
	.switch.paused button { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
	.small { font-size: var(--t-body); color: var(--muted); }
	.warn { color: var(--danger); }
	.attention-text { color: var(--hot-text); }
	.note { background: var(--panel); border: 1px solid var(--line); padding: 0.6rem 0.9rem; }
	.accounts, .usage { list-style: none; padding: 0; margin: 0; }
	.accounts li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
	.usage li { padding: 0.2rem 0; font-size: var(--t-body); }
	.boost { margin: 0.5rem 0; }
	.boost summary { cursor: pointer; font-weight: 600; }
	.boost-form { margin-top: 0.5rem; padding: 0.6rem; border: 1px solid var(--line); }
	.boost-form p { margin: 0; font-size: var(--t-body); }
	.day-end { margin-top: 0.75rem; }
	.ask-out { border: 1px solid var(--line); padding: 0.6rem 0.75rem; display: grid; gap: 0.4rem; }
	.ask-out p { margin: 0; font-size: var(--t-body); }
	.check { display: flex; gap: 0.4rem; align-items: center; font-size: var(--t-body); color: var(--text); }
	.downloads { list-style: none; padding: 0; margin: 0.25rem 0 0; display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; font-size: var(--t-body); }
</style>
