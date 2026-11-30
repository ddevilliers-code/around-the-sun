<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const when = (iso: string) =>
		new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
</script>

<main>
	<h1>Safety</h1>

	{#if form?.message}<p class="note" role="status">{form.message}</p>{/if}

	<section class="switch" class:paused={data.paused}>
		<h2>Pause all AI and syncs</h2>
		{#if data.paused}
			<p><strong>Paused.</strong> No agent can do anything until you switch it back on.</p>
			<form method="POST" action="?/resume"><button>Switch AI and syncs back on</button></form>
		{:else}
			<p>AI and syncs are on.</p>
			<form method="POST" action="?/pause"><button class="stop">Pause everything</button></form>
		{/if}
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
			<p class="small">80% of this month’s AI budget is used.</p>
		{/if}
		{#if data.ai.baseCapUsd > 0}
			<p class="small">
				Your monthly cap: US${data.ai.baseCapUsd.toFixed(2)}{#if data.ai.boostUsd > 0}, plus US${data.ai.boostUsd.toFixed(2)} added this month (back to US${data.ai.baseCapUsd.toFixed(2)} on {data.ai.resetsOn}){/if}.
			</p>
			<details class="boost">
				<summary>+ US$1 this month</summary>
				<form method="POST" action="?/aiBoost" class="boost-form">
					<p>
						Add US$1 to this month’s AI cap? It goes from US${data.ai.capUsd.toFixed(2)} to US${(data.ai.capUsd + 1).toFixed(2)},
						for this month only. Anthropic’s console limit still applies on top.
					</p>
					<label class="check"><input type="checkbox" name="confirm" value="yes" required /> Yes, allow US$1 more this month</label>
					<button>Add US$1</button>
				</form>
			</details>
		{/if}
		<form method="POST" action="?/aiCap" class="cap">
			<label>Monthly cap (US$) <input type="number" name="cap" min="0" max="1000" step="0.01" value={data.ai.capUsd} /></label>
			<button>Save</button>
		</form>
		{#if data.ai.byFeature.length}
			<ul class="usage">
				{#each data.ai.byFeature as f (f.feature)}
					<li>{f.feature.replace('_', ' ')}: {f.calls} call{f.calls === 1 ? '' : 's'} · {f.tokens.toLocaleString()} tokens · US${f.cost.toFixed(4)}</li>
				{/each}
			</ul>
		{/if}
		<p class="small">
			Model: {data.ai.model}, US${data.ai.price.inputPerMTok.toFixed(2)} per million input tokens and US${data.ai.price.outputPerMTok.toFixed(2)} per million output tokens
			(source: {data.ai.priceSource}). The cap resets on the 1st (UTC). The pause switch above also stops all AI.
		</p>
	</section>

	<section>
		<h2>Waiting for your OK</h2>
		{#if data.proposals.length === 0}
			<p class="small">Nothing waiting.</p>
		{/if}
		{#each data.proposals as p (p.id)}
			<article>
				<p><strong>{p.summary}</strong> <span class="small">({p.agent} agent)</span></p>
				{#if p.status === 'confirmed'}
					<p class="small">You confirmed this, but it was held back (paused).</p>
					<form method="POST" action="?/run" class="row">
						<input type="hidden" name="id" value={p.id} />
						<button>Run now</button>
						<button formaction="?/reject" class="plain">Cancel it</button>
					</form>
				{:else if p.expired}
					<p class="small">Expired. It can't run. Silence is never a yes.</p>
				{:else if p.confirmations_needed === 2 && p.confirmations_given === 1}
					<form method="POST" action="?/confirm" class="second">
						<input type="hidden" name="id" value={p.id} />
						<input type="hidden" name="step" value="2" />
						<p class="warn">Second step: this is a destructive action. Type <strong>confirm</strong> to go ahead.</p>
						<input name="typed" autocomplete="off" aria-label="Type confirm" />
						<div class="row">
							<button>Give second OK</button>
							<button formaction="?/reject" class="plain">No, cancel</button>
						</div>
					</form>
				{:else}
					<p class="small">
						Needs {p.confirmations_needed === 2 ? 'two OKs (destructive)' : 'your OK'}. Expires {when(p.expires_at)}.
					</p>
					<form method="POST" action="?/confirm" class="row">
						<input type="hidden" name="id" value={p.id} />
						<input type="hidden" name="step" value="1" />
						<button>{p.confirmations_needed === 2 ? 'OK (step 1 of 2)' : 'OK, do it'}</button>
						<button formaction="?/reject" class="plain">No</button>
					</form>
				{/if}
			</article>
		{/each}
	</section>

	<section>
		<h2>Try a practice action</h2>
		<p class="small">The practice agent does nothing real. It's here so you can see the safety rules work.</p>
		<form method="POST" action="?/practice" class="row">
			<button name="action" value="practice.say_hello" class="plain">Say hello (runs straight away)</button>
			<button name="action" value="practice.pretend_change" class="plain">Pretend change (needs 1 OK)</button>
			<button name="action" value="practice.pretend_delete" class="plain">Pretend delete (needs 2 OKs)</button>
		</form>
	</section>

	<section>
		<h2>Activity log</h2>
		<p class="small">Everything agents did or tried to do. Entries can't be edited or deleted.</p>
		{#if data.log.length === 0}<p class="small">Nothing yet.</p>{/if}
		<ul>
			{#each data.log as e (e.id)}
				<li>
					<span class="small">{when(e.at)}</span> · <strong>{e.agent}</strong> · {e.action} ·
					<span class="result {e.result}">{e.result}</span>
					{#if e.detail}<br /><span class="small">{e.detail}</span>{/if}
				</li>
			{/each}
		</ul>
	</section>
</main>

<style>
	main { max-width: 40rem; margin: 2rem auto 4rem; padding: 0 1.5rem; }
	section { margin-top: 2rem; }
	article { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.75rem 1rem; margin-bottom: 0.75rem; }
	.switch { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.5rem 1rem 1rem; }
	.switch.paused { border-color: var(--danger); }
	.row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.second { display: grid; gap: 0.5rem; }
	button, input { font: inherit; padding: 0.5rem 0.9rem; border-radius: var(--radius); border: 1px solid var(--line); }
	button { background: var(--accent); color: var(--on-accent); border: none; cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid var(--line); }
	button.stop { background: var(--danger); }
	ul { list-style: none; padding: 0; }
	li { padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
	.small { font-size: 0.9rem; color: var(--muted); }
	.boost { margin: 0.5rem 0; }
	.boost summary { cursor: pointer; color: var(--text); font-weight: 600; }
	.boost-form { display: grid; gap: 0.5rem; margin-top: 0.5rem; padding: 0.6rem; border: 1px solid var(--line); border-radius: var(--radius); }
	.boost-form p { margin: 0; font-size: 0.9rem; }
	.boost-form .check { display: flex; gap: 0.4rem; align-items: center; font-size: 0.9rem; }
	.cap { display: flex; gap: 0.5rem; align-items: flex-end; flex-wrap: wrap; }
	.cap label { display: grid; gap: 0.2rem; font-size: 0.85rem; }
	.usage li { border: none; padding: 0.2rem 0; font-size: 0.9rem; }
	.note { background: var(--panel); padding: 0.6rem 0.9rem; border-radius: var(--radius); }
	.warn { color: var(--danger); }
	.result.blocked, .result.failed { color: var(--danger); }
	.result.done { color: var(--accent-text); }
</style>
