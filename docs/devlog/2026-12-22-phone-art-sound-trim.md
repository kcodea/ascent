# Phones: smaller interface art, and sounds that leave when they are done (2026-12-22)

Owner: "Build both", after a scan of what a phone holds. Numbers are Chrome set up as an iPhone 17 (874 x 402 @3x).

**Pictures** (sum of every decoded picture on the page; the browser may hold less). Shop 61.2 to 49.1 MB, fight 65.2 to
54.3, menu 11.6 to 7.8. Rune slots, chains and sheens, tier badges, milestone discs, the End Turn / Freeze / Tier Up
buttons and gems, portrait frames and the logo get their own caps in `phoneArt.ts` (R-PHONE-HUD-ART-01).
- The rune slots are drawn by the stylesheet, so they go through CSS vars (`--rune-slot-1..3`, `--rune-chains-art`).
- The phone app ships ONLY the copy. A cap must therefore cover the biggest use of the piece, and any code that names the
  original directly gets a 404 in the app: always `publicArt` / `phoneAssetUrl` / a var.
- Measure drawn size as `getBoundingClientRect` x 3 x `visualViewport.scale` (0.457 in a match). Without the zoom every
  picture looks twice as big as it is.

**Sound**, same test fight: 51 to 31.7 MB, late plays unchanged (9 of 180).
- 6 MB of built float buffers instead of 12.
- Silent ends are not stored (R-PHONE-AUDIO-TRIM-01). The buffer still plays at full length, so loops and timing hold.
- From the first fight on, the entry-only cues and the voice lines of heroes not picked are let go
  (R-PHONE-AUDIO-ENTRY-01). Practice offers every hero, so it gains more here than a normal match will.
- `gateintro`, `placelow`, `gateopen` and the ceremony wooshes stay: the end of a match and the wipes play them.

Not touched: boards, backdrop and gate (they fill the screen), hero portraits (R-PHONE-HERO-SHARP-01), minion frames.
None of this is proven to stop the crashes: the game cannot see all of the memory iOS counts.
