<script lang="ts">
	// Batch O-1 (Dave, 10 Dec 2026): the look is built from parts, and every part fits every
	// other. Tap a choice: the whole app changes straight away, then it's saved to your
	// profile (so it follows you to your other devices). Starting points and Shuffle on top.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import Mark from './Mark.svelte';
	import SectionIcon from './SectionIcon.svelte';
	import { PARTS, PART_NAMES, PRESETS, applyParts, describeParts, isParts, modeOf, parseParts, partsCookie, presetOf, shuffleParts, type LookParts, type PartName } from '#lib/appearance.ts';

	/** The saved mix, as the eight words (e.g. "green.forest.clean.small.lit.soft.bars.roomy"). */
	let { saved }: { saved: string } = $props();

	let picked = $state<LookParts | null>(null);
	const shown = $derived(picked ?? parseParts(saved));
	const light = $derived(modeOf(shown) === 'light');
	const preset = $derived(presetOf(shown));
	const combos = PART_NAMES.reduce((n, p) => n * PARTS[p].options.length, 1).toLocaleString('en-AU');
	const withPart = (part: PartName, value: string) => partsCookie({ ...shown, [part]: value });

	/** The small colour square on the accent and background choices. */
	function swatch(part: PartName, o: (typeof PARTS)[PartName]['options'][number]): string | null {
		if (part === 'accent' && 'dark' in o) return light ? o.light : o.dark;
		if (part === 'base' && 'bg' in o) return o.bg;
		return null;
	}

	const apply: SubmitFunction = ({ formData }) => {
		const bits = String(formData.get('parts') ?? '').split('.');
		const p = Object.fromEntries(PART_NAMES.map((n, i) => [n, bits[i]]));
		if (bits.length === PART_NAMES.length && isParts(p)) {
			picked = p;
			applyParts(document.documentElement, p);
		}
		return async ({ result, update }) => {
			await update({ reset: false });
			// If the save didn't work, go back to what's saved so the screen doesn't lie.
			if (result.type !== 'success') applyParts(document.documentElement, parseParts(saved));
			picked = null;
		};
	};
	/** Shuffle rolls a new mix at the moment you press it. */
	const roll = (e: MouseEvent) => ((e.currentTarget as HTMLButtonElement).value = partsCookie(shuffleParts()));

	// The preview's done marks can be tapped (they save nothing).
	let demo = $state([true, false]);
</script>

<form method="POST" action="?/look" use:enhance={apply} class="builder">
	<p class="small">Every part fits every other part ({combos} mixes). Tap a choice: the whole app changes straight away and is saved for all your devices.</p>

	<div class="group">
		<span class="gl" id="look-start">Start from</span>
		<div class="opts" role="group" aria-labelledby="look-start">
			{#each Object.keys(PRESETS) as name (name)}
				<button name="parts" value={partsCookie(PRESETS[name])} class:on={preset === name} aria-pressed={preset === name}>{name}</button>
			{/each}
			<button name="parts" value={partsCookie(shown)} onclick={roll}>Shuffle</button>
		</div>
	</div>

	{#each PART_NAMES as part (part)}
		<div class="group">
			<span class="gl" id="look-{part}">{PARTS[part].label}</span>
			<div class="opts" role="group" aria-labelledby="look-{part}">
				{#each PARTS[part].options as o (o.value)}
					{@const sw = swatch(part, o)}
					<button name="parts" value={withPart(part, o.value)} class:on={shown[part] === o.value} aria-pressed={shown[part] === o.value}>
						{#if sw}<span class="sw" style:background={sw} aria-hidden="true"></span>{/if}{o.label}
					</button>
				{/each}
			</div>
			{#if part === 'icons' && shown.icons === 'bars'}<p class="small">Bars go with the new menu in the next update. Until then the menu shows Line icons.</p>{/if}
		</div>
	{/each}
</form>

<div class="preview" aria-label="Preview">
	<span class="gl">Preview (tap the marks)</span>
	<div class="row">
		<Mark on={demo[0]} label="Example task one" onclick={() => (demo[0] = !demo[0])} type="button" />
		<span class="t">A done task</span>
		<Mark on={demo[1]} label="Example task two" onclick={() => (demo[1] = !demo[1])} type="button" />
		<span class="t">One to do</span>
	</div>
	<div class="row">
		<span class="go">Main button</span>
		<span class="need">Needs you</span>
		<span class="icons"><SectionIcon icon="today" /><SectionIcon icon="calendar" /><SectionIcon icon="money" /></span>
	</div>
	<p class="small">Your mix: {describeParts(shown)}</p>
</div>

<style>
	.builder { display: grid; gap: 0.9rem; }
	.group { display: grid; gap: 0.35rem; min-width: 0; }
	.gl { font-size: 0.75rem; font-weight: 600; color: var(--muted); }
	.opts { display: flex; flex-wrap: wrap; gap: 0.35rem; }
	.opts button {
		display: flex; align-items: center; gap: 0.45rem; min-height: 2.5rem; padding: 0 0.75rem; cursor: pointer;
		font: inherit; font-size: 0.82rem; font-weight: 600; color: var(--text);
		background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius);
	}
	.opts button.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); box-shadow: 0 0 var(--lit) -2px var(--accent); }
	.opts button:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; }
	.sw { width: 0.85rem; height: 0.85rem; flex: none; border-radius: 2px; border: 1px solid color-mix(in srgb, var(--text) 35%, transparent); }
	.small { margin: 0; font-size: 0.8rem; color: var(--muted); }
	.preview { display: grid; gap: 0.6rem; margin-top: 1rem; padding: 0.8rem; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
	.row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
	.t { font-size: 0.9rem; font-weight: 600; margin-right: 0.6rem; }
	.go { padding: 0.45rem 0.9rem; border-radius: var(--radius); background: var(--accent); color: var(--on-accent); font-weight: 700; font-size: 0.85rem; box-shadow: 0 0 var(--lit) -2px var(--accent); }
	.need { padding: 0.45rem 0.9rem; border-radius: var(--radius); border: 1px solid var(--hot); color: var(--hot-text); font-weight: 700; font-size: 0.85rem; }
	.icons { display: flex; gap: 0.5rem; color: var(--accent-text); }
</style>
