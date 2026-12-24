// Batch Z-1 (24 Dec 2026): one frame for the whole app. Release 1 of 3 (Z-1 the frame, Z-2 the
// day, Z-3 the areas), from the plan Dave approved on 24 Dec 2026.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { inventory, serverFiles, type Inventory } from './frame-inventory.ts';

const BEFORE = 'tests/frame-before.json';

// The list of what every screen could do and reach before the first change (commit 8b468e8).
// It is written once, on purpose, with FRAME_RECORD=1; a normal run only reads it.
if (process.env.FRAME_RECORD) {
	it('records what every screen can do and reach', async () => {
		writeFileSync(BEFORE, JSON.stringify(await inventory(), null, '\t') + '\n');
		expect(existsSync(BEFORE)).toBe(true);
	}, 120_000);
}

describe('nothing is lost: every action and every link from before the frame is still there', () => {
	const before = JSON.parse(readFileSync(BEFORE, 'utf8')) as Inventory;
	let now: Inventory;
	it('reads the code', async () => {
		now = await inventory();
		// The screens' server files were found (their lists of actions are the reference).
		expect(serverFiles().filter((f) => f.includes('/(app)/')).length).toBeGreaterThan(20);
		expect(Object.keys(before).length).toBeGreaterThan(20);
	}, 120_000);
	it('every screen is still a screen', () => {
		expect(Object.keys(before).filter((s) => !now[s])).toEqual([]);
	});
	it('every screen still has every action it had', () => {
		const lost = Object.entries(before).flatMap(([s, was]) => was.actions.filter((a) => !now[s]?.actions.includes(a)).map((a) => `${s}: ${a}`));
		expect(lost).toEqual([]);
	});
});
