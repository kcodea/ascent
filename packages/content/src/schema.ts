import { z } from 'zod';

/**
 * Runtime validation for card data (handoff C.5). The hand-written `CardDef`
 * type in `@game/core` is the canonical compile-time shape; this schema guards
 * the *data* at load and is kept in lockstep with it.
 */
export const TribeSchema = z.enum(['beast', 'undead', 'mech', 'dragon', 'demon', 'neutral', 'kobold', 'dwarf', 'celestial', 'spirit']);

export const KeywordSchema = z.enum(['T', 'DS', 'V', 'W', 'R', 'C', 'M', 'SC', 'CN', 'FD', 'IMM', 'ST', 'RL', 'SL', 'CR', 'EG', 'RB', 'RW', 'RC', 'CH', 'DY']);

export const GameEventSchema = z.enum([
  'onPlay',
  'onSummon',
  'onDeath',
  'onRise',
  'onAttack',
  'onGainAttack',
  'onGainStats',
  'onDamaged',
  'friendlyDemonDealtDamage',
  'onLoseDivineShield',
  'onConsume',
  'onKill',
  'startOfCombat',
  'avenge',
  'onBuy',
  'endOfTurn',
  'battlecryTriggered',
  'cast',
  'spellCast',
  'summonOverflow',
  'goldSpent',
  'cardsBought',
  'cardsPlayed',
  'chooseOnePlayed',
  'onSell',
  'onTribePlayed', // set 3 Spirits: a minion of `params.tribe` was PLAYED from hand (board watchers + hand watchers)
  'startOfTurn',
  'equip', // grants this minion's Equipment (on play, and on every Start of Turn rebuild)
  'onGainCard',
  'onRubyPlayed',
  'rubyPlayedAnywhere',
  'minionSold',
  'spellCastOnThis',
  'onGetRuby',
  'rubyCast',
  'passive', // never dispatched — a marker another system reads (Deepdelve Paragon)
  'spellBought',
  'shopRefreshed',
  'orbit', // Celestial ORBIT — a card was played from hand adjacent to this minion
  'orbitFired', // Celestial — a board-wide watcher: ANY Orbit on your board resolved
  'starformGained', // Celestial — your Starform (the Shop token) gained stats (Twin Star); payload carries the delta
  'starformRemoved', // Celestial — your Starform left the Shop (consumed / collapsed); payload carries its stats. A Star Destroyer exit never fires it
  'passedCard', // DUOS: you passed a card to your teammate (payload cardId / spell)
  'teamPassedCard', // DUOS: you OR your teammate passed a card (fires on both runs)
  'teammateSold', // DUOS: your teammate sold a minion (payload carries its stats)
  'equipmentActivated', // set 3 Neutrals (2026-09-18): the player ACTIVATED an Equipment from the slot (Rig) — board watchers only; payload carries the Equipment id
]);

