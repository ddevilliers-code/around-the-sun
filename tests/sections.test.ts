// The menu's list of areas (batch H-0; a console menu since batch O-2). No database needed.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { SECTIONS, sectionOf } from '../src/lib/sections.ts';

describe('The menu', () => {
	it('lists every section, each with a screen that exists', () => {
		// Batch O-3: the four stages first, then the areas. Batch P-1: fewer areas.
		expect(SECTIONS.map((s) => s.label)).toEqual(['Capture', 'Plan', 'Do', 'Review', 'Body & Mind', 'Money']);
		for (const s of SECTIONS) expect(existsSync(resolve(import.meta.dirname, '..', 'src/routes/(app)', `.${s.href}`, '+page.svelte')), s.href).toBe(true);
	});

	it('knows which section a page belongs to', () => {
		expect(sectionOf('/food').label).toBe('Body & Mind');
		expect(sectionOf('/food/recipes/123').label).toBe('Body & Mind');
		expect(sectionOf('/habits').label).toBe('Body & Mind');
		expect(sectionOf('/goals/abc').label).toBe('Body & Mind');
		expect(sectionOf('/life/workout').label).toBe('Body & Mind');
		expect(sectionOf('/calendar').label).toBe('Plan'); // the Scheduled tab
		expect(sectionOf('/invoices/abc').label).toBe('Money'); // Invoices open from Money → Business (batch D-1)
		expect(sectionOf('/money').label).toBe('Money');
		expect(sectionOf('/plan').label).toBe('Plan'); // the task list and day planner sit in Plan
		expect(sectionOf('/plan/review').label).toBe('Review'); // the longest match wins
		expect(sectionOf('/review').label).toBe('Review'); // the weekly review
		expect(sectionOf('/week').label).toBe('Plan');
		expect(sectionOf('/today').label).toBe('Do');
		expect(sectionOf('/focus').label).toBe('Do');
		expect(sectionOf('/planet').label).toBe('Do'); // not "Plan"
		expect(sectionOf('/settings').label).toBe('Do');
	});
});
