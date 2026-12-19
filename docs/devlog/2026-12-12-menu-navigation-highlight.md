# 2026-12-12: menu navigation highlight, mode bar and the side panel's close-and-open

One owner session (2026-12-11 to 12-12) of look-and-feel passes on the party home's navigation. All presentation.

- **The picked section** (top nav and every `PhTabs` row): a blue lift over a gold line, with wisps and motes
  rising (`kit/PhAura.tsx` + `kit/aura.css`). Hover is the same lift at 45%. Play gets conic god rays and gold motes.
- **`kit/aura.css` is the ONE sanctioned looping animation in the party home.** `partyHome.test.ts` forbids
  `infinite` in the other party home stylesheets; the aura lives in its own file, moves only transform and opacity,
  and mounts on one tab at a time. Do not add loops to the guarded files.
- **The mode row is a bar** (desktop only): equal-width options, and the picked one is a blue plate drawn on the
  tab's `::before`. The kit's sliding marker is hidden there because it is stretched with `scaleX`, which smears a
  border and rounded corners. So the plate fades in; it no longer glides between options.
- **A mode-family change closes and reopens the side panel**: the whole aside is cloned as a ghost that slides off
  right under the rail (380 ms) while the live one slides back in (560 ms). Then the header flares, the outside
  edge glow pulses and 22 motes burst from the edge. This replaces the 2026-11-06 "slide over from the right" page
  slide for that one case; panel tab changes and rail drawer swaps keep it.
- **The stage cross-fades on a mode change** (owner 2026-12-12): the old view's ghost fades out in place (220 ms) and
  the new one fades in (320 ms). This retires the 2026-11-05 side slide; the description still pops in.
- **Sound**: `sfx.panelSlide` / `sfx.panelLock` are synthesized (`softWhoosh` + `tone`), on the `pulse` category. The
  lock fires on a timer at `OUT + IN * 0.45 + 100` ms, not on the animation's finish, because the ease-out tail lands
  visually long before it ends. The owner tuned the timing and cut the lock to a quarter volume by ear.
- **Docked header** is as tall as the rail's Mode button on every docked panel, so its gold line meets the button's foot.
- **Fixes with rules**: Shop lights while the Pack Shop is open (R-PH-NAV-SHOP-01); Mode leaves the rail whenever
  anything covers the home (R-PH-RAIL-04, `homeDocked`); the mode panel's field plates keep their top padding
  (R-PH-RAIL-05).

Builder calls the owner saw and did not object to: the resting edge glow and taller header apply to Friends, Chat and
Alerts too; the wisp blues are outside the DESIGN.md palette (they match the nav's existing blues).
