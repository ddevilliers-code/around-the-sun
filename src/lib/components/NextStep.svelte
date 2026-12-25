<script lang="ts">
	// Batch Z-2: each stage of the day ends with one next step
	// (Capture → Plan → Do → Review: sort the new ones, start my day, wrap up the day, tomorrow is set).
	// A quiet bar that takes you there: the word NEXT, what to do, an arrow. It is a link, never a
	// second filled button, so a screen still has one thing to press. With `done` it is a plain
	// line saying the stage is finished, with a tick and its words (never colour alone).
	interface Props {
		title: string;
		/** A few quiet words after the title. */
		note?: string;
		href?: string;
		done?: boolean;
	}
	let { title, note = '', href, done = false }: Props = $props();
</script>

{#if done || !href}
	<p class="next-step done"><span class="lbl">{done ? 'Done' : 'Next'}</span><span class="what"><b>{title}</b>{#if note}<span class="note">{` · ${note}`}</span>{/if}</span>{#if done}<span class="arrow" aria-hidden="true">✓</span>{/if}</p>
{:else}
	<a class="next-step" {href}><span class="lbl">Next</span><span class="what"><b>{title}</b>{#if note}<span class="note">{` · ${note}`}</span>{/if}</span><span class="arrow" aria-hidden="true">→</span></a>
{/if}

<style>
	.next-step { display: flex; align-items: center; gap: var(--gap-3); box-sizing: border-box; min-height: var(--ctl-lg); margin: var(--gap-3) 0 0; padding: 0.3rem 0.5rem 0.3rem 0.9rem; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); color: var(--text); text-decoration: none; font-size: var(--t-body); }
	a.next-step:hover { border-color: var(--accent); }
	a.next-step:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
	.lbl { flex: none; font-family: var(--font-mono); font-size: var(--t-label); font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--accent-text); }
	.what { flex: 1; min-width: 0; }
	.note { color: var(--muted); }
	.arrow { flex: none; display: grid; place-items: center; width: var(--ctl-sm); height: var(--ctl-sm); border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel-2); color: var(--text); }
	a.next-step:hover .arrow { border-color: var(--accent); color: var(--accent-text); }
	.done .arrow { border-color: var(--accent); color: var(--accent-text); }
</style>
