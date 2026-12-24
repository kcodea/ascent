# A Gilded Spear Warden wears its death bonus exactly doubled (2026-12-24)

Owner: "Gilded spear warden should be gaining double value, are they not?" They were not.

| Case | Before | Now |
| --- | --- | --- |
| Gilded, then 1 Warden dies | 12/6 | 16/8 |
| 3 deaths, then Gilded in place | 20/10 | 32/16 |
| 3 deaths, then tripled | 44/22 | 32/16 |

## How

- `cardBuffs.knit` still stores the PLAIN rate, and a Gilded death is still ONE death. The doubling is applied per body.
- One rule in `packages/core/src/gild.ts`: `enchantMul` (what a body wears) and `gildEnchantGain` (what a body gains when it
  is Gilded). A card opts in with `gildedDouble: true` on its `cardDeathScaler` marker. Only Spear Warden has it.
- Readers: combat (`noteCardDeath`, `applyAuras`, `applyCombatGains`, every combat Gild), the Shop (`gildMinion`, buys, swaps,
  `riseReturn`), triples (`goldenStatsFromCopies` lifts the bonus off each copy, then adds it twice) and the card text.
- `gildMinion` takes a third argument, `run`, for callers that must not count a Gild but still need the size of the bonus.

## Known limits

- A triple with past deaths is now smaller than before (32/16, not 44/22). The owner accepted this.
- Salandaman (Duos) has the same shape and is NOT doubled when Gilded. Left alone on purpose.
- A teammate's Gilded copy from Cindy (`gratitudeCopyOf`) stays a plain base copy, as before: it never carried the bonus.
