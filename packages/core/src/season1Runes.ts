/**
 * SEASON 1 RUNES (set 6, owner planner board 2026-12-21): the printed numbers both phases read (`simulate.ts`, the Shop
 * module `packages/sim/src/season1Runes.ts`, the badges and the live text), so the halves cannot drift. Every value is
 * PER COPY held unless it is a cap or a threshold.
 *
 * A shipped rune whose RULE the season changes keeps its combat flag and arms it with `season1: true` on the reward
 * (`RunState.season1Runes`, `QuestCombatMods.season1Runes`); every reader branches on that marker, so the shipped rune
 * is untouched. The brand-new runes have flags of their own.
 */
export const SEASON1_RUNES = {
  /** Golden Handshake: "When you Gild a minion, give your minions +3/+2 and improve this." Improves by the same amount. */
  goldenHandshake: { attack: 3, health: 2 },
  /** Bulwark Line: "When a minion loses Ward, give another friendly minion Ward. (3 times per turn.)" */
  bulwarkLinePerTurn: 3,
  /** Bastion: "Start of Combat: give your 2 left-most minions Ward. If they have Ward, upgrade it to Resilient Ward." */
  bastionTargets: 2,
  /** Warm-Up: "Your minions gain Rally: gain 1 Gold next turn." */
  warmUpGold: 1,
  /** Grave Tithe: "Whenever a minion Rises, gain 1 Gold next turn." */
  graveTitheGold: 1,
  /** Gravedigger: "After you destroy a friendly minion in the Shop phase, give your Undead +3/+4." */
  gravedigger: { attack: 3, health: 4 },
  /** Second Wind: "After a friendly minion Rises, give your minions +3/+2 permanently." */
  secondWind: { attack: 3, health: 2 },
  /** Trade-In: "When you Sell 3 minions, your next card purchase is free. (Once per turn)" */
  tradeInSells: 3,
  /** Grevlin Incorporated: "They only require 2 sold minions to activate." */
  grevlinSells: 2,
  /** Aggressive: "When a friendly Beast attacks, deal 1 damage to it and give it +3/+3, twice." */
  aggressive: { damage: 1, attack: 3, health: 3, times: 2 },
  /** Horned Up: "When a friendly Beast attacks, give all friendly and summoned Beasts +3 Attack." */
  hornedUpAttack: 3,
  /** Armored Hide: "When a friendly Beast takes damage, give it +2/+2." */
  armoredHide: { attack: 2, health: 2 },
  /** Fated: "Whenever you cast a Shop Spell, give a minion of each type +2/+3." */
  fated: { attack: 2, health: 3 },
} as const;

/** SMART REFRESHES (Season 1 Epic, owner 2026-12-22): 1 Refresh in 4 is helpful and the 6th is certain. On a helpful one: a
 *  Tier 7 minion, a minion only runes give ("definitely make this rare"), and a Gift in the spell slot, each on its own chance. */
export const SMART_REFRESH = { chance: 0.25, sureBy: 6, tier7Chance: 0.15, rewardChance: 0.05, giftChance: 0.25 } as const;
