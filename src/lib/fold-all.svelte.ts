// "Collapse all / Expand all" (batch N-1, Dave: "close all the tabs with little arrows so
// there's not as much to see"). Every Fold counts itself here while it's on screen and listens
// for the button. Remembering each fold's choice on this device is still the Fold's own job.

export const foldAll = $state({ folds: 0, stamp: 0, open: true });

/** Open or close every fold on the screen. */
export function setAllFolds(open: boolean): void {
	foldAll.open = open;
	foldAll.stamp += 1;
}
