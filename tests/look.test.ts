// The look: day blocks, the model setting, and the "no pill shapes" rule (no database needed).
import { describe, expect, it, afterEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dayBlocks, minutesNowIn } from '../src/lib/day-blocks.ts';
import { aiModel, DEFAULT_MODEL } from '../src/lib/server/ai/pricing.ts';

describe('Day-blocks strip', () => {
	const events = [{ title: 'Dentist', starts: '10:00:00', ends: '11:00:00' }];

	it('one block per waking hour, with done / fixed / now / free', () => {
		const blocks = dayBlocks('07:00', '22:00', events, 13 * 60 + 42); // 1:42pm
		expect(blocks).toHaveLength(15);
		expect(blocks[0]).toMatchObject({ hour: 7, state: 'past' });
		expect(blocks[3]).toMatchObject({ hour: 10, state: 'past' }); // the dentist is already over
		expect(blocks[6]).toMatchObject({ hour: 13, state: 'now' });
		expect(blocks[7]).toMatchObject({ hour: 14, state: 'free' });
	});

	it('a future event shows as fixed, with its title', () => {
		const later = [{ title: 'Gym', starts: '18:30', ends: '19:30' }];
		const blocks = dayBlocks('07:00', '22:00', later, 9 * 60);
		expect(blocks.find((b) => b.hour === 18)).toMatchObject({ state: 'fixed', label: 'Gym' });
		expect(blocks.find((b) => b.hour === 19)).toMatchObject({ state: 'fixed', label: 'Gym' });
	});

	it('a changed day (overslept to 10am) starts later', () => {
		expect(dayBlocks('10:00', '22:00', [], null)[0].hour).toBe(10);
	});

	it('the time "now" is worked out where the person lives', () => {
		// 13:29 UTC on 28 Nov = 23:59 in Adelaide (summer)
		expect(minutesNowIn('Australia/Adelaide', new Date('2026-11-28T13:29:00Z'))).toBe(23 * 60 + 59);
	});
});

describe('AI model is a setting, and an unpriced model is refused', () => {
	const before = process.env.ANTHROPIC_MODEL;
	afterEach(() => {
		if (before === undefined) delete process.env.ANTHROPIC_MODEL;
		else process.env.ANTHROPIC_MODEL = before;
	});

	it('defaults to Haiku 5.5', () => {
		delete process.env.ANTHROPIC_MODEL;
		expect(aiModel()).toBe(DEFAULT_MODEL);
		expect(DEFAULT_MODEL).toBe('claude-haiku-5-5');
	});

	it('a model with no known price is refused, never guessed', () => {
		process.env.ANTHROPIC_MODEL = 'some-unpriced-model';
		expect(() => aiModel()).toThrow(/no known price/);
	});
});

describe('Look rules: no pill shapes', () => {
	const root = resolve(import.meta.dirname, '..', 'src');
	const files: string[] = [];
	const walk = (dir: string) => {
		for (const f of readdirSync(dir)) {
			const p = join(dir, f);
			if (statSync(p).isDirectory()) walk(p);
			else if (/\.(svelte|css)$/.test(f)) files.push(p);
		}
	};
	walk(root);

	it('no fully rounded corners (pills or circles) anywhere in the app', () => {
		const offenders = files.filter((f) => /border-radius:\s*(50%|9{3,}px|[1-9]\d*(\.\d+)?rem|[5-9]px|\d{2,}px)/.test(readFileSync(f, 'utf8')));
		expect(offenders).toEqual([]);
	});

	it('no hard-coded colours outside the theme file', () => {
		const offenders = files
			.filter((f) => !f.endsWith('theme.css'))
			.filter((f) => /#[0-9a-fA-F]{6}\b/.test(readFileSync(f, 'utf8')));
		expect(offenders).toEqual([]);
	});
});
