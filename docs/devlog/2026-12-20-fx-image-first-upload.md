# 2026-12-20: the spell aim no longer hitches on its orb picture

Owner: "fix the drag hitch from test-orb.png". Rule: R-PERF-FX-IMAGE-HELD-01.

## What was wrong

The spell aim draws a small glowing orb at the cursor from a sprite sheet (`fx/defs/images/test-orb.png`; the name says
test, but it is the shipped aim). The sheet was decoded at load, but its GPU copy was made inside the first frame that drew
it, and that upload decodes the PNG a second time: 12-18 ms in the middle of a drag.

It was not a one-off. Pixi's GCSystem drops an `<img>` texture unused for 60 s (checked every 30 s, only while the canvas
renders), so the next aim after a quiet minute paid it again. An early upload alone would have worn off.

## What changed

- `fx/imagePrewarm.ts`: one warm-up step per picture the committed defs draw, on the canvas the def plays on. It waits for
  the decode, uploads, and sets `autoGarbageCollect = false`. Desktop only; phones are unchanged (`LITE_ART`).
- The steps ride the existing queue behind the boot splash, last. `schedulePrewarm` now waits for a step that returns a promise.
- The orb sheet is 512 px instead of 1024 (1.57 MB to 142 KB), resized frame by frame. It is drawn at 48 px.

## Measured

Prod bench builds, headless Chrome on the real GPU, warm shader cache, one run each. Blocking upload time per aim:

| | Before | After |
|---|---|---|
| First aim | 18 ms | none |
| Aim after 95 s of other effects | 19 ms | none |

The 12 uploads now take about 70 ms in total behind the splash and hold about 32 MB of GPU memory. On a first ever
launch (no shader cache) the splash's 4 s cap ran out first, so they landed just after it.
