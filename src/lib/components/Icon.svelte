<script lang="ts">
	// Small line icons drawn in code (they look the same on every phone, unlike emoji).
	interface Props {
		name: 'tag' | 'flag' | 'calendar' | 'pen' | 'bin' | 'check' | 'sun' | 'timer' | 'stop' | 'back' | 'mic' | 'paste' | 'plus' | 'sort' | 'resort' | 'play' | 'dots' | 'focus' | 'left' | 'right';
		size?: number;
	}
	let { name, size = 18 }: Props = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
	{#if name === 'tag'}
		<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" />
	{:else if name === 'flag'}
		<path d="M4 22V4" /><path d="M4 4h12l-2 4 2 4H4" />
	{:else if name === 'calendar'}
		<rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" />
	{:else if name === 'pen'}
		<path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
	{:else if name === 'bin'}
		<path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M6 6l1 14h10l1-14" />
	{:else if name === 'check'}
		<path d="M20 6 9 17l-5-5" />
	{:else if name === 'sun'}
		<circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
	{:else if name === 'timer'}
		<circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" />
	{:else if name === 'stop'}
		<rect x="6" y="6" width="12" height="12" rx="1" />
	{:else if name === 'back'}
		<path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
	{:else if name === 'mic'}
		<rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" />
	{:else if name === 'paste'}
		<rect x="5" y="4" width="14" height="18" rx="1" /><path d="M9 2h6v4H9zM9 11h6M9 15h6" />
	{:else if name === 'plus'}
		<path d="M12 5v14M5 12h14" />
	{:else if name === 'sort'}
		<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" />
	{:else if name === 'resort'}
		<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" /><path d="M4 3v5h5" /><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" /><path d="M20 21v-5h-5" />
	{:else if name === 'play'}
		<path d="M8 5v14l11-7z" fill="currentColor" />
	{:else if name === 'dots'}
		<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3" />
	{:else if name === 'focus'}
		<circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2.5" />
	{:else if name === 'left'}
		<path d="M19 12H5M11 6l-6 6 6 6" />
	{:else if name === 'right'}
		<path d="M5 12h14M13 6l6 6-6 6" />
	{/if}
</svg>
