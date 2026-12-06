# 2026-12-06 — Rossler balance pass

Owner balance (Kevin, chat 2026-12-06):

- **Handsome**: cap raised from 2 to **4** triggers per combat.
- **Intelligent**: End of Turn copies the **first** Shop spell cast this turn (was the last).
  `lastShopSpellThisTurnId` renamed to `firstShopSpellThisTurnId`; `castSpell` sets it with `??=`.
- **Charming**: rewritten. Was Start of Combat Wards; now "When a friendly minion is attacked, give it
  Ward. Twice per combat." Lives in `simulate.ts` `resolveAttack`, right after the Pack Tactics slot and
  before the hit, via `QuestCombatMods.rosslerCharming { perCombat, flag, label }`. Shop-side Combat Prowess
  replay of Charming is removed (it no longer has a Start of Combat body). Live "N left" pill in the
  status bar reads the `rosslerCharming` questTrigger flag through the replay fold (`charmingFires`).
- **Ancient of Death**: 3 times per combat (was 2).
- **Ancient of Fortune**: the first **2** minions bought each turn give a Shop spell of their Tier (was 1),
  with a live "(N left this turn)" countdown.

Judgement calls (flagged to owner):

- Intelligent still copies only Shop spells (Rubies, Gifts, Clues never count), as before.
- Charming's Ward lands before the hit, so it blocks the attack that triggered it.
- A target that already has Ward does not spend a charge.
- Cleave neighbours are not "attacked"; only the swing's target is.
- A Starform buy counts toward Fortune's 2 (it shares the minion-buy counter).

Rules registry: R-HERO-ROSSLER-02/03/04, R-ANCROSSLER-01/02 updated. Patch note:
`packages/ui/src/patch-notes/2026-12-06-rossler-balance.ts`.
