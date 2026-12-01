# Pack contents view (2026-11-30)

Mike: right-clicking a pack in the Pack Shop, or pressing the eye over it on hover, shows everything the pack's last card can be, owned
items lit and the rest greyed out (R-PROG-PACK-24; design: `docs/superpowers/specs/2026-11-30-pack-contents-design.md`).

- The list comes from `packPool` (the roll's own pool) minus switched-off items, so the view can never promise an item the
  roll cannot give. A Rarity pack is narrowed to its own rarity on purpose (Mike: "just show that rarity").
- The right button already slid the shelf. A press that moves past `INSPECT_SLOP` is a slide; a still one opens the view. The
  same press's `contextmenu` then lands on the new panel, so the panel ignores a right-click it did not see pressed.
- A preview of an unowned item is only its greyed art (the Collection's 2026-10-01 rule), attack animations excepted.
- `contentsModel.ts` is not `packContents.ts` because Windows sees that as `PackContents.tsx`'s twin.
- The eye first sat under the counter, always shown; the pack's own hover card covered it, so Mike moved it to the top left,
  on hover. Over the eye the pack keeps its hover.
- GAME-RULES also lost its stale "never one you own" lines (duplicate protection ended 2026-11-28).