export const EffectFactoryIdSchema = z.enum([
  'buffOnePerTribe',
  'giftShoutExtraTurn',
  'giftRoyalAllowance',
  'giftShopBuffGame',
  'giftIroncladFavor',
  'giftUnbridledMight',
  'giftRegalia',
  'giftGrandLarceny',
  'giftSpellDiscountTurn',
  'giftMinionDiscountTurn',
  'giftUpgradeDiscount',
  // DUOS-ONLY CARDS (owner design 2026-10-30): the team primitives (sim/duosTeam.ts)
  'teamGainMaxGold',
  'teamUpgradeDiscount',
  'giftTeammate',
  'passTargetMinion',
  'duosFirstPassFree',
  'megamimicCopy',
  'teamPassBuffSelf',
  'teammateSoldGainStats',
  'giftTeammateGold',
  'giftTeammateTripleReward',
  // DUOS-ONLY CARDS, batch A (owner design 2026-10-30)
  'aleCastGiftTeammate',
  'aleCastBuffShop',                 // Aleus (2026-11-25): an Ale cast permanently buffs the Shop
  'passedSpellGetCopy',
  'demonConsumesShop',
  'spellBuffTeamLeftmost',
  'discoverRestToTeammate',
  'discoverSpellShareTeammate',
  'discoverMateTribePass',
  'giftTierAboveMinion',
  'giftSecondCalling',
  'giftPartingGifts',
  'deathrattleSummon',
  'deathrattleSummonOverflowBuff',
  'buffOnSummon',
  'deathrattleBuffTribe',
  'reAttackOnKill',
  'onKillBuffSelf',
  'onKillBuffSpellPower',
  'onKillGrantFreeRolls',
  'onKillGrantAttachmentRefreshes',
  'onKillGrantGold',
  'onKillCastSpell',
  'rallyCastSpell',
  'rallyCastRandomStatSpell',
  'avengeCastRandomStatSpell',
  'deathrattleDamageAll',
  'deathrattleDestroyKiller',
  'deathrattleBuffTribeByTally',
  'scDamage',
  'scSplitDamage',
  'scAoePerTribe',
  'scArmBleed',
  'scEngraveNeighbor',
  'deathrattleBuffRandom',
  'deathrattleBuffAllRandomStat',
  'onFriendDeathBuffRandom',
  'rallyBuff',
  'rallyProcDeathrattle',
  'deathrattleGrantSpell',
  'battlecryBuffTribeImproving',
  'onBattlecryImproveSelf',
  'deathrattleQueueNextSpellCopy',
  'battlecryArmGrimoire',
  'onBattlecryRearmGrimoire',
  'onMinionSoldCopyFirstOfTribe',
  'minionSoldGrantSpell',
  'endOfTurnTriggerShouts',
  'onRallyPlayRubiesTribe',
  'onRallyBuffOnePerTribe',
  'onSpellCastOnThisRecast',
  'onSpellCastOnThisSpreadAdjacent',
  'onSpellCastOnThisSpreadRandom',
  'onSpellCastOnThisRecastNamed', // Crash Course (2026-09-18; replaced the Adept's spread)
  'battlecryBuffNextSpell',
  'spellCastEveryNBuffTribe',
  'rallyGrantFirstSpellCopy',
  'equipmentExtraNextSpellCasts',
  'equipmentRoyalEdict', // Vellum's Royal Edict (Set 3 T7, 2026-10-23): spell power + next-N-hand-spells extra-cast charges
  'battlecryCreateStarformOrBuff',
  'onBuyBuffStarform', 'goldSpentCreateStarformOrBuff',
  'buffThisShop',
  'equipmentBuffThisShop', 'equipmentCreateStarformThenBuffThisShop', 'endOfTurnCreateStarformThenBuff',
  'battlecryStarformConsumeShop',
  'battlecryBuffThisShopPerSpellsThisTurn',
  'endOfTurnBuffStarform',
  'deathrattleGiveMaxStatsRandomTribe',
  'onStarformGainedBuffSelf',
  'battlecryCollapseStarform',
  'equipmentAmplifyAll', // Amplification Agnus (passive marker, never dispatched): every Equipment activation is Amplified while on board — read by `equipmentAmplifiedByAura`
  'collapseExtraTargets', // Nova Herald (passive marker, never dispatched): +N extra Collapse hits while on board — read by `collapseExtraTargetsOf`
  'equipmentRemoveStarform', // Star Destroyer (the Starform's own Equipment): the silent exit — the token leaves the Shop, nothing else fires
  'spellCastBuffStarform',
  'deathrattleBuffStarform', // Set 3 design pass: Rune of Stellar Echoes' graft
  'onStarformRemovedRecreateHalf',
  'spellStarformConsumeShop',
  'spellGrantSpell',
  'onRubyPlayedSpreadAdjacent',
  'onRubyPlayedSpreadRandom',
  'scTriggerTribeShouts',
  'rallyTriggerLeftmostTribeShout',
  'onSpellCastBuffRandomTribe',
  'onSpellCastPlayRubiesAdjacent',
  'onSpellCastPlayRubiesSelfAndRandomTribe', // Livewire (2026-09-18)
  'summonBuffTribeAsym',
  'onSpellCastImproveSummon',
  'battlecryCastTaughtSpell',
  'grantMagePupTaught',
  'battlecryGrantBeastHunt',
  'battlecryGrantBeastRitual',
  'rallySpreadTribeBuff',
  'scSummonOnlyTribeAura',
  'rallyProcLeftmostEcho',
  'deathrattleSummonRandomTribe',
  'deathrattleSummonRandomTribeSetStats',
  'onSummonTribeBuffFlat',
  'avengeSummonImps',
  'avengeSummon',
  'deathrattleBuffNextSummon',
  'deathrattleBuffRightmostSlot',
  'goldSpentBuffRightmostSlot',
  'battlecryGrantSpellPowerRun',
  'endOfTurnCopyNeighbour',
  'deathrattleSummonRandomTier',
  'summonImps',
  'rallySummonImpBuffImps',
  'deathrattleSummonRandomHandMinion',
  'rallyImpsAttackNow',
  'onTribePlayedConsumeShop',
  'avengeImproveSummonBuff',
  'onImpDeathSummonImp',
  'onImpAttackSummonCopy',
  'endOfTurnEndDemonsConsumeSides',
  'onShopRefreshConsume',
  'onSummonImpBuff',
  'scFillWithImpsAndBuff',
  'onImpAttackBuffImps',
  'battlecryConsumeShopRandom',
  'consumeShopRightmost',
  'battlecryTargetConsumesShop',
  'buffShopPermanent',
  'buffRightmostSlotPermanent',
  'endOfTurnGainRightmostShopStats',
  'onShopRefreshGainRightmostShopStats', // Hellrider (2026-08-14): every N refreshes, copy the right-most offer's stats
  'onShopRefreshAddToShop', // Indy (2026-10-13): every N refreshes, add a named card (Golden Monkey) to the Shop
  'avengeGrantRandomTribeMinion',        // Grobbus (2026-08-14): Avenge (X) — get a random Demon
  'scBuffTribe',                         // Transcendant (2026-08-17): SoC buff your Dragons (Engrave is a live aura)
  'scBuffRandomTribePerAle',             // Drunken Oaf (2026-08-14): SoC buff a random Dwarf, once per Ale + 1
  'spellCopyTargetExact',
  'endOfTurnBuffSpellsAndImps',
  'onConsumeGoldFlat',
  'onOtherDemonConsumeEcho',
  'endOfTurnNeighboursConsumeShop',
  'onBattlecryBuffTribeAdjacentMore',
  'onSummonTribeBuffThenDouble',
  'onSummonTribeBuffImproveSelf',
  'deathrattleImpsOverflowGrant',
  'scGrantRightmostEcho',
  'endOfTurnSelfAndNeighboursConsume',
  'rallyBuffShopPermanent',
  'deathrattleBuffShopPermanent',
  'rallyBuffSelf',
  'rallyCastNamedSpell',
  'rallyCastNamedSpellOnRight', // Choosey Dragon (Set 3, 2026-10-27): Rally casts Tribes Choice on the minion to its right
  'onTribeAttackCastNamedSpell',
  'rallyGrantRandomShoutMinion',
  'rallyTriggerTribeShouts',
  'rallyTriggerOwnShout',
  'spellBuffRandomPerTribe',
  'spellBuffHealthGrantFlurryDragon',
  'onRallyProcLeftmostEcho',
  'scTriggerLeftmostEchoes',
  'spellCastBuffImps',
  'rallyGrantSpellPower',
  'onBattlecryBuffSelf',
  'onBattlecryCastNamedSpell', // Firebird (2026-10-07) — a triggered Shout casts a named spell
  'spellCastDemonConsumesShop', // Baal — every N spells, a friendly Demon eats a Shop minion
  'orbitBuffArriver',
  'orbitBuffRandomFriend',
  'orbitSellValue',
  'orbitBuffAlignedCelestials',
  'orbitBuffLowest',
  'orbitGrantSpellPower',
  'orbitCastSpell',
  'orbitCopyFirstSpell',
  'onOrbitBuffShopRightmost',
  'onOrbitBuffAll',
  'onOrbitBuffShop',
  'scGainKeyword',
  'orbitGainArriverBonus', // Celestial Orbit — buff the arriving minion
  'triggerAdjacentOrbits', // Celestial — trigger the Orbits either side of this minion
  'orbitBuffCelestialsPerBuffStack', // Celestial Orbit — scale off the arriver's Shop-buff stacks
  'orbitDevourArriver', // Celestial Orbit — destroy the arriver and hand on its bonus stats
  'orbitBuffSelf', //    Celestial Orbit — buff this minion
  'scBuffSelf', //       Celestial — SC self-gain (align-gated halves)
  'rallyBuffCelestials', //     Celestial — Rally: buff your Celestials
  'deathrattleBuffCelestials', // Celestial — Echo: buff your Celestials
  'battlecryGetRubies',
  'battlecryPlayRubiesAll',
  'spellCastBuffAll',
  'battlecryGrantShoutDragon',
  'onTribeAttackBuffAttacker',
  'rallyGrantKeywordRandomTribe', 'avengeGrantKeywordRandomTribe', 'onTribeAttackBuffAttackerAndSelf', 'onSummonBuffTribeAll', // owner beast/dragon batch 2026-09-24
  'onFriendlyDemonDamageBuffSelf',
  'onFriendlyDemonDamageBuffTribe', // Ruinous Lord (2026-10-10)
  // Cascades, Demons + Dragons (owner batch 2026-11-29)
  'equipmentDemonConsumesShopTarget', 'equipmentTargetConsumesShopAll', 'equipmentDiscoverShopSpellOfTier',
  'onConsumeBuffOthers', 'onFriendlyDamagedBuffVictim', 'onTribeDeathDamageRandomEnemy', 'onTribeDamagedRetaliate', 'afterAttackDamageAllEnemies',
  'deathrattleCastNamedSpellOnRandomTribe', 'rallyCastNamedSpellOnSelf', 'tribeHealthGainAlsoAttack',
  'onBattlecryBuffSelfImproving', 'cardsPlayedImproveSelf',
  'scPlayRubiesSelfAndAdjacentTribe',
  'onDamagedPlayRubiesSelfAndAdjacentTribe', // Kobe (2026-09-18)
  'rallyPlayRubiesSelf',
  'rallyPlayRubiesAll',
  'onSellGetRubies',
  'onSellMultiplySpellPower', // Spellmaiden (Set 2 token, 2026-11-23)
  'startOfTurnGetSpellImproveRubies',
  'goldSpentBuffRandomTribe',
  'onGainCardBuffTribe',
  'minionSoldConsumeRightmost',
  'onConsumeBuffShop',
  'deathrattleDamageAllExceptTribe',
  'rallyDamageAllExceptTribe',
  'deathrattleGrantWardRandom',
  'onConsumeSelfGrantSpell',
  'spellPlayRubiesAll',
  'spellGainSpellPower',
  'spellDecoyNextCombat',
  'spellStealShop',
  'spellTargetConsumesShop',
  'deathrattleSummonGolemsWithRuby',
  'rallyCastShopBuffSpell',
  'spellWeakenNextCombat',
  'spellSkeletonsNextCombat', // Overflowing Crypt (Set 3, 2026-10-23)
  'rallyBuffSelfPerTribe',
  'avengeCopyLeftmostHandSpell',
  'avengeBuffSpellPower',
  'onSpellCastFirstBuffSelf',
  'onSpellCastSecondCopyFirst',
  'endOfTurnRecastFirstSpell',
  'battlecryGrantShoutExtra',
  'battlecryGrantFirstSpellMult',
  'battlecryGrantTribeAndSpell',
  'battlecryGrantRandomSpell',
  'battlecryCopyCastSpell',
  'endOfTurnCopyCastSpell',
  'battlecryBuffOtherTribe',
  'deathrattleGrantMagnetic',
  'deathrattleBuffSpellPower',
  'deathrattleBuffCardTypeRunWide',
  'buffFodderEverywhere',
  'deathrattleFillTribe',
  'avengeBuff',
  'scTribeBuffPerAle',
  'scCastLeftmostHandSpell',
  'deathrattleCastLastSpell',
  'rallyCastRandomTargetedSpell',
  'deathrattleTriggerAdjacentRally',
  'battlecryCastNamedSpell',
  'grantRandomChooseOne',
  'discoverChooseOne',
  'discoverRuby',                    // Prismatic Pick (2026-09-24): Discover one of the special Rubies
  'onGetRubyRandomRuby',             // Gem Sage (2026-09-24): when you get a Ruby, also get a random Ruby
  'getRandomRubies',                 // Ruby Shipment (2026-09-24): get N random Rubies (all six types)
  'battlecryPlayRubiesRandomTribe',  // Shardluck (2026-09-24): N Rubies, each on a random friendly Kobold
  'onSummonCardPlayRubiesSelf',      // Gemheart Legionnaire (2026-09-24): a Golem summon plays permanent Rubies on this
  'armChooseBoth',
  'grantChooseBothCharges',
  'chooseOnePlayedPlayRubies',
  'rubyBounceExtra',
  'rubySelfCastPerOtherRuby',
  'avengeCastRandomHandSpell',
  'scGrantSpellCastExtra',
  'scGrantShieldTribe',
  'scGrantReborn',
  'grantEquipment', // the `equip` factory: hands the player the Equipment named by `params.equipmentId`
  'equipmentBuffTarget', // Bloodpot: one Equipment TRIGGER — +atk/+hp onto the chosen friendly minion
  'equipmentCastSpell', // an EQUIPMENT SPELL: casts its named Shop spell through the real cast pipeline
  'equipmentSetStats', // Titan Hammer: SETS the target's stats rather than adding to them
  'deathrattleGrantShield',
  'onShieldBreakGrantShield',
  'onShieldBreakDamage',
  'onShieldBreakBuffAll',
  'onLoseWardOnceBuffSelfRegain', // Foamguard (set 3 Dwarf, 2026-10-21): first Ward loss each combat → +a/+h and Ward
  'scDestroyHighestAttack',
  'scGrantEnemyTaunt',
  'scSummonCopy',
  'scTribeBuffPerSpell',
  'scTribeBuffPerProgress',
  'scTribeBuffPerSpellImproving',
  'scTribeBuffPerPlayed',
  'scTribeBuffImproving',
  'battlecryBuffTribe',
  'battlecrySummon',
  'buffOnBuy',
  'buffBoardOnBuy',
  'battlecryGrantKeyword',
  'battlecryGrantSummonEcho', // Runic Beetle (2026-11-29): graft "Echo: summon <token>" onto the chosen friend
  'battlecryBuffTarget',
  'battlecryGainRandomMinion',
  'battlecryDiscoverSpell',
  'onBattlecryBuffTribe',
  'onBattlecryBuffFodder',
  'battlecryBuffFodder',
  'battlecryBuffSpellPower',
  'endOfTurnBuff',
  'endOfTurnMagnetizeMechs',
  'addTavernFodder',
  'addFodderNextShops',
  'deathrattleAddFodder',
  'deathrattleBuffFodder',
  'rallyBuffFodderHalf',
  'rallyBuffFodder',
  'avengeAddFodder',
  'avengeGrantSpellPower',
  'avengeImproveSummon',
  'avengeMaxGold',
  'avengeGrantSpell',
  'deathrattleGrantReborn',
  'deathrattleBuffAll',
  'battlecryTriggeredOwnDeathrattle',
  'onConsumeBuffSelf',
  'onConsumeGrantSelfKeyword',
  'onConsumeShieldNextCombat',
  'spellBuffTarget',
  'spellBuffTargetAndNeighbours', // Beefy: the target AND its neighbours
  'spellMarkPartingCry',
  'spellMarkClosedCasket',
  'spellSolidGround',
  'spellContainFirstEnemySummon',
  'spellStolenInitiative',
  'spellGambleTierPull',          // Gamble: roll a die, get a minion/spell of that tier
  'spellBuffTargetPerGold',
  'spellBuffAll',
  'spellDevour',
  'spellPowerShift',
  'castSpell',
  'endOfTurnGetRandomSpells',
  'gainEmbers',
  'spellCastBuffOthers',
  'overflowBuffRandom',
  'spellCastTransform',
  'spellCastImproveSelf',
  'spellCastBuffSelf',
  'summonBuffSelfTribe',
  'spellBuffShop',
  'spellBuffShopRightmost', // Picnic (2026-09-23): the right-most Shop slot, permanently
  'gainMaxMana',
  'grantFreeRolls',
  'spellGainOfTargetTribe',
  'spellGainRandomMinion',
  'spellGildTarget',
  'spellBuffTargetEscalating',
  'spellGrantTribeAttack',
  'healHero',
  'conjureTribeArmy',
  'stealTavernMinion',
  'endOfTurnGrantTribe',
  'endOfTurnGrantRandomTierCard',
  'avengeGiveAttack',
  'onFriendlyAttackBuffTribe',
  'onFriendlyAttackPlayRubies',
  'battlecryDiscoverMinion',
  'spellSetStats',
  'spellStealAdjacentRubies', // Ruby Transfer — steal adjacent Ruby buffs
  'spellAverageStats',
  'spellSwapStats',
  'spellGoldIfLostLast',
  'onAllyAttackBuffAll',
  'onGainAttackBuffAll',
  'onGainAttackBuffImproving',
  'spellBuffTavern',
  'spellBuffNextShop',
  'spellPendingSCBuff',
  'spellGrantKeywordNextCombat',
  'spellTauntNextSummons',
  'spellNextSellBonus',
  'spellRefreshToTribe',
  'spellRefreshTierUp',
  'spellLayaway',
  'spellReturnToHand',
  'spellTransformTierUp',
  'spellMarkEnemyTaunt',
  'spellSummonImpsNextCombat',
  'spellBuffShopByRuby',
  'spellBuffPerDragonPlayed',
  'spellDiscoverFromLastOpponent',
  'spellScoutNextOpponent',
  'onAllyAttackCastGrowth',
  'spellDemonConsumeFodder',
  'deathrattleGrantRandomSpell',
  'onDamagedGrantRefresh',
  'summonBuffTribeImprove',
  'countTribeSummon',
  'deathrattleGiveHealth',
  'scGainFodderStats',
  'onSummonSelfBuff',
  'onSummonOverflowBuffTribe',
  'deathrattleBuffAllHealth',
  'onGainAttackImproveHpGrant',
  'spellCastBuffUndeadAttack',
  'deathrattleGrantCardToHand',
  'battlecryBuffUndeadAttack',
  'battlecryBuffBeastAttack',
  'battlecryScoutSpread',
  'battlecryConductorAdjacent',
  'battlecryBuffAdjacent',
  'battlecryGetHandSpell',
  'clueBuffTarget',
  'rallySummonAndGetRally',
  'startOfTurnEquipmentCharge',
  // set 3 Spirits (tranche 1)
  'rallyGainAttackPerSpiritsPlayed', 'battlecryBuffRandomTribeBoardAndHand', 'revelerSell', 'battlecryGrantRandomReveler',
  'minionSoldRevelerDiscount', 'minionSoldRevelerReturn', 'battlecryBuffRandomTribePlusReveler', 'battlecryDiscoverTribeIfControl',
  'endOfTurnBuffRandomTribeRepeatPerPlayed', 'scBuffTribePerTally', 'tribePlayedEveryNGrantRandomSpell',
  'tribePlayedGainSelfImproving', // Vaultkeeper (2026-10-13): gain on a Dragon play, improving every N Dragons or Dwarves played
  'goldSpentImproveSelf', // Alchemist Brisbane (2026-10-13): every N Gold spent improves this copy
  'tribePlayedBuffRandomTribeImproving', 'tribePlayedTally', 'equipmentBuffRandomTribeBoardAndHand', 'spellCastBuffRandomHand',
  // set 3 Spirits (tranche 2 — the hand-summon cards)
  'deathrattleSummonHighestHealthFromHand', 'rallySummonRandomTribeFromHand', 'scGainStatsOfHighestHealthHand',
  'rallyGiveTribeAttackOfHighestAttackHand', 'onDamagedBuffRandomHand', 'tribePlayedBuffSelfInHand',
  'onGainStatsBuffRandomHand', // Set 3 batch 2 (2026-09-16) — tranche A: Handy Flame
  'battlecryBuffMagnetics',
  'battlecryBuffImps',
  'goldSpentBuffFodder',
  'goldSpentMagnetize',
  'onKillBuffUndeadAttack',
  'onKillBuffFodderImps',
  'onDamagedGainAttack',
  'rallyGrantMagnetic',
  'deathrattleBuffImps',
  'avengeBuffImps',
  'battlecryBonusGoldNextTurn',
  'deathrattleReplayAdjacentBattlecry',
  'spellBuffByTier',
  'spellSellToDemon',
  'spellSellToBeast',
  'spellSellToShopRightmost',
  'spellReplayBattlecry',
  'spellExtraEndOfTurn',
  'spellGildRandomTavern',
  'spellBuffLeftmost',
  'spellBuffRandomHand',
  'spellBuffRandomBoardAndHand',
  'spellBuffTargetAndRandomFriendly',
  'spellDestroyTargetGetSpell',
  'spellBuffLeftmostHandMinion',
  'spellBuffAllPerTribePlayed',
  'spellBuffTargetPerSpellsCast',
  'spellDiscoverMinion',
  'spellDiscoverShopSpell',
  'spellBuffRandomFriendlies',
  'spellGrantTopTypeMinion',
  'spellDisplace',
  'spellCopyRecent',
  'spellRefreshToSpells',
  'spellRefreshToShards',
  'spellAddLastShard',
  'battlecryTargetConsumeFodder',
  // Slaughter (on-kill) + random-spell batch
  'avengeGrantRandomSpell',
  'rallyGrantRandomSpell',
  'onKillGrantRandomSpell',
  'onKillBuffFodder',
  // 2026-07-05 content batch
  'avengeSummonAttack',
  'spellAttackFirst',
  // 2026-07-06 content batch
  'scBeastAura',
  'rallyTribeAura',
  'rallyTribeAuraGrowing',
  'rallyGiveDemonAttack',
  'rallyDamageRandomEnemy',
  'avengeShieldAttack',
  'endOfTurnGrantSpellChoice',
  'spellRallyDoubleNext',
  'rallyCastTribeAttack',
  'battlecryDoubleNextSpell',
  'battlecryGrantSpell',
  'battlecryGrantMinion',
  'endOfTurnCastSpellEscalating',
  'endOfTurnCastSpellOnSelf',
  'endOfTurnAdjacentConsumeFodder',
  'endOfTurnFeastConsume',
  'endOfTurnBuffPerTribePlayed',
  'endOfTurnBuffWeakestDragon',
  'onSellGainGold',
  'battlecryDestroyForSpell',
  'avengeBonusGold',
  'deathrattleMaxGold',
  'getEchoAndTrigger',
  'spellTriggerEcho',
  'battlecryCopyEcho',
  'rallyGrantSpell',
  'rallyBuffAttachments',
  'onKillGrantMagnetic',
  'endOfTurnBonusGold',
  'scConsumeWeakestBuffDemons',
  'scBuffAlliesPctSelf',
  'rallyGrantSelfCopy',
  'rallyGrantNamedCard', // Roarcollector (2026-12-10): Rally, get a named card
  'battlecryAllDemonsConsume',
  'spellBuffImpsPerDemon',
  'scEngraveAll',
  'rallyGiveHealthToDragons',
  'spellBloodlust',
  'copyLeftmostEcho',
  'spellAddTribe',
  'spellAddAllTribes',
  'deathrattleBuffAllByImpAura',
  'buffFodderImpsImproving',
  'onAttackStripKeywords',
  // Tier 7 (Summit)
  'onAllyTribeAttackBuffSelf',
  'deathrattleGrantRebornAll',
  'deathrattleCastTribeAttack',
  'onSellDiscover',
  'deathrattleGainRandomMinion',
  // Set 2 — Kobolds / Rubies
  'getRubies',        // Shout/Rally: mint N Rubies into hand (base 1/1 + rubyBonus)
  'endOfTurnGetRubies', // Wardstone Jeweler: End of Turn, mint Rubies (Warding Ruby)
  'rubyStatGain',     // "Your Rubies gain +X/+Y" — raises rubyBonus + grows held Rubies
  'scPlayRubies',     // Start of Combat: play N Rubies on your [tribe] minions (permanent carry-back)
  'avengePlayRubies', // Avenge (X): play N Rubies on your [tribe] minions
  'cardsBoughtGetRubies',
  'goldSpentGetRubiesPlayOnTribe', // Mountainbond (2026-08-14)
  'grantRandomAle', 'battlecryBuffTribeOthersAttack', 'battlecryGainKeyword', 'goldSpentBuffTribeAttack', 'battlecryBuffTargetPerGoldSpent', 'endOfTurnBuffEndsTribePerCard', 'cardsBoughtGrantRandomSpell', 'battlecryGildTarget', 'goldSpentGrantTribeMinion',
  'combatGrantAle', 'rallyGiveAttackToOthers', 'echoSummonCopyNoEcho', 'echoSummonInheritAttackAndCharge',
  // Set 3 Dwarves (2026-09-09)
  'minionSoldBuffSelf', 'endOfTurnBuffAdjacentPerCard', 'equipmentCastRandomAle', 'minionSoldBuffRandomTribeOthers',
  'minionSoldTally', 'tribePlayedBuffTribeSellImproving', // Set 3 Dwarves: Leeds (2026-10-21)
  'deathrattleGoldNextTurn', 'onTribeGainAttackBuffSelf', 'equipmentSellBonusWindow',
  'shopSpellCastGrowSelf', // Goldilox (2026-09-24): Shop-pool spell cast → grows itself, 2× in hand, every phase
  'deathrattleBuffHandTribe', // R-HAND-02 (2026-09-09): buff hand minions of a tribe — permanent in both phases
  // Set 3 Undead (2026-09-09)
  'onRiseBuffSelfWard', 'onRiseBuffBoardAndHand', 'overflowBuffAllPermanent', 'deathrattleBuffRandomTribe',
  'overflowGrowUndeadAura', // Ending (Set 3 T7, 2026-10-23): overflow → your Undead Aura +a/+h (both phases)
  'overflowBuffRandomTribePerPlayed', // Bicycle Bob (2026-09-18): overflow → a random other <tribe> +(a·(1+played))/+(h·(1+played)), permanent
  // Set 3 batch 2, tranche B (2026-09-16) — rune grafts
  'onRiseSelfSummonToken', 'deathrattleEquipmentFreeNextTurn',
  'battlecryDestroyForDiscover', 'equipmentRiseThenDestroy', 'avengeCastTribeAttack',
  'impInheritOnDeath', 'impInheritOnSummon', 'echoCastRememberedSpells', 'echoResummonDeadBeasts',
  'setArmor',
  'battlecryGainGoldNextTurn', 'cardsPlayedPlayRubies', 'onTribeSummonedBuffTribe', 'onSpellCastBuffOnePerTribe', 'spellCastTriggerAdjacentShouts', // Hoardmaster Krik: every N cards bought, mint Rubies to hand
  'rallyGetRubies',   // Rally: get N Rubies (carried back to hand after combat)
  'rallyGiveAttackToRight', // Rune of Aggressive Golems' graft (2026-09-25)
  // ── CASCADES BEASTS (owner 2026-11-29) ──
  'onSummonTribeGainSelf', 'rallyBuffRightPerTribePlayedGame', 'rallyBuffHandTribePerTribePlayedTurn', 'rallyBuffRightmostTribe', 'afterTribeAttackBuffTribe',
  'handSummonOnTribeDeath', // Griff: a passive marker read at combat's death site
  'equipmentBuffTribeTargetPerPlayed', 'equipmentReturnToHandBuff', 'equipmentDestroyGiveStats', // Treat Bag, Leash, Culling Knife
  'rallyGoldNextTurn', // Ancient of War × Tradesman's graft (2026-10-02)
  'deathrattleGetRubies',   // Rune of Echoing Kobolds' graft (2026-09-25)
  'avengeRubyStatGain', // Avenge (X): buff your Rubies +X/+Y (carried back to rubyBonus)
  'scPlayRubiesPerBuy', // Frenzied Excavator: SoC play N Rubies per M cards bought this turn
  'avengeGetRubies', // Gemline Martyr: Avenge (X) get N Rubies
  'avengePlayRubiesLeftmost', // Gemline Martyr: Avenge (X) play N Rubies on your left-most minion
  'rubyPlayedBounce', // Resonance Idol: a Ruby played on this bounces to both adjacent minions
  // Cascades, Dwarves + Kobolds (owner roster 2026-11-29)
  'battlecryRollRubies',          // Gem Gambler: roll a die, get that many Rubies
  'rubyPlayedRegainWard',         // Gem Bastion: a Ruby cast on it gives a lost Ward back
  'handRubyCastAllTribe',         // Hot Hands: every 4th hand Ruby also lands on your Kobolds (passive marker)
  'equipmentRubiesBecomeSpecial', // Loupe: plain Rubies in hand become Special Rubies
  'rubyPlayedGold',   // Ruby Broker: a Ruby played on this gives Gold (capped per turn)
  'rubyGainedCast',   // Candle Conduit: getting a Ruby casts one on a random friendly Kobold
  'damagedGainRubyBonus', // Faultline Scrapper: on-damage, buff your Rubies +X/+Y
  'damagedGetRubies', // Candleback Bulwark: on-damage, get N Rubies (capped per fight)
  'rallyRubyStatGain', // Crownvein: Rally buff your Rubies +X/+Y
  'rallyPlayRubiesTargets', // Crownvein: Rally play N Rubies each on the first M friends of a tribe
  'deathrattleRubyStatGain', // Alchemist Brisbane (Echo): on death, buff your Rubies +X/+Y
  'deathrattlePlayRubiesAdjacent', // Geode Guardian (Echo): on death, play N Rubies on each neighbour
  'deathrattlePlayRubiesTribe', // Kobebes (Echo): on death, play N Rubies on each friendly tribe minion
  'onTribePlayedBuffSelfPerSpell', // Herzog: +N/+N when you play a tribe; N scales with Shop Spells cast
  'onGainAttackBuffAdjacentTribe', // Vaultkeeper (2026-10-10): when this gains Attack, give adjacent tribe +a/+h
  'battlecryReplayTargetEndOfTurn', // Roomworks (2026-10-10): targeted Shout, trigger a friendly minion's End of Turn
  'endOfTurnPlayRuby', // Alchemist Brisbane (EoT): play N Rubies on a random friendly Kobold
  'deathrattleSummonRubyStats', // Gemheart Carver: Echo summon a token with stats = its Rubies
  'avengeSummonRubyStats', // Kurse (set 3): the same Golem on Avenge (N)
  'rubyStatMultiplier', // Deepdelve Paragon: Rubies applied IN COMBAT are worth 2x (3x Gilded)
  'rubyCastConsumeShop', // Gemgorge Fiend: every N Rubies cast, Consume a Shop minion
  // --- RUNE-ONLY minion batch (2026-08-20) ---
  'onGetRubyDuplicate',           // Gem Sage
  'goldSpentScaleSelf',           // Ancient Wanderer
  'cardDeathScaler',              // Spear Warden (2026-09-18): HAS +A/+H per death of its card type this run
  'dealtDamageAleMeter',          // Han Gover (2026-09-18; Pummel 2026-09-21): Pummel (N) — the first time this deals N damage in a combat, get an Ale (once per combat)
  'buffShopOffersThisTurn',       // Night Market Horror
  'onSellDiscoverSingleton',      // Traveling Salesman
  'onGainAleBuffSelf',            // Kegheart Dwarf
  'onBuyGrantSpellSameTier',      // Ninefold Broker
  'endOfTurnCopyLeftmostHandCard',// Stonehorn Archivist
  'endOfTurnTransformLeftTierUp', // Skybound Ascendant
  'minionSoldDemonGainStats',     // Arcane Behemoth
  'onFriendDeathGainEcho',        // Echo Mimic
  'onAnyDeathGainSelf',           // Huntsman (rune-only token, 2026-11-23)
  'onRubyPlayedRubyEachType',     // Furlboggen (rune-only token, 2026-11-23)
  'avengeSummonAttackImproving',  // Muster General
  'rallyDoubleSelf',              // Evolving Abomination
  // ── Set 3 Neutrals, owner handoff 2026-09-18 ──
  'endOfTurnBuffEndsPerUnusedEquipment', // Shredder: End of Turn — the left-most + right-most minions +A/+H per held Equipment unused this turn
  'equipmentCalibrate',           // Calibration Wrench: the next N Equipment activations (not the Wrench's own) are Amplified
  'equipmentActivatedBuffSelf',   // Rig: when you activate an Equipment, this board body gains +A/+H
  // ── Set 3 Neutrals, owner handoff 2026-09-19 ──
  'onDamagedReflectRandomEnemies', // Yeti: the first time this takes damage each combat, deal that amount to N random enemies
  // ── Set 3 Kobolds, owner handoff 2026-09-19 ──
  'dealtDamageSummonToken',       // Impossible Todd (2026-10-10): Pummel (20) - the same meter, a summon-a-token body (an Imp), once per combat
  'endOfTurnDemonsConsumeShop',   // Hydraskus (2026-10-10): End of Turn, EVERY friendly Demon consumes a random Shop minion, left to right
  'dealtDamageGetRandomSpell',    // Tauntbreaker (2026-10-03): Pummel (25) — the same meter, a random-Shop-Spell body, once per combat
  // ── Set 3 Kobolds, owner batch 2026-10-22 ──
  'battlecryGrantFreeRolls',      // Boy Scout: Shout, gain N free Refreshes (x2 gilded)
  'friendlyAttacksPlayRubiesSelf', // Frack Attack: every 3 friendly attacks, cast 3 Rubies on this
  'anyAttacksAttackNow',          // Charlie (Season 1): after 4 minions attack, this attacks
  'onFriendlyDamagedBuffImps',    // Angie (Season 1): when a friendly minion takes damage, give your Imps +3/+4 this game
  'whenAttackedGiveAttackAdjacent', // Vault Lord: when this is attacked, its neighbours gain the attacker's Attack (a marker the attack resolver reads)
  'whenAttackedSummonDecoy',      // Isaac (Season 1): when this is attacked, summon an Imp with Decoy (a marker the attack resolver reads)
  'rubyCastGainSelfImproving',    // Rosey: when you cast a Ruby, gain +2/+1 permanently (improving)
  'shopRefreshTallySelf',         // Rosey: its Improves meter, one tick per Refresh pressed
  'deathrattlePlayRubiesRandomFriendly', // Harry (Season 1): Echo, cast a Ruby on a random friendly minion
  'onFriendlyDamagedRubyVictimAndSelf',   // Theo (Season 1): a friendly minion takes damage, a permanent Ruby on it and this
  'adjacentGainsOnly',                    // Subject 1 (Season 1): passive marker, only gains stats when adjacent minions do
  'battlecryRubiesTargetStealAdjacent',   // Soulminer (Season 1): Shout, 2 Rubies on the picked minion, then it takes its neighbours' Ruby buffs
  'shoutWoundBuffAll',            // Spinetail (Season 1): Shout, 1 damage to all your minions, then +1/+1 each
  'afterTribeAttackWoundBuffAll', // Bloodmoon (Season 1 fork): after a friendly Beast attacks, 1 damage to your minions and +4/+4
  'onTribeDamagedBuffAllTribe',   // Xavier (Season 1): a friendly Beast takes damage, all friendly and summoned Beasts +3/+2
  'onTribeAttackBuffAllTribe',    // Glowhorn (Season 1): a friendly Beast attacks, all friendly and summoned Beasts +6 Attack
  'equipmentGrantKeywordsNextCombat', // Poop (Pupu's Equipment, Season 1): a friendly Beast gains Taunt and Rise next combat
  'rallyBuffUndeadAttack',                // Rallying Wraith (Season 1): Rally, your Undead Aura +2 Attack
  'deathrattleBuffUndeadAttack',          // Gulaag (Season 1): Echo, your Undead Aura +2 Attack, double in the Shop
  'tribeAttackGainAlsoHealth',            // Waster (Season 1): passive marker, your Undead gain Health when they gain Attack
  'avengeGrantTribeMinionHeld',           // Husk (Season 1): Avenge (4), get a random Undead minion (remembered for its Echo)
  'deathrattleSummonHeldFromHand',        // Husk (Season 1): Echo, summon the minion its Avenge got, from hand
  'spellCastGainImproving', 'avengeReturnStrongest', 'onSummonGiveOwnStats', 'startOfTurnDiscover', // Fable's legends
  'startOfTurnEquipment', 'firstPlayCopy', 'spellCastRubySelf', 'onConsumeGainStatsToo', // Fable's legends
  'corePulse', 'rallyBuffAll', 'scGiveStatsToAdjacent', 'coreResonant', 'coreFollowsAttacks', // Nexus's Core
  'avengeGainWard',                       // Black Ice (Season 1): Avenge (5), gain Ward
  'tauntWhileWarded',                     // Black Ice (Season 1): passive marker, this has Taunt while Warded
  'shoutBuffDifferentTypes',              // Symphony (Season 1): Shout, 3 minions of different types +2/+2, then improves every Orchestral minion
  'sellBuffAllImprove',                   // Phil (Season 1): Sell, your minions +1/+1, then improves every Orchestral minion
  'copyLeftAtCombat',                     // Wick (Season 1): passive marker, each fight it is a copy of the minion to its left
  'scGainAdjacentStats',                  // N-Gin 1 (Season 1): Start of Combat, gain the stats of adjacent minions
  'minionSoldOfTierGetMinion',            // Recycler (Season 1): Sell a Tier 2 minion, get a random Tier 1 minion
  'equipmentGiveOwnStats',                // Disperse (Season 1): the aimed minion gains the granting body's stats
  'equipmentTriggerEndOfTurns',           // Shriek (Season 1): trigger your End of Turn effects now
  'spellBuffAllWound',                    // Bloodletting (Season 1): cast, 1 damage to your minions, then +2/+2 each
  'dealtDamageGetRandomRuby',     // Kobe (2026-09-24): Pummel (15) — the same meter, a random-Ruby body
  'dealtDamageGrantRandomTribe',  // Maestro Lux (2026-09-24): Pummel (N) — the same meter, a random-tribe-minion body
  'dealtDamageGoldNextTurn',      // Goldvein: Pummel (N) — Han Gover's damage-dealt meter with a Gold-next-turn body, once per combat
  // ── Set 4 (owner 2026-10-13): the Whisper mechanic + the self-damage Beasts ──
  'grantWhisper',                 // Galas / Tolan: grants a Whisper to hand (on play + every Start of Turn while on board)
  'whisperBuffTarget',            // Tome / Runebind: a Whisper's temporary stat grant (+ Runebind's improve)
  'whisperCastOnThisCopy',        // Tamby: a Whisper cast on this hands back a copy (once per turn)
  'whisperEchoOnDragon',          // Whisp: a Whisper cast on a Dragon is also cast on this
  'onDragonAttackCastWhisper',    // Whaloo (Set 3, 2026-10-14): when a Dragon attacks, cast a Whisper (Runebind) on it, N times per combat
  'grantRandomWhispers',          // Jar of Secrets, Shush's Equipment (Set 3, 2026-10-14): get N random Whispers (x mult)
  'combatSpellsCastExtra',        // Queen Morro (Set 3, 2026-10-14): passive, your spells cast +extra times in combat (live)
  'whisperReplayShout',           // Ripple (Falx's Whisper, Set 3, 2026-10-14): trigger the target's Shout, x the Whisper's multiplier
  'shoutWoundSelfMendTribe',      // Hawg: Shout: 1 damage to this, your Beasts +1 Health (never lethal)
  'deathrattleWoundMendTribe',    // Eatah: Echo: 1 damage to your Beasts, then +1 Health (never lethal)
  'onTribeDamagedBuffSelf',       // Apua: a friendly Beast took damage -> this +1/+1 permanently
  'onTribeDamagedBuffRandomTribe',// Alan: a friendly Beast took damage -> a random friendly Beast +1/+2 permanently
  'rallyGrantRandomTribeMinion',  // Gatherer (Set 3, 2026-10-15): Rally: get a random Dragon
  'deathrattleGiveAttackToOthers',// Gravus (Set 3, 2026-10-15): Echo: give this minion's Attack to 2 friendly minions
  'whisperDiscoverTribe',         // Well of Dragons (Well Watcher's Whisper, 2026-10-15): Discover a Dragon
  'avengeCastNamedSpell',         // Riftwalker (Set 3, 2026-10-27): Avenge (3): cast Waking Rift
  'avengeGrantRandomWhispers',    // Woozy (Set 3, 2026-10-15): Avenge (3): get 2 random Whispers
  'whisperKeepOnThis',            // Hum (Set 3, 2026-10-15): the first Whisper cast on this each turn is permanent
  'whisperGrantSeedEcho',         // Seed (Gardener's Whisper, 2026-10-15): grant "Echo: summon a 3/3 Drake Pup with Taunt"
  'whisperGetTribeOfTier',        // Hatcher's Whisper (2026-10-15): get a random Dragon of the Whisper's tier
  'whisperGrantKeyword',          // Warding Call (Whispwarder's Whisper, 2026-10-15): Ward until your next turn (Gilded: Resilient Ward)
  'deathrattleDamageLowestEnemy', // Set 2 rune Imp Legion's graft (2026-11-13): Echo, deal N to the lowest-Health enemy
  // ── Cascades, Neutrals + spells (2026-11-29) ──
  'spellGainGoldIfTypes',     // Pocket Change
  'armNextAleExtraCast',      // Last Orders
  'spellTuneUp',              // Tune-Up
  'spellCopyTargetPlain',     // Mirror Image
  'spellResetQuest',          // Again!
  'equipmentUsesAndDiscount', // Grand Architect (passive marker, never dispatched)
]);

