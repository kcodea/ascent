# 2026-12-01 — Collection: pick one minion, see all of its skins

Owner ask (2026-11-30): "add another option to the minions section. a dropdown with search bar where you can actually
search all skins related to a single minion, both owned and not owned".

**Why.** The Minions album is ordered rarest first, so one minion's skins are scattered (594 skins across 147 minions at
the time; Black Belt Brian's five sat in five places). There was no way to ask "what exists for this minion?".

**What shipped.**

- `PhSelect` (the shell kit's dropdown) takes a `search` prop: a search box at the top of the open list that takes the
  keyboard as it opens. Typing keeps the options whose `text` contains it; Up / Down / Enter work from the box; letters
  and Space are typing (never a pick, never a game hotkey). Without the prop every existing select is unchanged.
  `PhSearch` now forwards its ref.
- `collectionModel.ts`: `skinTargets(album, owned)` lists the minions an album has skins for (A to Z, with owned / total
  and the skins' names); `filterAlbum` takes a `targetId`.
- `CollectionScreen.tsx` holds the pick (`target`) beside the Show tab and the rarity. Picking a minion puts Show and
  rarity back to "all" (so its missing skins are never hidden) and moves the detail column to one of its skins (worn,
  else first owned, else first) without clearing a NEW badge. Changing tab forgets the pick.
- `CollectionPh.tsx`: the picker sits in the title row, left of the Collected meter, so the album never moves when it
  appears (beside the rarity chips it pushed them onto two rows: the centre column is about 750 wide). A compact frame
  has no room in its title row, so there it takes its own row above the chips. Only the Minions tab has it. Search matches a minion's name or any of its skins' names ("sheriff" finds Black Belt Brian).

**Calls made (not owner rulings).**

- Text only in the list, no minion art: about 150 full card images decoded as the list opens would hitch.
- Hero skins have the same shape (each tied to one hero) and could use the same picker; left out, since the ask was
  minions.
- The rarity chips' counts and the rail's "Minions collected" box stay category-wide while a minion is picked.

**Verified.** `collectionSkinTargets.test.ts` (model), `phSelect.test.tsx` (search), `CollectionPh.test.tsx` (the tab,
end to end).
