# 2026-12-10 — Cascades balance pass, and the Amplified state shelved

The owner's rulings on the Cascades balance read of 2026-12-09. Cascades (Set 5) and The Underbelly (Set 3) are not
live, so nothing here reaches a player and there is no patch note.

## What changed

- **Pack Elder / Culling Knife**: destroys a friendly non-Beast and the granting Pack Elder takes its stats (Gilded
  double). New `EquipmentDefinition.targetNotTribe`. It used to destroy a Beast and pay a random other minion.
- **Queen Morro**: "Your Shop spells cast an additional time." (Gilded 2). New `CardDef.shopSpellExtraCast`, read by
  `shopSpellBoardExtra` inside `spellCastsWithout`. Her combat repeat is gone.
- **Pit Warden**: Soul Jar costs 4. **Feast Master**: +3/+3 (Gilded +6/+6).
- **Backdraft**: Tier 3, 3/4. "When a friendly Demon dies, deal 3 damage to a random enemy." Gilded hits 2 different
  enemies. New combat factory `onTribeDeathDamageRandomEnemy`.
- **Piggy**: Quest is "Sell 6 minions". **Pocket Change**: Tier 4. **Mirror Image**: `singleCast`, text says so.
- **Pack Mother**: reward Discovers a Beast from Tier 5 or 6 (new `minTier` on the Discover spec).
- **Beastmaster**: Call of the Wild costs 2 and Discovers a Beast.
- **Amplified shelved, every set**: runes Amplification, Grand Workshop and Empty Hands, and minions Calibration Master
  and Amplification Agnus are archived. They still resolve by id and the machinery stays, so saves and replays hold.

## Builder calls the owner has not confirmed

- Backdraft answers only OTHER Demons' deaths, must be alive, and never hits the enemy hero.
- If the granting Pack Elder is gone when the Knife fires, the left-most other Pack Elder takes the stats.
  All-types minions count as Beasts, so they are not legal aims.
- Morro's extra cast is added after the multipliers; Shop spells only (no Ruby, Whisper or Gift).
- Call of the Wild's Discover is bound by the Shop tier like any other.
- Unused but kept: `combatSpellsCastExtra`, `onFriendlyDamagedBuffVictim`, `randomSecond`, the Calibration Wrench def.
- **Sleight of Hand was ruled "returns 1 Ruby ever, it's fine" but the code mints one more Ruby per extra copy of the
  rune.** Left unchanged; needs an owner call.

## Verification

Focused suites for every changed card, the set roster and rune list tests, the rules registry, then the full gate.
Follow-up after merge: re-sync the Location Balance planner (backup first).

## Batch 2 (same day): The Outskirts balance pass, new runes, hero Armor

Owner list, shipped as written (rules R-BALANCE-1210-01, R-RUNES-1210-01, R-WIZENED-1123-02 for Petah). The Outskirts is
live, so this batch has patch notes.

New engine pieces:
- `rallyGrantNamedCard` (Roarcollector), an arena effect for both phases.
- `onSpellCastBuffRandomTribe` takes `improveEvery` / `stepAttack` / `stepHealth` (Petah). The step count reads the
  card's own Shop-spell progress.
- Rune flags `runeEarthquaking`, `runeWalkThePlank`, `runeGoodBoy`, `runeSymphony`, `runeSharpenedMugs` (combat mods) and
  `runeMamaDrake` (Shop only). Factories read them through `ctx.runeHeldFor` and pulse the rune with `ctx.runePulse`.

Readings the owner has not confirmed:
- Petah pays before the cast is counted, so the 3rd spell pays the old amount. A Ruby pays the buff but does not count toward the improve. Casts in a fight count too.
- "Trigger twice" (Earthquaking, Symphony) is one extra fire and does not stack with more copies.
- Good Boy gives Health equal to the Attack given. Walk the Plank picks 3 different random Dwarves.
- Mama Drake is Shop only (the Runic Hoard precedent), per copy held.
- Sharpened Mugs is excluded from Cascades because Sharpened (Basic, +2 Health) already lives there.
- Roarcollector grants Help Wanted in the Shop and in combat.
- Tauntbreaker keeps Ward and loses Pummel (owner answer). Its Gilded text is the same as the plain one.

Griff is not Engraved any more (owner, same day). The engine's Engraved hand-copy carry-back stays (R-GRIFF-ENGRAVED-01).

## Batch 3 (same day): four more Outskirts changes

Owner: "make soul defiler end of turn cast staff of guel. Make big buggies echo get a staff of guel. Make the blart rune
'an adjacent' instead of both adjacent. Reduce enigmas buff by 1/1".

- **Soul Defiler**: End of Turn casts Staff of Guel only (Gilded twice). The Picnic cast is gone.
- **Big Huggies** (read from "big buggies"): Echo gets 1 Staff of Guel (Gilded 2). Was 2 and 4.
- **Enigma**: +4/+5 for the turn (Gilded +8/+10). Was +6/+7. (First "reduce by 1/1", then "Drop enigma to 4/5", read as the buff.)
- **Rune of Blart**: the meal goes to ONE adjacent minion. Builder call, not confirmed: with two neighbours the seeded
  run cursor picks one at random each time; with one neighbour it always takes it.
