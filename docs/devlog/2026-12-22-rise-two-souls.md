# 2026-12-22: Rise wears Two Souls, and its return is a slam (R-PERF-KEYWORD-AURA-01, R-FX-RISE-RETURN-01)

The owner, on the concept page: "rise -> today amplified soft is great. let's build that", then, for the look a minion wears while it has Rise:
"two souls, vapor is perfect. build that for rise". The return and its sounds stayed as first approved.

## What shipped

**The standing look.** Two souls half a lap apart pass slowly round the rim, one lap every 12 s. Each leaves torn puffs of vapor that stay where
they were left, spread and fade, so nothing on the frame has a shape that turns. A faint glow lifts over the painting. Nothing pulses.
Teal, and the blue and red of the Risen Ancients. It replaces the mist wisps and the breathing ring everywhere they showed.

**The death and the return** (`packages/ui/src/riseReturn/`). The card breaks up, its pieces hang in turning mist, then fly home, and the body is
whole on the first frame of its return with one slam of light from under the card. Both sides, the Shop, every speed. No beat got longer.

**A Rise that summons** (`riseAhead.ts`, `drawWait`). The owner, with a screenshot: "when a rise minion summons stuff it kinda looks a bit funky here".
The pieces flew wide and froze over the hand and behind the neighbors for as long as the Echo took. He picked "Two Souls Wait" ("A for all 3 rise"):
the card melts in its own place and only its two souls stay, circling, until the return. With no summons nothing changed.

## The non-obvious parts

- **A full board used to leave the pieces behind.** When a summon takes the last place there is no return in the log, so nothing told the picture to
  end, and mist and shards hung under the new minion for six seconds. The death now looks ahead in the finished log: it knows at once whether the body
  comes back and whether anything is summoned first. That only picks the picture.
- **The row closed and snapped open on that same full board**, and on main before this work: `slotSummonsOf` skipped every death marked `rise`, so
  the summon was not told it takes the slot over and opened one from nothing. One with no summon of its own dropped its slot in a single frame (65 px);
  it now closes like any released slot. Found on the way and left alone: the Cleave exception to slot holding never applies in a real fight, since the
  death is one log step after the hit.
- **The Shop has no log.** `shopRisesAhead` reads the same from the death cues and the uids that are new in the row. A Rise with no room there used to
  fade with no mist; it now melts as in a fight, at twice the pace.
- **A shape the program does not carry draws as a dark smudge, silently.** The vapor is `Fuel.own` beside `smoky`, which `fireMesh` used to drop. A
  test checks every shape this effect asks for is in its shader.

- **The pictures are drawn, not captured.** `scripts/kwfx/riseLook.mjs` is the source and `rise-bake.mjs` packs it. No browser and no build.
  Change the look there and run the bake; the signature test fails until you do.
- **The loop is half a lap (6 s, 360 pictures).** After half a lap each soul stands where the other was, over the same puffs, so the picture repeats
  exactly. A whole lap would be twice the frames to decode for the same thing.
- **Added light in a plain picture.** Some of the light is additive on the concept page. An image with plain alpha can only match that over a known
  color, so each pixel is solved for the board outside the card and for a middling painting inside it.
- **The painter rounds like an 8-bit screen.** Hundreds of very faint dabs overlap, and on the page the faintest round away. In plain floats the
  vapor came out about a fifth brighter than the look that was approved.
- **A whole picture every half second.** The browser sometimes drops an animated picture's decoder in the middle of a loop. To catch up it decodes
  from the last whole picture, and with only one, at the start, a trace showed picture 243 taking 150 ms and the fight waiting for it. The other
  keyword pictures (Flurry, Execute, Rebirth) are still packed with one.
- **All the Rise minions on a board share one phase.** They show one picture, which is what makes it one decode for the whole board. The rim's shading
  is an average too; on the page it followed each painting.
- **The frame's own teal glow is gone** (and its blue and red). It came from the old look, lit the painting as well as the rim, and was not on the page.
- **The still is the loop's first picture**, so the loop starts where the glow over the painting is faintest. Phones and reduced motion show the still.
  A desktop shows it for the moment before the pictures load; the wisps that used to drift over it are gone, they put a second glow on the face.
- **Red and blue are read off the card** (`riseTintOf`), so a caller cannot forget them. The Shop's death and return had, and played green. The beam that
  brings the Undying Rise has a red and a blue copy (`rise-beam-red`, `rise-beam-blue`); a test keeps everything but their colours equal to `rise-beam`.
