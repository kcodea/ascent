# 2026-12-22: the lighter coalesce (a generated card forms in 282 ms)

Owner, picking from the concept page: "build the today's lighter animation but make it at the quicker pace". The effect a card
plays when it appears from nowhere keeps its look (dust curls in, lands on the outline, the outline lights, the card fades up
inside it) with far less in it, in 282 ms instead of 512 (R-FX-COALESCE-01).

**What changed (`packages/ui/src/plateCoalesce.ts`, rewritten; same entry point, now `playPlateCoalesce(card, z?)`)**

- The glows were live: a 94 px blur over a masked gradient, rescaled every frame. They are now two pictures per outline and colour,
  made once on idle after load, then moved, scaled and faded by Web Animations.
- 390 specks a card drawn twice, one canvas a card, became 180 drawn once on one canvas for the batch. They are spread evenly round
  the outline, and a second picture of landed specks keeps it as sparkly.
- Cards that arrive in one commit start together on the next frame, all measured before anything is added, so the mount frame does
  not grow. The new card's own pop is ended first: it plays behind the hide, and measuring through it gave a box 10% small.
- The outline is the card's own. The Shop and the board used to get the hand plate's wireframe squashed onto a square; now the oval,
  the Taunt shield, the spell arch and the Whisper arch each form as themselves. `frameLines` draws the lines from the frame's own
  picture (distance in from its edge), so a new frame shape is one row in `SHAPES`.
- It follows its card (`CardFollow`), at the dust's rate.
- The card always ends visible: one `finish` per card, from the frame clock, or a timer if frames stop, or at once if the card is
  removed or picked up. Reduced motion, a hidden tab or no Web Animations: the card is simply there.
- A fight's result waited 368 ms for an arrival that took 512; it now waits the real length (`plateCoalesceMs`).
- The dust cap (R-PERF-COALESCE-DUST-01) is a budget of 900 specks instead of three cards, so a big batch thins evenly.
- The Coalesce tuner keeps the dials that still exist, plus a speed. It saves under a new key: values saved for the old build do
  not apply.

**Measured** in the real game, isolated headless browser, no frame limit, 1600 x 900, median of 8 runs, the computer shared with other
work (so every row carries some noise; "none" is the card arriving with no effect at all):

| | mean frame | slowest 1% | frames over 4.17 ms | script |
|---|---|---|---|---|
| none, one card | 0.93 ms | 2.6 ms | 0 | 35 ms |
| old, one card | 1.33 | 3.7 | 1 | 70 |
| new, one card | 1.03 | 3.6 | 3 | 43 |
| none, four cards | 1.00 | 2.9 | 1 | 44 |
| old, four cards | 3.26 | 10.2 | 40 | 152 |
| new, four cards | 1.13 | 4.0 | 4 | 73 |

The one long frame when cards mount (18 ms for one, 26 to 33 for four) is React and layout building the cards; it is there with no
effect at all and is not part of this.

**Checked** in the real game: hand (one, four, Triple Reward gold), oval, Gilded oval, Taunt, spell, and a Rally adding to the hand in
a fight; quick adds and removals and a fight started half way, at desktop and phone size, leave no hidden card and nothing behind.
