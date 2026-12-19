# 2026-12-14 — Cascades is the live location

**Owner:** Cascades launches together with the Season 0 ladder reset (`2026-12-14-season-0-reset.md`). This is the
switch, prepared ahead so launch day is merges and server steps only.

## What changed

- `SETS.set5.enabled = true`, `SETS.set2.enabled = false` (`packages/content/src/sets.ts`). `activeSet()` is
  first-enabled-wins, so both lines move together.
- Nothing else in the engine moves: a run pins its set at creation, so a game under way at The Outskirts finishes
  there, and replays of old games read their own set.
- Tests that assumed "the live set is Set 2" now name the set they mean.
- GAME-RULES, card-sets.md, R-LOCATION-14 and a patch note.

## A defect the switch exposed (fixed here)

With Cascades as the default set, the beat conservation sweep (`docbot/beatConservation.test.ts`) plays Cascades
cards for the first time and found 69 orphan consequences: a Quest minion's count logged `counterChanged` under the
player's own action (a sale, a play, Gold spent) and under a fight's settle, where no trigger scope is open. Nothing
read those events (the screen reads Quest tally events only at End of Turn), so no player saw a wrong number. Fix:
`logMinionQuestTick` logs only inside a trigger scope (`PresentationCollector.inScope()`, new). Rule
R-MINIONQUEST-TALLY-03.

## Tests that named the live set

Twelve files asserted "the live set is Set 2" in some form. Each now names the set it means. Three (the Bronze
strength cap, the peak cap, a band's exclusions) are pinned to The Outskirts on purpose: they describe a set with no
snapshot fallback, and Cascades has one. New: a day-one check that a Ranked game is a Cascades game with eight seats
filled when no recorded game exists (`cascadesLobby.test.ts`).

## Known gaps at launch (none is new; each was true while Cascades was dev-only)

- **No location reveal in a player build.** The Cascades place is still `provisional` (`locationReveal/locations.ts`):
  painting, parchments and the announcer line exist, the travel and ambience sounds do not. A player build opens the
  gate straight onto hero select with no line and no parchments.
- **Little Batty has no art.** A picture exists only outside the main art folder, so it was not wired.
- **No Cascades achievements and no Cascades guides.** Set 2 achievements stop counting (they count only in Set 2 runs).
- **The strength reference is built from Set 2 boards.**
- **Few recorded Cascades games.** Tables fill from Cascades games first, then The Outskirts' Bronze games
  (R-LOBBY-FALLBACK-01). While Cascades has few games, its own games are seated with no band exclusion, so a Bronze
  player can meet the strongest recorded Cascades run. That is the rule as approved on 2026-12-12, not a regression.
