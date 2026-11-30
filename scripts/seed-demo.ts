// Fills Test Alice (TEST project only) with made-up, realistic data for screenshots
// and demos: tasks on Today and in the Dump, habits with ticks, goals, a work roster.
// Run: node scripts/seed-demo.ts   (it clears Test Alice's own data first)
import { adminClient, ensureTestUsers } from '../tests/test-supabase.ts';

const ids = await ensureTestUsers();
const uid = ids.alice;
const db = adminClient();

const tz = 'Australia/Adelaide';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
const add = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

for (const t of ['sync_links', 'google_events', 'habit_ticks', 'time_logs', 'tasks', 'habits', 'work_blocks', 'work_series', 'events', 'goals', 'day_plans']) {
	await db.from(t).delete().eq('user_id', uid);
}
await db.from('safety_settings').upsert({ user_id: uid, ai_paused: false });
await db.from('profiles').update({ work_mode: 'hybrid', time_zone: tz }).eq('id', uid);

const cats = Object.fromEntries(((await db.from('categories').select('id, name').eq('user_id', uid)).data ?? []).map((c) => [c.name, c.id as string]));

// Goals ladder
const g = async (title: string, level: string, cat: string, target: string, parent: string | null = null) =>
	((await db.from('goals').insert({ user_id: uid, title, level, category_id: cats[cat], target_date: target, parent_id: parent }).select('id').single()).data!.id as string);
const year = await g('Run a half marathon', 'year_1', 'Fitness', add(today, 300));
const quarter = await g('Run 10 km without stopping', 'quarter', 'Fitness', add(today, 80), year);
await g('Three runs a week', 'month', 'Fitness', add(today, 28), quarter);
const biz = await g('Launch the new website', 'quarter', 'Projects', add(today, 70));

// Today
const task = (o: Record<string, unknown>) => db.from('tasks').insert({ user_id: uid, ...o });
await task({ title: 'Finish the Henderson quote', category_id: cats.Work, rank: 'time_sensitive', planned_for: today, is_frog: true, estimate_minutes: 90, goal_id: biz });
await task({ title: 'Book the dentist', category_id: cats.Health, rank: 'important', planned_for: today, estimate_minutes: 15, day_order: 0 });
await task({ title: 'Clean the house', category_id: cats.Home, rank: 'less_important', planned_for: today, estimate_minutes: 180, day_order: 1 });
await task({ title: 'Reply to 10 emails', category_id: cats.Admin, rank: 'important', planned_for: today, estimate_minutes: 40, quantity: 10, day_order: 2 });
await task({ title: 'Pay the electricity bill', category_id: cats.Money, rank: 'time_sensitive', planned_for: today, done_at: new Date().toISOString() });

// The Dump: sorted, dated, and to sort
await task({ title: 'Call the accountant', category_id: cats.Money, rank: 'important', estimate_minutes: 20 });
await task({ title: 'Buy printer ink', category_id: cats['Errands & shopping'], rank: 'less_important', estimate_minutes: 15 });
await task({ title: 'Plan the website launch post', category_id: cats.Projects, rank: 'important', estimate_minutes: 60, goal_id: biz });
await task({ title: 'Renew car rego', category_id: cats.Admin, rank: 'time_sensitive', due_date: add(today, 4) });
await task({ title: "Mum's birthday dinner", category_id: cats.Family, rank: 'important', due_date: add(today, 12) });
await task({ title: 'Bins out', category_id: cats.Home, rank: 'less_important', due_date: add(today, 1), repeat_kind: 'weekly', repeat_anchor: add(today, 1) });
await task({ title: 'Research standing desks', source: 'voice', ai_suggestion: { category_id: cats.Work, rank: 'less_important', due_date: null, quantity: null, question: null, flags: [] } });
await task({ title: 'Ask Sam about the wedding playlist', source: 'voice', ai_suggestion: { category_id: cats['Friends & social'], rank: 'important', due_date: null, quantity: null, question: 'Which wedding: Jo or Sam?', flags: [] } });

// Habits (some ticked today)
const h = async (name: string, routine: string, cat: string, allowance: number, days: number[] | null = null) =>
	((await db.from('habits').insert({ user_id: uid, name, routine, category_id: cats[cat], allowance_minutes: allowance, repeat_kind: days ? 'days' : 'daily', repeat_days: days }).select('id').single()).data!.id as string);
const water = await h('Glass of water on waking', 'morning', 'Health', 1);
const stretch = await h('Stretch', 'morning', 'Fitness', 5);
await h('Workout', 'morning', 'Fitness', 90, [1, 2, 3, 4, 5]);
await h('10-minute walk', 'midday', 'Fitness', 10);
const read = await h('Read 10 minutes', 'night', 'Growth & learning', 10);
await h('Floss', 'night', 'Health', 2);
const ticks = [];
for (let i = 0; i < 21; i++) {
	const d = add(today, -i);
	if (i === 0 || i % 4 !== 1) ticks.push({ user_id: uid, habit_id: water, day: d, rating: 3 });
	if (i > 0 && i % 3 !== 0) ticks.push({ user_id: uid, habit_id: stretch, day: d, rating: 3 });
	if (i > 0 && i % 2 === 0) ticks.push({ user_id: uid, habit_id: read, day: d, rating: 3 });
}
await db.from('habit_ticks').insert(ticks);

// Calendar: an event today, a weekly shift roster, a one-off work block
await db.from('events').insert({ user_id: uid, title: 'Physio', category_id: cats.Health, day: today, starts: '16:00', ends: '17:00' });
await db.from('events').insert({ user_id: uid, title: 'Coffee with Henry', category_id: cats['Friends & social'], day: add(today, 3), starts: '10:00', ends: '11:00' });
const series = (await db.from('work_series').insert({ user_id: uid, kind: 'shift', title: 'Support work', category_id: cats.Work, starts: '09:00', ends: '15:00', every: 'weekly', weekdays: [2, 3, 4], start_day: add(today, 1) }).select('id').single()).data!.id;
for (let i = 1; i <= 35; i++) {
	const d = add(today, i);
	const wd = ((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
	if ([2, 3, 4].includes(wd)) await db.from('work_blocks').insert({ user_id: uid, kind: 'shift', title: 'Support work', category_id: cats.Work, day: d, starts: '09:00', ends: '15:00', series_id: series });
}
await db.from('work_blocks').insert({ user_id: uid, kind: 'own', title: 'Website build', category_id: cats.Work, day: today, minutes: 120 });

console.log(`Demo data ready for Test Alice (${today}).`);