export const EffectDefSchema = z.object({
  on: GameEventSchema,
  do: EffectFactoryIdSchema,
  params: z.record(z.unknown()).optional(),
  // CELESTIAL alignment gate — this half only fires while its owner is Dawn / Dusk (Eclipse fires both).
  align: z.enum(['dawn', 'dusk']).optional(),
  // COMBAT-ONLY gate (Sunmane Herald, owner ruling 2026-08-20): the shop dispatchers skip this effect
  // entirely — see `EffectDef.combatOnly` in @game/core.
  combatOnly: z.boolean().optional(),
}).strict();

// `.strict()`: a typo'd optional key (`goldentext`, `targetTribes`) would otherwise validate silently and
// the card would ship without the feature. Every legit field is declared below, so this only rejects typos.
export const CardDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  tribe: TribeSchema,
  tribe2: TribeSchema.optional(),
  tier: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
    z.literal(7), // Tier 7 — reachable only under the Summit rift (see maxTierFor)
  ]),
  attack: z.number().int().nonnegative(),
  health: z.number().int().positive(),
  keywords: z.array(KeywordSchema),
  effects: z.array(EffectDefSchema),
  // Body text is mechanical-only and may be empty for keyword-only cards
  // (the keyword badge + hover tooltip carry the meaning).
  text: z.string(),
  goldenText: z.string().optional(),
  universalTribe: z.boolean().optional(),
  orchestral: z.boolean().optional(), // Season 1: shares the Orchestral improvement
  attackImmuneAlways: z.boolean().optional(),
  splashAdjacent: z.boolean().optional(),
  vanguardGolem: z.boolean().optional(),
  // TWO SHAPES, and the card's printed wording says which (owner vocabulary rule 2026-08-28):
  // "trigger twice" → `factor` (a multiplier; copies of one card do not stack, different cards multiply),
  // "trigger 1 additional time" → `extra` (additive; everything stacks). Exactly one of the two.
  triggerMultiplier: z.union([
    z.object({
      families: z.array(z.enum(['battlecry', 'deathrattle', 'rally', 'slaughter', 'endOfTurn', 'startOfCombat'])),
      extra: z.number().int().positive(),
      stacks: z.boolean().optional(),
      tribe: TribeSchema.optional(), // tribe-scoped (Elderhorn: Beast Rallies + Echoes only)
    }).strict(),
    z.object({
      families: z.array(z.enum(['battlecry', 'deathrattle', 'rally', 'slaughter', 'endOfTurn', 'startOfCombat'])),
      factor: z.number().int().min(2),
    }).strict(),
  ]).optional(),
  shoutExtraAura: z.number().int().positive().optional(), // Orivax: board-aura Shout extras (see CardDef)
  imp: z.boolean().optional(),
  token: z.boolean().optional(),
  duos: z.boolean().optional(), // DUOS-ONLY: drawable only in a Duos run (cards/duos/, `duosPoolFor`)
  celestial: z.boolean().optional(), // alignment-bearing (Dawn/Dusk/Eclipse) — drives the alignment HUD
  henchman: z.boolean().optional(), // hero-bound recruit — never shop-offered (see cards/henchmen.ts)
  noTriple: z.boolean().optional(),
  noGild: z.boolean().optional(), // Triple Seeker: can't be Gilded
  needsEquipment: z.boolean().optional(), // Tune-Up: offered only with an Equipment
  rewardSpell: z.boolean().optional(),
  ascendAt: z.number().int().positive().optional(),
  attackImmuneTurns: z.number().int().positive().optional(),
  attackImmuneTurnsGilded: z.number().int().positive().optional(),
  ascendInto: z.string().optional(),
  quest: z.lazy(() => MinionQuestSchema).optional(), // QUEST, the minion keyword (see `MinionQuestDef` in core)
  attackOnSummon: z.boolean().optional(),
  spell: z.boolean().optional(),
  gift: z.boolean().optional(),
  giftMulticast: z.boolean().optional(),
  mintedShopSpell: z.boolean().optional(), // Tower Shield, Clue: a card-minted Shop spell (see CardDef.mintedShopSpell)
  whisper: z.boolean().optional(), // Set 4: a Whisper (see CardDef.whisper)
  ruby: z.boolean().optional(),
  rubyGrantKeyword: KeywordSchema.optional(),
  rubyRider: z.enum(['gold', 'bounce', 'ripple', 'devour']).optional(),
  singleCast: z.boolean().optional(),
  cost: z.number().int().nonnegative().optional(),
  target: z.enum(['friendly', 'any']).optional(),
  targetTribe: TribeSchema.optional(),
  orbitExtraAdjacent: z.boolean().optional(),
  orbitExtraBoard: z.boolean().optional(),
  targetMaxTier: z.number().int().positive().optional(),
  targetNoGolden: z.boolean().optional(),
  targetNotCards: z.array(z.string()).optional(),
  targetNotOpenQuest: z.boolean().optional(), // Again!: never a Quest minion whose Quest is still in progress
  targetNotSelf: z.boolean().optional(),
  targetHasEndOfTurn: z.boolean().optional(), // Roomworks: only a minion with an End of Turn effect is a legal pick
  fodderMult: z.number().int().positive().optional(),
  critChance: z.number().min(0).max(1).optional(), // Critical Strike probability per swing (Commander Impala = 0.5)
  manaPerTurn: z.number().int().positive().optional(),
  rallyMechAtk: z.number().int().positive().optional(),
  spellAura: z.number().int().positive().optional(),
  rubyExtraCast: z.number().int().positive().optional(),
  shopSpellExtraCast: z.number().int().positive().optional(), // Queen Morro
  dragonTargetExtraCast: z.number().int().positive().optional(), // Suulomades (Season 1)
  rubyOnSelfExtraCast: z.number().int().positive().optional(), // Danny (Season 1)
  fodderAura: z.object({ attack: z.number().int().nonnegative(), health: z.number().int().nonnegative() }).strict().optional(),
  chooseOne: z
    .array(z.object({ text: z.string(), goldenText: z.string().optional(), effects: z.array(EffectDefSchema), target: z.enum(['friendly', 'any']).optional() }).strict())
    .min(2)
    .optional(),
  chooseBothWhenGolden: z.boolean().optional(),
  discoverOnPlay: z
    .object({
      exactTier: z.number().int().positive().optional(),
      exactCurrentTier: z.boolean().optional(),
      tierOffset: z.number().int().optional(),
      filter: z.enum(['battlecry', 'deathrattle', 'equip', 'quest']).optional(),
      tribe: z.union([TribeSchema, z.literal('dominant')]).optional(),
      topTierFirst: z.boolean().optional(),
      spell: z.boolean().optional(),
      maxTier: z.number().int().positive().optional(),
      lockUntilNextTurn: z.boolean().optional(),
      borrowed: z.boolean().optional(),
      grantKeywords: z.array(KeywordSchema).optional(),
    })
    .strict()
    .optional(),
}).strict();

