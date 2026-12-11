# 2026-12-11 — `verify` red on main: Versus pinned match re-pinned, pack duplicate flake closed

Two test-only fixes. No game or server code changed.

**Versus (`versusMatch.db.test.ts`), red on every run since #3119.** The test pins the database's `random()` so the
scripted match is the same every run, and plays at most 39 rounds. Seed 0.5 ran 26 rounds at `1718b6be7` and 41 at
`c650cf725`: rune offers went tribe only, so the same seed deals different runes and plays a different match. With
the bound lifted the 41-round match passes every assertion (knockout, damage totals, both clients' histories, the
reconnect), so this was a longer match, not a Versus bug. Re-pinned to 0.3 (18 rounds) and the loop now plays up to
79. A sweep of ten other seeds ran 11 to 35 rounds, all green.

**Packs (`packs.db.test.ts`), flaky at about 1 run in 50.** "duplicates pay their own rarity once" opens a pack with
unpinned `random()` for a player who owns everything and expects five duplicates. The file sets `holoPermille` to 0
for exactly this reason (`HOLO_OFF`), but two earlier tests restore the economy with
`setEconomy(DEFAULT_PACK_ECONOMY)`, which puts the default 10 per mille back for everything after them. An owned
minion skin then sometimes opens holographic (`duplicate: null`). Measured in file order: 11 non-duplicate cards over
600 opens before, 0 over 600 after. `setEconomy` now re-applies `HOLO_OFF`; the holographic block at the end still
sets its own chance directly.

Worth knowing: any content change that moves what a seed deals can lengthen the pinned Versus match again. The
assertion message says to re-pin; print `rounds` per seed to pick one.
