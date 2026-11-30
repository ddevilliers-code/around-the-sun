-- 0011_settings.sql  ·  Around the Sun  ·  Section 1 (Core & Look): Settings screen
-- Personal settings on the profile: look (dark / light / follow phone), work mode,
-- pay cycle, and food likes and dislikes. Row-level security on profiles already
-- limits everyone to their own row. Safe to run more than once.
--
-- TO UNDO: run these lines:
--   alter table public.profiles drop column if exists theme, drop column if exists work_mode,
--     drop column if exists pay_cycle, drop column if exists pay_anchor,
--     drop column if exists food_likes, drop column if exists food_dislikes;

alter table public.profiles
  add column if not exists theme text not null default 'system'
    check (theme in ('system', 'dark', 'light')),
  add column if not exists work_mode text not null default 'employee'
    check (work_mode in ('employee', 'self_employed', 'hybrid')),
  add column if not exists pay_cycle text not null default 'fortnightly'
    check (pay_cycle in ('weekly', 'fortnightly', 'monthly')),
  -- A known payday, so the app can work out the next ones.
  add column if not exists pay_anchor date,
  add column if not exists food_likes text not null default '' check (char_length(food_likes) <= 1000),
  add column if not exists food_dislikes text not null default '' check (char_length(food_dislikes) <= 1000);
