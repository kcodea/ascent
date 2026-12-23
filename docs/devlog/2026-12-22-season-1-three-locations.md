# Season 1: three locations live at once (developers only)

Owner 2026-12-22. Three sets (`set7`, `set8`, `set9`) over `set6`'s cards, each with five tribes. Rules R-SEASON-01 to 06, launch
steps in `docs/season-1.md`.

Worth knowing:

- **A location is a set id**, because the pool, strength, reports, guides and stats already split by it. The ids are `set7` to
  `set9` because the guides server and analytics SQL accept only `set<number>`; readable ids broke guides.
- **Two runes name a tribe without being gated by it**, so they are left out by id: Grim Toast (Dwarf and Undead) and Uninvited
  Guests (Beast). `season1Places.test.ts` scans every card, rune and quest for the next one.
- **A rune that grants a rune ignored the run's tribes.** Fixed for the three locations only, through `runeOfferedIn`. On live
  Cascades it still can: changing it there would change what a recorded game's seed draws.
- **Only the three locations lend to each other** (owner, the same day). The first version borrowed the newest fitting game from any
  set. Now older sets lend nothing and opponents are generated until Season 1 games exist.
- **Borrowed games are checked on every board**, not on the game's tribe list. A Cascades game can play a Dwarf in its last round.
  The server function takes the list of missing cards from the client, so the database needs no card list.
- **Unscored means unscored.** A set with no reference used to be labelled with The Outskirts' version. It has its own label now.
- A guide takes at most 8 sets and the registry now has 9, so a guide that fits them all drops the oldest.
