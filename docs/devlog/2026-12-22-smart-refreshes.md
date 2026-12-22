# 2026-12-22: Smart Refreshes, a Season 1 Epic rune

"Your **Refreshes** are occasionally helpful." The owner picked this over fixed-count versions and set the outcomes. Developers only, with the rest of Season 1.

## What to know

- **Where it runs:** `sim/src/helpfulRefresh.ts`, called from the reducer's `roll` after the ordinary draw and before the slot enchants and refresh watchers. Only a Refresh the player presses counts.
- **It swaps cards inside the offers already drawn**, so Apples, Veinstorm and price cuts stay on them. The old card goes back to the pool and the new one comes out.
- **Odds:** 1 in 4, certain by the 6th. In play that is about one every 3.3 Refreshes. All numbers are `SMART_REFRESH` in `core/src/season1Runes.ts`.
- **Minions only runes give** are read from the reward data of the runes the set offers, so a new reward minion joins by itself.
- **Owner's numbers and Claude's:** the 1 in 4, the 6th and the outcomes are the owner's. The Tier 7 (15%), rune minion (5%) and Gift (25%) chances are first guesses to tune.

## No words, just magic (same day)

The first build named each outcome in a box over the Shop. The owner: "I don't want a text box saying the refresh result. It should just have a magic animation when it occurs that shows it was a helpful refresh" (R-S6-SMART-REFRESH-FX-01).

- **`ui/src/helpfulRefreshFx.ts`** plays five defs (`smart-refresh-*`): the badge flashes, a streak flies to the Shop and races along the row, and each card gets a quick rim flash from behind plus sparks. The first look was slower and green; the owner wanted "SO much faster", "less blotchy/swampy, more like a flash with sparks". The flash sits on the canvas under the cards, so faces and numbers stay clear.
- **The glow and the wave pass an `onDone`.** The Shop's particle budget would otherwise retire each card's flash as the next one starts. For the same reason a helpful row lands without its dust.
- **The badge stays still.** The shared rune swell (`pulseRuneBadge`) animated `transform` and so dropped the badge's own offset: it hopped 36 px up out of its socket. The swell now keeps that offset for every rune that casts, and this rune does not swell at all.
- **Sound:** the Multicast shimmer, lower. Not yet judged by ear.
