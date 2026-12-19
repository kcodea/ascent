# 2026-12-03 — Rossler: a turn-4 Choose One hero, six Ancients, a bespoke heal

Owner spec (via the lead): "Rossler - 13 armor" (revised the same day to 16 total). His passive power, **The Light**
(renamed the same day from "Handsome, Intelligent and Charming"), opens a Choose One of two of three faces at the Start of turn 4, kept for the game.

## How it is built

- **The pick rides the hero-power Discover** (`powerOffer`, new slot `rossler`). The option ids are FACE ids
  (`rossler-handsome` …), which are also the art keys. Reusing the Discover gave the modal, the bots' answers, saves,
  spectating and replays for free. `pickPower` sets `RunState.rosslerFace`; nothing is adopted or re-latched.
  `rossler.ts` owns the faces, the seeded draw, the live text and `rosslerPowerArtKey`.
- **Handsome** is an Avenge listener in `simulate` (`QuestCombatMods.rosslerHandsome`), per combat, capped at two fires
  (a Fury repeat spends a charge). It needed a NEW combat event, `heal` (one per fire, so a fire is one beat), folded by
  the replay, the achievement metrics, the combat trace and the harness. The UI gives it its own moment kind (`heal`), a
  pacing key and a `healFx` channel; `rosslerHeal/rosslerHealFx.ts` plays a bespoke Pixi scene built from the quest
  scene's painted textures (source gather and glint on his power button, a gold comet per ally left to right, then per
  ally a hot flash of a few frames, a warm glow under the card, a ring at its feet, a star wink at its corner, motes and
  badge sparks, and a one-shot lift of the card), with each Health number held to its own landing. Every value is in
  `rosslerHealConfig.ts` behind the 💛 Rossler Heal DEV tuner. Iterated over nine recorded rounds; approved by the owner.
- **Live badges**: the power wears the shared Avenge disc (3, 2, 1, 0 on the paying death, back to 3) and a pill for the
  fires left this combat (2 left, 1 left, 0 left dimmed), both read per beat from the replay's quest fold
  (`rosslerBadges.ts`; the fold gained `avengeDeaths`, which counts Rise / Rebirth deaths as the simulator's Avenge does).
- **Hover terms and the paged card**: the face words in his power text are underlined hover terms on every surface
  (`RosslerRuleText`); in game his power's hover is the Ancients preview's paged card, now a shared `PagedPreview` shell.
- **Intelligent** sits in `applyEndOfTurnBody` beside Tempest, repeated by `endOfTurnRepeats`. It reads a new
  `lastShopSpellThisTurnId` (the R-SHOPSPELL-01 test), set in `castSpell`, reset each wave.
- **Charming** is a hero Start of Combat beside United Front, and Combat Prowess replays it in the Shop.
- **Ancients** (`ANCIENT_PAIRINGS.rossler`): six new primitives (`foeDeathGivesAttack`, `firstBuyTierSpell`,
  `socLeftmostImmune`, `eotCopyTopHealthShop`, `eotRepeatsExtra`, `socDestroyLowestGiveStats`). Time adds 1 to
  `endOfTurnRepeats`, ADDED to Chronos. War reuses Bounty Bot's `attackImmuneLeft`. Bonds uses the real kill path.
- **Art**: `powers/rossler.webp` (RosslerHP) is the default; the face art replaces it once picked, on the panel, the
  foe's power in combat and the scout card (new display-only `BoardSnapshot.rosslerFace`). Hero Select line:
  `audio/heroes/rossler.mp3` ("I knew y'all would pick me, man.", ElevenLabs Roger on v3 with a slight Southern tag),
  levelled to the hero-select target.

## Judgement calls (flagged for the owner)

Armor 16 is the total (the +10 is already folded into every hero's number). Time adds to Chronos. War's "twice per
combat" = the first two attacks. Fortune's spell is a Shop spell of the minion's tier (lower-tier fallback). Bonds gives
each of the two the full stats, and spares a lone minion. Handsome spends a charge even when nobody is hurt. His
achievement title is a placeholder ("Heartthrob").
