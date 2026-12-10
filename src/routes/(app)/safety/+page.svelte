<script lang="ts">
	import type { PageProps } from './$types';
	import Fold from '#lib/components/Fold.svelte';

	let { data, form }: PageProps = $props();

	const when = (iso: string) =>
		new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
</script>

<main>
	<h1>Safety</h1>

	{#if form?.message}<p class="note" role="status">{form.message}</p>{/if}

	<p class="small">
		{#if data.paused}<strong class="warn">AI and syncs are paused.</strong>{:else}AI and syncs are on.{/if}
		The pause switch and AI spending are in <a href="/settings">Settings</a>.
	</p>

	<Fold key="safety-waiting" title="Waiting for your OK" note={data.proposals.length ? `// ${data.proposals.length} waiting` : ''} class="wide" keep>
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
	</Fold>

	<!-- Folded away until wanted (batch I-0): they're for testing the safety rules, not daily use. -->
	<Fold key="safety-practice" title="Practice (for testing)" open={false}>
		<p class="small">The practice agent does nothing real. It's here so you can see the safety rules work.</p>
		<form method="POST" action="?/practice" class="row">
			<button name="action" value="practice.say_hello" class="plain">Say hello (runs straight away)</button>
			<button name="action" value="practice.pretend_change" class="plain">Pretend change (needs 1 OK)</button>
			<button name="action" value="practice.pretend_delete" class="plain">Pretend delete (needs 2 OKs)</button>
		</form>
	</Fold>

	<Fold key="safety-log" title="Activity log" class="wide">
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
	</Fold>
</main>

<style>
	main { max-width: 40rem; margin: 2rem auto 4rem; padding: 0 1.5rem; }
	main > :global(.fold.wide) { margin-top: 2rem; }
	article { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.75rem 1rem; margin-bottom: 0.75rem; }
	.switch { border: 1px solid var(--line); border-radius: var(--radius); padding: 0.5rem 1rem 1rem; }
	.switch.paused { border-color: var(--danger); }
	.row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.second { display: grid; gap: 0.5rem; }
	button, input { font: inherit; padding: 0.5rem 0.9rem; border-radius: var(--radius); border: 1px solid var(--line); }
	button { background: var(--accent); color: var(--on-accent); border: none; cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid var(--line); }
	ul { list-style: none; padding: 0; }
	li { padding: 0.5rem 0; border-bottom: 1px solid var(--line); }
	.small { font-size: 0.9rem; color: var(--muted); }
	.note { background: var(--panel); padding: 0.6rem 0.9rem; border-radius: var(--radius); }
	.warn { color: var(--danger); }
	.result.blocked, .result.failed { color: var(--danger); }
	.result.done { color: var(--accent-text); }
</style>
