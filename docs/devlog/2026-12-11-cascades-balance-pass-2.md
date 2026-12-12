# Cascades balance pass 2, and five shared cards (2026-12-11)

Owner list "Cascades Balance" (2026-12-11). Rule: R-BALANCE-1211-01 (new). Branch `feat/cascades-balance-1211`.

## Owner answers to the four open points

- Orivax, Recaller, Queen Morro, Vellum and Pourman change in EVERY set (one design per card, the 2026-11-29 ruling).
  Only Orivax and Recaller are in The Outskirts, so only they get a patch note.
- Little Batty is Tier 5, 4/9 and takes Gem Bastion's Shop slot. Bastion is its reward form only.
- "archive leech": Leech leaves Cascades only.
- Stopwatch: Pocket Watch keeps its Quest; the Stopwatch it becomes has the new Start of Turn text.

## Numbers only

Cluck 1/1. Pack Mother 12. Hibernator 7. Leash 3 Gold. Silverback 8. Bloodmoon Alpha +5/+6. Small Print: Tier 3 or 4
Demon. Sparky 250. Moshmellows T4 5/5. Fine Dining T2 2/1. Town Crier 4. Piggy +1 max Gold. Gold Miner 35. Pourman T2.
Orivax 1 additional time. Roster: Leech, Foamguard and Picnic out; Beer Gut Bud in (appended last).

## Reworks, and where they live

- **War Colt**: new factory `rallyBuffHandTribePerTribePlayedTurn` (one body in `core/effects/cascadesBeasts.ts`, both
  phases). One seeded Beast in hand takes the lump; `buffHand` makes it permanent in a fight. `warColtText` now takes
  the played-this-turn reader Fetch uses. The old factory stays in the engine, unused.
- **Napkin**: aimed at a friendly Demon (`targetTribe`, `mayTargetSelf`), Soul Jar's body with `random: 1`. New
  Equipment field `needsShopMinion`, read by the one aim rule, so an empty Shop refuses the use before any Gold.
- **Sparkscale**: Flamebeat's `rallyCastNamedSpell` with Growth. No new code.
- **Textbook**: Hoard renamed (id `hoard` kept), `upTo: 1` offers Shop spells at or below the Shop tier.
- **Queen Morro**: back to the passive `combatSpellsCastExtra`, now Shop spells only. `castInCombat` adds her extra
  casts once the cast's spell is known (named up front, or settled by the first cast's probe). The Ruby fold in
  `playRubyOn` is gone. `spellCastRepsFor` no longer includes her.
- **Royal Edict**: one charge; `nextSpellExtra` / `spendNextSpellCharge` take `shopSpell` (false at the Ruby and
  Whisper cast sites), so only a Shop spell reads or spends it.
- **Recaller**: `effects: equip -> recollection`. The Equipment runs Recaller's old copy body with `except: sp_tuneup`
  (Tune-Up refreshes the charge, so copying it would loop). The Recollection RUNE is a different thing, same name.
- **Little Batty**: new Quest goal `rubyOnSelf`. Shop: `fireOnRubyPlayed` -> `tickMinionQuestRubyOnSelf`. Combat:
  `playRubyOn` -> `ctx.rubyCastOn` -> simulate's `tickMinionQuests(..., target)`. Bastion (`k_gembastion`, renamed,
  now a token with Taunt only) keeps `rubyPlayedRegainWard`.
- **Stopwatch**: `battlecryGainRandomMinion` on `startOfTurn` with `tribe: 'mostCommon'` (`mostCommonTribe`, the Duos
  helper: a tie is a seeded pick).
- **Tune-Up**: `less: 0`.

## Judgement calls to check

- War Colt picks a RANDOM Beast in hand (the list said "a Beast in hand").
- Royal Edict's text reads "Improve your Shop spells by +2/+2" (the game's wording for spell power), not "give".
- Gilded Royal Edict: the next Shop spell casts 3 times. Gilded Recaller: 2 copies. Gilded Stopwatch: 2 minions.
- Little Batty has no keywords of its own; Taunt arrives with the evolve.
- Textbook offers Shop spells at or below your Shop tier (the list said "discover a shop spell").

## Later the same day: Griff, Runic Beetle, Beardsley

Three more owner changes on the same branch.

- **Griff** reads "When a different friendly Beast dies in combat". A dying Griff never summons a Griff
  (R-GRIFF-DIFFERENT-01). Reading to confirm: "different" means any Beast that is not a Griff, so two Griffs in hand
  do not trigger each other and a board Griff dying summons nothing.
- **Runic Beetle**: the second option is Flurry and +3 Attack again (Gilded +6). The Rise option keeps +2/+1. No
  shipped card grafts a summon Echo now; `battlecryGrantSummonEcho` stays in the engine and is tested through a
  probe card (`dbg_echo_beetle`) in `cascadesRoster.test.ts` and `grantedEchoText.test.tsx`. Its presentation
  policy entry was removed (the registry allows no ghosts) and must come back with the next card that uses it.
- **Beardsley**: a flat +5/+5, no improve (R-BALANCE-1211-02). Reading to confirm: the owner named Beardsley, which
  is an Outskirts card and not in Cascades. Vicious, the Cascades card with the same effect, was left alone.
  The order golden G4 (live improve steps) now runs on Vicious.
