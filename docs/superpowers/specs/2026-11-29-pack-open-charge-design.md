# Pack opening charge-up — short design (2026-11-29)

## Intent

Mike (2026-11-29): "perhaps we can make an animation that adds buffer to when selecting a pack to open", then
"Every opening" and "Charge-up". Since #2921 a bought pack lands on the counter at once while the server confirms the
purchase behind it. A pack played before that answer used to sit dead still on the pedestal for up to a few seconds.
A charge-up on EVERY opening gives each opening a wind-up, and hides that wait inside it.

## Goals / non-goals / anti-goals

- Goal: every pack played onto the pedestal charges up before the opener takes over. If the purchase is already
  confirmed (or the pack was already owned), the charge lasts its minimum and then releases.
- Goal: a slow server answer just holds the charge at full strength. It never looks frozen.
- Non-goal: the refused pack flying back to the shelf (still the open PARTIAL on R-PROG-PACK-14).
- Non-goal: changing the opener itself.
- Anti-goal: anything that reads as a loading bar or spinner.
- Anti-goal: a looping paint animation in the DOM (performance rules). All motion lives in the Pixi scene.

## Approaches (Mike picked 1)

1. **Charge-up (picked).** The pack lifts slightly, trembles harder and harder, its rarity glow swells, the stage
   light gathers on it and a rising sound plays. At full strength it holds until the answer arrives, then a short
   flash, then the opener.
2. Breath: a float with a glow pulse, then one shudder. Calmer, but a long wait reads as idling.
3. Sigil ring around the pack. Rejected: it reads as a loading bar.

## The design

- **Timing.** The pack travels to the pedestal exactly as today (`SHOP_PLAY_TRAVEL_MS`, 420 ms), and the charge starts
  when it arrives. The opener mounts at `max(charge minimum, purchase confirmed)`. The minimum is
  `SHOP_PLAY_CHARGE_MS` = **800 ms**, a tunable starting point. Release flash: about 120 ms, into the existing hand-off
  fade.
- **The charge (shopScene).** A new scene state on the parked pack, with progress `p` running 0 → 1 over the minimum:
  - lift: a few px up, eased
  - tremble: a small x/y/rotation jitter whose size grows with `p` (deterministic noise, not `Math.random`)
  - glow: the rarity glow's alpha and scale swell with `p`
  - stage light: the backdrop's pedestal pool brightens with `p` (uniforms only)

  At `p = 1` it holds: full tremble and glow, until it is released. Released = a one-shot flash (the glow pops, then
  the scene hides as today).
- **Sound.** A rising cue at charge start, built from existing clips (`windup` / `fx/glass-swell`). Added as a
  `charge` entry in `SHOP_CUES`. The existing `play` cue on drop stays.
- **PackShop wiring.**
  - `play(…, viaScene)` starts the charge. The provisional-pack wait (`playAfterRef`) now runs while the charge is
    already going, not on a still pack.
  - The opener mounts on whichever comes last of "minimum elapsed" and "confirmed".
  - Refused: the charge stops and the pack leaves the pedestal (today's path).
  - Unmounting cancels every timer.
- **Other paths.**
  - Reduced motion / no Pixi: no charge. They open as today, still waiting for confirmation.
  - The Open buttons (tag / list): no pedestal carry exists for them today. They keep opening without the charge
    (Claude's call; revisit if Mike wants the button path to carry the pack to the pedestal too).

## Left to the builder

Exact amplitudes, glow numbers and curves. Keep them as named constants near the top of the scene so they can be tuned
live later. The flash's exact look. How the charge state is exposed on the scene API (e.g.
`charge(start: boolean)` / `releaseCharge()`).

## Done means

- PackShop tests cover:
  - an owned pack opens after travel plus the minimum, not before
  - a provisional pack confirmed fast opens at the minimum
  - one confirmed slow opens when the answer arrives
  - a refused pack never opens
  - an unmount cancels everything
- Scene unit test: the charge's pose is a pure function of `p`.
- A rule pinned to those tests, and a patch note.
