# Phone app: the two moments that closed the game, and late-fight hitches

Owner: "game is still crashing at ancients", then "it also crashed when the game ended and the doors closed".

**What they share.** Both build a one-off scene on top of a full late game. Modelled in Chrome (874 x 402 @3x, full tier 6
board), added at the peak:

| moment | before | after |
|---|---|---|
| Ancient awakening | 202 MB | 59 MB |
| end of a game | 236 MB | 100 MB |

- **Ancients:** a phone skips the six panels and the Pixi and sounds that lead into them: omen, explosion, the three cards.
  The lighter panels of 2026-12-17 (v0.2.38) were not enough, or the crash was on an older version: we do not know which.
- **End of a game:** the doors are cheap (3 MB each). What loads behind them is not: the WebGL journey, the living ground
  and a 3394 px painting, while the last fight is still held. A phone now uses the light reveal, the still picture and the
  1886 px painting. The same journey at the start of a game is kept: little else is loaded then.

**Still inferred.** iOS gives no reason when it ends a page, and this is a model in desktop Chrome, not an iPhone.

**Late-fight hitches.** `.ph-actions:has(...) > .ph-modepick > img` (phone menus, 2026-12-17) ends in a bare tag behind `:has()`.
Chromium keeps one invalidation set for all `:has()` rules, so any change that might touch one restyled every `img` on the
page: 35 restyles of about 57 ms in one round 14 fight. The subject is now a class. Same game before and after, 4x slowed:
the median round went from 21 to 10.5 frames over 33 ms per 10 s of fight; round 11 was worse in the after run. WebKit
handles `:has()` its own way, so the gain on an iPhone is not proven.

**Trap:** check who owns a port before measuring. Port 5193 was another worktree's server and answered happily.
