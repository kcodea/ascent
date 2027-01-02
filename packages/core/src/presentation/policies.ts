/**
 * BEAT SYSTEM — the presentation-policy registry (PR 1). GENERATED 2026-08-12 from the live content surface,
 * then hand-adjusted; regenerate deliberately, never blindly (hand adjustments live here).
 *
 * Every automatic effect in the game is classified here — 654 entries. `flagged: true` marks entries
 * where the heuristic default deserves an owner look (the PR-1 review workflow). The coverage tripwire lives
 * content-side (`presentationPolicies.test.ts`): an unclassified new effect FAILS CI, a silent entry without
 * a reason fails, and a registry key no live content produces fails (no ghosts).
 */
import type { PresentationPolicy, PresentationPolicyEntry } from './types';

export const PRESENTATION_POLICIES: Record<string, PresentationPolicyEntry> = {
  // ── CARD EFFECTS — factory × trigger (heuristic default by trigger; flagged = owner review) ──
  'factory:addFodderNextShops:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:addTavernFodder:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:avengeAddFodder:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeBonusGold:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeBuffImps:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeCopyLeftmostHandSpell:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeGiveAttack:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeGrantRandomSpell:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeCastTribeAttack:avenge': { policy: 'ownBeat', family: 'avenge' }, // Soul-Lantern Hierophant (set 3)
  'factory:avengeSummonRubyStats:avenge': { policy: 'ownBeat', family: 'avenge' }, // Kurse (set 3)
  'factory:avengeGrantSpell:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeGrantSpellPower:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeImproveSummon:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeImproveSummonBuff:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeMaxGold:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengePlayRubies:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeShieldAttack:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeSummon:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeSummonAttack:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:avengeGrantRandomTribeMinion:avenge': { policy: 'ownBeat', family: 'avenge' }, // Grobbus
  'factory:avengeSummonImps:avenge': { policy: 'ownBeat', family: 'avenge' },
  'factory:battlecryAllDemonsConsume:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryArmGrimoire:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBonusGoldNextTurn:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:battlecryBonusGoldNextTurn:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBuffFodder:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:battlecryBuffFodder:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBuffImps:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBuffMagnetics:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBuffSpellPower:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:battlecryBuffSpellPower:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBuffTarget:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryReplayTargetEndOfTurn:onPlay': { policy: 'ownBeat', family: 'shout' }, // Roomworks (2026-10-10)
  'factory:battlecryGrantSpell:onSell': { policy: 'ownBeat', family: 'economy' }, // Riverback (2026-10-10): Sell, get a Dragonflame
  'factory:battlecryBuffTargetPerGoldSpent:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBuffTribe:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBuffTribeOthersAttack:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBuffUndeadAttack:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryCastTaughtSpell:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryConsumeShopRandom:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryCopyEcho:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryDestroyForSpell:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryDestroyForDiscover:onPlay': { policy: 'ownBeat', family: 'shout' }, // Cage Breaker (set 3)
  'factory:battlecryDiscoverMinion:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryDiscoverSpell:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryDoubleNextSpell:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBuffNextSpell:onPlay': { policy: 'ownBeat', family: 'shout' }, // Starpath Vendor
  // ── Set 3 Celestials — THE STARFORM ROSTER (owner spec 2026-09-12) ──
  'factory:battlecryCreateStarformOrBuff:onPlay': { policy: 'ownBeat', family: 'shout' }, // Star Seed
  'factory:buffThisShop:onPlay': { policy: 'ownBeat', family: 'shout' }, // Wishing Star (Shout half)
  'factory:battlecryStarformConsumeShop:onPlay': { policy: 'ownBeat', family: 'shout' }, // Accretion Warden
  'factory:battlecryBuffThisShopPerSpellsThisTurn:onPlay': { policy: 'ownBeat', family: 'shout' }, // Rocket Power (was Shooting Star)
  'factory:collapseExtraTargets:passive': { policy: 'passive', family: 'passive' }, // Nova Herald — a marker read at Collapse time, never a beat
  'factory:combatSpellsCastExtra:passive': { policy: 'passive', family: 'passive' }, // Queen Morro (back in combat 2026-12-11): read live by the combat cast path; each extra cast announces itself
  'factory:equipmentUsesAndDiscount:passive': { policy: 'passive', family: 'passive' }, // Grand Architect (Cascades): a marker read by the Equipment charge and cost rules, never a beat
  'factory:equipmentAmplifyAll:passive': { policy: 'passive', family: 'passive' }, // Amplification Agnus — a marker read at Equipment activation, never a beat
  'factory:battlecryCollapseStarform:onSell': { policy: 'ownBeat', family: 'economy' }, // Solburn (2026-10-13): Sell, Collapse your Starform
  'factory:deathrattleGiveMaxStatsRandomTribe:onDeath': { policy: 'ownBeat', family: 'echo' }, // Lodestar
  'factory:onStarformGainedBuffSelf:starformGained': { policy: 'foldedCue', family: 'react' }, // Twin Star
  'factory:spellCastBuffStarform:spellCast': { policy: 'foldedCue', family: 'castReact' }, // Zenith (cast half)
  'factory:onStarformRemovedRecreateHalf:starformRemoved': { policy: 'ownBeat', family: 'react' }, // Zenith (rebirth half)
  'factory:spellStarformConsumeShop:cast': { policy: 'ownBeat', family: 'spellCast' }, // Black Hole (spell; was Accretion)
  'factory:goldSpentCreateStarformOrBuff:goldSpent': { policy: 'foldedCue', family: 'economyReact' }, // Stardust Peddler (2026-09-18)
  // factory:endOfTurnCreateStarformThenBuff:endOfTurn — its one user (Roundabout) moved to buffShopPermanent 2026-10-07; entry removed so the registry carries no ghost.
  'factory:buffShopPermanent:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Roundabout (owner 2026-10-07)
  'factory:battlecryGainGoldNextTurn:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryGainKeyword:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryGainRandomMinion:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryGainRandomMinion:onSell': { policy: 'ownBeat', family: 'economy' },
  'factory:battlecryGetRubies:onPlay': { policy: 'ownBeat', family: 'shout' },
  // Facetbound Martyr's Veinstorm branch — its own beat, like every other Shout that produces a visible
  // consequence; the spell it casts announces itself through the normal cast channel.
  'factory:battlecryCastNamedSpell:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryGildTarget:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryGrantKeyword:onPlay': { policy: 'ownBeat', family: 'shout' },
  // factory:battlecryGrantSummonEcho:onPlay — its one user (Runic Beetle's Echo branch) left 2026-12-11; entry removed (no ghost). Re-add `{ policy: 'ownBeat', family: 'shout' }` with the next card that grafts an Echo.
  'factory:battlecryGrantMinion:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryGrantRandomSpell:onPlay': { policy: 'ownBeat', family: 'shout' },
  // factory:battlecryGrantRandomSpell:onSell — its one user (Riverback) now gets a Dragonflame (2026-10-10); entry removed so the registry carries no ghost.
  'factory:battlecryGrantSpell:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:endOfTurnCastSpellOnSelf:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Arnold -> Beefy
  'factory:battlecryGainRandomMinion:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Stopwatch (2026-12-15: End of Turn, was Start of Turn): a random minion of your most common type
  'factory:battlecryGrantSpell:startOfTurn': { policy: 'ownBeat', family: 'economy' }, // Fel Conjurer: turn opens with a Quick Study
  'factory:battlecryGrantSpell:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Gemling -> Ruby Transfer (2026-10-13; the row it held until 2026-10-10)
  'factory:battlecryGrantSpellPowerRun:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryGrantSpellPowerRun:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Drunk Daniel (2026-10-10)
  'factory:battlecryGrantFreeRolls:onPlay': { policy: 'ownBeat', family: 'shout' }, // Boy Scout (2026-10-22): Shout, free Refreshes
  'factory:battlecryPlayRubiesAll:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryScoutSpread:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryConductorAdjacent:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryBuffAdjacent:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryGetHandSpell:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:clueBuffTarget:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:rallySummonAndGetRally:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:startOfTurnEquipmentCharge:startOfTurn': { policy: 'passive', family: 'economy' },
  // Set 3 Neutrals, owner handoff 2026-09-18.
  'factory:endOfTurnBuffEndsPerUnusedEquipment:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Shredder — cf. endOfTurnBuffEndsTribePerCard
  'factory:equipmentActivatedBuffSelf:equipmentActivated': { policy: 'ownBeat', family: 'react' }, // Rig — cf. onGainStatsBuffRandomHand
  // Yeti (2026-09-19): the reflected hits are `dmg` events of their own, so the reaction owns its beat.
  'factory:onDamagedReflectRandomEnemies:onDamaged': { policy: 'ownBeat', family: 'react' },
  // ── Set 4 (owner 2026-10-13): the Whisper mechanic + the self-damage Beasts ──
  'factory:grantWhisper:startOfTurn': { policy: 'ownBeat', family: 'economy' }, // Galas / Tolan: a fresh Whisper each Start of Turn (the on-play grant rides the play)
  'factory:whisperEchoOnDragon:passive': { policy: 'passive', family: 'passive' }, // Whisp: read by the Whisper cast path, which casts again on it
  'factory:whisperBuffTarget:cast': { policy: 'ownBeat', family: 'spellCast' }, // Tome / Runebind
  'factory:whisperCastOnThisCopy:spellCastOnThis': { policy: 'ownBeat', family: 'economy' }, // Tamby
  'factory:onDragonAttackCastWhisper:onAttack': { policy: 'ownBeat', family: 'rally' }, // Whaloo (Set 3, 2026-10-14): a Dragon's swing casts Runebind on it (Taragosa's shape)
  'factory:whisperReplayShout:cast': { policy: 'ownBeat', family: 'spellCast' }, // Ripple (Falx's Whisper): the target's Shout re-fires
  // ── Set 3 Dragon batch 2 (owner 2026-10-15) ──
  'factory:rallyGrantRandomTribeMinion:onAttack': { policy: 'ownBeat', family: 'rally' }, // Gatherer: a random Dragon to hand
  'factory:deathrattleGiveAttackToOthers:onDeath': { policy: 'ownBeat', family: 'echo' }, // Gravus: its Attack to 2 friendlies
  'factory:whisperDiscoverTribe:cast': { policy: 'ownBeat', family: 'spellCast' }, // Well of Dragons: Discover a Dragon
  'factory:avengeCastNamedSpell:avenge': { policy: 'ownBeat', family: 'avenge' }, // Riftwalker: Avenge (3) casts Waking Rift
  'factory:avengeGrantRandomWhispers:avenge': { policy: 'ownBeat', family: 'avenge' }, // Woozy: 2 random Whispers to hand
  'factory:whisperKeepOnThis:passive': { policy: 'passive', family: 'passive' }, // Hum: read by the Shop Whisper cast path
  'factory:whisperGrantSeedEcho:cast': { policy: 'ownBeat', family: 'spellCast' }, // Seed: the target gains the Drake Pup Echo
  'factory:whisperGetTribeOfTier:cast': { policy: 'ownBeat', family: 'spellCast' }, // Hatcher's Whisper: a Dragon of its tier to hand
  'factory:whisperGrantKeyword:cast': { policy: 'ownBeat', family: 'spellCast' }, // Warding Call: Ward until your next turn
  'factory:shoutWoundSelfMendTribe:onPlay': { policy: 'ownBeat', family: 'shout' }, // Hawg
  'factory:deathrattleWoundMendTribe:onDeath': { policy: 'ownBeat', family: 'echo' }, // Eatah
  'factory:onTribeDamagedBuffSelf:onDamaged': { policy: 'ownBeat', family: 'react' }, // Apua: its own reaction tick after the hits (the #2074 hit-reaction split)
  'factory:onTribeDamagedBuffRandomTribe:onDamaged': { policy: 'ownBeat', family: 'react' }, // Alan: its own reaction tick after the hits (the #2074 hit-reaction split)
  // set 3 Spirits (tranche 1)
  'factory:rallyGainAttackPerSpiritsPlayed:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:battlecryBuffRandomTribeBoardAndHand:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:revelerSell:onSell': { policy: 'ownBeat', family: 'economy' },
  'factory:battlecryGrantRandomReveler:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:minionSoldRevelerDiscount:minionSold': { policy: 'passive', family: 'economy' },
  'factory:minionSoldRevelerReturn:minionSold': { policy: 'ownBeat', family: 'economy' },
  'factory:battlecryBuffRandomTribePlusReveler:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryDiscoverTribeIfControl:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:endOfTurnBuffRandomTribeRepeatPerPlayed:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:scBuffTribePerTally:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  // onTribePlayed watchers cluster by TRIGGER GROUP (conventionQuestions.ts 'tribePlayed'), so they wear the trigger-keyed
  // 'economy' family — NOT 'shout' / 'spellCast', which would drag those decided family questions across two events.
  'factory:tribePlayedEveryNGrantRandomSpell:onTribePlayed': { policy: 'ownBeat', family: 'economy' },
  'factory:tribePlayedBuffRandomTribeImproving:onTribePlayed': { policy: 'ownBeat', family: 'economy' },
  // factory:tribePlayedGainSelfImproving:onTribePlayed — its one user (Vaultkeeper) was reverted to its 2026-08-15 form 2026-11-14; entry removed so the registry carries no ghost.
  'factory:goldSpentImproveSelf:goldSpent': { policy: 'ownBeat', family: 'economy' }, // Alchemist Brisbane (2026-10-13)
  'factory:tribePlayedTally:onTribePlayed': { policy: 'passive', family: 'economy' },
  // factory:spellCastBuffRandomHand:spellCast — its one user (Lullaby Lou) moved to onSpellCastBuffRandomTribe 2026-10-07; entry removed (no ghost).
  'factory:shopSpellCastGrowSelf:spellCast': { policy: 'foldedCue', family: 'castReact' }, // Goldilox (set 3, 2026-09-24)
  // set 3 Spirits (tranche 2 — the hand-summon cards)
  'factory:deathrattleSummonHighestHealthFromHand:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:rallySummonRandomTribeFromHand:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:scGainStatsOfHighestHealthHand:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:rallyGiveTribeAttackOfHighestAttackHand:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:onDamagedBuffRandomHand:onDamaged': { policy: 'foldedCue', family: 'react' },
  'factory:tribePlayedBuffSelfInHand:onTribePlayed': { policy: 'ownBeat', family: 'economy' },
  'factory:onGainStatsBuffRandomHand:onGainStats': { policy: 'ownBeat', family: 'react' }, // Handy Flame (Set 3 batch 2, 2026-09-16)
  'factory:battlecrySummon:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryTargetConsumesShop:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:battlecryTriggeredOwnDeathrattle:battlecryTriggered': { policy: 'foldedCue', family: 'shoutReact' },
  'factory:buffBoardOnBuy:onBuy': { policy: 'foldedCue', family: 'economyReact' },
  'factory:buffFodderImpsImproving:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:buffRightmostSlotPermanent:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:buffShopPermanent:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:buffShopPermanent:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:cardsBoughtGrantRandomSpell:cardsBought': { policy: 'ownBeat', family: 'economy' },
  'factory:castSpell:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:combatGrantAle:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:combatGrantAle:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:conjureTribeArmy:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:copyLeftmostEcho:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:copyLeftmostEcho:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:countTribeSummon:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:damagedGetRubies:onDamaged': { policy: 'foldedCue', family: 'react' },
  'factory:deathrattleBuffAll:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleBuffAllByImpAura:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleBuffAllHealth:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleBuffShopPermanent:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleBuffCelestials:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleBuffImps:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleBuffRightmostSlot:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleBuffTribe:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleCastLastSpell:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleCastTribeAttack:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleDamageAll:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleDestroyKiller:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleGainRandomMinion:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleGiveHealth:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleGrantCardToHand:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleGrantMagnetic:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleGrantReborn:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleGrantRebornAll:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleGrantShield:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleGrantSpell:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleGetRubies:onDeath': { policy: 'ownBeat', family: 'echo' }, // Rune of Echoing Kobolds' graft (2026-09-25)
  'factory:deathrattleGrantRandomSpell:onDeath': { policy: 'ownBeat', family: 'echo' }, // Horizon Courier (first live user)
  'factory:deathrattleGoldNextTurn:onDeath': { policy: 'ownBeat', family: 'echo' }, // Tromboneer (set 3)
  'factory:deathrattleGrantWardRandom:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleMaxGold:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattlePlayRubiesTribe:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleReplayAdjacentBattlecry:onDeath': { policy: 'ownBeat', family: 'echo', children: 'sequential' },
  'factory:deathrattleRubyStatGain:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleSummon:onDeath': { policy: 'ownBeat', family: 'echo' },
  'system:echoAgain:repeat': { policy: 'ownBeat', family: 'echo' }, // one Echo repeat a Sylus adds (R-SYLUS-ECHO-AGAIN-01)
  'factory:deathrattleBuffRandomTribe:onDeath': { policy: 'ownBeat', family: 'echo' }, // Noggin (set 3)
  'factory:deathrattleBuffSpellPower:onDeath': { policy: 'ownBeat', family: 'echo' }, // Adeptus (set 3) / Skullblade
  'factory:deathrattleSummonOverflowBuff:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleSummonRandomTribe:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleSummonRandomTribeSetStats:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleSummonRubyStats:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:deathrattleSummonGolemsWithRuby:onDeath': { policy: 'ownBeat', family: 'echo' }, // Geode Guardian
  'factory:deathrattleTriggerAdjacentRally:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:echoCastRememberedSpells:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:echoResummonDeadBeasts:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:echoSummonInheritAttackAndCharge:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:endOfTurnAdjacentConsumeFodder:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnBonusGold:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnBuffEndsTribePerCard:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnBuffAdjacentPerCard:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Striker (set 3)
  'factory:endOfTurnBuffSpellsAndImps:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnBuff:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Fable, until he Evolves
  'factory:endOfTurnBuffWeakestDragon:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnCopyCastSpell:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnCopyNeighbour:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnFeastConsume:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:consumeShopRightmost:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Bob Blart (2026-08-14)
  'factory:endOfTurnDemonsConsumeShop:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Hydraskus (2026-10-10): one beat per Demon's bite (one End-of-Turn tick each)
  'factory:endOfTurnGetRandomSpells:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnGetRubies:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnGrantRandomTierCard:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnGrantSpellChoice:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnGrantTribe:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnMagnetizeMechs:battlecryTriggered': { policy: 'ownBeat', family: 'shoutPayoff', reason: 'attaches Attachments in response to a Shout; discrete payoff' },
  'factory:endOfTurnMagnetizeMechs:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnPlayRuby:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:endOfTurnRecastFirstSpell:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  // Shrieker / Moira: every Shout it triggers is its OWN beat, left to right, each with a link tendril (R-SHRIEKER-BEATS-01).
  'factory:endOfTurnTriggerShouts:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn', children: 'sequential' },
  'factory:gainEmbers:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:gainMaxMana:cast': { policy: 'ownBeat', family: 'spellCast' },
  // ── DUOS-ONLY CARDS (owner design 2026-10-30, R-DUOS-CARDS-01) ──
  'factory:teamGainMaxGold:onPlay': { policy: 'ownBeat', family: 'shout' }, // Richmond
  'factory:giftTeammate:cast': { policy: 'ownBeat', family: 'spellCast' }, // Share the Wealth (the teammate's half lands on their run)
  'factory:passTargetMinion:cast': { policy: 'ownBeat', family: 'spellCast' }, // Handout (the pass stream plays from the minion)
  'factory:discoverSpellShareTeammate:cast': { policy: 'ownBeat', family: 'spellCast' }, // Double Down (the pick, and a copy for the teammate)
  'factory:teamUpgradeDiscount:cast': { policy: 'ownBeat', family: 'spellCast' }, // Upgrade Assist (the teammate's next upgrade)
  'factory:discoverRestToTeammate:cast': { policy: 'ownBeat', family: 'spellCast' }, // Disco (the two options left over go to the teammate)
  'factory:discoverMateTribePass:onPlay': { policy: 'ownBeat', family: 'shout' }, // Matchmaker (the pick passes to the teammate)
  'factory:duosFirstPassFree:passive': { policy: 'passive', family: 'passive' }, // Brian's Pal: read by the pass price, never a beat
  'factory:megamimicCopy:passive': { policy: 'passive', family: 'passive' }, // Megamimic: simulate copies the teammate's board before the fight (megamimic.ts), never a beat
  'factory:teamPassBuffSelf:teamPassedCard': { policy: 'ownBeat', family: 'economy' }, // Hitchhiker
  // ── DUOS-ONLY CARDS, batch A (owner design 2026-10-30) ──
  'factory:giftTeammate:onDeath': { policy: 'ownBeat', family: 'echo' }, // Antsy (the teammate's half lands on their run)
  'factory:aleCastBuffShop:spellCast': { policy: 'ownBeat', family: 'economy' }, // Aleus
  'factory:aleCastGiftTeammate:spellCast': { policy: 'ownBeat', family: 'economy' }, // Bratworst Buck
  'factory:teamUpgradeDiscount:onDeath': { policy: 'ownBeat', family: 'echo' }, // Spencer
  'factory:getRubies:passedCard': { policy: 'ownBeat', family: 'economy' }, // Roo
  'factory:giftTeammate:onAttack': { policy: 'ownBeat', family: 'rally' }, // Toot Toot
  'factory:demonConsumesShop:passedCard': { policy: 'ownBeat', family: 'economy' }, // Proxus
  'factory:teammateSoldGainStats:teammateSold': { policy: 'ownBeat', family: 'economy' }, // Hippie Hulk
  'factory:passedSpellGetCopy:passedCard': { policy: 'ownBeat', family: 'economy' }, // Galfagan
  'factory:giftTeammate:onBuy': { policy: 'ownBeat', family: 'economy' }, // Monstrocity
  'factory:spellBuffTeamLeftmost:cast': { policy: 'ownBeat', family: 'spellCast' }, // Broshake
  'factory:gainMaxMana:onPlay': { policy: 'ownBeat', family: 'shout' }, // Jewel (set 3, 2026-09-24): the max-Gold Choose One branch
  'factory:getEchoAndTrigger:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:getRandomRubies:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:getRubies:onPlay': { policy: 'ownBeat', family: 'shout' }, // Prospector: plain Rubies again (balance 2026-10-20; was getRandomRubies from 2026-10-10)
  'factory:onGetRubyRandomRuby:onGetRuby': { policy: 'foldedCue', family: 'economyReact' }, // Gem Sage (2026-09-24)
  'factory:getRandomRubies:onPlay': { policy: 'ownBeat', family: 'shout' }, // Cave Cutter's burst branch: 2 Special Rubies (2026-11-29; was battlecryGetRubies, 4 plain)
  'factory:getRandomRubies:chooseOnePlayed': { policy: 'foldedCue', family: 'economyReact' }, // Dealski (rework 2026-10-22: a random Ruby; was getRubies, 2 plain): Ruby Roach's trigger
  'factory:onSummonCardPlayRubiesSelf:onSummon': { policy: 'foldedCue', family: 'summonReact' }, // Gemheart Legionnaire (2026-09-24)
  'factory:goldSpentBuffFodder:cardsBought': { policy: 'foldedCue', family: 'economyReact' },
  'factory:goldSpentGetRubiesPlayOnTribe:goldSpent': { policy: 'ownBeat', family: 'economy' }, // Mountainbond (2026-08-14)
  'factory:goldSpentBuffRightmostSlot:goldSpent': { policy: 'foldedCue', family: 'economyReact' },
  'factory:goldSpentBuffTribeAttack:goldSpent': { policy: 'foldedCue', family: 'economyReact' },
  'factory:goldSpentGrantTribeMinion:cardsPlayed': { policy: 'ownBeat', family: 'economy' }, // Derenor (2026-12-15: every 5 minions PLAYED, was bought)
  'factory:goldSpentGrantTribeMinion:goldSpent': { policy: 'ownBeat', family: 'economy' },
  'factory:goldSpentMagnetize:cardsBought': { policy: 'foldedCue', family: 'economyReact' },
  'factory:grantFreeRolls:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:grantMagePupTaught:spellBought': { policy: 'ownBeat', family: 'economy' },
  'factory:grantRandomAle:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:grantRandomAle:onPlay': { policy: 'ownBeat', family: 'shout' }, // Beer Gut Bud (set 3, 2026-10-27): Shout, get a Dwarven Ale
  'factory:grantRandomAle:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:grantRandomAle:goldSpent': { policy: 'ownBeat', family: 'economy' },
  'factory:impInheritOnDeath:onDeath': { policy: 'ownBeat', family: 'echo' },
  'factory:impInheritOnSummon:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:minionSoldGrantSpell:minionSold': { policy: 'ownBeat', family: 'economy' },
  'factory:minionSoldBuffSelf:minionSold': { policy: 'ownBeat', family: 'economy' }, // Shift Broker (set 3)
  'factory:minionSoldBuffRandomTribeOthers:minionSold': { policy: 'ownBeat', family: 'economy' }, // Hank Pepe (set 3, 2026-10-21)
  'factory:minionSoldTally:minionSold': { policy: 'passive', family: 'economy' }, // Leeds (set 3, 2026-10-21): the improve meter, no visible change
  'factory:tribePlayedBuffTribeSellImproving:onTribePlayed': { policy: 'ownBeat', family: 'economy' }, // Leeds (set 3, 2026-10-21)
  'factory:rubyStatGain:onSell': { policy: 'ownBeat', family: 'economy' }, // Gramps (set 3, rework 2026-10-27): Sell, your Rubies gain +1 Attack
  'factory:battlecryPlayRubiesRandomTribe:onSell': { policy: 'ownBeat', family: 'economy' }, // Gramps (set 3, rework 2026-10-27): Sell, then cast a Ruby on a friendly Kobold
  'factory:battlecryBuffTribe:onSell': { policy: 'ownBeat', family: 'economy' }, // Sailsey (set 3, 2026-10-21): Sell, give your Dwarves +2/+3
  'factory:anyAttacksAttackNow:onAttack': { policy: 'ownBeat', family: 'rally' }, // Charlie (Season 1, 2026-12-21): its strike is its own attack beat
  'factory:onFriendlyDamagedBuffImps:onDamaged': { policy: 'ownBeat', family: 'react' }, // Angie (Season 1, 2026-12-21): a friendly minion took damage, your Imps +3/+4 this game
  'factory:whenAttackedGiveAttackAdjacent:passive': { policy: 'ownBeat', family: 'react' }, // Vault Lord: its neighbours gain the attacker's Attack as the swing winds up
  'factory:whenAttackedSummonDecoy:passive': { policy: 'ownBeat', family: 'react' }, // Isaac (Season 1, 2026-12-21): its Decoy Imp lands as the swing winds up (the resolver calls the marker)
  'factory:battlecryBuffTribe:minionSold': { policy: 'ownBeat', family: 'economy' }, // Sailsey (Season 1 fork): when you Sell a minion, give your Dwarves +1/+2
  'factory:friendlyAttacksPlayRubiesSelf:onAttack': { policy: 'ownBeat', family: 'rally' }, // Frack Attack (2026-10-22): every 3 friendly attacks, 3 Rubies on itself
  'factory:onAllyAttackBuffAll:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:onAllyAttackCastGrowth:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:onAllyTribeAttackBuffSelf:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:onAttackStripKeywords:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:onBattlecryBuffFodder:battlecryTriggered': { policy: 'foldedCue', family: 'shoutReact' },
  'factory:onBattlecryBuffSelf:battlecryTriggered': { policy: 'foldedCue', family: 'shoutReact' },
  'factory:onBattlecryCastNamedSpell:battlecryTriggered': { policy: 'ownBeat', family: 'shoutReact' }, // Firebird (2026-10-07): a real cast gets its own beat
  'factory:onBattlecryBuffSelf:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:onBattlecryBuffTribe:battlecryTriggered': { policy: 'foldedCue', family: 'shoutReact' },
  'factory:onBattlecryRearmGrimoire:battlecryTriggered': { policy: 'ownBeat', family: 'shoutPayoff', reason: 'triggers nested Shouts to reset; discrete payoff' },
  'factory:onDamagedGainAttack:onDamaged': { policy: 'foldedCue', family: 'react' },
  'factory:onDamagedGrantRefresh:onDamaged': { policy: 'foldedCue', family: 'react' },
  'factory:onFriendlyAttackBuffTribe:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:avengeRubyStatGain:avenge': { policy: 'ownBeat', family: 'avenge' }, // Portsmith (2026-12-02: Avenge (3) give your Rubies +2/+1)
  'factory:onGainAttackBuffImproving:onGainAttack': { policy: 'foldedCue', family: 'react' },
  'factory:onTribeGainAttackBuffSelf:onGainAttack': { policy: 'foldedCue', family: 'react' }, // Kneel / Tankerchief (set 3)
  'factory:onGainAttackImproveHpGrant:onGainAttack': { policy: 'foldedCue', family: 'react' },
  'factory:onImpAttackBuffImps:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:onKillBuffFodder:onKill': { policy: 'ownBeat', family: 'slaughter' },
  'factory:onKillBuffSpellPower:onKill': { policy: 'ownBeat', family: 'slaughter' },
  'factory:onKillBuffUndeadAttack:onKill': { policy: 'ownBeat', family: 'slaughter' },
  'factory:onKillGrantAttachmentRefreshes:onKill': { policy: 'ownBeat', family: 'slaughter' },
  'factory:onKillGrantGold:onKill': { policy: 'ownBeat', family: 'slaughter' },
  'factory:onMinionSoldCopyFirstOfTribe:minionSold': { policy: 'ownBeat', family: 'economy' },
  'factory:onOrbitBuffAll:orbitFired': { policy: 'foldedCue', family: 'orbitReact' },
  'factory:onOrbitBuffShop:orbitFired': { policy: 'foldedCue', family: 'orbitReact' },
  'factory:onOrbitBuffShopRightmost:orbitFired': { policy: 'foldedCue', family: 'orbitReact' },
  'factory:onOtherDemonConsumeEcho:onConsume': { policy: 'foldedCue', family: 'react' },
  // ── Set 2 batch B (2026-08-18): new primitives ──
  // "A Demon dealt damage -> buff" reactions (R-DEMON-DMG-BEATS-01, owner 2026-10-11: "when a minion is buffed from dmg
  // dealt by demons, it should have its beat happen in real time"). `ownBeat` is load-bearing in combat: a wave pass
  // (Gasket's Rally, Fel Spikes) whose hits fired one of these splits its reactions into their OWN beat right after
  // that pass lands and before anything after it (`choreo/hitReactions.ts`). Impossible Todd / Leech / Axeman were
  // `foldedCue` until 2026-10-11; Todd's Imp buff is the same family as Rachel's, so all three now take the beat.
  'factory:onFriendlyDemonDamageBuffSelf:friendlyDemonDealtDamage': { policy: 'ownBeat', family: 'react', reason: 'a reaction to a landed Demon hit: its own beat right after the hit (R-DEMON-DMG-BEATS-01)' }, // Impossible Todd / Leech / Axeman
  'factory:onFriendlyDemonDamageBuffTribe:friendlyDemonDealtDamage': { policy: 'ownBeat', family: 'react' }, // Ruinous Lord / Rad Rachel: one tendril beat per hit (per Gasket pass), from the source to each minion it buffs
  // ── CASCADES, DEMONS + DRAGONS (owner batch 2026-11-29) ──
  'factory:onConsumeBuffOthers:onConsume': { policy: 'foldedCue', family: 'react' }, // Feast Master: rides the Consume that fed it
  'factory:onTribeDeathDamageRandomEnemy:onDeath': { policy: 'ownBeat', family: 'react' }, // Backdraft: its shot answers a friendly Demon's death, on its own beat
  'factory:onTribeDamagedRetaliate:onDamaged': { policy: 'ownBeat', family: 'react' }, // Tyrant: the damaged Demon's volley is its own wave
  'factory:onFriendlyDamagedRubyVictimAndSelf:onDamaged': { policy: 'ownBeat', family: 'react' }, // Theo (Season 1): a permanent Ruby on the hurt minion and on Theo
  'factory:shoutWoundBuffAll:onPlay': { policy: 'ownBeat', family: 'shout' }, // Spinetail (Season 1): the hits, their reactions, then the +1/+1 (Hawg's beats)
  'factory:afterTribeAttackWoundBuffAll:onAttack': { policy: 'ownBeat', family: 'rally' }, // Bloodmoon (Season 1 fork): after a Beast's swing, 1 damage then +4/+4
  'factory:onTribeDamagedBuffAllTribe:onDamaged': { policy: 'ownBeat', family: 'react' }, // Xavier (Season 1): a friendly Beast took damage, your Beasts +3/+2
  'factory:onTribeAttackBuffAllTribe:onAttack': { policy: 'ownBeat', family: 'rally' }, // Glowhorn (Season 1): a friendly Beast attacks, your Beasts +6 Attack
  'factory:onFriendlyDamagedBuffVictim:onDamaged': { policy: 'ownBeat', family: 'react' }, // Phil (Season 1): a friendly Beast took damage, it gains +3/+3
  'factory:deathrattlePlayRubiesRandomFriendly:onDeath': { policy: 'ownBeat', family: 'echo' }, // Harry (Season 1): Echo, a Ruby on a random friendly minion
  'factory:adjacentGainsOnly:passive': { policy: 'passive', family: 'passive' }, // Subject 1 (Season 1): a marker read where stat gains land, never dispatched
  'factory:battlecryRubiesTargetStealAdjacent:onPlay': { policy: 'ownBeat', family: 'shout' }, // Soulminer (Season 1): 2 Rubies on the picked minion, then its neighbours' Ruby buffs move onto it
  'factory:deathrattleBuffUndeadAttack:onDeath': { policy: 'ownBeat', family: 'echo' }, // Gulaag (Season 1): Echo, your Undead Aura +2 Attack (double in the Shop)
  'factory:tribeAttackGainAlsoHealth:passive': { policy: 'passive', family: 'passive' }, // Waster (Season 1): a marker read where stat gains land, never dispatched
  'factory:avengeGrantTribeMinionHeld:avenge': { policy: 'ownBeat', family: 'avenge' }, // Husk (Season 1): Avenge (4), a random Undead to hand
  'factory:deathrattleSummonHeldFromHand:onDeath': { policy: 'ownBeat', family: 'echo' }, // Husk (Season 1): Echo, summon that Undead from hand
  'factory:onSummonBuffTribeAll:onSummon': { policy: 'foldedCue', family: 'summonReact' }, // Gipsie (Season 1): an Undead arrives, your minions +3/+4 (rides the summon, like Flat)
  // THE STORYTELLER's legends and NEXUS's Core (2026-12-26). Every one shows its own source; bespoke looks come after the owner has played them.
  'factory:spellCastGainImproving:spellCast': { policy: 'foldedCue', family: 'castReact' }, // Dragonslayer
  'factory:scTriggerTribeShouts:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' }, // Bard
  'factory:avengeReturnStrongest:avenge': { policy: 'ownBeat', family: 'avenge' }, // Avenger
  'factory:onSummonGiveOwnStats:onSummon': { policy: 'ownBeat', family: 'react' }, // Warlord
  'factory:startOfTurnDiscover:startOfTurn': { policy: 'ownBeat', family: 'startOfTurn' }, // Merchant Prince
  'factory:startOfTurnEquipment:startOfTurn': { policy: 'ownBeat', family: 'startOfTurn' }, // Inventor
  'factory:firstPlayCopy:passive': { policy: 'ownBeat', family: 'react' }, // King
  'factory:spellCastRubySelf:spellCast': { policy: 'ownBeat', family: 'react' }, // Gem Baron
  'factory:onConsumeGainStatsToo:onConsume': { policy: 'foldedCue', family: 'react' }, // World Eater: rides the Consume that fed it
  'factory:corePulse:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // The Core
  'factory:rallyBuffAll:onAttack': { policy: 'ownBeat', family: 'rally' }, // Battle Shard
  'factory:scGiveStatsToAdjacent:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' }, // Giant Core
  'factory:coreResonant:passive': { policy: 'passive', family: 'react' },
  'factory:coreFollowsAttacks:passive': { policy: 'passive', family: 'react' },
  'factory:avengeGainWard:avenge': { policy: 'ownBeat', family: 'avenge' }, // Black Ice (Season 1): Avenge (5), gain Ward
  'factory:tauntWhileWarded:passive': { policy: 'passive', family: 'passive' }, // Black Ice (Season 1): a marker the sim reads on every Ward change, never dispatched
  'factory:rubyStatGain:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Gemling (Season 1 fork): End of Turn, your Rubies +1/+1, then Veinstorm
  'factory:tribeHealthGainAlsoAttack:passive': { policy: 'passive', family: 'passive' }, // Flashover (evolved): a marker read where stat gains land, never dispatched
  'factory:deathrattleCastNamedSpellOnRandomTribe:onDeath': { policy: 'ownBeat', family: 'echo' }, // Spark -> Lantern Light
  'factory:onBattlecryBuffSelfImproving:battlecryTriggered': { policy: 'foldedCue', family: 'shoutReact' }, // Sunscale (the gain)
  'factory:cardsPlayedImproveSelf:cardsPlayed': { policy: 'foldedCue', family: 'economyReact' }, // Sunscale (the improve)
  'factory:battlecryGrantRandomSpell:onSell': { policy: 'ownBeat', family: 'economy' }, // Scrollby: Sell, get a random Tier 1 spell
  'factory:battlecryGrantMinion:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Earwing (Earphones evolved): End of Turn, get a Brood Whelp
  'rune:rune_roost:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // Roost: every Dragon played, your board Dragons +1/+2
  // Kobe (owner rework 2026-09-18): "when this takes damage" — the Rubies land through the standard Ruby-landed
  // cue inside the hit that caused them, the Target Dummy / Faultline Scrapper shape (a damage reaction, not a beat).
  'factory:rallyPlayRubiesSelf:onAttack': { policy: 'ownBeat', family: 'rally' }, // Boulderdash
  'factory:rallyPlayRubiesAll:onAttack': { policy: 'ownBeat', family: 'rally' }, // Blazer
  'factory:onSellGetRubies:onSell': { policy: 'ownBeat', family: 'economy' }, // Beggy
  'factory:onSellMultiplySpellPower:onSell': { policy: 'ownBeat', family: 'economy' }, // Spellmaiden (2026-11-23): the Spell Power FX rides the delta
  'factory:goldSpentBuffRandomTribe:goldSpent': { policy: 'foldedCue', family: 'economyReact' }, // Billings
  'factory:onGainCardBuffTribe:onGainCard': { policy: 'foldedCue', family: 'economyReact' }, // Gangplank
  'factory:minionSoldConsumeRightmost:minionSold': { policy: 'ownBeat', family: 'economy' }, // Grevlin & Co.
  'factory:onConsumeBuffShop:onConsume': { policy: 'foldedCue', family: 'react' }, // Enigma
  'factory:deathrattleDamageAllExceptTribe:onDeath': { policy: 'ownBeat', family: 'echo' }, // Fel Spikes
  'factory:rallyDamageAllExceptTribe:onAttack': { policy: 'ownBeat', family: 'rally' }, // Gasket (2026-10-10)
  'factory:onRallyBuffOnePerTribe:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:onRallyPlayRubiesTribe:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:onRallyProcLeftmostEcho:onAttack': { policy: 'ownBeat', family: 'rally' }, // Hawkus
  'factory:onSellDiscover:onSell': { policy: 'ownBeat', family: 'economy' },
  'factory:onSellGainGold:onSell': { policy: 'foldedCue', family: 'economyReact' },
  'factory:shopRefreshTallySelf:shopRefreshed': { policy: 'foldedCue', family: 'economyReact' }, // Rosey (2026-10-22): a Refresh ticks its Improves meter (the step counter shows it)
  'factory:onShopRefreshGainRightmostShopStats:shopRefreshed': { policy: 'ownBeat', family: 'economy' }, // Hellrider (2026-08-14)
  'factory:onShopRefreshAddToShop:shopRefreshed': { policy: 'ownBeat', family: 'economy' }, // Indy (2026-10-13): a Golden Monkey joins the Shop
  'factory:onSpellCastBuffOnePerTribe:spellCast': { policy: 'foldedCue', family: 'castReact' },
  'factory:onSpellCastBuffRandomTribe:spellCast': { policy: 'foldedCue', family: 'castReact' },
  'factory:onSpellCastFirstBuffSelf:spellCast': { policy: 'foldedCue', family: 'castReact' },
  'factory:onSpellCastImproveSummon:spellCast': { policy: 'foldedCue', family: 'castReact' },
  'factory:onSpellCastOnThisRecast:spellCastOnThis': { policy: 'ownBeat', family: 'economy' },
  // Reflector (Yirin's token) — same shape as the recast above: a second cast the player should SEE land.
  'factory:onSpellCastOnThisSpreadRandom:spellCastOnThis': { policy: 'ownBeat', family: 'economy' },
  'factory:onSpellCastOnThisRecastNamed:spellCastOnThis': { policy: 'ownBeat', family: 'economy' }, // Crash Course (2026-09-18)
  // Reflector also bounces a played Ruby to a random friendly (owner balance 2026-08-18) — same beat as the spell spread.
  'factory:onRubyPlayedSpreadRandom:onRubyPlayed': { policy: 'ownBeat', family: 'economy' },
  'factory:onSpellCastSecondCopyFirst:spellCast': { policy: 'ownBeat', family: 'castPayoff', reason: 'discrete payoff fired immediately after the cast; near-zero windup' },
  'factory:onSummonImpBuff:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:onSummonOverflowBuffTribe:summonOverflow': { policy: 'foldedCue', family: 'react' },
  'factory:onSummonSelfBuff:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:onSummonTribeBuffFlat:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:buffOnSummon:onSummon': { policy: 'foldedCue', family: 'summonReact' }, // Kennelmaster (rework 2026-11-14)
  'factory:onSummonTribeBuffThenDouble:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:onTribeAttackBuffAttacker:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:onTribeAttackBuffAttackerAndSelf:onAttack': { policy: 'ownBeat', family: 'rally' }, // Beev (2026-09-24)
  'factory:rallyGrantKeywordRandomTribe:onAttack': { policy: 'ownBeat', family: 'rally' }, // Raven (2026-09-24)
  'factory:avengeGrantKeywordRandomTribe:avenge': { policy: 'ownBeat', family: 'avenge' }, // Tort (2026-09-24)
  // factory:onSummonBuffTribeAll:onSummon — its one user (Flo Rida) moved to onSummonTribeBuffFlat 2026-10-07; entry removed (no ghost).
  'factory:onTribePlayedBuffSelfPerSpell:onSummon': { policy: 'foldedCue', family: 'summonReact' }, // Vaultkeeper (restored 2026-11-14, R-VAULT-02)
  // Vaultkeeper (owner 2026-10-10): its own beat per pulse (a gain can come from anywhere; the pulse must read as Vaultkeeper's).
  // factory:onGainAttackBuffAdjacentTribe:onGainAttack — its one user (Vaultkeeper) was reworked again 2026-10-13; entry removed so the registry carries no ghost.
  'factory:onTribePlayedConsumeShop:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:onTribeSummonedBuffTribe:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:orbitBuffAlignedCelestials:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:orbitBuffArriver:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:orbitBuffCelestialsPerBuffStack:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:orbitBuffLowest:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:orbitBuffRandomFriend:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:orbitBuffSelf:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:orbitCastSpell:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:orbitDevourArriver:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:orbitGainArriverBonus:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:orbitGrantSpellPower:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:orbitSellValue:orbit': { policy: 'ownBeat', family: 'orbit' },
  'factory:overflowBuffRandom:summonOverflow': { policy: 'foldedCue', family: 'react' },
  'factory:overflowBuffAllPermanent:summonOverflow': { policy: 'foldedCue', family: 'react' }, // Squatimus (set 3)
  'factory:overflowGrowUndeadAura:summonOverflow': { policy: 'foldedCue', family: 'react' }, // Ending (set 3 T7, 2026-10-23)
  'factory:overflowBuffRandomTribePerPlayed:summonOverflow': { policy: 'foldedCue', family: 'react' }, // Bicycle Bob (set 3, 2026-09-18)
  'factory:onRiseBuffSelfWard:onRise': { policy: 'foldedCue', family: 'react' }, // Revenant (set 3)
  'factory:onLoseWardOnceBuffSelfRegain:onLoseDivineShield': { policy: 'foldedCue', family: 'react' }, // Foamguard (set 3, 2026-10-21)
  'factory:onRiseBuffBoardAndHand:onRise': { policy: 'foldedCue', family: 'react' }, // Rising Tide (set 3)
  'factory:onRiseSelfSummonToken:onRise': { policy: 'ownBeat', family: 'react' }, // Rune of the Endless March graft (set 3 batch 2) — a Rise REACTION, like Revenant's
  'factory:deathrattleEquipmentFreeNextTurn:onDeath': { policy: 'foldedCue', family: 'echo' }, // Rune of the Last Tool graft (set 3 batch 2)
  'factory:rallyBuff:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyGrantFirstSpellCopy:onAttack': { policy: 'ownBeat', family: 'rally' }, // Comet Conductor
  'factory:rallyBuffAttachments:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyBuffCelestials:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyBuffSelf:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyBuffSelfPerTribe:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyBuffShopPermanent:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyCastNamedSpell:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyCastNamedSpellOnRight:onAttack': { policy: 'ownBeat', family: 'rally' }, // Choosey Dragon -> Tribes Choice
  'factory:rallyCastShopBuffSpell:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyCastSpell:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyTriggerTribeShouts:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyTriggerOwnShout:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:onTribeAttackCastNamedSpell:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyBuffUndeadAttack:onAttack': { policy: 'ownBeat', family: 'rally' }, // Rallying Wraith (Season 1): your Undead Aura +2 Attack
  'factory:rallyCastTribeAttack:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyDamageRandomEnemy:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyGetRubies:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyGiveAttackToOthers:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyGiveAttackToRight:onAttack': { policy: 'ownBeat', family: 'rally' }, // Rune of Aggressive Golems' graft (2026-09-25)
  'factory:rallyGoldNextTurn:onAttack': { policy: 'ownBeat', family: 'rally' }, // Ancient of War × Tradesman's graft (2026-10-02)
  'factory:rallyGiveHealthToDragons:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyGrantMagnetic:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyGrantSelfCopy:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyGrantNamedCard:onAttack': { policy: 'ownBeat', family: 'rally' }, // Roarcollector: get a Help Wanted
  'factory:rallyGrantSpell:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyGrantSpellPower:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyProcDeathrattle:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyProcLeftmostEcho:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyRubyStatGain:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallySpreadTribeBuff:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallySummonImpBuffImps:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rallyTribeAuraGrowing:onAttack': { policy: 'ownBeat', family: 'rally' },
  'factory:rubyCastConsumeShop:rubyCast': { policy: 'ownBeat', family: 'economy' },
  'factory:rubyGainedCast:onGetRuby': { policy: 'foldedCue', family: 'economyReact' },
  'factory:rubyPlayedBounce:onRubyPlayed': { policy: 'foldedCue', family: 'economyReact' },
  // ── CASCADES, Dwarves + Kobolds (owner roster 2026-11-29) ──
  'factory:battlecryRollRubies:onPlay': { policy: 'ownBeat', family: 'shout' },                 // Gem Gambler: roll a die, get that many Rubies
  'factory:rubyPlayedRegainWard:onRubyPlayed': { policy: 'foldedCue', family: 'economyReact' }, // Gem Bastion: the Ward comes back with the Ruby that landed
  'factory:handRubyCastAllTribe:passive': { policy: 'passive', family: 'passive' },             // Hot Hands: a marker the hand-Ruby cast reads, never a beat
  'rune:rune_sharpened:combat': { policy: 'foldedCue', family: 'combatModifier' },        // a Dwarf's Attack gain also gives +2 Health (rides the gain)
  'rune:rune_pawn_ticket:combat': { policy: 'foldedCue', family: 'combatModifier' },      // Shop-only flag: Dwarves Sell for 1 more Gold (a price, no beat)
  'rune:rune_sleight_of_hand:combat': { policy: 'foldedCue', family: 'combatModifier' },  // Shop-only flag: every 3rd hand Ruby returns to hand (rides the cast)
  'rune:rune_loose_change:combat': { policy: 'foldedCue', family: 'combatModifier' },     // Shop-only flag: every 4th hand Ruby gives 1 Gold (rides the cast)
  'factory:rubyPlayedGold:onRubyPlayed': { policy: 'foldedCue', family: 'economyReact' },
  'factory:rubyStatGain:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:rubyStatGain:onPlay': { policy: 'ownBeat', family: 'shout' },
  'factory:rubyStatMultiplier:passive': { policy: 'passive', family: 'passive' },
  // Trouble's self-Ruby. `foldedCue` because it is not a beat of its own: it rides the Ruby that
  // triggered it, landing in the same instant, and its stat gain is drawn by the same Ruby-landed cue every
  // other Ruby uses. Giving it its own beat would announce a second event where the player saw one.
  //
  // `economyReact` is the family the OTHER Ruby reactions use (Ruby Broker's Gold, Resonance Idol's bounce)
  // — and the family matters beyond presentation: convention clusters are keyed on the trigger GROUP, so
  // filing this under `passive` put a ruby-trigger card in a cluster of `passive`-trigger cards and
  // dissolved the owner-approved `q-conv-family-passive` question by making that cluster incoherent.
  'factory:rubyCastGainSelfImproving:rubyPlayedAnywhere': { policy: 'foldedCue', family: 'economyReact' }, // Rosey (2026-10-22): its gain rides the Ruby cast's own beat
  'factory:rubySelfCastPerOtherRuby:rubyPlayedAnywhere': { policy: 'foldedCue', family: 'economyReact' },
  // Flagrunner's Rally grant and Prismpick's first branch — a card arriving in hand is its own moment.
  'factory:grantRandomChooseOne:onAttack': { policy: 'ownBeat', family: 'rally' },
  // Dealer arms a run flag at the start of the turn — nothing lands on the board to animate.
  // Dealer arms a run flag as the turn opens — nothing lands on the board, so no beat of its own.
  // The family is `economy`, matching the other `startOfTurn` effect: convention clusters are keyed on the
  // TRIGGER group, so filing a startOfTurn effect under `passive` would put it in a cluster of passive-trigger
  // cards and dissolve the owner-approved `q-conv-family-passive` question (the same trap Trouble hit).
  // DEALER arms her own latch — on arrival and again each turn. Nothing lands on the board either way (the
  // charge is a promise about the NEXT card played), so there is no consequence to animate and no beat to
  // give it: `passive`, the same shape the run-level charge below carries. `economy`, not the `passive`
  // family, because a `passive` family here dissolves an owner-approved convention question — the clusters
  // key on trigger group, and that trap has been hit twice on this exact card.
  'factory:armChooseBoth:onPlay': { policy: 'passive', family: 'economy' },
  'factory:armChooseBoth:startOfTurn': { policy: 'passive', family: 'economy' },
  // Livewire (owner rework 2026-09-18): a Shop spell casts Rubies on itself + random other Kobolds. The Rubies
  // themselves are the visible thing and they arrive through the standard Ruby-landed cue, so this rides that
  // rather than owning a beat (the same classification its adjacent-form predecessor carried).
  'factory:onSpellCastPlayRubiesSelfAndRandomTribe:spellCast': { policy: 'foldedCue', family: 'economyReact' },
  // Ruby Roach's payout rides the Choose One play that caused it, drawn by the usual Ruby-landed cue.
  'factory:chooseOnePlayedPlayRubies:chooseOnePlayed': { policy: 'foldedCue', family: 'economyReact' },
  'factory:scArmBleed:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scBeastAura:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scBuffAlliesPctSelf:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scBuffSelf:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scPlayRubiesSelfAndAdjacentTribe:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' }, // Frack Attack (2026-10-22): Start of Combat, 3 Rubies on itself
  'factory:scCastLeftmostHandSpell:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scDamage:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scEngraveAll:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scTriggerLeftmostEchoes:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' }, // Spots
  'factory:scEngraveNeighbor:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scGainFodderStats:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scGainKeyword:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scGrantEnemyTaunt:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scGrantReborn:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scGrantSpellCastExtra:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scSummonCopy:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scTribeBuffImproving:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scBuffRandomTribePerAle:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' }, // Drunken Oaf
  'factory:scTribeBuffPerAle:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:scTribeBuffPerSpellImproving:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:setArmor:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellAddAllTribes:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellAttackFirst:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellAverageStats:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBloodlust:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffAll:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffByTier:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffImpsPerDemon:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffLeftmost:cast': { policy: 'ownBeat', family: 'spellCast' },
  // Set 3 spells (owner sheet 2026-09-10)
  'factory:spellBuffRandomHand:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffRandomBoardAndHand:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffTargetAndRandomFriendly:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellDestroyTargetGetSpell:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffLeftmostHandMinion:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffAllPerTribePlayed:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffTargetPerSpellsCast:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellDiscoverMinion:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellDiscoverShopSpell:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffPerDragonPlayed:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:shoutBuffDifferentTypes:onPlay': { policy: 'ownBeat', family: 'shout' }, // Symphony (Season 1)
  'factory:sellBuffAllImprove:onSell': { policy: 'ownBeat', family: 'economy' }, // Phil (Season 1)
  'factory:copyLeftAtCombat:passive': { policy: 'passive', family: 'passive' }, // Wick (Season 1): copied before the boards are built (wick.ts), never a beat
  'factory:scGainAdjacentStats:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' }, // N-Gin 1 (Season 1)
  'factory:minionSoldOfTierGetMinion:minionSold': { policy: 'ownBeat', family: 'economy' }, // Recycler (Season 1)
  'factory:spellBuffAllWound:cast': { policy: 'ownBeat', family: 'spellCast' }, // Bloodletting (Season 1): the hits, their reactions, then the +2/+2
  'factory:spellBuffRandomFriendlies:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffRandomPerTribe:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffHealthGrantFlurryDragon:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffShop:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffShopRightmost:cast': { policy: 'ownBeat', family: 'spellCast' }, // Picnic (2026-09-23)
  'factory:spellBuffShopByRuby:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffTarget:cast': { policy: 'ownBeat', family: 'spellCast' },
  // GREAT POT + the GIFTS (owner batch 2026-08-26) — each casts from hand, so each owns its beat.
  'factory:buffOnePerTribe:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftGrandLarceny:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftIroncladFavor:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftMinionDiscountTurn:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftPartingGifts:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftRegalia:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftRoyalAllowance:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftSecondCalling:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftShopBuffGame:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftShoutExtraTurn:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftSpellDiscountTurn:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftTierAboveMinion:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftUnbridledMight:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:giftUpgradeDiscount:cast': { policy: 'ownBeat', family: 'spellCast' },
  // Owner spell batch 2026-08-15 — both are ordinary shop casts: they resolve immediately and their result is
  // the display (stats landing on bodies / a card arriving in hand), so they share the spellCast family.
  'factory:spellBuffTargetAndNeighbours:cast': { policy: 'ownBeat', family: 'spellCast' },
  // Owner combat-spell batch 2026-08-15 — each ARMS a next-combat effect; the cast itself is the beat.
  'factory:spellMarkPartingCry:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellMarkClosedCasket:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellSolidGround:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellContainFirstEnemySummon:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellStolenInitiative:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellGambleTierPull:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffTargetEscalating:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffTargetPerGold:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellBuffTavern:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellCastBuffAll:spellCast': { policy: 'foldedCue', family: 'castReact' },
  'factory:spellCastEveryNBuffTribe:spellCast': { policy: 'foldedCue', family: 'castReact' }, // Astral Spellcore
  'factory:spellCastBuffSelf:spellCast': { policy: 'foldedCue', family: 'castReact' }, // Gravestar Seer (first live user)
  'factory:spellCastBuffOthers:spellCast': { policy: 'foldedCue', family: 'castReact' },
  'factory:spellCastBuffUndeadAttack:spellCast': { policy: 'foldedCue', family: 'castReact' },
  'factory:spellCastDemonConsumesShop:spellCast': { policy: 'ownBeat', family: 'castPayoff', reason: 'discrete payoff fired immediately after the cast; near-zero windup' },
  'factory:spellCastImproveSelf:spellCast': { policy: 'foldedCue', family: 'castReact' },
  'factory:spellCastTransform:spellCast': { policy: 'ownBeat', family: 'castPayoff', reason: 'discrete payoff fired immediately after the cast; near-zero windup' },
  'factory:spellCastTriggerAdjacentShouts:spellCast': { policy: 'ownBeat', family: 'castPayoff', children: 'sequential', reason: 'triggers a nested Shout right after the cast; near-zero windup' },
  'factory:spellCopyRecent:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:spellCopyTargetExact:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellDecoyNextCombat:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellDemonConsumeFodder:cast': { policy: 'ownBeat', family: 'spellCast' },
  // Power Shifter: the Discover it opens IS the beat — the player acts inside it.
  'factory:spellPowerShift:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellDevour:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellDiscoverFromLastOpponent:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellDisplace:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellExtraEndOfTurn:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellGainOfTargetTribe:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellGainRandomMinion:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellGainSpellPower:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellGildRandomTavern:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellGildTarget:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellGoldIfLostLast:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellGrantKeywordNextCombat:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellTauntNextSummons:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellGrantTopTypeMinion:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellGrantTribeAttack:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellLayaway:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellMarkEnemyTaunt:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellNextSellBonus:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellPendingSCBuff:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellPlayRubiesAll:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellRallyDoubleNext:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellRefreshTierUp:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellRefreshToShards:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellAddLastShard:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellRefreshToSpells:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellRefreshToTribe:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellReplayBattlecry:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellReturnToHand:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellScoutNextOpponent:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellSellToBeast:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellSellToShopRightmost:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellSellToDemon:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellSetStats:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellStealAdjacentRubies:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellStealShop:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellSummonImpsNextCombat:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellSwapStats:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellTargetConsumesShop:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellTransformTierUp:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellTriggerEcho:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellWeakenNextCombat:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:spellSkeletonsNextCombat:cast': { policy: 'ownBeat', family: 'spellCast' },
  'factory:stealTavernMinion:cast': { policy: 'ownBeat', family: 'spellCast' },
  // ── Cascades, Neutrals + spells (2026-11-29) ──
  'factory:spellGainGoldIfTypes:cast': { policy: 'ownBeat', family: 'spellCast' }, // Pocket Change
  'factory:armNextAleExtraCast:cast': { policy: 'ownBeat', family: 'spellCast' }, // Last Orders
  'factory:spellTuneUp:cast': { policy: 'ownBeat', family: 'spellCast' }, // Tune-Up
  'factory:spellCopyTargetPlain:cast': { policy: 'ownBeat', family: 'spellCast' }, // Mirror Image
  'factory:spellResetQuest:cast': { policy: 'ownBeat', family: 'spellCast' }, // Again!
  'factory:summonBuffSelfTribe:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:summonBuffTribeAsym:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:summonBuffTribeImprove:onSummon': { policy: 'foldedCue', family: 'summonReact' },
  'factory:summonImps:startOfCombat': { policy: 'ownBeat', family: 'startOfCombat' },
  'factory:triggerAdjacentOrbits:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'factory:triggerAdjacentOrbits:onPlay': { policy: 'ownBeat', family: 'shout' },

  // ── RUNES — bucketed by reward mechanics ──
  'rune:s6_rune_aggressive:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_armored_hide:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_bastion:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_body_counting:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_bulwark_line:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_fated:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_food_chain:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_golden_handshake:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_grave_tithe:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_gravedigger:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_horned_up:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_night_watch:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_overflow:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_pack_tactics:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_requiem:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_second_wind:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_twilight:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_warm_up:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6)
  'rune:s6_rune_smart_refreshes:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6): a Shop-only flag
  'rune:s6_rune_discoverability:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6): a Shop-only flag
  'rune:s6_rune_grevlin_inc:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6): a Shop-only flag
  'rune:s6_rune_insatiability:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Season 1 (set 6): a Shop-only flag
  'rune:s6_rune_deep_pockets:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // Season 1 (set 6)
  'rune:s6_rune_echoed_arrival:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // Season 1 (set 6)
  'rune:s6_rune_shared_pour:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // Season 1 (set 6)
  'rune:s6_rune_trade_in:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // Season 1 (set 6)
  'rune:s6_rune_five_banners:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Season 1 (set 6)
  'rune:s6_rune_strange_caravan:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // Season 1 (set 6)
  'rune:s6_rune_open_appetite:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // Season 1 (set 6)
  'rune:s6_rune_s_tier_pot:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // Season 1 (set 6)
  'rune:s6_rune_carnegie_hall:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // Season 1 (set 6)
  'rune:s6_rune_everything:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Season 1 (set 6)
  'rune:s6_rune_elder_shrieker:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Season 1 (set 6)
  'rune:s6_rune_wick:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Season 1 (set 6)
  'rune:s6_rune_ngin1:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Season 1 (set 6)
  'rune:s6_rune_recycler:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Season 1 (set 6)
  'rune:s6_rune_carved_fate:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Season 1 (set 6)
  'rune:s6_rune_grim_fate:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Season 1 (set 6)
  'rune:s6_rune_high_king:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Season 1 (set 6)
  'rune:s6_rune_menagerie_set2:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Season 1 Menagerie: five minions to hand
  'rune:rune_abomination:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_megamimed:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Duos rune: a Megamimic to hand
  'rune:rune_action:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_adventuring:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_aftermarket:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_aftershocks:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_altar:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_amplification:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // R-EOT-AMPLIFY-01: burst on the Equipment slot
  'rune:rune_ancestral_roar:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // balance 9/23: the End-of-Turn Dragon lump (the Echo-Shout combat flag left the content)
  'rune:rune_ancient_den:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_ancient_expenditure:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_appraisal:combat': { policy: 'ownBeat', family: 'avenge' },
  'rune:rune_armory:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_ascension:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  // rune_ashen_heir archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_ashen_payroll:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_assembly:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_attacking_gems:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:s6_rune_attacking_gems:combat': { policy: 'foldedCue', family: 'combatModifier' }, // the Season 1 fork (set 6)
  'rune:rune_baal:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_drakko:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // Rune of Drakko (2026-10-03): a Drakko + every Drakko is a Dragon / Spirit
  'rune:rune_backbeat:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_banking:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_banquet_hall:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_bargain_bin:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_bartering:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_beastial_swarm:combat': { policy: 'ownBeat', family: 'avenge' },
  'rune:rune_blart:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_blood_and_coin:combat': { policy: 'ownBeat', family: 'avenge' },
  'rune:rune_borrowed_echoes:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_bottomless_cask:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_bottomless_portrait:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_brew:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_brisbane:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_brood:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_broodpit:combat': { policy: 'ownBeat', family: 'avenge' },
  'rune:rune_bucky:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_burrow:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_cadence:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_carrion_coin:combat': { policy: 'ownBeat', family: 'avenge' },
  // rune_centerline archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_champion:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_chef archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_chimerus:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_choir:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // 2026-08-19 owner rune batch.
  'rune:rune_chipper_sticker:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_clockwork_promotion:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_compounding_wages:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_deathtouched_apple:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_deep_feast:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_deepening_vein:combat': { policy: 'ownBeat', family: 'avenge' },
  'rune:rune_delayed_duplication:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_draconic_curiosity:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_dreamed_graves:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_dragons_pantry:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_echoed_arrival:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_gem_sage:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_gilded_ledger:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_grave_refreshment:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_heavy_payroll:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_held_strength:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_kegheart:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_living_magic:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_might:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_muckbroker:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_muster_general:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_night_market:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_ninefold_commerce:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_perfect_recall:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_rare_goods:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_returning_pack:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_rising_echoes:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_baller:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_bubble_crown:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_herding_horn:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_seasoned_ledger:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_shared_spoils:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_shifting_facets archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_soul_script:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_war_drum:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_wishbone:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_basic_beast:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_basic_demon:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_basic_dragon:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_basic_dwarf:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_basic_kobold:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_blasting_voices archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_catacomb:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_dragon_breath:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_drake_skull:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_epic_beast:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_epic_demon:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_epic_dragon:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_epic_dwarf:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_epic_kobold:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_glider:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_hoardflame:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_gambling:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // 2026-09-17: recurring Gamble + both-prizes rider
  'rune:rune_ornate_clock:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_pendant:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_engraving_gems:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_ruins:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_refraction:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  // rune_ruby_resonance archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_chorus:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_cinder_ledger:combat': { policy: 'ownBeat', family: 'avenge' },
  // rune_cindergem archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_coffers:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_collector:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_conductor:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:s6_rune_conductor:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // the Season 1 fork (set 6)
  'rune:rune_conduit:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_consumption:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_contraband archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_copies:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_copycat:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_corrupted_tome:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_counterpoint:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_crown:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_crucible:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_crucible_choir:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_dawnclaw:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_deep:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_den_mother:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_display_case:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:s6_rune_display_case:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // the Season 1 fork (set 6)
  'rune:rune_distillation:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_double_fisting:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_dragonscale:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_duplication:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_emberline archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_empty_plate:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_enchantment:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_endless_appetite:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_engraving:combat': { policy: 'ownBeat', family: 'avenge' },
  'rune:rune_epic_forge:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_evolution:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_exgalloper:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_facetwright:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_feast:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_final_gate:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_finality:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_first_claws:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_first_round:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  // Rune of the Five Banners moved from a Start-of-Combat flag to an End-of-Turn grant (owner rework 2026-09-23).
  'rune:rune_five_banners:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_flagship:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_flooded_vault archived 2026-08-18 (ARCHIVED_RUNES) — entry removed so the registry carries no ghost.
  'rune:rune_food_chain:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_forthcoming:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_foundry:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_fresh_pages:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_frontline_glory:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_full_measure:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_fury:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // rune_gem_dividend archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_gem_golem:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // rune_gemcutting archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  // rune_gemscript archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_gemspam:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_gemstorm archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_gilded_spark:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_golden_splinter:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_guiding_candle:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_hatchery:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_herald:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_herzog:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_hoardcalling:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // ── owner batch 2026-10-07: the Dragon runes + the Wise Armory ──
  'rune:rune_echoing_shouts:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // every Shout: your Dragons +3/+2
  'rune:rune_whelps:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // 3 Shouts: a Brood Whelp
  'rune:rune_voicekeeper:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // 3 Dragons sold: a plain copy of one
  'rune:rune_flaming_dragon:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // get a Firebird
  'rune:rune_ruinous:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // get a Ruinous Lord (2026-10-10)
  'rune:rune_dragons_egg:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // rune-owned Equipment: Dragon's Egg
  'rune:rune_wise_armory:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // rune-owned Equipment: Spell Generator
  // ── owner batch 2026-10-07: the Beast runes ──
  'rune:rune_actioned_beasts:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // 5 Beasts played: a random Beast
  'rune:rune_gators_bite:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // every Beast played: your board Beasts +6/+6
  'rune:rune_sunpony:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Beast attacks: your Beasts +1 Attack + the spread Rally
  // ── Set 3 Dragon runes, Basic (owner 2026-10-21) ──
  'rune:rune_runic_primer:combat': { policy: 'foldedCue', family: 'combatModifier' }, // 2 Runebinds now + every Start of Turn (Shop)
  'rune:rune_loose_tongues:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // a Dragon played: a random Whisper
  'rune:rune_clear_voices:combat': { policy: 'foldedCue', family: 'combatModifier' }, // 3 distinct Whispers from hand: 2 Gold (Shop)
  'rune:rune_spell_fed_scales:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Shop Spell cast: a Dragon +6/+7
  'rune:rune_borrowed_flame:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Whisper on a Dragon: +N/+N, improve
  'rune:rune_spell_tempering:combat': { policy: 'foldedCue', family: 'combatModifier' }, // every 4th Whisper: spell power +1/+1
  'rune:rune_open_treasury:combat': { policy: 'foldedCue', family: 'combatModifier' }, // the first spell bought: a copy (Shop)
  'rune:rune_deep_breaths:combat': { policy: 'foldedCue', family: 'combatModifier' }, // the first 2 Dragon attacks cast Growth
  'rune:rune_defiant_wings:combat': { policy: 'foldedCue', family: 'combatModifier' }, // SoC: 2 Dragons +3/+6 and Ward
  'rune:rune_final_utterance:combat': { policy: 'ownBeat', family: 'avenge' }, // Avenge (4): a Whisper and a Shop Spell
  'rune:rune_ember_inheritance:combat': { policy: 'foldedCue', family: 'combatModifier' }, // the first Echo Dragon death: its Attack left-most
  // Set 3 Dragon runes, Epic A (owner 2026-10-21)
  'rune:rune_war_council:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Start of Combat: Runebind on 3 random Dragons (each cast its own sc beat)
  'rune:rune_growing_inferno:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Dragon attacks: the rune casts Growth
  'rune:rune_secret_exchange:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // 3 Whispers cast from hand: Discover a Shop spell
  'rune:rune_runebound_brood:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Drake Pup arrives: it casts Runebind on itself (both phases)
  'rune:rune_unbroken_scales:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Dragon loses Ward (2 per combat): +10/+10, then the Ward re-forms
  'rune:rune_runic_transposition:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Whisper on a Dragon: its Health also as Attack (both phases)
  'rune:rune_wyrms_hoard:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // 3 Shop spells cast from hand: spell power +1/+1
  // ── Set 3 Kobold runes (owner 2026-10-22) ──
  'rune:rune_refreshing_rubies:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // 4 Refreshes pressed: a random Ruby
  'rune:rune_ruby_sales:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // 3 minions Sold: a random Ruby
  'rune:rune_goleming:combat': { policy: 'ownBeat', family: 'avenge' }, // Avenge (5): a Gemheart Golem, then 6 Rubies cast on it
  'rune:rune_red_start:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Start of Combat: a permanent Ruby on each Kobold
  // ── Set 3 Dwarf runes (owner 2026-10-23) ──
  'rune:rune_last_call_set3:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // 3 minions Sold arm the next Ale; the Ale's repeat cast is the rune's
  'rune:rune_return_customers:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Dwarf Sold returns a plain copy to hand (first 2 each turn; rides the sale)
  'rune:rune_roseys_garden:combat': { policy: 'foldedCue', family: 'combatModifier' }, // every Ruby cast: a random minion +4/+5 permanently (both phases)
  'rune:rune_hunger:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_hunting_bell:combat': { policy: 'ownBeat', family: 'avenge' },
  'rune:rune_infernal_ink:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_inheritance:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_investment:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_jungle:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_kindling:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_kobold_bebes:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_lapidary:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  // Rune of Lasting Cadence: ONE BEAT PER RALLY (see `runeLastingCadenceBeats`) — each rally is a real
  // trigger sourced on the minion whose Rally fires, so it must own its window rather than fold into a cue.
  'rune:rune_lasting_cadence:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  // Rune of Combat Prowess: ONE BEAT PER Start-of-Combat effect (see `runeCombatProwessBeats`) — each fire
  // is a real trigger sourced on the acting minion, so it owns its window rather than fold into a cue.
  'rune:rune_combat_prowess:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  // Rune of Lassoing (owner rework 2026-09-23): a Rope Wrangler grant + a Lasso-cast board buff in the shop, no End of Turn of its own.
  'rune:rune_lassoing:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_last_call archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  // rune_last_word archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_lazarus:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_liquidation:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_living_echoes:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_living_geode:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // rune_living_growth archived 2026-10-10 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_living_treasure:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_long_shift:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_happy_birthday:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // DUOS-ONLY RUNES (owner design 2026-10-30, R-DUOS-RUNES-01)
  'rune:rune_spell_theory:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_gold_gifts:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // rune-owned Equipment: Gold Gifter
  'rune:rune_teammate_synergy:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_passable:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_playing_catch:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_shoutful_bounty:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_echoing_results:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_salesman_of_the_year:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // DUOS BATCH 2 (owner 2026-11-01, R-DUOS-RUNES-04)
  'rune:rune_hand_me_downs:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_buddy_system:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_gild_pact:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_pep_talk:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_merry_christmas:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_lorekeeping:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_mastery:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_menagerie:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_menagerie_set2:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_merchants_chorus:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_mirror_march:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // rune_moonhowl archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_motherlode:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_mountain_trade:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_muster:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_old_pack archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_open_appetite:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_open_hand:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_open_enrollment:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_open_market archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_overflow:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_overtime:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_packcraft:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_pair:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_pillaging:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_procession:combat': { policy: 'ownBeat', family: 'avenge' },
  // rune_profit_sharing archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_quick_study:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // balance 9/23: a grant on purchase (+ a repeat next turn), no longer an End-of-Turn recurrence
  'rune:rune_rallying:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_rebirth:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_recollection:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_reconfiguration:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_red_giant:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_recurrence:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  // rune_redirection archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_refrain:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_reinvestment:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_reliquary:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_replication:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_resonance:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // the Start-of-Turn random Ruby (Ruby batch 2026-09-24)
  'rune:rune_restocking:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_rising_graves:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // rune_ruby_shrapnel archived 2026-10-07 (ARCHIVED_RUNES, owner balance batch) — entry removed so the registry carries no ghost.
  'rune:rune_runic_exchange:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_runic_hoard:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_salvage:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_savagery:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_scale:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_scales:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_scout:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  // rune_second_litter archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_second_path:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_sellers_market:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:s6_rune_sellers_market:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // the Season 1 fork (set 6)
  'rune:rune_shared_pour:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_shared_reflection:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_shared_scripture:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_shared_table:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_shopkeep:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_showcase:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_slaying:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_small_fortune:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_soul_taxes:combat': { policy: 'ownBeat', family: 'avenge' },
  // rune_spare_chair archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_spare_parts:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_spearline:combat': { policy: 'ownBeat', family: 'avenge' },
  'rune:rune_spellmarket:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_spellslinging:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_spellstone:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_spending:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'rune:rune_stampede:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_stormcalling:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_strange_caravan:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_structure:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_summit:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_summoning:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_sylus:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // rune_taurus archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_tempered_time:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_tempering:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_thrift:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_tip_jar:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_top_hat:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_trade_in:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_transcription:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_transfusion:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_treasure_map:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_trophy:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_twilight:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_twin_gilding:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_unbroken_vein:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:s6_rune_unbroken_vein:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // the Season 1 fork (set 6)
  'rune:rune_underdog:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_stoked_menagerie:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_embers:recruit': { policy: 'foldedCue', family: 'shopEconomy' },
  'rune:rune_refreshments:recruit': { policy: 'foldedCue', family: 'shopEconomy' },
  'rune:rune_undertow:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_vanguard:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_vault:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_voidmother:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_war_chorus:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_warden:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_warding:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // rune_warpath archived 2026-09-23 (ARCHIVED_RUNES, Balance 9/23) — entry removed so the registry carries no ghost.
  'rune:rune_wheel:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // ── Set 3 batch 2, tranche B (2026-09-16) — Starform / Equipment / Undead runes ──
  'rune:rune_first_light:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_accretion:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_eventide:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_efficient_tooling:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_quick_release:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_resonant_arms:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_last_rites:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_crowded_crypt:combat': { policy: 'foldedCue', family: 'combatModifier' }, // the combat half rides the Overflow flag; the shop half pays on the overflow beat
  'rune:rune_open_constellation:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_supernova:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_stolen_constellations:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_spellweaving:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_overcharge:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_dismantling:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_counterrotation:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_last_tool:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_endless_march:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_grave_orbit archived 2026-09-24 (ARCHIVED_RUNES, owner rulings) — entry removed so the registry carries no ghost.
  'rune:rune_wild_hunt:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_window_shopping:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_yazzus:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_zoo:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // ── Set 3 batch 2 (2026-09-16) — tranche A (Spirit / Celestial / Undead runes) ──
  'rune:rune_basic_spirit:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_basic_celestial:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_basic_undead:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  // rune_full_hand archived 2026-09-24 (ARCHIVED_RUNES, owner rulings) — entry removed so the registry carries no ghost.
  'rune:rune_chosen_vessel:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_deep_currents:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_traveling_festival:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_growing_chorus:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_charted_skies:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_falling_embers:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_festival_wages:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_epic_celestial:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_epic_spirit:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_epic_undead:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_meteor_shower:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_astral_refrain:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_astral_draft:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_dream_mirror:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_waking_dreams:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_waking_reserve:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // ── Set 3 new-concept runes, Spirits (owner review board 2026-11-23) ──
  'rune:rune_last_dance:combat': { policy: 'foldedCue', family: 'combatModifier' },     // Shop-only flag: a Reveler sold, the left-most Spirit +3/+3 (rides the sale)
  'rune:rune_welcome_party:combat': { policy: 'foldedCue', family: 'combatModifier' },  // Shop-only flag: the first Spirit each turn costs 1 less (a price, no beat)
  'rune:rune_bonfire:combat': { policy: 'foldedCue', family: 'combatModifier' },        // Shop-only flag: the Reveler payout also lands on the hand (rides the sale)
  'rune:rune_kindred_rally:combat': { policy: 'foldedCue', family: 'combatModifier' },  // a hand-summon fires the left-most Rally
  'rune:rune_deep_slumber:combat': { policy: 'foldedCue', family: 'combatModifier' },   // a hand stat gain is paid twice (folded into the handBuff)
  // ── Set 3 rune batch 3 (owner 2026-09-25) ──
  'rune:rune_gemmed_decisions:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_echoing_kobolds:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_rubywire:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_choices:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_combatative_rubies:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_body_counting:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_sold_choices:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_aggressive_golems:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_ruptured_rubies:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 1: Undead ──
  'rune:rune_lantern_keeper:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_wake:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_second_wind:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_soul_toll:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_gravedigger:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_soul_furnace:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_restless:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_open_grave:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // ── Set 3 new-concept runes, Undead (owner review 2026-11-23) ──
  'rune:rune_shallow_graves:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_grave_tithe:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_dead_weight:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_rank_and_file:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_bone_pile:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_second_burial:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_night_watch:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_requiem:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_undying_legion:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // ── Set 3 Dragon runes, Epic B (owner 2026-10-21): Shop-only Whisper hooks; the flag name keys them like the Open Grave ──
  'rune:rune_lasting_words:combat': { policy: 'foldedCue', family: 'combatModifier' },        // a from-hand Whisper on a Dragon kept (folded into the cast)
  'rune:rune_twin_tongues:combat': { policy: 'foldedCue', family: 'combatModifier' },         // the copy is a cast with its own spell cue
  'rune:rune_opened_vault:combat': { policy: 'foldedCue', family: 'combatModifier' },         // the extra cast rides the Whisper's cast
  'rune:rune_bequeathed_secrets:combat': { policy: 'foldedCue', family: 'combatModifier' },   // the inheritance rides the sale (a spell-kind buff descend)
  // ── tranche 2: Celestial ──
  'rune:rune_heralding_star:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_stellar_echoes:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_scattered_light:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_gravity:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_afterglow:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_starsong:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_guiding_star:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_meteor_storm:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // ── tranche 3: Spirit + Dwarf ──
  'rune:rune_call_and_answer:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_encore:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_overture:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_questie:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Questie (owner 2026-12-15); only its Discover since 2026-12-19
  'rune:rune_kindred_hand:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_whetstone:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_anvil:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_satchel:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // ── tranche 4: hybrids ──
  'rune:rune_minted_gems:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_gem_crypt:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_pallbearer:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_star_tap:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_closing_time:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_grim_toast:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_gem_star:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_keepsake_gem:combat': { policy: 'foldedCue', family: 'combatModifier' },
  // Set 3 new hybrid runes (owner review board 2026-11-23)
  'rune:rune_gem_whispers:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Whisper on a minion also casts a Ruby on it
  'rune:rune_brewed_whispers:combat': { policy: 'foldedCue', family: 'combatModifier' }, // an Ale cast: a random Whisper
  'rune:rune_haunted_hand:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a hand gain: the Undead Aura +1 Attack (5 a turn)
  // ── tranche 5 ──
  'rune:rune_menagerie_set3:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },
  'rune:rune_heavy_hand:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_unity:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'rune:rune_shared_revelry:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_grand_procession:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_festival_circuit:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_spirit_crown:recruit': { policy: 'ownBeat', family: 'runeMechanic' },
  'rune:rune_handy_flame:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' },

  // ── QUESTS — bucketed by reward mechanics ──
  'quest:q_ancient_runes:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_anomalous_reactor:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_apex_hunt:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_assembly_line:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_attachment_issues:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_banes_existence:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_banes_presence:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_barroom_bounty:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_blood_trail:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_blueprint_cache:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'quest:q_bone_ledger:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_bottomless_banquet:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_bottomless_cellar:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_burning_legion:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_candlelight_toll:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_chimerus:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_clinging_on:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'quest:q_coin_hoard:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_company_recruitment:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_company_store:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_contract_rewrite:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_cratering_missive:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_dark_bargain:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_death_writes_twice:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_deep_hunger:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_den_marker:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_dupes:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_echo_chamber:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_echoing_coop:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_echoing_roar:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'quest:q_empty_graves:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_endless_inventory:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_endless_verse:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_epic_commission:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_faultline_coronation:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_feed_the_alpha:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_feeding_line:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_first_blood:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_first_strike:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_food_for_gold:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_foragers_trail:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_forest_grove:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_forsaken_speed:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'quest:q_forsaken_will:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_fried_circuits:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_funeral_engine:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_gem_circuit:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_gilded_chance:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_golden_ledger:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_grave_contract:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_grave_robber:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_heart_of_the_mountain:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_hoard_spark:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_hoardwake_ritual:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_imp_census:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_implosion:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_impossible_shop:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_infinite_assembly:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_key_findings:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_kingdom_of_bones:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_law_of_teeth:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_leader_of_the_pack:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_machine_chorus:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_market_feast:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_maw_of_the_run:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_merchants_mark:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_motherlode:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_odd_jobs:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_open_tab:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'quest:q_open_the_vein:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_ossuary_rite:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_overclocked_core:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_pack_mentality:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_parliament_of_flame:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_passing_spears:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_perfect_machine:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_pit_without_end:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_pivot_door:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_rulebreakers_crown:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_runic_apprenticeship:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_runic_refrain:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },
  'quest:q_scrap_contract:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_sealed_vault:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_shared_circuit:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_shop_license:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_skybound_pact:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_small_offering:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_spark_permit:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_spell_thesis:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_stock_the_shelves:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_taragosas_inheritance:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_teleport_summit:onComplete': { policy: 'ownBeat', family: 'questReward' },
  // HERO QUESTS (Fi / Coran, 2026-08-21) — one payout each, at the end of a whole run's travelling.
  // `ownBeat` like every other quest completion: the reward lands on its own beat, not folded into the
  // action that happened to take the last step.
  'quest:hq_spare_forge:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_opening_act_shout:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_opening_act_echo:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_opening_act_rally:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_gilded_favor:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_first_pick:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_open_road:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_runic_passage:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_resonant_path_shout:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_resonant_path_echo:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_resonant_path_rally:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_gilded_shortcut:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_merchants_road:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:hq_summit_passage:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_the_bone_throne:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_the_old_hunt:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_the_red_trail:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_the_runeforge:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_trophy_den:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_true_contract:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_twin_sun_oath:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_umbral_energy:combat': { policy: 'foldedCue', family: 'combatModifier' },
  'quest:q_unstable_riches:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_war_council:onComplete': { policy: 'ownBeat', family: 'questReward' },
  'quest:q_warm_embers:onComplete': { policy: 'ownBeat', family: 'questReward' },
  // ── HERO POWERS (CHOREOGRAPHER PR 9). Heroes live in `@game/sim`, which the content-side surface cannot
  // import (content is a DEPENDENCY of sim, not the reverse) — so hero coverage is enforced sim-side by
  // `heroBeats.test.ts` instead, and the content ghost-check skips `hero:*`. Classified here so the key,
  // family and policy stay in ONE registry with everything else.
  'hero:repete:secondHand': { policy: 'ownBeat', family: 'heroPower' },

  // ── DERIVED / SYSTEM moments (CHOREOGRAPHER PR 7). Engine-derived payouts with no EffectDef of their own;
  // see `SYSTEM_SURFACE` in content. Each is an own beat because it is a visible thing happening TO the
  // board at the start of a fight, and the owner's report was precisely that it happened invisibly.
  'system:startOfCombat:fleetingVigor': { policy: 'ownBeat', family: 'startOfCombat' },
  'system:startOfCombat:pendingKeywords': { policy: 'ownBeat', family: 'startOfCombat' },
  'system:startOfCombat:pendingImps': { policy: 'ownBeat', family: 'startOfCombat' },
  // A next-combat spell's Start of Combat CAST (2026-10-07): its own beat, the spell card first, the effect after.
  'system:startOfCombat:bankedCast': { policy: 'ownBeat', family: 'startOfCombat' },
  // An End-of-Turn Discover that AUTO-resolves (Moira re-firing Black Belt Brian) grants a card at the combat
  // hand-off. Its own beat so the granted card coalesces into the hand DURING the End-of-Turn playback (like a
  // shop conjure) instead of snapping in at commit (owner report 2026-08-14).
  'system:eotDiscover:grant': { policy: 'ownBeat', family: 'grant' },
  // ── HEROES — hero:<id>:<power.kind> (DoD item 1b; heuristic classification, all flagged for owner review) ──
  // PR 22: Bag It is an ACTIVATED payout (click → Gold now, climbing each turn) — `passive` was
  // factually wrong; the reducer has an activation branch for it. Still flagged for the owner pass.
  // Rascal (id `baggerben`) moved from `scalingGold` to his own `allIn` on 2026-08-16. The old key is DELETED
  // rather than kept: policies are looked up by the LIVE hero's kind, so with no hero on `scalingGold` the key
  // is unreachable — which is exactly what the no-ghosts tripwire in heroPolicies.test.ts exists to catch.
  'hero:baggerben:allIn': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  // Yirin (id `rohan`) moved off `spellAmplify` on 2026-08-16; the old key is deleted for the same reason.
  'hero:rohan:startingReflector': { policy: 'passive', family: 'passive', flagged: true },
  // Cassen moved off `collision` on 2026-08-16; the old key is deleted for the same no-ghosts reason.
  'hero:cassen:commission': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  // Heroes batch 2026-08-17 (heuristic classification, flagged for owner review).
  'hero:devourer:devour': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:membrance:memory': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:flash:firstOrLast': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:juggler:baldgecoin': { policy: 'passive', family: 'passive', flagged: true },
  'hero:midas:midasTouch': { policy: 'passive', family: 'passive', flagged: true },
  'hero:brackus:summitLock': { policy: 'passive', family: 'passive', flagged: true },
  'hero:chaos:chaos': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  'hero:chronoshero:questChronos': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  // Fi & Coran's turn-1 quest Discover. `ownBeat` — it opens a modal the player acts in, which is a beat of
  // its own by definition. Replaced `hero:fi:lesserQuest` / `hero:coran:pathfinder` (2026-08-21).
  // 2026-08-22 hero batch. Rayse is a pure combat-side passive (the summon buff presents inside the replay);
  // Mimic and Void resolve through the power-Discover modal, a beat of its own by definition.
  'hero:rayse:empoweringVines': { policy: 'passive', family: 'passive', flagged: true },
  'hero:mimic:mimic': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  'hero:voidhero:voidTwin': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  // 2026-08-23 hero batch. Gorun and Cindara are combat-side passives that present INSIDE the replay (a buff
  // on the attacker, a summon + strike), so they ride the passive policy like Rayse. Aevor is the odd one:
  // it fires in the recruit phase's End-of-Turn engine and grants permanent stats between fights, so it gets
  // its own beat the way the other End-of-Turn payouts do — otherwise the board silently grows at turn end.
  'hero:aevor:tempest': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  'hero:gorun:bladeMastery': { policy: 'passive', family: 'passive', flagged: true },
  'hero:cindara:hoard': { policy: 'passive', family: 'passive', flagged: true },
  'hero:coran:heroQuest': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  'hero:fi:heroQuest': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  'hero:darah:displace': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:discodan:discoLock': { policy: 'passive', family: 'passive', flagged: true },
  'hero:djinn:replayAllEndOfTurn': { policy: 'ownBeat', family: 'heroReplay', flagged: true },
  'hero:drakko:quest': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  'hero:gildmaster:gildcrafter': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  'hero:gorr:fourPeat': { policy: 'foldedCue', family: 'heroReplay', flagged: true },
  'hero:hermithank:cheapMinions': { policy: 'passive', family: 'passive', flagged: true },
  'hero:indy:gild': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:jenkins:dynamiteDig': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:myra:replayBattlecry': { policy: 'foldedCue', family: 'heroReplay', flagged: true },
  'hero:nadja:gainMaxMana': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:fibbsy:rubyWealth': { policy: 'ownBeat', family: 'heroPower', flagged: true }, // Fibbsy: 1 Gold -> 2 Rubies, twice a turn
  'hero:risen:grantReborn': { policy: 'foldedCue', family: 'heroPayout', flagged: true },
  'hero:robin:sellGold': { policy: 'foldedCue', family: 'heroPayout', flagged: true },
  'hero:runeguard:epicRuneforge': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:runesmith:runeforge': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:soren:resummon': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  // PR 22: Dragon Tamer is an ACTIVATED Discover (click → pay shrinking cost → Discover a Dragon) —
  // `passive` was factually wrong. Still flagged for the owner pass.
  'hero:tiff:dragonTamer': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:warden:grantWard': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  // Heroes batch 2026-08-14 (heuristic classification, flagged for owner review).
  'hero:kindness:greatPresence': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:merrin:pocketMagic': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:tobin:tagalong': { policy: 'passive', family: 'heroPower' },
  'hero:nexus:feedCore': { policy: 'passive', family: 'heroPower' },
  'hero:gambler:dice': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  'hero:xerox:copyMachine': { policy: 'ownBeat', family: 'heroReplay', flagged: true },
  'hero:frank:clearance': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:pete:contraband': { policy: 'passive', family: 'passive', flagged: true },
  'hero:flint:companyRate': { policy: 'passive', family: 'passive', flagged: true },
  'hero:vale:unitedFront': { policy: 'passive', family: 'passive', flagged: true },
  'hero:quillen:archive': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:priestess:passaria': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  // Magician (Duos only, R-DUOS-MAGICIAN-01): the hat's copy is its own beat (the Duos pass stream into the teammate
  // portrait); the activation is the power's ready call. Heuristic classification, flagged for owner review.
  'hero:magician:magicHat': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  // Cindy (Duos only, R-DUOS-CINDY-01): the press is the power's own beat (its activation burst + her line); the payout is
  // the Duos pass stream from the teammate's bought minion. Heuristic classification, flagged for owner review.
  'hero:cindy:gratitude': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  // Rossler (owner 2026-12-03, R-HERO-ROSSLER-01): the turn-4 Choose One is a modal (a beat of its own by definition); the
  // Intelligent face's End-of-Turn copy rides this key too (like Aevor's Tempest), its own beat per
  // End-of-Turn repeat. Handsome and Charming present inside the combat replay. Heuristic classification, flagged.
  'hero:rossler:rosslerCharm': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  'hero:hunch:roundedSpellbook': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  // Heroes batch 2026-08-16 (heuristic classification, flagged for owner review).
  'hero:emeraldwarden:vanguard': { policy: 'passive', family: 'passive', flagged: true },
  'hero:underdweller:soulkeeper': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:albus:empowerment': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  // Heroes batch 2026-08-16b (heuristic classification, flagged for owner review).
  'hero:bram:investment': { policy: 'ownBeat', family: 'heroPayout', flagged: true },
  'hero:cia:luckySeat': { policy: 'passive', family: 'passive', flagged: true },
  'hero:odelle:exhibition': { policy: 'passive', family: 'passive', flagged: true },
  'hero:harlan:buyout': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:sable:soulbind': { policy: 'ownBeat', family: 'heroPower', flagged: true },
  'hero:keshi:crownTally': { policy: 'passive', family: 'passive' },
  // Aster the Guide (tutorial-only): an active, targeted +1/+1 — the same shape as Warden's grantWard.
  'hero:aster:preparation': { policy: 'ownBeat', family: 'heroPower' },

  // ── RUNE-ONLY MINION BATCH (2026-08-20). Each entry copies the bucket its closest sibling already sits in. ──
  'factory:goldSpentScaleSelf:passive': { policy: 'passive', family: 'passive' },                 // Ancient Wanderer — a synced stat, never a beat
  'factory:cardDeathScaler:passive': { policy: 'passive', family: 'passive' },                    // Spear Warden — a death-count enchant read at the death site, never a beat
  // PUMMEL (X) — the damage meters. A Pummel that pays emits `pummelTrigger` (2026-09-21, once per body per
  // combat) stamped with these keys, and the replay plays the owner's `pummel-trigger` flash INSIDE the hit's impact
  // moment — credit without a pause, so `foldedCue`. The consequences ride their own channels: Han Gover's
  // Ale is a `toHand` beat (deliberately NOT stamped with this key — only the trigger emit sits inside the
  // meter's `withEffect`, so the Ale's beat keeps the stock `toHand` hold under the Beat Lab instead of
  // folding through this policy); Goldvein's Gold is `playerBonusGold` at settle (there is NO `bonusGold`
  // event — an earlier comment here claimed one).
  'factory:dealtDamageAleMeter:passive': { policy: 'foldedCue', family: 'react' },                // Han Gover (Pummel (40)) — the meter reads at the damage site; the fire flashes on the hit, the Ale flies on its own `toHand` beat
  'factory:dealtDamageGrantRandomTribe:passive': { policy: 'foldedCue', family: 'react' },        // Maestro Lux (Pummel (12), 2026-09-24) — the same meter; the fire flashes on the hit, the Celestial flies on its own `toHand` beat
  'factory:dealtDamageSummonToken:passive': { policy: 'foldedCue', family: 'react' },              // Impossible Todd (Pummel (20), 2026-10-10) - the same meter; the fire flashes on the hit, the Imp lands on its own `summon` beat
  'factory:dealtDamageGetRandomRuby:passive': { policy: 'foldedCue', family: 'react' },            // Kobe (Pummel (15), 2026-09-24) — the same meter; the fire flashes on the hit, each Ruby flies on its own `toHand` beat
  'factory:dealtDamageGoldNextTurn:passive': { policy: 'foldedCue', family: 'react' },            // Goldvein (Pummel (6), 2026-09-19) — the same meter; the fire flashes on the hit, the Gold lands at settle
  'factory:buffShopOffersThisTurn:onBuy': { policy: 'foldedCue', family: 'economyReact' },        // Night Market Horror — cf. buffBoardOnBuy
  'factory:buffShopOffersThisTurn:spellBought': { policy: 'foldedCue', family: 'economyReact' },  // …its "a spell is a card too" half
  'factory:onSellDiscoverSingleton:onSell': { policy: 'ownBeat', family: 'economy' },             // Traveling Salesman — cf. onSellDiscover
  'factory:onGainAleBuffSelf:onGainCard': { policy: 'foldedCue', family: 'economyReact' },        // Kegheart Dwarf — cf. onGainCardBuffTribe
  'factory:onBuyGrantSpellSameTier:onBuy': { policy: 'ownBeat', family: 'economy' },              // Ninefold Broker — a card arrives, like onSellDiscover
  'factory:endOfTurnCopyLeftmostHandCard:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },  // Stonehorn Archivist — cf. endOfTurnCopyNeighbour
  'factory:endOfTurnTransformLeftTierUp:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },   // Skybound Ascendant
  'factory:minionSoldDemonGainStats:minionSold': { policy: 'ownBeat', family: 'economy' }, // Arcane Behemoth — cf. minionSoldConsumeRightmost
  'factory:onAnyDeathGainSelf:onDeath': { policy: 'ownBeat', family: 'echo' },                    // Huntsman (any death, one gain per death)
  'factory:onRubyPlayedRubyEachType:onRubyPlayed': { policy: 'ownBeat', family: 'economy' },      // Furlboggen (one fan of Rubies per Ruby cast on it)
  'factory:onFriendDeathGainEcho:onDeath': { policy: 'ownBeat', family: 'echo' },                 // Echo Mimic (a friend-death watcher)
  'factory:avengeSummonAttackImproving:avenge': { policy: 'ownBeat', family: 'avenge' },          // Muster General — cf. avengeSummonAttack
  'factory:rallyDoubleSelf:onAttack': { policy: 'ownBeat', family: 'rally' },                     // Evolving Abomination — cf. rallyBuffSelf
  // The WELDED rally payout (Better Bot's Mech Attack / Perfect Core's spell conjure) firing inside a SHOP
  // rally (Rune of Lasting Cadence's End-of-Turn dispatch). A reaction inside the rally's own beat — the
  // weld claims credit for its buffs/conjure without adding a pause, like combat folds it into the swing.
  'system:shopRally:weld': { policy: 'foldedCue', family: 'rally' },
  // Its own beat, never folded: the death animation, the Echo it fires and a Rise return all need a real
  // window. Folding it is exactly the bug being fixed (owner report 2026-08-28).
  'system:destroy:shopDeath': { policy: 'ownBeat', family: 'echo' },
  'system:destroy:shopRise': { policy: 'ownBeat', family: 'react' }, // the risen body's RETURN — its own beat after the Echo (owner 2026-09-10)
  'system:destroy:shopArrival': { policy: 'ownBeat', family: 'grant' },
  // The card-effect key the `equip` trigger produces. Its own beat: the grant is a visible moment (the
  // icon flying into the slot), not a fold-in on the Shout's.
  'factory:grantEquipment:equip': { policy: 'ownBeat', family: 'grant' },
  'system:shoutAgain:repeat': { policy: 'ownBeat', family: 'shout' }, // one Shout repeat a Drakko adds (R-DRAKKO-BEAT-01)
  'system:equipment:equip': { policy: 'ownBeat', family: 'grant' },
  'system:equipment:trigger': { policy: 'ownBeat', family: 'heroPayout' },
  // ── Set 2 rune batch, Basic neutral (owner 2026-11-12) ──
  'rune:rune_piggy_bank:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' }, // a random minion +1/+3, repeated per unspent Gold (one beat per tick)
  'rune:rune_hazard_pay:combat': { policy: 'foldedCue', family: 'combatModifier' }, // after a lost combat: 4 Gold + 2 free Refreshes (a Start of Turn beat)
  'rune:rune_second_opinion:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // Discover a minion (with the extra option)
  'rune:rune_shield_wall:combat': { policy: 'foldedCue', family: 'combatModifier' }, // SoC: Taunt minions +4/+6
  'rune:rune_shatterproof:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Ward loss: +5/+5 permanently
  'rune:rune_warm_up:combat': { policy: 'foldedCue', family: 'combatModifier' }, // side-wide Pummel (180): 2 Gold next turn, twice per combat
  'rune:rune_golden_handshake:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Gild: your minions +2/+2 (both phases)
  'rune:rune_late_bloomer:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Shop upgrade: 2 Gold + your minions +3/+3 (Shop)
  'rune:rune_loyal_customer:combat': { policy: 'foldedCue', family: 'combatModifier' }, // every 4th minion bought is free (Shop)
  // ── Set 2 rune batch, Basic tribal (owner review 2026-11-12) ──
  'rune:rune_deep_pockets:recruit': { policy: 'ownBeat', family: 'runeMechanic' },    // first 8 Gold spent each turn: a random Dwarf
  'rune:rune_rowdy_crowd:recruit': { policy: 'ownBeat', family: 'runeMechanic' },     // every 4 cards played: your Dwarves +2/+3
  'rune:rune_bloodscent:combat': { policy: 'foldedCue', family: 'combatModifier' },   // a Beast's kill: it gains +4/+4 permanently
  'rune:rune_last_howl:combat': { policy: 'foldedCue', family: 'combatModifier' },    // the first Echo Beast to die each combat returns
  'rune:rune_trophy_hunter:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Beast's kill: 1 Gold next turn (3 per combat)
  'rune:rune_pitchforks:combat': { policy: 'foldedCue', family: 'combatModifier' },   // a summoned Imp deals 3 damage to 2 enemies
  'rune:rune_imp_legion:combat': { policy: 'foldedCue', family: 'combatModifier' },   // Imps carry "Echo: deal 3 to the lowest-Health enemy"
  'rune:rune_guels_apprentice:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // a Staff of Guel now + every Start of Turn
  'rune:rune_tool_belt:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Cascades: +1 own charge on every Equipment (Shop; read by the charge rule, the slot's number shows it)
  'rune:rune_bounty_board:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Cascades: a completed minion Quest or an Evolve pays 3 Gold (Shop, or the next Shop's start)
  'rune:rune_collections:combat': { policy: 'foldedCue', family: 'combatModifier' },  // a Demon sold: the Shop +3/+2 permanently (Shop)
  'rune:rune_flamekeeper:combat': { policy: 'foldedCue', family: 'combatModifier' },  // a Dragonflame cast: your Dragons +2/+2 permanently
  'rune:rune_hatchling_roost:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Shout Dragons cost 1 Gold (Shop price)
  'rune:rune_dragon_hoard:recruit': { policy: 'ownBeat', family: 'runeMechanic' },     // every 3 Gold spent: a Dragonflame (owner rework 2026-11-13)
  'rune:rune_ruby_dust:combat': { policy: 'foldedCue', family: 'combatModifier' },    // a friendly minion with Rubies dies: a permanent Ruby on a Kobold
  'rune:rune_rough_cut:combat': { policy: 'foldedCue', family: 'combatModifier' },    // a Ruby on a Kobold also casts on a non-Kobold
  'factory:deathrattleDamageLowestEnemy:onDeath': { policy: 'ownBeat', family: 'echo' }, // Imp Legion's grafted Echo
  // Set 2 rune batch, Epic neutral (owner 2026-11-12)
  'rune:rune_top_shelf:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Refresh: one offer from the Tier above (rides the refresh)
  'rune:rune_double_bill:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Start of Combat: left-most + right-most Shouts (each a counted shout beat)
  'rune:rune_bulwark_line:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Start of Combat: Taunt minions gain Ward
  'rune:rune_wholesale:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Shop minions cost 1 less (a price, no beat)
  'rune:rune_grudge:combat': { policy: 'foldedCue', family: 'combatModifier' }, // after a lost combat: a Discover from the Tier above (its own Start of Turn beat)
  'rune:rune_bastion:combat': { policy: 'foldedCue', family: 'combatModifier' }, // the first Ward loss each combat: the Ward re-forms
  'rune:rune_mirror_sheen:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Ward loss: that minion deals its Attack to a random enemy
  // ── Set 2 rune batch, Epic tribal (owner 2026-11-12) ──
  'rune:rune_big_spender:combat': { policy: 'foldedCue', family: 'combatModifier' },     // Shop-only flag: a Gold spend's triggers hear it twice (rides the spend)
  'rune:rune_royal_treasury:combat': { policy: 'foldedCue', family: 'combatModifier' },  // Shop-only flag: 5 Dwarves bought, +1 max Gold (rides the buy)
  'rune:rune_feral_return:combat': { policy: 'foldedCue', family: 'combatModifier' },    // SoC Rise on the left-most Beast; a Rising Beast +5/+5
  'rune:rune_pack_tactics:combat': { policy: 'foldedCue', family: 'combatModifier' },    // an attacked Beast fires its Rally
  'rune:rune_blood_frenzy:combat': { policy: 'foldedCue', family: 'combatModifier' },    // a Beast's kill fires the left-most Rally
  'rune:rune_hellfire:combat': { policy: 'foldedCue', family: 'combatModifier' },        // a Demon attacks or dies: it deals 1 damage to all enemies (Demon damage)
  'rune:rune_wildfire:combat': { policy: 'foldedCue', family: 'combatModifier' },        // a friendly minion's kill: the dead enemy's Attack to a random enemy
  'rune:rune_elders_voice:endOfTurn': { policy: 'ownBeat', family: 'endOfTurn' },       // EoT: the turn's first played Shout fires twice (owner rework 2026-11-21)
  'rune:rune_vein_finder:recruit': { policy: 'ownBeat', family: 'runeMechanic' },        // every 3rd Refresh: a Ruby on every minion
  'rune:rune_gem_rain:combat': { policy: 'foldedCue', family: 'combatModifier' },        // SoC: 2 permanent Rubies on every minion
  'rune:rune_golden_monkey:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // every 5 Refreshes: a Shop minion becomes a Golden Monkey (owner 2026-11-13)
  'rune:rune_shop_madness:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Shop-only flag: Shop +3/+3, the row refills to 6 minions (a price/row rule, no beat)
  'rune:rune_iggy_iggy:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // get an Immune Iggy with Ward (owner 2026-11-13)
  'rune:rune_gold_for_grub:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // every 7 Gold spent: a random Demon consumes a Shop minion (owner 2026-11-13)
  'rune:rune_drunk_shopkeeper:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Shop-only flag: an Ale cast adds +2/+2 to the permanent Shop buff (rides the cast, like Collections)
  'rune:rune_spell_appetite:recruit': { policy: 'ownBeat', family: 'runeMechanic' }, // every spell cast: a random Demon consumes a Shop minion (Gold for Grub's bite, owner 2026-11-14)
  'rune:rune_end_of_quarter:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Shop-only flag: each card entering the Shop may cost 1 less (a price, no beat)
  'rune:rune_sequencing:combat': { policy: 'ownBeat', family: 'runeMechanic' }, // 3 different spells cast (any phase): the rune pulses and a copy of the first flies to hand (owner 2026-11-14)
  // ── Set 2 Epic runes, owner design 2026-11-23 ──
  'rune:rune_high_king:combat': { policy: 'foldedCue', family: 'combatModifier' }, // get a Brill; Shop-only flag: Brills every 8 Gold (rides the Brill's own spend beat), owner 2026-11-29
  'rune:rune_deep_bond:combat': { policy: 'foldedCue', family: 'combatModifier' }, // get a Mountainbond; Shop-only flag: Mountainbonds every 5 Gold (rides the Mountainbond's own spend beat)
  'rune:rune_golden_bell:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // get a Gilded Bellringer Voss (no Triple Reward)
  // ── CASCADES BEASTS (owner 2026-11-29) ──
  // The 2026-12-10 Outskirts runes (R-RUNES-1210-01). Each changes what a named minion's own trigger does, so it rides
  // that trigger's beat; Mama Drake and Sharpened Mugs ride the cast / the Attack gain.
  'rune:rune_earthquaking:combat': { policy: 'foldedCue', family: 'combatModifier' },   // Earthbreakers trigger twice
  'rune:rune_walk_the_plank:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Gangplanks buff 3 Dwarves
  'rune:rune_good_boy:combat': { policy: 'foldedCue', family: 'combatModifier' },       // Kennelmasters also give Health
  'rune:rune_symphony:combat': { policy: 'foldedCue', family: 'combatModifier' },       // Conductors trigger twice
  'rune:rune_sharpened_mugs:combat': { policy: 'foldedCue', family: 'combatModifier' }, // a Dwarf's Attack gain also gives +3 Health
  'rune:rune_mama_drake:combat': { policy: 'foldedCue', family: 'combatModifier' },     // Shop spells give the board +4 Health (Shop only)
  'rune:rune_orchestra:recruit': { policy: 'ownBeat', family: 'runeMechanic' },         // a Conductor every turn
  'rune:rune_griffs_nest:combat': { policy: 'foldedCue', family: 'combatModifier' }, // get a Griff; its second hand-summon each combat rides the summon's own beat
  'factory:onSummonTribeGainSelf:onSummon': { policy: 'foldedCue', family: 'summonReact' }, // Cluck
  'factory:rallyBuffHandTribePerTribePlayedTurn:onAttack': { policy: 'ownBeat', family: 'rally' }, // War Colt: a Beast in hand, per Beast played this turn
  'factory:afterTribeAttackBuffTribe:onAttack': { policy: 'ownBeat', family: 'rally' }, // Bloodmoon
  'factory:handSummonOnTribeDeath:passive': { policy: 'passive', family: 'passive' }, // Griff: read at combat's death site; the summon is its own `summon` beat
  'rune:rune_uninvited_guests:combat': { policy: 'foldedCue', family: 'combatModifier' }, // get a Party Crasher; its Avenge Rubies also on Beasts (rides its own Avenge beat)
  'rune:rune_gilded_wings:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // get a Gilded Transcendant (no Triple Reward)
  'rune:rune_double_tap:combat': { policy: 'foldedCue', family: 'combatModifier' }, // Shop-only flag: the turn's first 3 targeted hand casts cast twice (the rune pulses per doubled cast)
  'rune:rune_spellmaiden:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // get a Spellmaiden
  // ── Wizened Gems, Petah, Furlboggen, Huntsman, owner design 2026-11-23 ──
  'rune:rune_wizened_gems:combat': { policy: 'ownBeat', family: 'runeMechanic' }, // every 3 Shop spells, any phase: the rune pulses, Rubies improve, a Ruby flies to hand
  'rune:rune_petah:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // get a Petah
  'rune:rune_furlboggen:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // get a Furlboggen
  'rune:rune_huntsman:onAcquire': { policy: 'ownBeat', family: 'rewardGrant' }, // get a Huntsman
};

/** Look up a key; undefined = unclassified (the tripwire's failure condition). */
export const presentationPolicyFor = (key: string): PresentationPolicyEntry | undefined => PRESENTATION_POLICIES[key];

/**
 * CHOREOGRAPHER (§7.1, and the "deriving families from source card ID" trap in §25): the ONE way an emitter
 * turns a registry key into the identity fields it stamps on its event. Emitters call this at the site where
 * the factory/rune/quest identity is still known, so `policyKey` + `family` + `policy` always agree with the
 * registry and presentation never has to reconstruct them from a display id.
 *
 * An unclassified key still yields a usable spread (the key is carried, `family` is absent) — the normalizer
 * then reports "missing family" as a diagnostic instead of the beat silently inheriting the wrong template.
 */
export function beatIdentity(policyKey: string, fallback: PresentationPolicy = 'ownBeat'): {
  policyKey: string;
  family?: string;
  policy: PresentationPolicy;
} {
  const entry = PRESENTATION_POLICIES[policyKey];
  return { policyKey, ...(entry ? { family: entry.family } : {}), policy: entry?.policy ?? fallback };
}
