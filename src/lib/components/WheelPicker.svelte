<script lang="ts">
	// A time or a length of time (batch O-2: "Picker"), hours and minutes in 5-minute steps.
	// On a PC: two plain drop-downs. On a phone: a field showing the value; tap it and scroll
	// wheels like the iPhone alarm clock open in a sheet, the chosen rows lit. No wheel sits
	// open on the page. It sends one hidden form value:
	//   mode "duration": total minutes (e.g. 95), or nothing until you touch it if it starts empty
	//   mode "time":     "HH:MM" (e.g. "09:05")
	import { untrack } from 'svelte';
	import PickerSheet from './PickerSheet.svelte';
	import { guardWheel, wheelIntent } from '#lib/wheel-guard.ts';
	import { MINUTE_STEP, minutesToParts, partsToMinutes, partsToTime, range, timeToParts } from '#lib/wheel.ts';

	interface Props {
		name: string;
		mode: 'duration' | 'time';
		/** Minutes (duration) or "HH:MM" (time). Empty duration = "not set" until touched. */
		value?: number | string | null;
		/** Shown on the wheel when a duration starts empty (it isn't sent unless you move it). */
		placeholder?: number;
		label: string;
		/** The value in words (e.g. "1 h 30", "09:05", "not set"), for a folded field's summary. Can be bound. */
		display?: string;
		maxHours?: number;
	}
	let { name, mode, value = null, placeholder = 30, label, maxHours = 12, display = $bindable('') }: Props = $props();

	// svelte-ignore state_referenced_locally
	const start = mode === 'time' ? timeToParts(String(value ?? '')) : minutesToParts(value === null || value === '' ? placeholder : Number(value));
	let h = $state(start.h);
	let m = $state(start.m);
	// svelte-ignore state_referenced_locally
	let touched = $state(!(mode === 'duration' && (value === null || value === '')));

	// svelte-ignore state_referenced_locally
	const hours = mode === 'time' ? range(0, 23) : range(0, maxHours);
	const minutes = range(0, 60 - MINUTE_STEP, MINUTE_STEP);
	const out = $derived(!touched ? '' : mode === 'time' ? partsToTime(h, m) : String(partsToMinutes(h, m)));
	const pad = (n: number) => String(n).padStart(2, '0');
	$effect(() => {
		display = shown;
	});

	const ITEM = 40; // px, one row
	let hCol = $state<HTMLDivElement>();
	let mCol = $state<HTMLDivElement>();
	// The wheels only exist while their sheet is open: put them on the chosen rows as they appear.
	let open = $state(false);
	$effect(() => {
		const [hc, mc] = [hCol, mCol];
		if (hc && mc)
			untrack(() => {
				hc.scrollTo({ top: hours.indexOf(h) * ITEM });
				mc.scrollTo({ top: minutes.indexOf(m) * ITEM });
				hc.focus({ preventScroll: true });
				intent.arm();
			});
	});
	const shown = $derived(!touched ? 'not set' : mode === 'time' ? partsToTime(h, m) : h && m ? `${h} h ${m}` : h ? `${h} h` : `${m} min`);

	// Only your own touch, click or keys move the value (batch L-0, wheel-guard.ts).
	const intent = wheelIntent();
	let timer: ReturnType<typeof setTimeout> | undefined;
	function settle(col: 'h' | 'm', el: HTMLDivElement) {
		clearTimeout(timer);
		if (!intent.meant()) {
			// Not you (the page settling, a fold opening): back to the chosen value.
			const list = col === 'h' ? hours : minutes;
			timer = setTimeout(() => el.scrollTo({ top: list.indexOf(col === 'h' ? h : m) * ITEM }), 90);
			return;
		}
		timer = setTimeout(() => {
			const list = col === 'h' ? hours : minutes;
			const i = Math.max(0, Math.min(list.length - 1, Math.round(el.scrollTop / ITEM)));
			if (col === 'h' && h !== list[i]) (h = list[i]), (touched = true);
			if (col === 'm' && m !== list[i]) (m = list[i]), (touched = true);
		}, 90);
	}
	function pick(col: 'h' | 'm', v: number) {
		const el = col === 'h' ? hCol : mCol;
		const list = col === 'h' ? hours : minutes;
		if (col === 'h') h = v;
		else m = v;
		touched = true;
		el?.scrollTo({ top: list.indexOf(v) * ITEM, behavior: 'smooth' });
	}
	function key(e: KeyboardEvent, col: 'h' | 'm') {
		if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
		e.preventDefault();
		const list = col === 'h' ? hours : minutes;
		const cur = list.indexOf(col === 'h' ? h : m);
		const next = list[Math.max(0, Math.min(list.length - 1, cur + (e.key === 'ArrowUp' ? -1 : 1)))];
		pick(col, next);
	}
