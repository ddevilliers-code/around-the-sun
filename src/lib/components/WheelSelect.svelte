<script lang="ts">
	// One scroll wheel in place of a dropdown (ADD-LATER item 19), like the time wheels.
	// Scroll, tap a choice, or use the arrow keys. Sends the same form value a dropdown did.
	import { onMount } from 'svelte';
	import { guardWheel, wheelIntent } from '#lib/wheel-guard.ts';

	interface Props {
		name: string;
		options: { value: string; label: string }[];
		/** The chosen value ('' = nothing chosen yet, e.g. "Pick…"). Can be bound. */
		value?: string;
		label: string;
		/** The chosen choice's words, for a folded field's summary. Can be bound. */
		display?: string;
	}
	let { name, options, value = $bindable(''), label, display = $bindable('') }: Props = $props();
	const uid = $props.id();

	const ITEM = 32; // px, one row
	let col = $state<HTMLDivElement>();
	const index = $derived(Math.max(0, options.findIndex((o) => o.value === value)));

	$effect(() => {
		display = options[index]?.label ?? '';
	});
	onMount(() => {
		if (!options.some((o) => o.value === value) && options.length) value = options[0].value;
		// Inside a folded field the wheel starts hidden: put it in place again when it opens.
		const ro = new ResizeObserver(() => col?.scrollTo({ top: index * ITEM }));
		if (col) ro.observe(col);
		col?.scrollTo({ top: index * ITEM });
		return () => ro.disconnect();
	});

	// Only your own touch, click or keys move the value (batch L-0, wheel-guard.ts).
	const intent = wheelIntent();
	let timer: ReturnType<typeof setTimeout> | undefined;
	function settle() {
		if (!intent.meant()) {
			// Not you (the page settling, a fold opening): back to the chosen value.
			clearTimeout(timer);
			timer = setTimeout(() => col?.scrollTo({ top: index * ITEM }), 90);
			return;
		}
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
	use:guardWheel={intent}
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
		height: 160px; width: 100%; max-width: 18rem; overflow-y: scroll; scroll-snap-type: y mandatory; scrollbar-width: none;
		border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel);
		mask-image: linear-gradient(transparent, #000 30%, #000 70%, transparent);
	}
	.wheel::-webkit-scrollbar { display: none; }
	.wheel:focus-visible { outline: 2px solid var(--accent); }
	.pad { height: 64px; }
	button {
		display: block; width: 100%; height: 32px; padding: 0 0.6rem; border: none; background: none; cursor: pointer;
		scroll-snap-align: center; font: inherit; font-size: 0.9rem; color: var(--muted);
		white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center;
	}
	button.on { color: var(--accent-text); font-weight: 700; text-shadow: 0 0 var(--lit) var(--accent); }
</style>
