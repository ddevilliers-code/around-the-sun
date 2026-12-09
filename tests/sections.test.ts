// Batch H-0: the section wheel's list (no database needed).
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { SECTIONS, sectionOf } from '../src/lib/sections.ts';

describe('The section wheel', () => {
	it('lists every section, each with a screen that exists', () => {
		expect(SECTIONS.map((s) => s.label)).toEqual(['Today', 'Plan', 'Calendar', 'Habits', 'Goals', 'Food', 'Money']);
		for (const s of SECTIONS) expect(existsSync(resolve(import.meta.dirname, '..', 'src/routes/(app)', `.${s.href}`, '+page.svelte')), s.href).toBe(true);
	});

	it('knows which section a page belongs to', () => {
		expect(sectionOf('/food').label).toBe('Food');
		expect(sectionOf('/food/recipes/123').label).toBe('Food');
		expect(sectionOf('/invoices/abc').label).toBe('Money'); // Invoices open from Money → Business (batch D-1)
		expect(sectionOf('/money').label).toBe('Money');
		expect(sectionOf('/plan/review').label).toBe('Plan');
		expect(sectionOf('/planet').label).toBe('Today'); // not "Plan"
		expect(sectionOf('/settings').label).toBe('Today');
	});
});
