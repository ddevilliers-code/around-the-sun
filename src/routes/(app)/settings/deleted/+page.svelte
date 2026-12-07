<script lang="ts">
	import { enhance } from '$app/forms';
	import { keepForm } from '#lib/forms.ts';
	import { goneFrom, KEEP_DAYS, localDate } from '#lib/deleted.ts';
	import { shortDate } from '#lib/days.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const when = (iso: string) => shortDate(localDate(iso, data.timeZone));
</script>

<main>
	<p class="back"><a href="/settings">← Settings</a></p>
	<h1>Recently deleted</h1>
	<p class="small">
		Deleted tasks and calendar events wait here for {KEEP_DAYS} days, then they’re removed for good (only after a checked backup, so they’re still in your backups). Restore puts one back where it was.
	</p>
	{#if form?.message}<p class="note" role="status">{form.message}</p>{/if}

	{#if data.items === null}
		<p class="note">Couldn’t load your deleted items. Nothing is lost: try again in a moment.</p>
	{:else if data.items.length === 0}
		<p class="small">Nothing deleted.</p>
	{:else}
		<ul>
			{#each data.items as it (it.kind + it.id)}
				<li>
					<div class="grow">
						<span>{it.title}</span>
						<span class="mono">{it.kind === 'event' ? `EVENT${it.day ? ` · ${shortDate(it.day).toUpperCase()}` : ''}` : 'TASK'} · DELETED {when(it.deleted_at).toUpperCase()} · GONE FROM {shortDate(goneFrom(it.deleted_at, data.timeZone)).toUpperCase()}</span>
					</div>
					<form method="POST" action="?/restore" use:enhance={keepForm}>
						<input type="hidden" name="id" value={it.id} />
						<input type="hidden" name="kind" value={it.kind} />
						<button class="plain" aria-label="Restore {it.title}">Restore</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</main>

<style>
	main { max-width: 52rem; margin: 0 auto; padding: 0 1.25rem 1rem; }
	.back { margin: 0.5rem 0 0; font-size: 0.85rem; }
	.small { font-size: 0.85rem; color: var(--muted); }
	.note { background: var(--panel); border: 1px solid var(--line); padding: 0.6rem 0.9rem; }
	.mono { display: block; font-family: var(--font-mono); font-size: 0.75rem; color: var(--muted); letter-spacing: 0.06em; }
	ul { list-style: none; padding: 0; margin: 1rem 0 0; }
	li { display: flex; gap: 0.75rem; align-items: center; padding: 0.55rem 0; border-bottom: 1px solid var(--line); }
	.grow { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	button { font: inherit; font-size: 0.85rem; padding: 0.45rem 0.85rem; min-height: 2rem; border: 1px solid var(--line); border-radius: var(--radius); background: none; color: var(--text); cursor: pointer; }
</style>
