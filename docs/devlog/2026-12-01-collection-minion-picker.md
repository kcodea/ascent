# 2026-12-01 — Collection: tick minions or heroes, see all of their skins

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
  somewhere?"
- 2026-12-01: "lets also add a filter by tribe and by tier option. lets add checkboxes so they can select multiple. they
  should also be able to click a checkbox on a tribe or tier to select all in that section". Asked which layout; the owner
  picked "Grouped inside dropdown" (the minions listed under tribe / tier headings in the one dropdown), over separate
  Tribe and Tier dropdowns.
- 2026-12-01: "in the tribe section, have each tribe sorted by tier as well with a check mark option for that select as
  well".
- 2026-12-01: "Under tribe can we have pills that select one more multiple tribes?"
- 2026-12-01, after seeing it: "can we clean up that navigation? it feels clunky - can we like make it look prettier and
  clean it up?"

**Why.** The skin albums are ordered rarest first, so one minion's skins are scattered (594 minion skins across 147
minions at the time; Black Belt Brian's five sat in five places). There was no way to ask "what exists for this minion?",
or "what exists for Beasts?".

**What shipped.**

- `progression/ph/SkinPickerPh.tsx`, the picker: a dropdown that stays open while you tick. A search box, then (Minions
  only) an A to Z / Tribe / Tier switch, then the list. Every row is a checkbox, a pill (the name over the minion's or
  hero's own art, under the same left-to-right fade mask as the Compendium's tribe rows) and the owned / total count
  outside the pill. Under Tribe or Tier a heading's checkbox ticks everything listed under it (a dash when only some are
  ticked; pressed again when all are ticked, it unticks them). Under Tribe each tribe lists its minions by tier: a quieter
  tier heading (Tier 1 upward, A to Z inside), whose checkbox ticks that tribe's minions of that tier only. It
  is `groupSkinTargets(tribe.targets, 'tier')` on each tribe's own minions, so the model did not change. The Tier list is
  as it was (tier headings, no tribes inside). Under Tribe a row of pills, one per tribe listed, sits between the switch
  and the list (the kit's `PhToggleChip`): a pill is its tribe's heading checkbox within reach without scrolling, gold
  when the whole tribe is ticked and a gold ring when some of it is, and pressing it brings that tribe to the top of the
  list. The pills sit three to a row, each the same width, inside the dropdown's own width. The "All" row is ticked while nothing is. Up / Down / Enter
  work from the search box; a letter or Space is typing, never a tick or a game hotkey. The closed dropdown names the one
  ticked, or says "3 minions".
- **Row art is mounted by our own IntersectionObserver, not `loading="lazy"`.** Chrome's lazy loading fetched all 147
  pictures the moment the list opened (measured: 147 of 147 complete). One observer rooted on the list's scroll box, with
  half a window of margin, mounts a row's `<img>` when the row nears view and keeps it after (measured: 15 pictures on
  open). No layout reads, nothing per frame.
- **The clean-up (same day).** What made it clunky: the switch and the tribe pills were two rows of look-alike pills meaning
  different things, the tribe pills wrapped unevenly, and the list stepped in twice (tribe, tier, minion), so its
  checkboxes made a staircase and the pills were three different widths. Now the switch is one track with three equal
  stops and a gold thumb (a way of listing, not something to tick); the tribe pills are a three-column grid; a hairline
  parts those controls from the list; and every line of the list starts at the same edge, so there is one column of
  checkboxes and one of counts. A tribe heading is gold small caps with a hairline running out to its count and room
  above it; a tier inside a tribe is plain quieter lettering. The checkbox is a rounded square (it was round, which reads
  as "pick one"). All and the headings light whole under the pointer or the arrow keys. CSS only, apart from dropping the
  row's indent class; nothing new animates.
- `collectionModel.ts`: `skinTargets(album, owned)` lists the minions or heroes an album has skins for (A to Z, with
  owned / total, the skins' names, and a minion's tribes and tier); `groupSkinTargets(targets, by)` puts them under tribe
  or tier headings (a dual-type minion under both its tribes); `filterAlbum` takes the ticked set (empty = everything).
- `CollectionScreen.tsx` holds the ticked set beside the Show tab and the rarity, on the Minions and Heroes tabs. Ticking
  puts Show and rarity back to "all" (so missing skins are never hidden) and keeps the detail column on its item while that
  item is still listed, else moves it to one that is (worn, else first owned, else first) without clearing a NEW badge.
  Changing tab forgets the ticks.
- `CollectionPh.tsx`: "SORT BY" then the picker, in the title row left of the Collected meter, so the album never moves
  when it appears (beside the rarity chips it pushed them onto two rows: the centre column is about 750 wide). A compact
  frame has no room in its title row, so there it takes its own row above the chips. The clear X is a sibling button laid
  over the dropdown (a button cannot sit inside a button), shown only while something is ticked.
- The kit: `PhSearch` forwards its ref. An earlier round of this work added search / art / aside options to `PhSelect`;
  the multi-select picker replaced that use, so `PhSelect` is back to exactly what it was.

**Calls made (not owner rulings).**

- Heroes get the same checkboxes (tick several heroes), with no tribe / tier switch: heroes have neither.
- A row's art is the minion's or hero's own default art, not one of its skins. The "All" row and the headings have none.
- A heading's count is the owned / total SKINS of the minions under it.
- With a search typed, a heading's checkbox ticks only the minions still listed under it.
- A dual-type minion sits under both its tribes, so ticking "Beasts, Tier 3" also ticks its row under its other tribe (one
  minion, one tick), and that other tribe's tier heading shows a dash.
- The Tier list was not given tribe headings inside each tier: the ask was the tribe section only.
- A tribe pill TICKS its tribe (the album shows those tribes' skins); it does not hide the other tribes from the list.
  Pressing it also scrolls the list to that tribe, so its tiers are in front of you to untick.
- Because a dual-type minion is one tick, turning the Beasts pill off also unticks a Beast / Demon minion, and a Demons
  pill that was gold then shows a ring.
- The rarity chips' counts and the rail's "collected" box stay category-wide while something is ticked.
- The label reads "Sort by" as asked, though the control narrows the album rather than reordering it.
- The A to Z / Tribe / Tier choice is not remembered between visits.

**Verified.** `collectionSkinTargets.test.ts` (model), `CollectionPh.test.tsx` (both tabs, end to end: ticking, headings,
tiers, search, keyboard, clear, lazy art). Looked at in a dev server served from the worktree, at 1920x1080.
