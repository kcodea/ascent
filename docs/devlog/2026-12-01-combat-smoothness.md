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

## Pass 2 (owner: "look at the REST of combat … fix the combat stuff")

Found by a board probe (400 random fights, every beat: silent removals/appearances, survivor reorders, ghost churn, rows
over 7) plus live runs with the speed ramp on (cut-short animations, one-frame jumps >20px, long frames):
- **Animations cut by the next beat** (the biggest): anim classes live one beat and a dying body is dropped the beat after
  its death, so a fast next beat cut a death's collapse (51px snap), a summon's opening (41px snap), a Rise pop (cut by its
  own swing). Now time-based holds in `useCombatReplay`: a dropped dying body LINGERS (same element, same class) until its
  collapse ends; an entrance token (`summoned`, `reborn`) stays through later beats until played. Upper-bound durations
  (`dyingCollapseMs`, `entranceMs`), cleared on seek / Skip / turbo / done (R-COMBAT-ANIM-LIFETIME-01).
- **Same-beat death + own summon** (a regression from pass 1): holdslot + inslot both applied, a slot too wide for a beat.
  The hold now needs the summon in a LATER beat.
- **Fel Spikes closed and reopened** on a quiet beat between its death and first volley: a gone body that still sources
  damage later keeps its slot until its last hit (`lastDealtOf`).
- **Rise return swapped two minions**: the replay placed a dead Rise body's tokens right of it, the sim returns the body
  right of `after`. Its tokens from `after` on now go to its LEFT, newest leftmost (`riseLeftTokens`), matching the sim.
- The attack glow class used to be set after the entrance hold and overwrote a Rise return's pop; it is set first now.

Checked and NOT jank: rows dropping 3+ slots in one beat (mass deaths animate together); an attacker's lunge recoil.
Found, not fixed here: the first fight of a session drops ~100ms at its end to a one-time GPU shader compile (an end-of-
fight effect's first draw; main thread idle). A warm-up of those effects at load belongs in its own FX-side PR.
