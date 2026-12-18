# Phone: a late-round crash, and what a whole game holds (R-MOBILE-GAME-MEMORY-01)

Owner, on the iPhone app (v0.2.36): "It crashed again in a late round." Same signature as the Ancient crash: iOS closes the
page, the app reloads at the main menu.

**Measured** with an emulated 874 x 402 @3x phone playing seed 424242 to round 15, sampling WebGL textures and render targets,
decoded audio, images, JS heap and compositor layers (modelled):

| | before | after |
|---|---|---|
| Peak of a normal round | 567 to 600 MB | 471 to 518 MB |
| Return trip, layers alone | 200 to 256 MB | 161 to 187 MB |
| Reverb convolvers built (not in the totals above) | 4 by round 5 | 0 |
| Gate, board shadows, card shadows, menu art (decoded; not in the totals above) | ~72 MB | ~14 MB |

"Before" already has the same day's Ancient fix, so round 6 (the Ancients) reads about 580 in both.

**What did it.** PR #3214 (v0.2.36) put phones on the desktop return trip: five full-screen layers instead of one picture, plus a
WebGL context built and destroyed twice a round for dust and sparks. That landed on top of reverbs, each a ConvolverNode kept for
the session: 8 MB (0.6 to 1.4 s) up to 57 MB (4.2 s), and the long ones belong to 500+ Attack hits, so they arrive late in a game.

**A second pass** found eleven more frame pictures (outlines, arches, the classic shadows, the ice) decoded at 6 to 7 MB each on a
phone: a stylesheet names them, so the build made no phone copy. Each now sits behind a CSS variable a phone re-points
(`PHONE_CSS_VARS`; a name ending `-mask` keeps its `?mask` URL). A new stylesheet-named picture over 512 px needs the same.
Steady play was otherwise already lean: about 60 MB of layers in the Shop and in a fight.

**Not the cause:** per-round growth. Every other column is close to flat. Pixi's TexturePool does only ever grow (24 to 43 MB);
left alone, because clearing it under a live renderer breaks the FilterSystem (see `pixiAppSafety.ts`).

**Limits.** Desktop Chrome models the phone. Nothing here reproduces iOS closing the page.
