# Crucible summons exact copies; Broodpit is off the duplication list (2026-12-03)

Two owner asks from player reports. Rules: R-RUNE-CRUCIBLE-EXACT-01, R-RUNEDUP-BROODPIT-01.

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
hexagon, `rune_broodpit.webp`). Two copies summon 4 Taunt Imps per 4 friendly deaths, so the Imps refill the meter and
the side cannot lose (the test shows a draw where one copy loses). Broodpit joins `RUNE_DUP_UNIQUE` beside Ornate Clock:
a second copy does nothing however it arrives, the forge never re-offers it, and `runeCombatModsFor` fields one copy for
a recorded seat that holds two. Excused in the Doc Bot rune differential (`historyRegistry.ts`).

Still open for the owner: one Broodpit plus Rune of Fury (Basic, "Your Avenge effects trigger twice") reaches the same
4 Imps per 4 deaths and also draws instead of losing. Not changed here.
