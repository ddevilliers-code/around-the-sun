<script lang="ts">
	// One scroll wheel in place of a dropdown (ADD-LATER item 19), like the time wheels.
	// Scroll, tap a choice, or use the arrow keys. Sends the same form value a dropdown did.
	import { onMount } from 'svelte';

	interface Props {
		name: string;
		options: { value: string; label: string }[];
		/** The chosen value ('' = nothing chosen yet, e.g. "Pick…"). Can be bound. */
		value?: string;
		label: string;
	}
	let { name, options, value = $bindable(''), label }: Props = $props();
	const uid = $props.id();

	const ITEM = 32; // px, one row
	let col = $state<HTMLDivElement>();
	const index = $derived(Math.max(0, options.findIndex((o) => o.value === value)));

	onMount(() => {
		if (!options.some((o) => o.value === value) && options.length) value = options[0].value;
		col?.scrollTo({ top: index * ITEM });
	});

	let timer: ReturnType<typeof setTimeout> | undefined;
	function settle() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (!col) return;
			const i = Math.max(0, Math.min(options.length - 1, Math.round(col.scrollTop / ITEM)));
			if (options[i] && options[i].value !== value) value = options[i].value;
		}, 90);
	}
	function pick(i: number) {
		value = options[i].value;
		col?.scrollTo({ top: i * ITEM, behavior: 'smooth' });
	}
	function key(e: KeyboardEvent) {
		if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
		e.preventDefault();
		pick(Math.max(0, Math.min(options.length - 1, index + (e.key === 'ArrowUp' ? -1 : 1))));
	}
</script>

<input type="hidden" {name} {value} />
<div
	class="wheel"
	bind:this={col}
	onscroll={settle}
	onkeydown={key}
	tabindex="0"
	role="listbox"
	aria-label={label}
	aria-activedescendant="{uid}-{index}"
>
	<div class="pad"></div>
	{#each options as o, i (o.value + i)}
		<button type="button" tabindex="-1" role="option" id="{uid}-{i}" aria-selected={i === index} class:on={i === index} onclick={() => pick(i)}>{o.label}</button>
	{/each}
	<div class="pad"></div>
</div>

<style>
	.wheel {
		height: 96px; width: 100%; max-width: 18rem; overflow-y: scroll; scroll-snap-type: y mandatory; scrollbar-width: none;
		border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel);
		mask-image: linear-gradient(transparent, #000 30%, #000 70%, transparent);
	}
	.wheel::-webkit-scrollbar { display: none; }
	.wheel:focus-visible { outline: 2px solid var(--accent); }
	.pad { height: 32px; }
	button {
		display: block; width: 100%; height: 32px; padding: 0 0.6rem; border: none; background: none; cursor: pointer;
		scroll-snap-align: center; font: inherit; font-size: 0.9rem; color: var(--muted);
		white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center;
	}
	button.on { color: var(--text); font-weight: 700; }
</style>
