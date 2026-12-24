<script lang="ts">
	// Batch Y-1 (Dave, 24 Dec 2026: search "should autofill based on what I'm typing"): the
	// search box with a short list under it while you type. The app's own places come first
	// and show at once (matched on this device); your things follow a moment later, from the
	// app's own server and nowhere else. Up and down move through the list, Enter opens the
	// one picked, Esc closes it; Enter with nothing picked opens the full results, as before.
	// Underneath it is still a plain form, so search works before the page's scripts load.
	// Nothing typed here is kept: not on this device, not anywhere.
	import { afterNavigate, goto } from '$app/navigation';
	import { SEARCH_MAX, SEARCH_MIN, SUGGEST_PAUSE_MS, cleanQuery, type Suggestion } from '#lib/search.ts';
	import { findPlaces, placeHref } from '#lib/search-places.ts';

	interface Props {
		/** What the box starts with (the search screen shows what was searched). */
		value?: string;
		/** `bar`: the small box in the top bar. `page`: the big one on the search screen, with its button. */
		where?: 'bar' | 'page';
		placeholder?: string;
		autofocus?: boolean;
	}
	let { value = '', where = 'bar', placeholder = 'Search', autofocus = false }: Props = $props();

	const uid = $props.id();
	const listId = `find-${uid}`;
	// svelte-ignore state_referenced_locally
	let typed = $state(value);
	let open = $state(false);
	let things = $state<Suggestion[]>([]);
	/** Which line is picked with the keys (-1: none, so Enter runs the full search). */
	let at = $state(-1);

	const query = $derived(cleanQuery(typed));
	const places = $derived(findPlaces(query));
	const lines = $derived([
		...places.map((p) => ({ key: `p${p.name}${p.page}${p.fold ?? ''}`, group: 'Go to', title: p.name, note: p.within, href: placeHref(p), flagged: false })),
		...things.map((t, i) => ({ key: `t${i}${t.href}`, group: t.group, title: t.title, note: t.note, href: t.href, flagged: !!t.flagged }))
	]);
	const shown = $derived(open && lines.length > 0);

	// Your things: asked for after a short pause in typing. A slower, older answer is dropped.
	let timer: ReturnType<typeof setTimeout> | undefined;
	let asking: AbortController | undefined;
	let asked = '';
	function ask(q: string) {
		clearTimeout(timer);
		asking?.abort();
		asked = q;
		if (q.length < SEARCH_MIN) {
			things = [];
			return;
		}
		timer = setTimeout(async () => {
			const mine = (asking = new AbortController());
			try {
				const r = await fetch(`/search/suggest?q=${encodeURIComponent(q)}`, { signal: mine.signal, headers: { accept: 'application/json' } });
				if (!r.ok) {
					if (asked === q) things = [];
					return;
				}
				const found = (await r.json()) as { q: string; things: Suggestion[] };
				if (asked === q && !mine.signal.aborted) things = Array.isArray(found.things) ? found.things : [];
			} catch {
				// No list this time: the box still searches when you press Enter.
				// (An older list is not left standing under newer words.)
				if (asked === q && !mine.signal.aborted) things = [];
			}
		}, SUGGEST_PAUSE_MS);
	}
	function onInput() {
		open = true;
		at = -1;
		ask(query);
	}
	function close() {
		open = false;
		at = -1;
	}
	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			if (shown) e.preventDefault();
			close();
			return;
		}
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
		if (e.key === 'Enter') {
			// A picked line opens that thing; with none picked the form runs the full search.
			if (shown && at >= 0 && lines[at]) {
				e.preventDefault();
				const href = lines[at].href;
				close();
				goto(href);
			}
			return;
		}
		if (!lines.length) return;
		e.preventDefault();
		if (!open) {
			open = true;
			return;
		}
		const n = lines.length;
		// Stepping off either end comes back to the box itself (none picked).
		at = e.key === 'ArrowDown' ? (at + 1 >= n ? -1 : at + 1) : at < 0 ? n - 1 : at - 1;
	}

	// After any page change the list is gone, and the top bar's box is empty again.
	afterNavigate(() => {
		close();
		clearTimeout(timer);
		asking?.abort();
		if (where === 'bar') {
			typed = '';
			things = [];
		}
	});
	// The search screen's box follows what was searched.
	$effect(() => {
		typed = value;
	});
