# 2026-12-20: the perf gauntlet walks past the Ancient awakening, and reports draw calls (R-PERF-GAUNTLET-01)

`npm run perf:gauntlet` could not reach the late game since Ancients went live.

- **The stall.** "An Ancient Awakens" refuses End Turn, but it is its own gate in `reducer.ts`, on purpose not a `modalOpen` member. The
  walk only asked `modalOpen`, so it left the offer up and pressed a dead End Turn at the first awakening (round 3 on the default seed).
  The walk's choice handler now asks for the awakening by name and takes the first of the three offered (a seeded draw, so both builds
  pick the same one). It is tried before other choices, because it leads the Runeforge; when a Discover goes first, the Discover is
  answered first. **Any new gate that refuses End Turn without joining `modalOpen` will stall this walk the same way.**
- **Every run counted as failed.** The walk waited for `.herocard.big`, but hero select shows portrait tiles (`.hss-tile`) now, so each run
  reported `missed: heroselect`, played the whole game a second time and exited 1. It accepts either.
- **Lost frames.** The frame recorder holds 262,144 timestamps, about 12 minutes at 370 Hz, and the fast-forward could use them all up.
  Nothing is recorded in the fast-forward now, except the two timestamps that stop the gap reading as one giant frame. If measured
  scenes ever fill it, the run says so.
- **New per scene: draws and passes per frame** (mean and p95). Passes are framebuffer binds: each filter pass binds its own
  target, and a frame drawn straight to the canvas binds none. They are folded into counts inside the page: a multi-MB array in `__pg.dump()` hangs the last `Runtime.evaluate` for good.
- The code that runs in the page moved to `packages/tools/src/perfGauntletPage.ts`, so `perfGauntletPage.test.ts` runs it against the real
  reducer and a fake frame clock.
- A multi-line `--init-js` has to skip npm (npm on Windows cuts it at the first line break): see the script's usage header.
