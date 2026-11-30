<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Switching the look applies straight away on this device, then saves.
	const applyTheme: SubmitFunction = ({ formData }) => {
		const t = String(formData.get('theme') ?? 'system');
		document.documentElement.dataset.theme = t;
		return async ({ update }) => update({ reset: false });
	};
	const applyLook: SubmitFunction = ({ formData }) => {
		document.documentElement.dataset.look = String(formData.get('look') ?? 'sci-fi');
		return async ({ update }) => update({ reset: false });
	};
	const keep: SubmitFunction = () => async ({ update }) => update({ reset: false });
	const label = (f: string) => f.replace(/_/g, ' ');
</script>

<main>
	<h1>Settings</h1>
	{#if form?.message}<p class="note" role="status">{form.message}</p>{/if}

	<section>
		<h2>Look</h2>
		<form method="POST" action="?/look" use:enhance={applyLook} class="seg two" aria-label="Style">
			{#each [['sci-fi', 'Sci-fi'], ['clean', 'Clean']] as [value, text] (value)}
				<button name="look" {value} class:on={data.settings.look === value} aria-pressed={data.settings.look === value}>{text}</button>
			{/each}
		</form>
		<form method="POST" action="?/theme" use:enhance={applyTheme} class="seg" aria-label="Look">
			{#each [['dark', 'Dark'], ['light', 'Light'], ['system', 'Follow my phone']] as [value, text] (value)}
				<button name="theme" {value} class:on={data.settings.theme === value} aria-pressed={data.settings.theme === value}>{text}</button>
			{/each}
		</form>
	</section>

	<section class:paused={data.paused} class="panel switch" class:attention={data.paused}>
		<h2>Pause all AI and syncs</h2>
		{#if data.paused}
			<p><strong>Paused.</strong> No agent, sync or scheduled job can do anything until you switch it back on.</p>
			<form method="POST" action="?/resume" use:enhance={keep}><button>Switch AI and syncs back on</button></form>
		{:else}
			<p class="small">AI and syncs are on. One press stops every agent, sync and scheduled job.</p>
			<form method="POST" action="?/pause" use:enhance={keep}><button class="stop">Pause everything</button></form>
		{/if}
	</section>

	<section>
		<h2>Categories</h2>
		<p class="small">Hidden ones don’t show when you pick a category. Tasks already filed under one keep it.</p>
		<ul class="cats">
			{#each data.categories as c (c.id)}
				<li class:off={c.hidden}>
					<span>{c.name}</span>
					<form method="POST" action="?/categoryHidden" use:enhance={keep}>
						<input type="hidden" name="id" value={c.id} />
						<input type="hidden" name="hidden" value={c.hidden ? 'off' : 'on'} />
						<button class="toggle" aria-pressed={!c.hidden} aria-label="{c.hidden ? 'Show' : 'Hide'} {c.name}">{c.hidden ? 'Hidden' : 'Shown'}</button>
					</form>
				</li>
			{/each}
		</ul>
	</section>

	<section>
		<h2>Awake hours (usual)</h2>
		<form method="POST" action="?/awake" use:enhance={keep} class="row">
			<label>Up <input type="time" name="wake" value={data.usualWake} required /></label>
			<label>Bed <input type="time" name="sleep" value={data.usualSleep} required /></label>
			<button>Save</button>
		</form>
		<p class="small">Any single day can still be changed on the Plan screen.</p>
	</section>

	<section>
		<h2>Work and pay</h2>
		<form method="POST" action="?/work" use:enhance={keep} class="grid">
			<label>
				Work mode
				<select name="work_mode">
					<option value="employee" selected={data.settings.work_mode === 'employee'}>Employee (shifts set by someone else)</option>
					<option value="self_employed" selected={data.settings.work_mode === 'self_employed'}>Self-employed (own work blocks)</option>
					<option value="hybrid" selected={data.settings.work_mode === 'hybrid'}>Hybrid (a job plus your own business)</option>
				</select>
			</label>
			<label>
				Pay cycle
				<select name="pay_cycle">
					<option value="weekly" selected={data.settings.pay_cycle === 'weekly'}>Weekly</option>
					<option value="fortnightly" selected={data.settings.pay_cycle === 'fortnightly'}>Fortnightly</option>
					<option value="monthly" selected={data.settings.pay_cycle === 'monthly'}>Monthly</option>
				</select>
			</label>
			<label>A recent payday <input type="date" name="pay_anchor" value={data.settings.pay_anchor} /></label>
			<div><button>Save</button></div>
		</form>
	</section>

	<section>
		<h2>Food likes and dislikes</h2>
		<form method="POST" action="?/food" use:enhance={keep} class="grid">
			<label>Likes <textarea name="food_likes" rows="2" maxlength="1000" placeholder="e.g. spicy food, salmon, air-fryer chips">{data.settings.food_likes}</textarea></label>
			<label>Dislikes <textarea name="food_dislikes" rows="2" maxlength="1000" placeholder="e.g. mushrooms, coriander">{data.settings.food_dislikes}</textarea></label>
			<div><button>Save</button></div>
		</form>
	</section>

	<section>
		<h2>Backups</h2>
		<p class:warn={data.backup.state === 'problem'}>{data.backup.detail}</p>
		{#if data.backup.lastOk}<p class="small">Last checked backup: {new Date(data.backup.lastOk).toLocaleString()}</p>{/if}
		<p class="small">Every night your data is encrypted and stored separately (Cloudflare R2). A backup only counts once it has been read back and checked.</p>
	</section>

	<section>
		<h2>Connected accounts</h2>
		<ul class="accounts">
			{#each data.accounts as a (a.name)}
				<li><span>{a.name}</span><span class="small">{a.status}</span></li>
			{/each}
		</ul>
		<p class="small">Real accounts are only connected after all 7 safety tests pass and you sign off. Each will have a two-step Disconnect here.</p>
	</section>

	<section>
		<h2>AI spending</h2>
		<p>
			This month: <strong>US${data.ai.spentUsd.toFixed(4)}</strong> of US${data.ai.capUsd.toFixed(2)}
			{#if data.ai.capUsd > 0}({Math.floor(data.ai.percent)}%){/if}
		</p>
		{#if data.ai.capUsd <= 0}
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
				<form method="POST" action="?/aiBoost" class="grid boost-form" use:enhance={keep}>
					<p>
						Add US$1 to this month’s AI cap? It goes from US${data.ai.capUsd.toFixed(2)} to US${(data.ai.capUsd + 1).toFixed(2)},
						for this month only. Anthropic’s console limit still applies on top.
					</p>
					<label class="check"><input type="checkbox" name="confirm" value="yes" required /> Yes, allow US$1 more this month</label>
					<div><button>Add US$1</button></div>
				</form>
			</details>
		{/if}
		<form method="POST" action="?/aiCap" class="row" use:enhance={keep}>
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
	</section>

	<section>
		<h2>Account</h2>
		<p class="small">Logged in as {data.email}. Passkeys (Face ID / fingerprint) come in a later section; the email link stays as a backup.</p>
		<p class="small"><a href="/safety">Safety: activity log and actions waiting for your OK →</a></p>
	</section>
</main>

<style>
	main { max-width: 40rem; margin: 0 auto; padding: 0 1.25rem 1rem; }
	section { margin-top: 1.5rem; }
	h2 { margin: 0 0 0.5rem; }
	.panel { background: var(--panel); border: 1px solid var(--line); padding: 0.75rem 1rem; }
	.switch.paused { border-color: var(--hot); }
	.cats { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: 0 1rem; }
	.cats li { display: flex; justify-content: space-between; align-items: center; padding: 0.3rem 0; border-bottom: 1px solid var(--line); font-size: 0.9rem; }
	.cats li.off span { color: var(--muted); }
	.cats .toggle { font: inherit; font-size: 0.75rem; padding: 0.2rem 0.5rem; border-radius: var(--radius); border: 1px solid var(--line); background: var(--accent); color: var(--on-accent); cursor: pointer; min-width: 4.5rem; }
	.cats li.off .toggle { background: none; color: var(--muted); }
	.seg { display: grid; grid-template-columns: repeat(3, 1fr); border: 1px solid var(--line); }
	.seg.two { grid-template-columns: repeat(2, 1fr); margin-bottom: 0.5rem; }
	.seg button { background: none; color: var(--muted); border: none; padding: 0.6rem 0.4rem; font-family: var(--font-mono); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; cursor: pointer; }
	.seg button + button { border-left: 1px solid var(--line); }
	.seg button.on { background: var(--accent); color: var(--on-accent); }
	.row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: flex-end; }
	.grid { display: grid; gap: 0.6rem; }
	label { display: grid; gap: 0.25rem; font-size: 0.8rem; color: var(--muted); }
	input, select, textarea { font: inherit; font-size: 0.95rem; padding: 0.45rem 0.55rem; border: 1px solid var(--line); border-radius: var(--radius); color: var(--text); }
	button { font: inherit; font-size: 0.9rem; padding: 0.5rem 0.9rem; border: none; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); cursor: pointer; }
	button.stop { background: var(--hot); color: var(--on-hot); }
	.small { font-size: 0.85rem; color: var(--muted); }
	.warn { color: var(--danger); }
	.attention-text { color: var(--hot-text); }
	.note { background: var(--panel); border: 1px solid var(--line); padding: 0.6rem 0.9rem; }
	.accounts, .usage { list-style: none; padding: 0; margin: 0; }
	.accounts li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
	.usage li { padding: 0.2rem 0; font-size: 0.9rem; }
	.boost { margin: 0.5rem 0; }
	.boost summary { cursor: pointer; font-weight: 600; }
	.boost-form { margin-top: 0.5rem; padding: 0.6rem; border: 1px solid var(--line); }
	.boost-form p { margin: 0; font-size: 0.9rem; }
	.check { display: flex; gap: 0.4rem; align-items: center; font-size: 0.9rem; color: var(--text); }
</style>