</script>

<input type="hidden" {name} value={out} />
<span class="pc" role="group" aria-label={label}>
	<select aria-label="{label}: hours" bind:value={h} onchange={() => (touched = true)}>
		{#each hours as v (v)}<option value={v}>{mode === 'time' ? pad(v) : v}</option>{/each}
	</select>
	<span class="sep">{mode === 'time' ? ':' : 'h'}</span>
	<select aria-label="{label}: minutes" bind:value={m} onchange={() => (touched = true)}>
		{#each minutes as v (v)}<option value={v}>{pad(v)}</option>{/each}
	</select>
	{#if mode === 'duration'}<span class="sep">min</span>{/if}
	{#if !touched}<span class="unset">(not set)</span>{/if}
</span>
<button type="button" class="phone field" aria-haspopup="dialog" aria-expanded={open} aria-label="{label}: {shown}. Tap to change" onclick={() => (open = true)}>
	<span class:unset={!touched}>{shown}</span><span class="arrow" aria-hidden="true">▾</span>
</button>
{#if open}
	<PickerSheet title={label} onclose={() => (open = false)}>
		<div class="wheel" role="group" aria-label={label} use:guardWheel={intent}>
			<div
				class="col"
				bind:this={hCol}
				onscroll={(e) => settle('h', e.currentTarget)}
				onkeydown={(e) => key(e, 'h')}
				tabindex="0"
				role="spinbutton"
				aria-label="{label}: hours"
				aria-valuenow={h}
				aria-valuemin={hours[0]}
				aria-valuemax={hours[hours.length - 1]}
			>
				<div class="pad"></div>
				{#each hours as v (v)}
					<button type="button" tabindex="-1" class:on={v === h} onclick={() => pick('h', v)}>{mode === 'time' ? pad(v) : v}</button>
				{/each}
				<div class="pad"></div>
			</div>
			<span class="sep">{mode === 'time' ? ':' : 'h'}</span>
			<div
				class="col"
				bind:this={mCol}
				onscroll={(e) => settle('m', e.currentTarget)}
				onkeydown={(e) => key(e, 'm')}
				tabindex="0"
				role="spinbutton"
				aria-label="{label}: minutes"
				aria-valuenow={m}
				aria-valuemin={0}
				aria-valuemax={55}
			>
				<div class="pad"></div>
				{#each minutes as v (v)}
					<button type="button" tabindex="-1" class:on={v === m} onclick={() => pick('m', v)}>{pad(v)}</button>
				{/each}
				<div class="pad"></div>
			</div>
			{#if mode === 'duration'}<span class="sep">min</span>{/if}
			{#if !touched}<span class="unset">(not set)</span>{/if}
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
		align-items: center; justify-content: space-between; gap: 0.5rem; width: 100%; max-width: 12rem; min-height: 2.75rem;
		padding: 0 0.7rem; cursor: pointer; font: inherit; font-size: var(--t-head); font-weight: 600; text-align: left;
		color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius);
	}
	.field[aria-expanded='true'] { border-color: var(--accent); box-shadow: 0 0 var(--lit) -4px var(--accent); }
	.field .arrow { color: var(--muted); font-size: var(--t-label); }
	select {
		min-height: var(--ctl); max-width: 100%; padding: 0 0.5rem; font: inherit; font-size: var(--t-body); cursor: pointer;
		color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius);
	}
	select:focus-visible, .field:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
	.pc { display: inline-flex; align-items: center; gap: 0.3rem; }
	@media (hover: none), (pointer: coarse) { .pc { display: none; } }
	.wheel { position: relative; display: inline-flex; align-items: center; gap: 0.25rem; }
	.col {
		height: 200px; width: 4rem; overflow-y: scroll; scroll-snap-type: y mandatory; scrollbar-width: none;
		border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel);
		mask-image: linear-gradient(transparent, #000 30%, #000 70%, transparent);
	}
	.col::-webkit-scrollbar { display: none; }
	.col:focus-visible { outline: 2px solid var(--accent); }
	.pad { height: 80px; }
	.col button {
		display: block; width: 100%; height: 40px; padding: 0; border: none; background: none; cursor: pointer;
		scroll-snap-align: center; font: inherit; font-size: var(--t-fig); font-variant-numeric: tabular-nums; color: var(--muted);
	}
	.col button.on { color: var(--accent-text); font-weight: 700; text-shadow: 0 0 var(--lit) var(--accent); }
	.sep { font-size: var(--t-small); color: var(--muted); }
	.unset { font-size: var(--t-small); color: var(--muted); font-style: italic; }
</style>
