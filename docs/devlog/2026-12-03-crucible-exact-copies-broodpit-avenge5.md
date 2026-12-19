# Crucible summons exact copies; Broodpit is Avenge (5) (2026-12-03)

Two owner asks from player reports. Rules: R-RUNE-CRUCIBLE-EXACT-01, R-RUNE-BROODPIT-AVENGE5-01.

**Crucible (Lemon).** "gem carver with this didnt summon the thing with its rubies as stats when it came back". The
Crucible bank kept only Attack, Health, keywords and Gilded, then re-summoned the printed card with those stats. The
Ruby buff ledger (what Gem Carver's Echo reads), copied / granted Echoes, tallies and quest counters were all dropped, so
the returning Carver's Golem was a bare 1/1. Owner: "It should summon exact copies of the minions destroyed." The
Reclaimer's exact-copy capture was lifted out of the Reclaim loop into `exactCopyBody` (simulate.ts) and extended to
every `BoardMinion` field `instantiate` reads, plus a `live` half for what only exists on the combat body (the effects
list, folded tribes, the mid-combat `rubyGain`). Both The Reclaimer and the Crucible land it through `landResummon`, which
now returns the copy so the Crucible can chain them left to right in destroyed order. Copies are taken at current Health
(the old bank used max Health). Text: "...After your last minion dies, summon **exact copies** of them."

**Broodpit (Rooks).** His screenshot showed Rune of Duplication plus two Broodpits (art match: gold heart on a purple
hexagon, `rune_broodpit.webp`). At Avenge (4), two copies summon 4 Taunt Imps per 4 friendly deaths, so the Imps refill
the meter and the side cannot lose (a draw at the 300-swing iteration guard). A first draft made Broodpit unique; the
owner replaced it: "make it work with duplication and instead make it avenge (5)". The threshold is now one constant,
`BROODPIT_AVENGE` in core, read by `simulate` and the badge counter (`runeTally.ts`).

Loop rule of thumb: Imps per window = 2 x Broodpit copies x (1 + Fury copies); it loops when that reaches 5. Fixed: two
Broodpits, and Broodpit + Fury (both 4 per 5). Left unfixed: two Broodpits + Fury (8), one Broodpit
+ two Furies (6), three Broodpits (6) still draw at the guard. OWNER-ACCEPTED: "i dont think any hero can get those
combinations of runes anymore, so it's fine". Pinned as current behaviour (documentation) in `broodpitAvenge5.test.ts`.

Snapshots: a recorded board stores `questMods` (`runeBroodpit: true`, `flagCopies`), never the threshold, so a served
seat fights at Avenge (5) from this build on (retroactive, as the owner expected). Replay v2 files store the combat
result verbatim and never re-simulate, so old replays play back unchanged. Only the dev bug-repro tools (`bugs:repro`,
the window replay) re-run the reducer; a capsule recorded before this change whose fights involved Broodpit will diverge.
