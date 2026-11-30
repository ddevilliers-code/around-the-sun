-- 0013_look.sql  ·  Around the Sun  ·  Settings: Sci-fi or Clean look (Dave, 30 Nov 2026)
-- Safe to run more than once.
-- TO UNDO: alter table public.profiles drop column if exists look;

alter table public.profiles
  add column if not exists look text not null default 'sci-fi'
    check (look in ('sci-fi', 'clean'));