// ── Quests ───────────────────────────────────────────────────────────────────────────────────────────────
// Kept in lockstep with the `QuestDef` type in @game/core (same as CardDefSchema). `.strict()` rejects typo'd
// keys so a malformed test quest surfaces in `npm test`, not at runtime.
export const QuestTierSchema = z.enum(['lesser', 'greater', 'capstone']);
export const QuestObjectiveEventSchema = z.enum([
  'buy', 'play', 'sell', 'roll', 'summon', 'shout',
  'attack', 'summonCombat', 'slaughter', 'slaughterKeyword', 'deathrattle',
  'spendGold', 'endOfTurn', 'tribeStats', 'friendlyDeath',
  'rally', 'playAttachment',
  'consumeFodder', 'consumeStats', 'summonImp',
  'winRound', 'castSpell', 'authorsHand',
  'castRuby',
  'shopStats',
  'consumeShopMinion',
  'compound',
  'journey', // hero quests (Fi/Coran): the shared "steps down the road" counter
]);
export const QuestCombatFlagSchema = z.enum(['bloodTrail', 'echoingCoop', 'lawOfTeeth', 'oldHunt', 'sharedCircuit', 'deepHunger', 'contractRewrite', 'pitWithoutEnd', 'doubleLeftmostAttack', 'feedingLine', 'umbralEnergy', 'emptyGraves', 'assemblyLine', 'crateringMissive', 'passingSpears', 'runeWarding', 'runeFury', 'runeSlaying', 'runeForthcoming', 'runeRallying', 'runeRisingGraves', 'runeBroodpit', 'runeSpearline', 'runeAppraisal', 'runeSoulTaxes', 'runeFirstClaws', 'runePackcraft', 'runeInheritance', 'runeSalvage', 'runeTwilight', 'runeWarden', 'runeRebirth', 'runeAftershocks', 'runeEngraving', 'runeUnderdog', 'runeGemGolem', 'runeChef', 'runeCarrionCoin', 'runeFiveBanners', 'runeCenterline', 'runeSecondLitter', 'runeDragonscale', 'runeTemperedTime', 'runeSavagery', 'runeCrucible', 'runeHerald', 'runeUndertow', 'runeMirrorMarch', 'runeTrophy', 'avengeFirstDouble', 'candlelightToll', 'gemheartCharge', 'burningLegion', 'runeVanguard', 'runeFinality', 'runeHatchery', 'runeLastCall', 'runeCinderLedger', 'runeProcession', 'runeGemstorm', 'runeBloodAndCoin', 'runeWildHunt', 'runeLivingTreasure', 'runeRemains', 'runeReinvestment', 'runeHuntingBell', 'runeBrood', 'runeLivingEchoes', 'runeWarChorus', 'runeFoodChain', 'runeAttackingGems', 'runeOverflow', 'runeCounterpoint', 'runeMammoth', 'runeWarpath', 'runeEmberline', 'runeAshenPayroll', 'runeBackbeat', 'runeSpareChair', 'runeAncestralRoar', 'runeRubyShrapnel', 'runeSharedScripture', 'runeMoonhowl', 'runeFloodedVault', 'runeBattleRefraction', 'runeWrangler', 'runeLivingGeode', 'runeDawnclaw', 'runeSylus', 'oldPack', 'runeJungle', 'runeBurrow', 'runeBeastialSwarm', 'runeZoo', 'runeRuins', 'runeGolems', 'runeEngravingGems', 'runeHerdingHorn', 'runeDeathtouchedApple', 'runeStokedMenagerie',
  // 2026-08-20 rune batch
  'runeReturningPack', 'runeGraveRefreshment', 'runeShiftingFacets', 'runeDeepeningVein',
  // Set 3 batch 2 (2026-09-16), tranche C
  'runeFinalGate', 'runeDreamedGraves',
  // Set 3 batch 2 (2026-09-16), tranche D
  'runeOpenHand', 'runeWakingReserve',
  // Set 3 new-concept runes, Spirits (owner review board 2026-11-23)
  'runeLastDance', 'runeWelcomeParty', 'runeBonfire', 'runeKindredRally', 'runeDeepSlumber',
  // Set 3 rune batch 3 (2026-09-25)
  'runeEchoingKobolds', 'runeRubywire', 'runeCombatativeRubies', 'runeBodyCounting', 'runeAggressiveGolems', 'runeRupturedRubies',
  // Set 3 rune design pass (2026-09-27), tranche 1: Undead
  'runeWake', 'runeSecondWind', 'runeSoulToll', 'runeGravedigger', 'runeSoulFurnace', 'runeRestless', 'runeOpenGrave',
  // Set 3 new-concept runes, Undead (owner review 2026-11-23)
  'runeShallowGraves', 'runeGraveTithe', 'runeDeadWeight', 'runeRankAndFile', 'runeBonePile', 'runeSecondBurial', 'runeNightWatch', 'runeRequiem', 'runeUndyingLegion',
  // tranche 2: Celestial
  'runeHeraldingStar', 'runeStellarEchoes', 'runeScatteredLight', 'runeAfterglow', 'runeStarsong', 'runeGuidingStar', 'runeGravity', 'runeMeteorStorm',
  // tranche 3: Spirit + Dwarf
  'runeCallAndAnswer', 'runeEncore', 'runeKindredHand', 'runeWhetstone', 'runeAnvil', 'runeSatchel',
  // tranche 4: hybrids
  'runeGemCrypt', 'runePallbearer', 'runeStarTap', 'runeClosingTime', 'runeGrimToast', 'runeGemStar', 'runeKeepsakeGem',
  // Set 3 new hybrid runes (owner review board 2026-11-23)
  'runeGemWhispers', 'runeBrewedWhispers', 'runeHauntedHand',
  // tranche 5: Menagerie + neutral
  'runeHeavyHand', 'runeUnity',
  // owner batch 2026-10-07: the Beast runes
  'runeSunpony',
  // Set 3 Dragon runes, Basic (owner 2026-10-21)
  'runeRunicPrimer', 'runeClearVoices', 'runeSpellFedScales', 'runeBorrowedFlame', 'runeSpellTempering', 'runeOpenTreasury',
  'runeDeepBreaths', 'runeDefiantWings', 'runeFinalUtterance', 'runeEmberInheritance',
  // Set 3 Dragon runes, Epic A (owner 2026-10-21)
  'runeWarCouncil', 'runeGrowingInferno', 'runeRuneboundBrood', 'runeUnbrokenScales', 'runeRunicTransposition',
  // Set 3 Dragon runes, Epic B (owner 2026-10-21): the Whisper Epics (Shop-only hooks)
  'runeLastingWords', 'runeTwinTongues', 'runeOpenedVault', 'runeBequeathedSecrets',
  // Set 3 Kobold runes (owner 2026-10-22)
  'runeGoleming', 'runeRedStart', 'runeRoseysGarden',
  // Set 3 Dwarf rune, Epic (owner 2026-10-23)
  'runeReturnCustomers',
  // Set 2 rune batch, Basic neutral (owner 2026-11-12)
  'runeHazardPay', 'runeShieldWall', 'runeShatterproof', 'runeWarmUp', 'runeGoldenHandshake', 'runeLateBloomer', 'runeLoyalCustomer',
  // Set 2 rune batch, Basic tribal (owner review 2026-11-12)
  'runeBloodscent', 'runeLastHowl', 'runeTrophyHunter', 'runePitchforks', 'runeImpLegion', 'runeCollections',
  'runeFlamekeeper', 'runeHatchlingRoost', 'runeRubyDust', 'runeRoughCut',
  'runeSharpened', 'runePawnTicket', 'runeSleightOfHand', 'runeLooseChange', // Cascades, Dwarf + Kobold Basic runes (2026-11-29)
  'runeToolBelt', 'runeBountyBoard', // Cascades (2026-11-29)
  'runeSequencing', // Set 2 Epic Dragon rune (2026-11-14)
  // Set 2 rune batch, Epic neutral (owner 2026-11-12)
  'runeTopShelf', 'runeDoubleBill', 'runeBulwarkLine', 'runeWholesale', 'runeGrudge', 'runeBastion', 'runeMirrorSheen',
  // Set 2 rune batch, Epic tribal (owner 2026-11-12)
  'runeBigSpender', 'runeRoyalTreasury', 'runeFeralReturn', 'runePackTactics', 'runeBloodFrenzy', 'runeHellfire',
  'runeWildfire', 'runeGemRain',
  // Set 2 rune batch, owner addition 2026-11-13 (Shop-only)
  'runeShopMadness',
  // Set 2 rune, owner design 2026-11-13 (Shop-only)
  'runeEndOfQuarter', 'runeDrunkShopkeeper',
  // Set 2 Epic runes, owner design 2026-11-23 (Deep Bond + Double Tap Shop-only; Uninvited Guests combat)
  'runeDeepBond', 'runeUninvitedGuests', 'runeDoubleTap',
  'runeHighKing', // High King (owner 2026-11-29): Shop-only
  'runeGriffsNest', // Griff's Nest (Cascades Beasts, owner 2026-11-29): combat
  // Wizened Gems (Set 2 + 3 Basic, owner design 2026-11-23): both phases
  'runeWizenedGems',
  // Set 2 runes, owner design 2026-12-10 (Mama Drake Shop-only; the rest both phases)
  'runeEarthquaking', 'runeWalkThePlank', 'runeGoodBoy', 'runeMamaDrake', 'runeSharpenedMugs', 'runeSymphony',
  // Season 1 runes (set 6, owner planner 2026-12-21)
  'runeInsatiability', 'runeGrevlinInc', 'runeDiscoverability', 'runeAggressive', 'runeHornedUp', 'runeArmoredHide', 'runeFated', 'runeSmartRefreshes']);

