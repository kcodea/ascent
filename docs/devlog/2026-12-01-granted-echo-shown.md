# 2026-12-01 — A granted summon Echo is shown (text + medallion)

Owner report (screenshot of a Sea Urchin): *"this sea urchin has the echo summon a baby t rex from beetle - it needs
this shown, like its mechanic icon should be echo here and should show it in text"*. Runic Beetle's Echo branch grafts
`{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId, count, fixed, keyword, goldenTokens? } }` into the
target's `grantedEffects`. The graft fired correctly, but the body still printed only "Shout: Discover a Beast." and
kept its Shout medallion.

**Root cause.** No text path read `grantedEffects` deathrattle-summon grafts (only the Seed stacks and the Auctioneer's
Rally had notes), and the combat snapshot carried grafts as bare `{ on, do }` pairs, so combat could not name the
token. The medallion did see the graft (R-MEDAL-GRANTED-01) but raced it under the ordinary precedence, where the
printed Shout leads the text and wins.

**Fix.**
- Core: `grantedEchoSummonOf(effect, carrierGolden)` (effects/echo.ts) resolves one summon graft the way
  `ARENA_EFFECTS.deathrattleSummon` does (count x2 on a Gilded carrier unless `fixed`; Gilded token for `'always'`).
  `MinionSnapshot.grantedEchoSummons` (additive, display-only, shared-boundary type) carries one entry per graft.
- UI text: `grantedEchoSummonNote` (cardText.ts) prints `[[Echo: Summon a T-Rex Baby with Taunt.]]`, folding identical
  grafts into `(x2)`. `liveCardText` takes `grantedEchoSummons`; `instView` fills it from `grantedEffects` /
  `copiedEcho` (none when `echoStripped`), `Unit.tsx` and the Versus inspect view from the snapshot. The Unit memo
  compares the snapshot's array by reference, as it already does for `grantedTriggers`.
- Medallion: `GrantedTrigger` gained a `graft` mark (grafts and copied Echoes, never Seed stacks). In `resolveMech` a
  grafted Echo takes the gem unless a Watcher is on the body; a given Execute still wins first.

Rule R-TEXT-GRANTED-ECHO-01; tests `packages/ui/src/grantedEchoText.test.tsx` (8 of 11 fail without the fix; the other
3 are guards: stripped, unchanged, Seed/Watcher precedence).

**Judgement calls.** Seed stacks were left on the old precedence (an approved rule pins Haven Drake with a Seed keeping
its Shout). Every grafted Echo, not only Beetle's, now takes the gem, so a printed-Shout body given a rune or Grave Body
Echo graft also switches to the skull. The note names the token without its stats.
