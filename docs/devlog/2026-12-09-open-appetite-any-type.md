# 2026-12-09: Open Appetite accepts non-Demons again (R-RUNE-OPEN-APPETITE-01)

**Report** (player, Discord): "Open Appetite isn't working on my non-demons again."

**Cause.** The rune lifts Appetite Agent's Demon-only aim through `effectiveTargetTribe`. The aim UI asked it, so
non-Demons lit up as legal. But two sim checks added with the "hold the Shout in hand until the pick" work read the
printed `def.targetTribe`:
- `shoutAimLegal` (reducer.ts): refused the non-Demon pick, so the prompt stayed up.
- `hasShoutAimTarget` (recruit.ts): with no Demon on the board, found no legal target and opened no aim.

**Fix.** Both now ask `effectiveTargetTribe`, and so do the recruit arena's `targetTribe()` (a re-fired Shout's
auto-pick) and the aim's hover highlight in Recruit.tsx. The retro-catalog entry `bf996507-tribe-gate` matched the old
source line and was updated to the new one.

**Tests.** Two reducer-level tests in `runeCardKeyed.test.ts` (play, aim, pick, Consume; and the Demon rule without the
rune). The first fails without the fix. The older test only checked the helper, which is how this slipped through.
