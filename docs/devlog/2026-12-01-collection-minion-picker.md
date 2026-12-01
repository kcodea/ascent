# 2026-12-01 — Collection: pick one minion or hero, see all of its skins

Owner asks, in order:

- 2026-11-30: "add another option to the minions section. a dropdown with search bar where you can actually search all
  skins related to a single minion, both owned and not owned".
- 2026-12-01, with a screenshot of the Compendium's tribe rows: "can we add the minion art to the dropdown? similar to how
  we do it here? where it fades in on the right side?"
- 2026-12-01: "can we do the same for the heroes section? add a drop down, with this same format?"
- 2026-12-01: "can we add text that says 'SORT BY' to the left of the dropdown?"
- 2026-12-01, with a marked-up screenshot: "lets move the N / N outside of the hero pill and to the right of it. its ok if
  it expands the width of the dropdown"
- 2026-12-01, with an X drawn inside the dropdown, left of its arrow: "when sorting by a hero, can we have a clear button
  somewhere?" It is `.phc-pickclear`: a sibling button laid over the dropdown (a button cannot sit inside a button), shown
  only while one is picked. It clears the pick without opening the list and hands the keyboard back to the dropdown.

**Why.** The skin albums are ordered rarest first, so one minion's skins are scattered (594 minion skins across 147
minions at the time; Black Belt Brian's five sat in five places). There was no way to ask "what exists for this minion?".

**What shipped.**

- `PhSelect` (the shell kit's dropdown) takes a `search` prop: a search box at the top of the open list that takes the
  keyboard as it opens. Typing keeps the options whose `text` contains it; Up / Down / Enter work from the box; letters
  and Space are typing (never a pick, never a game hotkey). Without the prop every existing select is unchanged.
  `PhSearch` now forwards its ref.
- `PhSelect` options take `art`: a picture across the right 60% of the row under a left-to-right fade mask, the same
  treatment as the Compendium's tribe rows (`.phb .book-catface`). Static paint, nothing animated. An art row is a pill
  (`.phk-selpill`: the art and the name) inside a bare row; `aside` (the owned / total count) sits outside the pill, to its
  right, in one column down the list, which makes the list wider than its button.
- **Row art is loaded by our own IntersectionObserver, not `loading="lazy"`.** Chrome's lazy loading fetched all 147
  pictures the moment the list opened (measured: 147 of 147 complete), because its distance threshold covers the whole
  nested scroller. One observer rooted on the list's scroll box, with half a window of margin, mounts a row's `<img>` when
  the row nears view and keeps it after (measured: 15 pictures on open, 36 after one long scroll). No layout reads, nothing
  per frame. With no IntersectionObserver (tests) every row shows its art.
- `collectionModel.ts`: `skinTargets(album, owned)` lists the minions or heroes an album has skins for (A to Z, with
  owned / total and the skins' names); `filterAlbum` takes a `targetId`.
- `CollectionScreen.tsx` holds the pick (`target`) beside the Show tab and the rarity, on the Minions and Heroes tabs.
  Picking one puts Show and rarity back to "all" (so its missing skins are never hidden) and moves the detail column to
  one of its skins (worn, else first owned, else first) without clearing a NEW badge. Changing tab forgets the pick.
- `CollectionPh.tsx`: `SkinPicker`, with "SORT BY" in the page's small caps to its left. It sits in the title row, left of
  the Collected meter, so the album never moves when it appears (beside the rarity chips it pushed them onto two rows: the
  centre column is about 750 wide). A compact frame has no room in its title row, so there it takes its own row above the
  chips. Search matches a name or any of its skins' names ("sheriff" finds Black Belt Brian).

**Calls made (not owner rulings).**

- A row's art is the minion's or hero's own default art, not one of its skins.
- "All minions" / "All heroes" has no art (as in the Compendium's rail).
- The rarity chips' counts and the rail's "collected" box stay category-wide while one is picked.
- The label reads "Sort by" as asked, though the control narrows the album to one minion rather than reordering it.

**Verified.** `collectionSkinTargets.test.ts` (model), `phSelect.test.tsx` (search, row art, lazy art),
`CollectionPh.test.tsx` (both tabs, end to end). Looked at in a dev server served from the worktree, at 1920x1080.