// The reward palette — a discriminated union kept in lockstep with the `QuestReward` type in @game/core.
export const QuestRewardSchema: z.ZodType = z.lazy(() => z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('buffBoard'), attack: z.number().int().nonnegative(), health: z.number().int().nonnegative() }).strict(),
  z.object({
    kind: z.literal('grant'),
    eachRunTribe: z.boolean().optional(),
    randomTribe: TribeSchema.optional(),
    randomCount: z.number().int().positive().optional(),
    randomSpell: z.number().int().positive().optional(),
    randomAle: z.number().int().positive().optional(),
    randomRuby: z.number().int().positive().optional(),
    randomFilter: z.enum(['shout', 'endOfTurn', 'echo', 'rally', 'attachment']).optional(),
    randomFilterCount: z.number().int().positive().optional(),
    randomFilterExactTier: z.boolean().optional(),
    randomTier: z.number().int().min(1).max(6).optional(),
    cards: z.array(z.string().min(1)).optional(),
    grantGolden: z.array(z.string().min(1)).optional(),
    noTripleReward: z.boolean().optional(),
    grantKeywords: z.array(KeywordSchema).optional(),
    repeatInTurns: z.number().int().positive().optional(),
  }).strict(),
  z.object({ kind: z.literal('shoutDouble'), count: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('tribeAura'), tribe: TribeSchema, attack: z.number().int().nonnegative(), health: z.number().int().nonnegative() }).strict(),
  z.object({
    kind: z.literal('scalingTribeAura'),
    tribe: TribeSchema,
    attack: z.number().int().nonnegative(),
    health: z.number().int().nonnegative(),
    per: z.number().int().positive(),
    event: QuestObjectiveEventSchema,
    stepAttack: z.number().int().nonnegative(),
    stepHealth: z.number().int().nonnegative(),
  }).strict(),
  z.object({ kind: z.literal('recurringGrant'), cards: z.array(z.string().min(1)).min(1), everyTurns: z.number().int().positive().optional() }).strict(),
  // Hero quest rewards (Fi / Coran, 2026-08-21).
  z.object({ kind: z.literal('grantRune'), rarity: z.enum(['basic', 'epic']) }).strict(),
  // DUOS-ONLY RUNES (owner design 2026-10-30, R-DUOS-RUNES-01): arm a Duos rune engine (`sim/duosRunes.ts`).
  z.object({
    kind: z.literal('duosRune'),
    rune: z.enum(['spellTheory', 'teammateSynergy', 'salesman', 'shoutfulBounty', 'echoingResults', 'playingCatch',
      'handMeDowns', 'buddySystem', 'gildPact', 'pepTalk']),
    per: z.number().int().positive().optional(),
    cap: z.number().int().positive().optional(),
    uses: z.number().int().positive().optional(),
  }).strict(),
  z.object({ kind: z.literal('freeFirstBuy') }).strict(),
  z.object({ kind: z.literal('tier7Access') }).strict(),
  z.object({ kind: z.literal('gildCopies'), copies: z.number().int().min(2).max(3) }).strict(),
  z.object({ kind: z.literal('upgradeShopTier'), by: z.number().int().positive() }).strict(),
  // 2026-08-19 owner rune batch.
  z.object({ kind: z.literal('runeTribeDrip'), tribe: TribeSchema, count: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeSpellDouble'), spellId: z.string().min(1) }).strict(),
  z.object({ kind: z.literal('runeGlider'), attack: z.number().int(), health: z.number().int() }).strict(),
  z.object({ kind: z.literal('runePendant'), maxTier: z.number().int().min(1).max(7) }).strict(),
  z.object({ kind: z.literal('runeWarDrum'), extra: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeBaller'), step: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeEmbers') }).strict(),
  z.object({ kind: z.literal('runeRefreshments') }).strict(),
  z.object({ kind: z.literal('runeWishbone') }).strict(),
  z.object({ kind: z.literal('runeMight') }).strict(),
  z.object({ kind: z.literal('runeHeldStrength') }).strict(),
  z.object({ kind: z.literal('runeChipperSticker') }).strict(),
  // 2026-08-20 owner rune batch.
  z.object({ kind: z.literal('runeSpellEcho'), uses: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeDraconicCuriosity') }).strict(),
  z.object({ kind: z.literal('runeSeasonedLedger'), attack: z.number().int().nonnegative(), health: z.number().int().nonnegative(), per: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeEchoedArrival'), per: z.number().int().positive(), firstEachTurn: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal('runeSharedSpoils') }).strict(),
  z.object({ kind: z.literal('runeHeavyPayroll'), attack: z.number().int(), health: z.number().int() }).strict(),
  z.object({ kind: z.literal('impAura'), attack: z.number().int().nonnegative(), health: z.number().int().nonnegative() }).strict(),
  z.object({ kind: z.literal('beastPlayBuff'), attack: z.number().int().positive(), health: z.number().int().positive(), step: z.number().int().nonnegative(), per: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('combatFlag'), flag: QuestCombatFlagSchema, amount: z.number().int().nonnegative().optional(), season1: z.boolean().optional() }).strict(),
z.object({ kind: z.literal('tribeRallySlaughterExtra'), tribe: TribeSchema }).strict(),
z.object({ kind: z.literal('aleExtraCasts'), amount: z.number().int().positive().optional() }).strict(),
z.object({ kind: z.literal('questGoldTribeBuff'), tribe: TribeSchema, per: z.number().int().positive(), attack: z.number().int(), health: z.number().int() }).strict(),
z.object({ kind: z.literal('rubyStatGain'), attack: z.number().int(), health: z.number().int() }).strict(),
z.object({ kind: z.literal('rubyExtraCasts'), amount: z.number().int().positive(), scope: z.enum(['always', 'firstEachTurn']), firstN: z.number().int().positive().optional() }).strict(),
z.object({ kind: z.literal('shopBuff'), attack: z.number().int(), health: z.number().int() }).strict(),
z.object({ kind: z.literal('shopBuffPerShouts'), per: z.number().int().positive(), attack: z.number().int(), health: z.number().int() }).strict(),
z.object({ kind: z.literal('shopBuffOnRefresh'), attack: z.number().int(), health: z.number().int(), step: z.number().int(), per: z.number().int().positive() }).strict(),
z.object({ kind: z.literal('shopAuraGrowing'), attack: z.number().int(), health: z.number().int(), step: z.number().int(), per: z.number().int().positive() }).strict(),
z.object({ kind: z.literal('spellCost'), cost: z.number().int().positive() }).strict(),
z.object({ kind: z.literal('runeCoffers') }).strict(),
z.object({ kind: z.literal('runeEnchantment') }).strict(),
z.object({ kind: z.literal('runeCrown'), per: z.number().int().positive(), attack: z.number().int(), health: z.number().int() }).strict(),
z.object({ kind: z.literal('runeLapidary') }).strict(),
z.object({ kind: z.literal('runeLastingCadence') }).strict(),
z.object({ kind: z.literal('runeCombatProwess') }).strict(),
z.object({ kind: z.literal('runeDeep'), tier: z.number().int().min(1).max(7), every: z.number().int().positive().optional() }).strict(),
z.object({ kind: z.literal('runeGuidingCandle'), count: z.number().int().positive(), tier: z.number().int().min(1).max(7) }).strict(),
z.object({ kind: z.literal('runeMuster') }).strict(),
z.object({ kind: z.literal('runeFoundry'), per: z.number().int().positive() }).strict(),
z.object({ kind: z.literal('runeVoicekeeper'), per: z.number().int().positive(), tribe: TribeSchema }).strict(), // Rune of the Voicekeeper (2026-10-07)
z.object({ kind: z.literal('runeEquip'), equipmentId: z.string().min(1) }).strict(), // rune-owned Equipment (2026-10-07)
z.object({ kind: z.literal('runeCorruptedTome') }).strict(),
z.object({ kind: z.literal('runeGroveweaver') }).strict(),
z.object({ kind: z.literal('runeSharedPour') }).strict(),
z.object({ kind: z.literal('runeAftermarket') }).strict(),
  z.object({ kind: z.literal('runeSpellhide') }).strict(),
  z.object({ kind: z.literal('runeLastWord') }).strict(),
  z.object({ kind: z.literal('runeRunicHoard'), attack: z.number().int().optional(), health: z.number().int().optional() }).strict(),
  z.object({ kind: z.literal('runeBanquetHall') }).strict(),
  z.object({ kind: z.literal('runeFiveBanners'), health: z.number().int().positive().optional() }).strict(),
  z.object({ kind: z.literal('runeLassoing') }).strict(),
  z.object({ kind: z.literal('runeCrucibleChoir') }).strict(),
  z.object({ kind: z.literal('runeEldersVoice') }).strict(),
  z.object({ kind: z.literal('runeFullMeasure') }).strict(),
  z.object({ kind: z.literal('runeMountainTrade') }).strict(),
  z.object({ kind: z.literal('runeOpenAppetite') }).strict(),
  z.object({ kind: z.literal('runeBroodmaster') }).strict(),
  // ── Set 3 batch 2 (2026-09-16), tranche C ──
  z.object({ kind: z.literal('runeAmplification') }).strict(),
  z.object({ kind: z.literal('runeGrandWorkshop') }).strict(),
  z.object({ kind: z.literal('runeRedGiant') }).strict(),
  z.object({ kind: z.literal('runeSoulScript') }).strict(),
  z.object({ kind: z.literal('cardTribes'), cardId: z.string().min(1), tribes: z.array(TribeSchema).min(1) }).strict(), // Rune of Drakko
  z.object({ kind: z.literal('runeGambleBoth') }).strict(),
  // ── Set 3 batch 2 (2026-09-16) — tranche A ──
  z.object({ kind: z.literal('runeChosenVessel'), attack: z.number().int(), health: z.number().int() }).strict(),
  z.object({ kind: z.literal('runeDeepCurrents'), count: z.number().int().positive(), attack: z.number().int(), health: z.number().int() }).strict(),
  z.object({ kind: z.literal('runeRevelerDrip'), count: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeRevelerExtra'), attack: z.number().int(), health: z.number().int() }).strict(),
  z.object({ kind: z.literal('runeGrowingChorus'), attack: z.number().int(), health: z.number().int(), improve: z.number().int().nonnegative() }).strict(),
  z.object({ kind: z.literal('runeChartedSkies'), at: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeStarCrashBonus'), attack: z.number().int(), health: z.number().int() }).strict(),
  z.object({ kind: z.literal('runeFestivalWages') }).strict(),
  z.object({ kind: z.literal('runeMeteorShower') }).strict(),
  z.object({ kind: z.literal('runeAstralRefrain'), at: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeAstralDraft') }).strict(),
  z.object({ kind: z.literal('runeDreamMirror') }).strict(),
  z.object({ kind: z.literal('runeWakingDreams'), attack: z.number().int(), health: z.number().int() }).strict(),
  z.object({ kind: z.literal('runeSharedRevelry') }).strict(),
  z.object({ kind: z.literal('runeProcessionPlay'), count: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeFestivalCircuit'), count: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeSecondLife') }).strict(),
  z.object({ kind: z.literal('runeSharedReflection') }).strict(),
  z.object({ kind: z.literal('runeUnbrokenVein') }).strict(),
  z.object({ kind: z.literal('runeLivingGrowth') }).strict(),
z.object({ kind: z.literal('runeConduit') }).strict(),
z.object({ kind: z.literal('runeVault') }).strict(),
z.object({ kind: z.literal('runeAltar'), goldPer: z.number().int().positive() }).strict(),
z.object({ kind: z.literal('runeLorekeeping') }).strict(),
z.object({ kind: z.literal('runeThrift') }).strict(),
z.object({ kind: z.literal('runeFlagship') }).strict(),
z.object({ kind: z.literal('runeBrew') }).strict(),
z.object({ kind: z.literal('runeEvolution'), tier: z.number().int().min(1).max(7) }).strict(),
z.object({ kind: z.literal('runeTranscription'), count: z.number().int().positive() }).strict(),
z.object({ kind: z.literal('runeTreasureMap'), turns: z.number().int().positive(), gold: z.number().int().positive() }).strict(),
z.object({ kind: z.literal('runeGoldenSplinter'), at: z.number().int().positive(), tier: z.number().int().min(1).max(7) }).strict(),
z.object({ kind: z.literal('endlessVerse'), per: z.number().int().positive() }).strict(),
z.object({ kind: z.literal('runeThreshold'), meter: z.enum(['gold', 'spellCast', 'anySpell', 'spellCastNonAle', 'castRuby', 'cardsBought', 'cardsPlayed', 'playDragon', 'shout', 'consume', 'playSpirit', 'playBeast', 'whisperFromHand', 'shopSpellFromHand', 'refresh', 'sell']), per: z.number().int().positive(),
  discoverSpell: z.number().int().positive().optional(), // Set 3 Dragon runes (2026-10-21): Rune of the Secret Exchange
  grantSpell: z.number().int().positive().optional(), grantAle: z.number().int().positive().optional(), grantRuby: z.number().int().positive().optional(),
  grantRandomWhisper: z.number().int().positive().optional(), // Rune of Loose Tongues (Set 3 Dragon runes, 2026-10-21)
  armAleRepeat: z.boolean().optional(), // Last Call (Set 3 Dwarf rune, 2026-10-23): arm the next Ale cast from hand to cast twice
  grantCards: z.array(z.string().min(1)).min(1).optional(),
  exceptShoutsFrom: z.array(z.string().min(1)).min(1).optional(), // Rune of the Whelps (2026-12-11): a `shout` meter ignores these cards' Shouts
  castStatSpell: z.number().int().positive().optional(),
  buff: z.object({ target: z.enum(['imps', 'shop', 'shopRightmost', 'shopTurn', 'spells', 'tribe', 'tribeBoard', 'hand']), tribe: TribeSchema.optional(), attack: z.number().int(), health: z.number().int(), step: z.object({ attack: z.number().int(), health: z.number().int() }).strict().optional() }).strict().optional(),
  rubyAll: z.boolean().optional(),
  replaceShopWith: z.string().min(1).optional(), // Golden Monkey (Set 2 rune, 2026-11-13): swap a random Shop minion for this card
  demonConsumeShop: z.number().int().positive().optional(), // Gold for Grub (Set 2 rune, 2026-11-13): a random friendly Demon eats a random Shop minion
  grantGoldNextTurn: z.number().int().positive().optional(),
  resetEachTurn: z.boolean().optional(),
  grantGold: z.number().int().positive().optional(),
  improveRuby: z.object({ attack: z.number().int(), health: z.number().int() }).strict().optional(),
  grantOneOf: z.array(z.string().min(1)).min(1).optional(),
  grantRandomTribe: TribeSchema.optional(),
  castCards: z.array(z.string().min(1)).min(1).optional(),
  grantRandomRuby: z.number().int().positive().optional(), // Set 3 design pass: Rune of Minted Gems
  oncePerTurn: z.boolean().optional(), once: z.boolean().optional() }).strict(),
z.object({ kind: z.literal('runeBrokerage') }).strict(),
z.object({ kind: z.literal('runeSharedTable'), attack: z.number().int(), health: z.number().int() }).strict(),
z.object({ kind: z.literal('runeRedirection') }).strict(),
z.object({ kind: z.literal('runeDistillation') }).strict(),
z.object({ kind: z.literal('runeLiquidation') }).strict(),
z.object({ kind: z.literal('runeFacetwright') }).strict(),
z.object({ kind: z.literal('runeDuplication') }).strict(),
z.object({ kind: z.literal('runeProfitSharing'), tribe: TribeSchema, attack: z.number().int(), health: z.number().int() }).strict(),
z.object({ kind: z.literal('runeWhiteWolf') }).strict(),
z.object({ kind: z.literal('runeSpellstone') }).strict(),
z.object({ kind: z.literal('runeSellRubies'), count: z.number().int().positive() }).strict(),
z.object({ kind: z.literal('runeOpenMarket'), attack: z.number().int(), health: z.number().int() }).strict(),
z.object({ kind: z.literal('motherlode'), count: z.number().int().positive(), tribe: TribeSchema.optional() }).strict(),
z.object({ kind: z.literal('consumeDoubleFirstEachTurn') }).strict(),
  z.object({ kind: z.literal('shoutRepeat'), scope: z.enum(['always', 'firstEachRound']) }).strict(),
  z.object({ kind: z.literal('endOfTurnRepeat') }).strict(),
  z.object({ kind: z.literal('recurringEndOfTurn'), turns: z.number().int().positive().optional(), effect: z.enum(['triggerLeftmostShout', 'grantRandomShout', 'grantRandomAttachments', 'buffMechsPerAttachment', 'runeSpending', 'runeAction', 'triggerLeftmostEcho', 'weldMoneyBotsEdgeMechs', 'undeadPlayedAtk', 'attachClingDrones', 'recastFirstSpell', 'grantAles', 'grantAles3', 'quickStudy', 'copyFirstSpell', 'grantRuby', 'grantRuby2', 'demonEatsRightmostShop', 'grantFacetwright', 'lassoing', 'runeAncestralRoar', 'runePiggyBank']) }).strict(),
  z.object({ kind: z.literal('gainGold'), amount: z.number().int().positive(), immediate: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal('echoRepeat'), scope: z.enum(['always', 'firstEachCombat']) }).strict(),
  z.object({ kind: z.literal('boneThrone'), every: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('rallyRepeat'), scope: z.enum(['always', 'firstEachCombat']) }).strict(),
  z.object({ kind: z.literal('fodderReward'), fodder: z.number().int().nonnegative().optional(), attack: z.number().int().nonnegative().optional(), health: z.number().int().nonnegative().optional() }).strict(),
  z.object({ kind: z.literal('gainMaxGold'), amount: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('discover'), tier: z.number().int().min(1).max(7).optional(), filter: z.enum(['battlecry', 'deathrattle', 'quest']).optional(), grantKeywords: z.array(KeywordSchema).optional() }).strict(),
  z.object({ kind: z.literal('discoverGreaterQuest') }).strict(),
  z.object({ kind: z.literal('dupeFirstBuy') }).strict(),
  z.object({ kind: z.literal('spellRepeat'), scope: z.enum(['always', 'firstEachTurn']) }).strict(),
  z.object({ kind: z.literal('minionCost'), cost: z.number().int().nonnegative() }).strict(),
  z.object({ kind: z.literal('slaughterRepeat'), scope: z.enum(['firstEachCombat']) }).strict(),
  z.object({ kind: z.literal('shoutEdgeBuff'), attack: z.number().int(), health: z.number().int(), tribe: TribeSchema.optional() }).strict(),
  z.object({ kind: z.literal('goldFodder'), per: z.number().int().positive(), attack: z.number().int(), health: z.number().int() }).strict(),
  z.object({ kind: z.literal('attachmentDeal'), cost: z.number().int().nonnegative() }).strict(),
  z.object({ kind: z.literal('friedCircuits'), stepAttack: z.number().int().positive(), stepHealth: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('undeadSpellAura'), attack: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('baneDemonAura'), attack: z.number().int().positive(), health: z.number().int().positive() }).strict(),
  // Runeforge rune rewards.
  z.object({ kind: z.literal('runeSpellDrip'), per: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeStructure') }).strict(),
  z.object({ kind: z.literal('runeConsume'), attack: z.number().int(), health: z.number().int() }).strict(),
  z.object({ kind: z.literal('goldPouchValue'), value: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeSummoning') }).strict(),
  z.object({ kind: z.literal('runeKindling') }).strict(),
  z.object({ kind: z.literal('runeScales') }).strict(),
  z.object({ kind: z.literal('runeLongShift') }).strict(),
  z.object({ kind: z.literal('runeRubyDrip') }).strict(),
  z.object({ kind: z.literal('runeHappyBirthday'), every: z.number().int().positive().optional() }).strict(), // every: 3 since 2026-10-10
  z.object({ kind: z.literal('runeMerryChristmas'), every: z.number().int().positive().optional() }).strict(), // every: 2 since 2026-10-10
  z.object({ kind: z.literal('runeBartering') }).strict(),
  z.object({ kind: z.literal('runeTwinGilding') }).strict(),
  z.object({ kind: z.literal('runeDenMother') }).strict(),
  z.object({ kind: z.literal('runeDisplayCase') }).strict(),
  z.object({ kind: z.literal('runeBlart') }).strict(),
  z.object({ kind: z.literal('runeVaultkeeper') }).strict(),
  z.object({ kind: z.literal('runeSellersMarket'), attack: z.number().int().nonnegative().optional(), health: z.number().int().nonnegative().optional() }).strict(),
  z.object({ kind: z.literal('runeButcherBoard') }).strict(),
  z.object({ kind: z.literal('runeFreshPages') }).strict(),
  z.object({ kind: z.literal('runeStrangeCaravan'), endOfTurn: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal('runeWindowShopping') }).strict(),
  z.object({ kind: z.literal('runeOpenEnrollment') }).strict(),
  z.object({ kind: z.literal('runeShopkeep') }).strict(),
  z.object({ kind: z.literal('runeTradeIn'), sells: z.number().int().positive().optional() }).strict(),
  z.object({ kind: z.literal('runeRestocking') }).strict(),
  z.object({ kind: z.literal('runeCollector') }).strict(),
  z.object({ kind: z.literal('runeBargainBin') }).strict(),
  z.object({ kind: z.literal('runeScale'), count: z.number().int().positive(), attack: z.number().int(), health: z.number().int(), per: z.number().int().positive().optional() }).strict(),
  z.object({ kind: z.literal('runeCopies') }).strict(),
  z.object({ kind: z.literal('runeTempering') }).strict(),
  z.object({ kind: z.literal('runeReplication') }).strict(),
  z.object({ kind: z.literal('runeRefrain') }).strict(),
  z.object({ kind: z.literal('runeTransfusion') }).strict(),
  z.object({ kind: z.literal('runeEndlessAppetite') }).strict(),
  z.object({ kind: z.literal('runeConductor') }).strict(),
  z.object({ kind: z.literal('runeMatriarch') }).strict(),
  z.object({ kind: z.literal('runeContraband') }).strict(),
  z.object({ kind: z.literal('runeCadence') }).strict(),
  z.object({ kind: z.literal('runeGemscript') }).strict(),
  z.object({ kind: z.literal('mintRubies'), count: z.number().int().positive(), attack: z.number().int(), health: z.number().int() }).strict(),
  z.object({ kind: z.literal('runeSecondPath') }).strict(),
  z.object({ kind: z.literal('runeChampion') }).strict(),
  z.object({ kind: z.literal('runeSummit') }).strict(),
  z.object({ kind: z.literal('runeMastery') }).strict(),
  z.object({ kind: z.literal('runeEmpowerment') }).strict(),
  // ── Set 3 batch 2 (2026-09-16) — tranche B ──
  z.object({ kind: z.literal('runeFirstLight') }).strict(),
  z.object({ kind: z.literal('runeAccretion') }).strict(),
  z.object({ kind: z.literal('runeEventide') }).strict(),
  z.object({ kind: z.literal('runeEfficientTooling'), less: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeQuickRelease') }).strict(),
  z.object({ kind: z.literal('runeResonantArms'), per: z.number().int().positive(), attack: z.number().int().nonnegative(), health: z.number().int().nonnegative() }).strict(),
  z.object({ kind: z.literal('runeLastRites') }).strict(),
  z.object({ kind: z.literal('runeCrowdedCrypt'), attack: z.number().int().nonnegative(), health: z.number().int().nonnegative(), times: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeOpenConstellation') }).strict(),
  z.object({ kind: z.literal('runeSupernova') }).strict(),
  z.object({ kind: z.literal('runeStolenConstellations') }).strict(),
  z.object({ kind: z.literal('runeSpellweaving'), count: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeOvercharge') }).strict(),
  z.object({ kind: z.literal('runeDismantling') }).strict(),
  z.object({ kind: z.literal('runeCounterrotation'), count: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeEmptyHands') }).strict(),
  z.object({ kind: z.literal('runeLastTool') }).strict(),
  z.object({ kind: z.literal('runeEndlessMarch') }).strict(),
  z.object({ kind: z.literal('runeGraveOrbit'), attack: z.number().int().nonnegative(), health: z.number().int().nonnegative() }).strict(),
  // Set 3 rune batch 3 (2026-09-25)
  z.object({ kind: z.literal('runeGemmedDecisions') }).strict(),
  z.object({ kind: z.literal('runeRedStorm') }).strict(),
  z.object({ kind: z.literal('runeChoices') }).strict(),
  z.object({ kind: z.literal('runeStormingVeins'), extra: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('runeSoldChoices') }).strict(),
  z.object({ kind: z.literal('openEpicRuneforge') }).strict(),
  z.object({ kind: z.literal('scheduleRuneforge'), forge: z.enum(['basic', 'epic']), onWave: z.number().int().positive().optional(), gold: z.number().int().nonnegative().optional() }).strict(),
  z.object({ kind: z.literal('multi'), rewards: z.array(QuestRewardSchema).min(1) }).strict(),
]));

/** Rune definition schema — same reward palette as quests, plus a Gold cost + display text. `epic` /
 *  `requiresDoublePower` mark Epic-forge runes and their hero-power eligibility gate. */
export const RuneDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  // Non-negative, not positive: a FREE rune is a real design point (Rune of the Tip Jar, 2026-08-19 — 0 Gold
  // for 4 Gold and +4 max). The Runeforge already handles a 0 cost; only this bound said otherwise.
  cost: z.number().int().nonnegative(),
  text: z.string().min(1),
  reward: QuestRewardSchema,
  epic: z.boolean().optional(),
  sets: z.array(z.enum(['set1', 'set2', 'set3', 'set4', 'set5', 'set6', 'set7', 'set8', 'set9'])).readonly().optional(), // set3 joined 2026-09-14 (the Set 3 rune roster handoff)
  requiresDoublePower: z.boolean().optional(),
  previewCards: z.array(z.string().min(1)).optional(),
  tribes: z.array(TribeSchema).readonly().optional(),
  synergy: z.array(z.string().min(1)).readonly().optional(), // explicit forge-synergy tags (Rune of Drakko, 2026-10-03)
  duos: z.boolean().optional(), // DUOS-ONLY rune: offered only by a Duos run's forge (R-DUOS-RUNES-01)
  armorOnPick: z.number().int().positive().optional(), // Armor gained once per copy taken (R-RUNE-PICK-ARMOR-01)
}).strict();

export const QuestDefSchema = z.object({
  sets: z.array(z.enum(['set1', 'set2', 'set3', 'set4', 'set5', 'set6', 'set7', 'set8', 'set9'])).readonly().optional(),
  id: z.string().min(1),
  name: z.string().min(1),
  tribe: TribeSchema,
  tier: QuestTierSchema,
  objective: z.object({
    event: QuestObjectiveEventSchema,
    count: z.number().int().positive(),
    tribe: TribeSchema.optional(),
    filter: z.literal('shout').optional(),
    parts: z.array(z.object({
      event: QuestObjectiveEventSchema,
      count: z.number().int().positive(),
      tribe: TribeSchema.optional(),
    }).strict()).min(2).optional(),
  }).strict(),
  reward: QuestRewardSchema,
  wave: z.union([z.literal(5), z.literal(11)]).optional(),
  repeatable: z.boolean().optional(),
  heroQuest: z.string().min(1).optional(),
  variantGroup: z.string().min(1).optional(),
}).strict();

/** QUEST, THE MINION KEYWORD (2026-11-25): `CardDef.quest`. Mirrors `MinionQuestDef` in core/types.ts exactly;
 *  nothing to do with the run-level quest schema above. Strict, so a typo in a goal or reward fails `npm test`. */
const questCount = z.number().int().positive();
export const MinionQuestGoalSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('play'), count: questCount, tribe: TribeSchema.optional(), ownType: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal('summonCombat'), count: questCount, tribe: TribeSchema.optional() }).strict(),
  z.object({ kind: z.literal('summon'), count: questCount, tribe: TribeSchema.optional() }).strict(),
  z.object({ kind: z.literal('sell'), count: questCount, tribe: TribeSchema.optional() }).strict(),
  z.object({ kind: z.enum(['rally', 'consume', 'damageDealt', 'shout', 'spellCombat', 'goldSpent', 'buffed', 'rubies', 'rubyOnSelf', 'turns', 'equipment', 'gainCard', 'cast', 'refresh', 'attack', 'friendDeath', 'playTypes', 'haveAttack', 'buyInTurn', 'playGilded', 'shopTier', 'buyMinion', 'playShout', 'playEcho', 'echo', 'enemyDeath', 'unspent', 'fullBoard', 'haveHealth', 'teamAttack', 'sameType']), count: questCount }).strict(),
  z.object({ kind: z.literal('playEither'), count: questCount, tribes: z.tuple([TribeSchema, TribeSchema]) }).strict(),
  z.object({ kind: z.literal('playTier'), count: questCount, minTier: z.number().int().min(1).max(7) }).strict(),
]);
export const MinionQuestRewardSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('card'), cardId: z.string(), count: questCount.optional() }).strict(),
  z.object({ kind: z.literal('discover'), tier: z.number().int().min(1).max(7).optional(), minTier: z.number().int().min(1).max(7).optional(), aboveShopTier: z.number().int().min(1).max(6).optional(), tribe: TribeSchema.optional(), count: questCount.optional(), withSpell: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal('evolve'), into: z.string() }).strict(),
  z.object({ kind: z.literal('shopBuff'), attack: z.number().int().nonnegative(), health: z.number().int().nonnegative() }).strict(),
  z.object({ kind: z.literal('maxGold'), amount: questCount }).strict(),
  z.object({ kind: z.literal('gold'), amount: questCount }).strict(), // Pip
  z.object({ kind: z.literal('discoverSpell') }).strict(), // Pip
  z.object({ kind: z.literal('boardBuffImprove'), attack: z.number().int().nonnegative(), health: z.number().int().nonnegative(), improve: z.number().int().nonnegative() }).strict(),
  z.object({ kind: z.literal('tripleReward'), count: questCount.optional() }).strict(),
  z.object({ kind: z.literal('randomMinion'), filter: z.literal('shout'), count: questCount.optional() }).strict(),
  z.object({ kind: z.literal('summon'), cardId: z.string(), count: questCount.optional() }).strict(), // Chelsea Grin (Season 1)
]);
export const MinionQuestSchema = z.object({ goal: MinionQuestGoalSchema, reward: MinionQuestRewardSchema, countsWhenDead: z.literal(true).optional() }).strict();
