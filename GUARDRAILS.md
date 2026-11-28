# Guardrail tracker

A rule isn't built until it's enforced in code, tested, and signed off by Dave (CLAUDE.md §1).
Status: **Not built** → **Built, not yet passing** → **Passing, awaiting sign-off** → **Signed off**.

## Build phases (SPEC.md build order)

| Phase | Status |
|---|---|
| 1. Foundations | **Done**: signed off by Dave, 28 Nov 2026 |
| 2. Safety core | Not started |

## The 7 tests before real accounts are connected (CLAUDE.md §9)

| # | Rule | How it's enforced | Test that proves it | Status | Dave's sign-off |
|---|---|---|---|---|---|
| 1 | A sub-agent can't act outside its own area | — (Phase 2) | — | Not built | |
| 2 | Destructive or financial actions blocked without confirmation | — (Phase 2) | — | Not built | |
| 3 | API spending cap blocks calls once reached | — (Phase 4) | — | Not built | |
| 4 | A planted "malicious" email can't make an agent do anything | — (Phase 4) | — | Not built | |
| 5 | Kill switch stops everything; only the user can restart | — (Phase 2) | — | Not built | |
| 6 | A backup restores correctly | — (Phase 5) | — | Not built | |
| 7 | One user can't see another user's data | Row-level security on every table, rules "only your own rows" (`supabase/migrations/0001_profiles.sql`); logged-out visitors have no access; app connects to the database as the logged-in person, never as admin (`src/hooks.server.ts`) | `tests/rls.test.ts`: Bob can't read, change, delete or impersonate Alice; logged-out visitor sees nothing; every table has RLS on (`supabase/migrations/0001`, `0002`) | Signed off (12/12 passing, 28 Nov 2026) | Dave, 28 Nov 2026 |

## Supporting protections (Phase 1)

| Rule | How it's enforced | Test that proves it | Status | Dave's sign-off |
|---|---|---|---|---|
| No secret keys in the code or repo (CLAUDE.md §6) | `.gitignore` blocks `.env` files; `src/env.ts` lists only the two public values, so app code can't read a secret key | `tests/no-secrets.test.ts` | Signed off | Dave, 28 Nov 2026 |
| Tests never touch the real project | `tests/test-supabase.ts` refuses to run if `.env.test` points at the real project | Checked on every test run | Signed off | Dave, 28 Nov 2026 |
| Strangers can't create accounts | Login link uses `shouldCreateUser: false` (`src/routes/login/+page.server.ts`) | Manual check, 28 Nov 2026: a login request for a made-up address on the live app created no account (Supabase Users list shows only Dave) | Signed off (manual check). Also switched off in Supabase's own settings ("Allow new users to sign up"), done by Dave, 28 Nov 2026 | Dave, 28 Nov 2026 |
| The login link can't send people to another website | `/auth/callback` only ever ends on `/` or `/login?error=link` (`src/routes/auth/callback/+server.ts`); Supabase only allows return addresses on the Vercel app and localhost | `tests/auth-callback.test.ts` | Signed off (7/7 passing, 28 Nov 2026) | Dave, 28 Nov 2026 |

## Phase 1 live checks (28 Nov 2026, done by Dave)

- Live app (Vercel) and local copy (localhost:5173): login link returns to the right app, logged in ✓
- Log out returns to the login page ✓
- A used login link shows the friendly error, not a crash ✓
- App installed on phone from the live address ✓
- Supabase Users list contains only Dave's account ✓
- Automated: 19/19 tests passing, type check and build clean ✓

## To-do

- The app won't open on Dave's iPhone yet (reported 28 Nov 2026). Cause not yet looked into.
