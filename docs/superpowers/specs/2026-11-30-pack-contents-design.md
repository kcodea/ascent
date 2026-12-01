# Pack contents view (Mike, 2026-11-30; approved "Yes, build it")

**Why:** before buying or opening a pack, see every item its guaranteed last card can be, and which of them you have.

**What**
- A Rarity pack shows ONLY its own rarity ("for rarity packs, just show that rarity"), grouped by category. A Category or
  style pack shows its whole pool, grouped by rarity, rarest first. Owned items are lit; the rest are greyed out.
- Opened by the eye under each shelf pack's bottom-right corner, under its counter. It is always there ("they eye doesnt
  even have to be on hover"). Also a quick right-click (held, it still slides the shelf) or a long press, on a shelf pack
  or a sealed pack on the counter. The keyboard and the reduced-motion grid get a button.
- Closed by its X, Esc, a right-click or a press outside. Only the list inside scrolls.
- Common to Legendary packs say "It can also be a higher rarity.", because the view leaves those out.
- Previews follow the Collection: an item you do not own is shown only as its greyed art (owner 2026-10-01).

**Not in it:** server or SQL changes, odds changes, duplicate protection, buying or equipping from the view.

**Approaches:** (picked) a panel over the shop; the Collection with a filter (leaves the shop); inside the Pixi scene
(most work, heaviest with this much art).

**How:** `contentsModel.ts` (pure: look + owned -> sections, from the same `packPool` the roll uses, minus switched-off
items); `PackContents.tsx` (the panel); `shopScene.ts` draws and hit-tests the eye and reports `onInspect`;
`PackShop.tsx` owns the open panel. Off-screen rows are skipped by `content-visibility`, and their art loads lazily.
