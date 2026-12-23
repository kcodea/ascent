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

Wait for about 75 complete games there, from several players (Cascades had 74 from 7 players and its last rounds are thin).
Then, for each location on its own:

1. Add it to `STRENGTH_SETS` in `boardStrength.ts` with new version names (`set8-v1`, `set8-rounds-v1`), and load its two
   files in `loadStrengthReference` and `loadRoundSets`.
2. `npm run strength -- refs --set set8` draws the frozen boards from that location's own games.
3. A migration that adds the two names to `strength_ref_current(set)` and `rounds_ref_current(set)`
   (`2027-01-09-strength-per-set.sql` is the pattern; it must be applied first).
4. `npm run strength -- rescore` writes the scores of the games already played. An owner applies both files.

From then on the pool asks for that location's games by the player's medal, with no other change (`setTakesBand`).

## Left to do

- Squatimus's Overflow picture on the Season 1 card needs a look in a real game.
- The Season 1 Culling Knife can still be fired with no Beast on the board to take the stats: it costs 3 Gold and does nothing.
- Balance pass, recorded opponents for the set, and strength reference files (above).
