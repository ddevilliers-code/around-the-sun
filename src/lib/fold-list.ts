// Batch Z-3: a screen whose sections are listed on the left, with the open one beside the list
// (Settings on a PC). The screen says which section is picked; each Fold asks here whether it is
// the one. On a phone nothing changes: every section is there, folded or open as you left it.
import { createContext } from 'svelte';

export interface FoldList {
	/** The section picked in the list. */
	readonly at: string;
	/** Is the list on screen (a PC)? Only then does picking open one and leave the rest away. */
	readonly on: boolean;
}

const [get, set] = createContext<FoldList>();
export const listFolds = set;
export function foldList(): FoldList | null {
	try {
		return get();
	} catch {
		return null; // an ordinary screen: no list
	}
}
