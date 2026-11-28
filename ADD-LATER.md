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
