<script lang="ts">
	// The section wheel (batch H-0, Dave, 3 Dec 2026): one button at the bottom shows where
	// you are; tap it and a wheel like the iPhone alarm's slides up with every section.
	// Tap a section to go there (or scroll and press Go). Escape or a tap outside closes it.
	// Same scroll-and-snap idea as the time wheels (WheelSelect), with bigger rows.
	import { tick } from 'svelte';
	import { goto, afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { SECTIONS, sectionOf } from '#lib/sections.ts';
	import SectionIcon from './SectionIcon.svelte';

	let { toSortCount = 0, favourites = [] }: { toSortCount?: number; favourites?: string[] } = $props();
	// Batch M-0: up to 3 favourite sections sit beside the button (not the one you're in).
	const favs = $derived(SECTIONS.filter((s) => favourites.includes(s.href) && s.href !== here.href));

	const ROW = 48; // px, one row
	const here = $derived(sectionOf(page.url.pathname));
	let open = $state(false);
	let wheel = $state<HTMLDivElement>();
	let index = $state(0);

	async function show() {
		open = true;
		index = SECTIONS.findIndex((s) => s.href === here.href);
		await tick();
		wheel?.scrollTo({ top: index * ROW });
		wheel?.focus();
	}
	const close = () => (open = false);
	afterNavigate(close);

	let timer: ReturnType<typeof setTimeout> | undefined;
	function settle() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (wheel) index = Math.max(0, Math.min(SECTIONS.length - 1, Math.round(wheel.scrollTop / ROW)));
		}, 80);
	}
	function key(e: KeyboardEvent) {
		if (e.key === 'Escape') return close();
		if (e.key === 'Enter') return void goto(SECTIONS[index].href);
		if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
		e.preventDefault();
		index = Math.max(0, Math.min(SECTIONS.length - 1, index + (e.key === 'ArrowUp' ? -1 : 1)));
		wheel?.scrollTo({ top: index * ROW, behavior: 'smooth' });
	}
</script>

{#if open}
	<button type="button" class="backdrop" aria-label="Close the section wheel" onclick={close}></button>
	<div class="sheet" role="dialog" aria-modal="true" aria-label="Go to a section">
		<div class="wheel" bind:this={wheel} onscroll={settle} onkeydown={key} tabindex="0" role="listbox" aria-label="Sections">
			<div class="pad"></div>
			{#each SECTIONS as s, i (s.href)}
				<a href={s.href} role="option" aria-selected={i === index} class:on={i === index} class:here={s.href === here.href} tabindex="-1">
					<SectionIcon icon={s.icon} size={20} />
					<span>{s.label}</span>
					{#if s.icon === 'plan' && toSortCount > 0}<span class="badge" aria-label="{toSortCount} to sort">{toSortCount}</span>{/if}
				</a>
			{/each}
			<div class="pad"></div>
		</div>
		<div class="row">
			<button type="button" class="quiet" onclick={close}>Close</button>
			<button type="button" class="go" onclick={() => goto(SECTIONS[index].href)}>Go to {SECTIONS[index].label}</button>
		</div>
	</div>
{/if}

<nav class="bar" class:with-favs={favs.length > 0} aria-label="Main">
	<!-- All favourites sit to the left: the right side is kept for the Ask button. -->
	{#each favs as f (f.href)}
		<a class="fav" href={f.href} aria-label={f.label} title={f.label}><SectionIcon icon={f.icon} size={20} /></a>
	{/each}
	<button type="button" class="current" aria-haspopup="dialog" aria-expanded={open} onclick={() => (open ? close() : show())}>
		<SectionIcon icon={here.icon} />
		<span>{here.label}</span>
		<svg class="chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 8 L6 4 L10 8" /></svg>
		{#if here.icon !== 'plan' && toSortCount > 0}<span class="badge" aria-label="{toSortCount} to sort">{toSortCount}</span>{/if}
	</button>
</nav>

<style>
	.bar {
		position: fixed; left: 0; right: 0; bottom: 0; z-index: 4;
		display: flex; justify-content: center; align-items: center; gap: 0.5rem;
		background: var(--nav-bg); border-top: 1px solid var(--line);
		padding: 0.45rem 0 max(0.45rem, env(safe-area-inset-bottom));
	}
	.current {
		position: relative; display: flex; align-items: center; gap: 0.55rem; min-height: 2.9rem; min-width: 12rem; justify-content: center;
		padding: 0 1.2rem; border: 1px solid var(--accent); border-radius: var(--radius); background: var(--nav-on); color: var(--accent-text);
		font: inherit; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; cursor: pointer;
	}
	.chev { opacity: 0.8; }
	.fav {
		display: grid; place-items: center; width: 2.9rem; height: 2.9rem; flex: none;
		border: 1px solid var(--line); border-radius: var(--radius); color: var(--muted); background: var(--panel);
	}
	.fav:hover, .fav:focus-visible { color: var(--text); border-color: var(--accent); }
	/* On a phone, favourites + the button fill the left and leave room for Ask on the right. */
	@media (max-width: 600px) {
		.bar.with-favs { justify-content: flex-start; padding-left: 0.6rem; padding-right: 6.5rem; }
		.bar.with-favs .current { min-width: 0; flex: 1; padding: 0 0.6rem; }
	}
	.backdrop { position: fixed; inset: 0; z-index: 6; border: none; padding: 0; background: var(--backdrop, rgba(0, 0, 0, 0.45)); cursor: default; }
	.sheet {
		position: fixed; left: 50%; bottom: 0; z-index: 7; transform: translateX(-50%);
		width: min(26rem, 100%); box-sizing: border-box; padding: 1rem 1rem max(1rem, env(safe-area-inset-bottom));
		background: var(--bg); border: 1px solid var(--line); border-bottom: none; border-radius: var(--radius) var(--radius) 0 0;
		animation: rise 0.18s ease-out;
	}
	@keyframes rise {
		from { transform: translate(-50%, 1.5rem); opacity: 0; }
		to { transform: translate(-50%, 0); opacity: 1; }
	}
	@media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
	.wheel {
		height: 240px; overflow-y: scroll; scroll-snap-type: y mandatory; scrollbar-width: none;
		border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel);
		mask-image: linear-gradient(transparent, #000 28%, #000 72%, transparent);
	}
	.wheel::-webkit-scrollbar { display: none; }
	.wheel:focus-visible { outline: 2px solid var(--accent); }
	.pad { height: 96px; }
	.wheel a {
		position: relative; display: flex; align-items: center; justify-content: center; gap: 0.6rem; height: 48px;
		scroll-snap-align: center; color: var(--muted); text-decoration: none; font-size: 1.05rem;
	}
	.wheel a.on { color: var(--text); font-weight: 700; }
	.wheel a.here span:first-of-type::after { content: ' ·'; color: var(--accent-text); }
	.row { display: flex; gap: 0.6rem; margin-top: 0.8rem; }
	.row button { flex: 1; min-height: 2.75rem; font: inherit; border-radius: var(--radius); cursor: pointer; }
	.quiet { background: none; border: 1px solid var(--line); color: var(--text); }
	.go { border: none; background: var(--accent); color: var(--on-accent); font-weight: 600; }
	.badge {
		min-width: 1.1rem; height: 1.1rem; padding: 0 0.2rem; box-sizing: border-box;
		display: inline-grid; place-items: center; background: var(--hot); color: var(--on-hot);
		font-family: var(--font-mono); font-size: 0.75rem;
	}
	.current .badge { position: absolute; top: -0.45rem; right: -0.45rem; }
</style>
