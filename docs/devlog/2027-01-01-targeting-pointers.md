# Hard light targeting pointers

- Michael asked for aiming that feels like powerful energy packing itself into something almost solid, arcing out of the screen. He tuned three pointers on
  a page and locked them: blue (spells, Shouts), gold (hero powers, Equipment), red (Rubies). The numbers live in `hardAim/looks.ts`; they are his, do not tidy them.
- His rulings (R-AIM-POINTER-01): the tip never snaps to the minion, only the hit comes from its middle; the head is one size at any distance; the minion ring
  sits under the Attack, Health and medallion badges; the ribbon is over every ring with no ring line showing through; the head is part of the ribbon.
- `pixiFx.setAimLine` / `clearAimLine` are still the only way in, so spectating and replays get the new look for free. The old Pixi line stays as the fallback
  for phones, tablets, and machines with no WebGL 2 or no graphics card. `?aim=off` forces it; `?aim=soft` runs the new one in software.
- One reused canvas, asleep unless aiming, and only the box the pointer covers is cleared, drawn and blurred. About 1 ms of script a frame in a cloud browser.
  Speed on a real graphics card was not measured here.
- Trap: a gsap ticker that has dozed off runs a new listener inside `ticker.add`. Store state before adding, or the first frame finds nothing and sleeps again.
- While a hero power or Equipment is aimed, a hover previews the one card: no supporting cards, no keyword boxes, and the gold pointer is drawn over it
  (R-AIM-PREVIEW-01). `body.aimpower` marks the aim; the popup remembers it was opened under one (`.solo`), or the extra cards would pop in on the click.
