# Add later features

Dave's running list of changes noticed while using the app. Nothing here is planned or approved yet. Each item gets its own plan and Dave's OK before it's built.

## From the 3a live check (28 Nov 2026)

1. ✅ *Built in slice 3b.* **Delete button on the item itself.** Deleting shouldn't mean opening Edit first. (Undo stays.)
2. ✅ *Built in slice 3b.* **Repeating tasks.** Each task can repeat on a cycle: daily, weekly, fortnightly, monthly, quarterly, and similar.
3. ✅ *Built in slice 3c as the Plan screen.* **Today and Dump on one screen, side by side.**
   - Today is on the left and the Dump is on the right.
   - A small arrow on each Dump item bumps it across to Today, so you can see it move.
   - Note for planning: the spec has Today and Dump as separate screens, and its two-column layout is the nightly "plan tomorrow" screen. SPEC.md would need updating once Dave decides how these fit together.
4. **Voice dump inside the app.** Open the app, talk, and it becomes dump items (for example using Whisper or similar speech-to-text).
   - Note for planning: the weekly voice dump is already in the spec as part of Phase 4 (AI).
   - A speech-to-text service would be a new vendor with its own cost. It needs Dave's approval and has to fit the AUD 20/month API cap.
   - Discussed 28 Nov 2026: keep the dump inside the app (self-reliant, works for other users), not in the Claude chat app. Start with the phone's built-in dictation (free). Add a paid speech-to-text service only if that isn't good enough.
5. **Duplicate checker for the dump.**
   - When a Sunday dump brings up something already in the app, flag it as a duplicate or possible duplicate.
   - Once the dump is done, show a short "these look like duplicates" review that Dave and the app go through together.
   - Nothing is merged or deleted without Dave's OK.

## Voice note, 30 Nov 2026 (next build batch)

Captured from Dave's voice note. Not planned or approved yet; questions for Dave are at the end.

### A. Dump rows on the Plan screen
6. **One line per item.** Order, left to right: ← bump · ⇅ reorder/sort · tick box · item text · then the icons (flag, sort, the rest). Icons sit to the right of the text. They only drop to a second line when the text is too long.
7. **Tap the flag to rank, no dropdown.** Each tap cycles the rank and changes the colour: red time-sensitive → yellow important → green less important. The flag and the pulsing "needs sorting" icon sit right next to the text.

### B. Dump AI (voice, paste, typed)
8. **Use what I say.** When the date, rank, category or time needed is in the dump ("clean the house tomorrow, should take 3 hours"), fill it in directly instead of leaving it as a guess. Manual editing stays.
9. **Time estimates come from the dump.** The dump is the main place estimates get set.

### C. Categories
10. **More basic categories** (no subcategories for now). Current list: Work, Money, Health, Family, Friends & social, Home, Admin, Growth, Projects.

### D. Today screen
11. **Habits move into the nightly review** as well.
12. **Habit check-ins on one line.** Bare minimum / good / fully done becomes a single tap icon: 1 tap ✓, 2 taps ✓✓, 3 taps 👍. The time, untick and allowance details hide behind the pen.
13. **Compact, collapsible habits section.** Habits sit in a grid of tap targets ("tick tick tick") with as little text as possible. The task list gets most of the space.
14. **Every section collapsible**, for easier scrolling on a phone.
15. Frog: keep as is (Dave likes it).

### E. Work blocks (Section 3: shifts)
16. **"Add work day" on the Plan screen.** For example: Wednesday 9–5, or "sit down and do X hours of work". It shows on Today like any block.
17. **Nest tasks inside a work block.** This works for all three work modes: employee shifts, self-employed work and hybrid. Related tasks sit inside the block.
18. Settings (work mode, fortnightly cycle, recent payday): revisit once work blocks exist.
