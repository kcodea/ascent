# Combat smoothness: deaths, summons, Rise, Fel Spikes, the 7-minion row (2026-12-01)

Owner + Mike asked for a harsh look at death animations. Everything was measured in the real game (Scene Builder
boards, isolated headless Chromium on the real GPU, 60fps screencast after a warm-up run, retaken until no dropped
frames) and shown as a before/after artifact: https://claude.ai/artifact/7u7RmicArYpw6ztF7bsoMx

Found and fixed (R-COMBAT-SLOT-HOLD-01, R-COMBAT-GHOST-CLOSE-01, R-COMBAT-ROW-CAP-01):
- **Dying card drift.** `.unit.dying .card` was pinned to the full-size `--cw` and left-aligned inside a collapsing
  slot, so a killed defender slid ~80px right under its neighbour. Now it keeps `--unit-w` and is centred.
- **Slot jump + tick.** `dyingcollapse` started from `--cw` (compact cards are `--ccw`, 15% narrower: +24px on frame 1)
  and ended at a hard-coded -22px against an ~18px real gap. Now `--unit-w` → one `--row-gap` (a new var on the rows).
- **Echo summon close-then-reopen.** `slotSummonsOf`: a non-Rise death whose body SOURCES a later summon keeps an
  invisible ghost in its slot (`dying … holdslot`) until that first summon lands and takes it over (`summoned inslot`).
  Cleave kills are exempt (owner ruling). Later summons open their own slots.
- **Rise return snap.** The slot was already held (risingHeld ghost, 2026-10-14) but `.unit.reborn` still ran
  `summonexpand` from width 0: neighbours jumped ~65px for one frame. The return no longer regrows the slot.
- **Fel Spikes snap.** Its held ghost was dropped in one frame after the last volley. A ghost released on a beat is now
  kept one more beat as `ghostLeaving` (frameOf compares this beat's holds with the previous beat's) and closes.
- **Row past 7.** A volley leaving several bodies at 0 then a Deathrattle summoning drew 11 in a row (the sim logs the
  late deaths after the summons). `hoistDoomedDeaths` (replayOrder, first) moves an untouched 0-HP body's death in
  front of the first summon on its side after the killing hit. Found by folding 300 random full-board fights.
- **Death hold.** A plain death waits `--death-hold` (0.14s / speed) after the hit before it plays (Mike's ask).
- **Summons speed-true.** `summoned` is a speed-timed anim now; it ran a fixed 0.34s against ramped beats.
- Removed the dead first `summonpop` rule/keyframes (a later rule of the same name always won).

Not a game bug: the ~270ms "freeze" when a second Pup lands, seen in the screencast captures, is the recorder. A Chrome
trace over the same moment shows all 743 frames committed and drawn (no gap over 40ms, paint/raster under 1ms).
