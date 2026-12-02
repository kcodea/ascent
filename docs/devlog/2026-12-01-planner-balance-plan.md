# Planner balance plan (2026-12-01)

The owner's first plan exported from the location planner ("Copy plan"), implemented as one PR. Every line's
"before" value was checked against main first; all 15 matched.

- **Cinderchef** (note): the REPEAT form (R-REPEAT-01). `rallyBuffSelf` gained `repeatPerShopSpell`: a Rally grants
  +1/+1 once, then once more per Shop spell this turn, each its own grant (both phases, one body in arena.ts). Gilded
  doubles the step (+2/+2), the pattern Cinderchef already had. Live text folds `(×N)` into the Repeat sentence
  (`shopSpellRallyText`). The old `perShopSpell` path stays for any other user. R-CINDERCHEF-01 updated.
- **Candle Conduit**: 8/7; `rubyGainedCast` gained `targets` (2 other Kobolds); Gilded now casts 2 Rubies on each
  target (it used to reach 2 Kobolds with 1 each). Without `targets` the old shape holds. R-CONDUIT-01 updated. The
  plan's Gilded wording said "friendly **Kobold**" for two targets; shipped as "**Kobolds**".
- **High King Mykel**: every 5 Shop spells (param only; the countdown text reads it).
- **Great Pot**: `buffOnePerTribe` gained `spellPowerMult`; Great Pot sets 2, so spell power folds twice into each
  grant, and `spellDisplayText` prints the doubled live value. R-SPELLPOWER-MULT-01.
- **Call of the Wild**: equipment `baseCost` 1 -> 3; Beastmaster's "Equip Call of the Wild (3)" text follows.
- **Summoning Bulwark, Pre-emptive Assault**: moved verbatim to `cards/archive.ts` (resolvable by id, in no set).
- **Runic Hoard**: Shop spells only (R-SHOPSPELL-01) at +3/+3. The Ruby path no longer pays it; a Spellstone Ruby
  still does (it counts as a Shop spell, `countRubyAsShopSpell`).
- **Compounding Wages** (note): buff target `tribe` -> `tribeBoard` (board Dwarves only; still improves).
  R-WAGES-BOARD-01.
- **Returning Pack** 6 Beasts, **War Drum** +1 extra and cost 3, **Blart** 4, **Coffers** 2, **Guiding Candle** 4,
  **Jungle** 3.

Doc Bot: contracts regenerated (`npm run docbot:sync`; 1328 objects after the two archives). The unresolved-parse
pin moved 275 -> 276 for Great Pot's new sentence, which has no grammar yet.

## Added the same day: +10 hero Armor and the per-mode cap lift

Owner, relayed by the coordinator: "+10 armor to all heroes across the board and uncap damage in top 4 now. for duos,
it is uncapped at top 2 teams. for versus modes, uncap at round 12 for now."

- **Armor** (R-HERO-ARMOR-10-01): every hero's `armor` in `heroes.ts` +10 (62 heroes, each line stamped with its old
  value). Left alone: the flat `startingArmor` 15 for seats that play no hero (Practice bots, tutorial seats, Gauntlet
  rivals). Raising it to 25 was tried: it slowed a dominant Practice game from 15 rounds to 18, against the owner's
  2026-08-25 pacing ask (practiceBots.test.ts), and the ask named heroes. Also left alone: the tutorial's authored mid-game state (`learnAncients.ts`,
  Armor 4) and any run or lobby already in progress (seat Armor is dealt at creation and saved).
- **Cap lift** (R-LOSS-CAP-LIFT-01): `lossCap.ts` gains `CAP_LIFT` (4 seats / 2 teams / round 12), `capLifted` and
  `modeLossCap`. `roundLossCap(rules, round, seatsAlive?)` applies the solo rule by default and a view's `rules.capLift`
  otherwise; `runLossCap` / `playerLossDamage` / the lobby settle / the headless lobby / the rail all pass seats alive
  entering the round. Versus resolvers read `versusRoundCap` (from round 12); Ranked Duos `rankedDuosRoundCap(round,
  teamsAlive)`. The Versus views carry `capLift` so the rail's Max dmg agrees with the resolver (Ranked Duos as 4 seats,
  its two-seat teams falling together). The round table and its round-15 uncap are unchanged underneath.
- Not covered: the replay player's odds backfill still uses the round table for past rounds (it has no seat count).
- The Versus resolver ships on the Versus worker: the new cap and Armor reach live Versus once it is redeployed.
