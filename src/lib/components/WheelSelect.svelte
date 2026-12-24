<script lang="ts">
	// One choice from a list (batch O-2: "Picker"). On a PC it's a plain drop-down. On a phone
	// it's a field showing the choice: tap it and a scroll wheel opens in a sheet, the chosen
	// row lit. No wheel sits open on the page. Sends the same form value either way.
	import { onMount, untrack } from 'svelte';
	import PickerSheet from './PickerSheet.svelte';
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

	const ITEM = 40; // px, one row
	let col = $state<HTMLDivElement>();
	const index = $derived(Math.max(0, options.findIndex((o) => o.value === value)));

	$effect(() => {
		display = options[index]?.label ?? '';
	});
	onMount(() => {
		if (!options.some((o) => o.value === value) && options.length) value = options[0].value;
	});
	// The wheel only exists while its sheet is open: put it on the chosen row as it appears.
	let open = $state(false);
	$effect(() => {
		const c = col;
		if (c)
			untrack(() => {
				c.scrollTo({ top: index * ITEM });
				c.focus({ preventScroll: true });
				intent.arm();
			});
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
<select class="pc" aria-label={label} bind:value>
	{#each options as o, i (o.value + i)}<option value={o.value}>{o.label}</option>{/each}
</select>
<button type="button" class="phone field" aria-haspopup="dialog" aria-expanded={open} aria-label="{label}: {options[index]?.label ?? ''}. Tap to change" onclick={() => (open = true)}>
	<span>{options[index]?.label ?? ''}</span><span class="arrow" aria-hidden="true">▾</span>
</button>
{#if open}
	<PickerSheet title={label} onclose={() => (open = false)}>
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
	</PickerSheet>
{/if}

<style>
	/* Batch O-2: a plain control on a PC; on a phone, a field that opens the wheel in a sheet. */
	.phone { display: none; }
	@media (hover: none), (pointer: coarse) {
		.pc { display: none; }
		.phone { display: flex; }
	}
	.field {
		align-items: center; justify-content: space-between; gap: 0.5rem; width: 100%; max-width: 18rem; min-height: 2.75rem;
		padding: 0 0.7rem; cursor: pointer; font: inherit; font-size: var(--t-head); font-weight: 600; text-align: left;
		color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius);
	}
	.field[aria-expanded='true'] { border-color: var(--accent); box-shadow: 0 0 var(--lit) -4px var(--accent); }
	.field .arrow { color: var(--muted); font-size: var(--t-label); }
	select {
		min-height: var(--ctl); max-width: 100%; padding: 0 0.5rem; font: inherit; font-size: var(--t-head); cursor: pointer;
		color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius);
	}
	select:focus-visible, .field:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
	.wheel {
		height: 200px; width: 100%; max-width: 18rem; overflow-y: scroll; scroll-snap-type: y mandatory; scrollbar-width: none;
		border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel);
		mask-image: linear-gradient(transparent, #000 30%, #000 70%, transparent);
	}
	.wheel::-webkit-scrollbar { display: none; }
	.wheel:focus-visible { outline: 2px solid var(--accent); }
	.pad { height: 80px; }
	.wheel button {
		display: block; width: 100%; height: 40px; padding: 0 0.6rem; border: none; background: none; cursor: pointer;
		scroll-snap-align: center; font: inherit; font-size: var(--t-head); color: var(--muted);
		white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center;
	}
	.wheel button.on { color: var(--accent-text); font-weight: 700; text-shadow: 0 0 var(--lit) var(--accent); }
</style>
