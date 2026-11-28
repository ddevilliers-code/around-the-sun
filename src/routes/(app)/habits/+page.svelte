<script lang="ts">
	import { enhance } from '$app/forms';
	import Notice from '#lib/components/Notice.svelte';
	import HabitForm from '#lib/components/HabitForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Switches flip straight away while they save.
	let flipped = $state<Record<string, boolean>>({});
	const flip = (key: string, on: boolean) => () => {
		flipped[key] = on;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			try {
				await update({ reset: false });
			} finally {
				delete flipped[key];
			}
		};
	};
	const isOn = (key: string, on: boolean) => flipped[key] ?? on;

	const routineLabel = (v: string) => data.routines.find((r) => r.value === v)?.label ?? v;
	const categoryName = (id: string) => data.categories.find((c) => c.id === id)?.name ?? '';
</script>

<main>
	<p><a href="/today">← Today</a></p>
	<h1>Habits</h1>
	<Notice {form} />

	<section>
		<h2>Your habits</h2>
		{#if data.active.length === 0}
			<p class="small">None yet. Switch some on below, or add your own.</p>
		{/if}
		<ul>
			{#each data.active as h (h.id)}
				<li>
					<div class="top">
						<span class="name">{h.name}</span>
						<span class="score">{h.consistency === null ? '–' : `${h.consistency}%`}</span>
					</div>
					<div class="meta">
						{routineLabel(h.routine)} · {h.schedule} · {categoryName(h.category_id)}{h.allowance_minutes ? ` · ${h.allowance_minutes} min` : ''}
					</div>
					<div class="dots" aria-label="Last 7 days">
						{#each h.week as d (d.day)}<span class="dot {d.state}" title="{d.day}: {d.state}"></span>{/each}
					</div>
					<details>
						<summary>Edit</summary>
						<form method="POST" action="?/update" class="edit" use:enhance={() => async ({ update }) => update({ reset: false })}>
							<input type="hidden" name="id" value={h.id} />
							<HabitForm categories={data.categories} routines={data.routines} goals={data.goals} habit={h} />
							<div class="buttons">
								<button>Save</button>
								<button formaction="?/active" name="on" value="false" class="plain">Switch off</button>
							</div>
						</form>
					</details>
				</li>
			{/each}
		</ul>
		<p class="small">The % is the last 4 weeks: days done ÷ days it was due (for “times a week”, weeks the target was met). Dots are the last 7 days.</p>
	</section>

	<section>
		<h2>Starter habits</h2>
		<p class="small">Switch on any you want. You can change them afterwards.</p>
		<ul class="library">
			{#each data.library as item (item.key)}
				{@const on = isOn(item.key, item.on)}
				<li>
					<form method="POST" action="?/library" use:enhance={flip(item.key, !on)}>
						<input type="hidden" name="key" value={item.key} />
						<input type="hidden" name="on" value={String(!on)} />
						<button class="switch" class:on role="switch" aria-checked={on} aria-label="{on ? 'Switch off' : 'Switch on'}: {item.name}">
							<span class="knob"></span>
						</button>
					</form>
					<span>{item.name} <span class="small">· {routineLabel(item.routine)}</span></span>
				</li>
			{/each}
		</ul>
	</section>

	<section>
		<h2>Add your own</h2>
		<form method="POST" action="?/add" class="edit" use:enhance>
			<HabitForm categories={data.categories} routines={data.routines} goals={data.goals} />
			<div class="buttons"><button>Add habit</button></div>
		</form>
	</section>

	{#if data.inactive.length}
		<section>
			<h2>Switched off</h2>
			<ul>
				{#each data.inactive as h (h.id)}
					<li class="off">
						<span>{h.name}</span>
						<form method="POST" action="?/active" use:enhance>
							<input type="hidden" name="id" value={h.id} />
							<input type="hidden" name="on" value="true" />
							<button class="plain">Switch back on</button>
						</form>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</main>

<style>
	main { max-width: 40rem; margin: 0 auto; padding: 0 1.5rem; }
	section { margin-top: 1.75rem; }
	ul { padding: 0; margin: 0; }
	li { list-style: none; padding: 0.6rem 0; border-bottom: 1px solid #eee7dc; }
	.top { display: flex; justify-content: space-between; }
	.name { font-weight: 500; }
	.score { font-weight: 600; color: #2f6b3a; }
	.meta, .small { font-size: 0.85rem; color: #4a5468; }
	.dots { display: flex; gap: 0.3rem; margin: 0.35rem 0; }
	.dot { width: 0.7rem; height: 0.7rem; border-radius: 50%; border: 1px solid #c9c2b6; }
	.dot.done { background: #2f6b3a; border-color: #2f6b3a; }
	.dot.missed { background: #f0e2e2; border-color: #e0b4b4; }
	.dot.today { border-color: #1f2a44; }
	.dot.not-due { opacity: 0.35; }
	summary { cursor: pointer; color: #4a5468; font-size: 0.9rem; }
	.edit { display: grid; gap: 0.6rem; margin-top: 0.5rem; }
	.buttons { display: flex; gap: 0.5rem; }
	button { font: inherit; padding: 0.45rem 0.9rem; border-radius: 0.5rem; border: none; background: #1f2a44; color: #fbf8f3; cursor: pointer; }
	button.plain { background: none; color: inherit; border: 1px solid #c9c2b6; font-size: 0.9rem; }
	.library li, li.off { display: flex; align-items: center; gap: 0.75rem; }
	li.off { justify-content: space-between; color: #4a5468; }
	.switch { width: 2.6rem; height: 1.5rem; border-radius: 1rem; padding: 0.15rem; background: #c9c2b6; display: flex; }
	.switch.on { background: #2f6b3a; justify-content: flex-end; }
	.knob { width: 1.2rem; height: 1.2rem; border-radius: 50%; background: #fbf8f3; display: block; }
</style>
