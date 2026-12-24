<script lang="ts">
	import PageHead from '#lib/components/PageHead.svelte';
	import { enhance } from '$app/forms';
	import { keepForm } from '#lib/forms.ts';
	import { goneFrom, KEEP_DAYS, localDate } from '#lib/deleted.ts';
	import { shortDate } from '#lib/days.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const when = (iso: string) => shortDate(localDate(iso, data.timeZone));
</script>

<main class="page narrow">
	<PageHead title="Recently deleted" back={{ href: '/settings', label: 'Settings' }} />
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
						<button class="sm" aria-label="Restore {it.title}">Restore</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</main>

<style>
	.small { font-size: var(--t-body); color: var(--muted); }
	.note { background: var(--panel); border: 1px solid var(--line); padding: 0.6rem 0.9rem; }
	.mono { display: block; font-family: var(--font-mono); font-size: var(--t-small); color: var(--muted); letter-spacing: 0.06em; }
	ul { list-style: none; padding: 0; margin: 1rem 0 0; }
	li { display: flex; gap: 0.75rem; align-items: center; padding: 0.55rem 0; border-bottom: 1px solid var(--line); }
	.grow { flex: 1; min-width: 0; overflow-wrap: anywhere; }
</style>
