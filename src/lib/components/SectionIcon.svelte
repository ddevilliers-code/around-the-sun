<script lang="ts">
	// The section icons (moved here from the old tab bar, batch H-0; Food is new).
	let { icon, size = 22 }: { icon: string; size?: number } = $props();
</script>

<svg class="sec-icon" width={size} height={size} viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
	{#if icon === 'today'}
		<rect x="7" y="7" width="8" height="8" /><path d="M11 2 V5 M11 17 V20 M2 11 H5 M17 11 H20 M4.6 4.6 L6.3 6.3 M15.7 15.7 L17.4 17.4 M4.6 17.4 L6.3 15.7 M15.7 6.3 L17.4 4.6" />
	{:else if icon === 'plan'}
		<path d="M3 4 H9 V18 H3 Z M13 4 H19 V18 H13 Z" /><path d="M9 11 H13 M11 9 L13 11 L11 13" />
	{:else if icon === 'calendar'}
		<rect x="3" y="5" width="16" height="14" /><path d="M3 9 H19 M7 3 V6 M15 3 V6" /><rect x="6" y="12" width="3" height="3" fill="currentColor" />
	{:else if icon === 'habits'}
		<rect x="3" y="3" width="6" height="6" /><rect x="13" y="3" width="6" height="6" fill="currentColor" /><rect x="3" y="13" width="6" height="6" fill="currentColor" /><rect x="13" y="13" width="6" height="6" />
	{:else if icon === 'food'}
		<path d="M3 11 H19 C19 15.5 15.5 18.5 11 18.5 C6.5 18.5 3 15.5 3 11 Z" /><path d="M8 7 C8 5.5 9 5.5 9 4 M12 7 C12 5.5 13 5.5 13 4" />
	{:else if icon === 'money'}
		<rect x="2" y="5" width="18" height="12" /><circle cx="11" cy="11" r="3" /><path d="M5 8 V8.5 M17 13.5 V14" />
	{:else if icon === 'capture'}
		<path d="M11 3 V13 M6.5 8.5 L11 13 L15.5 8.5" /><path d="M3 14 V19 H19 V14" />
	{:else if icon === 'review'}
		<path d="M4 11 A7 7 0 1 0 6.5 5.6" /><path d="M3 3 V7 H7" /><path d="M8 11 L10.5 13.5 L14.5 9" />
	{:else if icon === 'tasks'}
		<path d="M8 6 H19 M8 11 H19 M8 16 H19" /><rect x="3" y="5" width="2" height="2" fill="currentColor" /><rect x="3" y="10" width="2" height="2" fill="currentColor" /><rect x="3" y="15" width="2" height="2" fill="currentColor" />
	{:else if icon === 'settings'}
		<path d="M3 6 H19 M3 11 H19 M3 16 H19" /><rect x="6" y="4" width="3" height="4" fill="currentColor" /><rect x="13" y="9" width="3" height="4" fill="currentColor" /><rect x="8" y="14" width="3" height="4" fill="currentColor" />
	{:else if icon === 'safety'}
		<path d="M11 2.5 L18.5 5 V11 C18.5 15 15.5 18 11 19.5 C6.5 18 3.5 15 3.5 11 V5 Z" /><path d="M7.5 11 L10 13.5 L14.5 8.5" />
	{:else if icon === 'dev'}
		<path d="M8 6 L3 11 L8 16 M14 6 L19 11 L14 16" />
	{:else if icon === 'more'}
		<rect x="3" y="9.5" width="3" height="3" fill="currentColor" /><rect x="9.5" y="9.5" width="3" height="3" fill="currentColor" /><rect x="16" y="9.5" width="3" height="3" fill="currentColor" />
	{:else}
		<rect x="3" y="3" width="16" height="16" /><rect x="7" y="7" width="8" height="8" /><rect x="10" y="10" width="2" height="2" fill="currentColor" />
	{/if}
</svg>
