# Season 1 (Set 6): what it is and what is left

**Status: goes live with this release.** Its three locations (`set7`, `set8`, `set9`) are enabled and Season 0's Cascades (`set5`)
is off. `set6` itself is never live: it is the card list the three share. Source of the design: the owner's Location Builder
board (last baked in 2026-12-22).

## How it is built

- It starts from Cascades (`inherits: 'set5'`), drops 22 minions, brings in 15 cards from other sets, and adds 42 new objects
  (one of them, Black Ice, only comes from Revenant's Evolve). Six tribes; a run draws five.
- **A changed card is a fork.** It is a copy with the id `s6_<base id>` (`cards/set6/fork.ts`), so the shipped card never
  moves. 78 cards and spells and 28 runes are forks; the new runes are in `runes.set6.ts` `NEW_RUNES`. Code that names a card by id must go through
  `forkBaseId` / `isCardOrFork` (core) or `season1ForkBase` (content): R-S6-FORK-BASE-01.
- The rules it adds to the engine are in `docs/GAME-RULES.md`, "Season 1 (Set 6)".

## Three locations (built 2026-12-22)

| Set | Location | Tribes | Minions |
|---|---|---|---|
| `set7` | Cascades | Beast, Demon, Dragon, Dwarf, Kobold | 202 |
| `set8` | The Sunken Archive | Beast, Demon, Dragon, Kobold, Undead | 200 |
| `set9` | The Emberforge | Demon, Dragon, Dwarf, Kobold, Undead | 200 |

- Each is its own set over `set6`'s card list (`season1Place` in `sets.ts`), so recorded games, strength, reports and stats
  are kept apart by set id with nothing new on the server. `set6` is only the shared list now. Edit cards there.
- **The roll** (R-SEASON-02): `liveSetFor(seed)` in `runTribes.ts`. Anything that asks where a new game is played must ask it
  with the seed, not `activeSet()`, which is only the first live set.
- **Opponents** (R-SEASON-04): own games, then the newest that fit from the season's other two locations, then generated.
  Older sets' games are never borrowed (owner 2026-12-22), so at launch every opponent is generated until games are recorded.

### Going live

The client side is in the release PR. The server steps, their order and the undo are in `docs/rank-season-runbook.md`, 6g.

### Giving a location its strength reference

A location is scored as soon as it has 20 complete recorded games of its own (owner 2026-12-23). `npm run strength -- places --check`
prints the counts, and every re-score (each Ship Ascent runs one when fights changed) says when one is ready.

1. `npm run strength -- places` draws the two frozen files of every location that has reached 20, from its own games only, and
   adds it to `packages/sim/src/lobby/strengthSets.ts`. Below 20 it does nothing.
2. `npm run strength -- rescore --set set8 --out supabase/backfill/set8-scores.sql` writes the scores of the games already played.
3. Merge, and ship: the reference reaches players with a release. An owner applies the scores file after it.

The database already knows the names (`supabase/migrations/2027-01-13-season-1-strength.sql`, applied once, by an owner).
From 20 games a late round can have only a few boards. A round with fewer than 10 also takes the final boards of games that
ended before it (`fillThinRound`), and thin rounds are fought again with new dice, so scores keep the same scale.

All of a location's own games are drawn whatever the player's medal (`setTakesBand`); the table then seats the ones in the
medal first. At about 75 games, draw the files again under new version names (`set8-v2`), which also needs a new migration, and
let the pool ask by medal.

## Left to do

- Squatimus's Overflow picture on the Season 1 card needs a look in a real game.
- The Season 1 Culling Knife can still be fired with no Beast on the board to take the stats: it costs 3 Gold and does nothing.
- Balance pass, and each location's strength reference when it reaches 20 games (above).