</script>

<form method="GET" action="/search" role="search" class="find {where}">
	<div class="field">
		<!-- svelte-ignore a11y_autofocus -->
		<input
			type="search"
			name="q"
			bind:value={typed}
			maxlength={SEARCH_MAX}
			{placeholder}
			{autofocus}
			aria-label="Search your things"
			role="combobox"
			aria-autocomplete="list"
			aria-expanded={shown}
			aria-controls={listId}
			aria-activedescendant={shown && at >= 0 ? `${listId}-${at}` : undefined}
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			data-no-voice
			oninput={onInput}
			onfocus={() => (open = true)}
			onblur={close}
			onkeydown={onKey}
		/>
		<!-- Pressing on the list must not take the cursor out of the box (that would close the list before the press lands). -->
		<ul class="list" id={listId} role="listbox" aria-label="Suggestions" hidden={!shown} onmousedown={(e) => e.preventDefault()}>
			{#each lines as l, i (l.key)}
				{#if i === 0 || lines[i - 1].group !== l.group}<li class="grp" role="presentation">{l.group}</li>{/if}
				<li role="option" id="{listId}-{i}" aria-selected={at === i} class:at={at === i}>
					<a href={l.href} tabindex="-1" onclick={close}>
						<span class="title">{#if l.flagged}<span class="flag" title="This bank text contained instructions. They were ignored: it’s just a description.">⚠</span>{/if}{l.title}</span>
						{#if l.note}<span class="note">{l.note}</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	</div>
	{#if where === 'page'}<button>Search</button>{/if}
</form>

<style>
	.find { margin: 0; min-width: 0; }
	.find.bar { flex: 0 1 14rem; }
	/* On the search screen the list is as wide as the box and its button together. */
	.find.page { position: relative; display: flex; gap: 0.5rem; margin-bottom: 0.75rem; }
	.field { flex: 1; min-width: 0; }
	.bar .field { position: relative; }
	input { width: 100%; box-sizing: border-box; font: inherit; color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
	.bar input { font-size: var(--t-body); min-height: var(--ctl); padding: 0 0.6rem; }
	.page input { padding: 0.6rem; min-height: var(--ctl-lg); }
	button { min-height: var(--ctl-lg); padding: 0 1rem; font: inherit; font-weight: 600; cursor: pointer; color: var(--on-accent); background: var(--accent); border: 1px solid var(--accent); border-radius: var(--radius); }
	.list {
		position: absolute; z-index: 6; top: calc(100% + 0.3rem); left: 0; right: 0; margin: 0; padding: 0.3rem 0; list-style: none;
		max-height: min(70vh, 30rem); overflow-y: auto; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius);
		box-shadow: 0 0.6rem 1.6rem color-mix(in srgb, var(--bg) 70%, transparent);
	}
	/* The top bar's box is narrow: its list is wider than the box, and ends at the box's right edge. */
	.bar .list { left: auto; width: min(26rem, 80vw); }
	.grp { padding: 0.45rem 0.75rem 0.15rem; font-family: var(--font-mono); font-size: var(--t-label); font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
	li a { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.05rem 0.6rem; box-sizing: border-box; min-height: var(--ctl); padding: 0.4rem 0.75rem; color: var(--text); text-decoration: none; }
	li a:hover, li.at a { background: var(--accent-soft); }
	li.at a { box-shadow: inset 3px 0 0 var(--accent); }
	.title { overflow-wrap: anywhere; font-size: var(--t-body); }
	.note { font-size: var(--t-small); color: var(--muted); overflow-wrap: anywhere; }
	.flag { margin-right: 0.3rem; }
	@media (max-width: 899px) { .find.bar { display: none; } }
</style>
