import { ROSSLER_CHARMING, ROSSLER_CHARMING_FLAG, ROSSLER_HANDSOME, ROSSLER_HANDSOME_FLAG, rosslerActiveFace, rosslerFaceOf, rosslerOfferDue, rosslerOfferIds } from './rossler'; // Rossler's turn-4 Choose One + faces
import { isEchoEffect, extraTriggerContributors, chronosOfFire } from '@game/core'; // what counts as an Echo (R-ECHO-WATCHER-01)
import { PREPARATION_LOCK_TURNS, RUNESMITH_FORGE_WAVE, SUMMIT_TURNS } from './turnCountdown'; // the badge reads the same numbers (R-TEXT-TURN-PIPS-01)
import { type PresentationCollector, type ConsequenceDraft, beatIdentity, inRunTribes, socTwilightExtraFires, COMBATATIVE_RUBIES_ATTACKS, BODY_COUNTING_DEATHS, ALE_IDS, combatSide, makeCollector, makeRng, simulate, handGrantUid, type BoardMinion, type CardDef, type EffectDef, type CombatConfig, type CombatResult, type CombatSideState, type Keyword, type PendingCombatQuest, type PresentationBatch, type QuestCombatMods, type QuestDef, type QuestObjective, type QuestObjectiveEvent, type RuneDef, type Tribe, TRIBES } from '@game/core';
import { ROYAL_TREASURY_PER } from '@game/core'; // Set 2 Epic tribal runes (2026-11-12)
import { rubyOnSelfExtraCasts } from '@game/core'; // Danny: his extra casts are counted too (R-RUBY-EXTRA-CAST-COUNTS-01)
import { UNDEAD_AURA_ROW } from './recruit';
import { canBeGilded, enchantMul } from '@game/core'; // the one Gild guard (`noGild`)
import { canCopy, spellRefusesTarget } from '@game/core'; // Second Draft never takes Recaller (owner 2026-12-06)
import { helpfulRefresh, helpfulRefreshApplies } from './helpfulRefresh';
import { pocketCharges, pocketDeaths, spendPocketCharge } from './pocketCharge'; // Merrin's charges (2026-12-29)
import { grevlinIncOnAcquire, tradeInOnSale } from './season1Runes'; // Season 1 runes (2026-12-21)
import { ancientAvengeReset, ancientGorrFirstFree, ancientSecondHandDue, ancientSecondHandSources, ancientSecondHandIsExact, ancientSecondHandExactCopy, ancientOnDiscoverAny, ancientOnBuy, ancientRobinBondsPrice, ancientSpendRobinBonds, ancientCopyChargeReady, ancientSpendCopyCharge, ancientOnCopyMachine, ancientXeroxBondTripled, ancientCombatMods, ancientAfterPowerGild, ancientOfferOpen, ancientLeadsRuneforge, ancientPowerTargetsGilded, ancientReplacesPowerGild, ancientsCombatTick, ancientsRefreshTick, ancientsSetMeter, pickAncient, ancientPulseExtraThenDestroy, ancientPulseDiscovers, ancientPulsePassive, ancientAfterPulse, ancientAegisDestroys, ancientAegisRecipient, ancientAegisDestroyAndGive, ancientAegisResilient, ancientAfterCombat, ancientBondsReact, ancientStartOfTurn, ancientEmpowerPassive, ancientOnEmpowerPick, ancientOnSpellbook, ancientClearancePassive, ancientClearanceStacks, ancientSpendClearanceStack, ancientClearanceRefresh, ancientMarkClearanceOffer, ancientAfterClearance, ancientOnClearanceBuy, ancientTimePrice, ancientNoteMinionBuy, ancientAfterRefresh, ancientTradesBuy, ancientTradesNewShop, ancientRallyGoldGraft, ancientUpgradeSurchargeOff, FRUGAL_UPGRADE_SURCHARGE, ancientReclaimInShop, ancientShopReclaim, ancientAfterReclaimMark, ancientTradesRefreshFree, ancientTradesSpendFreeRefresh } from './ancients';
import { ancientSotSource } from './ancients'; // Ancient trigger procs (R-FX-ANCIENT-PROC-01)
import { ancientInvestmentPassive, ancientInvestmentTime, ancientRunInvestmentTime, ancientInvestmentDiscovers, ancientRunInvestmentGenesis, ancientOnTripleReward, ancientOnDiscoverPick } from './ancients'; // Braum
import { ancientSyncEchoEnchants, ancientEnchantedPrice, ancientEnchantedSpellCut, ancientOnEnchantedBuy } from './ancients'; // Ayse
import { ancientGreatPresenceSpec, ancientAfterGreatPresence, ancientDiscoverPicksAgain, ancientReopenDiscover, ancientGiftAdjacent, ancientPocketMagicDiscovers, ancientAfterPocketMagic, ancientUnitedFrontAtEot, ancientTierPrice, ancientSyncVanguard, ancientVanguardActivate, ancientSyncPower, ancientOnEffectRefresh } from './ancients'; // the 2026-11-10 batch B
import { ancientSwapBuyBackPrice, ancientSwapCharges, ancientSpendSwapCharge, ancientBeforeSwap, ancientAfterSwap } from './ancients'; // Darah
import { ancientAfterGoldspring, ancientOnSpendGold } from './ancients'; // Nadja
import { ancientGildedPlayExtraRewards, ancientNoteHandSpellCast, ancientNoteTargetedCast, ancientOnTripleRewardOpen } from './ancients'; // ancient pass 2: Membrance / Hunch / Keshi
import { ancientAllInPassive, ancientAfterAllIn, ancientDiceRollsTwo, ancientAfterDice, ancientLockedFirstDiscount, ancientContrabandPool, ancientOnContraband, ancientOnBananaBuy, ancientTribeFirstFree, ancientFirstRefreshTribe, ancientCoinNeed, ancientCoinBuyCount } from './ancients'; // the 2026-11-10 batch A: Rascal / Gambler / Pete / Flint / Juggler
import { ancientAfterBuyout, ancientBuyoutRefresh, runExhibition } from './ancients'; // Harlan, Odelle
import { takeOfferToHand } from './recruit';
import { ancientRubyAdjacent, ancientRubyWealthGets, ancientTamerSpec } from './ancients'; // Fibbsy, Tiff
import { ancientMarkSoulkeeperDiscover, ancientAfterDiscoverTaken, ancientOnCardsGained, ancientTripleTwin, ancientNoteTriple, ancientOnMemoryOffers, ancientFourPeatPassive, ancientMimicManual, lastCombatDeaths } from './ancients'; // Underdweller, Membrance, Mimic
import { ancientOnGoldSpent, ancientOnCardPlayed } from './ancients'; // Brackus
import { buildDiscoverPick } from './discoverPick'; // the one Discover pick body (shared with the offer preview)
import { ancientCrownDueNow, ancientCrownBuyTimes, ancientMidasTripleToo, ancientTierDiscount, ancientSetlistPrice, ancientTripleRewardTag, ancientOnDiscoverTaken, ancientArchiveNeed, ancientOnArchive, ancientArchiveDiscovers, ancientMarkArchiveDiscover, ancientGildedEchoGraft } from './ancients'; // Midas / Keshi / Quillen / Disco Dan
import { ancientCommissionSecond, ancientStartSecondCommission, ancientTakeDueSecondCommission, ancientSyncPass1 } from './ancients'; // ancient pass 1
import { procAncient as procAncientG2 } from './ancients'; // ancient trigger procs, group 2 (R-FX-ANCIENT-PROC-01)
import { ancientCommissionDueNow, ancientCommissionReps, ancientAfterCommission, commissionDelayOf, ancientDrumlineNeed, ancientDrumlineComplete, ancientShoutDiscount, ancientFlashCopies, ancientTripleRewardTwice, DRAKKO_CARD_ID } from './ancients'; // the 2026-10-09 batch
import { runSpells } from './spellPool';
import { currentCollector, withActiveCollector } from './activeCollector';
import { surfaceKeyForRune, surfaceKeyForQuest, CARD_INDEX, EPIC_RUNES, GIFT_IDS, QUEST_INDEX, RUNE_INDEX, RUNES, runeSynergies, type SynergyTag } from '@game/content';
import { seatCombatSide, sideFromSnapshot } from './boardSide';
import { poolOf, randomTierCeiling, setIdOf } from './cardPool';
import { ACE_DISCOUNT_MAX_TIER, ACE_TIER_DISCOUNT, CONFIG, INDY_GILD_RECHARGE_GOLD, KESHI_CROWN_THRESHOLD, maxTierFor, hasTier7Access } from './config';
import { lobbyOpponentBoard, settleRunLobbyRound, playerEliminated, practicePlayerPlacement } from './lobby/runLobby';
import { settleVitals } from './settleVitals';
import { botDamageMultFor } from './lobby/practiceBots';
import type { LobbyRules } from './lobby/types';
import { accumulateContribution, tallyCombat } from './contribution';
import { rollShop, topUpTavern, returnToPool, takeFromPool, rollCiaEnchants, tierSlots, stampNewShopOffers, refillShopMadness, shopMadness, SHOP_MADNESS_BUFF, rollEndOfQuarter, quarterCutOf } from './shop';
import { generateQuestOffer, questOfferPlan } from './quests';
import { heroOfferOf, openNextHeroOffer } from './heroOffers';
import { devFableQuest, pickEquipment, pickStory } from './story';
import { buyShard, coreOf, coreOnBuyMinion, coreOnGold, devCoreAwaken, isCore, pickAwakening, shardPrice, syncCore, takeShard } from './nexusCore';
import { frozenShardOffer, isShardId, oweCoreSpell } from './nexusOffer';
import { CONTRABANANA_COUNT, CONTRABANANA_EVERY, DEFAULT_HERO_ID, LUCKY_SEAT_NEED, SUMMIT_LOCK_GOLD, activePowers, getHero, type HeroPowerKind, gildCopiesNeeded, hasPower, powerDiscoverPool, swapPowerLatch, powerLatchSpent, markPowerLatchSpent, wieldedPowerId, powerHolderId } from './heroes';
import { buildEnemyBoard, selectThreat } from './threats';
import { pickOpponent, opponentBoard, oppKey } from './opponents';
import { duosMemberView } from './versus/duos';
import type { BoardSnapshot } from './snapshot';
import { EQUIPMENT_INDEX, forkedCardId, season1ForkBase, REVELER_IDS, STAR_DESTROYER, equipmentOf, poolFor, runeOfferedIn } from '@game/content';
const STAR_DESTROYER_ID = STAR_DESTROYER.id;
import {
  equipmentChargesOf, equipmentCostOf, equipmentStandingCost, spendEquipmentDiscount, expireEquipmentTurn, rebuildEquipment, spendEquipmentCharge,
  selectEquipment, selectedEquipment, amplifyAllHeld, amplifyUnactivated, consumeAmplified, EQUIPMENT_AMPLIFIED_COUNTER, equipmentAmplifiedOf,
} from './equipment';
import { captureRuneStir } from './shopStir';
import { shopWideDelta, shopWideTotals, noteHandCastPlay, applyChooseOnePlayed, spendChooseBothCharge, noteSpellCast, runeMightOnCast, applyCastEffects, makeContext, discoverSpecFor, heroPowerCostOf, commissionOffer, COMMISSION_HOUSE_GOLD, COMMISSION_CASTLE_DISCOUNT, aegisGrantOf, allInPayoutOf, threeDistinctTypes, stampSableBond, stampSharedSpoils, stampXeroxBond, stampVaultkeeper, battlecryTargetAllowed, hasShoutAimTarget, fireShoutWithoutTarget, exactBoardCopy, heroOfferPrice, addBuff, addOfferBuff, applyBattlecryTarget, applyCardsBought, applyCardsPlayed, applyChooseOne, applyChooseOneTarget, chooseBothActive, chooseOneNeedsChoice, applyEndOfTurn, applyStartOfTurn, applyOnBuy, applyGoldSpent, advanceRuneThresholds, applySecondLife, effectiveTargetTribe, dominantBoardTribe, uncontrolledTribes, gainGold, applyRunShopBuff, applyShoutsForEndlessVerse, applyShoutsForShopBuff, auraFxTargets, impRuneSince, boardManaBonus, buffImpsRunWide, buffUndeadAttackEverywhere, buffCardTypeRunWide, buffFodderRunWide, cardBuff, captureBuffFx, conjuredStats, castSpell, castSpellOnOffer, conjureToHand, consumeTavernFodder, fireGravetwinEchoes, fireOnGainAttack, fireOnRubyCast, fireOnRubyPlayed, withGemSagesHeld, roseyHearsRubies, applyRubyRiderAction, mintRandomRubies, recordRubyRiderFx, fireOnMinionSold, fireOnSell, fireOnGainCard, fireHandArrivals, withEotHandArrivals, fireSummonBuffs, fireDemonPlayRunes, creditShopBuffSource, heldFollowShopBuff, gildMinion, grantMinionToHandOrBoard, grantTopTypeMinion, hasBattlecry, isTribe, mintRubies, modalOpen, openDiscover, playCard, queueDiscover, replayBattlecry, replayEconomyBattlecry, applyShopSpellHalf, replayEndOfTurn, restoreHeldOffer, replayRecurringEndOfTurn, withEotDiscoverGrantBeat, sellValueWithBonus, rubyCastCount, giftCastCount, rubyStatBonus, stampYazzusCasts, consumeGrimoireCharge, countRubyAsShopSpell, fireSpellCastWatchersForRuby, spellAttackBonus, spellCasts, spellCostReduction, spellHealthBonus, stampImproveReps, swapWithTavern, buildBoughtBody, applySpellBought, applyShopRefreshed, resolveRefreshMultipliers, taughtAimSpell, landBorrowed, settlePendingDeath, stampEquipFx, equipmentFxMark, buffedFxTargets, fireEquipmentTriggers, fireEquipmentActivated, weldMagnetic, defIsTribe, handCardLocked, fireStatGainReactors, fireEquipmentFree, applyRuneGrafts, noteSpellForCountRunes, settleMinionSale, distillationEdges, applyLorekeeping, runeExtraCasts, castWithRuneRepeats, noteDoubleTapCast, noteDoubleTapHandSpellCast, DEEP_BOND_EVERY, MOUNTAINBOND_ID, BRILL_ID, HIGH_KING_EVERY, withCastActor, withHandCast, fireSoldChoice, noteGilded, destroyMinionInShop, refireTarget, flushGrubBites, gildedAccrualMerge, withoutDeepSlumber, stampDeepSlumber, targetExtraCasts, stampTargetCasts } from './recruit';
import { createRun, handCap, withRuneAcquisition, runeGrantOverflow, recordBounceFx, recordRecastFx, mixSeed, reservedHandSlots, TAG, henchmanOffer, type Action, type DeferredFight, type PreparedCombatSide, type ActiveQuest, type AuraFxTribe, type BoardCard, type CardBuff, type ShopCard, type CiaSuit, type Commission, type CommissionKind, type RunState, type RubyLandedFx, type SotBeatSource, gateUses, procRune, procRuneId, runeBuffMagnitude, PACKCRAFT_STEP, REINVESTMENT_PER_SUMMON, SLAYING_KILLS, EQUIPMENT_FX_ANCHOR, heldRuneId, runeFxAnchor, spellPowerBy } from './state';
import { alignmentsOf } from './alignment';
import { blockedByShopClock } from './shopClock';
import { magicHatBuy, restoreMagicHatSend } from './magicHat';
import { armGratitude, gratitudeBuy, gratitudeLanded, restoreGratitudeArm, restoreGratitudePay } from './goldenGratitude';
import { carryDuosLinkIntoTriple, duosLinkMods, duosLinkSync } from './duosLinks'; // Cindy × Ancient of Bonds
import { gildProgressCarry } from './gildProgress'; // a triple keeps the furthest progress (R-GILD-PROGRESS-01)
import { ancientOnPassMade, ancientReceivePassBonds, ancientNotePowerUse } from './ancients'; // Priestess (Duos); the pick-turn power use
import { ancientVinesBonus } from './ancients'; // Rayse × Time
import { applyDuosPass, duosDraft, isDuosTeamWire, landWaitingPasses, queueTeamEffect, receiveDuosPass, refundDuosPass, stampOutboxSrc, type DuosPassSource } from './duosPass';
import { applyOwnTeamEffect, effectPassCard, fireSelfObtained, fireTeamPassTriggers, passariaTarget, passMinionToTeammate, receiveTeamEffect } from './recruit';
import { advanceDuosMeters, armDuosRune, duosMetersMods, duosOnBoughtBuddy, duosOnTripleReward, duosPepTalkMods, duosPepTalkShop, settleDuosMeters } from './duosRunes';
import { pushSotBeat, recordSotBeat } from './sotBeat';
import { RUNE_DUP_SWEETENER, RUNE_DUP_UNIQUE, forgeFilteredDuplicate, runeStacksOf } from './runeDup';
import { discoverOptionCount, hazardPayTurnStart, lateBloomerOnUpgrade, loyalCustomerArmed, noteLoyalCustomerBuy, piggyBankCarry } from './set2RunesBasicNeutral';
import { spellFizzles } from './spellFizzle';
import { godRuneBlocked } from './godMode';
import { buyStarform, fireStarformGainRemainder, starformFollowShopBuff, starformRefreshTick, starformSnapshot, starformSoulScriptBake, starformSpellAimsToken, starformStandIn, withStarformPinned, buffStarform, createStarform, hasStarform } from './starform';
import { syncStarDestroyer, overchargeFree, consumeCalibration, equipmentPermanentlyAmplified, equipmentAmplifiedByAura, quickReleaseApplies, grantRuneEquipment, holdsEquipment } from './equipment';
import { fireOnBuyWatchers, tribesPlayedThisTurn, fireHandCardEcho, syncSoulFurnace, GEM_STAR_CAP, syncUnity, isTribeNatural, syncRunTribes } from './recruit';
import { HAUNTED_HAND_CAP, runTribesInOrder } from './runeLiveState'; // Set 3 new hybrid runes: Rune of the Haunted Hand's per-turn cap
import { withWhisperMult, spendNextSpellCharge, spendLastCall, endOfTurnRepeats, stampEpicFire } from './recruit';
import { unusedEquipmentCount } from './equipment';
import { equipmentRandomSecondPool, resolveEquipmentAim } from './equipmentAim'; // the ONE Equipment aim rule (Cascades)
import { borrowedFlameValue, clearVoicesOnHandCast, payRunicPrimer, runicPrimerTurnStart, SPELL_TEMPERING_PER } from './dragonRunesBasic';
import { hatchlingRoostPrice } from './set2RunesBasicTribal'; // Set 2 rune Hatchling Roost: the Shout Dragon set price
import { handRubyCastCascades } from './cascadesDwarvesKobolds'; // Cascades: Hot Hands, Sleight of Hand, Loose Change
import { requiemLeftThisTurn } from './set3UndeadRunes'; // Set 3 Undead runes (2026-11-23)
import { HUM_PER_TURN, castWhisperFromHand, expireWhisperBuffs, grantWhispersOnPlay, mergeWhisperBuffs, seedEchoMerge, vanishWhispers, whisperTargetLegal } from './whisper';
import { MATCHMAKING } from './matchmaking';
import { captureHeroGrantRune, releaseHeroGrant } from './heroGrant';
import { lossDamageCap, modeLossCap, SOLO_CAP_LIFT } from './lossCap';
import { countedGoldSpent, countedGoldSpentThisTurn, goldCountMult } from './goldSpent';
import { tallyAfter } from './displayTally';
import { carryBackMinionQuests, withMinionQuestKindHeld, evolveBoardCard, minionQuestCombatFields, minionQuestGildCarry, settleMinionQuests, startOfTurnMinionQuests, syncMinionQuests, tickMinionQuests } from './minionQuest'; // QUEST, the minion keyword

/** The hero id whose Runeforge power the hero forge belongs to: the slot that wields it (a Mimic / Void / Power
 *  Shifter adopter), else the run's own hero. The forge's once-per-game charge is spent on THAT power's latch. */
function runeforgeHolderId(s: RunState): string {
  return powerHolderId(s, 'runeforge') ?? s.heroId;
}

/** Spend `amount` Gold and fire any `goldSpent` payoffs (Acid, Banksly) — the single Gold-spend chokepoint
 *  for buys, rerolls, tier-ups, hero powers, runes and Equipment activations. */
/**
 * A bought card goes into the hand at the slot it would have had BEFORE its Gold was spent, so any card a "spend Gold"
 * trigger granted during the payment (Rune of Dragon Hoard's Dragonflame, …) sits to its RIGHT, never its left
 * (owner 2026-12-02, R-HAND-ORDER-01). `before` is `s.hand.length` read just before `spendGold`.
 */
function pushBought(s: RunState, card: BoardCard, before: number): void {
  const at = Math.min(before, s.hand.length);
  s.hand.splice(at, 0, card);
}

function spendGold(s: RunState, amount: number): void {
  s.embers -= amount;
  s.goldSpent = (s.goldSpent ?? 0) + amount; // career/post-run stat (REAL Gold)
  s.goldSpentThisTurn = (s.goldSpentThisTurn ?? 0) + amount; // per-turn REAL Gold; reset each wave
  // BIG SPENDER (Set 2 Epic Dwarf rune; owner 2026-11-17: "all spend mechanics should function in the same way"): each
  // Gold COUNTS twice (x3 with two copies) for EVERY mechanic that counts Gold spent, here at the one spend chokepoint.
  // The extra lands on its own tallies (`goldSpentExtra*`), so `countedGoldSpent*` (goldSpent.ts) is what every counter
  // reads (the tally readers, Indy's recharge, Summit's lock, the "Spend N Gold" quests) and every trigger below hears
  // `amount` counted. Only the Gold paid and the real tallies above (economy stats, telemetry) stay real.
  const mult = amount > 0 ? goldCountMult(s) : 1;
  if (mult > 1) {
    // Owner 2026-11-17: "big spender rune doesnt need to animate on every gold spent. it's distracting and overboard".
    // The rune pulses ONCE per turn, on the turn's first counted spend, not on every Gold spent.
    if ((s.goldSpentExtraThisTurn ?? 0) === 0) procRuneId(s, 'rune_big_spender');
    const extra = amount * (mult - 1);
    s.goldSpentExtra = (s.goldSpentExtra ?? 0) + extra;
    s.goldSpentExtraThisTurn = (s.goldSpentExtraThisTurn ?? 0) + extra;
    amount *= mult;
  }
  // Indy: the (spent) Gild charge recharges after INDY_GILD_RECHARGE_GOLD more Gold spent (counted) — un-spend it the
  // moment the threshold lands. Keyed off the WIELDED power, not `heroId === 'indy'`, and off the slot that
  // holds it: a Void / Mimic / Power Shifter adopter used to arm the recharge (`indyGildRearmAt`) and print
  // the recharge pill, then never rearm — the gate only ever looked at Indy himself (owner report 2026-09-15).
  if (s.indyGildRearmAt != null && countedGoldSpent(s) >= s.indyGildRearmAt) {
    const slot = activePowers(s).findIndex((p) => p.kind === 'gild');
    const spent = slot === 1 ? s.heroPowerSpent2 : s.heroPowerSpent;
    if (slot >= 0 && spent) {
      if (slot === 1) s.heroPowerSpent2 = false; else s.heroPowerSpent = false;
      s.indyGildRearmAt = undefined;
    }
  }
  applyGoldSpent(s, amount);
  coreOnGold(s, amount); // NEXUS: the Frothing Core
  tickMinionQuests(s, 'goldSpent', amount); // QUEST (minion keyword): "spend N Gold", counted Gold like every spend meter
  ancientOnGoldSpent(s, amount); // ANCIENTS × Brackus: Fortune's 50 Gold Discover, Genesis' Gild (a no-op unless picked)
  advanceQuestsBy(s, (o) => o.event === 'spendGold', amount); // Coin Hoard: "Spend N Gold" (counted, Big Spender included)
  // ANCIENT OF BONDS × Nadja (a no-op unless picked): every spend of 1+ Gold gives 2 random minions +2/+4. Placed above
  // Rune of Bulk Order's early `return`, so it hears every spend.
  ancientOnSpendGold(s, amount);
  // Food for Gold: every `per` Gold spent queues a Fodder into the next shop + bumps the run-wide Fodder aura.
  if (s.foodForGold) {
    s.foodForGoldTick = (s.foodForGoldTick ?? 0) + amount;
    while (s.foodForGoldTick >= s.foodForGold.per) {
      s.foodForGoldTick -= s.foodForGold.per;
      (s.pendingTavern ??= []).push('fred');
      buffFodderRunWide(s, s.foodForGold.attack, s.foodForGold.health, 'Food for Gold');
    }
  }
  // Rune of Spellslinging: every `spellDripPer` Gold spent, conjure a random spell (tavern-tier bound) to hand.
  if (s.spellDripPer) {
    s.spellDripTick = (s.spellDripTick ?? 0) + amount;
    while (s.spellDripTick >= s.spellDripPer) {
      s.spellDripTick -= s.spellDripPer;
      procRuneId(s, 'rune_spellslinging');
      conjureToHand(s, runSpells(s).filter((c) => c.tier <= s.tier), 1);
    }
  }
  // The Golden Ledger: every `per` GOLD spent, your tribe gains stats. Threshold-based, unlike Rune of Bulk
  // Order below which pays per transaction — so a run can hold both and they don't collide. The remainder banks
  // in `tick`, so two small buys pay out exactly as one big one does.
  if (s.questGoldTribeBuff && amount > 0) {
    const g = s.questGoldTribeBuff;
    g.tick += amount;
    while (g.tick >= g.per) {
      g.tick -= g.per;
      for (const c of s.board) if (isTribe(c, g.tribe)) addBuff(c, 'The Golden Ledger', g.attack, g.health);
    }
  }
  // Rune of Bulk Order: gives `count` random board minions +atk/+hp when you spend Gold. With `per` set (owner
  // sheet 2026-07-30: "Every 5 Gold spent") it pays once per `per` Gold and BANKS the remainder across
  // transactions, so two 3-Gold buys pay once — the same threshold contract the Golden Ledger uses. Without
  // `per` it falls back to once per spend transaction. Seeded off the run's RNG cursor.
  if (s.runeScale && amount > 0 && s.board.length > 0) {
    const { count, attack, health } = s.runeScale;
    let payouts = 1;
    if (s.runeScale.per) {
      s.runeScale.tick = (s.runeScale.tick ?? 0) + amount;
      payouts = 0;
      while (s.runeScale.tick >= s.runeScale.per) { s.runeScale.tick -= s.runeScale.per; payouts += 1; }
      if (payouts === 0) return;
    }
    // The rune ITSELF fired — its badge bursts on this. AFTER the `payouts === 0` return above, so banking
    // Gold below the threshold is correctly not a fire; `payouts`, not 1, so 10 Gold at 5-per reads as two.
    procRune(s, 'runeScale', payouts);
    const rng = makeRng(s.rngCursor);
    const pool = [...s.board];
    // Wrapped for FX so each picked ally gets a descend (sourceless — the rune has no board anchor) rather than
    // a silent stat jump. RNG is unchanged: the picks still run inside, s.rngCursor advances exactly as before.
    captureBuffFx(s, undefined, 'spell', () => {
      for (let p = 0; p < payouts; p++) {
        const picks = [...pool];
        for (let i = 0; i < count && picks.length > 0; i++) {
          const pick = picks.splice(rng.int(picks.length), 1)[0]!;
          addBuff(pick, 'Bulk Order', attack, health); // renamed 2026-07-29; label is player-visible in the buff breakdown
        }
      }
    });
    s.rngCursor = rng.state();
  }
}

/** Tiff's Dragon Tamer: every Dragon or SPELL bought banks a 1-Gold discount on the next power use
 *  (`tiffDiscount`, read by `dragonTamerCostOf`; reset when the power fires). Called from every buy path —
 *  the right-hand spell slot, a Spell-Cart shop spell, a held-Displacement restore, and the normal buy. */
function tiffBuyDiscount(s: RunState, card: CardDef): void {
  if (!hasPower(s, 'dragonTamer')) return;
  if (card.spell || defIsTribe(card, 'dragon', s)) {
    s.tiffDiscount = (s.tiffDiscount ?? 0) + 1;
  }
}

/** Push a PLAIN copy of a card to hand (Re-Pete's Second Hand / Gorr's Four Peat) — a CONJURED card: no
 *  per-instance buffs/golden/welds carried, and it does NOT take from the shared pool. Hand-cap-safe. Plain still
 *  receives the run's creation auras (per-card enchant, tribe buy auras, the Imp Aura): "plain copies remain plain
 *  but receive any independently applicable Aura" (R-AURA-01, R-IMP-AURA-01). Spells have no stats to aura. */
function conjurePlainCopy(s: RunState, cardId: string): BoardCard | undefined {
  const def = CARD_INDEX[cardId];
  if (!def || !canCopy(cardId) || s.hand.length >= handCap(s)) return undefined;
  const stats = def.spell || def.ruby ? { attack: def.attack, health: def.health } : conjuredStats(s, def);
  const card: BoardCard = { uid: `b${s.uidSeq++}`, cardId: def.id, tribe: def.tribe, ...stats, keywords: [...def.keywords], golden: false };
  s.hand.push(card);
  return card;
}

/** Gorr's Four Peat: when you buy your 3rd MINION in a single turn, get a plain copy of one of the three at
 *  random — conjured (no pool take), once per turn (`gorrBuys` resets at turn setup; it keeps counting past 3
 *  but only the exact 3rd buy fires). Called from both paid minion-buy paths (normal + held-Displacement). */
/**
 * How many times a Hero Power's effect resolves — 2 while Rune of the Wishbone is held, else 1.
 *
 * The ACTIVE powers read `reps` inside the power-activation switch. A PASSIVE power never reaches that switch
 * (its work happens on a buy, a play, a turn advance, or in combat), so each passive calls this at its own
 * fire site instead. One helper rather than `s.runeWishbone ? 2 : 1` scattered about, so "what does twice
 * mean" stays one question with one answer.
 */
export function wishboneReps(s: RunState): number {
  // +1 repetition per Wishbone copy held (repeat family, owner 2026-08-27) — 2 with one copy, 3 with two.
  return s.runeWishbone ? 1 + runeStacksOf(s, 'rune_wishbone') : 1;
}

function gorrQuestBuy(s: RunState, card: CardDef): void {
  // ANCIENT OF BONDS × Mimic: Four Peat also runs as a passive, on top of a wielded Four Peat (one more copy).
  const held = hasPower(s, 'fourPeat'), passive = ancientFourPeatPassive(s);
  if ((!held && !passive) || card.spell) return;
  const buys = [...(s.gorrBuys ?? []), card.id];
  s.gorrBuys = buys;
  if (buys.length !== 3) return; // fires on EXACTLY the 3rd minion buy each turn
  if (passive) ancientFourPeatPassive(s, true); // Mimic × Bonds' proc (R-FX-ANCIENT-PROC-01)
  const rng = makeRng(s.rngCursor);
  // Wishbone: another copy, RE-ROLLED among the same three — "not necessarily the same" (owner ruling).
  for (let r = 0; r < (held ? wishboneReps(s) : 0) + (passive ? 1 : 0); r++) conjurePlainCopy(s, buys[rng.int(3)]!);
  s.rngCursor = rng.state();
}

/** Drakko's quest: buy 5 Battlecry minions → get Drakko the Drummer (once per game). Progresses on every
 *  PAID Battlecry buy — the normal path AND a held-Displacement restore (which used to skip it); the
 *  reward lands in the hand if there's room.
 *
 *  It follows the HELD power (owner ruling 2026-11-01, R-HERO-POWER-REPLACED-02): it counts only while Drumline is
 *  wielded (either slot), so Drakko who Power Shifts it away stops counting and never pays out, and a Void holding
 *  Drumline runs it. Progress lives on the run (`drakkoBuys`) and only moves while the power is held, so a hero who
 *  gains it starts from 0 and a power found again resumes where IT left off (the anti-farm rule of
 *  R-HERO-POWER-FRESH-01); completion spends the holder's own latch. */
function drakkoQuestBuy(s: RunState, card: CardDef): void {
  const holder = powerHolderId(s, 'quest');
  if (!holder || powerLatchSpent(s, holder) || !hasBattlecry(card)) return;
  s.drakkoBuys += 1;
  // 6 buys natively (DRUMLINE_SHOUT_BUYS); Drakko × Ancient of Genesis needs one fewer per completion so far (6, 5, 4).
  if (s.drakkoBuys < ancientDrumlineNeed(s)) return;
  if (s.hand.length < handCap(s)) {
    s.hand.push({
      uid: `b${s.uidSeq++}`,
      cardId: DRAKKO_CARD_ID,
      tribe: CARD_INDEX.drummer!.tribe,
      attack: CARD_INDEX.drummer!.attack,
      health: CARD_INDEX.drummer!.health,
      keywords: [...CARD_INDEX.drummer!.keywords],
      golden: false,
    });
    syncRunTribes(s); // Drakko × Ancient of Death / Rune of Drakko: the new copy carries the run's types at once
  }
  // Quest complete: it stops counting and arms nothing further, unless Drakko × Ancient of Genesis has completions left
  // (then it resets for the next one).
  if (ancientDrumlineComplete(s)) s.drakkoBuys = 0;
  else markPowerLatchSpent(s, holder); // the holding slot's own latch, never the other slot's power
}

/** Chronos hero's Encore quest: buy 4 End-of-Turn minions → get a Chronos (once per game). Mirrors
 *  `drakkoQuestBuy` — progresses on every PAID buy of a minion that carries an End-of-Turn effect, only while
 *  Timelapse is held (R-HERO-POWER-REPLACED-02; `eotMinionBuys` starts at 0 for a hero who gains it). */
function chronosQuestBuy(s: RunState, card: CardDef): void {
  const holder = powerHolderId(s, 'questChronos');
  if (!holder || powerLatchSpent(s, holder)) return;
  if (!card.effects.some((e) => e.on === 'endOfTurn')) return;
  s.eotMinionBuys = (s.eotMinionBuys ?? 0) + 1;
  if ((s.eotMinionBuys ?? 0) < 4) return;
  if (s.hand.length < handCap(s)) {
    s.hand.push({
      uid: `b${s.uidSeq++}`,
      cardId: 'chronos',
      tribe: CARD_INDEX.chronos!.tribe,
      attack: CARD_INDEX.chronos!.attack,
      health: CARD_INDEX.chronos!.health,
      keywords: [...CARD_INDEX.chronos!.keywords],
      golden: false,
    });
  }
  markPowerLatchSpent(s, holder); // quest complete: the holding slot's own latch, never the other slot's power
}

/** Keshi's Crown: every card acquired by a SHOP PURCHASE — including one made free by a discount or the
 *  Freedom rift's free first buy — banks that card's tavern tier; at `KESHI_CROWN_THRESHOLD` the run gets a
 *  Triple Reward (the same `discoverspell` a golden minion grants) and the bank resets to 0 — the overflow is
 *  DISCARDED, not carried (owner spec 2026-08-16; Cassen's counter subtracts instead, so both patterns exist
 *  in here).
 *
 *  Spells count too — "25 shop tiers worth of CARDS" — so this is called from all four `buy` branches plus
 *  `buyHenchman`, the same split-path hazard that once left `applySpellBought` firing from only one of them.
 *
 *  Full hand: `grantGoldenDiscover` silently drops the card when there's no room. Every other hand-capped
 *  grant accepts that, but this is Keshi's ENTIRE power, so the bank is HELD at the threshold+ and pays out
 *  on the next purchase that finds room. `keshiTierPoints` can therefore legitimately read above the
 *  threshold. */
function keshiCrownBuy(s: RunState, card: CardDef): void {
  if (!hasPower(s, 'crownTally')) return;
  // Wishbone: the buy banks its tier twice. ANCIENT OF BONDS × Keshi: a minion of your Shop tier banks it twice too.
  s.keshiTierPoints += card.tier * wishboneReps(s) * ancientCrownBuyTimes(s, card);
  keshiCrownPayout(s);
}

/** Keshi's Crown: pay every full Crown (the loop below). Shared by the buy and Keshi × Ancient of Death's Avenge, which
 *  advances the Crown outside a buy (paid at the reducer's action boundary). */
function keshiCrownPayout(s: RunState): void {
  // A `while` (not an `if`) purely for safety: max tier 7 against KESHI_CROWN_THRESHOLD (25) means one
  // purchase can never pay twice today, but this can't silently break if either number is retuned later.
  while (s.keshiTierPoints >= KESHI_CROWN_THRESHOLD) {
    // Yield to a pending Discover pick: `reservedHandSlots` counts the open prompt + anything queued behind
    // it, and `takeDiscoverPick` FORFEITS its pick outright if the hand is full when the player chooses. A
    // payout that fills the last slot would destroy a choice the player already earned. NOTE (2026-08-16
    // review): under the current reducer, `buy`/`buyHenchman` are already refused outright by the modalOpen
    // guard in `reduceCore` whenever `s.discover` is set — including while the Recruit screen's Discover
    // panel is merely minimized, which only hides the overlay locally and never clears `run.discover` — so
    // `reservedHandSlots(s)` is 0 at every call site this fires from today. This check is defense-in-depth
    // against that invariant changing (e.g. `buy` ever being added to the modalOpen exemption list), not a
    // guard against a currently-reachable interleaving.
    if (s.hand.length >= handCap(s) - reservedHandSlots(s)) break;
    grantGoldenDiscover(s, true);
    s.keshiTierPoints = 0;
  }
}

/** Shop minion cost for the current hero: Hermit Hank's minions cost 2 Gold; everyone else pays the config
 *  default. A Moe set-price (`offer.cost`) or a Merchant's Mark override still take priority over this. */
/**
 * THE PRICE OF ONE SHOP MINION, exactly as the buy path charges it — every price source and every discount in
 * one place (owner report 2026-09-12: "festival treasurer being active should show the discounted price on
 * spirits" — the coin read `minionCostOf − Cadence` while the buy subtracted Trade-In, the Gift and the
 * Treasurer's Spirit discount too, so three discounts charged less than they showed). `derivations.test.ts`
 * holds this equal to what `buy` actually spends, under fuzzed discounts.
 *
 * A HELD offer (a minion you swapped into the Shop, R-SWAP-BUY-01, owner 2026-12-03) is priced HERE too, by the same
 * rules: its flat buy-back base (`heldBuyBackBase`) goes through every RULE-BASED price source and discount below (a
 * set price only if it would LOWER the base, never raise it), and none of the OFFER-STAMPED ones (`offer.cost`, an
 * Enchanted mark, an End of Quarter cut), because the swapped-out minion never received those.
 *
 * Price precedence: Moe's set price (`offer.cost`) > Frantic Frank / Foreman Flint (`heroOfferPrice`, flat 2)
 * > Merchant's Mark override > Hank / the default. Discounts stack additively and floor at 0; a free first buy
 * (Freedom rift / Fi's First Pick) overrides everything and spends no discount.
 */
export interface OfferBuyPrice {
  cost: number;
  freeBuy: boolean;
  /** Free through the once-a-turn first-buy perk (Freedom, First Pick, Gorr or Flint x Fortune), not an armed charge. */
  firstBuyFree: boolean;
  cadenceOff: number;
  tradeInOff: number;
  spiritOff: number;
  /** Rune of the Welcome Party: the first Spirit bought this turn's discount (0 once spent). */
  welcomeOff: number;
  giftMinionOff: number;
  /** Loyal Customer made this buy free (the 4th, 8th, ... minion). */
  loyalFree: boolean;
}
export function offerBuyPrice(s: RunState, offer: { cardId: string; cost?: number; starform?: true; enchanted?: boolean; quarterCut?: number; held?: unknown; swapFree?: boolean }): OfferBuyPrice {
  // A held offer: the rule-based price of its card, from the flat buy-back base. Only `cardId` is passed on, so no
  // offer-stamped price can reach it.
  if (offer.held) return rulePrice(s, { cardId: offer.cardId }, heldBuyBackBase(s, offer));
  return rulePrice(s, offer);
}

/** The pricing body. `ceiling` (a held buy-back's base) caps the price SOURCE: a set price below it wins, one above it
 *  never raises it; every discount then comes off as for any minion. */
function rulePrice(s: RunState, offer: { cardId: string; cost?: number; starform?: true; enchanted?: boolean; quarterCut?: number }, ceiling?: number): OfferBuyPrice {
  // THE STARFORM (owner rule A, 2026-09-13) carries its LIVE price on `cost` (6 at creation, −1 per refresh) and
  // takes every regular discount below exactly like any minion — there is deliberately no special case here.
  // "Freedom" rift OR Fi's First Pick quest: the FIRST minion bought each turn is free (overriding every
  // price source below). ONE shared spend-marker, so holding both is still one freebie per turn.
  // …or Rune of Festival Wages' armed free card ("your next card costs 0") — the same override, spent by the buy.
  // ANCIENT OF FORTUNE × Gorr: "The first minion you buy each turn is free." The same override (and the same shared
  // marker), only while no minion has been bought yet this turn.
  const gorrFree = ancientGorrFirstFree(s) && !CARD_INDEX[offer.cardId]?.spell;
  // ANCIENT OF FORTUNE × Foreman Flint: "Your first Dwarf each turn is free." The same override and shared marker.
  const flintFree = ancientTribeFirstFree(s, offer.cardId);
  // Only ONE of the two is spent (R-FREE-BUY-ONE-01): the first-buy perk when it covers this card, else the armed charge.
  const firstBuyFree = (s.rift === 'freedom' || !!s.questFreeFirstBuy || gorrFree || flintFree) && !s.freeBuyUsedThisTurn;
  const freeBuy = firstBuyFree || (s.nextCardFree ?? 0) > 0;
  // Loyal Customer (Set 2 batch, 2026-11-12): the 4th, 8th, ... minion bought is free. Its OWN override (it spends no
  // other free-buy marker); a buy already free for another reason leaves it unused (the count still advances).
  const loyalFree = !freeBuy && loyalCustomerArmed(s) && !CARD_INDEX[offer.cardId]?.spell;
  const noDiscount = freeBuy || loyalFree;
  // Rune of Cadence: an armed minion discount knocks 1 off whatever the price source says (−1 per copy held).
  const cadenceOff = !noDiscount ? gateUses(s.cadenceMinionOff) : 0;
  // GIFT — Friends and Family: shop minions cost less for the rest of this turn.
  const giftMinionOff = noDiscount ? 0 : (s.minionCostOffTurn ?? 0);
  // Set 3 Spirits — Festival Treasurer: the next SPIRIT this turn costs less (stacked per Reveler sold, capped).
  const spiritOff = !noDiscount && defIsTribe(CARD_INDEX[offer.cardId], 'spirit', s) ? (s.spiritDiscount ?? 0) : 0;
  // RUNE OF THE WELCOME PARTY (Set 3, owner 2026-11-23): "Your first Spirit each turn costs 1 less." 1 per copy held,
  // until a Spirit buy it discounted spends it (a buy already free leaves it for the next Spirit).
  const welcomeOff = !noDiscount && s.questFlags?.runeWelcomeParty && !s.welcomePartyUsedThisTurn && defIsTribe(CARD_INDEX[offer.cardId], 'spirit', s) ? runeStacksOf(s, 'rune_welcome_party') : 0;
  // Rune of Trade-In: an armed per-type discount (from this turn's first sale) knocks 1 off a matching minion
  // (All-types matches any armed tribe; −1 per copy held — owner 2026-08-27).
  const tiDef = s.tradeInTribe ? CARD_INDEX[offer.cardId] : undefined;
  const tradeInOff = !noDiscount && s.runeTradeIn && s.tradeInTribe && defIsTribe(tiDef, s.tradeInTribe, s) ? runeStacksOf(s, 'rune_trade_in') : 0;
  // ANCIENT OF FORTUNE × Drakko: "Shout minions cost 1 Gold less." (floored at 0 with every other discount below).
  // ANCIENT OF FORTUNE × Keshi: "Minions of your Tier cost 1 less." (the same additive channel, floored at 0 below).
  // ANCIENT OF TIME × Gambler: "While Dice is locked, your first minion each turn costs 1 Gold less." (the same channel)
  const shoutOff = !noDiscount ? ancientShoutDiscount(s, offer.cardId) + ancientTierDiscount(s, offer) + ancientLockedFirstDiscount(s, offer) : 0;
  // ANCIENT OF TIME × Frantic Frank: the first N minions bought each turn cost at most the Time price (every price
  // source above, the Starform's live price included, is capped; the discounts below still apply on top).
  const source = offer.cost ?? heroOfferPrice(s, offer) ?? s.minionCostOverride ?? minionCostOf(s);
  const priced = ceiling === undefined ? source : Math.min(ceiling, source);
  // ANCIENT OF BONDS × Robin: a minion of a type marked by a sale is set to the Bonds price (never raised above its own).
  const bondsPrice = ancientRobinBondsPrice(s, offer.cardId);
  // ANCIENT OF FORTUNE × Ayse: an Enchanted offer is set to the Fortune price (never raised above its own).
  // ANCIENT OF FORTUNE × Disco Dan: every copy of a Setlist card is set to 1 Gold (never raised above its own).
  // ANCIENT OF FORTUNE × Emerald Warden: a minion of your Shop tier is set to 2 Gold (never raised above its own).
  const caps = [ancientTimePrice(s), bondsPrice, ancientEnchantedPrice(s, offer), ancientSetlistPrice(s, offer.cardId), ancientTierPrice(s, offer), hatchlingRoostPrice(s, offer.cardId)].filter((c): c is number => c !== undefined);
  const capped = caps.length > 0 ? Math.min(priced, ...caps) : priced;
  // RUNE OF WHOLESALE (Set 2 Epic, owner 2026-11-12): "Minions in the Shop cost 1 less." 1 per copy held, minions only.
  // A Loyal Customer free buy (`noDiscount`) is already 0, so Wholesale has nothing to take off it.
  const wsDef = CARD_INDEX[offer.cardId];
  const wholesaleOff = !noDiscount && s.questFlags?.runeWholesale && !wsDef?.spell && !wsDef?.ruby ? Math.max(1, s.flagCopies?.runeWholesale ?? 1) : 0;
  // END OF QUARTER (Set 2 Basic, owner 2026-11-13): this card's own rolled cut (1 per copy that hit), stacked, floored at 0.
  const quarterOff = noDiscount ? 0 : quarterCutOf(offer);
  const cost = noDiscount ? 0 : Math.max(0, capped - cadenceOff - tradeInOff - spiritOff - welcomeOff - giftMinionOff - shoutOff - wholesaleOff - quarterOff);
  return { cost, freeBuy, firstBuyFree, cadenceOff, tradeInOff, spiritOff, welcomeOff, giftMinionOff, loyalFree };
}

/** Rune of Festival Wages: a buy that was free because a free-card charge was armed spends ONE charge. A buy that
 *  was free for another reason (the Freedom rift / First Pick) leaves the charge for the next card. */
function spendFreeCard(s: RunState, wasFree: boolean): void {
  if (!wasFree || !(s.nextCardFree ?? 0)) return;
  s.nextCardFree = Math.max(0, (s.nextCardFree ?? 0) - 1);
  // Season 1 Trade-In arms the same charge: its own are spent (and credited) first.
  if (s.tradeInFree) { s.tradeInFree = s.tradeInFree > 1 ? s.tradeInFree - 1 : undefined; procRuneId(s, 'rune_trade_in'); return; }
  procRuneId(s, 'rune_festival_wages');
}

export function minionCostOf(s: RunState): number {
  return hasPower(s, 'cheapMinions') ? 2 : CONFIG.minionCost;
}

/** The BASE a HELD (displaced) offer buys back from: the flat `minionCostOf`. A minion Swap sent to the Shop under
 *  Darah × Ancient of Fortune buys back from the pairing's set price instead (2 Gold, owner 2026-11-19; was 0), never
 *  above the flat price. `offerBuyPrice` then applies the rule-based discounts on top (R-SWAP-BUY-01). */
function heldBuyBackBase(s: RunState, offer: { swapFree?: boolean; held?: unknown }): number {
  const set = ancientSwapBuyBackPrice(s, offer as Pick<ShopCard, 'swapFree' | 'held'>);
  return set === undefined ? minionCostOf(s) : Math.min(set, minionCostOf(s));
}

/** The price a HELD offer costs right now: `offerBuyPrice` (the one pricing path), kept as a named entry point. */
export function heldOfferPrice(s: RunState, offer: Pick<ShopCard, 'cardId' | 'swapFree' | 'held'>): number {
  return offerBuyPrice(s, offer).cost;
}

/** Pay a minion buy's price and spend the one-shot discounts it used (the free card, the Treasurer's Spirit discount,
 *  Welcome Party, Cadence, Trade-In). Shared by the fresh and the held buy, so a discount that applied is spent once. */
function payMinionPrice(s: RunState, price: OfferBuyPrice): void {
  spendGold(s, price.cost);
  if (price.firstBuyFree) s.freeBuyUsedThisTurn = true; // the perk paid: any armed free card stays for the next buy
  else spendFreeCard(s, price.freeBuy); // Rune of Festival Wages: an armed free card is spent by this buy
  if (price.spiritOff > 0) s.spiritDiscount = 0; // the Treasurer's discount is spent by the Spirit it applied to
  if (price.welcomeOff > 0) { s.welcomePartyUsedThisTurn = true; procRuneId(s, 'rune_welcome_party'); } // Welcome Party: spent by its Spirit
  if (price.cadenceOff) procRuneId(s, 'rune_cadence');
  if (price.cadenceOff) s.cadenceMinionOff = undefined; // spent
  if (price.tradeInOff) procRuneId(s, 'rune_trade_in');
  if (price.tradeInOff) s.tradeInTribe = undefined; // spent
}

/** The Gold a tavern-up costs right now: the running `upgradeCost` plus Hermit Hank's +2 surcharge (his
 *  minions are cheap, but climbing tiers costs more). The single source of truth for the reducer + UI. */
export function upgradeCostOf(s: RunState): number {
  const base = s.upgradeCost + (hasPower(s, 'cheapMinions') ? FRUGAL_UPGRADE_SURCHARGE : 0);
  // Ayse's Ace: a banked tier-up discount, and (Tradesman × Ancient of Time / Bonds, owner 2026-10-02) the share of the
  // surcharge their discounts ate this tier. Floored at 0 so nothing can pay you to upgrade.
  return Math.max(0, base - ancientUpgradeSurchargeOff(s) - (s.aceTierDiscount ?? 0));
}

/** The Gold a tavern refresh (reroll) costs right now: the config default, but Tradesman (cheapMinions) pays 2
 *  — cheap to shop, dear to churn. The single source of truth for the reducer's roll charge + the UI button. */
export function refreshCostOf(s: RunState): number {
  // Tradesman × Ancient of Fortune, LEGACY (2026-10-02 to 2026-12-02): a save may still carry the old pending 0-cost
  // Refresh. Folded in here so the button, `nextRefreshCostOf` and both bot price reads agree. (Fortune now banks into
  // `freeRolls` instead, R-ANCTRADES-02.)
  if (ancientTradesRefreshFree(s)) return 0;
  return hasPower(s, 'cheapMinions') ? 2 : CONFIG.refreshCost;
}

/** What the NEXT refresh actually charges — the number the UI's Refresh pill must print (live-accuracy
 *  rule). Folds the free sources the reducer's `roll` branch consumes, in its order: banked free rolls
 *  (Refreshing Texts), then Rune of Window Shopping's first-3-per-turn allowance, else `refreshCostOf`.
 *  Bug 3abab276 (Bug Board round 1): the pill read `refreshCostOf` directly and never showed Window
 *  Shopping's 0 — keep the pill on THIS helper so the display can't drift from the charge. */
export function nextRefreshCostOf(s: RunState): number {
  if (s.freeRolls > 0) return 0;
  // 3 free per Window Shopping copy held (owner 2026-08-27) — the same window the 'roll' case charges by.
  if (s.runeWindowShopping && (s.windowShopRolls ?? 0) < 3 * runeStacksOf(s, 'rune_window_shopping')) return 0;
  return refreshCostOf(s);
}

/** Rune of Open Enrollment: append ONE extra offer of the board's most common type after a refresh. */
/**
 * Rune of Open Enrollment: after a Refresh, one Shop offer becomes a minion of your most common type.
 *
 * THE SHOP NEVER GROWS (owner ruling 2026-08-31, off player report 5c5b50a0 — *"rune of open enrollement
 * overflows the shop. there are too many minions available ... so there are 7 options instead of 6"*):
 * *"the shop should never overflow beyond its capacity, it should only ever replace available slots with
 * affected minions or spells etc."*
 *
 * This used to `s.shop.push(...)`, which is what put a seventh offer in a six-slot row. It now fills a FREE
 * slot when the row is short and REPLACES the right-most minion offer when it is full — the same shape Pete's
 * `upgradeRightmostOffer` already used, under the same owner ruling from 2026-08-14 ("it upgrades the
 * existing offer rather than adding an eighth").
 *
 * Replacing the right-most MINION specifically, never a spell or Ruby offer: those sit in the row but are not
 * minion slots, and clobbering one would eat a different resource than the rune is about.
 *
 * The pool bookkeeping came along for free and was missing before: the displaced offer returns to the shared
 * pool like a reroll, and the new one is taken from it, so copies stay a contested resource.
 */
function appendDominantTypeOffer(s: RunState): void {
  const tribe = dominantBoardTribe(s);
  if (!tribe) return;
  const pool = poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier <= s.tier && defIsTribe(c, tribe, s)); // R-ALL-TYPES-EVERYWHERE-01
  if (pool.length === 0) return;
  const rng = makeRng(s.rngCursor);
  const pick = pool[rng.int(pool.length)]!;
  s.rngCursor = rng.state();

  // A short row (cards bought since the refill) has a slot going spare — filling it is genuinely additional
  // and grows nothing.
  if (s.shop.length < tierSlots(s.tier)) {
    takeFromPool(s, pick.id);
    const added = { uid: `s${s.uidSeq++}`, cardId: pick.id };
    s.shop.push(added);
    stampNewShopOffers(s, [added], { onRefresh: true, cia: true }); // the one new-offer stamp
    return;
  }
  // Full row — replace the right-most MINION offer (never the Starform: it holds its slot, rule 3).
  let idx = -1;
  for (let i = s.shop.length - 1; i >= 0; i--) {
    const d = CARD_INDEX[s.shop[i]!.cardId];
    if (d && !d.spell && !d.ruby && !s.shop[i]!.starform) { idx = i; break; }
  }
  if (idx < 0) return; // a row of nothing but spells — nothing to replace, and still no overflow
  returnToPool(s, s.shop[idx]!.cardId);
  takeFromPool(s, pick.id);
  s.shop[idx] = { uid: `s${s.uidSeq++}`, cardId: pick.id };
  stampNewShopOffers(s, [s.shop[idx]!], { onRefresh: true, cia: true, inPlace: true }); // keeps the replaced slot's enchant
}

/** QUILLEN: Archive pays out once it holds `ancientArchiveNeed` types (one random minion per recorded type, a Discover;
 *  the overflow stays banked). From the Archive use, and from the Ancient pick (R-ANCFIX-03's look-back: Genesis picked
 *  with 2 types already archived fills it right there). A Discover already open queues this one behind it. */
function payArchiveIfFull(s: RunState): void {
  const banked = s.archivedTribes ?? [];
  // ANCIENT OF GENESIS × Quillen: Archive fills at 2 instead of 3.
  const need = ancientArchiveNeed(s);
  if (banked.length >= need) {
    const paid = banked.slice(0, need);
    // ANCIENT OF BONDS × Quillen: three different types pay out TWO Discovers (each its own roll).
    const discovers = ancientArchiveDiscovers(s, paid);
    const rollPicks = (): string[] => {
      const rng = makeRng(s.rngCursor);
      const picks: string[] = [];
      // Exactly `need` counts pay out; anything above that stays banked toward the next bucket (owner
      // ruling — an overflow from a doubled archive must not be discarded). Identical to the old
      // clear-everything for an undoubled Quillen, which can never bank more than 3.
      for (const tribe of paid) {
        // `defIsTribe`, not a hand-rolled tribe/tribe2 pair: an All-types card counts as EVERY tribe, so
        // archiving a type the SET does not carry (Undead / Mech) still offers Paragon / Standard Bearer
        // rather than silently returning nothing (owner report 2026-08-20).
        const pool = poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier <= s.tier && defIsTribe(c, tribe, s));
        if (pool.length > 0) picks.push(pool[rng.int(pool.length)]!.id);
      }
      s.rngCursor = rng.state();
      return picks;
    };
    const picks = rollPicks();
    s.archivedTribes = banked.slice(need); // keep the overflow
    if (picks.length > 0 && s.discover?.length) queueDiscover(s, { kind: 'pool', ids: picks, ancientTag: 'archive' });
    else if (picks.length > 0) { s.discover = picks; ancientMarkArchiveDiscover(s); }
    for (let d = 1; d < discovers; d++) {
      const more = rollPicks();
      if (more.length > 0) queueDiscover(s, { kind: 'pool', ids: more, ancientTag: 'archive' });
    }
  }
}

/** Pete (Contrabanana): the RIGHT-MOST Shop minion is REPLACED by one from the tier ABOVE the Shop tier —
 *  owner ruling 2026-08-14: it upgrades the existing offer rather than adding an eighth. Capped at 7 only when
 *  the run has Tier-7 access (rune/hero/quest/rift), else 6; at the ceiling the right-most is guaranteed to be
 *  AT that ceiling tier instead. No-op if the pool is empty or the row has no minion offer. */
function upgradeRightmostOffer(s: RunState, done?: Set<string>): void {
  const cap = hasTier7Access(s) ? 7 : 6;
  const tgt = Math.min(s.tier + 1, cap);
  // ANCIENT OF BONDS × Pete: "Contrabanana minions are of your most common type." (the same pool, narrowed)
  const pool = ancientContrabandPool(s, poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier === tgt));
  if (pool.length === 0) return;
  // The right-most MINION offer (spells/Rubies in the row are not minions; the Starform is never replaced, nor a token a
  // card just added: with Genesis an Indy's Golden Monkey lands on the very Refresh Contrabanana triggers on).
  let idx = -1;
  for (let i = s.shop.length - 1; i >= 0; i--) {
    const d = CARD_INDEX[s.shop[i]!.cardId];
    // `done` (the 2 right-most): an offer this Contrabanana already upgraded is skipped.
    if (d && !d.spell && !d.ruby && !d.token && !s.shop[i]!.starform && !done?.has(s.shop[i]!.uid)) { idx = i; break; }
  }
  if (idx < 0) return;
  const rng = makeRng(s.rngCursor);
  const pick = pool[rng.int(pool.length)]!;
  s.rngCursor = rng.state();
  returnToPool(s, s.shop[idx]!.cardId); // the displaced offer goes back to the shared pool, like a reroll
  takeFromPool(s, pick.id);
  s.shop[idx] = { uid: `s${s.uidSeq++}`, cardId: pick.id, contraband: true }; // flagged so the UI flashes it
  stampNewShopOffers(s, [s.shop[idx]!], { onRefresh: true, cia: true, inPlace: true }); // keeps the right-most slot's enchant
  done?.add(s.shop[idx]!.uid);
  ancientOnContraband(s, s.shop[idx]!); // ANCIENTS × Pete (a no-op otherwise): the Contrabanana mark; War's random keyword
}

/** Rune of Top Shelf (Set 2 Epic, owner 2026-11-12): "Every Refresh offers 1 minion from the Tier above your Shop."
 *  The Open Enrollment shape (the Shop never grows): a short row fills a free slot, a full row REPLACES the right-most
 *  minion offer that is not already above your Tier (never a spell, Ruby or the Starform). The displaced offer goes
 *  back to the pool. The new offer carries the `contraband` flash, the UI's "an offer from the Tier above" marker.
 *  At the TOP Tier (no Tier above) it GUARANTEES your top Tier instead: the two right-most minion offers are minions
 *  of your Shop's Tier (owner 2026-11-23, Set 3 rune review: "at T6 it guarantees 2, both right-most"; was nothing).
 *  `copy` is the 0-based copy held: each copy guarantees two more slots, right to left. */
function offerTopShelf(s: RunState, copy = 0): void {
  const ceiling = hasTier7Access(s) ? 7 : maxTierFor(s.rift);
  const tgt = s.tier + 1;
  if (tgt > ceiling) { guaranteeTopShelf(s, 2 * (copy + 1)); return; }
  const pool = poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier === tgt && inRunTribes(c, s.tribes) && (s.pool[c.id] ?? 0) > 0);
  if (pool.length === 0) return;
  let idx = -1;
  if (s.shop.length >= tierSlots(s.tier)) {
    for (let i = s.shop.length - 1; i >= 0; i--) {
      const d = CARD_INDEX[s.shop[i]!.cardId];
      if (d && !d.spell && !d.ruby && !s.shop[i]!.starform && d.tier <= s.tier) { idx = i; break; }
    }
    if (idx < 0) return;
  }
  const rng = makeRng(s.rngCursor);
  const pick = pool[rng.int(pool.length)]!;
  s.rngCursor = rng.state();
  procRuneId(s, 'rune_top_shelf');
  if (idx < 0) {
    takeFromPool(s, pick.id);
    const added = { uid: `s${s.uidSeq++}`, cardId: pick.id, contraband: true as const };
    s.shop.push(added);
    stampNewShopOffers(s, [added], { onRefresh: true, cia: true });
    return;
  }
  returnToPool(s, s.shop[idx]!.cardId);
  takeFromPool(s, pick.id);
  s.shop[idx] = { uid: `s${s.uidSeq++}`, cardId: pick.id, contraband: true };
  stampNewShopOffers(s, [s.shop[idx]!], { onRefresh: true, cia: true, inPlace: true }); // keeps the replaced slot's enchant
}

/** Top Shelf at the top Tier: the `want` right-most minion offers (never a spell, Ruby or the Starform) become minions
 *  of your Shop's Tier. An offer already of that Tier (or above) counts and stays; a lower one is swapped back into
 *  the pool for a random one of the Tier; a short row fills its free slots first (they are the right-most). */
function guaranteeTopShelf(s: RunState, want: number): void {
  const tgt = s.tier;
  const candidates = () => poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier === tgt && inRunTribes(c, s.tribes) && (s.pool[c.id] ?? 0) > 0);
  const isMinionOffer = (o: RunState['shop'][number]) => { const d = CARD_INDEX[o.cardId]; return !!d && !d.spell && !d.ruby && !o.starform; };
  let covered = 0;
  const swap: number[] = [];
  for (let i = s.shop.length - 1; i >= 0 && covered < want; i--) {
    if (!isMinionOffer(s.shop[i]!)) continue;
    covered++;
    if (CARD_INDEX[s.shop[i]!.cardId]!.tier < tgt) swap.push(i);
  }
  const free = Math.max(0, Math.min(want - covered, tierSlots(s.tier) - s.shop.length));
  if (swap.length === 0 && free === 0) return;
  let fired = false;
  const draw = (): string | undefined => {
    const pool = candidates();
    if (pool.length === 0) return undefined;
    const rng = makeRng(s.rngCursor);
    const pick = pool[rng.int(pool.length)]!;
    s.rngCursor = rng.state();
    if (!fired) { procRuneId(s, 'rune_top_shelf'); fired = true; }
    return pick.id;
  };
  for (let k = 0; k < free; k++) {
    const id = draw();
    if (!id) return;
    takeFromPool(s, id);
    const added = { uid: `s${s.uidSeq++}`, cardId: id, contraband: true as const };
    s.shop.push(added);
    stampNewShopOffers(s, [added], { onRefresh: true, cia: true });
  }
  for (const idx of swap) {
    const id = draw();
    if (!id) return;
    returnToPool(s, s.shop[idx]!.cardId);
    takeFromPool(s, id);
    s.shop[idx] = { uid: `s${s.uidSeq++}`, cardId: id, contraband: true };
    stampNewShopOffers(s, [s.shop[idx]!], { onRefresh: true, cia: true, inPlace: true });
  }
}

/**
 * Underdweller (Soulkeeper): EVERY death in the last combat, either side, ONE ENTRY PER DEATH (owner 2026-11-14,
 * R-SOULKEEPER-POOL-01). A minion that died twice is in the pool twice (twice as likely to be offered), and a Rise /
 * Rebirth death counts: the minion still died before it came back.
 *
 * Derived from `lastCombat` rather than carried back on `CombatResult` — a death is already fully described by
 * the event log. uid→cardId comes from the two initial boards PLUS every `summon` event, so a token that was
 * summoned mid-fight and died is reachable too.
 */
function diedLastCombat(s: RunState): string[] {
  // The log walk lives in `lastCombatDeaths` (ancients.ts), shared with the Ancients that read the same deaths.
  return lastCombatDeaths(s, { includeRise: true }).map((d) => d.cardId).filter(canCopy);
}

/** Rune of the Bargain Bin's draw pool (owner 2026-09-25: "the refresh should only include SHOUT minions"): the
 *  run's buyable SHOUT minions at the Tavern tier or below. Empty (no Shout minion reachable yet) → the refresh
 *  stays an ordinary one and the rune's use for the turn is NOT spent, so a later refresh can still bin. */
function bargainBinPool(s: RunState): CardDef[] {
  return poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier <= s.tier && hasBattlecry(c));
}

/** Rune of the Bargain Bin: replace every minion offer with a random SHOUT minion priced at 1 Gold that sells for 0
 *  (the `sellZero` marker rides onto the bought minion as `sellOverride`). Spell/Ruby offers are left as-is. */
function fillBargainBin(s: RunState): void {
  const pool = bargainBinPool(s);
  if (pool.length === 0) return;
  const rng = makeRng(s.rngCursor);
  const prior = new Set(s.shop);
  s.shop = s.shop.map((o) => {
    const d = CARD_INDEX[o.cardId];
    if (!d || d.spell || d.ruby || o.starform) return o; // the Starform is never binned (rule 3)
    const pick = pool[rng.int(pool.length)]!;
    return { uid: `s${s.uidSeq++}`, cardId: pick.id, cost: 1, sellZero: true };
  });
  s.rngCursor = rng.state();
  // The one new-offer stamp (the binned offers replaced stamped ones). The slot enchants land after, in the
  // refresh's `applyShopRefreshed`.
  stampNewShopOffers(s, s.shop.filter((o) => !prior.has(o)), { onRefresh: true, cia: true });
}

/**
 * The board the *next* combat will serve: a wave-matched real opponent from the pool (same development stage),
 * or null when the pool is empty (→ the procedural threat). Pure + deterministic — the opponent frame previews
 * it during recruit, and `faceOmen` resolves exactly this.
 */
// Rune of the Summit's pay turns live with the other turn countdowns (R-TEXT-TURN-PIPS-01); re-exported for old importers.
export { SUMMIT_TURNS } from './turnCountdown';
/** No-repeat window: the player never faces the same opponent within this many rounds (owner rule 2026-07-15). */
const NO_REPEAT_ROUNDS = 4;

/** The loss-streak softener is armed for the NEXT pick iff the streak is long enough AND it hasn't already
 *  influenced a pick this streak (once per streak — owner call 2026-07-18). Spent at the boundary pin. */
function streakSoftenerLosses(s: RunState): number {
  const losses = s.lossStreak ?? 0;
  return losses >= MATCHMAKING.streak.after && !s.streakSoftened ? losses : 0;
}

export function nextOpponent(s: RunState): BoardSnapshot | null {
  // THE PIN WINS (reload-divergence fix, revived 2026-07-18): once this wave's opponent is stamped into
  // `servedBoards` (on the first recruit action of the turn — see the reduce() boundary — or at faceOmen),
  // every reader serves it verbatim: the recruit preview, the fight, and a reloaded session. Key-presence
  // check, not truthiness — a NULL pin means "this wave fought the procedural threat" and stays procedural.
  if (s.servedBoards && s.wave in s.servedBoards) return s.servedBoards[s.wave] ?? null;
  // Match on WAVE (same development stage — see pickOpponent). Power (captured at TURN START, so the
  // telegraphed foe stays fixed as you shop) is the fairness tiebreak among same-wave boards.
  // No-repeat: exclude the identities of the boards fought in the last NO_REPEAT_ROUNDS waves (recorded in
  // `servedBoards` by the pinning pass). Deterministic — the recruit preview and the actual serve read the same
  // fixed history, so they still agree.
  const exclude = new Set<string>();
  for (let w = s.wave - 1; w >= s.wave - NO_REPEAT_ROUNDS && w >= 1; w--) {
    const b = s.servedBoards?.[w];
    if (b) exclude.add(oppKey(b));
  }
  return pickOpponent(s.wave, s.turnStartPower, makeRng(mixSeed(s.seed, s.wave, TAG.ENEMY)), undefined, exclude, streakSoftenerLosses(s), setIdOf(s));
}

/** The normal game's loss-damage cap by round (`lossCap.ts`, a dependency-free module so the Versus resolver bundle
 *  shares it). Re-exported here, where every caller already imports it from. */
export { lossDamageCap };

/** The loss cap for `round` under a lobby's rules: its own `lossCaps` table when it has one (Gauntlet), else the
 *  normal game's `lossDamageCap`. The ONE cap every reader asks — the reducer's fight, the lobby settle, the
 *  odds probe and the HUD — so a mode with its own caps can't have two of them disagree. */
export function roundLossCap(rules: Pick<LobbyRules, 'lossCaps' | 'capLift'> | undefined, round: number, seatsAlive?: number): number {
  const caps = rules?.lossCaps;
  if (!caps) {
    // A lobby's cap LIFTS early (R-LOSS-CAP-LIFT-01): the solo rule (4 or fewer seats alive) unless its rules carry their
    // own (`capLift`: Versus from round 12, Ranked Duos at 2 teams). No lobby (a lone run) = the round table only.
    return rules ? modeLossCap(rules.capLift ?? SOLO_CAP_LIFT, round, seatsAlive) : lossDamageCap(round);
  }
  const cap = caps[round - 1];
  return cap === null || cap === undefined ? Infinity : cap;
}

/** Seats still in a lobby (the player's included), the count the solo cap lift reads; undefined with no lobby. */
export const seatsAliveOf = (lobby: { seats: readonly { alive: boolean }[] } | null | undefined): number | undefined =>
  lobby ? lobby.seats.filter((s) => s.alive).length : undefined;

/** `roundLossCap` for a run's current round, with its table's seats alive. */
export const runLossCap = (run: Pick<RunState, 'lobby' | 'wave'>): number => roundLossCap(run.lobby?.rules, run.wave, seatsAliveOf(run.lobby));

/** Practice-BOT damage multiplier by difficulty (1 = every other mode, untouched). The stock face-damage formula
 *  tops out around 13 even against a tier-6 full board, which made bot games drag (owner ask 2026-08-25); this
 *  scales what a lost round costs so a sandbox game resolves in a sane number of rounds. Bots only — a Practice
 *  run against recorded PLAYERS keeps the normal numbers. */
export function practiceBotDamageMult(s: Pick<RunState, 'mode' | 'practiceConfig'>): number {
  if (s.mode !== 'practice' || s.practiceConfig?.opponents !== 'bots') return 1;
  return botDamageMultFor(s.practiceConfig.botDifficulty);
}

/** Merge a flat list of buffs by source (summing ±atk/±hp + count) — used to carry the inspect
 *  breakdown through a triple. */
function mergeBuffs(buffs: CardBuff[]): CardBuff[] {
  const out: CardBuff[] = [];
  for (const b of buffs) {
    const e = out.find((x) => x.source === b.source);
    if (e) { e.attack += b.attack; e.health += b.health; e.count += b.count; }
    else out.push({ ...b });
  }
  return out;
}

/** The inspect-panel row that tops a Gilded minion back up to its base Gilded stats when the copies' net change
 *  for a stat was negative (R-GILD-STATS-01's floor). */
export const GILD_FLOOR_SOURCE = 'Gilded minimum';

/**
 * A Gilded minion's stats from the copies that combined (R-GILD-STATS-01, owner 2026-12-01: "It needs to follow
 * battlegrounds logic"): its base Gilded stats (double the card's printed base) plus the stat changes of EVERY copy
 * that went in, added together. Attack and Health are separate, and a stat whose net change is negative is ignored,
 * so the Gilded minion never falls below its base Gilded stats. Three 200/200 copies of a 3/3 → 6/6 + 3×197 =
 * 597/597; three fresh 3/3s → 6/6; a −2/−2 copy, a +7/+7 copy and a plain one → 6/6 + 5/5.
 *
 * The base is the card's PRINTED base (`def.attack` / `def.health`). A run board instance has no per-instance base
 * field: every body is minted at the def's stats plus its creation auras (`conjuredStats`: the per-card run buff,
 * the Undead / Health buy auras), and those auras are stat changes the copy carries, exactly as Battlegrounds treats
 * a buffed copy. So `copy − printed base` is each copy's change, whatever minted it. TWO EXCEPTIONS (owner 2026-12-24): the
 * Undead Aura counts once (R-GILD-AURA-ONCE-01) and a Spear Warden's death bonus exactly twice (R-SPEARWARDEN-GILD-01).
 *
 * The buff breakdown merges EVERY copy's ledger, so the inspect panel still adds up to the stats. In the floor case
 * (a net negative change) the ledger would sum below the stats; a `GILD_FLOOR_SOURCE` row records the top-up. Shared
 * by every triple route through `combineIntoGolden`.
 */
export function goldenStatsFromCopies(
  def: Pick<CardDef, 'attack' | 'health'> & Partial<Pick<CardDef, 'name' | 'effects'>>,
  copies: readonly Pick<BoardCard, 'attack' | 'health' | 'buffs'>[],
  enchant: { attack: number; health: number } = { attack: 0, health: 0 },
  undeadAura = 0,
): { attack: number; health: number; buffs: CardBuff[] } {
  // SPEAR WARDEN (owner 2026-12-24, R-SPEARWARDEN-GILD-01): its death bonus belongs to the CARD, not to a copy, so it is
  // lifted off every copy and the Gilded one wears it exactly twice, however many copies went in.
  const x = enchantMul(def.effects ? { effects: def.effects } : undefined, true);
  const own = x > 1 ? enchant : { attack: 0, health: 0 };
  // THE UNDEAD AURA (owner + Mike 2026-12-24, R-GILD-AURA-ONCE-01): the part baked into each copy's Attack is the run's, not the
  // copy's, so it comes off every copy and goes back on ONCE. A copy that never took it (a Subject 1) has none to give.
  const soulsOf = (c: Pick<BoardCard, 'attack'>): number => Math.min(undeadAura, Math.max(0, c.attack - def.attack - own.attack));
  const souls = undeadAura > 0 ? Math.max(0, ...copies.map(soulsOf)) : 0;
  const netA = copies.reduce((n, c) => n + (c.attack - def.attack - own.attack - (undeadAura > 0 ? soulsOf(c) : 0)), 0);
  const netH = copies.reduce((n, c) => n + (c.health - def.health - own.health), 0);
  const buffs = mergeBuffs(copies.flatMap((c) => (c.buffs ?? []).filter((b) => (x === 1 || b.source !== def.name) && (undeadAura <= 0 || b.source !== UNDEAD_AURA_ROW))));
  if (souls > 0) buffs.push({ source: UNDEAD_AURA_ROW, attack: souls, health: 0, count: 1 });
  if (own.attack > 0 || own.health > 0) buffs.push({ source: def.name!, attack: own.attack * x, health: own.health * x, count: 1 });
  const floorA = Math.max(0, -netA), floorH = Math.max(0, -netH);
  if (floorA > 0 || floorH > 0) buffs.push({ source: GILD_FLOOR_SOURCE, attack: floorA, health: floorH, count: 1 });
  return { attack: def.attack * 2 + Math.max(0, netA) + own.attack * x + souls, health: def.health * 2 + Math.max(0, netH) + own.health * x, buffs };
}

/**
 * The per-instance CARRIED bonuses a Gilded minion inherits from EVERY copy that combined (owner 2026-12-01: "make
 * sure rubies and that style 'carrying' buff also comes over"; Battlegrounds: every enchantment of every copy).
 * Rubies themselves need nothing here: a Ruby lands as stats plus a 'Ruby' ledger row (and its keyword), which
 * `goldenStatsFromCopies` and the keyword union already carry from all copies. This covers the other carried fields:
 *  - additive banks and tallies SUM: `impBank` (Ashen Heir), `attachments` (welded count), `eotBonus` (Ritualist's
 *    face-value escalation), `sellBonus` (Trail Forager / Starpath Vendor, still under the Vendor's cap),
 *    `rallySpreadAtk` (Sunmane Herald), `chefGranted` (Chef Gary's this-turn hand-out);
 *  - sets UNION: `addedTribes` (Anomaly Reactor), `tempGrants` (next-combat grants on display);
 *  - flags OR: `allTribes`, and the one-combat enchants `bloodlust` / `bloodlustRally` / `partingCry`;
 *  - grafted effects (`grantedEffects`): the copies' shared standing grafts once (a rune graft every copy carries),
 *    plus every graft a copy earned on its own (a copied Echo): per distinct graft, `min + sum(count - min)`;
 *  - `copiedEcho` (Gravetwin's pending copied Echo): every copy's, concatenated.
 * NOT merged, on purpose: per-turn / per-pass latches (they restart, as before), hand locks and spell-only fields (a
 * triple never takes them), `sellOverride` (Bargain Bin's 0-Gold malus is not a buff), `closedCasket` / `resummon`
 * (a destroy mark, not a buff), `echoStripped`, `bloodbinderMode` (a turn toggle, taken from the first copy).
 */
export function gildCarriedMerge(def: Pick<CardDef, 'effects'>, combined: readonly BoardCard[]): Partial<BoardCard> {
  const out: Partial<BoardCard> = {};
  const sum = (f: (c: BoardCard) => number | undefined): number => combined.reduce((n, c) => n + (f(c) ?? 0), 0);
  const impA = sum((c) => c.impBank?.attack), impH = sum((c) => c.impBank?.health);
  if (impA || impH) out.impBank = { attack: impA, health: impH };
  const attachments = sum((c) => c.attachments);
  if (attachments > 0) out.attachments = attachments;
  const eotBonus = sum((c) => c.eotBonus);
  if (eotBonus > 0) out.eotBonus = eotBonus;
  const vendorCap = def.effects.find((e) => e.do === 'orbitSellValue')?.params as { cap?: number } | undefined;
  const sellBonus = Math.min(vendorCap ? Number(vendorCap.cap ?? 3) : Infinity, sum((c) => c.sellBonus));
  if (sellBonus > 0) out.sellBonus = sellBonus;
  const spread = sum((c) => c.rallySpreadAtk);
  if (spread > 0) out.rallySpreadAtk = spread;
  const chef = sum((c) => c.chefGranted);
  if (chef > 0) out.chefGranted = chef;
  const tribes = [...new Set(combined.flatMap((c) => c.addedTribes ?? []))];
  if (tribes.length > 0) out.addedTribes = tribes;
  const grants = combined.flatMap((c) => c.tempGrants ?? [])
    .filter((g, i, all) => all.findIndex((x) => x.label === g.label && x.keyword === g.keyword) === i);
  if (grants.length > 0) out.tempGrants = grants;
  if (combined.some((c) => c.allTribes)) out.allTribes = true;
  if (combined.some((c) => c.bloodlust)) out.bloodlust = true;
  if (combined.some((c) => c.bloodlustRally)) out.bloodlustRally = true;
  if (combined.some((c) => c.partingCry)) out.partingCry = true;
  const mode = combined.find((c) => c.bloodbinderMode)?.bloodbinderMode;
  if (mode) out.bloodbinderMode = mode;
  // Grafts: count each distinct graft per copy; the count every copy shares is a standing graft (kept once), the rest
  // was earned by that copy (kept, summed).
  const keyOf = (e: EffectDef): string => JSON.stringify(e);
  const counts = combined.map((c) => {
    const m = new Map<string, number>();
    for (const e of c.grantedEffects ?? []) m.set(keyOf(e), (m.get(keyOf(e)) ?? 0) + 1);
    return m;
  });
  const grafted: EffectDef[] = [];
  const seen = new Set<string>();
  for (const e of combined.flatMap((c) => c.grantedEffects ?? [])) {
    const k = keyOf(e);
    if (seen.has(k)) continue;
    seen.add(k);
    const per = counts.map((m) => m.get(k) ?? 0);
    const base = Math.min(...per);
    const n = base + per.reduce((t, x) => t + (x - base), 0);
    for (let i = 0; i < n; i++) grafted.push({ ...e, ...(e.params ? { params: { ...e.params } } : {}) });
  }
  if (grafted.length > 0) out.grantedEffects = grafted;
  const echoes = combined.flatMap((c) => c.copiedEcho ?? []);
  if (echoes.length > 0) {
    out.copiedEcho = echoes.map((e) => ({ ...e, ...(e.params ? { params: { ...e.params } } : {}) }));
    out.copiedEchoName = [...new Set(combined.map((c) => c.copiedEchoName).filter((n): n is string => !!n))].join(', ');
  }
  return out;
}

/** Whether a Magnetic minion can weld onto a target minion: they must share a tribe, counting BOTH
 *  cards' tribes. So Cling Drone (Mech) → any Mech *including* Heckbinder (Demon/Mech); Heckbinder
 *  → a Mech or a Demon; and a Mech-magnetic card can attach onto Heckbinder because it's also a Mech. */
export function magnetizesTo(magneticCardId: string, targetCardId: string, targetAddedTribes?: Tribe[], targetAllTribes?: boolean): boolean {
  const m = CARD_INDEX[magneticCardId];
  const t = CARD_INDEX[targetCardId];
  if (!m || !t) return false;
  // universalTribe Magnetic cards (Chaos Attachment) can weld onto any non-neutral target (or another all-type).
  if (m.universalTribe) return t.tribe !== 'neutral' || !!t.universalTribe || !!targetAllTribes;
  // A universalTribe HOST (CardDef flag) or an Anomaly-Reactor "All" instance counts as every tribe (incl. Mech),
  // so it accepts any Magnetic — e.g. a normal Mech magnetic welding onto it.
  if (t.universalTribe || targetAllTribes) return true;
  const mag: Tribe[] = [m.tribe, m.tribe2].filter((x): x is Tribe => !!x);
  // Anomaly Reactor: a spell-added instance tribe (Mech) makes the host a valid weld target too.
  const tgt: Tribe[] = [t.tribe, t.tribe2, ...(targetAddedTribes ?? [])].filter((x): x is Tribe => !!x);
  return mag.some((x) => tgt.includes(x));
}

/**
 * The run-loop state machine as a pure reducer: `(state, action) => state`
 * (handoff C.6). Never mutates its input — returns the same reference for a
 * no-op (invalid action) and a fresh state for a real transition. Recruit-phase
 * card effects live in `recruit.ts` (RECRUIT_FACTORIES); combat-time effects in
 * `@game/core`.
 */
/** Recruit actions a quest objective can watch → the objective event they count. `buyQuest` is deliberately
 *  absent (buying a quest isn't a "buy" objective). */
const QUEST_TICK_EVENTS: Partial<Record<Action['type'], QuestObjectiveEvent>> = {
  play: 'play', roll: 'roll', // `buy` + `sell` are handled separately (tribe-narrowed: "Buy N Beasts" / "Sell N Mechs")
};

// The odds probe (200 Monte Carlo sims) moved to `odds.ts` (`computeCombatOdds`) — deferred to UI idle
// time since 2026-08-01; faceOmen only stashes `oddsInput` now.

/** Take Discover option `index` into the hand — the ONE take path, shared by the player's click
 *  (`case 'discover'`) and the combat auto-pick (a Discover spell cast mid-fight grants a random choice,
 *  owner ruling 2026-08-08). Returns false when the pick can't resolve (bad index / unknown card); the
 *  full hand is a legitimate forfeit and still counts as taken. */
function takeDiscoverPick(s: RunState, index: number): boolean {
  // A team gift the PICK itself caused (Monstrocity, "when you Discover this") streams from the option card, not from
  // the new hand card that is not on screen yet (R-DUOS-PASS-FLIGHT-01). Presentation only.
  const sent = s.duos?.outbox.length ?? 0;
  const before = s.duos ? onScreenUids(s) : null;
  const ok = takeDiscoverPickInner(s, index);
  if (ok) ancientOnDiscoverAny(s); // ANCIENT OF BONDS × Re-Pete: every Discover improves your spells (a no-op unless picked)
  if (before) restampBornSrc(s, sent, before, { discover: index });
  return ok;
}

/** The uids of every card on the screen right now (hand, board, Shop). */
const onScreenUids = (s: RunState): Set<string> => new Set([...s.hand, ...s.board, ...s.shop].map((c) => c.uid));

/** R-DUOS-PASS-FLIGHT-01 (presentation only): the TEAM GIFTS from `from` on whose `src` names nothing that was on
 *  screen before the action (none, or a card the action itself made) start from `src` instead. A card pass keeps its
 *  own (Matchmaker's option) or none (the card itself leaves from where it stood: Handout, CueBee). */
/** A reload's replay of an effect pass (R-DUOS-PASS-RESTORE-EFFECT-01): see the `restoreEffectPass` action. */
function restoreEffectPass(state: RunState, a: Extract<Action, { type: 'restoreEffectPass' }>): RunState {
  if (!state.duos) return state;
  const s = duosDraft(state);
  // A MAGIC HAT COPY (R-DUOS-MAGICIAN-01): the Magician kept the card they bought, so nothing leaves. The copy the
  // teammate holds counts against this turn's cap again and the hat starts over; the entry is put back as delivered.
  // CINDY'S GOLDEN GRATITUDE (R-DUOS-CINDY-01): `arm` = my own arm row (Cindy's run is armed again, the charge spent);
  // `pay` = the copy my buy sent (my teammate's arm is spent; nothing leaves my run, I keep the minion).
  if (a.gratitude === 'arm') return restoreGratitudeArm(s) ? s : state;
  if (a.gratitude === 'pay') return restoreGratitudePay(s, a.cardId, a.uid) ? s : state;
  if (a.hat) {
    const def = CARD_INDEX[a.cardId];
    if (!def || !restoreMagicHatSend(s)) return state;
    const card: BoardCard = { uid: a.uid, cardId: def.id, tribe: def.tribe, attack: def.attack, health: def.health, keywords: [...def.keywords], golden: false };
    s.duos!.outbox.push({ seq: s.duos!.outbox.length, wave: s.wave, card, from: 'hand', index: -1, paid: 0, via: 'sale', hat: true, restored: true });
    return s;
  }
  const power = a.power != null ? { slot: a.power, paid: a.paid ?? 0 } : undefined;
  const bi = s.board.findIndex((c) => c.uid === a.uid && c.cardId === a.cardId);
  if (bi >= 0) {
    const sale = a.via === 'sale'; // Salesman of the Year may carry a Golden minion
    if (!effectPassCard(s, s.board.splice(bi, 1)[0]!, 'board', bi, { power, restored: true, ...(sale ? { via: 'sale' as const, allowGolden: true } : {}) })) return state;
  } else {
    const offer = passariaTarget(s, a.uid);
    if (offer?.cardId !== a.cardId || !passMinionToTeammate(s, offer, power, true)) return state;
  }
  if (power) {
    if (power.paid > 0) spendGold(s, Math.min(s.embers, power.paid));
    const perTurn = power.slot === 0 ? activePowers(s)[0]?.usesPerTurn : undefined;
    if (power.slot === 1) s.heroReady2 = false;
    else if (perTurn) {
      // A power with a per-turn budget (Ancient of Time x Priestess: twice a turn) counts the replayed use, as a press does.
      s.heroUsesThisTurn = (s.heroUsesThisTurn ?? 0) + 1;
      if (s.heroUsesThisTurn >= perTurn) s.heroReady = false;
    } else s.heroReady = false;
  }
  return s;
}

function restampBornSrc(s: RunState, from: number, onScreen: ReadonlySet<string>, src: DuosPassSource): void {
  const out = s.duos?.outbox;
  if (!out) return;
  for (let i = from; i < out.length; i++) {
    if (!out[i]!.team) continue;
    const cur = out[i]!.src;
    if (!cur || ('uid' in cur && !onScreen.has(cur.uid))) out[i]!.src = src;
  }
}

/** A play / buy: its sends start from the card acted on (a bought card takes a fresh uid; a bare cast names none). */
function stampActedSrc(prev: RunState, next: RunState, uid: string): void {
  restampBornSrc(next, prev.duos?.outbox.length ?? 0, onScreenUids(prev), { uid });
}

function takeDiscoverPickInner(s: RunState, index: number): boolean {
  // DUOS-ONLY CARDS (R-DUOS-CARDS-05): the open Discover's Duos rider, consumed by this pick (each open sets its own).
  const rider = s.discoverDuos;
  s.discoverDuos = undefined;
  // Matchmaker: the pick is PASSED to the teammate (an effect pass: free, counts as a pass) instead of joining the hand.
  if (rider === 'pass' && s.duos) {
    const passed = takeDiscoverPickAsPass(s, index);
    if (passed !== null) return passed;
  }
  const options = [...(s.discover ?? [])];
  const ok = takeDiscoverPickCore(s, index);
  // Disco: every option NOT taken goes to the teammate's hand (a gift each, landed and resolved by their run).
  if (ok && rider === 'rest') {
    // Each streams from its own option card on screen (R-DUOS-PASS-FLIGHT-01).
    options.forEach((other, i) => { if (i !== index && CARD_INDEX[other]) queueTeamEffect(s, { kind: 'gift', cardId: other, count: 1 }, undefined, { discover: i }); });
  }
  // Double Down (Duos batch 2, R-DUOS-CARDS-06): you keep the pick, the teammate gets a copy of it (a gift landed by their
  // run), streaming from the option you took (R-DUOS-PASS-FLIGHT-01).
  if (ok && rider === 'copy' && s.duos) {
    const picked = options[index];
    if (picked && CARD_INDEX[picked]) queueTeamEffect(s, { kind: 'gift', cardId: picked, count: 1 }, undefined, { discover: index });
  }
  return ok;
}

/** Matchmaker's pick, passed: the discovered minion is built as a hand pick would be (this run's card buffs, the pool
 *  copy taken) and goes out through THE effect pass. Null = not passable (a spell / Ruby option, a Gilded Discover: a
 *  Golden card is never passed): the caller hands it over normally instead. */
function takeDiscoverPickAsPass(s: RunState, index: number): boolean | null {
  const id = s.discover?.[index];
  const def = id ? CARD_INDEX[id] : undefined;
  if (!def) return false;
  if (def.spell || def.ruby || s.discoverGolden) return null;
  const card: BoardCard = {
    uid: `b${s.uidSeq++}`,
    cardId: def.id,
    tribe: def.tribe,
    ...conjuredStats(s, def, cardBuff(s, def.id)),
    keywords: [...def.keywords],
    golden: false,
  };
  takeFromPool(s, def.id);
  if (!effectPassCard(s, card, 'hand', s.hand.length, { src: { discover: index } })) { s.uidSeq--; return null; }
  return true;
}

function takeDiscoverPickCore(s: RunState, index: number): boolean {
  const id = s.discover?.[index];
  const def = id ? CARD_INDEX[id] : undefined;
  if (!def) return false;
  // ANCIENT OF TIME × Braum: Investment's pick is the minion copied each Start of Turn. Also consumes the open Discover's
  // Ancient origin (`ancientTag`) for the pick below, and records Disco Dan's Setlist picks.
  const ancientTag = ancientOnDiscoverPick(s, def.id);
  // Albus (Empowerment): this pick REPLACES a Shop offer instead of joining the hand — the offer "turns into"
  // the chosen card. Handled before the hand path because none of the hand-only modifiers (locks, borrowed,
  // gilded, set-stats) mean anything to a Shop offer: it is still unbought, and gets its treatment on purchase.
  if (s.discoverIntoShopUid) {
    const idx = s.shop.findIndex((o) => o.uid === s.discoverIntoShopUid);
    if (idx >= 0) {
      returnToPool(s, s.shop[idx]!.cardId); // the displaced offer goes back, exactly like a reroll
      takeFromPool(s, def.id);
      s.shop[idx] = { uid: `s${s.uidSeq++}`, cardId: def.id, contraband: true }; // flagged so the UI flashes it
      stampNewShopOffers(s, [s.shop[idx]!], { onRefresh: false, cia: true, inPlace: true }); // the one new-offer stamp
      // ANCIENTS × Albus (a no-op unless the run has them): Death's Rise, Fortune's 0 Gold, Genesis' copy to hand.
      ancientOnEmpowerPick(s, def, s.shop[idx]);
      return true;
    }
    // The offer is gone (bought or rerolled behind a queued Discover) — fall through and grant to hand rather
    // than silently dropping the pick.
  }
  // A discovered RUBY (Prismatic Pick's "Discover a Ruby", owner Ruby batch 2026-09-24) is MINTED, not conjured:
  // `mintRubies` bakes the run's live Ruby strength (base + `rubyBonus`) the way every other Ruby arrives, and
  // fires the get-a-Ruby watchers. Conjuring it would hand over a flat printed 1/1 that ignores your Ruby power.
  if (def.ruby) {
    mintRubies(s, 1, def.id);
    return true;
  }
  // An Empowerment pick whose offer was gone (the fall-through above) still counts as an Empowerment Discover.
  const empowered = !!s.discoverIntoShopUid;
  // The hand is a hard 10-card cap: a Discover into a full hand adds nothing (the pick is forfeit rather
  // than over-capping). Only claim a pool copy when the card is actually taken.
  if (s.hand.length < handCap(s)) {
    // THE ONE PICK BODY (`buildDiscoverPick`): the creation stats, the locks / borrowed / set stats / Gilded / granted
    // keywords / extra casts riders, and the Ancient grants (Keshi × War, Quillen × Death, Disco Dan, Underdweller),
    // shared with the Discover's preview of each option (`discoverOfferCard`) so what the offer shows is what you get.
    const taken = buildDiscoverPick(s, index, { uid: `b${s.uidSeq++}`, tag: ancientTag, commit: true })!;
    ancientOnDiscoverTaken(s, ancientTag, taken); // what only a real pick records (Disco Dan × Genesis)
    s.hand.push(taken);
    takeFromPool(s, def.id); // a discovered copy leaves the shared pool (so selling it returns)
    if (empowered) ancientOnEmpowerPick(s, def, undefined, taken);
    ancientAfterDiscoverTaken(s, ancientTag, taken); // UNDERDWELLER × ANCIENT OF GENESIS: + a plain copy of an option not picked
    fireSelfObtained(s, taken); // DUOS (Monstrocity): "When you Discover this, your teammate gets a copy.
  }
  // RUNE OF EMPTY HANDS (Set 3 batch 2): the pick's CARD joins the run's free-Equipment list — its Equipment costs
  // 0 for the run, sold and re-bought included (owner note 2026-09-16: by card). Consumed by this pick, taken or
  // forfeit to a full hand alike.
  if (s.discoverEquipFree) {
    s.discoverEquipFree = undefined;
    if (equipmentOf(def)) {
      procRuneId(s, 'rune_empty_hands');
      if (!(s.equipmentFreeCards ??= []).includes(def.id)) s.equipmentFreeCards.push(def.id);
      // …and PERMANENTLY Amplified (owner 2026-09-18): read beside the per-id stack at every activation, never spent.
      if (!(s.equipmentAmplifiedCards ??= []).includes(def.id)) s.equipmentAmplifiedCards.push(def.id);
    }
  }
  // (Rune of Draconic Curiosity paid here on a Dragon DISCOVER pick until balance 9/23; it now pays on a Dragon
  // BUY — see the reducer's buy branch.)
  return true;
}

/**
 * Auto-resolve any Discover raised by an END-OF-TURN trigger (e.g. Moira replaying a Discover Shout like Black
 * Belt Brian) — grant a RANDOM pick from each pool WITHOUT opening the interactive picker (owner ruling
 * 2026-08-11). The shop is mid-transition to combat here, so a window would block the hand-off and read as a
 * bug. Mirrors the mid-combat Discover auto-grant in `settleCombat`: the offer is still BUILT by the real
 * `openDiscover` (same pools / tier rules / rng stream), only the CHOICE is rolled instead of asked, landing
 * through the same `takeDiscoverPick` a clicked Discover uses. Drains the queue too, so several EoT discovers
 * (two Brians via a Moira) all resolve.
 */
function autoResolveEotDiscovers(s: RunState): void {
  const clearDiscoverState = (): void => {
    s.discover = undefined;
    s.discoverLockTier = undefined; s.discoverLockGold = undefined; s.discoverLockWave = undefined;
    s.discoverBorrowed = undefined; s.discoverGolden = undefined; s.discoverSetStats = undefined; s.discoverExtraCasts = undefined;
    s.discoverDuos = undefined;
  };
  let guard = 0;
  while ((s.discover?.length || (s.discoverQueue?.length ?? 0) > 0) && guard++ < 20) {
    if (!s.discover?.length) {
      const spec = s.discoverQueue?.shift();
      if (!spec) break;
      openDiscover(s, spec); // the low-level opener sets s.discover directly (no modal/queue check)
    }
    if (s.discover?.length) {
      const rng = makeRng(s.rngCursor);
      const pick = rng.int(s.discover.length);
      s.rngCursor = rng.state();
      // Wrap ONLY the hand-grant in a beat so the discovered card emits `cardGranted` and coalesces into the
      // hand during End-of-Turn playback (owner report 2026-08-14). The rng pick above stays outside the wrap,
      // so the stream position — and the card chosen — is byte-identical to before.
      withEotDiscoverGrantBeat(s, () => takeDiscoverPick(s, pick));
    }
    clearDiscoverState();
  }
}

/**
 * BEAT SYSTEM (PR 3) — `reduce` plus a presentation batch. The gameplay result is byte-for-byte what plain
 * `reduce` produces (the collector only records; it never touches state — see the equivalence test); the batch
 * is the source-attributed trigger/consequence timeline for this action, or null when `capture` is off.
 *
 * `capture` is passed by the caller (the sim package is env-agnostic): the UI store passes `import.meta.env.DEV`
 * so production and headless callers keep the zero-alloc NOOP path. Bots, balance tools and tests keep calling
 * plain `reduce`.
 */
export function reduceWithPresentation(
  state: RunState,
  action: Action,
  capture = false,
): { state: RunState; batch: PresentationBatch | null } {
  if (!capture) return { state: reduce(state, action), batch: null };
  // `faceOmen` runs End of Turn then hands off to combat — tag its batch `endOfTurn` so the viewer groups it
  // correctly; every other recruit action is `recruit`. (Per-trigger phase is set at each emit site too.)
  const phase = action.type === 'faceOmen' ? 'endOfTurn' : 'recruit';
  const collector = makeCollector(action.type, phase);

  // CHOREOGRAPHER PR 22 — hero powers emit, ALL of them, at the one chokepoint every activation passes
  // through. Wrapping the ACTION here rather than surgery inside the 140-line `case 'heroPower'` means every
  // power current and future is covered by construction, a rejected click (locked / unaffordable / passive
  // kind) emits nothing because the reducer returned the same state, and anything the power triggers
  // internally (Myra replaying a Battlecry → `withPlayTrigger`) nests under the hero's beat automatically.
  if (action.type === 'heroPower') {
    const hero = getHero(state.heroId);
    let next: RunState = state;
    // BEAT CONSERVATION (Doc Bot `beatConservation`, 2026-09-11): anything the power triggers INTERNALLY opens
    // its own nested scope and emits its own consequences (Djinn's replayAllEndOfTurn → every End-of-Turn
    // effect → Arnold's Beefy cast). The whole-action diff below saw the same window and emitted them AGAIN —
    // Arnold read +16/+16 for a real +8/+8, each Lasso steal previewed twice: the Rope Wrangler class
    // (#1374) on the hero rail. The tap records what the nested scopes claimed so the diff emits only the
    // RESIDUAL — what the power did that no child scope already announced.
    const nested: ConsequenceDraft[] = [];
    const tap: PresentationCollector = { ...collector, emit: (d) => { nested.push(d); collector.emit(d); } };
    withActiveCollector(tap, () => {
      const handle = collector.beginTrigger({
        phase: 'recruit',
        source: { kind: 'hero', id: state.heroId, label: hero.name, side: 'player' },
        trigger: hero.power.kind,
        ...beatIdentity(`hero:${state.heroId}:${hero.power.kind}`),
      });
      next = reduce(state, action);
      // Consequences by DIFF of two immutable states — the same technique the End-of-Turn primitive and the
      // quest-reward wrap use, because a power moves stats, hand, board and Gold through many helpers and
      // instrumenting each would be that many chances to miss one. Pure: reads both states, mutates neither.
      if (next !== state) emitHeroPowerDiff(collector, state, next, nested);
      collector.endTrigger(handle);
    });
    // A rejected click resolved to the same state — discard the lone trigger rather than announcing a
    // moment in which nothing happened.
    return next === state ? { state, batch: null } : { state: next, batch: collector.finish() };
  }

  const next = withActiveCollector(collector, () => reduce(state, action));
  return { state: next, batch: collector.finish() };
}

/** The visible results of a hero power, read off (before, after), MINUS what `nested` scopes already claimed
 *  (see the tap above). Anything not diffed here still has its MOMENT (the trigger above) — it just carries
 *  no itemized consequence yet. */
function emitHeroPowerDiff(collector: PresentationCollector, before: RunState, after: RunState, nested: readonly ConsequenceDraft[] = []): void {
  // What the children claimed, folded per uid / per key — the residual is (actual − claimed).
  const claimedStat = new Map<string, { a: number; h: number }>();
  const claimedUid = { granted: new Set<string>(), summoned: new Set<string>(), destroyed: new Set<string>(), keyword: new Set<string>(), shop: new Map<string, { a: number; h: number }>() };
  let claimedGold = 0, claimedMaxGold = 0;
  for (const d of nested) {
    switch (d.type) {
      case 'statsChanged': case 'rubyPlayed': {
        if (!d.target.uid) break;
        const cur = claimedStat.get(d.target.uid) ?? { a: 0, h: 0 };
        cur.a += d.attack ?? 0; cur.h += d.health ?? 0;
        claimedStat.set(d.target.uid, cur);
        break;
      }
      case 'cardGranted': if (d.target.uid) claimedUid.granted.add(d.target.uid); break;
      case 'cardSummoned': if (d.target.uid) claimedUid.summoned.add(d.target.uid); break;
      case 'cardDestroyed': if (d.target.uid) claimedUid.destroyed.add(d.target.uid); break;
      case 'keywordChanged': if (d.target.uid) claimedUid.keyword.add(`${d.target.uid}|${d.keyword}|${d.gained}`); break;
      case 'shopChanged': {
        if (d.change !== 'buffed' || !d.target.uid) break;
        const cur = claimedUid.shop.get(d.target.uid) ?? { a: 0, h: 0 };
        cur.a += d.attack ?? 0; cur.h += d.health ?? 0;
        claimedUid.shop.set(d.target.uid, cur);
        break;
      }
      case 'resourceChanged':
        if (d.resource === 'gold') claimedGold += d.amount;
        else if (d.resource === 'maxGold') claimedMaxGold += d.amount;
        break;
      default: break;
    }
  }
  const statOf = new Map([...before.board, ...before.hand].map((c) => [c.uid, { a: c.attack, h: c.health }] as const));
  const handBefore = new Set(before.hand.map((c) => c.uid));
  const boardBefore = new Set(before.board.map((c) => c.uid));
  for (const c of [...after.board, ...after.hand]) {
    const was = statOf.get(c.uid);
    if (!was) continue;
    const claimed = claimedStat.get(c.uid) ?? { a: 0, h: 0 };
    const da = c.attack - was.a - claimed.a;
    const dh = c.health - was.h - claimed.h;
    if (da === 0 && dh === 0) continue;
    const zone = after.hand.some((h) => h.uid === c.uid) ? 'hand' as const : 'board' as const;
    collector.emit({ type: 'statsChanged', target: { zone, uid: c.uid, cardId: c.cardId, side: 'player' }, attack: da, health: dh, permanent: true, channel: 'ordinary' });
  }
  // Keywords a power granted (Warden's Ward) — compared per uid, emitted per keyword gained.
  const kwBefore = new Map(before.board.map((c) => [c.uid, new Set(c.keywords)] as const));
  for (const c of after.board) {
    const was = kwBefore.get(c.uid);
    if (!was) continue;
    for (const kw of c.keywords) {
      if (!was.has(kw) && !claimedUid.keyword.has(`${c.uid}|${kw}|true`)) collector.emit({ type: 'keywordChanged', target: { zone: 'board', uid: c.uid, cardId: c.cardId, side: 'player' }, keyword: kw, gained: true });
    }
  }
  for (const c of after.hand) if (!handBefore.has(c.uid) && !boardBefore.has(c.uid) && !claimedUid.granted.has(c.uid)) collector.emit({ type: 'cardGranted', target: { zone: 'hand', uid: c.uid, cardId: c.cardId, side: 'player' }, cardId: c.cardId });
  for (const c of after.board) if (!boardBefore.has(c.uid) && !handBefore.has(c.uid) && !claimedUid.summoned.has(c.uid)) collector.emit({ type: 'cardSummoned', target: { zone: 'board', uid: c.uid, cardId: c.cardId, side: 'player' }, cardId: c.cardId });
  // Bodies the power REMOVED from the board (Devourer's meal, a destroy) — the departure half the diff lacked
  // until Doc Bot's `beatConservation` lane flagged a minion leaving with no `cardDestroyed` (2026-09-11).
  // `index` = the slot it held, so the projection can play the departure where the body stood.
  before.board.forEach((c, bi) => {
    if (after.board.some((x) => x.uid === c.uid) || claimedUid.destroyed.has(c.uid)) return;
    collector.emit({ type: 'cardDestroyed', target: { zone: 'board', uid: c.uid, cardId: c.cardId, side: 'player' }, index: bi });
  });
  // Shop offers a targeted power buffed (Warden's Fortify on a tavern minion).
  const offerBefore = new Map(before.shop.map((o) => [o.uid, { a: o.atk ?? 0, h: o.hp ?? 0 }] as const));
  for (const o of after.shop) {
    const was = offerBefore.get(o.uid);
    if (!was) continue;
    const claimed = claimedUid.shop.get(o.uid) ?? { a: 0, h: 0 };
    const da = (o.atk ?? 0) - was.a - claimed.a;
    const dh = (o.hp ?? 0) - was.h - claimed.h;
    if (da > 0 || dh > 0) collector.emit({ type: 'shopChanged', change: 'buffed', target: { zone: 'shop', uid: o.uid, cardId: o.cardId, side: 'player' }, attack: da, health: dh });
  }
  const dGold = after.embers - before.embers - claimedGold;
  if (dGold !== 0) collector.emit({ type: 'resourceChanged', resource: 'gold', amount: dGold, valueAfter: after.embers });
  const maxBefore = before.maxEmbers + (before.maxGoldBonus ?? 0);
  const maxAfter = after.maxEmbers + (after.maxGoldBonus ?? 0);
  const dMax = maxAfter - maxBefore - claimedMaxGold;
  if (dMax !== 0) collector.emit({ type: 'resourceChanged', resource: 'maxGold', amount: dMax, valueAfter: maxAfter });
}

/**
 * CHOREOGRAPHER PR 9 — run a hero power inside a source-attributed trigger scope.
 *
 * Hero powers were the last whole CLASS of automatic effect emitting nothing. That is why reclassifying one
 * in the Beat Lab did nothing on screen: the tool could change a beat's declared policy, but gameplay never
 * announced the moment, so there was no beat to reclassify. The registry key is `hero:<id>:<powerKind>` —
 * keyed on the POWER, not the hero's name, so two heroes sharing a mechanic share its presentation.
 *
 * Zero-cost when nothing is capturing (the NOOP collector short-circuits before any object is built).
 */
function heroBeat(state: RunState, powerKind: string, label: string, run: () => void, chronos?: { uid: string; tick: number }): void {
  const collector = currentCollector();
  if (!collector.enabled) { run(); return; }
  collector.withTrigger(
    {
      phase: 'endOfTurn',
      source: { kind: 'hero', id: state.heroId, label, side: 'player' },
      trigger: powerKind,
      ...beatIdentity(`hero:${state.heroId}:${powerKind}`),
      ...(chronos ? { chronos } : {}),
    },
    run,
  );
}

export function reduce(state: RunState, action: Action): RunState {
  // THE DISPLAY-ONLY COMBAT PREVIEWS take a SHALLOW path (R-PERF-COMBAT-PREVIEW-01, perf 2026-11-18). They set one
  // display scalar the replay folded from the event log; nothing else on the run moves. The full path below cloned the
  // whole run for that (every board / hand / shop / lobby object got a new identity, so every unit and card on screen
  // re-rendered, 11-14 times a late fight) and ran every action-boundary sweep over a state no action had changed.
  // Before anything else in `reduce` on purpose: a preview is not a player action, so it resets no per-action scratch,
  // settles nothing and pins nothing. `settleCombat` clears every preview field, and `deserialize` does too.
  if (isCombatPreview(action)) return reduceCombatPreview(state, action);
  // Shop-buff FX are per-ACTION: reset the scratch buffer on the INPUT state BEFORE reduceCore's clone, so the
  // clone (`next`) starts empty and, after the action, holds EXACTLY this action's captures (never accumulated
  // across dispatches). For a rejected no-op reduceCore returns `state` itself → `next.recruitBuffFx` stays [].
  state.recruitBuffFx = [];
  state.aleGranted = []; // per-action scratch: which Dwarf generated an Ale this action (aleGrantSeq stays monotonic)
  state.auraFx = undefined; // same per-action scratch contract as recruitBuffFx (auraFxSeq stays monotonic)
  state.veinstormStamped = undefined; // per-action scratch: which offers Veinstorm gemmed (veinstormFxSeq stays monotonic)
  // Weld FX does NOT use the per-action scratch contract above, and must not: React BATCHES dispatches, so
  // clearing the payload here destroyed welds that had not been rendered yet. A weld followed by any other
  // click in the same frame (in real play, almost always) coalesced into ONE render whose `weldFxUids` the
  // second action had already wiped — the ring never fired. Instead, record where this action starts;
  // `stampWeldFx` replaces on its first stamp of an action and accumulates after, so the payload survives
  // until the UI reads it and still never leaks between actions.
  state.weldFxBaseSeq = state.weldFxSeq ?? 0;
  stampImproveReps(state); // Rune of Mastery: mirror the state's Improve multiplier for the stateless addBuff hook
  // Pin this wave's opponent on the FIRST recruit action of the turn (reload-divergence fix, revived
  // 2026-07-18): the pick is stamped into `servedBoards` as soon as the turn is played, so the telegraphed
  // foe survives a reload instead of being re-picked from a session-variable pool (Supabase drift / fetch
  // timing — and now ledger-weight drift too). faceOmen's own pinning stays as the fallback for a turn with
  // zero prior actions. A null pick (empty pool → procedural fallback) is never pinned — later actions
  // retry as the pool fills. Pinning while the loss-streak softener is armed SPENDS it (once per streak).
  if (state.phase === 'recruit' && !(state.wave in (state.servedBoards ?? {}))) {
    const softening = streakSoftenerLosses(state) > 0;
    const preview = nextOpponent(state);
    if (preview) {
      state.servedBoards = { ...(state.servedBoards ?? {}), [state.wave]: preview };
      if (softening) state.streakSoftened = true;
    }
  }
  // THE TWO-STEP SHOP DEATH, safety half (owner design 2026-08-28). A body that has LANDED and is dying
  // (`pendingDeath`) must never survive into another action: whatever the player does next, the death resolves
  // FIRST. `resolveShopDeath` is the UI's explicit "the landing has been on screen long enough" — every other
  // action settles it implicitly, so a bot, a test or a replay that simply keeps playing reaches exactly the
  // state a player who watched the animation reaches. The intermediate state is therefore visible ONLY to
  // whoever is looking at the screen; it can never be built on.
  if (state.pendingDeath && action.type !== 'resolveShopDeath') {
    // Same carve-out reduceCore uses: deep-clone everything but the two large read-only structures.
    const { lastCombat: lc, servedBoards: sb, ...rest } = state;
    const settled = structuredClone(rest) as RunState;
    settled.lastCombat = lc;
    settled.servedBoards = sb;
    settlePendingDeath(settled);
    state = settled;
  }
  // AN AIM STRANDED WHEN THE TURN ENDS (R-TARGET-07): the held Shout play completes on a random legal target, as a real
  // `play` (every per-play hook below runs for it), and only then does the turn end. The live game reaches End Turn with
  // the aim already cancelled (the press is a click off target); this is the path for a recording, a bot or a driver.
  const strandedAim = action.type === 'faceOmen' && !!state.pendingTarget?.shoutAim;
  if (strandedAim) {
    const pt = state.pendingTarget!;
    const held = { ...state, pendingTarget: undefined, aimPick: { uid: pt.uid } };
    const played = reduce(held, { type: 'play', uid: pt.uid, toIndex: pt.toIndex });
    state = { ...played, aimPick: undefined };
  }
  const next = reduceCore(state, action, strandedAim ? { aimSettled: true } : undefined);
  unlockedTripleSweep(state, next); // a hand card whose lock just ended can complete a triple now (R-TRIPLE-LOCKED-01)
  fewerCopiesTripleSweep(state, next); // a pick that makes a Gild need fewer copies Gilds the copies already held (R-TRIPLE-FEWER-01)
  // THE RUN'S TALLY (R-SPECTATE-GAMESOFAR-01): Refreshes, buys, sales and tier rises, by diff, for display only.
  if (next !== state) { const t = tallyAfter(state, next, action as { type: string; uid?: string }); if (t !== next.tally) next.tally = t; }
  // A HELD PLAY IS NOT A PLAY (R-TARGET-CANCEL-01): a `play` that only opened its Choose One prompt or its aim changed
  // nothing but the prompt, so no per-play hook below may hear it (they run once, when it commits). A cancelled play
  // therefore ticks no quest and no watcher. The commit is the mirror image: the `chooseOne` / `battlecryTarget` that
  // finished a held play IS that play to everything below.
  if (action.type === 'play' && next !== state
    && (next.chooseOne?.uid === action.uid || (next.pendingTarget?.deferredPlay && next.pendingTarget.uid === action.uid))) return next;
  const heldPlay = action.type === 'chooseOne' ? state.chooseOne : action.type === 'battlecryTarget' && state.pendingTarget?.deferredPlay ? state.pendingTarget : undefined;
  const committed = !!heldPlay && (next.playedThisTurn?.length ?? 0) > (state.playedThisTurn?.length ?? 0);
  return settleAction(state, committed ? { type: 'play', uid: heldPlay.uid } : action, next);
}

// ── THE MINION BUY CHAIN (owner 2026-12-03, R-SWAP-BUY-01) ─────────────────────────────────────────────────────────
// Everything a Shop MINION offer owes the run when it is BOUGHT, shared by the two minion branches of the `buy` action:
// a fresh offer, and a HELD offer (a minion you swapped into the Shop, bought back). They differ only in the PRICE (a
// held offer has its own flat buy-back price, `heldOfferPrice`) and the BODY (a held body is restored whole by
// `restoreHeldOffer`, a fresh one is built by `buildBoughtBody`). Every on-buy trigger lives here, so both fire it.
// The post-action tallies (quest buy ticks, `cardsBoughtThisTurn`, the cards-bought meters, ...) are `settleBuyTallies`.
// A SWAP is not a buy: the minion a swap brings in runs none of this (R-SWAP-BUY-01).

/** Before the body is built: TIME counts the minion buy, Tradesman × Fortune banks its free Refresh, Ayse counts an
 *  Enchanted buy. */
function minionBuyHead(s: RunState, offer: ShopCard): void {
  ancientNoteMinionBuy(s);
  ancientTradesBuy(s); // ANCIENT OF FORTUNE × Tradesman: a minion bought gains a free Refresh, right then
  ciaBuyEnchanted(s, offer); // Croupier Ayse: an Enchanted buy advances her prize counter
}

/** After payment: the buy counters that are not about price. `loyalFree` = Loyal Customer made it free. */
function minionBuyMeters(s: RunState, loyalFree: boolean): void {
  if (s.runeCadence) s.cadenceSpellOff = runeStacksOf(s, 'rune_cadence'); // buying a minion arms the spell discount (−1 per copy)
  noteLoyalCustomerBuy(s, loyalFree); // Loyal Customer (Set 2 batch): count the buy; the free one pulses the badge
  // Fried Circuits: each minion bought buffs every Mech OFFER remaining in the shop, escalating by step per
  // purchase (buy 1 → +step, buy 2 → +2·step, …). The buff bakes into the offer's atk/hp when it's bought.
  if (s.friedCircuitsStepAtk || s.friedCircuitsStepHp) {
    s.friedCircuitsBuys = (s.friedCircuitsBuys ?? 0) + 1;
    const aAtk = (s.friedCircuitsStepAtk ?? 0) * s.friedCircuitsBuys;
    const aHp = (s.friedCircuitsStepHp ?? 0) * s.friedCircuitsBuys;
    for (const o of s.shop) {
      const d = CARD_INDEX[o.cardId];
      if (defIsTribe(d, 'mech', s)) addOfferBuff(o, 'Fried Circuits', aAtk, aHp);
    }
  }
}

/** The bought body is in hand: the buy triggers and the free copies. */
function buyTriggers(s: RunState, card: CardDef, bought: BoardCard): void {
  applyOnBuy(s, bought); // buy-triggers (Broker) bake in now (handoff C.5)
  // Dupes: the FIRST minion you buy each turn is copied into your hand (a fresh base copy, run buffs baked in).
  if (s.dupeFirstBuyEachTurn && !s.dupeUsedThisTurn && s.hand.length < handCap(s)) {
    s.dupeUsedThisTurn = true;
    conjureToHand(s, CARD_INDEX[card.id] ? [CARD_INDEX[card.id]!] : [], 1);
  }
  // Rune of Transcription: the next N bought minions each come with a free extra copy — counts DOWN and
  // retires at 0. Stacks with the first-buy dupe (they are separate purchases of the same idea).
  if ((s.runeTranscription ?? 0) > 0 && s.hand.length < handCap(s)) {
    procRune(s, 'runeTranscription');
    s.runeTranscription = (s.runeTranscription ?? 0) - 1;
    if (s.runeTranscription <= 0) s.runeTranscription = undefined;
    conjureToHand(s, CARD_INDEX[card.id] ? [CARD_INDEX[card.id]!] : [], 1);
  }
}

/** Every minion buy, fresh or held: the hero quests and counters, the Duos buy hooks, the triple check, Keshi. */
function boughtMinionTail(s: RunState, card: CardDef, cardId: string, bought: BoardCard): void {
  drakkoQuestBuy(s, card); // Drakko's quest counts every Battlecry buy
  chronosQuestBuy(s, card); // Chronos's quest counts every End-of-Turn buy
  tiffBuyDiscount(s, card); // Tiff: a Dragon buy banks a Dragon Tamer discount
  gorrQuestBuy(s, card); // Gorr: the 3rd minion bought this turn conjures a random plain copy
  jugglerBuy(s, cardId);
  // Magician (Magic Hat, R-DUOS-MAGICIAN-01): the card goes into the hat as it was bought; the buy that fills the hat
  // sends the teammate a copy of a random card in it. BEFORE checkTriples, so a buy that completes a triple still
  // puts the plain card that was bought in the hat.
  magicHatBuy(s, bought);
  // Cindy's Golden Gratitude (R-DUOS-CINDY-01), on her TEAMMATE's run: this minion buy pays it (a Gilded copy). Every
  // minion that leaves the Shop by a buy comes through this chain, whatever put it in the Shop.
  gratitudeBuy(s, bought);
  checkTriples(s); // a 3rd copy combines into a golden + grants a Discover
  keshiCrownBuy(s, card); // Keshi: bank this minion's tier toward the Crown — AFTER checkTriples, so a
  // buy that completes a triple (3→1) frees hand space before the full-hand guard checks it
}

/** Rune of Restocking: the FIRST minion you buy each turn refills its slot with a random same-Tier minion priced at 2
 *  Gold (owner 2026-08-18). Injected at the bought offer's index `i` so the shop keeps its shape. A duplicate widens the
 *  window: the first buy per copy restocks (owner 2026-08-27, unique-engine doubling). */
function restockAfterBuy(s: RunState, offer: ShopCard, i: number): void {
  if (!s.runeRestocking || gateUses(s.restockUsedThisTurn) >= runeStacksOf(s, 'rune_restocking')) return;
  procRune(s, 'runeRestocking');
  const boughtTier = CARD_INDEX[offer.cardId]?.tier;
  const pool = boughtTier ? poolOf(s).buyable.filter((c) => c.tier === boughtTier && !c.spell && !c.ruby) : [];
  if (pool.length > 0) {
    const rng = makeRng(s.rngCursor);
    const pick = pool[rng.int(pool.length)]!;
    s.rngCursor = rng.state();
    s.shop.splice(i, 0, { uid: `s${s.uidSeq++}`, cardId: pick.id, cost: 2 });
    stampNewShopOffers(s, [s.shop[i]!], { onRefresh: false, cia: true }); // the one new-offer stamp
    s.restockUsedThisTurn = gateUses(s.restockUsedThisTurn) + 1;
  }
}

/**
 * THE BUY TALLIES: everything a purchase owes the run once the action has resolved (quest buy ticks, the cards-bought
 * meters, `cardsBoughtThisTurn`, the Ancient buy hooks, Buddy System, the Collector, Draconic Curiosity, Royal
 * Treasury) for the `buy` action: a Shop row offer, or the spell slot as `slot`. `findBody` locates the bought minion
 * as it stands after the action (Ancients read it).
 */
function settleBuyTallies(state: RunState, next: RunState, offer: ShopCard | undefined, slot: ShopCard | null | undefined, findBody: (def: CardDef) => BoardCard | undefined): void {
  // "Buy N <tribe>" (Forager's Trail) / "Buy N Shout minions" (Warm Embers): narrow the buy tick to the
  // bought minion's tribe (dual-types count) and/or `filter: 'shout'` (has a Battlecry). Resolved from the
  // Shop offer that was bought.
  const bdef = offer ? CARD_INDEX[offer.cardId] : undefined;
  const isShout = !!bdef && hasBattlecry(bdef);
  advanceQuests(next, (o) => o.event === 'buy' && (!o.tribe || defIsTribe(bdef, o.tribe, state)) && (o.filter !== 'shout' || isShout));
  if (bdef && !bdef.spell && !bdef.ruby) {
    tickMinionQuests(next, 'buyMinion', 1); // QUEST (minion keyword): "buy N minions" (Fable)
    coreOnBuyMinion(next); // THE SHARD WEAVER × GENESIS: a Shard in the Shop
  }
  // Korok / Banksly: "when you buy N cards" (the buy-count sibling of the Gold meter); Derenor counts minions only
  applyCardsBought(next, 1, !!bdef && !bdef.spell && !bdef.ruby);
  next.cardsBoughtThisTurn = (next.cardsBoughtThisTurn ?? 0) + 1; // set 2: Frenzied Excavator's SoC scaler
  // ANCIENTS (a no-op unless the run has them): every successful buy, each path once. The spell SLOT is not in
  // the shop row, so its def is read from `state.spell`. `body` = the bought minion as it stands after the action
  // (a uid new this action holding the bought card; undefined for a spell, the Starform, or a triple's input).
  {
    const adef = bdef ?? (slot ? CARD_INDEX[slot.cardId] : undefined);
    if (adef) {
      const body = adef.spell || offer?.starform ? undefined : findBody(adef);
      ancientOnBuy(next, adef.id, !!offer?.starform, body, { memory: !!offer?.memory, controlled: state.board.some((c) => c.cardId === adef.id) });
      ancientOnBananaBuy(next, offer); // ANCIENT OF FORTUNE × Pete: a Contrabanana minion bought banks a free Refresh
      // AYSE (Lucky Seat): an Enchanted buy. `completed` = it was the cycle's 3rd (`ciaBuyEnchanted` paid the prize);
      // Rune of Wishbone makes the power trigger twice.
      const bought = offer ?? slot ?? undefined;
      if (bought?.enchanted && hasPower(state, 'luckySeat')) {
        ancientOnEnchantedBuy(next, adef.id, body, (state.ciaEnchantedBought ?? 0) + 1 >= LUCKY_SEAT_NEED, wishboneReps(next));
      }
    }
  }
  const boughtMinion = !!bdef && !bdef.spell && !bdef.ruby;
  // BUDDY SYSTEM (Duos rune, R-DUOS-RUNES-04): every minion bought gives the teammate's left-most +3/+2 (no limit).
  if (boughtMinion && next.duos) duosOnBoughtBuddy(next);
  // RUNE OF THE COLLECTOR (balance 9/23: "When you buy 3 minions in one turn, get a random copy of one."):
  // every THIRD minion bought this turn hands over a plain copy of one of the three that filled the meter,
  // chosen off the run cursor. A per-turn list, so "in one turn" is the whole rule — and a 6-buy turn pays
  // twice, which is what "when you buy 3" reads as. Copies land like every earned reward (overflow-safe).
  if (next.runeCollector && boughtMinion) {
    const bought = (next.collectorBoughtThisTurn ??= []);
    bought.push(bdef.id);
    if (bought.length % 3 === 0) {
      procRuneId(next, 'rune_collector');
      const trio = bought.slice(-3);
      // Duplicate = doubled payoff per trip (threshold family, owner 2026-08-27): one copy per rune held.
      for (let k = 0; k < runeStacksOf(next, 'rune_collector'); k++) {
        const rng = makeRng(next.rngCursor);
        const pickId = trio[rng.int(trio.length)]!;
        next.rngCursor = rng.state();
        const pick = CARD_INDEX[pickId];
        if (pick) grantMinionToHandOrBoard(next, pick, false, runeGrantOverflow());
      }
    }
  }
  // RUNE OF DRACONIC CURIOSITY (balance 9/23: "when you buy a Dragon get a random spell") — moved here from
  // the Discover pick. A random Shop spell from the run's pool at or below the shop tier (never an Ale), one
  // per copy held (recurring family, owner 2026-08-27). All-types bodies count as Dragons.
  if (next.runeDraconicCuriosity && boughtMinion && defIsTribe(bdef, 'dragon', next)) {
    procRuneId(next, 'rune_draconic_curiosity');
    conjureToHand(next, runSpells(next).filter((c) => c.tier <= next.tier && !ALE_IDS.includes(c.id)), runeStacksOf(next, 'rune_draconic_curiosity'), runeGrantOverflow());
  }
  // ROYAL TREASURY (Set 2 Epic Dwarf rune, owner 2026-11-12: "repeats every 5 Dwarves bought"): every Dwarf minion
  // bought (All-types bodies count) ticks a run-long meter; each 5th raises max Gold by 1 per copy held, above the
  // cap (`maxGoldBonus`, the Coffers / Gold Font channel). The badge prints the meter and the total given.
  if (next.questFlags?.runeRoyalTreasury && boughtMinion && defIsTribe(bdef, 'dwarf', next)) {
    next.royalTreasuryTick = (next.royalTreasuryTick ?? 0) + 1;
    if (next.royalTreasuryTick >= ROYAL_TREASURY_PER) {
      next.royalTreasuryTick -= ROYAL_TREASURY_PER;
      const gain = runeStacksOf(next, 'rune_royal_treasury');
      procRuneId(next, 'rune_royal_treasury');
      next.maxGoldBonus = (next.maxGoldBonus ?? 0) + gain;
      next.royalTreasuryGold = (next.royalTreasuryGold ?? 0) + gain;
    }
  }
}

/** Everything an action owes the run once the core has resolved it: the boundary diffs, the quest ticks, the FX stamps. */
function settleAction(state: RunState, action: Action, next: RunState): RunState {
  // SHOP MADNESS (Set 2 Basic rune, owner 2026-11-13): "Your Shop always has 6 minions." ANY minion that left the row
  // this action (bought, Discovered, passed, archived, a Starform cashed in, ...) is replaced in its own slot, here at
  // the one action boundary every path crosses. The consume and steal chokepoints refill mid-action already (a repeated
  // eat must see a fresh target), so this only tops up what is still short. Shop-only: never touches combat.
  if (next !== state && next.phase === 'recruit' && shopMadness(next)) {
    const after = new Set(next.shop.map((o) => o.uid));
    const vacated = state.shop.map((o, i) => (after.has(o.uid) || CARD_INDEX[o.cardId]?.spell ? -1 : i)).filter((i) => i >= 0);
    refillShopMadness(next, vacated);
  }
  // DUOS (R-DUOS-PASS-FLIGHT-01): a send this play / buy queued streams from the card the player acted on, when its own
  // stamp names nothing on screen (a bare cast, or a card this action gave a fresh uid). Presentation only.
  if (next !== state && next.duos && (action.type === 'play' || action.type === 'buy')) {
    stampActedSrc(state, next, action.uid);
  }
  // DUOS (owner 2026-10-30, R-DUOS-EFFECT-PASS-QUEUE-01: "they get the card once there is space in their hand"): an
  // effect pass waiting on a full hand lands the moment this action made room. Before the hand diff below, so a landed
  // card is a card added to the hand like any other; a landed copy can complete a triple in the Shop.
  if (next.duos?.waiting?.length) {
    const landed = landWaitingPasses(next);
    if (landed !== next) { next = landed; stampDeepSlumber(next); /* a fresh draft: the addBuff hook reads THIS run */ if (next.phase === 'recruit') checkTriples(next); }
  }
  // THE POST-BUFF PHASE (owner 2026-10-18): a refresh's stat MULTIPLIERS (Rune of the Embers) resolve here, after
  // EVERYTHING the action did — so they double the final value, never a value an additive buff then tops up. Ahead
  // of the boundary diffs below on purpose: Starform growth, the "give Shop minions stats" tally and the rest must
  // all see the doubling as part of this action.
  if (next !== state && next.embersPending) resolveRefreshMultipliers(next);
  // ── "WHEN A CARD IS ADDED TO YOUR HAND" (Gangplank, Rune of Heavy Payroll) ──────────────────────────────
  // Fired from a HAND UID-DIFF here, exactly like the onGainAttack board diff below, and for the same reason:
  // there is no single place a card enters the hand. There are ~20 `hand.push` sites — buying a minion, buying
  // a spell from the slot OR from the minion row, restoring a displaced minion, a Discover pick, a triple's
  // golden, an Ale, a minted Ruby, every rune/hero grant — and only THREE of them ever called the trigger, so
  // Gangplank silently ignored most of the game (owner report 2026-08-26: shop spells and Rubies didn't proc).
  //
  // The owner's rule is that "card" means ANY card at all, so the trigger belongs at the boundary rather than
  // sprinkled across call sites where the next new path will forget it again. Uids are fresh and monotonic, so
  // "in `next.hand` but not in `state.hand`" is exactly the set of cards that arrived this action — no id
  // guessing, no double-count when a card is merely reordered. Runs BEFORE the board diff so any Attack these
  // reactors grant is itself seen as a gain.
  if (next !== state) {
    const handBeforeUids = new Set(state.hand.map((c) => c.uid));
    const alreadyFired = new Set(next.gainCardFiredUids ?? []);
    for (const c of next.hand) {
      if (handBeforeUids.has(c.uid) || alreadyFired.has(c.uid)) continue;
      fireOnGainCard(next, c.cardId);
    }
    // STARFORM (rule 8): any growth this action gave the token that was not already dispatched by `buffStarform`
    // / its own consume (a Fortify aimed at it, Apples, a slot enchant on a roll) fires `starformGained` here —
    // the same boundary-diff shape as the hand diff above, for the same reason: growth has many writers.
    fireStarformGainRemainder(next, starformSnapshot(state));
    // STARFORM (rule 9) tripwire: the Star Destroyer is held exactly while a token exists. Every create / remove
    // path syncs it inline; this catches any path that forgets (a scripted row, a legacy save without the entry).
    syncStarDestroyer(next);
    // Set 3 batch 2 rune-graft tripwire: every arrival path stamps the Endless March / Last Tool grafts inline;
    // this sweep catches the ones that do not (a Discover, a conjure, a restored displaced body …).
    if (next.runeEndlessMarch || next.runeLastTool || next.questFlags?.runeRankAndFile || next.questFlags?.runeEchoingKobolds || next.questFlags?.runeAggressiveGolems || next.questFlags?.runeStellarEchoes || next.questFlags?.runeWarmUp || ancientRallyGoldGraft(next) || ancientGildedEchoGraft(next) || next.questFlags?.runeImpLegion) {
      for (const c of [...next.board, ...next.hand]) applyRuneGrafts(next, c);
    }
    // RUNE OF THE SOUL FURNACE (Set 3 design pass): the Aura's derived Health term follows the Aura Attack at every
    // action boundary, whichever writer raised it (a Lantern, a Deathswarmer, a combat carry-back at settle).
    syncSoulFurnace(next);
    syncRunTribes(next); // RUNE OF DRAKKO: every board / hand copy carries the run's type overrides (a Discover, a buy, a triple …)
    ancientSyncPass1(next); // ANCIENT PASS 1: Drakko / Brackus all types (+ Brackus' Rally graft), Disco Dan's next-turn lock
    syncUnity(next); // RUNE OF UNITY: the board's full house, re-read after every action
    ancientSyncEchoEnchants(next); // AYSE × ANCIENT OF DEATH: every Echo offer in the Shop is Enchanted, whatever put it there
    ancientSyncPower(next); // ANCIENTS: a power that took slot 0 after the pick gets its pairing's shape + starting stamps (R-ANCSYS-01)
    ancientSyncVanguard(next); // EMERALD WARDEN × WAR / GENESIS / BONDS: Vanguard is a button from Shop tier 6, whatever raised the tier
    ancientOnCardsGained(next, state); // UNDERDWELLER × ANCIENT OF BONDS: a copy of a minion you control arrived in hand
    duosLinkSync(next); // CINDY × ANCIENT OF BONDS: a Linked card's gain goes to its twin's run; a twin that left ends it
    // CASSEN × ANCIENT OF DEATH: a Shop Avenge that brought the running commission due pays it now, in real time.
    if (ancientCommissionDueNow(next)) { const due = next.commission!; captureBuffFx(next, undefined, 'spell', () => payCommission(next, due)); }
    // KESHI × ANCIENT OF DEATH: an Avenge that filled Keshi's Crown (Shop now, or a fight's at settle) pays it here.
    if (ancientCrownDueNow(next)) keshiCrownPayout(next);
  }
  // onGainAttack reactors (Hunter — "when this gains Attack, give your minions +Health") fire whenever a
  // recruit action raises a BOARD minion's Attack, from ANY source (Fortify, spells, tribe Battlecries,
  // weld, buy-triggers, end-of-turn). This mirrors combat, where `ctx.buff` emits onGainAttack on a positive
  // delta. We diff the board by uid: a minion present before AND after whose Attack strictly rose reacts.
  // New minions (played / summoned / Discovered) are creation, not a gain — skipped (a tripled reactor is
  // handled in `checkTriples`). Combat settles run in the combat phase, so the recruit-phase guard skips
  // them; the diff is ≤7 entries and `fireOnGainAttack` bails fast for non-reactors, so it's effectively free.
  if (next !== state && state.phase === 'recruit') {
    const before = new Map(state.board.map((c) => [c.uid, c.attack]));
    const handBefore = next.hand.length; // grows if a quest completing this action grants a card → triple-check
    // Gainers are resolved BEFORE any reactor runs: a watcher (Tankerchief — "when a Dwarf gains Attack, this
    // gains +1/+4") raises its own Attack while reacting, and reading `c.attack` live would count that grant as
    // a fresh gain and re-fire the other watchers — the ping-pong the owner ruled out (2026-09-09).
    // …and a gain the action ALREADY dispatched per instance (a Striker / Kringle wave) is not dispatched again.
    const alreadyGained = new Set(next.gainAttackFiredUids ?? []);
    const gainers = next.board.filter((c) => {
      const prev = before.get(c.uid);
      return prev !== undefined && c.attack > prev && !alreadyGained.has(c.uid);
    });
    // Wrap the reactor so Hunter's "give your minions +Health" buff-to-others is captured as shop-buff FX,
    // sourced from the reacting minion `c` (a minion tendril), same as any other buff-other.
    for (const c of gainers) captureBuffFx(next, c, 'minion', () => fireOnGainAttack(next, c, c.attack - (before.get(c.uid) ?? c.attack)));
    // "Give Dragons N total stats" (Skybound Pact / Taragosa's Inheritance): sum the +Attack/+Health BUFFS a
    // Dragon present BEFORE and AFTER this action received (base stats of new Dragons are excluded — only gains
    // on existing Dragons, board + hand). Advances the `tribeStats` objective by that total.
    const statBefore = new Map([...state.board, ...state.hand].map((c) => [c.uid, { attack: c.attack, health: c.health, golden: !!c.golden }]));
    // Set 3 batch 2 (2026-09-16): `onGainStats` reactors (Handy Flame) + the "a minion in your hand gains stats"
    // runes (Dream Mirror / Waking Dreams) ride this same per-action diff — the one boundary every stat writer
    // crosses. Runs before the Dragon tally below so the gains it pays are themselves counted.
    fireStatGainReactors(next, statBefore);
    // ANCIENT OF BONDS × Warden (a no-op unless the run has it): a minion with Ward that gained stats this action gives
    // another minion with Ward +5 Attack. Same boundary, same reason — stats have a dozen writers.
    ancientBondsReact(next, statBefore);
    let dragonStatGain = 0;
    for (const c of [...next.board, ...next.hand]) {
      const prev = statBefore.get(c.uid);
      if (prev === undefined || !isTribe(c, 'dragon')) continue;
      dragonStatGain += Math.max(0, c.attack - prev.attack) + Math.max(0, c.health - prev.health);
    }
    if (dragonStatGain > 0) advanceQuestsBy(next, (o) => o.event === 'tribeStats' && o.tribe === 'dragon', dragonStatGain);
    // Spell Thesis: "Cast N spells" advances by the run-wide spellsCast delta this action.
    const spellCastDelta = (next.spellsCast ?? 0) - (state.spellsCast ?? 0);
    if (spellCastDelta > 0) advanceQuestsBy(next, (o) => o.event === 'castSpell', spellCastDelta);
    // HERO QUESTS (Fi / Coran): a spell cast is one step down the `journey` road. Advances by the same delta
    // `castSpell` uses — so a spell that casts twice moves the meter twice, exactly as its own quests count it.
    if (spellCastDelta > 0) advanceQuestsBy(next, (o) => o.event === 'journey', spellCastDelta);
    // Kobold quests: "Cast N Rubies" runs on its OWN meter. Deliberately not folded into `castSpell` — the
    // two objectives must stay unfillable by each other's cards (see `castRuby` in types.ts).
    const rubyCastDelta = (next.rubyCasts ?? 0) - (state.rubyCasts ?? 0);
    if (rubyCastDelta > 0) advanceQuestsBy(next, (o) => o.event === 'castRuby', rubyCastDelta);
    // "Grant N total stats to Shop minions": buffs landed on the offers actually sitting in the tavern, PLUS
    // any rise in the run-wide buy bonus (which every future offer inherits). Both are real stats given to the
    // shop; counting only the visible offers would make a run-wide buff read as zero progress.
    const offerBefore = new Map(state.shop.map((o) => [o.uid, { a: o.atk ?? 0, h: o.hp ?? 0 }]));
    let shopStatGain = 0;
    for (const o of next.shop) {
      const prev = offerBefore.get(o.uid);
      if (!prev) continue;
      shopStatGain += Math.max(0, (o.atk ?? 0) - prev.a) + Math.max(0, (o.hp ?? 0) - prev.h);
    }
    shopStatGain += Math.max(0, next.tavernBuyBonus.atk - state.tavernBuyBonus.atk) + Math.max(0, next.tavernBuyBonus.hp - state.tavernBuyBonus.hp);
    // Veinstorm's run-wide Ruby grant is stats given to the shop too — it just lives in its own accumulator.
    if (shopStatGain > 0) advanceQuestsBy(next, (o) => o.event === 'shopStats', shopStatGain);
    // Spell Power FX: one bump per action in which SPELL POWER WENT UP, by any source and any amount — not
    // per spell CAST (owner correction 2026-07-21: Cinderwing Matron's Shout buffs spell power and must fire
    // this, while casting a spell in a run with no spell-power sources must not). Both stats are watched:
    // spell power is a PAIR, and Cinderwing grants Health only, so an Attack-only check missed it entirely.
    // Derived from the before/after delta — NOT a per-action scratch field — so React batching can never
    // swallow it (the weld-FX bug).
    const spDeltaA = spellAttackBonus(next) - spellAttackBonus(state);
    const spDeltaH = spellHealthBonus(next) - spellHealthBonus(state);
    // RUNE OF THE SPELLSTONE (2026-08-14): Rubies inherit spell power, and a minted Ruby BAKES its stats into the
    // hand card — so a spell-power gain has to walk the hand and grow held Rubies, or they'd sit at the value
    // they were minted at while every freshly-minted one came in bigger. Exactly the bookkeeping `rubyStatGain`
    // already does for a `rubyBonus` gain; this is the same rule for the other half of the Spellstone total.
    // Only without the rune is a spell buff none of a Ruby's business (owner ruling 2026-07-23).
    if (next.runeSpellstone && (spDeltaA > 0 || spDeltaH > 0)) {
      for (const card of next.hand) {
        if (CARD_INDEX[card.cardId]?.ruby) { card.attack += Math.max(0, spDeltaA); card.health += Math.max(0, spDeltaH); }
      }
    }
    if (spDeltaA > 0 || spDeltaH > 0) {
      next.spellPowerFxSeq = (next.spellPowerFxSeq ?? 0) + 1;
      next.spellPowerFxAtk = Math.max(0, spDeltaA);
      next.spellPowerFxHp = Math.max(0, spDeltaH);
      // The acting card, when there is one — `play`/`buy`/`sell` all carry the uid, so the UI can anchor the
      // flourish to the minion that caused it. Left undefined for sourceless gains (quest/rune ticks).
      // What named itself (`spellPowerBy`) wins over the card the player acted on. In the Shop only: the End of Turn
      // commit and the settle stay unnamed, because their beats have already played the effect.
      const by = next.phase === 'recruit' ? next.spellPowerFxBy : undefined;
      next.spellPowerFxUid = action.type === 'activateEquipment' ? EQUIPMENT_FX_ANCHOR
        : by ?? ('uid' in action && typeof action.uid === 'string' ? action.uid : undefined);
    }
    if (next.spellPowerFxBy !== undefined) delete next.spellPowerFxBy;
    // RUBY POWER FX: the exact same contract for Ruby strength (owner ask 2026-07-24) — one bump per action in
    // which `rubyBonus` WENT UP, by any source and any amount. Derived from the before/after delta rather than a
    // scratch field for the same reason spell power is: React batching can otherwise swallow it. This one delta
    // covers the shop, End of Turn AND the combat carry-back, because Veinbreaker's mid-fight Avenge lands on
    // `rubyBonus` when the fight settles and so shows up here like any other source.
    const rbBefore = state.rubyBonus ?? { attack: 0, health: 0 };
    const rbAfter = next.rubyBonus ?? { attack: 0, health: 0 };
    const rpDeltaA = rbAfter.attack - rbBefore.attack;
    const rpDeltaH = rbAfter.health - rbBefore.health;
    if (rpDeltaA > 0 || rpDeltaH > 0) {
      next.rubyPowerFxSeq = (next.rubyPowerFxSeq ?? 0) + 1;
      next.rubyPowerFxAtk = Math.max(0, rpDeltaA);
      next.rubyPowerFxHp = Math.max(0, rpDeltaH);
      // An Equipment use (Dual Rubetta's) has no card: anchor on the Equipment slot (owner report 2026-09-27).
      next.rubyPowerFxUid = action.type === 'activateEquipment' ? EQUIPMENT_FX_ANCHOR
        : 'uid' in action && typeof action.uid === 'string' ? action.uid : undefined;
    }
    // RUBY LANDED FX: which minions had a Ruby played ON them this action, for the per-cast cue. Read as a delta
    // of `rubiesOnThisTurn` (bumped by `fireOnRubyPlayed` on every recruit Ruby, whatever played it) so no play
    // site has to remember to stamp anything, and so React batching can't swallow it — the same reasoning as the
    // two power cues above. A minion SUMMONED with Rubies already on it (Geode Guardian's golems) is absent from
    // the before-map and so counts from 0, which is correct: those are Rubies that just landed.
    // Measured off the 'Ruby' BUFF COUNT, on board minions and tavern offers alike (a Ruby targets `any`, so it
    // lands on both). `addBuff`/`addOfferBuff` keep a per-source `count`, and every path that applies a Ruby goes
    // through one of them — which is precisely why the count is the right probe and `rubiesOnThisTurn` was not:
    // that counter only moves via `fireOnRubyPlayed`, and two live paths skip it. The offer path skips it
    // deliberately (firing an offer's on-Ruby watchers would pay out a Ruby Broker sitting in the shop);
    // `battlecryPlayRubiesAll` (Frenzied Excavator) skips it apparently by oversight — see the note on
    // `cardsPlayedPlayRubies`, which describes mirroring it and does make the call. Keying off the buff means the
    // cue is right either way, and stays right if that engine question is settled in either direction.
    const rubyCountOf = (c: { buffs?: { source: string; count: number }[] }): number =>
      c.buffs?.find((b) => b.source === 'Ruby')?.count ?? 0;
    // `settleCombat` carries mid-fight Ruby gains back onto the board as 'Ruby' buffs. That is BOOKKEEPING for
    // something the combat replay already played this cue for, not a landing — counting it would detonate every
    // carried-back minion the instant the shop reopens. Same double-play the Ruby POWER cue guards against.
    if (action.type !== 'settleCombat' && action.type !== 'resolveCombat' && action.type !== 'landCombat') {
      const before = new Map<string, number>();
      for (const c of state.board) before.set(c.uid, rubyCountOf(c));
      for (const o of state.shop) before.set(o.uid, rubyCountOf(o));
      // The HAND too. `landed` scans `next.board`/`next.shop`, and a gemmed minion PLACED from the hand
      // (bought off a Veinstorm-gemmed offer, then dropped onto the board) arrives carrying its 'Ruby' buff
      // with the SAME uid it held in hand. Without a `before` entry for that uid its carried count reads as
      // count-minus-nothing and the cue detonates a SECOND time on the place (owner report 2026-08-11). A
      // hand card is never a Ruby TARGET (Rubies hit board minions and offers), so seeding it here can only
      // cancel a carry, never mask a real landing.
      for (const h of state.hand) before.set(h.uid, rubyCountOf(h));
      const rubyLanded: RubyLandedFx[] = [];
      // Offers VEINSTORM gemmed this action are handled by the shop-gem SPAN, not the per-card cue, so they are
      // excluded here — otherwise a gemmed offer would fire both. A lone Ruby dragged onto an offer is NOT in
      // this set (it never went through `stampVeinstormRubies`) and so still lands as an ordinary gem.
      const veinstormUids = new Set(next.veinstormStamped?.uids ?? []);
      // A body SWAPPED IN this action (Darah's Displace / the Displacement spell) lands under a fresh uid with
      // no `before` entry, carrying Rubies it already had — a displaced body's own, and the Veinstorm stamp the
      // offer accrued (which already played the shop-gem span over the offer). Those are a carry, not a landing;
      // the swap-arrows FX is its arrival beat. Same double-play class as the hand seeding above.
      const swappedIn = next.swapFxSeq !== state.swapFxSeq ? next.swapFxBoardUid : undefined;
      // The DELTA, not the total — a minion already carrying Rubies from earlier this turn must report only
      // the ones that just arrived.
      const landed = (c: { uid: string; buffs?: { source: string; count: number }[] }): void => {
        if (veinstormUids.has(c.uid) || c.uid === swappedIn) return;
        const n = rubyCountOf(c) - (before.get(c.uid) ?? 0);
        if (n > 0) rubyLanded.push({ uid: c.uid, count: n });
      };
      for (const c of next.board) landed(c);
      for (const o of next.shop) landed(o);
      if (rubyLanded.length > 0) {
        next.rubyLandedFxSeq = (next.rubyLandedFxSeq ?? 0) + 1;
        next.rubyLandedFx = rubyLanded;
      }
      // The Veinstorm signal itself: seq-gated like the payloads above, so the UI's span fires once per action.
      if (next.veinstormStamped && next.veinstormStamped.uids.length > 0) {
        next.veinstormFxSeq = (next.veinstormFxSeq ?? 0) + 1;
        next.veinstormFx = next.veinstormStamped;
      }
    }
    // Forsaken Will: each spell cast permanently buffs your Undead's Attack — exactly like the Forsaken Weaver
    // (bakes +N into every current Undead + `undeadBuyAtk` so future buys inherit it), so the quest reward feels
    // identical to the minion instead of a separate Lantern-style aura.
    if (spellCastDelta > 0 && next.forsakenWillAttack) buffUndeadAttackEverywhere(next, next.forsakenWillAttack * spellCastDelta, 'Forsaken Will');
    // Taragosa's Heir: a stat-gain amplifier — every stat gain THIS minion receives from any recruit-phase source
    // is multiplied (×2, golden ×3). We read the Heir's OWN +Attack/+Health this action and top it up by the extra
    // (mult−1)× so the net gain is mult×. The Heir's natural gain already counted toward the Dragon `tribeStats`
    // quest above; the amplified extra deliberately does not (added after that sum). Combat-phase gains aren't
    // amplified (this diff is recruit-only), matching the old reward's scope.
    const heir = next.board.find((c) => c.cardId === 'taragosaheir');
    if (heir) {
      const prev = statBefore.get(heir.uid);
      const dA = prev ? Math.max(0, heir.attack - prev.attack) : 0;
      const dH = prev ? Math.max(0, heir.health - prev.health) : 0;
      if (dA > 0 || dH > 0) {
        const extra = (heir.golden ? 3 : 2) - 1; // ×2 → +1× extra; ×3 → +2× extra
        addBuff(heir, "Taragosa's Inheritance", dA * extra, dH * extra);
      }
    }
    // Quest objectives (a successful recruit action already means `next !== state`):
    //  • buy / play / sell / roll — the tracked action (`buyQuest` itself is excluded from the map).
    //  • shout — the played card was a Battlecry minion (a "shout").
    //  • summon — EVERY minion that just ENTERED the board (the played card AND any tokens it summoned),
    //    narrowed by the objective's optional tribe. Reuses the same before/after board diff as onGainAttack;
    //    a play that immediately completes a triple counts as its NET board delta (the golden), not three.
    const questEvent = QUEST_TICK_EVENTS[action.type];
    if (questEvent) advanceQuests(next, (o) => o.event === questEvent);
    // HERO QUESTS (Fi / Coran): the other two `journey` steps — a MINION played from hand, and a Shop upgrade.
    // The play tick is narrowed to minions because a spell reaches the reducer as a `play` too, and it already
    // took its step through the `castSpell` delta above; without the narrowing every spell would count twice.
    if (action.type === 'play') {
      const played = state.hand.find((c) => c.uid === action.uid);
      const pdef = played ? CARD_INDEX[played.cardId] : undefined;
      if (pdef && !pdef.spell && !pdef.ruby) advanceQuests(next, (o) => o.event === 'journey');
    }
    if (action.type === 'upgrade') advanceQuests(next, (o) => o.event === 'journey');
    // Sell narrowed by the SOLD minion's tribe (Scrap Contract: "Sell 3 Mechs"); an untribed sell objective
    // (Grave Robber / Feed the Alpha) still ticks on any sell. The card is gone from `next` — read it from `state`.
    if (action.type === 'sell') {
      const soldCard = state.board.find((c) => c.uid === action.uid) ?? state.hand.find((c) => c.uid === action.uid);
      const sdef = soldCard ? CARD_INDEX[soldCard.cardId] : undefined;
      advanceQuests(next, (o) => o.event === 'sell' && (!o.tribe || defIsTribe(sdef, o.tribe, state)));
    }
    if (action.type === 'buy') {
      const offer = state.shop.find((c) => c.uid === action.uid);
      const slot = state.spell?.uid === action.uid ? state.spell : undefined;
      const had = new Set([...state.hand, ...state.board].map((c) => c.uid));
      settleBuyTallies(state, next, offer, slot, (def) => [...next.hand, ...next.board].find((c) => !had.has(c.uid) && c.cardId === def.id));
    }
    // A Shout is a TRIGGER: each Battlecry FIRE (Drakko + shout-repeat rewards + charges) counts toward the Shout
    // objective. `lastShoutFires` was recorded during the play / target resolution (0 if no Shout fired).
    for (let i = 0; i < (next.lastShoutFires ?? 0); i++) advanceQuests(next, (o) => o.event === 'shout');
    // Bane's Presence rides the SAME count the Shout objective does, so a doubled Shout advances the quest
    // and pays the reward identically rather than the two disagreeing about what "a Shout" is.
    applyShoutsForShopBuff(next, next.lastShoutFires ?? 0);
    applyShoutsForEndlessVerse(next, next.lastShoutFires ?? 0);
    advanceRuneThresholds(next, 'shout', next.lastShoutFires ?? 0); // Rune of the Chorus / Merchant's Chorus / Hoardcalling
    advanceDuosMeters(next, 'shout', next.lastShoutFires ?? 0); // Shoutful Bounty (Duos rune, R-DUOS-RUNES-01)
    advanceDuosMeters(next, 'echo', next.lastEchoFires ?? 0); // Echoing Results (Duos rune): a Shop Echo counts too
    duosPepTalkShop(next, next.lastShoutFires ?? 0); // Pep Talk (Duos rune): my Shop Shouts buff my teammate's left-most
    if ((next.lastShoutFires ?? 0) > 0) bumpAuthorsHand(next, 'shout', next.lastShoutFires!); // Author's Hand Shout half
    // Rune of Ancestral Roar (balance 9/23): the turn's Shout-FIRE count, spent by the End-of-Turn lump.
    if ((next.lastShoutFires ?? 0) > 0) next.shoutFiresThisTurn = (next.shoutFiresThisTurn ?? 0) + next.lastShoutFires!;
    // An Echo (Deathrattle) is a TRIGGER too: a recruit-phase Echo (Grave Robber's destroy, Gravetwin/Crypt Broker,
    // Sylus re-fires) counts toward the `deathrattle` objective + Author's Hand's Echo half, just like a combat one.
    // `lastEchoFires` was accumulated by `fireRecruitDeathrattles` (0 if none fired).
    if ((next.lastEchoFires ?? 0) > 0) {
      advanceQuestsBy(next, (o) => o.event === 'deathrattle', next.lastEchoFires!);
      bumpAuthorsHand(next, 'echo', next.lastEchoFires!);
    }
    // A SHOP Rally (Rune of Lasting Cadence) is a Rally TRIGGER: it advances the `rally` objective and the
    // Author's Hand rally half like a combat one (owner ruling 2026-08-20). `lastRallyFires` accumulated in
    // `fireShopRally` — the one chokepoint every shop rally passes through.
    if ((next.lastRallyFires ?? 0) > 0) {
      advanceQuestsBy(next, (o) => o.event === 'rally', next.lastRallyFires!);
      bumpAuthorsHand(next, 'rally', next.lastRallyFires!);
    }
    if (action.type === 'play') {
      const played = state.hand.find((c) => c.uid === action.uid);
      const pdef = played ? CARD_INDEX[played.cardId] : undefined;
      // Play an Attachment (a Magnetic minion — whether it welds onto a Mech or stands alone): "Play N
      // Attachments" (Perfect Machine / Blueprint Cache / Shared Circuit).
      if (pdef?.keywords.includes('M')) {
        advanceQuests(next, (o) => o.event === 'playAttachment');
        // Rune of Structure: each Attachment you play from hand also conjures a random spell — one per copy
        // held (owner 2026-08-27: "rune of structure = you get 2 random shop spells").
        if (next.runeStructure) { procRuneId(next, 'rune_structure'); conjureToHand(next, runSpells(next).filter((c) => c.tier <= next.tier), runeStacksOf(next, 'rune_structure')); }
      }
      // Trail Forager: each Beast you play raises every OTHER Trail Forager's sell value (+1, ×2 golden).
      if (defIsTribe(pdef, 'beast', next)) {
        for (const c of next.board) {
          if (c.cardId === 'trailforager' && c.uid !== action.uid) c.sellBonus = (c.sellBonus ?? 0) + (c.golden ? 2 : 1);
        }
      }
    }
    for (const c of next.board) {
      if (before.has(c.uid)) continue; // only minions NOT present before this action count as summons
      const cdef = CARD_INDEX[c.cardId];
      advanceQuests(next, (o) => o.event === 'summon' && (!o.tribe || isTribeNatural(c, o.tribe) || defIsTribe(cdef, o.tribe, next)));
      if (cdef?.imp) advanceQuests(next, (o) => o.event === 'summonImp'); // Imp Census / Implosion — recruit-summoned Imps
    }
    // A quest that completed this action may have granted a card to hand — if so, check for a triple (a quest
    // reward that's your 3rd copy combines into a golden). Guarded on a hand grant so it never re-triples the
    // action's own board state (the buy/play cases already handle their triples).
    if (next.hand.length > handBefore) checkTriples(next);
  }
  // Demon "Consume N Fodder" / "Consume N total stats" (Track and Fodder): advance by the run-wide Fodder-Consumed
  // delta this action — OUTSIDE the recruit-phase guard so a START-OF-TURN consume (fodder injected + eaten during
  // `advanceCombat`, part of the `resolveCombat` action while still in the combat phase) ALSO ticks the quest,
  // not just consumes from later recruit rolls (owner bug 2026-07-13).
  if (next !== state) {
    const fcBefore = state.runFodderConsumed ?? { count: 0, stats: 0 };
    const fcAfter = next.runFodderConsumed ?? { count: 0, stats: 0 };
    if (fcAfter.count > fcBefore.count) advanceQuestsBy(next, (o) => o.event === 'consumeFodder', fcAfter.count - fcBefore.count);
    // Bottomless Banquet: SHOP minions eaten, on its own meter — a set-2 Demon eats the tavern row where a
    // set-1 Demon eats Fodder, and neither quest should be fillable by the other's mechanic.
    const eatenDelta = (next.shopMinionsEaten ?? 0) - (state.shopMinionsEaten ?? 0);
    if (eatenDelta > 0) advanceQuestsBy(next, (o) => o.event === 'consumeShopMinion', eatenDelta);
    if (fcAfter.stats > fcBefore.stats) advanceQuestsBy(next, (o) => o.event === 'consumeStats', fcAfter.stats - fcBefore.stats);
  }
  // QUEST, THE MINION KEYWORD (2026-11-25): the one place a filled Quest pays. Everything this action counted is in
  // (the ticks sit at each event's own chokepoint), so pay what is full: an `evolve` in any phase, every other reward
  // only while the Shop is open (a Quest filled at End of Turn or in a fight waits for the next Shop's Start of Turn
  // beat). THEN arm the Quest minions that entered the board this action, so a minion never counts its own arrival.
  if (next !== state) {
    const handBeforeQuests = next.hand.length;
    settleMinionQuests(next, { shop: next.phase === 'recruit', tripleReward: grantGoldenDiscover });
    syncMinionQuests(next);
    syncCore(next, state); // NEXUS
    if (next.phase === 'recruit' && next.hand.length > handBeforeQuests) checkTriples(next); // a granted card can be a third copy
    arrivalTripleSweep(state, next); // a SUMMONED body can be one too (R-TRIPLE-SUMMON-01)
  }
  // Bump the FX sequence once per action that actually buffed OTHERS (including the Hunter reaction wrapped
  // above, which runs before this). The UI fires the shop-buff replay once per bump; a no-op / non-buffing
  // action leaves `recruitBuffFx` empty and the seq unchanged.
  if (next !== state && next.recruitBuffFx.length > 0) next.recruitFxSeq += 1;
  // Same per-action contract for the ale-bubbles channel: bump once when a Dwarf generated an Ale this action.
  if (next !== state && next.aleGranted.length > 0) next.aleGrantSeq += 1;
  // AURA WASH FX: if a run-wide tribe-aura channel ROSE this action — the Undead aura (Lantern of Souls's
  // display-fold `undeadAttackBonus` AND the per-instance Undead-Attack snowball `undeadBuyAtk`:
  // Deathswarmer, Forsaken Mage's spell-cast buff, Forsaken Will), the Imp aura, the Attachment aura
  // (Scrap Herald), or the Beast buy-aura — stamp the one-shot wash signal with the affected visible cards.
  // Several of these never touch stored stats (the Lantern folds in at display time; buy-auras only size
  // FUTURE copies), so without the stamp the numbers jump with zero feedback. The undeadBuyAtk sources DO
  // also buff current Undead (→ tendrils) — the wash fires ALONGSIDE those (owner call: wash + tendrils).
  // Recruit-visible only: a faceOmen-time rise lands after the phase flips (the shop can't show it), so it
  // isn't stamped. Pure display metadata — never read by the sim.
  if (next !== state && state.phase === 'recruit' && next.phase === 'recruit') {
    const channels = (s: RunState): Record<AuraFxTribe, { a: number; h: number }> => ({
      undead: { a: s.undeadAttackBonus + (s.undeadBuyAtk ?? 0), h: s.undeadHealthBonus },
      demon: { a: s.impBuff?.attack ?? 0, h: s.impBuff?.health ?? 0 },
      mech: { a: s.magneticBuyAtk, h: s.magneticBuyHp },
      beast: { a: s.beastBuyAtk, h: s.beastBuyHp },
    });
    const cb = channels(state);
    const ca = channels(next);
    const risen: NonNullable<RunState['auraFx']> = [];
    for (const tribe of ['beast', 'demon', 'mech', 'undead'] as const) {
      const da = ca[tribe].a - cb[tribe].a;
      const dh = ca[tribe].h - cb[tribe].h;
      if (da > 0 || dh > 0) risen.push({ tribe, attack: Math.max(0, da), health: Math.max(0, dh), targets: auraFxTargets(next, tribe), ...(tribe === 'demon' ? { rune: impRuneSince(state.runeProcs, next) } : {}) });
    }
    if (risen.length > 0) {
      next.auraFx = risen;
      next.auraFxSeq = (next.auraFxSeq ?? 0) + 1;
    }
  }
  // RUN-WIDE SHOP BUFF: "minions in the Shop get +A/+H" landed on the whole row (Staff of Guel's cast,
  // Contract Butcher's Shout, a quest's `shopBuff` reward). Diffed off `tavernBuyBonus` rather than wired per
  // effect, so any future source animates for free — the same argument the aura-wash block above makes.
  //
  // The channel IS the "all shop units" test, which is why nothing here inspects the source: Market
  // Tormentor's single-offer Shout rides the per-offer channel and never moves this, and Veinstorm's shop
  // gemming was deliberately moved OFF this channel (see `spellBuffShopByRuby`) so its Rubies stay real
  // per-offer buffs — so the gem effects, which have their own `shopRubied` cue, cannot reach this signal.
  //
  // NOT gated on the phase staying `recruit`, unlike the aura wash: End of Turn flips to combat, and Soul
  // Defiler / Display Curator buff the shop exactly there. The End-of-Turn BEAT path plays this while the
  // shop is still on screen (see `eotFx`'s `shopBuffAll`); this action-level stamp covers the recruit-phase
  // casts and shouts.
  //
  // EXCEPT combat resolution (`resolveCombat`/`settleCombat`): a Shop buff EARNED in combat (Demon Horse's
  // Rally, etc.) now blooms the aura DURING the fight, in the attacker's lunge (see the `sc`-telegraph block in
  // `useCombatReplay`). Stamping it again here would replay the aura a SECOND time over the shop on return
  // (owner report 2026-08-19) — so skip the stamp for the combat transition; the offers still carry the buff.
  const combatResolve = action.type === 'resolveCombat' || action.type === 'settleCombat' || action.type === 'landCombat';
  if (next !== state && !combatResolve) {
    const { attack: da, health: dh } = shopWideDelta(shopWideTotals(state), next);
    if (da > 0 || dh > 0) {
      next.shopBuffAllFx = {
        uids: next.shop.map((o) => o.uid), attack: Math.max(0, da), health: Math.max(0, dh),
        ...(next.shopBuffAllSource ? { sourceCardId: next.shopBuffAllSource } : {}),
      };
      next.shopBuffAllFxSeq = (next.shopBuffAllFxSeq ?? 0) + 1;
    }
  }
  if (next !== state && next.shopBuffAllSource !== undefined) delete next.shopBuffAllSource; // transient — never outlives the action
  // RUNE-BUFF-UNIT FX: any board/hand minion whose RUNE-sourced buff total ROSE this action gets the
  // `rune-buff-unit` sparkle (owner ask 2026-08-19). Diffed off `runeBuffMagnitude` — the buff's source label
  // is on `card.buffs`, so this one place covers every rune that buffs a unit in the shop, with no per-site
  // wiring. Recruit-phase only: a combat-earned rune buff carried back at settle animates in the fight, and an
  // End-of-Turn rune buff plays on its own beat — both would double here otherwise.
  if (next !== state && state.phase === 'recruit' && next.phase === 'recruit') {
    const before = new Map<string, number>();
    for (const c of [...state.board, ...state.hand]) before.set(c.uid, runeBuffMagnitude(c));
    const hit: string[] = [];
    for (const c of [...next.board, ...next.hand]) if (runeBuffMagnitude(c) > (before.get(c.uid) ?? 0)) hit.push(c.uid);
    if (hit.length > 0) {
      next.runeBuffFxUnits = hit;
      next.runeBuffFxSeq = (next.runeBuffFxSeq ?? 0) + 1;
    }
  }
  return next;
}

/** Will playing this minion open the generic targeted-Shout prompt? The ONE predicate the play case and Rune of
 *  Refrain share: a Mage-Pup's taught aimed spell, or a friendly-targeted non-Choose-One Shout with a viable pick
 *  (a tribe-restricted aim needs another matching friend; `targetNotSelf` (Graverobber) needs any other body —
 *  with none, no prompt: its body does nothing, but the Shout still triggers, R-SHOUT-NOTARGET-01). */
function opensBattlecryAim(s: RunState, card: BoardCard): boolean {
  if (taughtAimSpell(card)) return true;
  const def = CARD_INDEX[card.cardId];
  if (def?.target !== 'friendly' || def.chooseOne?.length) return false;
  // R-TARGET-03 (owner 2026-09-18, global): an aimed Shout NEVER targets its own body — a board holding ONLY this
  // minion has no legal pick, so don't prompt; the Shout's body does nothing.
  // (Was Graverobber's `targetNotSelf` opt-in; now the rule for every aimed Shout.)
  // With none, `playCard` resolves it as a Shout with no target: no body, but it still TRIGGERS (R-SHOUT-NOTARGET-01).
  return hasShoutAimTarget(s, card); // shared with `playCard`, so the two can never disagree
}

/** May this aimed Shout land on `target`? The ONE check behind every player pick.
 *  Self-targeting: R-TARGET-03 (owner 2026-09-18, global): NO aimed Shout resolves onto its own body (it began as
 *  Graverobber's `targetNotSelf`, where destroying itself deleted the body paying for the spell). Tribe: this guard was
 *  once MISSING, the aim UI filtered the pick but the reducer accepted any uid, so an Appetite Agent could feed a Beast
 *  (the Battlecry twin of the Cupcakes hole, fixed 2026-08-03). Roomworks (owner 2026-10-10): only a minion WITH an End of
 *  Turn effect. Authoritative: the aim UI mirrors it, but the reducer is what actually decides. */
function shoutAimLegal(s: RunState, card: BoardCard, target: BoardCard): boolean {
  if (target.uid === card.uid) return false;
  const def = CARD_INDEX[card.cardId];
  // AFTER runes (`effectiveTargetTribe`): Open Appetite lifts Appetite Agent's Demon rule (R-RUNE-OPEN-APPETITE-01).
  const tribe = effectiveTargetTribe(s, def);
  if (tribe && !isTribe(target, tribe)) return false;
  return !def || battlecryTargetAllowed(def, target);
}

/** An aim the turn ended on. The player never got to aim, so the engine picks the way every un-aimed targeted effect does
 *  (R-TARGET-07, owner 2026-10-10): a RANDOM legal body off the run cursor — never itself (R-TARGET-03), honouring a tribe
 *  restriction (Toxin Tender → another friendly Undead) and the aim filters (Roomworks → an End of Turn minion). It used
 *  to be the highest-Attack "carry", self included on an untyped aim. No eligible target → the play resolves with no
 *  effect. `optionIndex`: a committed targeted Choose One (Runic Beetle) resolves the chosen option on the pick. */
function resolveStrandedAim(s: RunState, src: BoardCard, optionIndex?: number): void {
  const def = CARD_INDEX[src.cardId];
  const opt = optionIndex !== undefined ? def?.chooseOne?.[optionIndex] : undefined;
  const autoTribe = effectiveTargetTribe(s, def);
  const pool = s.board.filter((c) => c !== src && (!autoTribe || isTribe(c, autoTribe)) && (!def || !!opt || battlecryTargetAllowed(def, c)));
  const carry = refireTarget(s, pool);
  if (!carry) { if (!opt) fireShoutWithoutTarget(s, src); return; } // still a Shout that triggered (R-SHOUT-NOTARGET-01)
  if (opt) applyChooseOneTarget(s, src, opt.effects, carry);
  else applyBattlecryTarget(s, src, carry);
}

/** Rune of Refrain's roll for a Shout minion that has just FIRED: 25% per copy held (owner 2026-08-27, unique-engine
 *  doubling), capped below certainty, drawn off the run cursor so a reload/replay resolves it identically. A hit
 *  returns the actual instance (buffs/golden intact) to hand; a full hand swallows it. A miss is not the rune firing. */
function rollRefrainReturn(s: RunState, card: BoardCard): void {
  const rrng = makeRng(s.rngCursor);
  const returns = rrng.int(100) < Math.min(95, 25 * runeStacksOf(s, 'rune_refrain'));
  s.rngCursor = rrng.state();
  if (returns && s.hand.length < handCap(s)) {
    procRune(s, 'runeRefrain');
    const idx = s.board.findIndex((c) => c.uid === card.uid);
    if (idx >= 0) {
      const [ret] = s.board.splice(idx, 1);
      if (ret) s.hand.push(ret);
    }
  }
}

/** What a re-entrant `reduceCore` call needs that no recorded action carries. `aimSettled`: this End Turn just finished a
 *  stranded aim, so a Discover that aim opened does not hold the turn (the same escape `pendingTarget` itself gets).
 *  `hold`: stop on a clean draft with this aim open and nothing else changed (see `holdPlayForAim`). */
interface ReduceInner { aimSettled?: boolean; hold?: NonNullable<RunState['pendingTarget']> }

/** THE AIM COMES FIRST (R-TARGET-CANCEL-01). The `play` that reached an aim ran on a throwaway draft, which is how it
 *  knows the aim opens with the board the play would really leave. That draft is dropped here: the run answers from
 *  `state`, the card is still in hand, and no counter, trigger or RNG draw survives. */
function holdPlayForAim(state: RunState, action: Action, hold: NonNullable<RunState['pendingTarget']>): RunState {
  return reduceCore(state, action, { hold });
}

type CombatPreviewAction = Extract<Action, { type:
  'combatEscalationPreview' | 'combatSpellPowerPreview' | 'combatSpellCastPreview' | 'combatFriendlyDeathPreview'
  | 'combatBladeAttackPreview' | 'combatScoutPreview' }>;

function isCombatPreview(action: Action): action is CombatPreviewAction {
  return action.type === 'combatEscalationPreview' || action.type === 'combatSpellPowerPreview'
    || action.type === 'combatSpellCastPreview' || action.type === 'combatFriendlyDeathPreview'
    || action.type === 'combatBladeAttackPreview' || action.type === 'combatScoutPreview';
}

/**
 * THE DISPLAY-ONLY COMBAT PREVIEWS (owner report 2026-09-22: spell text "not updating in real time from buffs in
 * combat"). These carry no gameplay: the replay publishes what the EVENT LOG already says has happened so far this
 * fight, so a printed number ticks with the fight instead of jumping at settle. They are dispatched WHILE
 * `phase === 'combat'` and with a Discover open, so neither the phase guard nor the modal guard applies to them.
 *
 * EVERY PREVIEW IS A FOLD, NEVER A BUMP (review 2026-09-22). The action carries the ABSOLUTE value so far, not "+1":
 * an accumulate is only correct when each beat is played exactly once, and Skip (runs the beat effect for the last
 * beat alone), a seek (re-runs the same beat) and a mid-fight Save & Quit (Continue replays from beat 0) each break
 * that. `settleCombat` clears them all and applies the REAL carry-backs, so nothing here can stack with the banked value.
 *
 * SHALLOW (R-PERF-COMBAT-PREVIEW-01): one new top-level object, every nested object shared. An unchanged value returns
 * `state` itself (a no-op is free and is not an accepted action).
 */
function reduceCombatPreview(state: RunState, action: CombatPreviewAction): RunState {
  if (state.phase === 'gameover' || state.phase === 'victory') return state; // a finished run takes no more actions
  const pair = (a: number, h: number): { attack: number; health: number } | undefined => (a === 0 && h === 0 ? undefined : { attack: a, health: h });
  const samePair = (p: { attack: number; health: number } | undefined, a: number, h: number): boolean => (p?.attack ?? 0) === a && (p?.health ?? 0) === h;
  const count = (n: number): number | undefined => (n === 0 ? undefined : n);
  switch (action.type) {
    case 'combatEscalationPreview': // an escalating spell (Front to Back) improving itself mid-fight
      return samePair(state.fxEscalationPreview, action.attack, action.health) ? state : { ...state, fxEscalationPreview: pair(action.attack, action.health) };
    case 'combatSpellPowerPreview': // spell power gained mid-fight; the real total lands at settle (`playerSpellPower`)
      return samePair(state.fxSpellPowerPreview, action.attack, action.health) ? state : { ...state, fxSpellPowerPreview: pair(action.attack, action.health) };
    case 'combatSpellCastPreview': // Yirin's Attunement counter
      return (state.fxSpellsCastPreview ?? 0) === action.count ? state : { ...state, fxSpellsCastPreview: count(action.count) };
    case 'combatFriendlyDeathPreview': // Cindara's live Avenge tracker
      return (state.fxFriendlyDeathPreview ?? 0) === action.count ? state : { ...state, fxFriendlyDeathPreview: count(action.count) };
    case 'combatBladeAttackPreview': // Gorun's live grant / countdown
      return (state.fxBladeAttacksPreview ?? 0) === action.count ? state : { ...state, fxBladeAttacksPreview: count(action.count) };
    case 'combatScoutPreview': {
      // Squirl Scout's live snowball (R-TEXT-11) + Conductor's run-wide improvement grown this fight, per side
      // (owner 2026-10-24): the two ride one bridge action.
      const cp = action.conductor ?? 0, ce = action.conductorEnemy ?? 0;
      const op = action.orchestral ?? 0, oe = action.orchestralEnemy ?? 0;
      if ((state.fxScoutPreview ?? 0) === action.amount && (state.fxConductorPreview?.player ?? 0) === cp && (state.fxConductorPreview?.enemy ?? 0) === ce
        && (state.fxOrchestralPreview?.player ?? 0) === op && (state.fxOrchestralPreview?.enemy ?? 0) === oe) return state;
      return { ...state, fxScoutPreview: count(action.amount), fxConductorPreview: cp === 0 && ce === 0 ? undefined : { player: cp, enemy: ce },
        fxOrchestralPreview: op === 0 && oe === 0 ? undefined : { player: op, enemy: oe } };
    }
    default:
      return state;
  }
}

function reduceCore(state: RunState, action: Action, inner?: ReduceInner): RunState {
  // Read-only rejections run BEFORE the deep clone — every no-op dispatch (a click while a Discover is
  // open, an out-of-phase action) used to pay the full structuredClone below for nothing.
  // A finished run (loss or victory) takes no more actions — restart goes through the store.
  if (state.phase === 'gameover' || state.phase === 'victory') return state;
  // VERSUS DUOS (R-DUOS-PASS-01): a teammate's pass lands whatever the phase or modal (it waits for room / the Shop).
  // DUOS-ONLY CARDS (R-DUOS-CARDS-05): the teammate's board as this run last saw it (Matchmaker reads it). A shallow
  // update: nothing else on the run moves, so no draft is cloned. Counts are clamped (they come from the client).
  if (action.type === 'noteMateTribes') {
    if (!state.duos || !action.tribes || typeof action.tribes !== 'object') return state;
    const tribes: Partial<Record<Tribe, number>> = {};
    for (const [t, n] of Object.entries(action.tribes)) {
      if (!(TRIBES as readonly string[]).includes(t) || t === 'neutral') continue;
      tribes[t as Tribe] = Math.min(7, Math.max(0, Math.floor(typeof n === 'number' && Number.isFinite(n) ? n : 0)));
    }
    return { ...state, duos: { ...state.duos, mateTribes: tribes } };
  }
  if (action.type === 'receivePass') {
    // DUOS-ONLY CARDS (R-DUOS-CARDS-01): a TEAM EFFECT rides the pass channel (`passFrom: 'team'`); this run resolves it.
    if (isDuosTeamWire(action.card)) {
      const fx = receiveTeamEffect(state, action.from, action.seq, action.card.team);
      // A Triple Reward from the teammate: this run's own Gild reward path (every modifier it carries).
      if (fx !== state && action.card.team.kind === 'tripleReward' && fx.duos!.received.includes(`${action.from}:${action.seq}`)) {
        const tr = action.card.team;
        const tier = typeof tr.tier === 'number' && Number.isFinite(tr.tier) ? Math.min(7, Math.max(1, Math.floor(tr.tier))) : undefined;
        for (let i = 0; i < Math.min(5, Math.max(1, Math.floor(tr.count))); i++) grantGoldenDiscover(fx, false, { tier, synergy: tr.synergy === true });
      }
      if (fx !== state && fx.phase === 'recruit' && fx.hand.length > state.hand.length) checkTriples(fx);
      return fx;
    }
    const next = receiveDuosPass(state, action.from, action.seq, action.card);
    // A card the teammate passed LANDED: your team passed a card (Hitchhiker, `teamPassedCard`, R-DUOS-CARDS-01).
    // (A Magic Hat copy, `passHat`, is a copy, not a pass: no pass watcher hears it. R-DUOS-MAGICIAN-01. Nor is Cindy's
    // Golden Gratitude copy, `passGratitude`. R-DUOS-CINDY-01.)
    const copyPass = (action.card as { passHat?: unknown }).passHat === true || (action.card as { passGratitude?: unknown }).passGratitude === true;
    if (next !== state && next.duos?.received.includes(`${action.from}:${action.seq}`) && !copyPass) {
      fireTeamPassTriggers(next, { mine: false, cardId: action.card.cardId });
    }
    // CINDY (R-DUOS-CINDY-01): the Gilded copy my teammate's buy owed me landed (or waits for room): the power is paid.
    if (next !== state && next.duos?.received.includes(`${action.from}:${action.seq}`) && (action.card as { passGratitude?: unknown }).passGratitude === true) {
      gratitudeLanded(next, action.card);
    }
    // ANCIENT OF BONDS x Priestess (R-ANCDUOS-01): the teammate's pass carries my left-most minion's gain (`passBonds`).
    // It lands with the card, on the one action that records its pass key, so never twice and never without the card.
    if (next !== state && next.duos?.received.includes(`${action.from}:${action.seq}`)) ancientReceivePassBonds(next, action.card);
    // A PASSED CARD CAN COMPLETE A TRIPLE (owner 2026-10-29: "passing needs to check for triples"; R-DUOS-PASS-06): the
    // same `checkTriples` every other way into the hand runs, the moment it lands in the Shop. A pass that lands while
    // a fight is on is caught by the shop-open check (the combat carry-back rule), never mid-fight under a live board.
    if (next !== state && next.phase === 'recruit' && next.hand.length > state.hand.length) checkTriples(next);
    return next;
  }
  if (action.type === 'passRefunded') return refundDuosPass(state, action.seq);
  if (action.type === 'restoreEffectPass') return restoreEffectPass(state, action);
  // Nothing owed — a late or duplicate resolve (the UI timer racing a click) is a free no-op, not a clone.
  if (action.type === 'resolveShopDeath' && !state.pendingDeath) return state;
  // No window open — a late or duplicate expiry tick (Thymepiece) is a free no-op, not a clone.
  if (action.type === 'sellWindowExpired' && !state.sellBonusWindow) return state;
  // THE SHOP CLOCK LOCK (owner 2026-09-30, R-TIMER-LOCK-01): once the recruit clock reached 0:00 the Shop's player
  // actions (buy / sell / play / roll / upgrade / hero power / Equipment / Henchman) are refused — ONE predicate
  // shared with the UI, keyed on an exhaustive per-action table so a new action cannot forget it (`shopClock.ts`).
  if (blockedByShopClock(state, action)) return state;
  // A repeat expiry (or one outside the Shop) is a free no-op.
  if (action.type === 'shopClockExpired' && (state.phase !== 'recruit' || state.shopClockExpired)) return state;

  // (The display-only combat previews never reach here: `reduce` takes them through `reduceCombatPreview`.)
  // Recruit actions apply only in the recruit phase; `settleCombat` / `resolveCombat` only in combat.
  if (state.phase !== 'recruit' && action.type !== 'resolveCombat' && action.type !== 'settleCombat' && action.type !== 'landCombat') return state;

  // Modal recruit states — a pending Discover / Choose One / targeted Battlecry — block every other board
  // action until they resolve. The player can still inspect (a UI-only concern), so a Discover can be
  // minimized to read the board without any action invalidating the pending pick.
  // (`devGrant` is exempt too: the Scene Builder must stay responsive with an overlay up, and a reward that
  // raises a Discover now queues behind the open modal rather than stacking on it.)
  //
  // End Turn (`faceOmen`) is exempt SPECIFICALLY when a battlecry aim (`pendingTarget`) is the blocker, and
  // this is load-bearing. The round timer pauses for the Discover / quest / Runeforge overlays but NOT for an
  // aim (R-TIMER-AIM-01). An aim held from the hand closes at 0:00 (`shopClockExpired`), but a committed aim from
  // an older save does not, and the UI blocks its target pick (`timeUp`). With End Turn also rejected here, the
  // player was permanently softlocked, and since `pendingTarget` is saved, a reload landed straight back in it
  // (owner report 2026-07-22). `faceOmen` auto-resolves a pending target onto a random legal target (R-TARGET-07),
  // so ending the turn is a safe, defined escape.
  // The exemption is deliberately NARROW — only `pendingTarget`, NOT the other modals: `chooseOne`'s options
  // stay clickable under `timeUp` (so it can always be resolved and needs no escape), and letting End Turn fire
  // over an open Discover / Choose One / quest / Runeforge would strand it going into combat.
  const endTurnEscapesAim = action.type === 'faceOmen' && (!!state.pendingTarget || !!inner?.aimSettled);
  // The clock reaches 0:00 under an aim (R-TIMER-AIM-01), so its expiry has to get past this gate to lock the Shop and close the aim.
  const clockEndsAim = action.type === 'shopClockExpired' && !!state.pendingTarget;
  // COMBAT TRANSITIONS ARE EXEMT TOO (found 2026-08-07 by the seed-7 hard bot). The phase guard above allows
  // ONLY `settleCombat`/`resolveCombat` while `phase === 'combat'`. So if a modal is open during a fight, the
  // phase guard rejects the modal-resolving action AND this guard rejects the transition — a hard deadlock
  // with no legal move, for a player as much as a bot. A Discover raised mid-combat is the reachable case.
  // Letting the transitions through is safe: the modal is untouched and presents itself in the next recruit
  // phase, which is where a Discover can be answered anyway.
  const combatTransition = action.type === 'resolveCombat' || action.type === 'settleCombat' || action.type === 'landCombat';
  // `resolveShopDeath` IS EXEMPT TOO (owner report 2026-09-18, Cage Breaker): its Shout stamps the destroy AND opens
  // the Discover in one commit, so the UI's landing timer dispatched this into an open modal and was refused here —
  // the body stood under the Discover until the pick, whose safety pass (top of `reduce`) settled the death in the
  // same instant the overlay closed: a death nobody saw. Letting it through changes NO ordering — the death settles
  // before the pick resolves either way — it only lets the settle be its own commit, so the shop can play the
  // dissolve and THEN raise the Discover (Recruit.tsx holds the overlay on `pendingDeath`).
  const settlesDeath = action.type === 'resolveShopDeath' && !!state.pendingDeath;
  // THE AWAKENING LEADS THE RUNEFORGE (R-ANCIENT-ORDER-01): the Ancient pick is answerable through the open forge.
  const ancientLeadsForge = action.type === 'pickAncient' && ancientLeadsRuneforge(state);
  if (modalOpen(state) && !combatTransition && !settlesDeath && !ancientLeadsForge && action.type !== 'discover' && action.type !== 'chooseOne' && action.type !== 'cancelChoice' && action.type !== 'battlecryTarget' && action.type !== 'buyQuest' && action.type !== 'pickPower' && action.type !== 'buyRune' && action.type !== 'skipRuneforge' && action.type !== 'rerollRuneforge' && action.type !== 'devGrant' && action.type !== 'devFableQuest' && action.type !== 'closeScout' && !endTurnEscapesAim && !clockEndsAim) {
    return state;
  }

  // ANCIENTS: the awakening Discover PAUSES THE SHOP (owner ruling 3). It is its own gate rather than a `modalOpen`
  // member so it never changes how the other modals queue: a quest / Runeforge / Discover raised alongside it stays
  // answerable (the UI presents those first), and only the Shop's own actions wait for the pick.
  if (ancientOfferOpen(state) && !combatTransition && !settlesDeath && action.type !== 'pickAncient'
    && action.type !== 'discover' && action.type !== 'chooseOne' && action.type !== 'cancelChoice' && action.type !== 'battlecryTarget'
    && action.type !== 'buyQuest' && action.type !== 'pickPower' && action.type !== 'buyRune' && action.type !== 'skipRuneforge'
    && action.type !== 'rerollRuneforge' && action.type !== 'devGrant' && action.type !== 'closeScout') {
    return state;
  }

  // Disco Dan: turn 1 is a pure Setlist — resolve the three locked Discovers, then end the turn straight into
  // combat. Every shop action (buy / sell / roll / upgrade / play / hero power) is blocked until turn 2;
  // Discover, board reordering, FREEZE, and ending the turn (faceOmen) stay open. Freeze is free and changes
  // nothing this turn, it only keeps the turn-1 Shop for turn 2, so it was never meant to be locked
  // (R-DISCO-02, player report 2026-11-20: "it wont let me freeze the turn 1 shop").
  if (state.heroId === 'discodan' && state.wave === 1
    && (action.type === 'buy' || action.type === 'sell' || action.type === 'roll'
      || action.type === 'upgrade' || action.type === 'play' || action.type === 'heroPower')) {
    return state;
  }

  // PERF: `lastCombat` is a large read-only result (the whole prior fight's event log + initial board
  // snapshots) that the reducer never mutates in place — it only ever REPLACES the reference (faceOmen).
  // So deep-clone everything ELSE and share lastCombat by reference, dropping ~80–90% of the per-dispatch
  // clone cost (otherwise every recruit click re-cloned the entire event graph for nothing).
  //
  // `servedBoards` earns the same carve-out (perf audit 2026-08-06): it accumulates one full BoardSnapshot
  // per wave and is only ever REPLACED wholesale (`{ ...old, [wave]: pick }` — the pinning pass and the
  // faceOmen serve), never mutated in place. By late game it measured ~90% of what remained of the clone
  // (0.23ms of 0.26ms at 17 pinned snapshots), paid on every buy/roll/sell/reposition for a structure no
  // action touches. If a future action ever needs to EDIT a pinned snapshot, it must replace the whole
  // record (as both existing writers already do) — mutating in place would leak across states.
  const { lastCombat, servedBoards, ...rest } = state;
  const s = structuredClone(rest) as RunState;
  // PER-ACTION FX SCRATCH (shop deaths / Echoes, and equip cues) is cleared HERE, on the CLONE, not on the
  // input above. Two things depend on that:
  //   · a REFUSED action returns `state` untouched — every rejection above happens before this clone, so a
  //     no-op is byte-identical, which the older input-side clears could not promise once the buffer held
  //     something;
  //   · the action's own stamps still start from empty, which is what stops cues ACCUMULATING — the bug that
  //     made the fifth Alchemist Frank play the equip animation five times (owner report 2026-08-28).
  if (s.shopDeathFx?.length) s.shopDeathFx = [];
  if (s.echoAgainFx?.length) s.echoAgainFx = [];
  if (s.equipFx?.length) s.equipFx = [];
  if (s.shopStirFx?.length) s.shopStirFx = [];
  if (s.runeKeywordFx) s.runeKeywordFx = undefined;
  if (s.sotBeatFx?.length) s.sotBeatFx = []; // Start-of-Turn beats (R-SOT-BEAT-01) — same per-action contract
  s.lastCombat = lastCombat;
  s.servedBoards = servedBoards;
  // Sable: mirror this turn's Soulbind onto the stateless `addBuff` hook. MUST be stamped from the DRAFT `s`,
  // never from `state` — unlike `stampImproveReps` (which stamps a plain number) this captures the BOARD ARRAY,
  // and the pre-clone board is thrown away by the `structuredClone` directly above. Stamping it earlier meant
  // every mirrored buff landed on a discarded object, so the bond silently did nothing (owner report 2026-08-16).
  stampSableBond(s);
  stampSharedSpoils(s); // Rune of Shared Spoils rides the same stateless addBuff hook, from the same draft
  stampXeroxBond(s); // Xerox × Ancient of Bonds: the bound pair, from the same draft (validated: a gone end breaks it)
  stampVaultkeeper(s); // Vaultkeeper: the addBuff hook's live run, from the same draft (owner 2026-10-10)
  s.lastShoutFiresBy = undefined; // its per-card split (Rune of the Whelps)
  s.lastShoutFires = 0; // transient per-action Shout-fire count (set by a Battlecry play → read by the Shout quest tick)
  s.lastEchoFires = 0; // transient per-action out-of-combat Echo-fire count (set by fireRecruitDeathrattles → read by the deathrattle quest tick)
  s.lastRallyFires = 0; // transient per-action SHOP-Rally-fire count (set by fireShopRally → read by the rally quest tick)
  s.questTendrilFx = []; // transient per-action list of quest-triggered units (read by the tendril FX)
  s.shoutLinkFx = []; // transient per-action Shout chain links (Dawnclaw / Mykel, R-SHRIEKER-BEATS-01)
  if (s.shoutAgainFx?.length) s.shoutAgainFx = []; // the Shouts a Drakko made go off again (R-DRAKKO-BEAT-01)
  s.epicFireFx = []; // transient per-action epic multiplier fires (R-FX-EPIC-FIRE-01)
  s.lastEotFires = 0; // transient per-action End-of-Turn-fire count (set by applyEndOfTurn → read by the EoT quest tick)
  // The consume swirl is a PER-ACTION payload too. It used to be cleared only by the handful of call sites that
  // assigned it wholesale, while every other consumer APPENDED — so Set 2's shop-eating Demons grew the list
  // across actions and the UI replayed every past consume on each new one. That showed up as ghost minions
  // stacking over the shop, and as a card that hadn't eaten (Demon Horse) appearing to eat alongside one that had
  // (Hellrider) — owner report 2026-07-25. Clearing here makes each action's consumes self-contained, which
  // is what the FX wants, and leaves multi-consume actions (Feastmaster Vhal's two neighbours) animating fully.
  s.fodderEaten = [];
  s.shopEaten = []; // Set 2's shop-minion consume swirl — same per-action contract, separate channel
  s.starformFx = []; // Set 3's Starform pulls (consume-shop / consumed / collapse) — same per-action contract
  s.bounceFx = []; // the cross-target re-cast hops (spell-bounce / ruby-bounce) — same per-action contract
  if (s.rubyRiderFx?.length) s.rubyRiderFx = []; // the special-Ruby rider cues (Ripple / Dark / Golden) — same per-action contract
  s.lassoFx = []; // the Shop steals this action (the `lasso` beam cascade) — same per-action contract
  s.castFx = []; // the rune-/minion-cast spells this action (the cast preview) — same per-action contract
  if (s.aleRecruitFx?.length) s.aleRecruitFx = []; // the cards a Reinforcing Ale gave (R-FX-REINFORCING-ALE-01) — same per-action contract
  if (s.recastFx?.length) s.recastFx = []; // the extra resolutions of a spell cast again (R-FX-MULTICAST-DROP-01) — same per-action contract
  s.gainCardFiredUids = []; // per-action: which hand arrivals already fired onGainCard (see the hand diff in `reduce`)
  s.gainAttackFiredUids = []; // per-action: Attack gains already dispatched inside the action (per-card EoT waves)
  s.starformGainFired = undefined; // per-action: Starform growth already dispatched as `starformGained` (see the diff in `reduce`)
  s.equipmentSpellCasts = []; // per-action: spells an Equipment activation cast (the Keg's Ale) — for the use cue
  s.equipmentFxBuffed = []; // per-action: board bodies an Equipment's effect buffed — the use cue's destination

  if (inner?.hold) { s.pendingTarget = inner.hold; return s; } // a held play: the prompt opens, nothing else moves
  switch (action.type) {
    case 'buy': {
      // The right-hand spell slot: pays its own (modifiable) cost, into the hand.
      // No triple / buy-trigger — a spell isn't a minion.
      if (s.spell && s.spell.uid === action.uid) {
        const spellDef = CARD_INDEX[s.spell.cardId];
        if (!spellDef) return state;
        const spellFree = (s.nextCardFree ?? 0) > 0; // Rune of Festival Wages: "your next card costs 0" — spells included
        // ANCIENT OF FORTUNE × Ayse: an Enchanted spell's printed cost is capped first (`ancientEnchantedSpellCut`).
        const cost = spellFree ? 0 : Math.max(0, (spellDef.cost ?? 0) - spellCostReduction(s, spellDef) - ancientEnchantedSpellCut(s, s.spell) - quarterCutOf(s.spell)); // `spellDef` is load-bearing: Rune of Thrift keys on it
        if (s.embers < cost || s.hand.length >= handCap(s)) return state;
        const handBefore = s.hand.length;
        spendGold(s, cost);
        spendFreeCard(s, spellFree);
        if (s.cadenceSpellOff) procRuneId(s, 'rune_cadence');
      if (s.cadenceSpellOff) s.cadenceSpellOff = undefined; // Rune of Cadence: the armed spell discount is spent
        const boughtSpell: BoardCard = {
          uid: `b${s.uidSeq++}`,
          cardId: spellDef.id,
          tribe: spellDef.tribe,
          attack: spellDef.attack,
          health: spellDef.health,
          keywords: [...spellDef.keywords],
          golden: false,
        };
        pushBought(s, boughtSpell, handBefore);
        magicHatBuy(s, boughtSpell); // Magician: a bought spell goes into the hat like any card
        // Croupier Ayse: an Enchanted slot spell advances her prize counter too (owner 2026-08-22: the slot rolls for the
        // mark). It never did: the slot was the one buy path without this call (R-LUCKYSEAT-01). After the push, so a
        // prize that lands in hand sees the real hand.
        ciaBuyEnchanted(s, s.spell);
        s.spell = null; // bought — the slot stays empty until the next roll
        tiffBuyDiscount(s, spellDef); // Tiff: a spell buy banks a Dragon Tamer discount
        applySpellBought(s, spellDef.id); // Set 2 — fires `spellBought` (Moonhowl Mentor mints a Mage-Pup taught this spell)
        keshiCrownBuy(s, spellDef); // Keshi: a bought spell banks its tier toward the Crown
        return s;
      }
      const i = s.shop.findIndex((c) => c.uid === action.uid);
      if (i < 0) return state;
      const offer = s.shop[i]!;
      const card = CARD_INDEX[offer.cardId];
      if (!card) return state;
      // A spell offer sitting in the minion row (Spell Cart's spell shop) buys into the hand at its OWN cost,
      // exactly like the right-hand spell slot — no minion creation / triple.
      // NEXUS: a Shard goes straight into the Core. It is not a Shop spell and never a card in hand, so no spell hook,
      // discount or hand limit touches it.
      if (isShardId(card.id)) {
        const price = shardPrice(s, card.id);
        if (s.embers < price || !coreOf(s)) return state;
        spendGold(s, price);
        s.shop.splice(i, 1);
        if (offer.shardFor) topUpTavern(s, { held: s.shop.filter((o) => o.shardFor).length }); // it had taken a minion's place
        buyShard(s, card.id);
        return s;
      }
      if (card.spell) {
        const rowSpellFree = (s.nextCardFree ?? 0) > 0; // Rune of Festival Wages (see the spell-slot buy above)
        const sCost = rowSpellFree ? 0 : Math.max(0, (card.cost ?? 0) - spellCostReduction(s, card) - ancientEnchantedSpellCut(s, offer) - (offer.cartCut ? 1 : 0) - quarterCutOf(offer)); // pass the def — see the spell-slot buy above
        if (s.embers < sCost || s.hand.length >= handCap(s)) return state;
        const rowHandBefore = s.hand.length;
        spendGold(s, sCost);
        spendFreeCard(s, rowSpellFree);
        s.shop.splice(i, 1);
        if (offer.cartCut) for (const o of s.shop) o.cartCut = undefined; // Spell Cart: the first buy spends the cut
        ciaBuyEnchanted(s, offer); // Croupier Ayse: an Enchanted buy advances her prize counter
        const rowSpell: BoardCard = { uid: `b${s.uidSeq++}`, cardId: card.id, tribe: card.tribe, attack: card.attack, health: card.health, keywords: [...card.keywords], golden: false };
        pushBought(s, rowSpell, rowHandBefore);
        magicHatBuy(s, rowSpell); // Magician: same for a spell bought out of the minion row
        tiffBuyDiscount(s, card); // Tiff: a spell buy banks a Dragon Tamer discount
        // There are TWO ways to buy a spell — the right-hand spell slot and a spell offer in the minion row —
        // and `spellBought` must fire from both. It only fired from the slot, so Moonhowl Mentor silently did
        // nothing for any spell bought from the row (owner report 2026-07-24: buying Spirit Fire didn't proc).
        applySpellBought(s, card.id);
        keshiCrownBuy(s, card); // Keshi: same for a spell bought out of the minion row
        return s;
      }
      // THE STARFORM (owner rules A + B, 2026-09-13): buying it charges its LIVE price (`offerBuyPrice`: the
      // offer's `cost`, every regular discount applied — Cadence / Trade-In / Gift / Thymepiece / the free first
      // buy, each SPENT exactly as a minion buy spends it) and your LEFT-MOST Celestial CONSUMES it (`buyStarform`
      // → the consume path: `starformRemoved('consume')`, so Zenith re-creates and Twin Star hears the gain). With
      // no Celestial on board the Gold is still taken and the token is simply lost (consumed into nothing, reason
      // `consume`). Nothing enters the hand, nothing returns to the pool, no triple, no gild, no dupe /
      // Transcription copy (there is no body to copy), no Restocking refill (nothing left the pool). It still
      // COUNTS as a minion bought: the board's `onBuy` watchers hear it (with a Celestial stand-in as the bought
      // body), and the buy tallies — `cardsBought` / quest buy objectives / `cardsBoughtThisTurn` (the post-action
      // block in `reduce`, keyed off the action), Juggler, Gorr, Keshi, Ayse's Enchanted count, Cadence's
      // spell-discount arming, Fried Circuits — all tick exactly as for a paid buy.
      if (offer.starform) {
        const { cost: sfCost, freeBuy: sfFree, firstBuyFree: sfFirst, cadenceOff: sfCad, tradeInOff: sfTi, spiritOff: sfSpirit, loyalFree: sfLoyal } = offerBuyPrice(s, offer);
        if (s.embers < sfCost) return state;
        const standIn = starformStandIn(s, offer);
        spendGold(s, sfCost);
        if (sfSpirit > 0) s.spiritDiscount = 0; // (a Starform is no Spirit — never non-zero; kept for symmetry with the minion path)
        if (sfCad) { procRuneId(s, 'rune_cadence'); s.cadenceMinionOff = undefined; }
        if (sfTi) { procRuneId(s, 'rune_trade_in'); s.tradeInTribe = undefined; }
        if (sfFirst) s.freeBuyUsedThisTurn = true; else spendFreeCard(s, sfFree); // one source pays, as in `payMinionPrice`
        noteLoyalCustomerBuy(s, sfLoyal); // Loyal Customer: the Starform is a minion bought
        ancientSpendRobinBonds(s, offer.cardId); // ANCIENT OF BONDS × Robin: a matching buy spends its type's mark
        ancientNoteMinionBuy(s); // ANCIENT OF TIME × Frank: the Starform is a minion bought (one of the first 3)
        ancientTradesBuy(s); // ANCIENT OF FORTUNE × Tradesman: a minion bought gains a free Refresh
        buyStarform(s); // removes the offer, buffs the left-most Celestial, fires `starformRemoved('consume')`
        ciaBuyEnchanted(s, offer);
        if (s.runeCadence) s.cadenceSpellOff = runeStacksOf(s, 'rune_cadence');
        if (s.friedCircuitsStepAtk || s.friedCircuitsStepHp) {
          s.friedCircuitsBuys = (s.friedCircuitsBuys ?? 0) + 1;
          const aAtk = (s.friedCircuitsStepAtk ?? 0) * s.friedCircuitsBuys;
          const aHp = (s.friedCircuitsStepHp ?? 0) * s.friedCircuitsBuys;
          for (const o of s.shop) if (defIsTribe(CARD_INDEX[o.cardId], 'mech', s)) addOfferBuff(o, 'Fried Circuits', aAtk, aHp);
        }
        fireOnBuyWatchers(s, standIn);
        drakkoQuestBuy(s, card);
        chronosQuestBuy(s, card);
        tiffBuyDiscount(s, card);
        gorrQuestBuy(s, card);
        jugglerBuy(s, offer.cardId);
        magicHatBuy(s, null); // Magician: a Starform is a card bought (it counts), but leaves no card to put in the hat
        keshiCrownBuy(s, card);
        return s;
      }
      // Displacement: a minion stashed in the tavern (held) is restored INTACT on buy — all buffs/progression.
      // Buying it back is a FULL, normal buy (owner 2026-12-03, R-SWAP-BUY-01): every on-buy trigger fires, the
      // first-buy effects and Transcription included. Only the price (its flat buy-back) and the body (restored whole,
      // never rebuilt, so the buy-time stat channels are not baked twice) differ from a fresh offer.
      if (offer.held) {
        // THE price: the buy-back base through the rule-based pricing (R-SWAP-BUY-01) — the same `offerBuyPrice` the
        // Shop's cost coin reads, so the shown price is the charged price.
        const heldPrice = offerBuyPrice(s, offer);
        if (s.embers < heldPrice.cost || s.hand.length >= handCap(s)) return state;
        s.shop.splice(i, 1);
        minionBuyHead(s, offer); // TIME counts the buy, Tradesman × Fortune's free Refresh, Ayse's Enchanted count
        ancientSpendRobinBonds(s, offer.cardId); // ANCIENT OF BONDS × Robin: a matching buy spends its type's mark
        const heldHandBefore = s.hand.length;
        payMinionPrice(s, heldPrice); // the Gold, and every one-shot discount the price used
        restockAfterBuy(s, offer, i); // Rune of Restocking: a first buy of the turn refills the slot
        minionBuyMeters(s, heldPrice.loyalFree); // Cadence arms its spell discount, Loyal Customer counts, Fried Circuits steps
        // The held body comes back intact PLUS every buff the offer accrued in the Shop (Veinstorm Rubies,
        // Fortify, …) and a Golden Touch re-gild — `restoreHeldOffer`, the one fold shared with the swap-back
        // path (owner bug report 2026-09-21: Veinstorm on a displaced Chimerus "did not buff it").
        const restored: BoardCard = restoreHeldOffer(s, offer);
        pushBought(s, restored, heldHandBefore);
        buyTriggers(s, card, restored); // applyOnBuy (Broker & co.), the first-buy dupe, Transcription
        boughtMinionTail(s, card, offer.cardId, restored); // Drakko / Chronos / Tiff / Gorr / Juggler / Hat / Gratitude / triples / Keshi
        return s;
      }
      // THE price — `offerBuyPrice` is the single source for every price source and discount, shared with the
      // UI's cost coin so the shown price IS the charged price (Doc Bot holds the pair equal).
      const price = offerBuyPrice(s, offer);
      if (s.embers < price.cost || s.hand.length >= handCap(s)) return state;
      s.shop.splice(i, 1);
      // ANCIENTS × Frantic Frank (no-ops unless the run has them): DEATH's free buy is spent (the rest of the set goes
      // back to 2 Gold), TIME counts the buy, and a Clearance offer buys in as a Clearance minion.
      const clearanceBuy = ancientOnClearanceBuy(s, offer);
      minionBuyHead(s, offer); // TIME counts the buy, Tradesman × Fortune's free Refresh, Ayse's Enchanted count
      ancientSpendRobinBonds(s, offer.cardId); // ANCIENT OF BONDS × Robin: a matching buy spends its type's mark (a price)
      const buyHandBefore = s.hand.length;
      payMinionPrice(s, price); // the Gold, and every one-shot discount the price used
      restockAfterBuy(s, offer, i); // Rune of Restocking: the first buy of the turn refills the slot
      minionBuyMeters(s, price.loyalFree); // Cadence arms its spell discount, Loyal Customer counts, Fried Circuits steps
      const bought = buildBoughtBody(s, offer, card, clearanceBuy);
      pushBought(s, bought, buyHandBefore); // buy → hand (Battlegrounds flow), LEFT of anything its Gold granted
      // (a card reaching hand now fires `onGainCard` from the hand diff in `reduce` — see there)
      buyTriggers(s, card, bought); // applyOnBuy (Broker & co.), the first-buy dupe, Transcription
      boughtMinionTail(s, card, offer.cardId, bought); // Drakko / Chronos / Tiff / Gorr / Juggler / Hat / Gratitude / triples / Keshi
      return s;
    }

    case 'play': {
      // hand → board (Battlegrounds: play to trigger summon-buffs + Battlecry)
      const i = s.hand.findIndex((c) => c.uid === action.uid);
      if (i < 0) return state;
      const card = s.hand[i]!;
      // Disco Dan's Setlist tier lock / Brackus's Gold-spent lock / the Hourglass Reserve's next-turn lock —
      // unplayable until the gate opens. The same predicate gates every other hand → board route.
      if (handCardLocked(s, card)) return state;

      const def = CARD_INDEX[card.cardId];

      // ── CHOOSE ONE: THE CHOICE COMES FIRST (owner ruling 2026-08-28) ─────────────────────────────────────
      // "You should drag the spell up, then choose one, then target a minion to buff." So playing a Choose One
      // card COMMITS NOTHING: no card leaves hand, no minion reaches the board, no counter moves, no RNG is
      // drawn. All this branch does is open the prompt.
      //
      // Once the branch is picked, the play is REPLAYED from the top with the pick in hand (`chooseOnePick`),
      // so every consequence below — the cards-played meter, `playedThisTurn`, the board splice + Odelle, the
      // summon buffs in `playCard`, the Attachment/Refrain riders (and Refrain's RNG roll), triples, the golden
      // Discover — fires exactly ONCE, AFTER the choice, in the same order it always did. That equivalence is
      // what makes the deferral safe for old recordings: the action SEQUENCE for a minion Choose One is
      // unchanged (`play` → `chooseOne` → maybe `battlecryTarget`), only the moment the body appears moves.
      //
      // It is also what makes a cancel a pure no-op: there is nothing to undo.
      //
      // Skipped for a card whose branches are ALREADY all enabled (`chooseBothActive` — a golden Orivax, or
      // Facetwright / Veinbreaker under their runes): those never prompt, so they fall straight through and
      // resolve every branch at the normal site.
      //
      // LEGACY REPLAY SHAPE: before this change a targeted Choose One SPELL was aimed during the drag, so an
      // old recording carries `play { targetUid }`. That shape still routes down the old target-first path
      // (see the spell branch below) — `!action.targetUid` is what separates the two, and nothing in the new
      // flow ever sends a `targetUid` on a Choose One play.
      if (def?.chooseOne?.length && !card.borrowed && !action.targetUid
          && s.chooseOnePick?.uid !== card.uid && chooseOneNeedsChoice(s, card, def)) {
        // A minion needs a free board slot before we bother asking (a spell takes none). Checked here as well
        // as at the normal site so a full board refuses the play outright rather than prompting for nothing.
        if (!def.spell && !def.ruby && s.board.length >= CONFIG.boardMax) return state;
        // A targeted Choose One SPELL with no legal target fizzles before the prompt (kept in hand, nothing
        // spent) — exactly as it did when the drag had to hit a target, and so the pick can never open an aim
        // with no answer. Minions deliberately do NOT fizzle: a Runic Beetle with no other Beast still plays as
        // a body; its grant finds no legal recipient (R-TARGET-03: never itself) and simply does nothing.
        if (def.spell && def.target && chooseOneTargetPool(s, def).length === 0) return state;
        s.chooseOne = { uid: card.uid, cardId: def.id, spell: !!def.spell, toIndex: action.toIndex };
        return s;
      }

      // Set 2 — the play-count meter (Mountainbond). "Cards" means EVERYTHING you play: minions, spells and
      // Rubies alike (owner 2026-07-29). It was on the minion branch only, so spells never counted. Fired here,
      // once, before the type branches — every branch below is a real play. A fizzle (no legal target) returns
      // the ORIGINAL `state`, so an increment on the draft is discarded with everything else, which is correct.
      applyCardsPlayed(s, 1, !!def && !def.spell && !def.ruby); // `minionsOnly` meters (Derenor) count minion plays only
      // ANCIENT OF BONDS × Brackus (a no-op unless picked): the same one-per-real-play point, with the card's identity.
      ancientOnCardPlayed(s, card);

      // Funeral on Loan: playing a BORROWED minion triggers its Echo out of combat, then it's destroyed.
      //
      // It OCCUPIES ITS DROP SLOT while the Echo fires (owner report 2026-08-04: a borrowed Dawnclaw dropped
      // beside a Shout "does not trigger the adjacent shouts"). Positional Echoes need the body to actually
      // BE somewhere — Dawnclaw's neighbours, Legion Shepherd's overflow counting against a real board — so
      // the card is spliced in at `toIndex` for the duration of the trigger and removed after, never staying.
      if (card.borrowed) {
        s.hand.splice(i, 1);
        s.playedThisTurn = [...(s.playedThisTurn ?? []), card.cardId];
        const at = Math.max(0, Math.min(action.toIndex ?? s.board.length, s.board.length));
        // TWO BEATS, not one silent mutation (owner report 2026-08-28). The arrival is seen to take a slot,
        // and the Echo + departure get an animation window of their own — the gameplay and its ORDER are
        // unchanged, both helpers live in recruit.ts beside the trigger primitive they use.
        landBorrowed(s, card, at);
        return s;
      }

      // Discover-on-play (data-driven): playing this card isn't a minion — it opens a Discover (a peek) and
      // is consumed (no board slot). The offer is resolved from the card's `discoverOnPlay` spec against the
      // live run. These are untargeted, so Yazzus does NOT multiply them (we return before `spellCasts`) —
      // exactly one Discover. Covers Sprout / Help Wanted / Tribe Portal / Corpse Board and the golden
      // Triple Reward token; new Discover spells need only the data field, no reducer change.
      if (def?.discoverOnPlay) {
        const dop = def.discoverOnPlay;
        s.hand.splice(i, 1);
        s.playedThisTurn = [...(s.playedThisTurn ?? []), card.cardId]; // counts as a card played (Rune of Action)
        // `grantKeywords` bakes keywords onto whatever is PICKED (Grave Invitation: an Echo minion that also
        // gains Rise + Taunt). Routed through `discoverKeywords`, the same channel the quest rewards use — the
        // pick-time application already lives there, so this only has to arm it. Without this the field parsed
        // and validated but nothing ever read it, and the grant silently did nothing.
        if (dop.grantKeywords?.length) s.discoverKeywords = [...dop.grantKeywords];
        // Discover a SHOP SPELL (Rift-Sunk Codex) — a spell Discover ignores tier/tribe/filter (it draws the
        // tavern spell pool up to the current tier). Multi-cast by the full spell multiplier, like the minion
        // path below.
        if (dop.spell) {
          const spellCastsN = def.singleCast ? 1 : spellCasts(s, def, card);
          withHandCast(def.id, () => { for (let n = 0; n < spellCastsN; n++) { queueDiscover(s, { kind: 'spell' }); noteSpellCast(s, def); } }); // a cast FROM HAND (the from-hand gate)
          noteHandCastPlay(s, def); // the from-hand meters (Secret Exchange / Wyrm's Hoard): one per card played
          if (!def.singleCast) spendNextSpellCharge(s);
          if (!def.gift) s.nextSpellBonus = undefined; // Starpath Vendor's next-Shop-spell bonus spent
          if (!def.singleCast && s.spellFirstDoubleEachTurn) s.spellFirstUsedThisTurn = true;
          if (!def.singleCast && s.runeSharedPour && ALE_IDS.includes(def.id)) s.sharedPourUsedThisTurn = true;
          spendLastCall(s, def); // Last Call: the armed Ale repeat spent (already folded into the cast count)
          return s;
        }
        // A triple-reward Discover carries the tier it was GRANTED at (`grantedTier`) so its "one tier up" is
        // frozen — taverning up with it in hand no longer bumps the offer. Other Discovers read the live tier.
        // The spec itself is built by the shared `discoverSpecFor` so a taught (Mage-Pup) cast of the same
        // spell offers exactly the same thing.
        const spec = discoverSpecFor(s, def, card.grantedTier);
        if (!spec) return s;
        // A TOKEN here (the Triple Reward) is NOT a Shop spell (owner rule 2026-08-01): it opens its Discover
        // and nothing else. No spell multiplier (Nimbus/Ancient Runes never double it), and no `noteSpellCast`
        // — so it is never the first/last spell the copy effects remember (Recurrence's End-of-Turn recast,
        // Steward of Spells, Recaller, Mushy), never advances a spell tally or threshold, and never fires a
        // spellCast watcher. It still counts as a CARD played (`playedThisTurn`, stamped above).
        if (def.token) {
          // ANCIENTS × Keshi (War / Genesis): a Triple Reward's Discover carries its origin (empty on every other run).
          queueDiscover(s, spec.kind === 'minion' ? { ...spec, ...ancientTripleRewardTag(s, card) } : { ...spec });
          if (card.cardId === 'discoverspell') ancientOnTripleRewardOpen(s); // ANCIENT OF FORTUNE × Keshi: +3 Gold per open
          return s;
        }
        // Multi-cast a Discover-spell by the full spell multiplier — open the Discover once per cast, the extras
        // queued behind the first. `spellCasts` folds in Nimbus (nextSpellExtraCasts), Ancient Runes (spellDoubleAlways)
        // and Spell Thesis (first-spell-each-turn); Yazzus is aimed-only so it's auto-excluded (a Discover spell is
        // untargeted). `singleCast` never multiplies. Bug fix (owner 2026-07-09): the old code read only
        // `nextSpellExtraCasts`, so Ancient Runes' "spells cast twice" silently did nothing for Discover spells.
        const casts = def.singleCast ? 1 : spellCasts(s, def, card);
        // A Discover spell IS a spell cast. This path used to return without ever reaching `castSpell`, so it
        // counted as nothing at all — no `spellsCast`, no quest tally, and no `spellCast` watchers, which is
        // why Sprout didn't trigger Runebloom Matriarch or Groveweaver (owner report 2026-07-27). Once per
        // cast, so a multiplied Discover counts each time, exactly like a multiplied ordinary spell.
        withHandCast(def.id, () => { for (let n = 0; n < casts; n++) { queueDiscover(s, { ...spec }); noteSpellCast(s, def); } }); // a cast FROM HAND (the from-hand gate)
        noteHandCastPlay(s, def); // the from-hand meters (Secret Exchange / Wyrm's Hoard): one per card played
        if (!def.singleCast) spendNextSpellCharge(s); // Nimbus charge spent (already folded into `casts`)
        if (!def.gift) s.nextSpellBonus = undefined; // Starpath Vendor's next-Shop-spell bonus spent
        if (!def.singleCast && s.spellFirstDoubleEachTurn) s.spellFirstUsedThisTurn = true; // Spell Thesis freebie spent
        if (!def.singleCast && s.runeSharedPour && ALE_IDS.includes(def.id) && !s.sharedPourUsedThisTurn) procRuneId(s, 'rune_shared_pour');
        if (!def.singleCast && s.runeSharedPour && ALE_IDS.includes(def.id)) s.sharedPourUsedThisTurn = true; // Shared Pour freebie spent
        spendLastCall(s, def); // Last Call: the armed Ale repeat spent (already folded into the cast count)
        return s;
      }

      // Rubies (set 2): a Ruby plays from hand onto a friendly minion — it grants that minion the Ruby's
      // current Attack/Health as a PERMANENT buff (source 'Ruby', itemized in the inspect breakdown so other
      // Kobolds can key off it), then is consumed. The buff is permanent exactly like a spell buff — shop or
      // combat, it never falls off (owner ruling 2026-07-23). A Ruby is NOT a Shop Spell: it
      // never touches `spellsCast` or any Shop-Spell trigger/quest; it advances its OWN `rubyCasts` counter,
      // and umbrella cards ("both spells and Rubies") read `spellsCast + rubyCasts`. No target → fizzle (kept).
      if (def?.ruby) {
        // A Ruby (target 'any') can land on a warband minion OR a tavern offer (buff it pre-buy) — same as an
        // `any` spell. No valid target → fizzle (kept in hand).
        const boardTarget = s.board.find((c) => c.uid === action.targetUid);
        const offer = s.shop.find((o) => o.uid === action.targetUid && !CARD_INDEX[o.cardId]?.spell);
        // Prismcaster: a Ruby played from hand casts `1 + Σ rubyExtraCast` times (× golden per Prismcaster).
        // Living Grimoire multiplies a RUBY too — it charges "the first spell", and a Ruby is a spell (owner
        // 2026-07-24: the card doesn't say "shop spell"). `grimoireMultActive` reads the charge; it's spent
        // below so the next cast of either kind is single.
        // Shared with the UI's ×N badge (`rubyCastCount`), so the number shown and the number resolved can't drift.
        // SUULOMADES (Season 1): a Ruby is a targeted spell; cast on a Dragon it casts an additional time per copy.
        const rubyDragonExtra = targetExtraCasts(s, { board: boardTarget, offer });
        const casts = rubyCastCount(s) + rubyDragonExtra;
        if (boardTarget || offer) stampTargetCasts(s, rubyDragonExtra, { board: boardTarget, offer });
        spendNextSpellCharge(s, false); // Comet / Nimbus "next spell" charge spent on this Ruby (never a Royal Edict charge: a Ruby is not a Shop spell) (folded into `casts`, owner 2026-09-18)
        ancientNoteTargetedCast(s); // ANCIENT OF BONDS × Hunch: a Ruby is a targeted spell, it spends one of the turn's doubles
        noteDoubleTapCast(s); // Double Tap: a Ruby is a targeted spell, it spends one of the turn's 3 (folded into `casts`)
        // Warding Ruby: its keyword rider (Ward = DS) rides EVERY landing through `fireOnRubyPlayed` — the direct
        // target, the Redirection tail, and every bounce off it — granted only to a KOBOLD (owner spec 2026-07-31:
        // "give it Ward if it is a Kobold"; the stat half lands on anyone). It used to be a trailing grant on the
        // direct target alone, which is why a Ruby bounced by Resonance Idol landed without its Ward (owner
        // report 2026-09-23).
        const kw = def.rubyGrantKeyword;
        // THE SPECIAL RUBIES (owner batch 2026-09-24): a Golden / Splintered / Ripple / Dark Ruby carries a KOBOLD
        // rider. "If it is a Kobold" reads the TARGET's tribes (dual + All-types count). RIPPLE is a second real
        // cast: every cast that lands on a Kobold lands AGAIN on the same minion (+ its on-Ruby watchers) and
        // counts as a Ruby cast of its own for every tally below — but never ripples a third time. The action
        // riders (Gold / bounce / devour) resolve once per cast on the direct target (`applyRubyRiderAction`).
        const riderKobold = !!def.rubyRider && (boardTarget ? isTribe(boardTarget, 'kobold') : offer ? defIsTribe(CARD_INDEX[offer.cardId], 'kobold', s) : false);
        const ripple = riderKobold && def.rubyRider === 'ripple';
        const landings = ripple ? casts * 2 : casts; // resolved Ruby casts — Ripple's echo is one per cast
        // DANNY: "Rubies cast on this cast an additional time" is a CAST, not a bounce, so everything that counts casts
        // counts it (R-RUBY-EXTRA-CAST-COUNTS-01). `fireOnRubyPlayed` makes the extra landings; this is only the tally.
        // Each of the Ruby's casts repeats on him: Resonance's 2 on Danny is 4 (owner 2026-12-31).
        const castsOn = (m: BoardCard): number => 1 + rubyOnSelfExtraCasts(m, CARD_INDEX[m.cardId]);
        let castsMade = landings * (boardTarget ? castsOn(boardTarget) : 1);
        // Every cast of THIS Ruby in order, by the board minion it landed on (undefined: a Shop minion). Hot Hands reads it. An
        // effect that says the Ruby "also casts" on another minion (Bonds, Redirection, Distillation) adds its casts too.
        const handCasts: (BoardCard | undefined)[] = [];
        const noteCast = (m: BoardCard): void => { for (let k = 0; k < castsOn(m); k++) handCasts.push(m); };
        const riderTargetUid = boardTarget?.uid ?? offer?.uid;
        if (ripple && riderTargetUid) for (let n = 0; n < casts; n++) recordRubyRiderFx(s, riderTargetUid, 'ripple');
        // ANCIENT OF BONDS × Fibbsy (a no-op unless picked): "Rubies you cast on a minion also cast on a minion next to it."
        // The neighbour (same row) is chosen BEFORE the cast and takes each cast right after the target does, its own Kobold
        // rider included. It is one Ruby PLAYED, but each cast on the neighbour is a cast and is counted (R-RUBY-ALSO-CASTS-01).
        const beside = boardTarget ? ancientRubyAdjacent(s, s.board, boardTarget, casts) : undefined;
        const besideOffer = !boardTarget && offer ? ancientRubyAdjacent(s, s.shop, offer, casts) : undefined;
        const besideKobold = !!def.rubyRider && (beside ? isTribe(beside, 'kobold') : besideOffer ? defIsTribe(CARD_INDEX[besideOffer.cardId], 'kobold', s) : false);
        const besideLandings = besideKobold && def.rubyRider === 'ripple' ? 2 : 1;
        const castBeside = (): void => {
          if (!beside || !s.board.includes(beside)) return;
          if (besideLandings > 1) recordRubyRiderFx(s, beside.uid, 'ripple');
          for (let r = 0; r < besideLandings; r++) {
            addBuff(beside, 'Ruby', card.attack, card.health);
            fireOnRubyPlayed(s, beside, card.attack, card.health, kw, 1, true);
            castsMade += castsOn(beside);
            noteCast(beside);
          }
          if (besideKobold && besideLandings === 1) applyRubyRiderAction(s, beside, def, card.attack, card.health);
        };
        if (boardTarget) {
          for (let n = 0; n < casts; n++) {
            for (let r = 0; r < (ripple ? 2 : 1); r++) {
              addBuff(boardTarget, 'Ruby', card.attack, card.health);
              // Set 2 — the target's "when a Ruby is played on this" effects (Ruby Broker → Gold, Resonance → bounce).
              fireOnRubyPlayed(s, boardTarget, card.attack, card.health, kw, 1, true); // counted below, after the whole play
              noteCast(boardTarget);
            }
            // The action rider, once per cast, after the stats landed (Dark Ruby: "Grant the Ruby, then consume").
            if (riderKobold && !ripple) applyRubyRiderAction(s, boardTarget, def, card.attack, card.health);
            castBeside();
          }
          // Rune of Redirection: a Ruby landing on your LEFT-most minion also casts on your right-most. Fires
          // the target's own on-Ruby watchers too, so the second landing is a real Ruby cast rather than a
          // silent stat copy. Guarded against a one-minion board, where left-most IS right-most.
          const tail = s.board[s.board.length - 1];
          if (s.runeRedirection && boardTarget === s.board[0] && tail && tail !== boardTarget) {
            procRuneId(s, 'rune_redirection');
            // One extra landing per copy held (owner 2026-08-27, unique-engine doubling).
            for (let n = 0; n < landings * runeStacksOf(s, 'rune_redirection'); n++) {
              addBuff(tail, 'Ruby', card.attack, card.health);
              recordBounceFx(s, 'ruby', boardTarget.uid, tail.uid); // the hop: left-most → right-most
              fireOnRubyPlayed(s, tail, card.attack, card.health, kw);
              noteCast(tail);
            }
          }
        } else if (offer) {
          for (let n = 0; n < landings; n++) { addOfferBuff(offer, 'Ruby', card.attack, card.health); handCasts.push(undefined); }
          if (besideOffer) { // ANCIENT OF BONDS × Fibbsy, in the Shop row
            for (let n = 0; n < casts * besideLandings; n++) { addOfferBuff(besideOffer, 'Ruby', card.attack, card.health); castsMade += 1; handCasts.push(undefined); }
            roseyHearsRubies(s, casts * besideLandings);
            if (besideKobold && def.rubyRider === 'gold') for (let n = 0; n < casts; n++) { gainGold(s, 2); recordRubyRiderFx(s, besideOffer.uid, 'gold'); }
          }
          // ROSEY (owner 2026-10-22): a Ruby cast on a Shop minion is still a Ruby YOU cast (a board landing hears it in
          // `fireOnRubyPlayed`; an offer landing has no such call, so it is counted here, once per resolved cast).
          roseyHearsRubies(s, landings);
          // Golden Ruby on a Kobold OFFER still pays (its target is `any`): the Gold is the rider, not the body's.
          if (riderKobold && def.rubyRider === 'gold') for (let n = 0; n < casts; n++) { gainGold(s, 2); recordRubyRiderFx(s, offer.uid, 'gold'); }
          // Rune of Distillation says "Spells", not "Shop Spells" (owner 2026-08-04) — a RUBY cast on a Shop
          // minion also casts on your left-most AND right-most minion (balance 9/23): real Ruby landings (stat
          // buff + each target's own on-Ruby watchers), mirroring the spell path's Distillation echo below.
          const edges = s.runeDistillation ? distillationEdges(s) : [];
          if (edges.length > 0) procRune(s, 'runeDistillation');
          // One extra landing per copy held (owner 2026-08-27, unique-engine doubling).
          for (const edge of edges) for (let n = 0; n < landings * runeStacksOf(s, 'rune_distillation'); n++) {
            addBuff(edge, 'Ruby', card.attack, card.health);
            recordBounceFx(s, 'ruby', offer.uid, edge.uid); // the hop: the Shop offer → your edge minion
            fireOnRubyPlayed(s, edge, card.attack, card.health);
            noteCast(edge);
          }
        }
        else return state;
        s.hand.splice(i, 1);
        // A Ruby is a card played (owner ruling 2026-07-31: EVERYTHING you literally play or cast counts —
        // minions, Shop spells, Rubies, tokens). This was the one hand-consuming branch that never pushed,
        // so Kringle (the ex-Closing-Time Foreman) and Rune of Action undercounted on every Ruby.
        s.playedThisTurn = [...(s.playedThisTurn ?? []), card.cardId];
        // Rune of Contraband: the FIRST Ruby cast each turn smuggles back a random Dwarven Ale.
        if (s.runeContraband && !s.contrabandRubyUsed) {
          procRune(s, 'runeContraband');
          s.contrabandRubyUsed = true;
          const ales = runSpells(s).filter((c) => ALE_IDS.includes(c.id));
          // One Ale per copy held (owner 2026-08-27: "rune of contraband doubles the output of the ale/ruby per trigger").
          if (ales.length > 0) conjureToHand(s, ales, runeStacksOf(s, 'rune_contraband'));
        }
        // Rune of Gemscript: the FIRST Ruby cast each turn raises the run's SPELL power +1/+1.
        if (s.runeGemscript && !s.gemscriptRubyUsed) {
          procRuneId(s, 'rune_gemscript');
          s.gemscriptRubyUsed = true;
          // +1/+1 per copy held (owner 2026-08-27, unique-engine doubling).
          const gsr = runeStacksOf(s, 'rune_gemscript');
          s.spellBonus = { attack: (s.spellBonus?.attack ?? 0) + gsr, health: (s.spellBonus?.health ?? 0) + gsr };
          spellPowerBy(s, runeFxAnchor(heldRuneId(s, 'rune_gemscript')));
        }
        const rubyCastsBefore = s.rubyCasts ?? 0;
        // The trigger meter is the UMBRELLA of Rubies + Shop Spells (see `fireOnRubyCast`), so both paths must
        // measure the SAME number — counting rubies on their own meter here would let the two drift and a
        // 3-cast threshold fire early or late depending on the mix.
        const umbrellaBefore = s.spellsCast + rubyCastsBefore;
        s.rubyCasts = rubyCastsBefore + castsMade;
        // ONE per play (not `casts`): this is the first-N-each-turn gate's meter, and counting resolved
        // casts made the doubled first Ruby consume the whole window (2026-08-06, with the Resonance rework).
        s.rubyCastsThisTurn = (s.rubyCastsThisTurn ?? 0) + 1;
        advanceRuneThresholds(s, 'castRuby', castsMade); // Rune of the Cindergem / the Gem Dividend
        // Rune of the Runic Hoard pays on SHOP spells only since 2026-12-01 (a Ruby pays only as a Spellstone Shop spell,
        // in `countRubyAsShopSpell`), so the Ruby path no longer fires it.
        consumeGrimoireCharge(s); // a Ruby spends the Grimoire charge, same as a Shop Spell
        // Rune of the Spellstone: the Ruby ALSO counts as a Shop-spell cast. Deliberately after the Grimoire
        // spend and before the umbrella fire below, and via a narrow counter rather than `noteSpellCast` —
        // that would re-fire the umbrella this path already fires.
        if (s.runeSpellstone && def) { procRuneId(s, 'rune_spellstone'); countRubyAsShopSpell(s, def, castsMade); }
        // Watchers that say "a spell" (Forsaken Mage) hear the Ruby too — unless Spellstone already fired them all.
        else if (def) fireSpellCastWatchersForRuby(s, def, castsMade);
        // Charted Skies / the Astral Refrain count EVERY spell (owner 2026-09-18) — a Ruby once per resolution, the
        // way a multiplied Shop spell notes each cast.
        if (def) for (let n = 0; n < castsMade; n++) noteSpellForCountRunes(s, def.id);
        fireOnRubyCast(s, umbrellaBefore, s.spellsCast + s.rubyCasts); // Gemgorge Fiend: every 3 → Consume a Shop minion
        runeMightOnCast(s, castsMade); // Rune of Might says "a spell", so a Ruby wakes it, once per cast
        if (def) handRubyCastCascades(s, card, def, handCasts); // Cascades: one Ruby CARD cast from hand (Hot Hands, Sleight of Hand, Loose Change)
        return s;
      }

      // Other spells: cast on the chosen target, then consume — no board slot.
      if (def?.spell) {
        // Spell Choose One (Apples): a SPELL choice — its own thing, NOT a Battlecry. Pause for the pick,
        // keeping the spell in hand; the chosen effect is cast (and the spell consumed) in `chooseOne`.
        if (def.chooseOne?.length) {
          // THE PICK IS ALREADY IN (the new flow, replaying the deferred play): cast the chosen branch — with
          // its target, when the target step ran — and consume the spell. Every cast-bookkeeping rider lives in
          // the shared resolver so the choice step and the target step can never drift.
          const pick = s.chooseOnePick?.uid === card.uid ? s.chooseOnePick : undefined;
          if (pick) {
            s.chooseOnePick = undefined;
            return resolveChooseOneSpell(s, card, def, pick.index, pick.targetUid) ?? state;
          }
          // (BOTH) — a Choose One whose branches are all enabled already never prompts: it resolves every
          // branch right now, still aiming from the drag if the card targets.
          if (chooseBothActive(s, card, def)) {
            return resolveChooseOneSpell(s, card, def, 0, action.targetUid) ?? state;
          }
          // LEGACY TARGET-FIRST SHAPE (pre-2026-08-28 recordings only): the drag already aimed, so capture the
          // target uid now and let the pick land on it. `any` also accepts a tavern offer (buff it pre-buy).
          // No valid target → fizzle (spell kept in hand). The live game never produces this shape any more —
          // it is kept solely so old `replayActions` logs reproduce.
          if (action.targetUid && (def.target === 'friendly' || def.target === 'any')) {
            const boardTarget = s.board.find((c) => c.uid === action.targetUid);
            const offer = def.target === 'any' ? s.shop.find((o) => o.uid === action.targetUid && !CARD_INDEX[o.cardId]?.spell) : undefined;
            if (!boardTarget && !offer) return state;
            s.chooseOne = { uid: card.uid, cardId: def.id, spell: true, targetUid: action.targetUid };
            return s;
          }
          s.chooseOne = { uid: card.uid, cardId: def.id, spell: true };
          return s;
        }
        // A REWARD SPELL (Copycat — owner spec 2026-08-02): NOT a Shop spell. It resolves its effect exactly
        // ONCE — no Yazzus/Nimbus/Ancient-Runes multipliers, and none of the cast bookkeeping
        // (`castSpell`/`noteSpellCast`): no tallies, no first/last-spell memory the copy effects read, no
        // spellCast watchers, no Gemscript/Cadence/Contraband riders. It still counts as a card played.
        // Gated on `rewardSpell`, NOT `token` — Implosion is a token that IS a real Shop spell (test-caught).
        //
        // A GIFT (`def.gift`) is the SIBLING case and deliberately falls through to its own branch below: it
        // also resolves once with no multipliers, but it DOES pay the cast bookkeeping.
        if (def.rewardSpell) {
          const rewardTarget = def.target ? s.board.find((c) => c.uid === action.targetUid) : undefined;
          if (def.target && !rewardTarget) return state; // aimed reward with no valid friendly target → fizzle, kept
          if (rewardTarget && spellRefusesTarget(def, rewardTarget)) return state; // Copycat never takes the Shard Weaver's Core
          // THE SPELL LEAVES THE HAND BEFORE IT RESOLVES (player report 2026-12-15, R-SPELL-FREES-SLOT-01): a spell cast as
          // the 10th card frees its own slot, so the card it gives has room. It used to leave after the effect and block it.
          s.hand.splice(i, 1);
          applyCastEffects(makeContext(s), def, rewardTarget);
          s.playedThisTurn = [...(s.playedThisTurn ?? []), card.cardId];
          checkTriples(s); // the copy can complete a triple
          return s;
        }
        // A GIFT (owner design 2026-08-26): resolves exactly ONCE — never multiplied — but unlike a reward
        // spell it PAYS THE CAST BOOKKEEPING via `noteSpellCast`, so it counts as a spell cast for tallies,
        // thresholds, the Ruby+Spell umbrella and every `spellCast` watcher. `noteSpellCast` itself skips the
        // copy-memory writes for a Gift (see there), which is what makes a Gift uncopyable.
        // A WHISPER (Set 4, owner 2026-10-13): the Gift class, cast THROUGH `castSpell` once per cast, so each cast is a
        // real spell cast (counted, watcher-visible) and a cast landing on a minion reaches its `spellCastOnThis`
        // reactors (Tamby) and Whisp's echo. Yazzus repeats it like any targeted hand spell (`giftCastCount`); every
        // repeat reads the Whisper's value afresh (Runebind improves between them). Its multiplier rides the cast.
        if (def.whisper) {
          const whisperTarget = def.target ? s.board.find((c) => c.uid === action.targetUid) : undefined;
          // An `any` Whisper (CueBee's Pass, R-DUOS-CARDS-05) may also aim at a Shop MINION, as an `any` Shop spell does.
          const whisperOffer = def.target === 'any' && !whisperTarget ? s.shop.find((o) => o.uid === action.targetUid && !CARD_INDEX[o.cardId]?.spell && !o.starform) : undefined;
          if (def.target && !whisperTarget && !whisperOffer) return state; // aimed with no target -> fizzle, kept in hand
          // `targetNoGolden` (Pass: a Golden minion can never be passed): refused, kept in hand.
          if (def.targetNoGolden && (whisperTarget?.golden || whisperOffer?.golden)) return state;
          // Ripple (Falx, 2026-10-14) only fires on a minion with a Shout: any other target is refused, kept in hand (the
          // Resonance precedent above, and the aim UI's `whisperTargetLegal`).
          if (whisperTarget && !whisperTargetLegal(def, whisperTarget)) return state;
          // RUNE OF THE OPENED VAULT (Set 3 Dragon Epic, owner 2026-10-21): a Jar of Secrets activation armed "your next
          // Whisper cast from hand casts twice": this cast spends it and resolves once more (once per copy held) on the
          // same target, on top of any Yazzus repeat. Spent here, after every refusal above, so a fizzle keeps it.
          let vaultExtra = 0;
          if (s.openedVaultArmed && s.questFlags?.runeOpenedVault) {
            s.openedVaultArmed = undefined;
            vaultExtra = runeStacksOf(s, 'rune_opened_vault');
            procRuneId(s, 'rune_opened_vault');
          }
          // SUULOMADES (Season 1): an aimed multicast Whisper on a board Dragon (the Yazzus reach) casts once more per copy.
          const whisperDragonExtra = def.giftMulticast && whisperTarget ? targetExtraCasts(s, { board: whisperTarget }) : 0;
          stampTargetCasts(s, whisperDragonExtra, { board: whisperTarget });
          const whisperCasts = giftCastCount(s, def, !!whisperTarget) + vaultExtra + whisperDragonExtra;
          s.hand.splice(i, 1);
          s.playedThisTurn = [...(s.playedThisTurn ?? []), card.cardId];
          withWhisperMult(card.whisperMult ?? 1, () => {
            // A Shop-offer Whisper resolves on the offer (`castSpellOnOffer`, the `any` Shop-spell path), once per cast
            // while the offer is still there (a Pass takes it out of the Shop, so a repeat has nothing to land on).
            if (whisperOffer) {
              for (let n = 0; n < whisperCasts && s.shop.includes(whisperOffer); n++) castSpellOnOffer(s, def, whisperOffer);
              return;
            }
            for (let n = 0; n < whisperCasts; n++) {
              if (whisperTarget && !s.board.includes(whisperTarget)) break;
              // Every cast here is a cast FROM HAND: Lasting Words and Twin Tongues hook it (sim/whisper.ts).
              castWhisperFromHand(s, def, whisperTarget);
            }
          }, card.grantedTier); // Hatcher's Whisper: the tier its copy was stamped with
          if (def.giftMulticast && whisperTarget) { spendNextSpellCharge(s, false); ancientNoteTargetedCast(s); noteDoubleTapCast(s); } // Comet / Nimbus charge + Hunch × Bonds' double spent (folded into the count)
          clearVoicesOnHandCast(s, def); // Rune of Clear Voices (Set 3 Dragon runes): a distinct Whisper cast from hand
          noteHandCastPlay(s, def); // Rune of the Secret Exchange: one Whisper cast from hand (a Yazzus repeat is not another)
          checkTriples(s);
          return s;
        }
        if (def.gift) {
          const giftTarget = def.target ? s.board.find((c) => c.uid === action.targetUid) : undefined;
          if (def.target && !giftTarget) return state; // aimed gift with no valid friendly target → fizzle, kept
          if (giftTarget && spellRefusesTarget(def, giftTarget)) return state;
          // A TARGETED Gift with `giftMulticast` is the one Gift a cast multiplier reaches (none ships today: Tower
          // Shield and Clue were the case until they became Shop spells, R-HANDSPELL-SHOPBUFF-01): Yazzus repeats it ("your targeted spells" — owner 2026-09-09; the one Yazzus for
          // every set since 2026-09-16). Nothing else does — every other multiplier still skips Gifts.
          // SUULOMADES (Season 1): an aimed multicast Gift on a Dragon (the Yazzus reach) casts once more per copy.
          const giftDragonExtra = def.giftMulticast && giftTarget ? targetExtraCasts(s, { board: giftTarget }) : 0;
          stampTargetCasts(s, giftDragonExtra, { board: giftTarget });
          const giftCasts = giftCastCount(s, def, !!giftTarget) + giftDragonExtra;
          // ANCIENT OF BONDS × Kindness (a no-op unless picked): "Gifts you cast on a minion also cast on an adjacent
          // minion." The neighbour is chosen BEFORE the cast (a Gift may remove its target: Parting Gifts) and takes
          // each cast right after the target does. It is the same cast: no second spell is counted.
          const giftAdjacent = giftTarget ? ancientGiftAdjacent(s, def, giftTarget, giftCasts) : undefined;
          // THE SPELL LEAVES THE HAND BEFORE IT RESOLVES (player report 2026-12-15, R-SPELL-FREES-SLOT-01): a spell cast as
          // the 10th card frees its own slot, so the card it gives has room. It used to leave after the effect and block it.
          s.hand.splice(i, 1);
          for (let n = 0; n < giftCasts; n++) {
            applyCastEffects(makeContext(s), def, giftTarget);
            // Rune of Lorekeeping (balance 9/23): a Gift cast ON a minion (a Clue, a Tower Shield) is "a spell cast on
            // a minion" — owner: "works with all spells, rubies, clues etc". Per cast, like the Shop-spell path.
            if (giftTarget) applyLorekeeping(s, giftTarget);
            if (giftAdjacent && s.board.includes(giftAdjacent)) {
              applyCastEffects(makeContext(s), def, giftAdjacent);
              applyLorekeeping(s, giftAdjacent);
            }
          }
          if (def.giftMulticast && giftTarget) { spendNextSpellCharge(s, false); ancientNoteTargetedCast(s); noteDoubleTapCast(s); } // Comet / Nimbus charge + Hunch × Bonds' double spent (folded into `giftCasts`)
          s.playedThisTurn = [...(s.playedThisTurn ?? []), card.cardId];
          withHandCast(def.id, () => noteSpellCast(s, def)); // counts as a spell CAST from hand (but never as a Shop spell — see the flag's doc)
          checkTriples(s);
          return s;
        }
        // Yazzus: while it's on the board, an *aimed* spell's effect resolves N times (2, or 3 if golden)
        // — the card is still consumed once. Untargeted economy/utility spells and `singleCast` spells
        // (Channeling the Devourer) never multi-fire (see `spellCasts`). The Discover-spells returned early
        // above. A bad target still fizzles before any cast (no partial state change).
        const casts = spellCasts(s, def, card);
        stampYazzusCasts(s, def, casts); // Yazzus pulses as he adds casts (R-FX-EPIC-FIRE-01)
        if (def.target === 'friendly' || def.target === 'any') {
          const boardTarget = s.board.find((c) => c.uid === action.targetUid);
          // A spell that cannot accomplish ANYTHING in this state is refused outright — kept in hand, no Gold
          // spent (owner audit 2026-08-03). The specific guards below predate this and stay: they encode
          // per-spell rules that aren't "would this do nothing" (Layaway wants a SHOP offer; Common Ground
          // defers to a second pick). See `spellFizzle.ts` for the general rule + why it errs toward casting.
          if (spellFizzles(s, def, boardTarget)) return state;
          // A tribe-restricted spell (Cupcakes: `targetTribe: 'demon'`) FIZZLES on any other tribe — kept in
          // hand, no cast, no partial state. The aim UI mirrors this, but the reducer is what actually decides
          // (owner report 2026-08-03: Cupcakes was landing on non-Demons — this guard simply didn't exist on
          // the SPELL path; only the minion-Battlecry paths checked `targetTribe`).
          const aimTribe = effectiveTargetTribe(s, def); // Rune of Open Appetite can lift this restriction
          if (boardTarget && aimTribe && !isTribe(boardTarget, aimTribe)) return state;
          // Resonance only fires on a Battlecry minion — a non-Battlecry target fizzles (spell kept in hand).
          if (boardTarget && def.effects.some((e) => e.do === 'spellReplayBattlecry') &&
              !CARD_INDEX[boardTarget.cardId]?.effects.some((e) => e.on === 'onPlay')) return state;
          // Displacement (targetNoGolden): can't trade away a golden (triple) — fizzles, spell kept in hand.
          // Second Draft (targetNotCards): never Recaller. Same helper as every other cast path.
          if (boardTarget && spellRefusesTarget(def, boardTarget)) return state;
          // Layaway needs a SHOP offer (keep + cost cut) — aimed at a board minion it fizzles, kept in hand.
          if (boardTarget && def.effects.some((e) => e.do === 'spellLayaway')) return state;
          // Common Ground: the drag picked the FIRST friendly minion — defer to the aim picker for the SECOND,
          // then average the pair on `battlecryTarget`. Needs another friendly minion to exist, else it fizzles.
          if (boardTarget && def.effects.some((e) => e.do === 'spellAverageStats')) {
            if (!s.board.some((c) => c.uid !== boardTarget.uid)) return state; // no second minion → keep in hand
            return holdPlayForAim(state, action, { uid: card.uid, cardId: def.id, spell: true, spellFirstUid: boardTarget.uid, deferredPlay: true });
          }
          // Displacement needs a tavern MINION to swap with (spells can't be displaced) — with none in the
          // tavern the swap can't happen, so the spell fizzles and stays in hand.
          if (boardTarget && def.effects.some((e) => e.do === 'spellDisplace') &&
              !s.shop.some((o) => !CARD_INDEX[o.cardId]?.spell)) return state;
          // `any` spells (Shatter, Front to Back) can also land on a tavern offer — buff it pre-buy.
          // THE STARFORM (owner 2026-09-12): a friendly CELESTIAL-aimed spell (Star Crash — `targetTribe: 'celestial'`)
          // may also be aimed at the Starform offer: the token is a friendly Celestial by design. The cast grows it
          // through `buffStarform` (Twin Star hears it, the ledger names the spell); Star Crash's secondary half
          // still lands on a random BOARD minion. Only the token, and only the tribe's own spells: every other
          // offer is not "friendly", and a plain `friendly` spell (a gild, a destroy, a transform) keeps its board-
          // only aim — rule 5 (never gilded / transformed) stays whole. `starformSpellAimsToken` is the one gate the
          // UI's aim reads too, so the reticle and the reducer cannot disagree.
          const starformTarget = starformSpellAimsToken(def, s) ? s.shop.find((o) => o.uid === action.targetUid && o.starform) : undefined;
          const offer = def.target === 'any' ? s.shop.find((o) => o.uid === action.targetUid) : starformTarget;
          // The PLAYER's casts first, then each repeat rune's share under that rune (owner 2026-09-24: "the runes
          // that repeat casts should use the rune-cast visual"). Gameplay-identical to a plain `casts` loop.
          const runeRepeats = runeExtraCasts(s, def, card);
          // SUULOMADES (Season 1): a targeted spell cast on a DRAGON casts an additional time per copy (x2 Gilded).
          const dragonExtra = def.singleCast ? 0 : targetExtraCasts(s, { board: boardTarget, offer });
          const handCasts = casts + dragonExtra;
          if (boardTarget || offer) {
            // THE SPELL LEAVES THE HAND BEFORE IT RESOLVES (player report 2026-12-15, R-SPELL-FREES-SLOT-01): a spell cast as
            // the 10th card frees its own slot, so the card it gives has room. It used to leave after the effect and block it.
            s.hand.splice(i, 1);
          }
          // THE FROM-HAND GATE (owner ruling 2026-09-24): the player's play runs under `withHandCast`, the one scope in
          // which a cast multiplier applies and spends its charge. Distillation's echo below is the RUNE's cast: outside it.
          if (boardTarget || offer) stampTargetCasts(s, dragonExtra, { board: boardTarget, offer });
          if (boardTarget) withHandCast(def.id, () => castWithRuneRepeats(handCasts, runeRepeats, () => castSpell(s, def, boardTarget), () => recordRecastFx(s, def.id, boardTarget.uid, 'recruit')));
          else if (offer) {
            withHandCast(def.id, () => castWithRuneRepeats(handCasts, runeRepeats, () => castSpellOnOffer(s, def, offer), () => recordRecastFx(s, def.id, offer.uid, 'recruit')));
            // Rune of Distillation (balance 9/23: "cast on your left and right-most minion too"): a spell that
            // landed on a SHOP minion also casts on your left-most AND right-most board minion — real second
            // casts (same `castSpell` path), so each target's own on-spell watchers see them. A one-minion board
            // is both ends and takes ONE cast, never two.
            const edges = s.runeDistillation ? distillationEdges(s) : [];
            if (edges.length > 0) procRune(s, 'runeDistillation');
            // One extra cast per copy held (owner 2026-08-27, unique-engine doubling).
            // A RUNE'S CAST (owner 2026-09-24): the echo runs with Distillation as the cast actor, so it records,
            // previews and flourishes from the rune's node, and its buffs stem from there (the rune is the source,
            // so no offer -> edge bounce hop on top).
            withCastActor({ kind: 'rune', id: 'rune_distillation' }, () => {
              for (const edge of edges) for (let n = 0; n < casts * runeStacksOf(s, 'rune_distillation'); n++) castSpell(s, def, edge);
            });
          }
          else return state; // a valid target is required (a friendly minion, or a tavern offer for `any`)
        } else {
          // Same rule for an UNTARGETED spell — Deep Delve Writ with no Dwarf in the tavern, Growth on an
          // empty board, Mend at full Resolve. This is where most of the audit's findings landed.
          if (spellFizzles(s, def)) return state;
          const untargetedRepeats = runeExtraCasts(s, def, card);
          // THE SPELL LEAVES THE HAND BEFORE IT RESOLVES (player report 2026-12-15, R-SPELL-FREES-SLOT-01): a spell cast as
          // the 10th card frees its own slot, so the card it gives has room. It used to leave after the effect and block it.
          s.hand.splice(i, 1);
          withHandCast(def.id, () => castWithRuneRepeats(casts, untargetedRepeats, () => castSpell(s, def, undefined), () => recordRecastFx(s, def.id, undefined, 'recruit'))); // untargeted run spell (Growth, Ember Pouch), cast from hand
        }
        if (!def.singleCast) spendNextSpellCharge(s); // Nimbus charge spent on this cast (already folded into `casts`)
        if (!def.gift) s.nextSpellBonus = undefined; // Starpath Vendor's next-Shop-spell bonus spent
        if (!def.singleCast && s.spellFirstDoubleEachTurn) s.spellFirstUsedThisTurn = true; // Spell Thesis freebie spent
        ancientNoteHandSpellCast(s, def); // ANCIENT OF BONDS × Hunch: a targeted cast spends one of the turn's doubles
        noteDoubleTapHandSpellCast(s, def); // Double Tap: a targeted cast spends one of the turn's 3
        if (!def.singleCast && s.runeSharedPour && ALE_IDS.includes(def.id) && !s.sharedPourUsedThisTurn) procRuneId(s, 'rune_shared_pour');
        if (!def.singleCast && s.runeSharedPour && ALE_IDS.includes(def.id)) s.sharedPourUsedThisTurn = true; // Shared Pour freebie spent
        spendLastCall(s, def); // Last Call: the armed Ale repeat spent (already folded into the cast count)
        s.playedThisTurn = [...(s.playedThisTurn ?? []), card.cardId]; // one card played, even if it multi-cast (Rune of Action)
        noteHandCastPlay(s, def); // Rune of the Wyrm's Hoard: one Shop spell cast from hand (multi-casts are one play)
        // Rune of Contraband: the FIRST Dwarven Ale cast each turn smuggles back a Ruby.
        if (s.runeContraband && !s.contrabandAleUsed && ALE_IDS.includes(card.cardId)) {
          procRune(s, 'runeContraband');
          s.contrabandAleUsed = true;
          // One Ruby per copy held (owner 2026-08-27: "doubles the output of the ale/ruby per trigger").
          mintRubies(s, runeStacksOf(s, 'rune_contraband'));
        }
        // Rune of Gemscript: the FIRST Shop spell cast each turn raises RUBY power +1/+1 (run bonus + held Rubies,
        // the same shape the Veinbreaker burst uses).
        if (s.runeGemscript && !s.gemscriptSpellUsed) {
          procRuneId(s, 'rune_gemscript');
          s.gemscriptSpellUsed = true;
          // +1/+1 per copy held (owner 2026-08-27, unique-engine doubling).
          const gss = runeStacksOf(s, 'rune_gemscript');
          const b = s.rubyBonus ?? { attack: 0, health: 0 };
          s.rubyBonus = { attack: b.attack + gss, health: b.health + gss };
          for (const c of s.hand) if (CARD_INDEX[c.cardId]?.ruby) { c.attack += gss; c.health += gss; }
        }
        // Rune of Cadence: casting a Shop spell arms the 1-Gold discount on your next minion.
        if (s.runeCadence) s.cadenceMinionOff = runeStacksOf(s, 'rune_cadence');
        // A spell that conjures minions (Undead Army, Summon Stone) can hand you a 3rd copy — combine it.
        checkTriples(s);
        return s;
      }

      // Magnetic (handoff A.4): a Magnetic minion dropped directly onto a friendly minion sharing
      // one of its tribes merges its stats in instead of taking a board slot — so it works on a full
      // board and fires no summon-buff / Battlecry. (Cling Drone → Mech; Heckbinder, a Demon/Mech,
      // → Mech or Demon.)
      if (card.keywords.includes('M') && action.toIndex !== undefined && action.toIndex < s.board.length) {
        const target = s.board[action.toIndex];
        if (target && magnetizesTo(card.cardId, target.cardId, target.addedTribes, target.allTribes)) {
          s.hand.splice(i, 1);
          // A golden Magnetic still "plays" the triple when welded in. First into the hand (R-TRIPLE-REWARD-FIRST-01).
          if (card.golden) grantGildedPlayRewards(s, card);
          s.playedThisTurn = [...(s.playedThisTurn ?? []), card.cardId]; // a welded Magnetic is still a card played (Rune of Action)
          // Playing a Magnetic minion IS a summon — fire summon-buffs on it BEFORE welding, so the absorbed
          // body carries any tribe summon-buff into the host (Chaos Attachment counts as a Beast → Mama
          // Bear's +X/+X lands on it, then welds onto the host). Mutates card.attack/health, read below.
          fireSummonBuffs(s, card);
          fireDemonPlayRunes(s, card); // a welded Demon is still a Demon PLAYED (Rune of the Chipper Sticker / Refreshments)
          // Money Bot magnetized in: its mana-per-turn rides along on the host Mech (and survives the
          // host's triple); selling the host removes it.
          const mDef = CARD_INDEX[card.cardId];
          const mana = (mDef?.manaPerTurn ?? 0) * (card.golden ? 2 : 1) + (card.manaBonus ?? 0);
          // Weld the magnetic onto the host — stats, keywords, mana — and let any Beatboxer mimic it.
          const weldPayload = {
            source: mDef?.name ?? card.cardId,
            attack: card.attack,
            health: card.health,
            keywords: card.keywords,
            mana,
            // Better Bot: weld its Rally (+5 Attack to other Mechs on attack, golden ×2) onto the host — stacks.
            // `card.rallyMechAtk` is added too: a magnetic can ITSELF be carrying an accrued Better Bot rally (a
            // host welded onto, then bounced to hand by Rune of Refrain), and re-welding it must pass that along —
            // exactly as `spellAura`/`fodderAura` below fold in their `card.*Bonus`. Dropping it silently lost the
            // rally when a carrier magnetic was re-welded (owner report 2026-07-22). A freshly-bought Better Bot
            // has no instance value (its base lives on the def), so def×golden + accrued never double-counts.
            rallyMechAtk: (mDef?.rallyMechAtk ?? 0) * (card.golden ? 2 : 1) + (card.rallyMechAtk ?? 0) || undefined,
            // Perfect Core: weld its "Rally: get a random spell" onto the host (golden grants 2) — stacks.
            rallySpell:
              (mDef?.effects?.some((e) => e.do === 'rallyGrantSpell') ? (card.golden ? 2 : 1) : 0) || undefined,
            // Spell-power aura (def.spellAura — no card carries it in the current set): welds onto the host — stacks.
            spellAura: (mDef?.spellAura ?? 0) * (card.golden ? 2 : 1) + (card.spellAuraBonus ?? 0) || undefined,
            // Heckbinder: weld its Fodder aura (+1/+2 to new Fodder, golden ×2) onto the host — stacks, and
            // carries any aura already welded onto the magnetic itself (a hosted Heckbinder re-welded).
            fodderAura: mDef?.fodderAura || card.fodderAuraBonus
              ? {
                  attack: (mDef?.fodderAura?.attack ?? 0) * (card.golden ? 2 : 1) + (card.fodderAuraBonus?.attack ?? 0),
                  health: (mDef?.fodderAura?.health ?? 0) * (card.golden ? 2 : 1) + (card.fodderAuraBonus?.health ?? 0),
                }
              : undefined,
          };
          weldMagnetic(s, target, weldPayload, card.cardId === 'cling' ? 1 : 0, 'play'); // 'play' = the card slid in from hand
          // The FIRST Attachment played each turn (this weld counts; a standalone Magnetic play counts at its
          // own site below): Rune of Tempering also gives the minion it attached to Ward; Rune of Replication
          // also welds a copy of the same payload onto your leftmost Mech (which may be this same host — the
          // copy stacks, matching the text "attaches a copy").
          s.attachmentsThisTurn = (s.attachmentsThisTurn ?? 0) + 1;
          // Tempering's window widens with its copies (first attachment per copy — owner 2026-08-27);
          // Replication instead welds one copy PER COPY HELD onto the leftmost Mech, still on the turn's first.
          if (s.runeTempering && s.attachmentsThisTurn <= runeStacksOf(s, 'rune_tempering') && !target.keywords.includes('DS')) {
            procRune(s, 'runeTempering');
            target.keywords = [...target.keywords, 'DS'];
          }
          if (s.attachmentsThisTurn === 1 && s.runeReplication) {
            const leftMech = s.board.find((c) => isTribe(c, 'mech'));
            if (leftMech) {
              procRuneId(s, 'rune_replication');
              for (let k = 0; k < runeStacksOf(s, 'rune_replication'); k++) weldMagnetic(s, leftMech, { ...weldPayload, source: `${weldPayload.source} (Replication)` }, card.cardId === 'cling' ? 1 : 0);
            }
          }
          return s;
        }
      }

      if (s.board.length >= CONFIG.boardMax) return state;
      s.hand.splice(i, 1);
      // Track every card played this turn (by cardId). Rune of Action reads its raw length ("each card you
      // played"); Pack Leader / Spirit Worgen filter it by tribe ("Beasts/Dragons you played"). Spells,
      // Discover-on-play cards and welded Magnetics also push into it below (they return before this line),
      // so the count is every hand card that resolved — tribe-filtered readers ignore the non-tribe ones.
      s.playedThisTurn = [...(s.playedThisTurn ?? []), card.cardId];
      const to =
        action.toIndex === undefined
          ? s.board.length
          : Math.max(0, Math.min(s.board.length, action.toIndex));
      s.board.splice(to, 0, card);
      // THE TRIPLE REWARD GOES IN FIRST (R-TRIPLE-REWARD-FIRST-01): ahead of everything the play itself gives, so a Shout
      // that fills the hand never pushes it out. A play that only opens an aim drops this whole draft, reward included,
      // and pays when the pick replays it.
      if (card.golden) grantGildedPlayRewards(s, card);
      // Odelle (Exhibition): landing a minion BETWEEN two others, where the three can be read as three
      // different types, buffs all three. Checked on the PLAY only (owner ruling 2026-08-16) — repositioning
      // into the same sandwich later does nothing — and read from the drop index, so it needs a real neighbour
      // on each side. `threeDistinctTypes` resolves a dual-type card to whichever of its types avoids a clash.
      if (hasPower(s, 'exhibition') && to > 0 && to < s.board.length - 1) {
        const trio = [s.board[to - 1]!, card, s.board[to + 1]!];
        if (threeDistinctTypes(trio)) runExhibition(s, trio);
      }
      playCard(s, card);
      // SET 4 WHISPERS (owner 2026-10-13): a granting minion played from hand hands over its Whisper at once.
      grantWhispersOnPlay(s, card);
      // A STANDALONE Magnetic play (no host — it took a board slot) is still "playing an Attachment": the
      // first each turn gets Tempering's Ward on itself, and Replication still copies it onto the leftmost
      // Mech (the standalone body itself qualifies if it's the leftmost Mech-tribe minion... it welds a copy).
      if (card.keywords.includes('M')) {
        s.attachmentsThisTurn = (s.attachmentsThisTurn ?? 0) + 1;
        // Same duplicate rules as the weld path above: Tempering widens its window per copy; Replication welds
        // one copy per copy held on the turn's first attachment.
        if (s.runeTempering && s.attachmentsThisTurn <= runeStacksOf(s, 'rune_tempering') && !card.keywords.includes('DS')) {
          card.keywords = [...card.keywords, 'DS'];
        }
        if (s.attachmentsThisTurn === 1 && s.runeReplication) {
          const sDef = CARD_INDEX[card.cardId];
          const leftMech = s.board.find((c) => c.uid !== card.uid && isTribe(c, 'mech'));
          if (sDef && leftMech) {
            procRuneId(s, 'rune_replication');
            for (let k = 0; k < runeStacksOf(s, 'rune_replication'); k++) weldMagnetic(s, leftMech, {
              source: `${sDef.name} (Replication)`,
              attack: card.attack,
              health: card.health,
              keywords: card.keywords,
              mana: (sDef.manaPerTurn ?? 0) * (card.golden ? 2 : 1),
            }, card.cardId === 'cling' ? 1 : 0);
          }
        }
      }
      // Rune of Refrain (reworked 2026-07-21, 20% -> 25% owner 2026-08-07): each Shout (Battlecry) minion you play has a 25% chance to
      // return to your hand right after — the actual instance, buffs/golden intact, its Shout already fired,
      // so replaying it fires again. (Was: the 3rd Shout each turn returned that turn's first.) The roll is
      // drawn off the run cursor so a reloaded/replayed run resolves it identically. No-op if the hand is full.
      {
        const playedDef = CARD_INDEX[card.cardId];
        if (playedDef && hasBattlecry(playedDef)) {
          s.shoutsThisTurn = (s.shoutsThisTurn ?? 0) + 1;
          if (s.shoutsThisTurn === 1) s.firstShoutUid = card.uid;
          // (Rune of Hoardcalling used to pay its first-Dragon-Shout freebie here. Balance 9/23 made it a
          // `shout` THRESHOLD — "when you trigger 3 Shouts" — paid by `advanceRuneThresholds` at the reducer
          // boundary beside the Chorus, and in combat through `QuestCombatMods.shoutMeters`.)
          // An AIMED Shout (Baby Gastrid, Toxin Tender, a Mage-Pup's taught spell) has not fired yet — its prompt
          // opens below — so its roll waits for `battlecryTarget` (fix 2026-09-18: rolling here pulled the body
          // back to hand BEFORE the aim, every aim was then refused because the source was no longer on the
          // board, the Shout was lost and the prompt stranded — a bot seat could not end its turn).
          if (s.runeRefrain && !opensBattlecryAim(s, card)) rollRefrainReturn(s, card);
        }
      }
      // Choose One: the branch was decided BEFORE the body ever reached the board (see the deferral at the top
      // of this case), so by the time we get here either a pick is in hand or every branch is already enabled.
      const coDef = CARD_INDEX[card.cardId];
      if (coDef?.chooseOne?.length) {
        // (BOTH) — a golden Orivax, or Veinbreaker under the Rune of the Unbroken Vein: apply every option.
        // Both halves resolve through the same `applyChooseOne` path a picked option uses, so each keeps its
        // own golden scaling and buff-FX attribution, in printed order.
        if (chooseBothActive(s, card, coDef)) {
          if (s.runeUnbrokenVein && card.cardId === 'k_veinbreaker') procRuneId(s, s.runeIdByKind?.runeUnbrokenVein ?? 'rune_unbroken_vein'); // the Season 1 fork has its own id
          spendChooseBothCharge(s, card, coDef); // Forked Crown / Prismpick — one card per charge
          card.chosenBoth = true; // Rune of Sold Choices repeats what it did: every branch (owner 2026-09-25)
          for (const opt of coDef.chooseOne) applyChooseOne(s, card, opt.effects);
        } else {
          const pick = s.chooseOnePick?.uid === card.uid ? s.chooseOnePick : undefined;
          const option = pick ? coDef.chooseOne[pick.index] : undefined;
          // No pick reached us — the deferral guard above should have caught it. Re-open rather than resolve
          // an arbitrary branch (the play is already committed at this point, so it must not silently vanish).
          if (!pick || !option) { s.chooseOne = { uid: card.uid, cardId: card.cardId }; return s; }
          s.chooseOnePick = undefined;
          card.chosenOption = pick.index; // the body only ever does this one thing now — its text narrows to it
          // A TARGETED branch (Runic Beetle) lands on the target the aim step already chose; with no legal
          // target the grant auto-picks (falls back to self), exactly as it always did.
          const target = pick.targetUid ? s.board.find((c) => c.uid === pick.targetUid) : undefined;
          if (target) applyChooseOneTarget(s, card, option.effects, target);
          else applyChooseOne(s, card, option.effects);
        }
        // RUBY ROACH fires HERE, not at the top of the play (owner report 2026-08-31): "it should trigger
        // after the Choose One card is fully played, so that it also receives the Ruby". By this line the
        // minion is spliced onto the board and its chosen branch has resolved, so the Roach's board-wide Ruby
        // lands on the card that earned it. Fired at the two RESOLUTION sites (here and the spell resolver)
        // rather than the play entry, which is also what makes the deferred prompt safe: a play that only
        // opens the picker resolves nothing, and must not pay.
        applyChooseOnePlayed(s, coDef);
      }
      // Targeted Battlecry (Toxin Tender → a friendly Undead): pause for the player to pick the target
      // (resolved in `battlecryTarget`) — but only if a *viable* target exists. The tribe-restricted pick
      // needs another matching friend; with none, the Battlecry simply doesn't fire and the minion plays
      // as-is (no prompt).
      // A Mage-Pup taught an AIMED spell opens the picker too (owner 2026-07-24). Checked BEFORE the def-level
      // test because the Pup's own CardDef is untargeted — the taught spell on the INSTANCE is what needs an
      // aim, so the usual `def.target` route can't see it. `playCard` skips its Shout for the same reason, and
      // `applyBattlecryTarget` fires it with the chosen target.
      // A Choose One owns its OWN targeting (the aim step ran before this replay, and the branch is already
      // applied above), so it must not fall into the generic targeted-Battlecry prompt as well — Runic Beetle
      // would open a second, meaningless aim. Before the deferral this block was unreachable for a Choose One
      // because the prompt returned early. (`opensBattlecryAim` holds the one predicate; Refrain reads it too.)
      //
      // THE AIM COMES FIRST (owner 2026-11-03, R-TARGET-CANCEL-01: "click back and not play the card/send it back to
      // hand"). Reaching this line WITHOUT a pick means the player has not aimed yet, so nothing above may stand: the
      // draft is dropped and only the aim opens, with the card still in hand. The pick replays this `play` from the top
      // and lands here again carrying `aimPick`, which is what keeps the old order exactly (`play`, then
      // `battlecryTarget`: the same meters, summon buffs and RNG draws, in the same sequence, just after the aim).
      if (opensBattlecryAim(s, card)) {
        const pick = s.aimPick?.uid === card.uid ? s.aimPick : undefined;
        if (!pick) return holdPlayForAim(state, action, { uid: card.uid, cardId: card.cardId, deferredPlay: true, shoutAim: true, toIndex: action.toIndex });
        s.aimPick = undefined;
        if (pick.targetUid === undefined) { resolveStrandedAim(s, card); return s; } // the turn ended first (R-TARGET-07)
        const target = s.board.find((c) => c.uid === pick.targetUid);
        if (!target || !shoutAimLegal(s, card, target)) return state; // refused: the prompt stays up, nothing played
        applyBattlecryTarget(s, card, target);
        // Rune of Refrain rolls for an aimed Shout HERE: its Shout has now fired (see the play-time note). Same gate as
        // the play-time roll (a real Shout minion, never a Mage-Pup's taught spell).
        const aimedDef = CARD_INDEX[card.cardId];
        if (s.runeRefrain && aimedDef && hasBattlecry(aimedDef)) rollRefrainReturn(s, card);
      }
      checkTriples(s);
      return s;
    }

    case 'chooseOne': {
      if (!s.chooseOne) return state;
      const co = s.chooseOne;
      // ── AN EQUIPMENT'S CHOOSE ONE (Prismatic Pick) ─────────────────────────────────────────────────────
      // Ahead of the card lookup, because there is no card: the prompt belongs to the Equipment. Resolved by
      // REPLAYING the activation with the pick in hand — the same trick the deferred card play uses, and for
      // the same reason: the Gold, the allowance, the FX cue and the triple check all live at that one site
      // and must not be duplicated here.
      if (co.equipmentId) {
        const eqDef = EQUIPMENT_INDEX[co.equipmentId];
        if (!eqDef?.chooseOne?.[action.index]) return state;
        s.chooseOne = undefined;
        s.chooseOnePick = { uid: co.uid, index: action.index };
        const done = reduceCore(s, { type: 'activateEquipment' });
        if (done === s) { s.chooseOnePick = undefined; return s; } // the activation refused — nothing spent
        return done;
      }
      const def = CARD_INDEX[co.cardId];
      const option = def?.chooseOne?.[action.index];
      if (!def || !option) return state;
      // ── LEGACY TARGET-FIRST SPELL (old recordings only) ────────────────────────────────────────────────
      // A `play` that carried its `targetUid` opened this prompt with the target already pinned, and the card
      // was already counted as played. Resolve it in place — do NOT replay the play, or the cards-played meter
      // would tick twice for one card.
      if (co.spell && co.targetUid) {
        const out = resolveChooseOneSpell(s, s.hand.find((c) => c.uid === co.uid), def, action.index, co.targetUid);
        s.chooseOne = undefined;
        return out ?? s;
      }
      // ── THE PICK, DEFERRED-PLAY FLOW ───────────────────────────────────────────────────────────────────
      // Nothing has been played yet: the card is still in hand exactly as it was. A branch that needs a TARGET
      // hands off to the aim step first; otherwise the play is replayed now, carrying the pick, so every
      // consequence fires once and in order (see the deferral in `play`).
      const held = s.hand.find((c) => c.uid === co.uid);
      if (!held) { s.chooseOne = undefined; return s; }
      // Per-option `target` (The Godfodder's consume option) takes precedence over the card-level one
      // (Runic Beetle / Crest of the Climb, whose options all target).
      const optTarget = option.target ?? def.target;
      if (optTarget === 'friendly' || optTarget === 'any') {
        // Only aim when there is something legal to aim AT. With none, a spell has already fizzled at play
        // time and a minion resolves now with its grant finding no recipient (R-TARGET-03: never itself).
        if (chooseOneTargetPool(s, def).length > 0) {
          s.chooseOne = undefined;
          s.pendingTarget = {
            uid: co.uid, cardId: co.cardId, optionIndex: action.index,
            spell: !!co.spell, deferredPlay: true, toIndex: co.toIndex,
          };
          return s;
        }
      }
      s.chooseOne = undefined;
      s.chooseOnePick = { uid: co.uid, index: action.index };
      const after = reduceCore(s, { type: 'play', uid: co.uid, toIndex: co.toIndex });
      if (after === s) { s.chooseOnePick = undefined; return s; } // the replay refused — leave the card in hand
      openNextStartOfTurnModal(after); // this modal owned the screen — open whatever queued behind it
      return after;
    }

    case 'cancelChoice': {
      // CLICK AWAY = CANCEL (owner ruling 2026-08-28). Because a Choose One commits NOTHING until its branch
      // (and target) are settled, backing out is a pure no-op: the card never left hand, no Gold moved, no
      // trigger fired, and — deliberately — no RNG was drawn, so `rngCursor` and `uidSeq` are untouched.
      // Recorded as an action so a replay lives the abandoned play the same way the player did.
      //
      // The same holds for every aim opened from the hand (R-TARGET-CANCEL-01): an aimed Shout, a Mage-Pup's taught
      // spell and Common Ground's second pick are all held plays now, so one clear backs out of each. What it leaves
      // alone is a legacy target-first prompt (`co.targetUid`) and a COMMITTED aim restored from an older save (the
      // body already on the board): there is no clean "untouched" state to return those to.
      if (s.chooseOne && !s.chooseOne.targetUid) { s.chooseOne = undefined; return s; }
      if (s.pendingTarget?.deferredPlay) { s.pendingTarget = undefined; return s; }
      return state;
    }

    case 'closeScout': {
      // Farseer's Report: dismiss the read-only scout reveal.
      s.scoutedNextOpponent = undefined;
      return s;
    }

    case 'battlecryTarget': {
      if (!s.pendingTarget) return state;
      const pt = s.pendingTarget;
      // ── CHOOSE ONE, TARGET STEP (owner ruling 2026-08-28: choose → target → resolve) ────────────────────
      // Nothing has been played yet — the card is still in hand. Validate the aim against the SAME pool the
      // play-time guard and the pick step read, then complete the play by replaying it with the branch and
      // the target in hand. A refused aim leaves the prompt up, so the player can pick again or click away.
      // A held card can leave the hand under the aim (a teammate's pass completing a triple): the aim goes with it.
      if (pt.deferredPlay && !s.hand.some((c) => c.uid === pt.uid)) { s.pendingTarget = undefined; return s; }
      // ── AN AIMED SHOUT, HELD IN HAND (R-TARGET-CANCEL-01): replay the `play` with the pick. Every legality check lives
      // at the aim site, on the board the play leaves, so a refused pick leaves the prompt up and the card in hand.
      if (pt.shoutAim) {
        s.pendingTarget = undefined;
        s.aimPick = { uid: pt.uid, targetUid: action.targetUid };
        const done = reduceCore(s, { type: 'play', uid: pt.uid, toIndex: pt.toIndex });
        // Refused at the aim site, or the replay never reached it (no legal target is left, so the aim would not open
        // now): either way this pick did nothing legal, so the prompt stays up for a cancel.
        if (done === s || done.aimPick) return state;
        openNextStartOfTurnModal(done); // this modal owned the screen — open whatever queued behind it
        return done;
      }
      if (pt.deferredPlay && !pt.spellFirstUid) {
        const ptDefC = CARD_INDEX[pt.cardId];
        if (!ptDefC) return state;
        if (!chooseOneTargetPool(s, ptDefC, pt.uid).includes(action.targetUid)) return state;
        s.pendingTarget = undefined;
        s.chooseOnePick = { uid: pt.uid, index: pt.optionIndex ?? 0, targetUid: action.targetUid };
        const done = reduceCore(s, { type: 'play', uid: pt.uid, toIndex: pt.toIndex });
        if (done === s) { s.chooseOnePick = undefined; return s; } // the replay refused — card stays in hand
        openNextStartOfTurnModal(done); // this modal owned the screen — open whatever queued behind it
        return done;
      }
      // Common Ground (spell two-target): `pt.uid` is a HAND spell, not a board minion. The picker chose the
      // SECOND friendly minion — cast the average onto it (the factory reads the FIRST from `pt.spellFirstUid`),
      // then consume the spell. A missing/duplicate target fizzles but still consumes the spell.
      if (pt.spell) {
        const hi = s.hand.findIndex((c) => c.uid === pt.uid);
        const first = s.board.find((c) => c.uid === pt.spellFirstUid);
        const second = s.board.find((c) => c.uid === action.targetUid);
        const spellDef = CARD_INDEX[pt.cardId];
        if (hi >= 0 && spellDef && first && second && first.uid !== second.uid) {
          // A held play (R-TARGET-CANCEL-01): the draft that opened this aim was dropped, so the play's own meters run
          // now. An aim restored from an older save paid them when it opened.
          if (pt.deferredPlay) { applyCardsPlayed(s, 1, false); ancientOnCardPlayed(s, s.hand[hi]!); }
          withHandCast(spellDef.id, () => castSpell(s, spellDef, second)); // factory averages `second` with `pt.spellFirstUid` BEFORE we clear pt; a cast from hand
          s.hand.splice(hi, 1);
          s.playedThisTurn = [...(s.playedThisTurn ?? []), pt.cardId]; // counts as a card played (Rune of Action)
          noteHandCastPlay(s, spellDef); // the from-hand meters (Wyrm's Hoard)
        }
        s.pendingTarget = undefined;
        checkTriples(s);
        return s;
      }
      const card = s.board.find((c) => c.uid === pt.uid);
      const target = s.board.find((c) => c.uid === action.targetUid);
      if (!card || !target) return state; // a friendly target is required
      // A COMMITTED aim: only an older save can still hold one (a body already on the board). New plays hold in hand.
      const ptDef = CARD_INDEX[pt.cardId];
      if (!shoutAimLegal(s, card, target)) return state;
      // A deferred targeted Choose One (Runic Beetle) resolves the CHOSEN option's effects on the target; a
      // normal targeted Battlecry (Toxin Tender) re-fires the card's own onPlay effects.
      const opt = pt.optionIndex !== undefined ? CARD_INDEX[pt.cardId]?.chooseOne?.[pt.optionIndex] : undefined;
      if (card.golden) grantGildedPlayRewards(s, card); // first into the hand (R-TRIPLE-REWARD-FIRST-01)
      if (opt) applyChooseOneTarget(s, card, opt.effects, target);
      else applyBattlecryTarget(s, card, target);
      s.pendingTarget = undefined;
      // Rune of Refrain rolls for an aimed Shout HERE — its Shout has now fired (see the play-time note).
      // Same gate as the play-time roll (a real Shout minion — never a Mage-Pup's taught spell).
      if (!opt && s.runeRefrain && ptDef && hasBattlecry(ptDef)) rollRefrainReturn(s, card);
      checkTriples(s);
      openNextStartOfTurnModal(s); // this modal owned the screen — open whatever queued behind it
      return s;
    }

    case 'passCard': {
      // VERSUS DUOS (R-DUOS-PASS-01): the card leaves for the teammate; 1 Gold through the one Gold-spend chokepoint.
      const passing = s.hand.find((c) => c.uid === action.uid);
      if (!applyDuosPass(s, action.uid, spendGold)) return state;
      ancientOnPassMade(s); // ANCIENTS x Priestess (a no-op unless picked): Death's Rise, Bonds' +4/+4 for both left-most minions
      // The pass watchers (R-DUOS-CARDS-01): `passedCard` (you passed) and `teamPassedCard` (Hitchhiker), in real time.
      if (passing) fireTeamPassTriggers(s, { mine: true, cardId: passing.cardId });
      return s;
    }
    case 'sell': {
      // Sell from the board or the hand.
      let sold: BoardCard | undefined;
      const bi = s.board.findIndex((c) => c.uid === action.uid);
      // RUNE OF DISMANTLING (Set 3 batch 2): EVERY Equip minion sold fires its Equipment BEFORE it leaves — free
      // (no Gold, no charge), a targeted one at a random OTHER friendly minion, a Choose One at a random branch; its
      // held version (gilded upgrades the entry) decides the wording. No per-turn cap (owner 2026-09-18 — was
      // "the first each turn"). Board sales only: a hand minion has never granted anything. The Star Destroyer is
      // not a minion and never counts. Each sale is its own action, so each fire stamps its own `use` cue — with
      // the target it rolled — and the Recruit screen plays every one.
      if (bi >= 0 && s.runeDismantling) {
        const body = s.board[bi]!;
        const eq = equipmentOf(CARD_INDEX[body.cardId]);
        if (eq) {
          const held = s.equipment?.available.find((g) => g.equipmentId === eq.id);
          const version = held?.version ?? (body.golden ? 'gilded' : 'plain');
          const fired = fireEquipmentFree(s, eq, version, body, body.uid);
          if (fired) {
            procRuneId(s, 'rune_dismantling');
            // `fireEquipmentFree` returns exactly the cue fields its fire earned (the aimed body, or the board
            // body a `useFxTargetsBuffed` effect chose, with its gain), so it spreads straight on.
            stampEquipFx(s, { kind: 'use', uid: body.uid, cardId: body.cardId, equipmentId: eq.id, ...fired });
          }
        }
      }
      // RUNE OF SOLD CHOICES (owner 2026-09-25): a board Choose One minion repeats the option it CHOSE when played,
      // while it is still on the board (so a targeted branch can aim at another friendly minion). A body that never
      // chose (summoned or Discovered onto the board) does nothing. Minions only; hand sales never chose anything.
      if (bi >= 0 && s.runeSoldChoices) fireSoldChoice(s, s.board[bi]!);
      if (bi >= 0) {
        sold = s.board[bi];
        s.board.splice(bi, 1);
      } else {
        const hi = s.hand.findIndex((c) => c.uid === action.uid);
        if (hi < 0) return state;
        // Spells can't be sold — they're only played for their effect.
        if (CARD_INDEX[s.hand[hi]!.cardId]?.spell) return state;
        sold = s.hand[hi];
        s.hand.splice(hi, 1);
      }
      // Every post-removal sale ritual (Gold, the sell runes, on-sell + minion-sold notifications, Robin's
      // Spoils, the pool return) lives in `settleMinionSale` so a spell that SELLS a minion (Dissipate) walks
      // exactly the same path as this manual sale.
      // A sale can GRANT a minion to hand (Voicekeeper's copy of the first Dragon sold, Rune of the Foundry,
      // Rune of the Festival Circuit, a Last Word Shout) — and that copy can be your third. This case returns
      // early, so the shared post-action hand-growth check in `reduce` never sees it: that check reads its
      // `handBefore` AFTER `reduceCore` has already landed the grant. Every other hand-growing case calls
      // `checkTriples` itself; the sale forgot (owner report 2026-09-22, "voicekeeper selling needs a triple
      // check"). Gated on the hand actually GROWING, exactly like the shared block, so a sale that grants
      // nothing leaves loose copies alone. The gate decides WHETHER to run the check, not what it may combine:
      // `checkTriples` is board-wide, so a sale that DOES grant something also combines any other id sitting at
      // the threshold. That is the same board-wide behaviour every other hand-growth path already has, and it
      // is deliberate — a narrower, grant-scoped check would make selling the one route where a third copy did
      // not combine. `checkTriples` is idempotent, and the spell-driven sale paths (Dissipate, Parting Gifts)
      // run it again on the play path, so nothing here can combine twice.
      const handBeforeSale = s.hand.length;
      if (sold) settleMinionSale(s, sold);
      if (s.hand.length > handBeforeSale) checkTriples(s);
      return s;
    }

    case 'roll': {
      // Rune of Window Shopping: your first 3 Refreshes each turn are free (counted before charging) — 3 per
      // copy held (owner 2026-08-27, unique-engine doubling: "Window Shopping 3→6 free refreshes").
      // The UI pill reads `nextRefreshCostOf` (above) — keep this branch and that helper in lockstep.
      const wsFree = !!s.runeWindowShopping && (s.windowShopRolls ?? 0) < 3 * runeStacksOf(s, 'rune_window_shopping');
      if (s.runeWindowShopping) s.windowShopRolls = (s.windowShopRolls ?? 0) + 1;
      // Tradesman × Ancient of Fortune, LEGACY: an old save's pending "next Refresh costs 0" pays first.
      // Refreshing Texts bank free rerolls — spend one before charging Mana.
      if (ancientTradesSpendFreeRefresh(s)) {
        // free — Fortune's next-Refresh discount covers it (and is spent)
      } else if (s.freeRolls > 0) {
        s.freeRolls -= 1;
      } else if (wsFree) {
        procRuneId(s, 'rune_window_shopping');
        // free — Window Shopping covers it
      } else {
        const rc = refreshCostOf(s); // Tradesman pays 2
        if (s.embers < rc) return state;
        s.grubBitesDeferred = 0; // Gold for Grub: a bite this Refresh pays for eats from the NEW row (flushed below)
        spendGold(s, rc); // gold spent → Acid / Banksly meter
      }
      s.frozen = false;
      const helpful = helpfulRefreshApplies(s); // SMART REFRESHES: read before the roll spends a Candle or a Muster
      // ANCIENT OF GENESIS × Foreman Flint (a plain refresh otherwise): the first Refresh each turn is filled with Dwarves.
      ancientFirstRefreshTribe(s, () => refreshTavern(s));
      // THE STARFORM (owner rule A, 2026-09-13): every refresh — paid, banked or Window-Shopping-free — knocks
      // 1 Gold off the token's price (floor 0). The token itself survived the rebuild (rule 3).
      starformRefreshTick(s);
      // Rune of the Bargain Bin: the FIRST refresh each turn fills the row with 1-Gold minions that sell for 0
      // — one binned refresh per copy held (owner 2026-08-27, unique-engine doubling).
      if (s.runeBargainBin && gateUses(s.bargainBinUsedThisTurn) < runeStacksOf(s, 'rune_bargain_bin') && bargainBinPool(s).length > 0) { s.bargainBinUsedThisTurn = gateUses(s.bargainBinUsedThisTurn) + 1; procRuneId(s, 'rune_bargain_bin'); fillBargainBin(s); }
      else if (helpful) helpfulRefresh(s); // SMART REFRESHES: after the draw, before the slot enchants and the watchers
      // Set 2 — tell the board a refresh happened (Hellrider counts them). Fired AFTER `refreshTavern`, so a
      // watcher that eats a Shop minion sees the NEW row rather than the one that just rolled away. `playerRoll`:
      // this is the player pressing Refresh (Indy counts only these, owner 2026-10-13).
      applyShopRefreshed(s, { playerRoll: true });
      flushGrubBites(s); // Gold for Grub: the bites this Refresh's Gold earned land on the new row
      // Refreshing Rubies (Set 3 Kobold rune, owner 2026-10-22): the `refresh` threshold ticks on the player's press only
      // (a free one included), the same meter Indy and Rosey read.
      advanceRuneThresholds(s, 'refresh', 1);
      tickMinionQuests(s, 'refresh', 1); // QUEST (minion keyword): "Refresh the Shop N times" (Fable)
      // Rune of Open Enrollment: after a refresh, add ONE extra offer of your most common type per copy held
      // (owner 2026-08-27, unique-engine doubling).
      if (s.runeOpenEnrollment) { procRune(s, 'runeOpenEnrollment'); for (let k = 0; k < runeStacksOf(s, 'rune_open_enrollment'); k++) appendDominantTypeOffer(s); }
      // Pete (Contrabanana): every 2nd refresh the 2 RIGHT-MOST minion offers are from the tier above.
      if (hasPower(s, 'contraband')) {
        s.refreshCount = (s.refreshCount ?? 0) + 1;
        if (s.refreshCount % CONTRABANANA_EVERY === 0) { const done = new Set<string>(); for (let k = 0; k < CONTRABANANA_COUNT; k++) upgradeRightmostOffer(s, done); }
      }
      // Rune of Top Shelf (Set 2 Epic, owner 2026-11-12): one offer from the Tier above per copy held. AFTER Pete, and it
      // never replaces an offer already above your Tier, so the two never undo each other.
      if (s.questFlags?.runeTopShelf) for (let k = 0; k < Math.max(1, s.flagCopies?.runeTopShelf ?? 1); k++) offerTopShelf(s, k);
      return s;
    }

    case 'freeze': {
      s.frozen = !s.frozen;
      return s;
    }

    case 'upgrade': {
      const cost = upgradeCostOf(s); // includes Hermit Hank's +2 surcharge
      // Summit rift raises the ceiling to 7 — and so does a quest that grants `tier7Access` (Fi's Open Road,
      // Coran's Summit Passage). This branch read `maxTierFor` alone, so the flag opened Tier-7 DISCOVERS while
      // the shop ladder itself still stopped at 6: "Tier 7 is unlocked this game" has to mean the ladder too.
      const ceiling = hasTier7Access(s) ? 7 : maxTierFor(s.rift);
      if (s.tier >= ceiling || s.embers < cost) return state;
      spendGold(s, cost);
      s.aceTierDiscount = undefined; // Ayse's Ace: banked until an upgrade spends it, then gone
      s.tier += 1;
      // Rune of the Vault: 10 Gold the moment the shop reaches Tier 5 — then the rune is spent.
      if (s.runeVault && s.tier >= 5) {
        procRune(s, 'runeVault');
        // 10 Gold per copy held (threshold family, owner 2026-08-27: doubled payoff, still once per run).
        const vaultGold = 10 * runeStacksOf(s, 'rune_vault');
        s.runeVault = undefined;
        gainGold(s, vaultGold);
      }
      // Emerald Warden (Vanguard): every tavern-up also hands you a random minion of the tier you JUST reached
      // — read after `s.tier += 1`, so it always pays out the new pool, never the one you left. `exactTier`
      // semantics like Jensen's dig: the reward is the tier you bought, not "up to" it.
      if (hasPower(s, 'vanguard')) {
        const pool = poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier === s.tier);
        if (pool.length > 0 && s.hand.length < handCap(s)) conjureToHand(s, pool, wishboneReps(s)); // Wishbone: two
      }
      s.upgradeCost = s.tier >= ceiling ? 0 : (CONFIG.upgradeCost[s.tier + 1] ?? 0);
      lateBloomerOnUpgrade(s); // Late Bloomer (Set 2 batch): 2 Gold + your board +3/+3
      return s;
    }

    case 'buyQuest': {
      // Quest shop (waves 4/8/12): "buy" the offered quest at `index` for 0 Gold → it moves to activeQuests and
      // the offer clears. The tavern was already rolled at quest-open (advanceCombat), so the shop already sits
      // behind the overlay for a shop-informed pick — nothing to roll here.
      const offer = s.questOffer;
      if (!offer) return state; // no quest shop open
      const questId = offer[action.index];
      const heroPick = questId == null ? undefined : heroOfferOf(questId); // the two hero minions' offers share this channel
      if (heroPick) {
        s.questOffer = undefined;
        const took = heroPick.kind === 'story' ? pickStory(s, heroPick.id) : heroPick.kind === 'core' ? pickAwakening(s, heroPick.id) : heroPick.kind === 'shard' ? takeShard(s, heroPick.id) : pickEquipment(s, heroPick.id);
        if (!took) return state;
        openNextStartOfTurnModal(s);
        return s;
      }
      if (questId == null || !QUEST_INDEX[questId]) return state; // invalid pick
      (s.activeQuests ??= []).push({ questId, progress: 0, completed: false });
      // A quest that IS the hero's power takes the power slot: its art replaces the button art, its objective
      // replaces the power text, and QuestBadges drops its node (the button is its home — owner ask
      // 2026-08-21, "should not go to the rune slot"). Two generations of this:
      //  · the 2026-08-21 hero quests — matched by the DEF (`heroQuest`), because Fi/Coran also take the
      //    universal turn-5/11 quests now and those must stay ordinary badges;
      //  · the retired lesserQuest/pathfinder powers (old saves) — their bonus shop was the only one they
      //    opened, so any taken quest was the granted one.
      {
        const kind = getHero(s.heroId).power.kind;
        if ((kind === 'heroQuest' && QUEST_INDEX[questId]!.heroQuest)
          || kind === 'lesserQuest' || kind === 'pathfinder') s.heroGrantArt = { kind: 'quest', id: questId };
      }
      s.questOffer = undefined;
      openNextStartOfTurnModal(s); // a quest turn can line up the Epic Runeforge / Discovers behind it — open next
      return s;
    }

    // The second half of the shop's two-step death. Resolved HERE rather than in `reduce`'s guard so it flows
    // through every piece of machinery an ordinary action gets — the hand-arrival diff (an Echo that grants a
    // card), the onGainAttack diff, quest ticks, the FX scratch buffers. An early return from the guard skipped
    // all of it, and a borrowed Echo's Ruby cue silently never fired.
    /**
     * SELECT an Equipment — swapping what the second slot shows. FREE by contract: no Gold, no activation,
     * no cooldown or exhaustion change (handoff). A real action rather than UI state so a recording replays
     * the swap the player actually made.
     */
    case 'selectEquipment':
      if (s.phase !== 'recruit') return state;
      return selectEquipment(s, action.equipmentId) ? s : state;

    /**
     * ACTIVATE the selected Equipment — ATOMIC, matching every hero power in this engine (owner ruling
     * 2026-08-28). Validate, pay, spend one charge (the shared bonus pool first, else this Equipment's own —
     * owner ruling 2026-09-11), resolve every trigger, in ONE action.
     *
     * There is no pending-activation state, which is exactly why "cancelling costs nothing" needs no
     * bookkeeping: a cancel never reaches the reducer at all. The UI arms the Equipment, the player picks a
     * target, and only then is this dispatched.
     */
    case 'activateEquipment': {
      if (s.phase !== 'recruit') return state;
      const granted = selectedEquipment(s);
      const def = granted ? EQUIPMENT_INDEX[granted.equipmentId] : undefined;
      if (!granted || !def) return state;
      // RUNE OF OVERCHARGE (Set 3 batch 2): the first activation(s) each turn cost 0 (`equipmentCostOf`) and spend
      // NO charge — so they also fire when every charge is already gone.
      const overcharged = overchargeFree(s);
      if (!overcharged && equipmentChargesOf(s, def.id) <= 0) return state; // no charge left for THIS Equipment (own + pool)
      // ── CHOOSE ONE on an Equipment (Prismatic Pick; owner ask 2026-08-31) ──────────────────────────────
      // "When it's used it should open the Choose One window." Same contract as a Choose One CARD: opening
      // the prompt COMMITS NOTHING — no Gold, no allowance, no trigger, no RNG — and the activation is
      // replayed from the top once the branch is picked, so everything below fires exactly once. That is also
      // what makes a cancel a pure no-op: there is nothing to undo.
      const eqPick = s.chooseOnePick?.uid === `eq:${def.id}` ? s.chooseOnePick : undefined;
      const eqBranch = def.chooseOne?.length ? def.chooseOne[eqPick?.index ?? -1] : undefined;
      if (def.chooseOne?.length && !eqBranch) {
        // The affordability check runs BEFORE the prompt too, so an unaffordable Pick never asks a question it
        // cannot answer.
        if (s.embers < equipmentCostOf(s, def)) return state;
        s.chooseOne = { uid: `eq:${def.id}`, cardId: def.id, equipmentId: def.id };
        return s;
      }
      s.chooseOnePick = undefined; // the pick is consumed by this activation, whatever happens below
      const cost = equipmentCostOf(s, def);
      if (s.embers < cost) return state; // unaffordable — visible but disabled, never a half-activation
      // A targeted Equipment needs a real, legal target. No legal aim → the activation never happened: no Gold, no
      // allowance, nothing to undo. THE ONE AIM RULE (`resolveEquipmentAim`, equipmentAim.ts; Cascades, owner
      // 2026-11-29) decides it, and the aim UI + the bots ask the same rule, so they cannot disagree:
      //  - a friendly aim is a board minion, of the Equipment's `targetTribe` when it names one ("a friendly Beast",
      //    "a friendly Demon"; All-types and added types count);
      //  - a SHOP aim (`targetMode: 'shop'`, Napkin) is a real MINION offer standing in the Shop row;
      //  - a SECOND aim (`secondTarget`, no Equipment today) is a different board minion;
      //  - a RANDOM second body (`randomSecond`, Culling Knife's heir) needs at least one other friendly minion that
      //    is neither the aim nor the granter; it is drawn below, off the run cursor, once the activation is paid for;
      //  - a hand-bound Equipment (`needsHandRoom`, Leash) needs a free hand slot;
      //  - R-EQUIP-AIM-03 (owner 2026-12-15): the body that GRANTED the Equipment is a legal aim whenever it is a
      //    viable target like any other. Only the RANDOM second pick skips the granter (R-TARGET-03).
      const aim = resolveEquipmentAim(s, def, granted.sourceUids, action);
      if (!aim) return state;
      const { target, shopTarget } = aim;
      let target2 = aim.target2;

      // R-EQUIP-02 (owner 2026-09-29): Gold paid to use an Equipment IS Gold spent, so it goes through the one
      // Gold-spend chokepoint like a buy / roll / tier-up: the run + per-turn tallies, every `goldSpent` meter
      // (Coinfire, Acid, Banksly, …), Gold runes and "Spend N Gold" quests all see it. A free (0) use spends nothing.
      if (cost > 0) spendGold(s, cost);
      const eq = s.equipment!;
      // Efficient Tooling is credited only when it still had Gold to cut (read before Tune-Up's discount is spent).
      const toolingHadGoldToCut = equipmentStandingCost(s, def) > 0;
      if (!overcharged) spendEquipmentCharge(s, def.id); // the pool first, then this Equipment's own charge — checked above
      spendEquipmentDiscount(s, def.id); // Tune-Up: "its next use costs 1 less" is this use
      eq.lastUsedEquipmentId = def.id; // "last used" means last successfully ACTIVATED, not last viewed
      // ── Set 3 batch 2 rune bookkeeping for this activation (the price was read through `equipmentCostOf`) ──
      const firstThisTurn = (s.equipmentActivationsThisTurn ?? 0) === 0;
      const quickReleased = quickReleaseApplies(s, def.id);
      if (overcharged) procRuneId(s, 'rune_overcharge');
      else if (quickReleased) procRuneId(s, 'rune_quick_release');
      else if (firstThisTurn && s.runeEfficientTooling && toolingHadGoldToCut) procRuneId(s, 'rune_efficient_tooling');
      // Quick Release's arm is spent by the next activation it APPLIES to, whatever priced it; the sold minion's own
      // Equipment passes it by untouched (owner 2026-09-18).
      if (quickReleased) s.quickReleaseArmed = undefined;
      s.equipmentActivationsThisTurn = (s.equipmentActivationsThisTurn ?? 0) + 1;
      // Additional triggers stack ADDITIVELY, and the count is SNAPSHOT here rather than re-read per trigger —
      // a repeat must never reproduce the modifier that created it (handoff).
      // AMPLIFIED (owner design 2026-09-16): an Amplified Equipment TRIGGERS TWICE — the whole activation, extra
      // triggers included — and the stack is consumed by this activation (one stack max, so ×2 at most). Credited
      // to whichever amplifying rune is held (both, when both are).
      // CALIBRATION WRENCH (set 3 Neutrals, 2026-09-18): a pending Calibration Amplifies whatever is pressed next —
      // spent only when this Equipment's own stack did not already do the job (nothing wasted), never for the
      // Wrench itself (`consumeCalibration` refuses its id). Either way it is ONE Amplification: ×2 at most.
      // RUNE OF EMPTY HANDS (owner 2026-09-18): its pick's Equipment is PERMANENTLY Amplified — nothing to spend, so
      // it is read first and a Calibration is never wasted on it.
      // AMPLIFICATION AGNUS (owner Set 3 batch 2026-10-13): on the board, EVERY activation is Amplified and nothing is
      // spent — read after Empty Hands (so that rune is still credited) and before any stack or Calibration.
      const permanent = equipmentPermanentlyAmplified(s, def.id);
      const aura = !permanent && equipmentAmplifiedByAura(s);
      const ownStack = permanent || aura || consumeAmplified(s, def.id);
      const amplified = ownStack || consumeCalibration(s, def.id);
      if (permanent) procRuneId(s, 'rune_empty_hands');
      else if (ownStack && !aura) {
        if (s.runeAmplification) procRuneId(s, 'rune_amplification');
        if (s.runeGrandWorkshop) procRuneId(s, 'rune_grand_workshop');
      }
      const triggers = (1 + (s.equipmentExtraTriggers ?? 0)) * (amplified ? 2 : 1);
      // The SOURCE body for attribution, when one survives — a grant outlives its source within a turn, so a
      // stand-in carries the Equipment's own name for buff itemisation when the source has been sold.
      const src = s.board.find((c) => granted.sourceUids.includes(c.uid));
      const self: BoardCard = src ?? {
        uid: `eq:${def.id}`, cardId: def.id, tribe: 'neutral', attack: 0, health: 0, keywords: [], golden: false,
      };
      // The picked branch supplies the effect. A branch's factory is a shared RECRUIT factory (the same
      // `grantRandomChooseOne` Forksong Herald fires), and those DO read the source's golden flag — while
      // Equipment expresses gilding through `gildedParams` (see `equipmentBuffTarget`, which ignores it). So
      // the branch is handed a non-gilded self: one gilding channel, not two multiplying each other.
      const fireDef = eqBranch
        ? { ...def, effectId: eqBranch.effectId, params: eqBranch.params, gildedParams: eqBranch.gildedParams }
        : def;
      const fireSelf = eqBranch ? { ...self, golden: false } : self;
      // The turn clock's reading rides the action (the store fills it from `turnClock.get()`), so a
      // clock-window Equipment (Thymepiece) can anchor to it without the engine ever reading a clock.
      // BUFF CAPTURE (owner report 2026-09-14: "Spiritbinder isn't playing the effect at all"): an Equipment's grants
      // to OTHER board minions are recorded like any minion's, attributed to the SOURCE body when it still stands
      // (the Shaman → a Spirit tendril) — only for an Equipment with NO authored `useFxId`: one that has its own
      // def (Bloodpot, Titan Hammer, …) already draws the moment, and a tendril on top would be two cues for one
      // press. A stand-in source (the granter was sold) is not a living minion → the descend plays instead.
      // CULLING KNIFE's heir (owner 2026-11-30: "the buff should go to a random friendly minion"): one seeded pick per
      // activation from the aim rule's pool, so an Amplified repeat pays the same heir again, as an aimed heir was paid.
      if (def.randomSecond && target) {
        const heirs = equipmentRandomSecondPool(s, def, granted.sourceUids, target.uid);
        const rng = makeRng(s.rngCursor);
        target2 = heirs[rng.int(heirs.length)];
        s.rngCursor = rng.state();
        if (!target2) return state; // the aim rule already refused this; never a paid-for no-op
      }
      let fired = true;
      const fxMark = equipmentFxMark(s);
      const fire = (): void => { fired = fireEquipmentTriggers(s, fireDef, granted.version, fireSelf, target, triggers, action.clockSeconds, amplified, target2, shopTarget?.uid); };
      const sentBefore = s.duos?.outbox.length ?? 0;
      if (fireDef.useFxId) fire();
      else captureBuffFx(s, src, src ? 'minion' : 'spell', fire);
      if (!fired) return state;
      if ((s.lastEotFires ?? 0) > 0) advanceQuestsBy(s, (o) => o.event === 'endOfTurn', s.lastEotFires); // Shriek: its End of Turns count, as Djinni's do
      // Gold Gifter's Gold streams from the Equipment slot that was pressed (R-DUOS-PASS-FLIGHT-01). Presentation only.
      stampOutboxSrc(s, sentBefore, { equip: def.id }, true);
      // THE USE CUE(S). ONE per ACTIVATION for an Equipment whose def plays on the slot or on what it was aimed
      // at — the handoff's rule for repeats is that they "communicate repetition without replaying the full
      // animation", so a three-trigger Bloodpot is one travel, not three. But ONE PER FIRE for an Equipment whose
      // def flies at the body its own effect picked (`useFxTargetsBuffed`, Spiritbinder — owner ruling
      // 2026-09-22: "spiritbinder one beam per fire"): each cue carries that fire's own recipient and gain, in
      // fire order, so an Amplified or repeated activation cascades N beams onto N recipients, the way Rally and
      // Shout count repeated triggers at the signal. Nothing about the picks changes — only the signal. A fire
      // that picked no body stamps nothing; an activation that picked none at all still stamps the single
      // target-less cue below, which is what tells the UI to play nothing at all. The Keg's `spellIds` ride the
      // first cue only (two pours on ONE cue is the pinned contract); no flagged Equipment casts anything today.
      const cueBase = { kind: 'use' as const, uid: self.uid, cardId: self.cardId, equipmentId: def.id };
      const cueAim = target ? { targetUid: target.uid } : {};
      const cueSpells = s.equipmentSpellCasts?.length ? { spellIds: [...s.equipmentSpellCasts] } : {};
      const perFire = buffedFxTargets(s, fireDef, fxMark);
      if (perFire.length > 0) {
        perFire.forEach((hit, i) => stampEquipFx(s, { ...cueBase, ...cueAim, ...hit, ...(i === 0 ? cueSpells : {}) }));
      } else {
        stampEquipFx(s, { ...cueBase, ...cueAim, ...cueSpells });
      }
      // `equipmentActivated` watchers (Rig, set 3 Neutrals 2026-09-18): the player USED an Equipment — once per
      // activation, after its own triggers, before any Counterrotation re-fire (which is not the player pressing).
      fireEquipmentActivated(s, def.id);
      tickMinionQuests(s, 'equipment', 1); // QUEST (minion keyword): "activate Equipment" (Gilligan), once per activation
      // RUNE OF THE OPENED VAULT (Set 3 Dragon Epic, owner 2026-10-21): activating Jar of Secrets arms the next Whisper
      // cast from hand to cast twice. One charge at most ("your next Whisper"): a second activation before it is spent
      // changes nothing. Only a real activation arms it (a free fire, such as Rune of Dismantling's, is not one).
      if (def.id === 'jar_of_secrets' && s.questFlags?.runeOpenedVault && !s.openedVaultArmed) {
        s.openedVaultArmed = true;
        procRuneId(s, 'rune_opened_vault');
      }
      // RUNE OF COUNTERROTATION (Set 3 batch 2): three DIFFERENT Equipment activated this turn → every one of them
      // triggers again (targeted → a random friendly minion, a Choose One → a random branch), then the set resets so
      // the next three can pay again. The Star Destroyer never joins the set (owner note 2026-09-16).
      if (s.runeCounterrotation && def.id !== STAR_DESTROYER_ID) {
        const ids = (s.counterrotationIds ??= []);
        if (!ids.includes(def.id)) ids.push(def.id);
        if (ids.length >= s.runeCounterrotation) {
          procRuneId(s, 'rune_counterrotation');
          const again = [...ids];
          s.counterrotationIds = [];
          for (const id of again) {
            const g = s.equipment?.available.find((x) => x.equipmentId === id);
            const d = EQUIPMENT_INDEX[id];
            if (!g || !d) continue; // the grant outlives its source within the turn, so a sold source still fires
            const src = s.board.find((c) => g.sourceUids.includes(c.uid));
            const selfAgain: BoardCard = src ?? { uid: `eq:${d.id}`, cardId: d.id, tribe: 'neutral', attack: 0, health: 0, keywords: [], golden: false };
            const fired = fireEquipmentFree(s, d, g.version, selfAgain);
            if (fired) stampEquipFx(s, { kind: 'use', uid: selfAgain.uid, cardId: selfAgain.cardId, equipmentId: d.id, ...fired });
          }
        }
      }
      checkTriples(s); // an Equipment that summons or grants can still complete a triple
      return s;
    }

    case 'shopClockExpired':
      // The recruit clock hit 0:00 (the UI's tick dispatches it; the reducer never reads a clock). Cleared at the
      // turn flip and on combat entry. See `shopClock.ts`.
      s.shopClockExpired = true;
      // THE CLOCK RUNS UNDER AN AIM (owner 2026-11-03, R-TIMER-AIM-01), so it can reach 0:00 there. A held play has not
      // happened and `play` is locked from here on (R-TIMER-LOCK-01), so the aim closes like a cancel: the card is back
      // in hand, nothing paid. A committed aim from an older save stays for End Turn to resolve (R-TARGET-07).
      if (s.pendingTarget?.deferredPlay) s.pendingTarget = undefined;
      return s;

    case 'sellWindowExpired':
      // Thymepiece's clock window ran out (the UI's clock tick crossed `untilClock`). The reducer never reads a
      // clock — the tick DISPATCHES, so a paused clock is a paused window and a recording replays the expiry.
      s.sellBonusWindow = undefined;
      return s;

    case 'resolveShopDeath':
      settlePendingDeath(s);
      // An Echo (or a Rise) can put a THIRD copy of something on the board — Mama Pup's two Pups beside one
      // you already own, a risen body beside its twins. The old borrowed path returned before ever reaching a
      // triple check, so Funeral on Loan could hand you three of a kind and simply leave them there (owner
      // report 2026-08-28). Graverobber's destroy already checked, via its battlecryTarget case.
      checkTriples(s);
      return s;
    case 'devGrant': {
      // DEV Scene Builder only — drop a quest or rune into the run without playing to the turn that offers it.
      // Everything routes through the SAME reward engine a real buy/completion uses (`applyQuestReward`), so a
      // reward that conjures cards, opens a Discover or schedules a delayed re-fire behaves exactly as it would
      // in a real run. That is the whole point of the rig: test the interaction, not a mock of it.
      if (action.kind === 'rune') {
        const rune = RUNE_INDEX[action.id];
        if (!rune) return state;
        withRuneAcquisition(() => applyQuestReward(s, { id: rune.id, name: rune.name, reward: rune.reward } as unknown as QuestDef, true, 'rune'));
        (s.ownedRunes ??= []).push(rune.id);
      } else {
        const def = QUEST_INDEX[action.id];
        if (!def) return state;
        // Completed (the default) fills the bar and pays out once, exactly like a real completion. A REPEATABLE
        // quest never sets `completed` — it re-arms — so mirror that here rather than freezing it done.
        const completed = action.completed !== false;
        (s.activeQuests ??= []).push({
          questId: def.id,
          progress: completed ? def.objective.count : 0,
          completed: completed && !def.repeatable,
          completionCount: completed ? 1 : undefined,
        });
        if (completed) applyQuestReward(s, def, true);
      }
      checkTriples(s); // a granted copy can complete a triple (which opens its own Discover)
      openNextStartOfTurnModal(s); // a reward can raise a Discover — open it, or leave it queued behind an open modal
      return s;
    }
    case 'godPrint': {
      // GOD MODE (owner 2026-10-08): any card, any tier, straight into the shop. A printed card is an ordinary shop
      // card: bought at its normal price, kept by Freeze, replaced by a roll, counted toward triples.
      if (s.godMode !== true || s.phase !== 'recruit' || !CARD_INDEX[action.cardId]) return state;
      s.shop.push({ uid: `s${s.uidSeq++}`, cardId: action.cardId });
      stampNewShopOffers(s, s.shop.slice(-1), { onRefresh: false, cia: true }); // an ordinary shop card: the one new-offer stamp
      return s;
    }
    case 'godGrantRune': {
      // GOD MODE: a free rune, through the same path a bought rune takes (`devGrant`'s rune branch).
      if (s.godMode !== true || s.phase !== 'recruit') return state;
      const rune = RUNE_INDEX[action.runeId];
      if (!rune || godRuneBlocked(s, rune.id)) return state;
      // A copy you already own behaves exactly as a bought second copy (spec §2): the shared duplicate handling.
      withRuneAcquisition(() => applyRuneCopyTo(s, rune, (s.ownedRunes ?? []).includes(rune.id)));
      (s.ownedRunes ??= []).push(rune.id);
      checkTriples(s);
      openNextStartOfTurnModal(s);
      return s;
    }

    case 'devFableQuest': // DEV builds only: the pass after every action pays what this fills, exactly like a real Quest
      return s.phase === 'recruit' && devFableQuest(s, action.adventure) ? s : state;
    case 'devCoreAwaken': // DEV builds only: the Core's Awakening without buying six Shards first
      return s.phase === 'recruit' && !modalOpen(s) && devCoreAwaken(s, action.awakening) ? s : state;
    case 'devOpenRuneforge': {
      // DEV Scene Builder only (owner ask 2026-10-07): open the Runeforge without playing to its turn, so the forge
      // look can be iterated on. It rolls through the SAME openers a real run uses: Epic is the turn-8 Epic forge
      // (`openEpicRuneforge`, which also avoids a second same-turn Epic forge's repeats), Basic is the scheduled
      // Basic forge. Neither spends a hero-power charge. Refused while any modal owns the screen.
      if (s.phase !== 'recruit' || modalOpen(s)) return state;
      if (action.epic) openEpicRuneforge(s);
      else openScheduledBasicRuneforge(s);
      return s;
    }

    case 'buyHenchman': {
      // Recruit your hero's HENCHMAN (owner spec 2026-08-03): a hero-bound minion, once per run, for its
      // decayed cost (win −3 / loss −2 per round, floored at 0 — `henchmanOffer`). Granted to HAND like a
      // conjured reward, NOT bought from the shop: no shop slot is consumed and no on-buy watchers fire
      // (`applyCardsBought` is deliberately absent — recruiting your henchman is not a tavern purchase).
      if (s.phase !== 'recruit') return state;
      const offer = henchmanOffer(s);
      if (!offer) return state; // no henchman on this hero, or already recruited
      const def = CARD_INDEX[offer.cardId];
      if (!def) return state; // unresolvable card — refuse rather than crash (same doctrine as loadSave)
      if (s.embers < offer.cost) return state; // can't afford — no-op (the UI greys it out)
      spendGold(s, offer.cost);
      s.henchmanBought = true;
      grantMinionToHandOrBoard(s, def, false, true);
      keshiCrownBuy(s, def); // Keshi: Gold spent on your henchman is Gold spent on a card
      checkTriples(s); // future-proof: an explicitly-shop-offered henchman copy could complete a triple
      return s;
    }

    case 'buyRune': {
      // Runeforge: buy ONE offered rune for its Gold cost. Its reward applies for the run (via the shared
      // quest-reward engine), it joins `ownedRunes` (shown as a run-buff badge), and the forge closes.
      const offer = s.runeforgeOffer;
      if (!offer) return state;
      const runeId = offer[action.index];
      const rune = runeId != null ? RUNE_INDEX[runeId] : undefined;
      if (!rune) return state; // invalid pick
      const runeCost = Math.max(0, rune.cost - (s.runeforgeDiscounts?.[action.index] ?? 0)); // pivot discount
      if (s.embers < runeCost) return state; // can't afford — no-op (the UI greys it out)
      spendGold(s, runeCost);
      // R-HAND-RUNE-TURN-01: only this rune's own reward resolution (and Duplication's copy of it) may over-cap the hand.
      const applyRuneCopy = (isDuplicate: boolean): void => withRuneAcquisition(() => applyRuneCopyTo(s, rune, isDuplicate));
      // The power button wears this rune — but only when the forge was the HERO's, not a quest's, and only while
      // the hero's OWN power still holds the slot (an adopted power has no forge rune; R-HERO-GRANT-RELEASE-01).
      // GUARDIAN (R-RUNESLOT-01): every Epic forge is `runeforgeEpic`, the universal turn-9 one included, so
      // "any Epic forge" let the turn-9 pick overwrite his turn-8 rune in the power slot (owner report
      // 2026-10-06). His forge is the FIRST Epic pick from turn 8 on: the slot is claimed once and never
      // re-stamped, and an earlier Epic forge (Rune of the Ornate Clock's "next turn") is not his.
      const heroRune = ((): boolean => {
        if (wieldedPowerId(s, 0) !== s.heroId) return false;
        const kind = getHero(s.heroId).power.kind;
        const guardianForge = kind === 'epicRuneforge' && !!s.runeforgeEpic && s.wave >= GUARDIAN_FORGE_WAVE
          && s.heroGrantArt?.kind !== 'rune';
        return (kind === 'runeforge' && !s.runeforgeNoCharge) || guardianForge;
      })();
      const firstCopy = (): void => applyRuneCopy((s.ownedRunes ?? []).includes(rune.id));
      // The hero's rune records what it switches on, so a later power swap can switch exactly that off.
      if (heroRune) captureHeroGrantRune(s, rune.id, firstCopy);
      else firstCopy();
      // Rune of Duplication: "Copy the first Epic Rune you select" (R-RUNESLOT-02) — the NEXT Epic bought has its
      // reward applied a SECOND time (owner ruling 2026-07-30: a rune that grants a minion grants two). Spent on
      // use, and only on an EPIC buy, so the basic forge that sold you Duplication cannot consume it. The copy
      // is always a DUPLICATE application, so a non-stacking Epic pays the sweetener instead of a silent no-op.
      if (s.runeDuplication && s.runeforgeEpic) {
        procRune(s, 'runeDuplication');
        s.runeDuplication = undefined;
        applyRuneCopy(true);
        (s.ownedRunes ??= []).push(rune.id); // shows as a second badge — the copy is a real rune you hold
      }
      (s.ownedRunes ??= []).push(rune.id);
      // The Runesmith's forge is a once-per-game HERO POWER; the quest-opened Epic forge is not — leave the
      // hero-power charge alone for it.
      if (!s.runeforgeEpic && !s.runeforgeNoCharge) markPowerLatchSpent(s, runeforgeHolderId(s));
      if (heroRune) s.heroGrantArt = { kind: 'rune', id: rune.id };
      closeRuneforge(s);
      checkTriples(s); // a rune-granted copy might complete a triple (opens its own Discover)
      openNextStartOfTurnModal(s); // forge closed — open the next queued start-of-turn modal (unless a Discover just opened)
      return s;
    }

    case 'skipRuneforge': {
      // Leave the Runeforge without buying (e.g. you can't afford any) — closes it for the run.
      if (!s.runeforgeOffer) return state;
      if (!s.runeforgeEpic && !s.runeforgeNoCharge) markPowerLatchSpent(s, runeforgeHolderId(s));
      closeRuneforge(s);
      openNextStartOfTurnModal(s); // forge closed — open the next queued start-of-turn modal
      return s;
    }

    case 'rerollRuneforge': {
      // Re-roll the offered runes — FREE, but once per GAME (owner rules change 2026-07-31: spending it on the
      // basic forge forfeits the epic forge's re-roll). A fresh set is drawn (preferring runes NOT currently
      // shown) from whichever runeset this forge is; seeded off a salted stream so it's deterministic.
      if (!s.runeforgeOffer || s.runeforgeRerolled || s.runeforgeRerollUsed) return state;
      const rng = makeRng(mixSeed(s.seed, s.wave, TAG.QUEST, 1));
      const redrawn = drawRuneOffer(s, rng, new Set(s.runeforgeOffer));
      s.runeforgeOffer = redrawn.offer;
      s.runeforgeDiscounts = redrawn.discounts;
      applyHeroForgeDiscount(s, rng); // a re-roll keeps the hero's own forge discounted
      s.runeforgeRerolled = true;
      s.runeforgeRerollUsed = true;
      return s;
    }

    case 'reposition': {
      const i = s.board.findIndex((c) => c.uid === action.uid);
      if (i < 0) return state;
      const to = Math.max(0, Math.min(s.board.length - 1, action.toIndex));
      const [card] = s.board.splice(i, 1);
      if (card) s.board.splice(to, 0, card);
      return s;
    }

    case 'reorderShop': {
      // Purely cosmetic — rearrange the current offers (so dragging an offer lands where
      // you drop it, like the warband, instead of snapping back to its slot).
      const i = s.shop.findIndex((c) => c.uid === action.uid);
      if (i < 0) return state;
      const to = Math.max(0, Math.min(s.shop.length - 1, action.toIndex));
      const [card] = s.shop.splice(i, 1);
      if (card) s.shop.splice(to, 0, card);
      return s;
    }

    case 'reorderHand': {
      // Purely cosmetic — rearrange the hand (drag a card sideways to reorder it), the hand's parallel to
      // reorderShop. Hand order has no gameplay effect; this just lets the player organize their cards.
      const i = s.hand.findIndex((c) => c.uid === action.uid);
      if (i < 0) return state;
      const to = Math.max(0, Math.min(s.hand.length - 1, action.toIndex));
      const [card] = s.hand.splice(i, 1);
      if (card) s.hand.splice(to, 0, card);
      return s;
    }

    case 'heroPower': {
      // WHICH wielded power fires: slot 0 is the main button (everyone), slot 1 is Void's second power.
      // `activePowers` resolves Mimic's adopted power and Void's pair; a plain hero has exactly one entry, so
      // slot is inert for the whole existing roster.
      const slot = action.slot === 1 ? 1 : 0;
      const power = activePowers(s)[slot];
      if (!power) return state; // slot 1 with only one power wielded
      // Some powers unlock on a later turn; locked before then.
      if (s.wave < (power.unlockWave ?? 1)) return state;
      // Once-per-game powers (Gild) gate on heroPowerSpent; maxUses powers (Gildmaster: 3 total) gate on the
      // whole-game count AND the once-per-turn charge; the rest just recharge each wave. Slot 1 keeps its own
      // sibling fields so Void's two actives charge and spend independently.
      const heroUses = (slot === 1 ? s.heroPowerUses2 : s.heroPowerUses) ?? 0;
      const slotReady = slot === 1 ? (s.heroReady2 ?? true) : s.heroReady;
      const slotSpent = slot === 1 ? s.heroPowerSpent2 : s.heroPowerSpent;
      const usesThisTurn = s.heroUsesThisTurn ?? 0;
      const readyNow = power.usesPerTurn
        ? usesThisTurn < power.usesPerTurn // Fibbsy: N times a turn, not the plain once-per-turn heroReady
        : power.maxUses
        ? heroUses < power.maxUses && slotReady
        : power.oncePerGame
          ? !slotSpent
          : slotReady;
      // ANCIENT OF WAR × Frantic Frank: once the turn's own Clearance is spent, a banked stack pays for one more use.
      const stackUse = !readyNow && slot === 0 && power.kind === 'clearance' && ancientClearanceStacks(s) > 0;
      // ANCIENT OF GENESIS × Xerox: a spent (once-per-game) Copy Machine fires again on a banked charge.
      // Only one use each turn (owner 2026-11-16): a charge waits while Copy Machine was already used this turn.
      const chargeUse = !readyNow && !stackUse && slot === 0 && power.kind === 'copyMachine' && ancientCopyChargeReady(s);
      // ANCIENT OF WAR × Darah: once the turn's own Swap is spent, a banked Swap charge (from its Pummel) pays for one more.
      const swapChargeUse = !readyNow && !stackUse && !chargeUse && slot === 0 && power.kind === 'displace' && ancientSwapCharges(s) > 0;
      // MERRIN (owner 2026-12-29): once Pocket Magic's own use is spent, a banked charge (10 friendly deaths) pays for one more.
      const pocketUse = !readyNow && power.kind === 'pocketMagic' && pocketCharges(s) > 0;
      const available = readyNow || stackUse || chargeUse || swapChargeUse || pocketUse;
      if (!available) return state;
      // Powers with a Mana cost (Nadja's Mana Font) also need the Mana on hand.
      if (power.cost && s.embers < power.cost) return state;
      const card = s.board.find((c) => c.uid === action.uid);
      // Rune of Empowerment (Epic): the hero power's effect triggers twice. Threaded into the value/generate
      // powers below (scalingGold / gainMaxMana / fortify / dynamiteDig — the DOUBLEABLE_POWERS the rune is
      // gated to). A targeted single-application power (Gild / Ward) can't meaningfully double, so `reps` is
      // only read by those four branches.
      const reps = 1 + (s.runeEmpowerment ? 1 : 0) + (s.runeWishbone ? runeStacksOf(s, 'rune_wishbone') : 0);
      if (s.runeWishbone) procRuneId(s, 'rune_wishbone');

      if (power.kind === 'gild') {
        // Indy: make a friendly board minion Golden — doubles its BASE stats (recorded as a "Gild" buff so the
        // inspect breakdown still sums; accrued buffs are NOT doubled — see `gildMinion`) AND flips the golden
        // flag, which doubles its effects (Deathrattles fire twice, ×N multipliers, etc.). Board only; a no-op
        // (and no charge spent) on a missing target or an already-golden minion.
        // ANCIENT OF GENESIS replaces the gild outright (2 plain copies; the `checkTriples` below completes the
        // triple), so a gilded target is legal for it. Every other pairing gilds first, then rides along.
        if (!card) return state;
        if (!ancientReplacesPowerGild(s, card)) {
          // ANCIENT OF BONDS: an already-Gilded target is legal (no second gild, so no new count; the buff still lands).
          if (card.golden) { if (!ancientPowerTargetsGilded(s)) return state; }
          else gildMinion(card, s);
          ancientAfterPowerGild(s, card); // DEATH: + Rebirth + Taunt. BONDS: + 20/20 × the run's gild count.
        }
        // Indy: arm the recharge — the charge comes back after INDY_GILD_RECHARGE_GOLD more Gold is spent.
        s.indyGildRearmAt = countedGoldSpent(s) + INDY_GILD_RECHARGE_GOLD;
      } else if (power.kind === 'replayBattlecry') {
        // Myra: re-trigger a friendly board minion's Battlecry. Board only; a no-op (no charge
        // spent) on a missing target or a minion with no Battlecry to replay.
        // ANCIENTS × the Auctioneer (owner pairings 2026-09-26; no-ops unless the run has them):
        // TIME makes Pulse passive (its half is the Start-of-Combat edge Shouts) — never activatable.
        if (ancientPulsePassive(s)) return state;
        // GENESIS replaces it: an untargeted Discover of a Shout minion at your tier or below (the 2 Gold rides the
        // power's `cost`, charged by the shared block below). Wishbone: one Discover per Pulse fire.
        if (ancientPulseDiscovers(s)) {
          for (let r = 0; r < reps; r++) queueDiscover(s, { kind: 'minion', tier: s.tier, filter: 'battlecry' });
        } else {
          if (!card || !replayBattlecry(s, card)) return state;
          for (let r = 1; r < reps; r++) replayBattlecry(s, card); // Wishbone: the Pulse fires again
          // DEATH: the Shout fires `extra` more times per Pulse fire, then the minion is destroyed (a real shop death:
          // its Echo, the death watchers, a Rebirth / Rise return).
          const extra = ancientPulseExtraThenDestroy(s);
          if (extra > 0) {
            for (let r = 0; r < reps * extra; r++) replayBattlecry(s, card);
            if (s.board.includes(card)) destroyMinionInShop(makeContext(s), card);
          } else {
            ancientAfterPulse(s, card); // WAR: + "Rally: trigger this minion's Shout"
          }
        }
      } else if (power.kind === 'replayEndOfTurn') {
        // (legacy) proc a single friendly board minion's End of Turn now. No-op on a missing target or a
        // minion with no End-of-Turn effect.
        if (!card || !replayEndOfTurn(s, card)) return state;
        // Same endOfTurn advance as Djinn below — not on a live hero today, but it carries the identical bug.
        if ((s.lastEotFires ?? 0) > 0) advanceQuestsBy(s, (o) => o.event === 'endOfTurn', s.lastEotFires);
      } else if (power.kind === 'replayAllEndOfTurn') {
        // Djinn's Cadence: trigger EVERY friendly End of Turn now (untargeted) — BOTH halves of the player's
        // End-of-Turn engine, exactly as the natural end of turn (`applyEndOfTurn`) does: every board minion's
        // `endOfTurn` effects, AND the quest/rune-granted recurring rewards (Echoing Roar, The Hoard Wakes,
        // Rune of Spending/Action, …). Covering only the board silently skipped half of what the player built
        // (owner ruling 2026-07-22). Fires on a snapshot of the board so a minion an EoT summons doesn't also
        // proc this activation. No-op (no charge spent) if there was nothing at all to trigger.
        let any = false;
        for (const c of [...s.board]) if (replayEndOfTurn(s, c)) any = true;
        if (replayRecurringEndOfTurn(s)) any = true;
        if (!any) return state;
        // Advance Parliament of Flame here, at the source. `replayEndOfTurn` accumulated its fires into
        // `lastEotFires` (zeroed at action start), and this is the ONLY writer this action — the natural
        // end-of-turn (1268) and Conductor (2100) reads live on different dispatches, so advancing here can't
        // double-count them. Without this a heroPower action reaches neither read (audit 2026-07-21).
        if ((s.lastEotFires ?? 0) > 0) advanceQuestsBy(s, (o) => o.event === 'endOfTurn', s.lastEotFires);
      } else if (power.kind === 'grantWard') {
        // Warden's Aegis: give a friendly board minion a PERMANENT Ward (Divine Shield) for 3 Gold (4 until the
        // 2026-09-14 rework). No-op (no charge/gold spent) only on a missing target. An ALREADY-Warded target is a
        // legal use (owner 2026-09-14: "it still buffs all Wards +5 Attack") — the Ward half is simply nothing to add.
        if (!card) return state;
        // ANCIENT OF DEATH: the Aegis REPLACES the grant — destroy `card`; a RANDOM other friendly minion (one without
        // Ward first; owner 2026-09-26) gains its Attack and Ward. No +5 Attack wave (judgement call 2026-09-26).
        // Needs a second friendly minion to give to.
        if (ancientAegisDestroys(s)) {
          const recipient = ancientAegisRecipient(s, card);
          if (!recipient) return state;
          ancientAegisDestroyAndGive(s, card, recipient);
        } else {
          const hadWard = card.keywords.includes('DS');
          if (!hadWard) card.keywords.push('DS');
          // ANCIENT OF WAR (owner 2026-09-26): Aegis on a minion that ALREADY has Ward upgrades it to RESILIENT Ward
          // (rides beside Ward: 'RW' + 'DS'). A minion without Ward just gets Ward, as usual.
          if (ancientAegisResilient(s, hadWard) && !card.keywords.includes('RW')) card.keywords.push('RW');
          // …THEN every minion that now HAS Ward (the fresh one included) gains the flat +5 Attack (owner 2026-09-14;
          // it was +Tier/+Tier+1 from 2026-08-16).
          const g = aegisGrantOf(s);
          for (const c of s.board) if (c.keywords.includes('DS')) addBuff(c, 'Aegis', g.attack, g.health);
        }
      } else if (power.kind === 'scalingGold') {
        // Bagger Ben's Bag It: gain Gold now, the payout climbing +1 each turn (turn 1 → 2, turn 2 → 3, …).
        // Untargeted; the once-per-turn charge is spent by the shared block below.
        gainGold(s, (1 + s.wave) * reps);
      } else if (power.kind === 'dynamiteDig') {
        // Jensen: Discover a minion of your CURRENT tier — the FIRST dig is free, then the cost climbs 1
        // each use (0, 1, 2, …). Untargeted; cost + use count handled here (not the shared block).
        const digCost = heroPowerCostOf(power, s, heroUses);
        if (s.embers < digCost) return state; // can't afford this use → no charge spent
        spendGold(s, digCost);
        if (slot === 1) s.heroPowerUses2 = heroUses + 1; else s.heroPowerUses = heroUses + 1; // escalate the FIRING slot's next cost (a Void slot-1 Dig must not tax slot 0)
        // Empowerment: two Discovers. queueDiscover opens the first and queues the rest on its own.
        for (let r = 0; r < reps; r++) queueDiscover(s, { kind: 'minion', tier: s.tier, exactTier: s.tier });
      } else if (power.kind === 'dragonTamer') {
        // Tiff: Discover a Dragon for 5 Gold, reduced 1 per Dragon/spell bought since the last use
        // (`tiffDiscount` via dragonTamerCostOf, floor 0). Untargeted; the shrinking cost is charged here
        // (not the shared block) and the discount bank resets on use.
        if (power.passive) return state; // ANCIENT OF TIME × Tiff: Dragon Tamer is a Start-of-Turn Discover, never activatable
        const tamerCost = heroPowerCostOf(power, s, heroUses);
        if (s.embers < tamerCost) return state; // can't afford → no charge spent
        spendGold(s, tamerCost);
        s.tiffDiscount = 0;
        // Empowerment: two Discovers. queueDiscover opens the first and queues the rest on its own.
        for (let r = 0; r < reps; r++) queueDiscover(s, { kind: 'minion', tier: s.tier, tribe: 'dragon', ...ancientTamerSpec(s) }); // GENESIS: + a locked copy of one not picked
      } else if (power.kind === 'resummon') {
        // The Reclaimer: mark a friendly board minion to be destroyed + resummoned at start of
        // combat (the combat sim does the work). Mark exactly one (clear any previous mark).
        if (!card) return state;
        // ANCIENT OF FORTUNE x Soren: Reclaim works in the Shop instead (destroy + resummon now, +5 Gold); no mark.
        if (ancientReclaimInShop(s)) ancientShopReclaim(s, card);
        else {
          for (const c of s.board) c.resummon = false;
          card.resummon = true;
          ancientAfterReclaimMark(s, card); // GENESIS: + a plain copy to hand, locked for 3 turns
        }
      } else if (power.kind === 'displace') {
        // Darah: swap a friendly board minion with a random tavern minion. No-op (no charge spent) on a
        // missing target or an empty tavern. A Gilded minion may go (owner 2026-12-18): it pays no second Triple Reward.
        // ANCIENTS × Darah (no-ops unless picked): DEATH fires an Echo first; after the swap, TIME records the minion sent
        // away, BONDS trades stats, FORTUNE sets its buy-back to 2 Gold, GENESIS copies the minion brought in. A failed swap
        // returns `state`, so a Death Echo that fired before it is discarded with the rest of the action.
        if (!card) return state;
        ancientBeforeSwap(s, card);
        if (!swapWithTavern(s, card, { allowGolden: true, by: 'hero' })) return state; // Darah may Swap a Gilded minion (R-SWAP-GILDED-01)
        ancientAfterSwap(s);
      } else if (power.kind === 'grantReborn') {
        // Lord of the Risen: give a friendly board minion Rise for the NEXT combat only. The 'R' keyword
        // shows immediately (pill + snapshot); `tempReborn` marks it so settleCombat strips it after the
        // fight. No-op (no charge spent) on a missing target or one that already has Rise.
        if (!card || card.keywords.includes('R')) return state;
        card.keywords.push('R');
        card.tempReborn = true;
      } else if (power.kind === 'passaria') {
        // Priestess (Duos only, R-DUOS-PRIESTESS-01): THE EFFECT PASS (Handout's body) on a Shop or board minion. No-op (no
        // charge, no Gold) outside a Duos run or on anything but a legal target. The shared block below spends the Gold;
        // the outbox entry records it, so a server refusal hands the Gold and the charge back with the card. One
        // application: `reps` (Wishbone) never passes a second minion.
        const target = passariaTarget(s, action.uid);
        if (!target || !passMinionToTeammate(s, target, { slot, paid: power.cost ?? 0 })) return state;
      } else if (power.kind === 'gratitude') {
        // Cindy (Duos only, R-DUOS-CINDY-01): ARM it on the teammate's run (a team effect). No-op (no charge) outside a
        // Duos run or once used. One arm: `reps` (Wishbone) never doubles it. The once-per-game spend is the shared block's.
        if (!armGratitude(s)) return state;
      } else if (power.kind === 'pocketMagic') {
        // Merrin: a random Shop spell (up to the current tier) to hand. No-op (no charge) if none exist or the
        // hand is full. Untargeted; the 1-Gold cost is spent by the shared block.
        // ANCIENTS × Merrin (no-ops unless picked): FORTUNE's free, twice-a-turn shape rides the override's `cost` /
        // `usesPerTurn` (the gate above and the shared spend below). GENESIS replaces the random spell with a Discover
        // of a Shop spell (one per fire). WAR stamps the spells it made to cast twice.
        const pool = runSpells(s).filter((c) => c.tier <= s.tier);
        if (pool.length === 0 || s.hand.length >= handCap(s)) return state;
        if (ancientPocketMagicDiscovers(s)) {
          for (let r = 0; r < reps; r++) queueDiscover(s, { kind: 'spell' });
        } else {
          const heldUids = new Set(s.hand.map((c) => c.uid));
          conjureToHand(s, pool, reps); // Wishbone: two spells (conjureToHand is hand-cap safe)
          ancientAfterPocketMagic(s, s.hand.filter((c) => !heldUids.has(c.uid)));
        }
      } else if (power.kind === 'dice') {
        // Gambler: locked until `heroDiceLockUntil`. Roll 1–6 (seeded), gain that Gold, then lock the power for
        // that many turns — a big roll pays more but costs more downtime. No charge while locked.
        if (s.wave < (s.heroDiceLockUntil ?? 0)) return state;
        const rng = makeRng(s.rngCursor);
        const roll = 1 + rng.int(6);
        // ANCIENT OF FORTUNE × Gambler: "Roll 2 dice. Gain both, and lock for the lower one." (no second draw otherwise)
        const roll2 = ancientDiceRollsTwo(s) ? 1 + rng.int(6) : undefined;
        s.rngCursor = rng.state();
        // ANCIENT PASS 2 (owner 2026-11-16): "it locks for the average of the 2 die", rounded up.
        const lock = roll2 === undefined ? roll : Math.ceil((roll + roll2) / 2);
        gainGold(s, roll + (roll2 ?? 0));
        s.heroDiceLockUntil = s.wave + lock;
        // Display-only: the panel keeps showing the rolled face for the rest of THIS turn (owner ruling
        // 2026-08-16) rather than snapping back the instant the tumble settles. Expired by wave comparison.
        s.heroDiceRoll = lock; // the face shown is the lock (two dice: their average, rounded up)
        s.heroDiceRollWave = s.wave;
        // ANCIENTS × Gambler (a no-op unless picked): War's +3/+3 per pip, Genesis' Gamble on the same roll, Bonds' Discover.
        ancientAfterDice(s, roll2 === undefined ? [roll] : [roll, roll2]);
      } else if (power.kind === 'copyMachine') {
        // Xerox: SUMMON a plain copy of a friendly board minion directly beside it (owner ruling 2026-08-14 —
        // a board summon, not a hand grant, so it needs a free board slot). No-op (no charge) on a missing
        // target or a full board. Once per game (the shared block sets heroPowerSpent).
        if (!card || !canCopy(card.cardId) || s.board.length >= CONFIG.boardMax) return state;
        // An EXACT copy (owner ruling 2026-08-15): every per-instance field rides along — current stats, the
        // buff breakdown, granted keywords, golden, accrued counters (summonBonus / attachments / copiedEcho).
        // A full instance spread is the only faithful way to say "exact"; rebuilding from the CardDef would
        // hand back a base-stat body and silently drop everything the minion had earned.
        const copy = exactBoardCopy(s, card);
        s.board.splice(s.board.findIndex((c) => c.uid === card.uid) + 1, 0, copy);
        // ANCIENT OF BONDS (a no-op unless picked): the copy and the original are bound from here on.
        ancientOnCopyMachine(s, card, copy);
        // Wishbone: a second copy, each needing its OWN free slot — a full board simply stops the extras
        // rather than overfilling (the same rule the first copy is gated on above).
        for (let r = 1; r < reps && s.board.length < CONFIG.boardMax; r++) {
          const extra = exactBoardCopy(s, card);
          s.board.splice(s.board.findIndex((c) => c.uid === card.uid) + 1, 0, extra);
        }
      } else if (power.kind === 'roundedSpellbook') {
        // Hunch: a copy of the LAST spell you cast — run-lifetime (`lastSpellCastId`), so it carries across
        // turns. Cost shrinks 1 per turn since the last use (charged here, not the shared block; using it
        // re-bases the countdown). No-op (no charge) with no spell cast yet or a full hand.
        const spellId = s.lastSpellCastId;
        const def = spellId ? CARD_INDEX[spellId] : undefined;
        if (!def?.spell || s.hand.length >= handCap(s)) return state;
        const bookCost = heroPowerCostOf(power, s, heroUses);
        if (s.embers < bookCost) return state; // can't afford → no charge spent
        spendGold(s, bookCost);
        s.hunchResetWave = s.wave;
        const heldUids = new Set(s.hand.map((c) => c.uid));
        conjureToHand(s, [def], reps); // Wishbone: two copies
        // ANCIENTS x Hunch (a no-op unless picked): Fortune's +1 max Gold, Time's "the copy casts twice".
        ancientOnSpellbook(s, s.hand.filter((c) => !heldUids.has(c.uid) && c.cardId === def.id));
      } else if (power.kind === 'clearance') {
        // Frantic Frank: refresh the Shop (free — the 1-Gold power cost is the shared block's) and mark this
        // turn so its minions cost 2 Gold (read in the buy case). Once per turn via heroReady.
        // ANCIENT OF TIME makes Clearance passive (its first-buys price lives in `offerBuyPrice`) — never activatable.
        if (ancientClearancePassive(s)) return state;
        // ANCIENT OF GENESIS narrows this refresh to your most common type (a no-op wrapper otherwise).
        ancientClearanceRefresh(s, () => {
          refreshTavern(s);
          applyShopRefreshed(s);
        });
        // The 2-Gold price belongs to THIS SHOP, not the turn (owner clarification 2026-08-16): refresh again
        // normally, or roll into the next turn, and minions are back to full price. Stamping the price onto
        // the offers themselves is what makes that true by construction — any later roll builds new offers
        // with no stamp, so there is no flag to expire and no way for the discount to leak.
        for (const o of s.shop) {
          const d = CARD_INDEX[o.cardId];
          if (d && !d.spell && !d.ruby) { o.cost = 2; ancientMarkClearanceOffer(s, o); } // + Death's free first buy
        }
        // ANCIENT OF DEATH: Clearance also destroys your left-most minion (after the refresh, so a Shop-touching Echo
        // lands on the new Clearance offers).
        ancientAfterClearance(s);
      } else if (power.kind === 'archive') {
        // Quillen: archive a chosen minion — FRIENDLY (board) or SHOP (owner ruling 2026-08-14). It leaves
        // play and its TYPE is recorded. Once per turn (heroReady). On the 3rd archived minion, immediately
        // Discover one random minion per recorded type (so 2 Dragons + a Demon → 2 Dragons + a Demon), then reset.
        if (power.passive) return state;
        const shopIdx = s.shop.findIndex((o) => o.uid === action.uid);
        const src = card ?? (shopIdx >= 0 ? s.shop[shopIdx]! : undefined);
        if (!src) return state; // must target a friendly board minion or a Shop offer
        const def = CARD_INDEX[src.cardId];
        if (!def || def.spell || def.ruby) return state; // minions only
        if (!card && s.shop[shopIdx]!.starform) return state; // the Starform leaves only by consume / collapse / dismiss (rule 5)
        returnToPool(s, def.id); // the archived body goes back to the shared pool, like an un-bought reroll
        if (card) s.board = s.board.filter((c) => c.uid !== card.uid);
        else s.shop.splice(shopIdx, 1);
        const t = (def.tribe && def.tribe !== 'neutral') ? def.tribe : (def.tribe2 ?? def.tribe);
        // Wishbone: the archived minion's TYPE is recorded `reps` times (owner ruling — "2 counts added of the
        // targeted minion type"). The bucket below drains exactly 3 and leaves the remainder in place, so an
        // overflow count carries toward the NEXT bucket rather than being discarded.
        const banked = (s.archivedTribes ??= []);
        for (let r = 0; r < reps; r++) banked.push(t as Tribe);
        ancientOnArchive(s); // ANCIENT OF FORTUNE × Quillen: +1 max Gold per Archive
        payArchiveIfFull(s); // a full Archive pays out (Genesis: it fills at 2)
      } else if (power.kind === 'investment') {
        // Bram: bank 1 Gold a turn; the 4th invested pays out a random GILDED minion (up to your Shop tier,
        // owner ruling 2026-08-16) and resets the bank. Untargeted; the 1-Gold cost is spent by the shared
        // block. A full hand blocks the payout, so the bank is only advanced when it can actually pay.
        // ANCIENTS × Braum (owner pairings 2026-10-06; no-ops unless the run has them): DEATH makes Investment passive
        // (its half is the death count), TIME replaces it with a once-per-game Discover, GENESIS makes the payout a
        // Discover of your current tier. FORTUNE's free Investment rides the power's `cost` (the shared block).
        if (ancientInvestmentPassive(s)) return state;
        if (ancientInvestmentTime(s)) {
          if (!ancientRunInvestmentTime(s)) return state; // full hand / nothing to Discover → no charge
        } else {
          const invested = (s.bramInvested ?? 0) + reps; // Wishbone: two counts banked per use
          if (invested >= 4) {
            if (s.hand.length >= handCap(s)) return state; // no room for the payout → no charge, bank untouched
            const pool = poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier <= s.tier);
            if (pool.length === 0) return state;
            if (ancientInvestmentDiscovers(s)) {
              if (!ancientRunInvestmentGenesis(s)) return state; // nothing at the current tier → no charge
            } else {
              const rng = makeRng(s.rngCursor);
              const pick = pool[rng.int(pool.length)]!;
              s.rngCursor = rng.state();
              conjureToHand(s, [pick], 1);
              const granted = s.hand[s.hand.length - 1];
              if (granted) gildMinion(granted, s); // the payout arrives already Gilded, like a golden Discover
            }
            s.bramInvested = 0;
          } else {
            s.bramInvested = invested;
          }
        }
      } else if (power.kind === 'buyout') {
        // Harlan: take the WHOLE Shop, then reroll it. The price falls 1 a turn and re-bases on use, so it is
        // charged here rather than by the shared block (the dragonTamer/roundedSpellbook pattern).
        const price = heroPowerCostOf(power, s, heroUses);
        if (s.embers < price) return state; // can't afford → no charge spent
        spendGold(s, price);
        s.harlanResetWave = s.wave;
        // Owner ruling 2026-08-16: take what fits and DROP the rest — the hand cap is not raised for this.
        // Dropped offers go back to the shared pool, exactly as an un-bought reroll would return them.
        // Wishbone: take the FRESHLY ROLLED shop too (owner ruling — "2 consecutive shops"), then roll again
        // so the player is still left with a row. Same take-what-fits rule each sweep (a Layaway-kept held offer survives the roll).
        const boughtOut: BoardCard[] = [];
        for (let r = 0; r < Math.max(1, reps); r++) {
          for (const offer of s.shop) {
            if (!CARD_INDEX[offer.cardId] || offer.starform) continue; // the Starform is never bought into hand (rule 5) — it stays
            if (s.hand.length >= handCap(s)) { returnToPool(s, offer.cardId); continue; }
            const body = takeOfferToHand(s, offer);
            if (body) boughtOut.push(body);
          }
          s.shop = s.shop.filter((o) => o.starform);
          ancientBuyoutRefresh(s, () => { refreshTavern(s); applyShopRefreshed(s); }); // ANCIENT OF BONDS × Harlan: your most common type
        }
        ancientAfterBuyout(s, boughtOut); // ANCIENTS × Harlan: War's grant, Genesis' copy, Death's price starts over
      } else if (power.kind === 'allIn') {
        // Rascal: 1 Gold + 2 per turn since the last use, then re-base. Twice a game (`maxUses`), still once
        // per turn through `heroReady`. Untargeted and free, so the shared block only spends the charge.
        // ANCIENT OF TIME × Rascal: All In turns passive (its work is the Start-of-Turn Gold), never activatable.
        if (ancientAllInPassive(s)) return state;
        const allInPaid = allInPayoutOf(s) * reps;
        gainGold(s, allInPaid);
        s.rascalResetWave = s.wave;
        // ANCIENTS × Rascal (a no-op unless picked): Death's Avenge Gold is spent, War's +2/+1 per Gold, Genesis' Discovers.
        ancientAfterAllIn(s, allInPaid);
      } else if (power.kind === 'soulbind') {
        // Sable: bind the OUTERMOST minions for this turn — a stat gain on one is gained by the other, in
        // full, one hop only. Needs two distinct bodies, so a board of 0 or 1 is a no-op (no charge spent).
        if (s.board.length < 2) return state;
        s.sableBond = { a: s.board[0]!.uid, b: s.board[s.board.length - 1]!.uid, wave: s.wave };
        stampSableBond(s); // take effect immediately — a buff later in THIS dispatch should already mirror
      } else if (power.kind === 'commission') {
        // Cassen: pick one of the offered commissions; it matures `delay` turns later. Free and untargeted.
        // Only one runs at a time — a second click while one is in flight is a no-op (no charge spent), and
        // the UI hides the arm state for the same reason.
        // Cassen × Ancient of Time (ancient pass 1): a second slot opens while the first is running.
        if (s.commission && !ancientCommissionSecond(s).open) return state;
        const pick = action.commission as CommissionKind | undefined;
        if (!pick || !commissionOffer(s).includes(pick)) return state; // must be one of the OFFERED three
        const started = { kind: pick, dueWave: s.wave + commissionDelayOf(s, pick) };
        if (s.commission) ancientStartSecondCommission(s, started);
        else s.commission = started;
        s.lastCommission = pick; // the one started LAST is never offered next ("cannot repeat the same commission in a row")
      } else if (power.kind === 'firstOrLast') {
        // Flash: arm which end of next combat's kills to claim. The 1-Gold cost is spent by the shared block.
        // Re-arming before the fight simply replaces the choice — it is a mark, not a stacking charge.
        const pick = action.flashPick;
        if (pick !== 'first' && pick !== 'last') return state; // must carry a choice
        s.flashPick = pick;
      } else if (power.kind === 'devour') {
        // Devourer: eat a friendly BOARD minion and hand its stats to a random OTHER friendly. Needs a real
        // second body to receive them, so a board of one is a no-op (no charge, nothing eaten) — otherwise the
        // power would silently delete a minion for 1 Gold.
        if (!card) return state;
        const others = s.board.filter((c) => c.uid !== card.uid);
        if (others.length === 0) return state;
        const rng = makeRng(s.rngCursor);
        const eater = others[rng.int(others.length)]!;
        s.rngCursor = rng.state();
        // Its CURRENT stats, buffs included — you are eating the body you built, not its printed line.
        addBuff(eater, 'Devour', card.attack, card.health);
        returnToPool(s, card.cardId); // the eaten body goes back, exactly as a sell would return it
        s.board = s.board.filter((c) => c.uid !== card.uid);
      } else if (power.kind === 'memory') {
        // Membrance: restock the Shop with PLAIN copies of the last opponent's board — the Rune of the Muster
        // shape, pointed at `lastCombat.initial.enemy` instead of your own board. Plain: no buffs, never
        // golden, so you buy the shell of what beat you rather than the statted body.
        const foe = (s.lastCombat?.initial.enemy ?? []).filter((m) => canCopy(m.cardId));
        const ids = foe.map((m) => m.cardId).filter((id) => { const d = CARD_INDEX[id]; return d && !d.spell && !d.ruby; });
        if (ids.length === 0) return state; // no fight yet (turn 1) → no charge spent
        withStarformPinned(s, () => { // the Starform keeps its slot through a Membrance restock (rule 3)
          for (const offer of s.shop) returnToPool(s, offer.cardId);
          s.shop = ids.map((cardId) => ({ uid: `s${s.uidSeq++}`, cardId }));
          // Only the foe's minions: the Shop spell slot empties too (owner 2026-12-06, R-MEMBRANCE-NO-SPELL-01: "it
          // shouldnt have a spell, just the 7 minions"). Spells are not pooled, so nothing returns to the pool.
          s.spell = null;
          ancientOnMemoryOffers(s, s.shop, foe); // ANCIENTS × Membrance: Rise / 2 Gold / exact copies at 6 Gold (a no-op otherwise)
          stampNewShopOffers(s, s.shop, { onRefresh: true, cia: true }); // plain bodies, but shop offers all the same
        });
        applyShopRefreshed(s);
        ancientOnEffectRefresh(s); // "Refresh the Shop with ...": a Refresh for the meter + the Refresh pairings (R-ANCSYS-03)
      } else if (power.kind === 'mimic') {
        // ANCIENT OF GENESIS × Mimic: Mimicry is pressed (once per turn) and offers 4 powers; the pick is wielded for
        // the rest of the turn, as a native pick is. Natively Mimicry is passive and never activatable.
        const options = ancientMimicManual(s);
        if (options <= 0 || s.powerOffer) return state;
        mintPowerOffer(s, 'mimic', options);
        if (!s.powerOffer) return state; // an empty pool opens nothing, and spends nothing
      } else if (power.kind === 'soulkeeper') {
        // Underdweller: Discover among the minions that died last combat — BOTH sides (owner ruling
        // 2026-08-16). Untargeted; the 2-Gold cost is spent by the shared block. No-op (no charge, no Gold) when
        // nothing died or the hand is full, so a dead turn never eats the once-per-turn charge.
        const dead = diedLastCombat(s);
        if (dead.length === 0 || s.hand.length >= handCap(s)) return state;
        const rng = makeRng(s.rngCursor);
        // One entry per death, so a minion that died twice is twice as likely. The options stay DISTINCT: once a
        // minion is drawn, every other entry of it leaves the pool.
        let pool = [...dead];
        const picks: string[] = [];
        while (picks.length < discoverOptionCount(s) && pool.length > 0) { // Second Opinion
          const id = pool[rng.int(pool.length)]!;
          picks.push(id);
          pool = pool.filter((x) => x !== id);
        }
        s.rngCursor = rng.state();
        s.discover = picks;
        ancientMarkSoulkeeperDiscover(s); // ANCIENTS × Underdweller: this pick is a Soulkeeper minion
        // Wishbone: a second Discover, QUEUED behind the open one so the player resolves them in turn rather
        // than the second silently overwriting the first.
        for (let r = 1; r < reps; r++) queueDiscover(s, { kind: 'pool', ids: dead, ancientTag: 'soulkeeper' }); // the same dead, never the whole Shop pool (R-SOULKEEPER-REPEAT-01)
      } else if (power.kind === 'empowerment') {
        // Albus: a SHOP minion becomes a Discover from the tier above it. The tier step follows the random
        // ceiling (`randomTierCeiling`, R-RANDOM-TIER7-01), so on a Tier-6 offer it re-rolls within Tier 6 unless
        // your Shop stands at Tier 7. Targeted at a Shop offer only (not a board minion).
        // ANCIENT OF TIME × Albus: Empowerment is passive (its Start of Turn Discover) — never activatable.
        if (ancientEmpowerPassive(s)) return state;
        const shopIdx = s.shop.findIndex((o) => o.uid === action.uid);
        if (shopIdx < 0) return state;
        const def = CARD_INDEX[s.shop[shopIdx]!.cardId];
        if (!def || def.spell || def.ruby) return state; // minions only
        if (s.shop[shopIdx]!.starform) return state; // a Discover never replaces the Starform — it stays put (rule 5)
        // Wishbone: the power happening TWICE steps the tier twice (tier + 2) rather than opening a second
        // Discover — the pick REPLACES the targeted offer, so a second one would have no offer to land on.
        const tgt = Math.min(def.tier + reps, randomTierCeiling(s));
        const pool = poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier === tgt);
        if (pool.length === 0) return state;
        const rng = makeRng(s.rngCursor);
        const opts = [...pool];
        const picks: string[] = [];
        while (picks.length < discoverOptionCount(s) && opts.length > 0) picks.push(opts.splice(rng.int(opts.length), 1)[0]!.id); // Second Opinion
        s.rngCursor = rng.state();
        // The pick REPLACES the targeted offer rather than landing in hand — see `discoverIntoShopUid`.
        s.discoverIntoShopUid = s.shop[shopIdx]!.uid;
        s.discover = picks;
      } else if (power.kind === 'vanguard' && !power.passive) {
        // ANCIENTS × Emerald Warden (War / Genesis / Bonds): from Shop tier 6 Vanguard is also a button (the pairing's
        // shape, stamped by `ancientSyncVanguard`). A press that can do nothing is refused: no charge, no Gold. The
        // Gold and the turn's charge are the shared block's.
        if (!ancientVanguardActivate(s, reps)) return state;
      } else if (
        power.kind === 'spellAmplify' || power.kind === 'quest' || power.kind === 'collision' || power.kind === 'sellGold'
        || power.kind === 'contraband' || power.kind === 'companyRate' || power.kind === 'unitedFront'
        || power.kind === 'chaos' || power.kind === 'cheapMinions' || power.kind === 'discoLock'
        || power.kind === 'questChronos' || power.kind === 'lesserQuest' || power.kind === 'runeforge'
        || power.kind === 'pathfinder' || power.kind === 'epicRuneforge' || power.kind === 'recurringGoldcrafter'
        || power.kind === 'vanguard' || power.kind === 'luckySeat' || power.kind === 'exhibition'
        || power.kind === 'startingReflector' || power.kind === 'magicHat' || power.kind === 'tagalong' || power.kind === 'feedCore'
        // `heroQuest` (Fi / Coran) joined this list on 2026-08-28 with the quest archive. It was always a
        // start-of-run passive and always belonged here; the omission was masked because both heroes opened
        // the run holding a quest modal, and `modalOpen` refused the click before it could reach this chain.
        // With the offer archived that shield is gone, and without this line a `heroPower` action would fall
        // through to the FORTIFY else-branch — an archived power handing out a free buff (the smell already
        // documented in heroPowerFamilies.ts). A passive power does nothing when clicked, archived or not.
        || power.kind === 'heroQuest'
      ) {
        // Passive powers have no activation — the work happens elsewhere (spell math, the buy/sell case,
        // settleCombat, the turn-advance quest/discover/Goldcrafter hooks). Nothing to do on a power click.
        return state;
      } else if (power.kind === 'rubyWealth') {
        // Fibbsy: 1 Gold → 2 Rubies. Untargeted; the Gold cost + the per-turn charge are handled by the shared
        // block below. `mintRubies` runs the full onGetRuby / onGainCard rounds, so a board that reacts to
        // Rubies (Runefire, Gem Sage) fires exactly as it would for a shop-bought Ruby.
        const got = ancientRubyWealthGets(s); // ANCIENT OF GENESIS × Fibbsy: 1 Special Ruby and 1 Ruby
        if (got.special > 0) mintRandomRubies(s, got.special);
        mintRubies(s, got.plain);
      } else if (power.kind === 'gainMaxMana') {
        // Nadja: +1 max Gold permanently, ABOVE the cap and PERSISTENT. Routes through `maxGoldBonus` (the
        // Shop-License channel that stacks on top of the natural curve) — NOT `s.maxEmbers`. The old
        // `s.maxEmbers += reps` looked uncapped while she powered every turn, but the natural-growth line
        // (`Math.max(maxEmbers, min(cap, maxEmbers+1))`) can never push maxEmbers past the cap — so reaching 10
        // early just pre-spent the natural growth she'd have gotten anyway, and her lead evaporated the moment
        // she stopped (owner report 2026-07-22: powered turns 1–4 → stuck at 10, a normal player catches up).
        // `maxGoldBonus` sits above the base 10 that maxEmbers still climbs to on its own, so powering turns 1–4
        // reads 11/12/13/14 across turns 5–8 — the lead persists. Untargeted; falls through to the shared spend.
        // ANCIENTS × Nadja (no-ops unless picked): DEATH and TIME make Goldspring passive (the pairing's `power`
        // override; its work is the Avenge / the End-of-Turn entry), so it is never activatable. FORTUNE's 2 Gold and
        // twice-a-turn ride the override's `cost` / `usesPerTurn` (the gate above and the shared spend below).
        if (power.passive) return state;
        s.maxGoldBonus = (s.maxGoldBonus ?? 0) + reps;
        ancientAfterGoldspring(s, reps); // GENESIS: each fire also gets a random minion
      } else if (power.kind === 'preparation') {
        // Aster the Guide (tutorial-only): +1/+1 to a friendly board minion. Recharges every OTHER turn — the
        // `preparationLockUntil` wave is the REAL gate here, mirroring Gambler's Dice lock: `heroReady` resets
        // on every wave advance and would otherwise re-arm the power next turn, so without this check it would
        // be usable every turn. No-op (no charge, no lock set) on a still-locked power or a missing target, so
        // a whiffed activation costs nothing (matching grantWard / fortify above).
        if (s.wave < (s.preparationLockUntil ?? 0)) return state;
        if (!card) return state;
        addBuff(card, 'Preparation', 1, 1);
        s.preparationLockUntil = s.wave + PREPARATION_LOCK_TURNS;
      } else if (power.kind === 'gildcrafter') {
        // Gildmaster (active): complete a triple - grant a THIRD copy of a minion you already hold exactly 2
        // non-golden copies of (board + hand); `checkTriples` below merges the three into the golden. No valid
        // pair -> no-op (no charge/spend), like Preparation above.
        // ANCIENT OF TIME × Gildmaster: Gildcrafter turns passive (its work is the Start-of-Turn gild), never activatable.
        if (power.passive) return state;
        const counts = new Map<string, number>();
        for (const c of [...s.board, ...s.hand]) {
          if (c.golden) continue;
          const gd = CARD_INDEX[c.cardId];
          if (!gd || gd.spell || gd.ruby || gd.noTriple || !canBeGilded(gd)) continue;
          counts.set(c.cardId, (counts.get(c.cardId) ?? 0) + 1);
        }
        let pick: string | undefined; let pickTier = -1;
        for (const [cid, n] of counts) {
          if (n !== 2) continue;
          const tier = CARD_INDEX[cid]?.tier ?? 0;
          if (tier > pickTier) { pickTier = tier; pick = cid; }
        }
        if (!pick) return state; // no pair to complete -> activation is a no-op
        const gdef = CARD_INDEX[pick]!;
        s.hand.push({ uid: `b${s.uidSeq++}`, cardId: pick, tribe: gdef.tribe, attack: gdef.attack, health: gdef.health, keywords: [...gdef.keywords], golden: false });
      } else {
        // Warden's Fortify: +Tier/+Tier (scales with Tavern Tier). Targets "a minion" — a
        // warband minion directly, or a tavern offer (the buff bakes in when it's bought).
        const amt = s.tier * reps;
        if (card) addBuff(card, 'Fortify', amt, amt); // raises Attack → the reduce() boundary fires Hunter's onGainAttack
        else {
          const offer = s.shop.find((c) => c.uid === action.uid);
          if (!offer) return state;
          addOfferBuff(offer, 'Fortify', amt, amt);
        }
      }

      if (stackUse) ancientSpendClearanceStack(s); // WAR: the extra use takes a stack (the turn's charge is already spent)
      else if (chargeUse) ancientSpendCopyCharge(s); // GENESIS × Xerox: the extra use takes the banked charge
      else if (swapChargeUse) ancientSpendSwapCharge(s); // WAR × Darah: the extra Swap takes a banked charge
      else if (pocketUse) spendPocketCharge(s); // MERRIN: the extra use takes a banked charge
      else if (power.usesPerTurn) {
        // Fibbsy: count this turn's use; heroReady stays TRUE until the last charge is spent, so the button is
        // still armed for the second press. On the final use it flips false, which is how every "used" UI cue
        // (dimmed art, "used" line) reads the power as spent for the turn.
        s.heroUsesThisTurn = (s.heroUsesThisTurn ?? 0) + 1;
        if (s.heroUsesThisTurn >= power.usesPerTurn) s.heroReady = false;
      } else if (power.oncePerGame) { if (slot === 1) s.heroPowerSpent2 = true; else s.heroPowerSpent = true; }
      else if (slot === 1) s.heroReady2 = false;
      else s.heroReady = false;
      if (power.maxUses) { if (slot === 1) s.heroPowerUses2 = heroUses + 1; else s.heroPowerUses = heroUses + 1; } // whole-game activation budget (Gildmaster: 3)
      ancientNotePowerUse(s, slot); // ANCIENTS: the turn this power was used (a pick later this turn counts it)
      if (power.cost) spendGold(s, Math.min(s.embers, power.cost)); // gold spent → Acid / Banksly meter
      // A power that summons or generates a minion (Myra's Battlecry replay → an Alleycat's Stray,
      // Dusk's End-of-Turn replay) can complete a triple — check now, like buy / play / discover do.
      checkTriples(s);
      return s;
    }

    case 'pickPower': {
      // Hero-power Discover (Mimic every turn / Void turn 4): adopt the picked hero's power. 0-cost and
      // mandatory — the offer blocks every other action, exactly like the quest shop it is modelled on.
      const offer = s.powerOffer;
      if (!offer) return state;
      // ROSSLER's turn-4 Choose One: the option is a FACE of his own power, which stays in its slot (nothing is adopted,
      // released or re-latched). The pick is permanent (R-HERO-ROSSLER-01).
      if (offer.slot === 'rossler') {
        const face = rosslerFaceOf(offer.heroIds[action.index]);
        if (!face || s.rosslerFace) return state;
        s.powerOffer = undefined;
        s.rosslerFace = face;
        openNextStartOfTurnModal(s);
        return s;
      }
      const heroId = offer.heroIds[action.index];
      if (heroId == null || !getHero(heroId)) return state;
      s.powerOffer = undefined;
      // A NEW power in slot 0 REPLACES the hero's own (owner ruling 2026-10-26, R-HERO-GRANT-RELEASE-01): the rune
      // or quest that power granted leaves the slot, and a granted rune stops working. Void's second pick adds a
      // power beside slot 0 and replaces nothing.
      if (offer.slot !== 'void2' && wieldedPowerId(s, 0) === s.heroId) releaseHeroGrant(s);
      if (offer.slot === 'shifter') {
        // POWER SHIFTER (T5 spell): replace the power the run is wielding, for the rest of the run.
        // On VOID that means slot 0 in place — collapsing his pair to one would delete a power the shifter
        // never claimed to touch.
        const outgoing = s.voidPowerIds?.[0] ?? s.adoptedPowerId ?? s.mimicPowerId ?? s.heroId;
        if (s.voidPowerIds?.length) s.voidPowerIds = [heroId, ...s.voidPowerIds.slice(1)];
        else s.adoptedPowerId = heroId;
        swapPowerLatch(s, 0, outgoing, heroId); // a new power arrives ready, whatever the old one had spent
        seedAdoptedPower(s, heroId);
      } else if (offer.slot === 'mimic') {
        const outgoing = s.adoptedPowerId ?? s.mimicPowerId ?? s.heroId;
        s.adoptedPowerId = heroId;
        // A fresh disguise is a fresh charge: the adopted power arms now even when the previous one was
        // spent this same turn (each turn's power is its own), and it carries ITS OWN once-per-game latch,
        // never the one the previous disguise left behind (R-HERO-POWER-FRESH-01).
        swapPowerLatch(s, 0, outgoing, heroId);
        seedAdoptedPower(s, heroId);
      } else if (offer.slot === 'void1') {
        s.voidPowerIds = [heroId];
        swapPowerLatch(s, 0, s.heroId, heroId);
        seedAdoptedPower(s, heroId);
        // Chain straight into the second pick — the two are one turn-4 ceremony. The pool re-derives with the
        // first pick excluded, so the same power can never be held twice.
        mintPowerOffer(s, 'void2');
      } else {
        (s.voidPowerIds ??= []).push(heroId);
        swapPowerLatch(s, 1, undefined, heroId);
        seedAdoptedPower(s, heroId);
      }
      // ANCIENTS: the new slot-0 power's pairing arrives in full (cost, uses, passive, starting stamps), before the
      // triple check below reads its Gild threshold (R-ANCSYS-01).
      ancientSyncPower(s);
      // An adopted power can GRANT cards (Yirin's Reflector, Chaos' token) and can change the Gild threshold
      // itself (Midas' Touch: 3 → 2), so copies already held may combine the moment it lands — check like buy /
      // play / discover do (owner report 2026-09-10: a held pair sat uncombined after adopting Midas). Before
      // the modal chain, so a freed hand slot is there for a queued Discover / forge.
      checkTriples(s);
      openNextStartOfTurnModal(s); // a quest turn / forge can be queued behind the ceremony
      return s;
    }

    case 'discover': {
      if (!s.discover) return state;
      // ANCIENT OF GENESIS × Kindness: "Great Presence lets you pick 2 Gifts." The rest of that offer, read before the pick.
      const pickAgain = ancientDiscoverPicksAgain(s, action.index);
      if (!takeDiscoverPick(s, action.index)) return state;
      s.discoverLockTier = undefined; // consumed — the next queued Discover sets its own (or none)
      s.discoverLockGold = undefined;
      s.discoverLockWave = undefined;
      s.discoverBorrowed = undefined;
      s.discoverGolden = undefined;
      s.discoverSetStats = undefined;
      s.discoverKeywords = undefined;
      s.discoverExtraCasts = undefined;
      s.discoverIntoShopUid = undefined;
      s.discoverDuos = undefined;
      // Open the next queued Discover (golden / Drakko-doubled Brian, Yazzus-multiplied Help Wanted /
      // Sprout); only clear the offer once the queue is empty. A spec whose pool is empty opens nothing
      // (offerDiscover/offerSpellDiscover leave `discover` unset) — keep draining the rest so the queue
      // never strands behind a closed Discover.
      s.discover = undefined;
      if (pickAgain) ancientReopenDiscover(s, pickAgain); // KINDNESS × GENESIS: the same offer, minus the Gift just taken
      while (!s.discover && s.discoverQueue && s.discoverQueue.length > 0) {
        openDiscover(s, s.discoverQueue.shift()!);
      }
      checkTriples(s); // the discovered copy might itself complete a triple
      openNextStartOfTurnModal(s); // if this Discover was the last thing blocking a queued start-of-turn modal, open it
      return s;
    }

    case 'faceOmen': {
      endRecruitTurn(s);
      // QUEST (minion keyword): a Quest that End of Turn filled EVOLVES now, before the fight is prepared, so the
      // new form fights. Its other rewards wait for the next Shop.
      settleMinionQuests(s, { shop: false, tripleReward: grantGoldenDiscover });
      // Resolve combat now (deterministic) but don't apply the outcome yet —
      // the UI replays the event log, then dispatches `resolveCombat`.
      // Serve a strength-matched real board from the opponent pool when one exists (getting off the
      // procedural omen blobs); otherwise fall back to the procedural threat. `nextOpponent` (which the
      // recruit-phase opponent frame previewed) makes the pick; the fallback gets its own fresh rng, so an
      // empty / no-match pool stays byte-identical to before the pool seam existed.
      // OPPONENT PINNING: if this wave's board was already decided (a restored / replayed run carries it in
      // `servedBoards`), serve THAT exact board — so the fight reproduces even if the shared pool has since
      // changed. Otherwise pick fresh (deterministic from seed+wave GIVEN the pool) and record the choice.
      // `null` = the procedural threat was used; key presence marks the wave as decided. No behavior change on a
      // normal forward turn (the key is absent → picks + records exactly as before).
      const pinned = s.servedBoards ? Object.prototype.hasOwnProperty.call(s.servedBoards, s.wave) : false;
      const served = pinned ? (s.servedBoards![s.wave] ?? null) : nextOpponent(s);
      if (!pinned) s.servedBoards = { ...(s.servedBoards ?? {}), [s.wave]: served };
      const prep = preparePlayerCombatSide(s);
      // BALANCE BOT (B1, 2026-09-15): a DEFERRED fight. The turn has ended and the side is fully prepared (banks
      // spent, End of Turn fired once), but the opponent is another live seat whose side is being prepared the
      // same way — so no fight is resolved here. The self-play lobby runs ONE `simulate()` per pair and lands its
      // result on both runs through `resolveCombat { fight }`. Until then the run sits in `combat` with the
      // prepared side parked on `pendingCombatSide`; `settleCombat` / a bare `resolveCombat` refuse it.
      if (action.deferFight) {
        // VERSUS: the side reports the run's pools (the resolver honours Mend's Armor from them, R-VERSUS-HEALTH-01).
        if (s.mode === 'versus') prep.vitals = { resolve: s.resolve, armor: s.armor };
        s.pendingCombatSide = prep;
        s.combatSettled = false;
        s.phase = 'combat';
        return s;
      }
      const { board: player, state: playerState, config } = prep;
      // The procedural threat board for this wave — the always-fightable fallback (built from current
      // cards, so it can never throw). `enemyTier` (loss-damage scaling) is the served board's tavern tier,
      // or the player's own tier as the foe's stand-in for the procedural board.
      const proceduralEnemy = (): { enemy: BoardMinion[]; tier: number } => ({
        enemy: buildEnemyBoard(s.threat, s.wave, makeRng(mixSeed(s.seed, s.wave, TAG.ENEMY))),
        tier: s.tier,
      });
      const resolveCombatVs = (enemy: BoardMinion[], enemyState: CombatSideState): CombatResult => {
        // Marked Target is no longer applied here: it rides `questMods.markFoeRightmostTaunt` and `simulate` gives
        // the holder's FOE's right-most minion Taunt as a Start of Combat step (core `bankedOpeners.ts`), for the
        // real fight and every odds sim alike — and for a served board that holds it, against you.
        // SCENE BUILDER DUOS (DEV, R-SB-DUOS-03): the real tag-team fight. My board and the placeholder teammate's are one
        // team (one fights, the other waits as the reserve), against the served foe with the teammate run's foe as ITS
        // reserve. One `simulate()`, exactly as `resolveVersusDuosRound` builds it; the run keeps ITS OWN board's view
        // (`duosMemberView`), and the rig lands the teammate's view on their run from the same result.
        const sd = s.sandbox === true && s.duos && action.sandboxDuos ? action.sandboxDuos : null;
        let combat: CombatResult;
        let teamOdds: NonNullable<CombatResult['oddsInput']> | null = null;
        if (sd) {
          const mine = { board: player, state: playerState };
          const mate = { board: structuredClone(sd.mate.board), state: structuredClone(sd.mate.state) };
          const mateLeads = mate.board.length > 0 && (sd.first === 'mate' || mine.board.length === 0);
          const lead = mateLeads ? mate : mine;
          const waiting = mateLeads ? mine : mate;
          const foeMate = sd.foeMate ? { board: opponentBoard(sd.foeMate), state: enemySideFrom(sd.foeMate, s.tier) } : null;
          const teamConfig: CombatConfig = { ...config, reserve: { player: waiting, ...(foeMate ? { enemy: foeMate } : {}) } };
          const team = simulate(lead.board, enemy, makeRng(mixSeed(s.seed, s.wave, TAG.COMBAT)), CARD_INDEX, lead.state, enemyState, teamConfig);
          combat = duosMemberView(team, mateLeads ? 1 : 0);
          // The TEAM fight's odds (R-ODDS-ALL-MODES-01): the same lead, reserves and foes, re-run on the odds seeds. The
          // outcome and the damage are the team's, which is exactly what this member's view shows.
          teamOdds = { player: lead.board, enemy, playerState: lead.state, enemyState, config: teamConfig };
        } else {
          combat = simulate(player, enemy, makeRng(mixSeed(s.seed, s.wave, TAG.COMBAT)), CARD_INDEX, playerState, enemyState, config);
        }
        // PRACTICE BOTS bite harder (owner ask 2026-08-25: games ran far too long). The stock formula is
        // `opponent tier + 1 per surviving minion`, which tops out ~13 even at tier 6 with a full board — against
        // 30 Resolve + 15 Armor that is ~10 losing rounds, and far longer for a player winning some. Scale the
        // bot's damage by difficulty BEFORE the round cap, so the cap still bounds the early rounds.
        const botMult = practiceBotDamageMult(s);
        combat.playerDamage = Math.round(combat.playerDamage * botMult);
        // The presentation's hero damage formation (owner ask 2026-09-28) shows the blow before and after the cap:
        // stamp both here, where the cap is applied, so the screen never recomputes either.
        const roundCap = runLossCap(s);
        if (combat.result === 'lose') combat.playerDamageUncapped = combat.playerDamage;
        if (Number.isFinite(roundCap)) combat.damageCap = roundCap;
        combat.playerDamage = Math.min(combat.playerDamage, roundCap); // round cap
        // DEFERRED odds (perf audit 2026-08-01, owner call): the 200 Monte Carlo sims used to run right here —
        // ~10 ms on the End Turn click, feeding nothing but the Combat Summary's display bar. Stash the sim
        // inputs instead (the banks ride the side mods, which `simulate` never mutates, so the probe sees them
        // UN-SPENT and applies them exactly as the real fight did) and
        // let the UI run `computeCombatOdds` in idle time after the transition. Same seeds → identical odds.
        // The loss multiplier rides along (R-ODDS-ALL-MODES-01), so a Practice bot fight's "typical loss" is the blow it
        // would really cost. A Scene Builder tag-team fight stashes the TEAM fight (lead + reserves) instead of a 1v1.
        combat.oddsInput = { ...(teamOdds ?? { player, enemy, playerState, enemyState, config }), ...(botMult !== 1 ? { lossDamageMult: botMult } : {}) };
        return combat;
      };
      // Belt-and-suspenders: a stale served board is filtered at load (`registerOpponents`), but if one ever
      // slips through, serving it must NEVER hard-lock End Turn (the old "froze on End of Turn" bug — the
      // throw escaped into the UI's end-of-turn timer and the phase never flipped to combat). So fall back to
      // the procedural threat on any serve-time failure: combat ALWAYS resolves.
      // The served board's ENEMY-side context — the SAME `CombatSideState`, reconstituted from its snapshot so its
      // Grim / Taragosa / Pack Leader / Runescale / Watcher fights + reads at the OPPONENT's value, not ours. The
      // procedural threat has none (a synthetic foe with no run economy → the neutral side / printed base is correct).
      // ONE builder for the enemy side, used by the served-board path AND the lobby path. Previously the lobby
      // built its own bare `combatSide({ tier })`, which silently dropped all seventeen run-level scalers below
      // — so the identical board was materially weaker as a lobby seat than as an Ascent opponent. Sharing the
      // function is the point: a new scaler added here reaches both, and neither can drift from the other.
      // The ENEMY side draws from the FULL set pool, never a Practice-narrowed one (owner 2026-09-27: "they can use
      // the full set, the tribe surge is just for the player"). `enemyPoolIds` is that set's whole pool.
      const enemyPoolIds = poolFor(setIdOf(s)).all.map((c) => c.id);
      const enemySideFrom = (snap: BoardSnapshot, fallbackTier: number): CombatSideState =>
        sideFromSnapshot(snap, fallbackTier, enemyPoolIds);
      const servedState: CombatSideState = served
        ? enemySideFrom(served, s.tier)
        : combatSide();
      try {
        // LOBBY MODE: the opponent is the seat the lobby paired you with, not a pool pick. Everything
        // downstream — carry-backs, settlement, the replay — is unchanged; only the board differs.
        // SCENE BUILDER (a lobby run since 2026-09-09): a board the RIG authored for this wave — marked by
        // `sandboxFoeWave`, never by the pin's mere presence, which the turn boundary also stamps — is served
        // instead of the seat, so "Next enemy: 7 glass dummies" still means exactly that. The lobby round then
        // settles from that fight as if the paired seat had brought it, which is what keeps the table moving.
        const rigPinned = s.sandbox === true && s.sandboxFoeWave === s.wave && pinned && served !== null;
        const lobbyFoe = s.lobby && !rigPinned ? lobbyOpponentBoard(s.lobby) : null;
        // A lobby seat goes through `seatCombatSide` — the SAME builder every seat-vs-seat fight uses, over the same
        // `sideFromSnapshot` a served board uses — so it fights with its run's spell power, auras, fodder and
        // quest/rune modifiers exactly as it would in Ascent, and its next-combat banks cast ONLY in the round they
        // were cast for: a stale final board or a ghost re-served later does not repeat them (owner 2026-10-07).
        const lobbySide = lobbyFoe ? seatCombatSide(lobbyFoe, s.lobby!.round, enemyPoolIds) : null;
        const e = lobbySide
          ? { enemy: lobbySide.minions, tier: lobbyFoe!.tier }
          : served ? { enemy: opponentBoard(served), tier: served.tier ?? s.tier } : proceduralEnemy();
        const enemyState = lobbySide ? lobbySide.state : !served ? combatSide({ tier: e.tier, poolIds: enemyPoolIds }) : servedState;
        s.lastCombat = resolveCombatVs(e.enemy, enemyState);
      } catch {
        const e = proceduralEnemy();
        s.lastCombat = resolveCombatVs(e.enemy, combatSide({ tier: e.tier }));
      }
      enterCombat(s, prep);
      return s;
    }

    // The display-only combat previews never reach this switch (`reduce` takes them through `reduceCombatPreview`,
    // the shallow path). Listed so the switch stays exhaustive.
    case 'combatEscalationPreview': case 'combatSpellPowerPreview': case 'combatSpellCastPreview':
    case 'combatFriendlyDeathPreview': case 'combatBladeAttackPreview': case 'combatScoutPreview':
      return state;
    case 'pickAncient': {
      if (!pickAncient(s, action.id)) return state;
      // THE LOOK-BACK (R-ANCFIX-03): what already happened counts at the pick. QUILLEN × GENESIS: Archive now fills at
      // 2, so 2 types already archived pay out right here (a no-op for every other run: the need is still unmet).
      if (hasPower(s, 'archive')) payArchiveIfFull(s);
      return s;
    }

    case 'ancientSetMeter': {
      // DEV (Scene Builder): only on a run that has Ancients; a no-op (no clone kept) otherwise.
      if (!s.ancientsEnabled || !s.ancients) return state;
      ancientsSetMeter(s, action.points);
      return s;
    }

    case 'settleCombat': {
      // Combat replay finished — apply the outcome (damage + carry-backs) now, in the combat view, so the
      // Resolve hit lands before you return to the shop. Idempotent: only the first call settles.
      if (s.phase !== 'combat' || !s.lastCombat || s.combatSettled || s.pendingCombatSide) return state; // a deferred fight has no result to settle yet
      settleCombat(s, s.lastCombat);
      // `s.lastCombat` is already the SAME object reference as the input's (shared, not cloned, at the top
      // of reduceCore) — which is what the UI needs: its replay hook + combat-stage effect reset when the
      // reference changes, so a fresh clone here would restart the just-finished combat.
      return s;
    }

    case 'landCombat': {
      // VERSUS (2026-10-13): land the server's authoritative fight on a deferred run WITHOUT settling or advancing,
      // so the ordinary replay plays it and the ordinary `settleCombat` / `resolveCombat` finish it. Refused unless
      // the run parked a side (`faceOmen { deferFight }`); landing clears it, so a second land is refused.
      if (s.phase !== 'combat' || !s.pendingCombatSide) return state;
      landDeferredFight(s, action.fight);
      return s;
    }

    case 'resolveCombat': {
      // Leave combat for the next wave. Settle first if the player skipped the replay (so the damage still
      // applies), then advance past it (terminal check / next wave).
      if (s.phase !== 'combat') return state;
      // BALANCE BOT (B1): land a DEFERRED fight (see `faceOmen { deferFight }`). The self-play lobby resolved ONE
      // `simulate()` for the pair and hands each seat its side of that result here, with the damage the LOBBY
      // charged it (round-capped, armor first — the same `hit()` the shipped table applies to every seat). A
      // deferred run without a result, or a result with nothing deferred, is refused rather than guessed at.
      if (s.pendingCombatSide) {
        if (!action.fight) return state;
        landDeferredFight(s, action.fight);
      } else if (action.fight) {
        return state;
      }
      if (!s.lastCombat) return state;
      if (!s.combatSettled) settleCombat(s, s.lastCombat);
      // The lobby round settles HERE rather than when the replay ended, so the table's new health, the
      // eliminations and your next opponent all appear together when you choose to leave the fight.
      settleLobbyRound(s, s.lastCombat);
      advanceCombat(s);
      return s;
    }
  }
}

/** Playing a golden minion grants a Discover spell (peek one tier up) into the hand. */
/**
 * The legal aim for a Choose One's target step — board minions the card may hit, plus (for an `any` card) the
 * tavern's minion offers. ONE pool, read by the play-time fizzle guard, the pick step's "is there anything to
 * aim at" test, and the target step's validation, so those three can never disagree about what is aimable.
 * `selfUid` excludes the card itself; under the deferred flow the body is still in hand, so it rarely applies.
 */
function chooseOneTargetPool(s: RunState, def: CardDef, selfUid?: string): string[] {
  const tribe = effectiveTargetTribe(s, def); // Rune of Open Appetite can lift a tribe restriction
  const board = s.board.filter((c) => c.uid !== selfUid && (!tribe || isTribe(c, tribe)));
  const offers = def.target === 'any' ? s.shop.filter((o) => !CARD_INDEX[o.cardId]?.spell) : [];
  return [...board.map((c) => c.uid), ...offers.map((o) => o.uid)];
}

/**
 * Resolve a SPELL Choose One: cast the chosen branch (or EVERY branch, under `chooseBothActive`) on the
 * optional target, then consume the spell from hand. Not a Battlecry — it is a spell cast, so it carries the
 * full cast bookkeeping (Nimbus/Thesis/Shared Pour charges, `playedThisTurn`, triples).
 *
 * Shared by all three routes into it — the pick step for an untargeted spell, the target step for an aimed
 * one, and the play itself when the card already does both — so they cannot drift. Returns the state, or
 * `null` when the spell is no longer in hand (the caller keeps its own state).
 */
function resolveChooseOneSpell(
  s: RunState, card: BoardCard | undefined, def: CardDef, index: number, targetUid?: string,
): RunState | null {
  if (!card) return null;
  const hi = s.hand.findIndex((c) => c.uid === card.uid);
  if (hi < 0) return null;
  const target = targetUid ? s.board.find((c) => c.uid === targetUid) : undefined;
  // An `any` Choose One (Crest of the Climb) may have aimed at a tavern offer, not a board minion — buff it pre-buy.
  const offer = targetUid && !target ? s.shop.find((o) => o.uid === targetUid && !CARD_INDEX[o.cardId]?.spell) : undefined;
  // The aim was answered but the target has gone (sold) since — fizzle the cast, still consume the spell.
  if (targetUid && !target && !offer) { s.hand.splice(hi, 1); return s; }
  // SUULOMADES (Season 1): an aimed Choose One spell cast on a DRAGON casts an additional time per copy (x2 Gilded).
  const dragonExtra = def.singleCast ? 0 : targetExtraCasts(s, { board: target, offer });
  stampTargetCasts(s, dragonExtra, { board: target, offer });
  const casts = spellCasts(s, def, card) + dragonExtra;
  // (BOTH) — Rune of Facetwright's "they give both effects": resolve EVERY branch instead of the picked one.
  const both = chooseBothActive(s, card, def);
  if (both) spendChooseBothCharge(s, card, def); // Forked Crown / Prismpick — one card per charge
  const branches = both ? (def.chooseOne ?? []) : (def.chooseOne?.[index] ? [def.chooseOne[index]] : []);
  const synthetic = { ...def, effects: branches.flatMap((o) => o.effects) };
  // The player's casts, then each repeat rune's share under that rune (owner 2026-09-24, see `castWithRuneRepeats`).
  // Cast FROM HAND (the from-hand gate, owner ruling 2026-09-24): the one scope where the multipliers apply and spend.
  withHandCast(def.id, () => castWithRuneRepeats(casts, runeExtraCasts(s, def, card), () => {
    if (offer) castSpellOnOffer(s, synthetic, offer);
    else castSpell(s, synthetic, target);
  }, () => recordRecastFx(s, def.id, (offer ?? target)?.uid, 'recruit')));
  if (!def.singleCast) spendNextSpellCharge(s); // Nimbus charge spent (already folded into `casts`)
  if (!def.gift) s.nextSpellBonus = undefined; // Starpath Vendor's next-Shop-spell bonus spent
  if (!def.singleCast && s.spellFirstDoubleEachTurn) s.spellFirstUsedThisTurn = true; // Spell Thesis freebie spent
  ancientNoteHandSpellCast(s, def); // ANCIENT OF BONDS × Hunch: a targeted cast spends one of the turn's doubles
  noteDoubleTapHandSpellCast(s, def); // Double Tap: a targeted cast spends one of the turn's 3
  if (!def.singleCast && s.runeSharedPour && ALE_IDS.includes(def.id) && !s.sharedPourUsedThisTurn) procRuneId(s, 'rune_shared_pour');
  if (!def.singleCast && s.runeSharedPour && ALE_IDS.includes(def.id)) s.sharedPourUsedThisTurn = true; // Shared Pour freebie spent
  spendLastCall(s, def); // Last Call: the armed Ale repeat spent (already folded into the cast count)
  s.hand.splice(hi, 1);
  s.playedThisTurn = [...(s.playedThisTurn ?? []), def.id]; // counts as a card played (Rune of Action)
  noteHandCastPlay(s, def); // the from-hand meters (Wyrm's Hoard)
  // Ruby Roach — AFTER the branch has been cast (owner 2026-08-31), so anything the spell put on the board
  // is standing to receive the Roach's Ruby. The minion half fires at its own resolution site.
  applyChooseOnePlayed(s, def);
  checkTriples(s);
  return s;
}

/** Gildmaster × Ancient of Genesis: true while a Triple Reward's repeat is resolving (so the repeat never repeats). */
let tripleRewardRepeating = false;
/** A Gilded minion was PLAYED: its Triple Reward, plus Membrance × Bonds' extra ones (ancient pass 2, owner 2026-11-16:
 *  "Playing a Gilded minion gives you 2 Triple Rewards"; 0 extra on every other run). */
function grantGildedPlayRewards(s: RunState, card: Pick<BoardCard, 'noTripleReward'>): void {
  // GOLDEN BELL / GILDED WINGS (Set 2 Epic runes, 2026-11-23): "It does not give a Triple Reward when played." The
  // granted copy carries `noTripleReward`, so it skips the whole play reward here (the Triple Reward and everything
  // that rides it), at the one chokepoint every Gilded play walks.
  if (card.noTripleReward) return;
  grantGoldenDiscover(s);
  const extra = ancientGildedPlayExtraRewards(s, true); // `true`: Membrance × Bonds' proc (R-FX-ANCIENT-PROC-01)
  for (let k = 0; k < extra; k++) grantGoldenDiscover(s);
}

function grantGoldenDiscover(s: RunState, crown = false, duos?: { tier?: number; synergy?: boolean }): void {
  // MIDAS: his Gilds pay a Gold Pouch instead of the Triple Reward. Swapped HERE rather than at the call sites
  // because every Gild route funnels through this one function — doing it per-site would guarantee a missed
  // path (the `applySpellBought` lesson).
  // ANCIENT OF GENESIS × Midas (owner 2026-10-27: "Gilding a minion grants a Triple Reward."): the Pouch AND the reward.
  if (hasPower(s, 'midasTouch')) {
    const pouch = CARD_INDEX['emberpouch'];
    if (pouch && s.hand.length < handCap(s)) conjureToHand(s, [pouch], 1);
    if (!ancientMidasTripleToo(s)) return;
    procAncientG2(s); // MIDAS × GENESIS fires: the Gild's Triple Reward too (R-FX-ANCIENT-PROC-01)
  }
  // Rune of the Corrupted Tome: a Triple Reward grants TWO — and +1 more per extra copy held (repeat family,
  // owner 2026-08-27). Recursion is bounded by the flag being cleared for the inner calls, so the extras can
  // never compound however many Tomes are owned.
  if (s.runeCorruptedTome) {
    procRuneId(s, 'rune_corrupted_tome');
    s.runeCorruptedTome = undefined;
    try {
      for (let k = 0; k < runeStacksOf(s, 'rune_corrupted_tome'); k++) grantGoldenDiscover(s, false, duos);
    } finally { s.runeCorruptedTome = true; }
  }
  // ANCIENT OF GENESIS × Gildmaster (owner 2026-10-09: EVERY Triple Reward): the reward triggers twice. The repeat is
  // guarded (module flag), so it never repeats itself; a Corrupted Tome extra above is a Triple Reward too and doubles.
  if (!tripleRewardRepeating && ancientTripleRewardTwice(s)) {
    tripleRewardRepeating = true;
    procAncientG2(s); // GILDMASTER × GENESIS fires: the Triple Reward's repeat (R-FX-ANCIENT-PROC-01)
    try { grantGoldenDiscover(s, false, duos); } finally { tripleRewardRepeating = false; }
  }
  if (s.hand.length >= handCap(s)) return; // the hand cap — raised while the Runeforge is open (see handCap)
  s.hand.push({
    uid: `b${s.uidSeq++}`,
    cardId: 'discoverspell',
    tribe: 'neutral',
    attack: 0,
    health: 1,
    keywords: [],
    golden: false,
    // freeze "peek one tier up" at the tier it was granted — taverning up later can't inflate it. A teammate's Teammate
    // Synergy reward carries the tier THEIR reward was granted at (the same reward, owner 2026-11-01).
    grantedTier: duos?.tier ?? s.tier,
    ...(crown && s.ancientsEnabled ? { crownReward: true } : {}), // ANCIENT OF GENESIS × Keshi reads it (Ancients runs only)
  });
  // TEAMMATE SYNERGY (Duos rune, R-DUOS-RUNES-05): every Triple Reward that landed, whatever gave it, gives my teammate one.
  if (s.duos) duosOnTripleReward(s, duos?.tier ?? s.tier, !!duos?.synergy);
  ancientOnTripleReward(s); // ANCIENT OF FORTUNE × Braum: a Triple Reward got also gains 3 Gold (a no-op unless picked)
}

/** THE LOCK ENDS, THE TRIPLE LANDS (R-TRIPLE-LOCKED-01). A locked hand card is left out of every triple; the action
 *  that ends its lock (a tier up for Disco Dan's Setlist, the Gold that reaches Brackus's Summit, a new turn for the
 *  Hourglass Reserve) is the moment it counts again, so it combines right then if it completes one. Runs once per
 *  action, only in the Shop, only when a hand card that was locked before the action is unlocked after it. */
function unlockedTripleSweep(before: RunState, next: RunState): void {
  if (next === before || next.phase !== 'recruit') return;
  const wasLocked = before.hand.filter((c) => handCardLocked(before, c)).map((c) => c.uid);
  if (!wasLocked.length) return;
  if (next.hand.some((c) => wasLocked.includes(c.uid) && !handCardLocked(next, c))) checkTriples(next);
}

/** A SUMMON CAN COMPLETE A TRIPLE (R-TRIPLE-SUMMON-01, owner 2026-12-21: "make sure we check for triples for skeletons
 *  etc in shop phase too"). Any body that joined the board this action, whatever put it there (a minion Quest's reward, a
 *  sale, an Echo, a rune), counts at once. One sweep per action, so no summon route has to remember its own check. It waits
 *  while a body is still dying or a Shout is still being aimed: the action that settles those runs the check itself. */
function arrivalTripleSweep(before: RunState, next: RunState): void {
  if (next === before || next.phase !== 'recruit' || next.pendingDeath || next.pendingTarget) return;
  const was = new Set(before.board.map((c) => c.uid));
  if (next.board.some((c) => !was.has(c.uid) && !before.hand.some((h) => h.uid === c.uid))) checkTriples(next);
}

/** FEWER COPIES NEEDED CAN COMPLETE A GILD (R-TRIPLE-FEWER-01, owner report 2026-12-22: Disco Dan's Ancient of Bonds "didnt
 *  proc for someone with 2 copies on board"). Ancient of Bonds, Rune of Twin Gilding, Gilded Shortcut or a gained Midas'
 *  Touch lowers the count, so the copies already held are counted again on that same action. One sweep per action, so no
 *  source of the lower count has to remember its own check. */
function fewerCopiesTripleSweep(before: RunState, next: RunState): void {
  if (next === before || next.phase !== 'recruit') return;
  if ([...next.board, ...next.hand].some((c) => !c.golden && gildCopiesNeeded(next, c.cardId) < gildCopiesNeeded(before, c.cardId))) checkTriples(next);
}

/**
 * Battlegrounds triple: three non-golden copies of a card (across hand + board)
 * combine into one golden copy at 2× base stats, and the triple grants a
 * Discover. Loops so a combine that frees a slot can reveal another triple.
 */
function checkTriples(s: RunState): void {
  for (let guard = 0; guard < 10; guard++) {
    const counts = new Map<string, number>();
    // A LOCKED hand card never triples (owner ruling 2026-12-05, R-TRIPLE-LOCKED-01): Disco Dan's Setlist tier lock,
    // Brackus's Gold-spent lock and the Hourglass Reserve's turn lock keep the card out of the count until the lock
    // ends; `unlockedTripleSweep` then combines it on the action that opened the lock.
    for (const c of [...s.board, ...s.hand.filter((h) => !handCardLocked(s, h))]) {
      // Spells + Rubies are never minions — they don't triple (they're cast for their effect; owner: Rubies
      // are spells for this purpose). Both play from hand for an effect, never combine into a golden.
      // `noTriple` opts a MINION out too (Mage-Pup): its identity is per-instance, so copies aren't
      // interchangeable and a combine would destroy information. Excluded from the COUNT, not just from the
      // combine, so three Pups don't sit at a permanent phantom 3/3 triple that never fires.
      const cd = CARD_INDEX[c.cardId];
      if (!c.golden && !cd?.spell && !cd?.ruby && !cd?.noTriple && canBeGilded(cd)) counts.set(c.cardId, (counts.get(c.cardId) ?? 0) + 1);
    }
    // Rune of Twin Gilding AND Midas' Touch both Gild at 2 — either one is enough, so they cannot stack into 1.
    // Shared with the shop's "this completes a Gild" indicator via `gildCopiesNeeded` so the two cannot drift.
    let tripleId: string | undefined;
    for (const [id, n] of counts) {
      // Per card: ANCIENT OF BONDS × Disco Dan gilds his Setlist cards at 2 (the rest of the run's rule otherwise).
      if (n >= gildCopiesNeeded(s, id)) {
        tripleId = id;
        break;
      }
    }
    if (!tripleId) return;
    const twin = ancientTripleTwin(s, tripleId); // Underdweller × Bonds: read before the copies leave the board
    const onBoard = new Set(s.board.map((c) => c.uid));
    const combined = pullCopies(s, tripleId, gildCopiesNeeded(s, tripleId));
    const golden = combineIntoGolden(s, tripleId, combined);
    if (golden) ancientNoteTriple(s, tripleId, golden, combined.filter((c) => !onBoard.has(c.uid)).map((c) => c.uid), twin);
  }
}

/** Pull up to `count` non-golden copies of `cardId` — BOARD FIRST, then the hand — removing them and returning
 *  them with their current stats/keywords: the copies a combine consumes.
 *
 *  BOARD FIRST (owner rule 2026-09-25: "the minions on board should be used first and foremeost for triples").
 *  It used to be hand first, so an effect that dropped two copies into the hand while two sat on the board
 *  (Genesis Indy's hero power) combined both new copies plus ONE board copy, stranding a board copy. Now the
 *  board copies go in first and only the shortfall comes from the hand; any surplus stays where it was.
 *
 *  Tie-break, deterministic: board copies are taken LEFT-MOST first (slot 0 upward); hand copies are taken
 *  NEWEST first (right-most — the copy that just arrived), the long-standing hand order. Consumed board
 *  copies carry their buffs into the golden through `combineIntoGolden`'s unchanged merge. This is the ONE
 *  consumption point: every triple route (buy, Discover, copy-to-hand, summon, hero power, End-of-Turn
 *  carry-back at shop open, Gildmaster) funnels through `checkTriples` → here. */
function pullCopies(s: RunState, cardId: string, count: number): BoardCard[] {
  const combined: BoardCard[] = [];
  const matches = (c: BoardCard): boolean => c.cardId === cardId && !c.golden;
  for (let i = 0; i < s.board.length && combined.length < count;) {
    if (matches(s.board[i]!)) combined.push(s.board.splice(i, 1)[0]!); // left-most first; splice shifts, so no i++
    else i++;
  }
  for (let i = s.hand.length - 1; i >= 0 && combined.length < count; i--) {
    if (matches(s.hand[i]!) && !handCardLocked(s, s.hand[i]!)) combined.push(s.hand.splice(i, 1)[0]!); // newest (right-most) first; a locked card stays (R-TRIPLE-LOCKED-01)
  }
  return combined;
}

/**
 * Combine the pulled `combined` copies of `tripleId` into one golden copy pushed to the hand — the shared
 * core of a natural triple (3 copies) and Gildmaster's Golden Gild (2 copies). Carries every per-instance
 * accrual through the combine. No-op on an empty set. The triple's Discover isn't granted here — it comes
 * from a spell when the golden is played. Returns the golden's uid.
 */
function combineIntoGolden(s: RunState, tripleId: string, combined: BoardCard[]): string | undefined {
  if (combined.length === 0) return undefined;
  const def = CARD_INDEX[tripleId]!;
  const { attack: goldenAttack, health: goldenHealth, buffs: goldenBuffs } = goldenStatsFromCopies(def, combined, cardBuff(s, def.id), defIsTribe(def, 'undead', s) ? s.undeadBuyAtk ?? 0 : 0);
  // A host that RECEIVED attachments gains the 'M' keyword (owner ruling — it counts as an Attachment for the
  // aura), but that must NOT carry into its triple: a golden Moe / Beatboxer is a normal minion, not an
  // Attachment, so it should never magnetize when played. Keep 'M' only if the BASE card is genuinely Magnetic
  // (Better Bot / Money Bot / Cling Drone / …).
  // TEMPORARY keywords do not survive a triple (owner report 2026-08-08: a one-combat Rise came out of the
  // combine permanent). Maw of the Pit's Ward and Lord of the Risen's Rise are marked on the INSTANCE
  // (`tempShield` / `tempReborn`) and stripped at the end of the fight they were granted for — but the union
  // below reads only `keywords`, so a triple copied the pill and left the marker behind, making it permanent.
  // A temp keyword is kept only when some combined copy holds it for real (the base card prints it, or an
  // untagged copy carries it).
  const tempOnly = (k: Keyword): boolean =>
    !def.keywords.includes(k)
    && combined.every((c) => !c.keywords.includes(k) || (k === 'DS' ? c.tempShield : k === 'R' ? c.tempReborn : false));
  const keywords = [...new Set(combined.flatMap((c) => c.keywords))]
    .filter((k) => k !== 'M' || def.keywords.includes('M'))
    .filter((k) => !((k === 'DS' || k === 'R') && tempOnly(k)));
  // IMPROVED VALUES (owner ruling 2026-12-01, R-GILD-SUM-02, superseding R-GILD-SUM-01's "two highest copies"): a card
  // whose printed value improves gilds into its printed Gilded value PLUS the growth EVERY copy earned, summed, never
  // doubled. The stored accrual that delivers that depends on how the card reads it (`gildedAccrualMerge`): a card
  // that reads `(base + accrual) x golden` stores HALF the sum, so the x2 read pays each copy's earned growth once
  // (Kennelmaster +16 [sb 15], +10 [sb 9], +4 [sb 3]: sb 13.5, (1 + 13.5) x 2 = +29 = +2 + 15 + 9 + 3); a card whose
  // accrual is already at face value (`base x golden + accrual`: Karthus, Crypt Drake, Thundeer, Muster General)
  // stores the plain sum. The half can be fractional, the same legal half-count an in-place gild leaves
  // (`gildMinion`); every read multiplies it back to an integer. Each later improve adds the golden step.
  // Effects whose accrual has its OWN merge below must not ALSO write `summonBonus` (measured 2026-07-31: it broke
  // Flowing Monk's "countdown starts fresh" rule). Runescale merges via `spellProgress`, the Monk via `overflowBonus`.
  const OWN_MERGE = ['overflowBuffRandom', 'spellCastImproveSelf'];
  let summonBonus: number | undefined;
  if (!def.effects.some((e) => OWN_MERGE.includes(e.do))) {
    const merged = gildedAccrualMerge(def, combined.map((c) => c.summonBonus ?? 0));
    summonBonus = merged > 0 ? merged : undefined;
  }
  // Flowing Monk (R-GILD-SUM-02; was the two highest copies, owner ruling 2026-07-03): the golden grants its printed
  // Gilded base plus EVERY copy's earned surplus over the base grant, e.g. +10/+10, +4/+4 and +6/+6 copies (base +2)
  // triple into a golden granting +4 + 8 + 2 + 4 = +18/+18. The stepped formula can't express an arbitrary start, so
  // the surplus rides in a flat `overflowBonus`; the overflow countdown starts fresh (summonBonus stays unset).
  const overflowEffect = def.effects.find((e) => e.do === 'overflowBuffRandom');
  let overflowBonus: number | undefined;
  if (overflowEffect) {
    const p = overflowEffect.params as { attack?: number; improveEvery?: number } | undefined;
    const base = Number(p?.attack ?? 2);
    const every = Math.max(1, Number(p?.improveEvery ?? 5));
    const surplus = combined.reduce(
      (sum, c) => sum + base * (1 + Math.floor((c.summonBonus ?? 0) / every)) + (c.overflowBonus ?? 0) - base, 0);
    overflowBonus = surplus > 0 ? surplus : undefined;
  }
  // Sergey (R-GILD-SUM-02; was the highest copy): the HP-grant bonus is stored at face value (`base x golden + bonus`,
  // each improve already x golden), so the golden SUMS every copy's earned bonus.
  const hpGrantEffect = def.effects.find((e) => e.do === 'onGainAttackImproveHpGrant');
  let hpGrantBonus: number | undefined;
  if (hpGrantEffect) {
    const sumBonus = combined.reduce((sum, c) => sum + (c.hpGrantBonus ?? 0), 0);
    hpGrantBonus = sumBonus > 0 ? sumBonus : undefined;
  }
  // PROGRESS TRACKERS (owner 2026-11-18, R-GILD-PROGRESS-01): every per-instance meter (Gold spent, cards bought /
  // played, casts, Shouts, Orbits, sales, Spirits, the End-of-Turn and Refresh cadences) starts at the FURTHEST of the
  // copies, through the ONE shared helper. Frontdrake / Money Maker's cycle position lives there too.
  const progress = gildProgressCarry(def, combined);
  // Absorbed mana-per-turn (a Money Bot magnetized into one of the copies) carries through the
  // triple so the income survives (the golden's own def.manaPerTurn handles the un-merged case).
  const absorbedMana = combined.reduce((sum, c) => sum + (c.manaBonus ?? 0), 0);
  // Same for the other welded magnetic fields: Better Bot's Rally (`rallyMechAtk`) and Harry Botter's
  // spell aura (`spellAuraBonus`) — sum them across the copies so a magnetized host keeps its attachments
  // through a triple (the golden's own def handles a standalone Better Bot's Rally at instantiate time).
  const absorbedRally = combined.reduce((sum, c) => sum + (c.rallyMechAtk ?? 0), 0);
  const absorbedRallySpell = combined.reduce((sum, c) => sum + (c.rallySpellWeld ?? 0), 0); // Perfect Core's welded Rally
  const absorbedSpellAura = combined.reduce((sum, c) => sum + (c.spellAuraBonus ?? 0), 0);
  const absorbedFodderAura = combined.reduce(
    (sum, c) => ({ attack: sum.attack + (c.fodderAuraBonus?.attack ?? 0), health: sum.health + (c.fodderAuraBonus?.health ?? 0) }),
    { attack: 0, health: 0 },
  );
  // Spirit Pup / Guel: the golden keeps the *highest* spell progress of the copies (= the lowest spells-left),
  // so a 2-left + 8-left + 5-left triple needs only 2 more spells to evolve. Runescale Drake instead SUMS the
  // copies' progress (owner ruling: "tripling takes the combined values" — a +20 and two fresh +1 → +21), so
  // its accrued Dragon buff isn't thrown away by the merge. Keyed on the `spellCastImproveSelf` effect.
  const sumsProgress = def.effects.some((e) => e.do === 'spellCastImproveSelf');
  const goldenProgress = sumsProgress
    ? combined.reduce((sum, c) => sum + (c.spellProgress ?? 0), 0)
    : Math.max(...combined.map((c) => c.spellProgress ?? 0));
  // Tara: the golden keeps the *highest* ascend progress of the copies (= the lowest "to go"), so tripling a
  // Tara that's close to ascending doesn't reset it back to 20-to-go.
  const goldenAscend = def.ascendAt ? Math.max(...combined.map((c) => c.ascendProgress ?? 0)) : 0;
  // Pummel (Han Gover, Goldvein): the golden keeps the HIGHEST damage tally of the copies (the same rule as
  // Tara's ascend progress) — the tally is lifetime (carry-over ruling 2026-09-21), so tripling a Han Gover close
  // to its next Ale does not throw the progress away.
  const goldenDamageDealt = Math.max(...combined.map((c) => c.damageDealt ?? 0));
  // Hoarder: the golden keeps the EARLIEST (minimum) boughtWave of the copies, so a golden Hoarder
  // inherits the oldest copy's age → its highest sell value as the starting point (sell =
  // (wave - boughtWave + 1) × 2 golden). Generic — harmless on cards that don't read it — but Hoarder
  // is the one that matters. Copies with no boughtWave (not from a buy) are ignored; undefined if none had one.
  const boughtWaves = combined.map((c) => c.boughtWave).filter((w): w is number => w !== undefined);
  const goldenBoughtWave = boughtWaves.length > 0 ? Math.min(...boughtWaves) : undefined;
  const goldenCard: BoardCard = {
    uid: `b${s.uidSeq++}`,
    cardId: def.id,
    tribe: def.tribe,
    attack: goldenAttack,
    health: goldenHealth,
    keywords,
    golden: true,
    summonBonus,
    overflowBonus,
    hpGrantBonus,
    manaBonus: absorbedMana > 0 ? absorbedMana : undefined,
    rallyMechAtk: absorbedRally > 0 ? absorbedRally : undefined,
    rallySpellWeld: absorbedRallySpell > 0 ? absorbedRallySpell : undefined,
    spellAuraBonus: absorbedSpellAura > 0 ? absorbedSpellAura : undefined,
    fodderAuraBonus: absorbedFodderAura.attack > 0 || absorbedFodderAura.health > 0 ? absorbedFodderAura : undefined,
    buffs: goldenBuffs.length > 0 ? goldenBuffs : undefined,
    whisperBuffs: mergeWhisperBuffs(combined), // Set 4: every copy's temporary Whisper grant still expires next turn
    // SEED (Set 3, 2026-10-15): the golden SUMS every copy's Drake Pup Echo stacks (permanent and this turn's temporary
    // ones, each kept in its own lane), the "tripling takes the combined values" rule. A Hum's per-turn keep count is
    // the highest of the copies (the golden's cap doubles, so the turn's remaining keeps grow).
    ...seedEchoMerge(combined),
    spellProgress: goldenProgress > 0 ? goldenProgress : undefined,
    ascendProgress: goldenAscend > 0 ? goldenAscend : undefined,
    damageDealt: goldenDamageDealt > 0 ? goldenDamageDealt : undefined,
    boughtWave: goldenBoughtWave,
    ...progress,
    ...gildCarriedMerge(def, combined), // every copy's carried banks, grafts and enchants (owner 2026-12-01)
  };
  // A banked next-combat keyword grant (Field Maneuvers, Last Stand, Executioner's Edge) names its minion by uid: a
  // grant on any copy now names the Gilded one, so the enchant is not lost with the copy's uid (one per keyword).
  if (s.pendingCombatKeywords?.length) {
    const gone = new Set(combined.map((c) => c.uid));
    const moved = s.pendingCombatKeywords.map((g) => (gone.has(g.uid) ? { ...g, uid: goldenCard.uid } : g));
    s.pendingCombatKeywords = moved.filter((g, i) => g.uid !== goldenCard.uid
      || moved.findIndex((x) => x.uid === g.uid && x.keyword === g.keyword) === i);
  }
  // Respect the hard 10-card hand cap. If the hand is full the golden goes onto the board rather than
  // over-capping the hand — the reward is never lost. Board copies are consumed FIRST (see `pullCopies`), so a
  // full hand next to any board copy always has a freed slot; an all-hand triple frees hand room instead.
  // QUEST (minion keyword): the furthest copy's progress; already paid if any copy had paid.
  Object.assign(goldenCard, minionQuestGildCarry(def, combined, goldenCard.uid));
  if (s.hand.length < handCap(s)) s.hand.push(goldenCard);
  else s.board.push(goldenCard);
  carrySableBond(s, combined, goldenCard.uid);
  carryDuosLinkIntoTriple(combined, goldenCard); // Cindy × Bonds: a Golden never breaks the link (R-ANCCINDY-06)
  ancientXeroxBondTripled(s, combined); // Xerox × Bonds: "if this triples, the effect breaks"
  stampXeroxBond(s);
  s.triplesMade++; // run-wide tally — surfaced as opponent intel in board snapshots
  noteGilded(s); // a triple is a minion becoming Gilded (the Ancient of Bonds' count)
  return goldenCard.uid;
}

/**
 * SABLE'S SOULBIND ACROSS A TRIPLE (owner report 2026-08-29: "sable's hero power breaks if a minion who is
 * soulbound gets tripled").
 *
 * The bond is two run-board UIDs, and a triple destroys its copies and mints a golden with a fresh uid — so a
 * bonded body that tripled left `sableBond` pointing at a uid nothing could resolve. The mirror needs BOTH
 * ends, so the power went dead for the rest of the turn, in silence, in both phases (combat matches on the
 * same run-board uid via `sourceUid`).
 *
 * The bond FOLLOWS the body, which is what every other per-instance value in `combineIntoGolden` already does
 * — buffs, spell progress, ascend progress, the earliest boughtWave. A triple is a merge, not a death.
 *
 * TWO ends collapsing into ONE golden ends the bond instead. A self-bond is not a bond: `addBuff` would find
 * the partner to be the same body and pay every buff twice, which is a worse bug than the one being fixed and
 * exactly the trap the Rune of Shared Spoils already documents ("a single Dwarf on the board is both ends, so
 * it must not pay itself").
 */
function carrySableBond(s: RunState, consumed: readonly BoardCard[], goldenUid: string): void {
  const bond = s.sableBond;
  if (!bond) return;
  const gone = new Set(consumed.map((c) => c.uid));
  const hitA = gone.has(bond.a);
  const hitB = gone.has(bond.b);
  if (!hitA && !hitB) return;         // this triple touched neither end
  if (hitA && hitB) s.sableBond = undefined; // both ends merged — no pair left to bond
  else s.sableBond = { ...bond, a: hitA ? goldenUid : bond.a, b: hitB ? goldenUid : bond.b };
  // RE-STAMP, for the same reason the hero power stamps on activation: `SABLE` is captured ONCE at the top of
  // `reduceCore` and holds the uids as they were then. A triple resolves mid-dispatch — the played body's own
  // Battlecry, or any effect after it, can still buff — so without this the rest of THIS action would keep
  // mirroring against the uid that just stopped existing.
  stampSableBond(s);
}


/**
 * THE END OF THE RECRUIT TURN — everything `faceOmen` does BEFORE the combat side is built: the Layaway /
 * Thymepiece clean-up, the stranded-aim auto-resolve, End of Turn (fired ONCE), Equipment expiry, the EoT
 * Discover auto-pick, Re-Pete's Second Hand and the End-of-Turn quest tick. Extracted (balance bot B1,
 * 2026-09-15) so a deferred self-play fight ends its turn through exactly this path; `faceOmen` calls it first.
 */
function endRecruitTurn(s: RunState): void {
  const handBefore = new Set(s.hand.map((c) => c.uid));
  // Layaway: its "keep through refreshes" is a THIS-SHOP-PHASE effect, not a permanent one — clear the
  // `kept` marks now, going into combat, so the first refresh AFTER combat sweeps the offer (the discount
  // rides the offer while it lasts). Recast Layaway next turn to keep it again (owner ruling 2026-07-23).
  for (const o of s.shop) if (o.kept) o.kept = false;
  // Thymepiece's clock window ends with the shop: the clock stops in combat, so an unexpired window would
  // otherwise sit open until the next turn's first tick. (The turn flip clears it again, belt and braces.)
  s.sellBonusWindow = undefined;
  s.shopClockExpired = undefined; // the 0:00 lock belongs to this Shop turn only (R-TIMER-LOCK-01)
  // An unresolved targeted Battlecry the turn ended on resolves on a RANDOM legal target (R-TARGET-07): `reduce` has
  // already finished a held Shout that way, so what reaches this line is a committed aim from an older save.
  if (s.pendingTarget?.deferredPlay) {
    // A DEFERRED Choose One aim or Common Ground's second pick (the card is still in hand and nothing has resolved):
    // ending the turn abandons it exactly like a click-away cancel — the card stays in hand untouched. Auto-resolving it
    // would summon a minion the player never confirmed, into a board they can no longer arrange.
    s.pendingTarget = undefined;
  } else if (s.pendingTarget) {
    const pt = s.pendingTarget;
    const src = s.board.find((c) => c.uid === pt.uid);
    if (src) resolveStrandedAim(s, src, pt.optionIndex);
    s.pendingTarget = undefined;
  }
  // End-of-turn triggers fire first and bake into the board's stats (handoff C.5).
  applyEndOfTurn(s);
  // SET 4 WHISPERS (owner 2026-10-13): an unused Whisper vanishes at End of Turn and never counts as cast. After the
  // End-of-Turn triggers, so the turn's last word is theirs; before Re-Pete's Second Hand, so it copies a real card.
  vanishWhispers(s);
  // RUNE OF AMPLIFICATION (set 3 batch 2, 2026-09-16): every Equipment you did NOT activate this turn becomes
  // Amplified — read BEFORE the expiry below clears the per-turn activation marks. One proc per Equipment amplified.
  // END OF TURN BEAT (owner 2026-10-03, R-EOT-AMPLIFY-01: "i think it should get an end of turn beat"): the rune
  // opens its OWN beat, and each Equipment it Amplified rides it as a `counterChanged` (`equipmentAmplified:<id>`),
  // so the HUD bursts on the Equipment slot and turns its charge blue ON the beat (and a replay's recorded batch
  // carries the same). Nothing amplified (every Equipment used, or already capped) → no beat (`discardIfEmpty`).
  if (s.runeAmplification) {
    const amplify = (): void => {
      const amped = amplifyUnactivated(s);
      if (amped.length > 0) procRuneId(s, 'rune_amplification', amped.length);
      const c = currentCollector();
      if (c.enabled) {
        for (const id of amped) c.emit({ type: 'counterChanged', counter: `${EQUIPMENT_AMPLIFIED_COUNTER}${id}`, amount: 1, valueAfter: equipmentAmplifiedOf(s, id) });
      }
    };
    const collector = currentCollector();
    if (!collector.enabled) amplify();
    else {
      const handle = collector.beginTrigger({
        phase: 'endOfTurn',
        source: { kind: 'rune', id: 'rune_amplification', label: 'Amplification', side: 'player' },
        trigger: 'endOfTurn',
        ...beatIdentity('rune:rune_amplification:endOfTurn'),
      });
      amplify();
      collector.endTrigger(handle);
      collector.discardIfEmpty(handle);
    }
  }
  // Unused Equipment activations and any temporary cost reduction expire with the turn (handoff).
  // The COLLECTION is deliberately left intact — it is cleared by the next Start-of-Turn rebuild,
  // which is also what keeps an activated combat effect's provenance readable through the fight.
  expireEquipmentTurn(s);
  // Any Discover an EoT trigger raised (Moira re-firing a Discover Shout) auto-resolves to a random pick —
  // no interactive window at the combat hand-off (owner 2026-08-11).
  autoResolveEotDiscovers(s);
  // Re-Pete's Second Hand: at the END of every 3rd turn (3, 6, 9, …), conjure a PLAIN copy of the
  // left-most card in hand — base stats only (no buffs/golden/welds carried) and NO pool take (a
  // conjured card). Hand-cap-safe; an empty hand grants nothing. (Owner correction 2026-07-16:
  // end-of-turn, not start-of-shop.)
  // ANCIENTS × Re-Pete (no-ops unless the run has them): Time changes the cadence (every 2nd turn), Bonds the source
  // (the left-most and right-most BOARD minions), Genesis the copy (an exact one), War what each copy gains.
  const shSources = hasPower(s, 'secondHand') && ancientSecondHandDue(s) ? ancientSecondHandSources(s) : [];
  if (shSources.length > 0) {
    // CHOREOGRAPHER PR 9 — hero powers emit. Re-Pete's Second Hand conjured a card into hand with no
    // event at all, so it had no beat to schedule and nothing in the Beat Lab to reclassify: the owner
    // flipping it from folded to its own beat correctly changed nothing, because there was no beat.
    // The hero is the SOURCE, so the cue can anchor on the portrait rather than on the card that appears.
    const heroDef = getHero(s.heroId);
    // CHRONOS (owner report 2026-12-02, R-ANCREPETE-08: "chronos didnt trigger the extra hero power proc"). Second
    // Hand is an End of Turn effect, so it repeats by `endOfTurnRepeats` exactly like every effect `applyEndOfTurn`
    // runs: Chronos x2, Gilded Chronos x3, best one only, plus Chrono Staff / Parliament of Flame. Applied HERE, once;
    // `applyEndOfTurn` never sees Second Hand. One beat per repeat, and each repeat counts as an End-of-Turn trigger.
    const eotReps = endOfTurnRepeats(s);
    if (eotReps > 1) stampEpicFire(s, extraTriggerContributors('endOfTurn', s.board, (id) => CARD_INDEX[id]));
    for (let rep = 0; rep < eotReps; rep++) {
      const chronos = chronosOfFire(s.board, (id) => CARD_INDEX[id], rep); // R-CHRONOS-DRAW-01: one of his own repeats
      heroBeat(s, 'secondHand', heroDef.name, () => {
        const made: BoardCard[] = [];
        const lastOf: BoardCard[] = []; // each source's last copy: its `cardGranted` arrival (Bonds' two edges get one each)
        const exact = ancientSecondHandIsExact(s);
        const held = new Set(s.hand.map((x) => x.uid));
        for (const src of shSources) {
          let last: BoardCard | undefined;
          for (let r = 0; r < wishboneReps(s); r++) { // Wishbone: a second copy
            const copy = exact ? ancientSecondHandExactCopy(s, src) : conjurePlainCopy(s, src.cardId);
            if (copy) { made.push(copy); last = copy; }
          }
          if (last) lastOf.push(last);
        }
        const c = currentCollector();
        if (c.enabled) {
          for (const m of lastOf) c.emit({ type: 'cardGranted', target: { zone: 'hand', uid: m.uid, cardId: m.cardId, side: 'player' }, cardId: m.cardId });
        }
        withEotHandArrivals(s, held, { kind: 'hero', id: s.heroId, label: heroDef.name, side: 'player' }, 'secondHand', `hero:${s.heroId}:secondHand`);
      }, chronos ? { uid: chronos, tick: 0 } : undefined);
    }
    s.lastEotFires = (s.lastEotFires ?? 0) + eotReps; // Parliament of Flame counts End-of-Turn triggers
  }
  advanceQuestsBy(s, (o) => o.event === 'endOfTurn', s.lastEotFires ?? 0); // Parliament of Flame: "Trigger N End-of-Turn effects"
  fireHandArrivals(s, handBefore); // whatever no step above fired for: still before the fight is built (R-GAIN-CARD-EOT-02)
  if (s.embers > 0) tickMinionQuests(s, 'unspent', 1); // QUEST (minion keyword), Fable: the turn ends with Gold left / with a full board
  if (s.board.length >= CONFIG.boardMax) tickMinionQuests(s, 'fullBoard', 1);
  piggyBankCarry(s); // Piggy Bank (Set 2 batch): the Gold left now opens next turn (no cap)
}

/**
 * The player's run board mapped into combat `BoardMinion`s — alignment locked, every per-instance carry
 * (Bloodlust, grafted effects, Imp banks, buff breakdowns, …) threaded. PURE (no banks spent): the shared
 * half of `preparePlayerCombatSide`, also used by the replay viewer's odds backfill (`oddsInputFromCombatFrame`,
 * 2026-09-19) so an OLD recording's estimate fights with the same per-instance fields the real fight had.
 */
/** ENGRAVED KEYWORDS (owner 2026-10-21, R-ENGRAVE-03): the keywords this card holds for ONE fight only (Maw of the
 *  Pit's Ward, Lord of the Risen's Rise, a Whisper's keywords), as the `BoardMinion.tempKeywords` combat reads to tell
 *  a regained temporary keyword (carries) from a permanent one (already kept). `{}` when there are none. */
export function tempKeywordsOf(b: Pick<BoardCard, 'keywords' | 'tempShield' | 'tempReborn' | 'whisperKeywords'>): { tempKeywords?: Keyword[] } {
  const t: Keyword[] = [];
  if (b.tempShield && b.keywords.includes('DS')) t.push('DS');
  if (b.tempReborn && b.keywords.includes('R')) t.push('R');
  for (const k of b.whisperKeywords ?? []) if (b.keywords.includes(k) && !t.includes(k)) t.push(k);
  return t.length > 0 ? { tempKeywords: t } : {};
}

export function playerBoardMinions(board: readonly BoardCard[]): BoardMinion[] {
  // CELESTIAL: alignment LOCKS here. The recruit board's live centring is stamped onto each body as it
  // enters combat, and combat never recomputes it — deaths don't re-centre the line, so a Celestial
  // fights the half of the sky you built it into (owner ruling 2026-08-03). Computed once for the whole
  // board rather than per-minion, so it costs one pass regardless of board size.
  const playerAligns = alignmentsOf(board);
  return board.map((b, bi) => ({
    cardId: b.cardId,
    attack: b.attack,
    health: b.health,
    align: playerAligns[bi],
    keywords: [...b.keywords],
    ...tempKeywordsOf(b), // Engraved keywords (R-ENGRAVE-03): which of `keywords` are one-fight only, so a regained one carries
    golden: b.golden,
    ...(b.addedTribes && b.addedTribes.length ? { addedTribes: [...b.addedTribes] } : {}), // Anomaly Reactor: a spell-added tribe (→ combat tribe2) — was dropped, so the tribe stopped counting in the player's own fights
    ...(b.bloodlust ? { bloodlust: true } : {}), // Bloodlust: a Start-of-Combat immune out-of-turn strike — was dropped, so it never fired
    ...(b.bloodlustRally ? { bloodlustRally: true } : {}), // Bloodlust's welded Rally (give a friendly minion this minion's Attack)
    ...(b.chosenOption !== undefined ? { chosenOption: b.chosenOption } : {}), // Choose One: display-only, so the combat card prints the same single branch
    ...(b.taughtSpellId ? { taughtSpellId: b.taughtSpellId } : {}), // Mage-Pup: display-only, so the combat card names the spell it cast
    summonBonus: b.summonBonus ?? 0,
    // Rune of the Chef: what this Chef granted during the shop phase that just ended, spent as a combat
    // Rally. Same fix as Bucky's Ales — read the LIVE tally, since the reset runs after this combat.
    ...(b.chefGranted ? { chefGrantedLast: b.chefGranted } : {}),
    overflowBonus: b.overflowBonus, // Flowing Monk: flat grant bonus from the triple combine
    hpGrantBonus: b.hpGrantBonus ?? 0, // Sergeant: seed the Deathrattle HP-grant accrual into combat
    ascendProgress: b.ascendProgress ?? 0, // Tara: seed the prior ascend tally so the live tracker shows the total
    ...(b.core ? { core: b.core } : {}), // NEXUS: the Core's Pulse and Shards, for its live text
    ...minionQuestCombatFields(b), // QUEST (minion keyword): the counter (while it counts), the paid mark, the rolled type
    spellProgress: b.spellProgress, // Guel: seed his on-board spell tally so the live combat text scales (not stuck at base)
    spiritTally: b.spiritTally, // Set 3 Spirits: Forest Colossus's Start of Combat reads it; Festival Keeper / Aspect print it
    // Pummel (Han Gover, Goldvein): the LIFETIME damage tally, seeded into the fight so the meter continues from
    // the run card (carry-over ruling 2026-09-21); core's `instantiate` copies it onto the combat body.
    damageDealt: b.damageDealt,
    soldProgress: b.soldProgress, // Runic Archivist: display-only, so the combat card prints its live count
    boardFirstSpellId: b.boardFirstSpellId, // Spell Warden: display-only
    eotBonus: b.eotBonus, // Ritualist: seed the End-of-Turn grant so the live combat text reads its current per-tick value
    sellBonus: b.sellBonus, // Trail Forager: seed the accrued sell value for the live combat text (no combat effect)
    eotTick: b.eotTick, // Frontdrake / Money Maker / Vineweaver: seed the cadence counter for the live combat text
    sourceUid: b.uid, // so combat can carry Avenge improvements back to this card
    rallyMechAtk: b.rallyMechAtk, // Better Bot's accrued Rally (own base added at instantiate)
    rallySpellWeld: b.rallySpellWeld, // Perfect Core's welded Rally (grant a spell on attack) — was dropped
    resummon: b.resummon, // The Reclaimer's start-of-combat destroy + resummon mark
    partingCry: b.partingCry,   // Parting Cry: its Shout fires when it dies this fight
    closedCasket: b.closedCasket, // Closed Casket: Echo at SoC, suppressed on the first death
    ...(b.copiedEcho?.length ? { copiedEcho: b.copiedEcho } : {}), // Gravetwin: its copied Echo procs on combat death
    ...((b.seedEchoes ?? 0) + (b.seedEchoesTemp ?? 0) > 0 ? { seedEchoes: (b.seedEchoes ?? 0) + (b.seedEchoesTemp ?? 0) } : {}), // Seed (Set 3): permanent + this turn's Drake Pup Echo stacks
    ...(b.whisperTick ? { whisperTick: b.whisperTick } : {}), // Hatcher: display-only, its Whisper's tier in the combat text
    ...(b.grantedEffects?.length ? { grantedEffects: b.grantedEffects } : {}), // runtime shop grafts (Echo Mimic / Grave Body / Contract Rewrite / Rune of Rebirth) fire in combat too (owner ruling 2026-08-27)
    ...(b.echoStripped ? { echoStripped: true } : {}), // "summon a copy WITHOUT the Echo": the shop mark now silences the Echo in combat too (owner ruling 2026-08-27)
    ...(b.impBank ? { impBank: { ...b.impBank } } : {}), // Ashen Heir: the SHOP bank rides in (cloned — combat spends its own copy; the run's bank persists)
    ...(b.bloodbinderMode ? { bloodbinderMode: b.bloodbinderMode } : {}), // Bloodbinder: seed this fight's Rally stat (atk/hp)
    ...(b.allTribes ? { universalTribe: true } : {}), // Anomaly Reactor: "All" types → universal in combat
    buffs: b.buffs, // recruit-phase buff breakdown → carried into combat so the inspect panel itemizes it
  }));
}

/**
 * THE PLAYER'S FULL COMBAT SIDE — the board mapped into `BoardMinion`s with alignment locked and every
 * per-instance carry, the run-level `CombatSideState` (~45 scalers) and the player-only one-fight `CombatConfig`.
 *
 * The pending next-combat banks (Fleeting Vigor, the banked keywords, Open the Gates' Imps, Marked Target,
 * Rallying Offensive) are NOT baked into the board here any more (2026-10-07): they ride `questMods` and
 * `simulate` applies them for whichever side holds them (core `bankedOpeners.ts`), which is what lets a served
 * snapshot of this board carry them too. They stay armed on the run until `settleCombat` spends them, so the
 * snapshot captured after End Turn still has them. This mutates only the display-only temp grants.
 *
 * Extracted from `faceOmen` (balance bot B1, 2026-09-15) so BOTH seats of a self-play fight are prepared by
 * the one builder the shipped player fight uses.
 */
function preparePlayerCombatSide(s: RunState): PreparedCombatSide {
  ancientAvengeReset(s); // the fight starts: no Avenge progress carries in from the Shop (R-AVENGE-PER-COMBAT-01)
  const player = playerBoardMinions(s.board);
  // CHOREOGRAPHER PR 7 — the pending Start-of-Combat payouts EMIT a source-attributed moment on the End Turn
  // dispatch (Beat Lab / the beats audit read these). Gameplay moved into `simulate` (above), so this is now a
  // PRESENTATION-ONLY preview: it runs the historical transform on a scratch copy of the board, purely to emit
  // the same consequences with the same values and indices, and the copy is thrown away.
  emitPendingSocBeats(s, player);
  // The display-only temp grants (Last Stand's gold tag, …) end with the shop: combat is what they promised, and
  // the real grant now rides `questMods.bankedKeywords`. Their 0/0 buff-list entries go with them.
  for (const c of s.board) {
    if (!c.tempGrants) continue;
    c.buffs = c.buffs?.filter((b) => !c.tempGrants!.some((g) => `(${g.label})` === b.source));
    c.tempGrants = undefined;
  }
  const playerState = playerCombatSideState(s);
  const config = playerCombatConfig(s);
  return { board: player, state: playerState, config };
}

/** The End Turn dispatch's Start-of-Combat moments for the banked payouts (see `preparePlayerCombatSide`). Reads
 *  `s`, mutates only a scratch copy of `board`. */
function emitPendingSocBeats(s: RunState, board: readonly BoardMinion[]): void {
  const socCollector = currentCollector();
  if (!socCollector.enabled) return;
  const player = board.map((m) => ({ ...m, keywords: [...(m.keywords ?? [])] }));
  // One extra pass per Twilight COPY (`socTwilightExtraFires`, the definition combat's pass consults).
  const twilightMult = 1 + socTwilightExtraFires({ runeTwilight: !!s.questFlags?.runeTwilight, flagCopies: s.flagCopies });
  const socBeat = (policyKey: string, id: string, label: string, run: () => void): void => {
    socCollector.withTrigger(
      { phase: 'startOfCombat', source: { kind: 'system', id, label, side: 'player' }, trigger: 'startOfCombat', ...beatIdentity(policyKey) },
      run,
    );
  };
  const fleeting = s.fleetingVigor && (s.fleetingVigor.attack !== 0 || s.fleetingVigor.health !== 0) ? s.fleetingVigor : null;
  if (fleeting) {
    socBeat('system:startOfCombat:fleetingVigor', 'fleetingVigor', 'Fleeting Vigor', () => {
      const a = fleeting.attack * twilightMult;
      const h = fleeting.health * twilightMult;
      for (const m of player) {
        m.attack += a;
        m.health += h;
        socCollector.emit({
          type: 'statsChanged',
          target: { zone: 'board', uid: m.sourceUid, cardId: m.cardId, side: 'player' },
          attack: a, health: h, permanent: false, channel: 'ordinary',
        });
      }
    });
  }
  if (s.pendingCombatKeywords?.length) {
    const grants = s.pendingCombatKeywords;
    socBeat('system:startOfCombat:pendingKeywords', 'pendingKeywords', 'Banked keywords', () => {
      for (const grant of grants) {
        const m = player.find((p) => p.sourceUid === grant.uid);
        if (!m) continue; // its minion was sold or died — nothing to grant, and nothing to narrate
        if (!m.keywords.includes(grant.keyword)) m.keywords.push(grant.keyword);
        socCollector.emit({
          type: 'keywordChanged',
          target: { zone: 'board', uid: grant.uid, cardId: m.cardId, side: 'player' },
          keyword: grant.keyword, gained: true,
        });
      }
    });
  }
  if (s.pendingSCImps) {
    const impDef = CARD_INDEX['impscrap'];
    const room = Math.max(0, CONFIG.boardMax - player.length);
    const n = Math.min(s.pendingSCImps * twilightMult, room);
    socBeat('system:startOfCombat:pendingImps', 'pendingImps', 'Open the Gates', () => {
      for (let k = 0; k < n && impDef; k++) {
        player.push({ cardId: 'impscrap', attack: impDef.attack + (s.impBuff?.attack ?? 0), health: impDef.health + (s.impBuff?.health ?? 0), keywords: [...impDef.keywords], golden: false });
        socCollector.emit({
          type: 'cardSummoned',
          target: { zone: 'board', cardId: 'impscrap', index: player.length - 1, side: 'player' },
          cardId: 'impscrap', deliveryKey: 'summon.appear',
        });
      }
    });
  }
}

/**
 * The PLAYER side's run-level combat context — one symmetric `CombatSideState` (~45 scalers), built from the
 * run state and shared by the real fight + the odds probe. PURE: reads `s`, spends nothing. Reads none of the
 * engine-only keys a replay `ShopView` strips (`SHOP_VIEW_EXCLUDED_KEYS`), so the replay viewer's odds backfill
 * can rebuild an old recording's player side from its last shop frame (pinned by `replayOdds.test.ts`).
 */
export function playerCombatSideState(s: RunState): CombatSideState {
  // Pack Leader: Beasts you PLAYED this turn (frozen for combat), threaded into simulate like spellsThisTurn.
  // ONE per-tribe map (2026-09-18, Bicycle Bob): the Beast and Spirit scalars are read off it, never re-counted.
  const tribesPlayed = tribesPlayedThisTurn(s);
  const beastsPlayed = tribesPlayed.beast ?? 0;
  const spiritsPlayed = tribesPlayed.spirit ?? 0; // Kindled Sprite
  return combatSide({
    // The run's PINNED set — every random pick in combat narrows to this. Without it a Set-1 run could be
    // handed a Set-2 card (owner report 2026-07-27: Badgington's Slaughter, Sea Urchin's Discover). `all`
    // rather than `buyable`, because a legitimate pick can be a non-buyable card of the set.
    poolIds: poolOf(s).all.map((c) => c.id),
    spellsThisTurn: s.spellsThisTurn,
    shopSpellsThisTurn: s.shopSpellsThisTurn ?? 0, // Cinderchef's Rally (live in combat from here)
    firstSpellThisTurnId: s.firstSpellThisTurnId, // Comet Conductor's Rally copies it (player-only)
    spellsCast: s.spellsCast,
    rubyCasts: s.rubyCasts ?? 0, // Vaultkeeper's umbrella (text); rides to the enemy side via the snapshot
    revelerX: s.revelerX ?? 0, // Set 3 Spirits: the shared Reveler value (text)
    deathrattles: s.deathrattlesTriggered,
    spellPowerAtk: spellAttackBonus(s),
    wildHuntGrown: s.runeWildHuntGrown ?? 0, // Wild Hunt's permanent escalation resumes where it left off
    spellPowerHp: spellHealthBonus(s),
    undeadAtk: s.undeadAttackBonus,
    undeadHp: s.undeadHealthBonus,
    undeadBuyAtk: s.undeadBuyAtk ?? 0,
    impAtk: s.impBuff?.attack ?? 0,
    conductorBuff: s.conductorBuff ?? 0, // CONDUCTOR: carry the run's snowball so a mid-fight Shout re-fire pays it
    orchestralImproves: s.orchestralImproves ?? 0, // ORCHESTRAL: the improves so far
    impHp: s.impBuff?.health ?? 0,
    fodderConsumedAtk: s.fodderConsumedThisTurn?.attack ?? 0,
    fodderConsumedHp: s.fodderConsumedThisTurn?.health ?? 0,
    beastBuyAtk: s.beastBuyAtk ?? 0,
    beastsPlayed,
    spiritsPlayed,
    tribesPlayed,
    ...(s.tribeUnionPlays && Object.keys(s.tribeUnionPlays).length > 0 ? { tribeUnionPlays: { ...s.tribeUnionPlays } } : {}), // War Colt: the run tally
    ...(s.cardTribes ? { cardTribes: s.cardTribes } : {}), // Rune of Drakko: a mid-fight summon of a re-typed card keeps its types
    cardsBoughtThisTurn: s.cardsBoughtThisTurn ?? 0,
    magneticAtk: s.magneticBuyAtk ?? 0,
    magneticHp: s.magneticBuyHp ?? 0,
    // `rubyStatBonus`, not the raw accumulator: Rune of the Spellstone folds the run's SPELL power into
    // every Ruby (2026-08-14). Folding it once HERE is what makes combat-played Rubies inherit it without
    // the combat side needing to know the rune exists — `rubyBonusFor` reads this value verbatim.
    rubyBonus: rubyStatBonus(s),
    tier: s.tier,
    tribes: s.tribes,
    cardBuffs: s.cardBuffs ?? {},
    // Set 2 — the spell ids in hand at combat start, in hand order (Vault Curator copies the left-most).
    handSpellIds: s.hand.filter((c) => CARD_INDEX[c.cardId]?.spell).map((c) => c.cardId),
    // Bucky: the Ales cast during the shop phase that JUST ENDED. Read live rather than from a banked
    // field — `faceOmen` builds this side BEFORE `resolveCombat` does the per-turn reset, so
    // `alesCastThisTurn` is exactly "the brewing you just did". Banking it first put the payout a whole
    // turn late (owner report 2026-08-07: 3 Ales paid 0 that combat and only landed the combat after).
    alesLastTurn: s.alesCastThisTurn ?? 0,
    spellEscalation: { attack: s.frontToBackBonus, health: s.frontToBackBonusH },
    lastSpellCastId: s.lastSpellCastId,
    rememberedSpellIds: s.rememberedSpellIds ?? [], // Runesnout Archivist's journal
    spellhide: s.spellhidePending ?? [], // Rune of Spellhide's Start-of-Combat re-casts
    growthBonus: s.growthBonus ?? 0, // Rune of Living Growth: combat Growth casts pay the improved value
    whisperImprove: s.whisperImprove && Object.keys(s.whisperImprove).length > 0 ? { ...s.whisperImprove } : undefined, // Set 3 Whispers: a combat Runebind (Whaloo) casts at the run's improved value
    // SHOUTS IN REAL TIME (R-REALTIME-03): what a Shout re-fired mid-fight reads. Built BEFORE the per-turn reset,
    // so these are the Shop turn that just ended (Baby Gastrid's Gold, Recaller's last spell). COUNTED Gold (Big Spender).
    goldSpentThisTurn: countedGoldSpentThisTurn(s),
    cardsPlayedThisTurn: s.playedThisTurn?.length ?? 0, // Kringle / Striker fired in combat (R-ROOMWORKS-02)
    unusedEquipment: unusedEquipmentCount(s), // Shredder fired in combat
    lastSpellThisTurnId: s.lastSpellThisTurnId,
    squirlScoutBuff: s.squirlScoutBuff ?? 0, // Squirl Scout's snowball
    // Rope Wrangler's Echo summons a random hand MINION with its live stats (buffs + gilding intact).
    // `locked`: a tier/Gold/next-turn-locked card rides along (it can still be buffed and read) but no
    // combat summon may take it to the board.
    handMinions: s.hand
      .filter((c) => { const d = CARD_INDEX[c.cardId]; return !!d && !d.spell && !d.ruby; })
      .map((c) => ({ uid: c.uid, cardId: c.cardId, attack: c.attack, health: c.health, keywords: c.keywords, golden: c.golden, ...(handCardLocked(s, c) ? { locked: true } : {}) })),
    // R-HAND-GRANT-SUMMON-01: the free hand slots, so a minion granted mid-fight is summonable only while it would
    // fit the real hand at settle (every held card counts: spells and Rubies too).
    handRoom: Math.max(0, handCap(s) - s.hand.length),
    // Set 2 — Elderhorn's chosen mode(s), so its tribe-scoped trigger multipliers apply in the fight.
    beastHuntExtra: s.beastHuntExtra ?? 0,
    beastRitualExtra: s.beastRitualExtra ?? 0,
    questMods: { ...questCombatMods(s), ...ancientCombatMods(s) }, // the hero's Ancient mods too (they ride the snapshot this fight is captured into, R-SYMMETRY-01)
    pendingQuests: buildPendingCombatQuests(s),
  });
}

/** Player-only one-fight overrides (Pre-emptive Assault's strike-first, the tutorial's forced order). Pure. */
export function playerCombatConfig(s: RunState): CombatConfig {
  return {
    playerAttacksFirst:
      (s.attackFirstNext ?? false) || (s.mode === 'tutorial' && !!s.tutorialAttackFirst?.[s.wave - 1]), // Forthcoming strike, or a tutorial round that forces the player to swing first
    forceEnemyFirstTargetCard:
      s.mode === 'tutorial' ? (s.tutorialForceEnemyTarget?.[s.wave - 1] || undefined) : undefined,
    // Rallying Offensive left this config on 2026-10-07: it is the per-side `questMods.rallyDouble` now, so a
    // served snapshot of this board doubles its Rallies too. `simulate` still honours the legacy flag.
  };
}

/**
 * Enter the combat phase around a resolved `s.lastCombat`: flip the phase. The tail of `faceOmen`, shared with the
 * deferred-fight landing in `resolveCombat`. (Until 2026-10-07 this also spent Marked Target and rewound Fleeting
 * Vigor's pre-baked surge into opening events; both moved into `simulate` — `bankedOpeners.ts` — so they apply to
 * either side, and the banks are spent at `settleCombat`.)
 */
function enterCombat(s: RunState, _prep: PreparedCombatSide): void {
  s.combatSettled = false; // a fresh combat — its outcome hasn't been applied yet
  s.phase = 'combat';
}

/**
 * Land a deferred self-play fight on the run that parked its prepared side (balance bot B1, 2026-09-15). The
 * result is THIS seat's perspective of the one authoritative `simulate()` (the runner mirrors it for the seat
 * that fought as `enemy`). The damage is charged here — armor absorbs first, exactly as the lobby's `hit()` —
 * because a lobby-mode run's own `settleCombat` deliberately leaves Resolve to the table.
 */
function landDeferredFight(s: RunState, fight: DeferredFight): void {
  const prep = s.pendingCombatSide!;
  s.lastCombat = fight.result;
  enterCombat(s, prep);
  s.pendingCombatSide = undefined;
  // DUOS REAL-TIME TEAM EFFECTS (R-DUOS-RUNES-02; owner: "needs to work in combat + recruit and show the cards in real
  // time"): the fight's gifts to the teammate are queued the moment it LANDS, each tagged with its carry index, and the
  // client ships each one when its replay reaches that `teamSend` beat (or once the fight is over, a reconnect or a
  // skip). Settle then skips them, so a gift is sent exactly once whatever the playback did.
  if (s.duos) {
    (fight.result.playerShoutCarry?.teamEffects ?? []).forEach((t, i) => { if (t.mate) queueTeamEffect(s, t.effect, i); });
  }
  const left = Math.max(0, fight.damageTaken);
  const fromArmor = Math.min(s.armor, left);
  s.armor -= fromArmor;
  s.resolve = Math.max(0, s.resolve - (left - fromArmor));
}

/**
 * LOBBY MODE: settle the whole ROUND from the player's fight.
 *
 * The player's fight is authoritative and just happened, so both sides' damage reads straight off that ONE
 * result, then the other three pairings resolve. Combat is not symmetric (the winner flips 22% of the time when
 * the sides are swapped), so re-simulating the player's fight from the opponent's chair would contradict the
 * replay they just watched.
 *
 * DEFERRED TO THE END-COMBAT BUTTON (owner ask 2026-07-31). This used to run inside `settleCombat`, i.e. the
 * moment the replay finished — so the rail showed the table's new health, the eliminations and your NEXT
 * opponent while you were still looking at the fight you had just watched. It now runs on `resolveCombat`, the
 * action behind "return to shop", so the round's consequences land when the player asks to see them.
 *
 * Idempotent via `lobbySettledRound`: settling twice would resolve the other pairings a second time and charge
 * every seat twice for one round.
 */
function settleLobbyRound(s: RunState, result: CombatResult): void {
  if (!s.lobby) return; // practice carries a lobby too (2026-07-31) — the machinery keys on its presence
  // VERSUS (2026-10-14): its two-seat lobby is a DISPLAY of the server match (`versus/lobbyView.ts`), rebuilt by the
  // client; the server owns every seat's Health and Armor and the end, so the table is never settled here.
  if (s.mode === 'versus') return;
  if (s.lobbySettledRound === s.lobby.round) return;
  s.lobbySettledRound = s.lobby.round;
  s.lobby = settleRunLobbyRound(
    { ...s.lobby, seats: s.lobby.seats.map((x) => ({ ...x })), encounters: [...s.lobby.encounters] },
    result,
  );
  const me = s.lobby.seats[0]!;
  // PRACTICE invulnerability: the player's seat shrugs the round off — health restored to what it was going in,
  // never eliminated. The other seven seats fight and die normally, so the lobby still runs its course.
  // Practice OPTIONS (2026-08-24): `health: 'normal'` opts OUT of this — the seat takes real damage and can be
  // eliminated like any lobby seat, falling through to the ordinary seat→run sync below.
  if (s.mode === 'practice' && s.practiceConfig?.health !== 'normal') {
    me.resolve = s.resolve;
    me.armor = s.armor;
    me.alive = true;
    me.placement = undefined;
    return;
  }
  // The seat's health becomes the run's, so the HUD and every health-aware effect read the number that actually
  // matters. The ordinary damage path in `settleCombat` is explicitly skipped for lobby mode, so this is the
  // only writer and there is no double-charge.
  s.resolve = Math.max(0, me.resolve);
  s.armor = Math.max(0, me.armor);
}

/** Apply a resolved combat's outcome and advance to the next wave — or end the run. */
function settleCombat(s: RunState, result: CombatResult): void {
  // DEEP SLUMBER: a run-wide gain this settle lands on a card it just granted is part of that card's arrival, not a gain
  // of a held minion; only the cards held when the fight ended are doubled.
  const heldAtSettle = new Set(s.hand.map((c) => c.uid));
  const settleGain = (c: BoardCard, source: string, a: number, h: number): void => {
    if (heldAtSettle.has(c.uid)) addBuff(c, source, a, h);
    else withoutDeepSlumber(() => addBuff(c, source, a, h));
  };
  // Record this wave's result for the end-screen W-L-W summary (every combat, win or lose).
  s.history.push(result.result);
  // Loss-streak tracking (matchmaking softener): a loss extends the streak; a WIN breaks it and re-arms the
  // once-per-streak softener. A draw neither extends nor breaks — it just doesn't stop the bleeding.
  if (result.result === 'lose') s.lossStreak = (s.lossStreak ?? 0) + 1;
  else if (result.result === 'win') { s.lossStreak = 0; s.streakSoftened = undefined; }
  // HENCHMAN decay (owner spec 2026-08-03): the hero's henchman gets cheaper every round — WIN −3 Gold,
  // LOSS −2. A draw decays −2 as well (assumption: the spec keys the two named outcomes, and "every round"
  // means the price always moves; a draw is a non-win). Accrued even before any hero carries a henchman —
  // the counter is inert until `henchmanOffer` reads it, and this keeps the decay retroactively correct for
  // heroes that gain one mid-development. Settle runs once per combat (combatSettled guards), so no double tick.
  s.henchmanDiscount = (s.henchmanDiscount ?? 0) + (result.result === 'win' ? 3 : 2);
  // Dupes: "Win N rounds" advances on a won combat.
  if (result.result === 'win') advanceQuests(s, (o) => o.event === 'winRound');
  // The Author's Hand compound objective: its Echo + Rally halves accrue from this combat's tallies (its Shout
  // half accrues from recruit-phase plays).
  bumpAuthorsHand(s, 'echo', result.playerDeathrattles);
  bumpAuthorsHand(s, 'rally', result.playerRallies ?? 0);
  // THE CROSS-PHASE SHOUT TALLY (balance 9/23, owner: "make sure this and all trackers like this work in combat
  // too and carries count through both"). Combat Shout FIRES (`battlecryTriggered` per fire — Ryme / Dawnclaw /
  // Sovereign re-fires, parting cries, Drakko repeats) come home here and feed every "Shouts you trigger"
  // tracker the shop feeds at its reducer boundary: the Shout quest objectives, Bane's Presence, the Author's
  // Hand Shout half. The `shout` THRESHOLD runes (the Chorus, Hoardcalling) were already advanced INSIDE the
  // fight from their shop ticks (`QuestCombatMods.shoutMeters`) and paid through `playerHandGrants`; only their
  // final ticks are written back, so the run's ONE counter continues into the next shop with no double count.
  const shoutFires = result.playerShoutFires ?? 0;
  if (shoutFires > 0) {
    for (let i = 0; i < shoutFires; i++) advanceQuests(s, (o) => o.event === 'shout');
    applyShoutsForShopBuff(s, shoutFires);
    bumpAuthorsHand(s, 'shout', shoutFires);
  }
  for (const m of result.playerShoutMeters ?? []) {
    const t = s.runeThresholds?.find((x) => x.sourceId === m.sourceId);
    if (t) t.tick = m.tick;
  }
  // Attribute this combat's player damage + mechanic procs into the run-wide tallies (→ MVP + most-triggered).
  accumulateContribution((s.runDamage ??= {}), (s.runProcs ??= {}), tallyCombat(result));
  // Accumulate this combat's player Deathrattles into the run-wide "this game" count (Grim scales off it).
  s.deathrattlesTriggered += result.playerDeathrattles;
  // Record who survived — read at the next shop start to fire a surviving Gravetwin's copied Echo.
  s.lastSurvivorCardIds = result.playerSurvivorCardIds;
  // Persist per-instance combat state (Kennelmaster's Avenge permanently improves its
  // summon buff for the rest of the run), keyed back to the originating board card.
  if (result.playerSummonBonus) {
    for (const { sourceUid, bonus } of result.playerSummonBonus) {
      const card = s.board.find((c) => c.uid === sourceUid);
      if (card) card.summonBonus = bonus;
    }
  }
  // Sergeant: persist its Deathrattle HP-grant accrual (seeded value + this combat's Attack-gain
  // improvements) so the bonus is permanent across fights — keyed back to the originating board card.
  if (result.playerHpGrantBonus) {
    for (const { sourceUid, bonus } of result.playerHpGrantBonus) {
      const card = s.board.find((c) => c.uid === sourceUid);
      if (card) card.hpGrantBonus = bonus;
    }
  }
  // Archmagus Guel: persist his on-board spell tally (seeded + this combat's casts) so combat casts count
  // permanently toward his per-instance improvement — keyed back to the originating board card.
  if (result.playerSpellProgress) {
    for (const { sourceUid, progress } of result.playerSpellProgress) {
      const card = s.board.find((c) => c.uid === sourceUid);
      if (!card) continue;
      card.spellProgress = progress;
      // Spirit Pup: combat spell casts count toward its transform too — swap the form now if the carried-back
      // tally reached `at` (the recruit half only swaps on a SHOP cast, so combat progress would otherwise stall
      // at ≥`at` without transforming). Keeps the instance's stats / golden / buffs — only the identity changes.
      const t = CARD_INDEX[card.cardId]?.effects.find((e) => e.do === 'spellCastTransform')?.params as { at?: number; into?: string } | undefined;
      if (t?.into && CARD_INDEX[t.into] && progress >= (t.at ?? 10)) {
        card.cardId = t.into;
        card.spellProgress = undefined;
      }
    }
  }
  // PUMMEL (Han Gover, Goldvein): the damage meter's carry-back — the LIFETIME tally (seeded + this fight's
  // hits) lands on the run card whole, so the shop badge reads `total mod X` (47 → 7/40) and the next fight
  // seeds from it (carry-over ruling 2026-09-21: "it needs to carry over from turn to turn and combat to shop").
  // The Ales themselves already came home through `playerHandGrants` above. A body that dealt nothing is not
  // reported and keeps whatever the card carried.
  if (result.playerDamageMeters) {
    for (const { sourceUid, total } of result.playerDamageMeters) {
      const card = s.board.find((c) => c.uid === sourceUid);
      if (card) card.damageDealt = total > 0 ? total : undefined;
    }
  }
  // Tara → Taragosa: accumulate this combat's stat-grants; at the `ascendAt` threshold, ascend the board card
  // to its `ascendInto` form (keeping its stats / golden / buffs — only the identity changes, like Spirit Pup).
  if (result.playerAscendCount) {
    for (const { sourceUid, count } of result.playerAscendCount) {
      const card = s.board.find((c) => c.uid === sourceUid);
      if (!card) continue;
      card.ascendProgress = (card.ascendProgress ?? 0) + count;
      const def = CARD_INDEX[card.cardId];
      if (def?.ascendAt && def.ascendInto && card.ascendProgress >= def.ascendAt && card.cardId !== def.ascendInto) {
        evolveBoardCard(card, def.ascendInto); // the ONE run-side evolve (a minion Quest's `evolve` reward uses it too)
      }
    }
  }
  // QUEST (minion keyword): each tracking body's counter comes home (a body that died reports what it counted before
  // dying). A Quest the fight filled EVOLVES its board card now; any other reward is paid at the next Shop's start.
  carryBackMinionQuests(s, result.playerMinionQuests);
  settleMinionQuests(s, { shop: false, tripleReward: grantGoldenDiscover, shown: true });
  // Permanent mid-combat gains carry back to the run board (recorded as a buff so the inspect view shows
  // the source), win or lose. `engraved` comes from the *combat* minion's live keywords — so a minion
  // Engraved only at Start of Combat (Taurus's neighbor) carries its gains back and is labelled "Engraved",
  // even though its run-board card never had the EG keyword. A non-Engraved carrier got Flowing Monk's gift.
  if (result.playerPermaBuffs) {
    for (const { sourceUid, attack, health, engraved, ruby, label } of result.playerPermaBuffs) {
      const card = s.board.find((c) => c.uid === sourceUid);
      if (!card) continue;
      // Taragosa's Heir amplifies stat gains from ALL sources — combat included. It's Engraved, so its combat
      // gains reach here; multiply its carry-back ×2 (golden ×3) so combat matches its recruit-phase amplifier.
      const mult = card.cardId === 'taragosaheir' ? (card.golden ? 3 : 2) : 1;
      // 'Ruby' keeps the inspect breakdown honest AND makes the gain visible to Deepdelve Paragon next fight,
      // which looks for exactly that source. A self-authored permanent gain (Kindled Sprite's Rally, 2026-09-18)
      // carries its own `label` so the ledger names the card.
      addBuff(card, ruby ? 'Ruby' : (label ?? (engraved ? 'Engraved' : 'Flowing Monk')), attack * mult, health * mult); // R-ENGRAVE-05: a kept gain's own label wins; 'Engraved' is only the legacy fallback (old results / replays)
    }
  }
  // ENGRAVED KEYWORDS (owner 2026-10-21, R-ENGRAVE-03): "if a minion is engraved and gains ward, they gain that ward
  // permanently, so they would carry it back from combat." The primary body's combat-gained keywords land on its run
  // card for good, win or lose. A keyword the card already holds is not added twice; a Resilient Ward brings its Ward.
  if (result.playerPermaKeywords) {
    for (const { sourceUid, keywords } of result.playerPermaKeywords) {
      const card = s.board.find((c) => c.uid === sourceUid);
      if (!card) continue;
      for (const k of keywords) {
        if (!card.keywords.includes(k)) card.keywords = [...card.keywords, k];
        // A REGAINED temporary keyword (owner 2026-10-21: "if it re-gained in a 'legit' way it should carry back"): the
        // card already shows it, but only for one fight. Drop the temporary mark so the strip below (Maw's Ward, Lord
        // of the Risen's Rise) or the next Start of Turn (a Whisper keyword) leaves it in place for good.
        if (k === 'DS' && card.tempShield) card.tempShield = false;
        if (k === 'R' && card.tempReborn) card.tempReborn = false;
        if (card.whisperKeywords?.includes(k)) {
          const rest = card.whisperKeywords.filter((w) => w !== k);
          card.whisperKeywords = rest.length > 0 ? rest : undefined;
        }
      }
      if (card.keywords.includes('RW') && !card.keywords.includes('DS')) card.keywords = [...card.keywords, 'DS'];
    }
  }
  // Set 2 — Rubies gained IN COMBAT (Rikk's Rally, Gemline's Avenge): mint them into hand now, baked with the
  // run's live rubyBonus (identical to a shop-minted Ruby).
  // R-RUBY-03: Gem Sage paid for every one of these LIVE, mid-fight (its own Rubies are in `playerRubyGrantIds`), so
  // the three combat Ruby mints run with the Sages held.
  // R-MINIONQUEST-RUBIES-01: a Quest already counted each of these Rubies mid-fight (its tally moved on the Ruby's beat
  // and came home through `carryBackMinionQuests`), so the three combat Ruby mints hold the `rubies` count.
  if (result.playerRubyGrants) withMinionQuestKindHeld('rubies', () => withGemSagesHeld(() => mintRubies(s, result.playerRubyGrants!)));
  // RANDOM Rubies won in combat (Kobe's Pummel, owner Ruby batch 2026-09-24): the TYPE was drawn in combat (so the
  // replay flew the real Ruby); the mint is here, one at a time, with the live Ruby strength.
  withMinionQuestKindHeld('rubies', () => withGemSagesHeld(() => { for (const id of result.playerRubyGrantIds ?? []) mintRubies(s, 1, id); }));
  // Set 2 — Ruby STRENGTH gained in combat (Veinbreaker's Avenge "buff your Rubies"): raise the run's rubyBonus
  // AND grow every held Ruby — the same effect as the recruit-phase `rubyStatGain`.
  if (result.playerNextTurnSpellCopies) {
    // Scalefeather Echoes fired this combat → arm the copy for NEXT turn. `s.wave` is still this combat's wave
    // at settle (advanceCombat increments it later), so `s.wave + 1` is exactly next turn — the same "next
    // turn" marker Hourglass Reserve uses. Multiple Scalefeathers sum; the earliest activation wave wins so a
    // pending copy is never dropped.
    const prev = s.nextTurnSpellCopies;
    s.nextTurnSpellCopies = {
      activateWave: prev ? Math.min(prev.activateWave, s.wave + 1) : s.wave + 1,
      count: (prev?.count ?? 0) + result.playerNextTurnSpellCopies,
    };
  }
  // Demon Horse's Rally: the Shop buff it earned in combat lands on the run-wide tavern channel, so it applies
  // to every future offer rather than evaporating with the fight.
  if (result.playerWildHuntGrown != null && result.playerWildHuntGrown > (s.runeWildHuntGrown ?? 0)) {
    s.runeWildHuntGrown = result.playerWildHuntGrown; // Wild Hunt: this fight's growth is permanent
  }
  if (result.playerTavernBuyGain) {
    s.tavernBuyBonus.atk += result.playerTavernBuyGain.attack;
    s.tavernBuyBonus.hp += result.playerTavernBuyGain.health;
    // Provenance: the fight says who raised it (Rune of Reinvestment, Rune of Remains, a Demon Horse…); a result
    // without the per-source split (an older replay) is credited as one "Combat" line.
    const sources = result.playerTavernBuyGainSources ?? { Combat: result.playerTavernBuyGain };
    for (const [name, v] of Object.entries(sources)) { creditShopBuffSource(s, name, v.attack, v.health); starformFollowShopBuff(s, v.attack, v.health, name); heldFollowShopBuff(s, v.attack, v.health, name); } // the Starform banks it too (rule 6)
  }
  if (result.playerRubyBonusGain && (result.playerRubyBonusGain.attack > 0 || result.playerRubyBonusGain.health > 0)) {
    const g = result.playerRubyBonusGain;
    const b = s.rubyBonus ?? { attack: 0, health: 0 };
    s.rubyBonus = { attack: b.attack + g.attack, health: b.health + g.health };
    for (const card of s.hand) if (CARD_INDEX[card.cardId]?.ruby) { card.attack += g.attack; card.health += g.health; }
  }
  // A combat-refired "get N Rubies" Shout: the REAL mint (rubyBonus baked in — the bonus gain above lands
  // first deliberately — Candle Conduit fired, hand cap respected), not a plain hand grant.
  if (result.playerRubyMints) withMinionQuestKindHeld('rubies', () => withGemSagesHeld(() => mintRubies(s, result.playerRubyMints!)));
  // ROPE WRANGLER no longer EATS the card it summons (owner report 2026-08-08: "summons a minion and then
  // you don't have it next turn"). Its printed text is "Echo: summon a random minion from your hand" — it
  // never says the card is spent, and the summoned body is a combat-only body like every other summon, so
  // the hand card survives the fight. `playerHandSummoned` still rides back (the replay and any future
  // consumer can see WHICH cards fought); it simply no longer deletes them.
  void result.playerHandSummoned;
  // Cards a combat effect added to the hand land in the hand for the next recruit, win or lose — capped by
  // the hand limit. This is the single channel for ALL in-combat card grants: a SPECIFIC card (Arcane Weaver →
  // a Spirit Fire copy) AND a RANDOM card already picked in combat (Sporebat's spell, Ryme re-firing Sea Urchin
  // / Black Belt Brian — the `toHand` event showed the real card flying). Each carries the run's per-card
  // enchant + Undead bond and leaves the shared pool (both no-ops for spells), matching a normal conjure.
  // R-HAND-GRANT-SUMMON-01: the run card each landed grant became, by the uid the fight's combat hand knew it as —
  // so a mid-fight hand buff on a granted card (below) lands on the card that arrived.
  const landedGrants = new Map<string, BoardCard>();
  if (result.playerHandGrants) {
    // Crypt Broker (R-REALTIME-03): the grants at these indices arrived mid-fight; their Echo fires now, out of
    // combat, on the arrived card (the Shop half's "trigger it"). A grant the hand cap refused triggers nothing.
    const echoAt = new Set(result.playerShoutCarry?.handEchoes ?? []);
    // ANCIENT OF DEATH × Braum: the grants at these indices are "a random GILDED minion" (gilded as they land).
    const gildAt = new Set(result.playerShoutCarry?.handGilds ?? []);
    // ANCIENT OF BONDS × Flash: the grants at these indices are EXACT copies (the body's stats, keywords and Gilded).
    const exactAt = new Map((result.playerShoutCarry?.handExact ?? []).map((x) => [x.idx, x]));
    // Tamby in combat (Set 3 Whispers): a copied gilded Whisper keeps its multiplier.
    const whisperMultAt = new Map((result.playerShoutCarry?.handWhisperMults ?? []).map((x) => [x.idx, x.mult]));
    result.playerHandGrants.forEach((cardId, i) => {
      const def = CARD_INDEX[cardId];
      if (!def || s.hand.length >= handCap(s)) return;
      const cb = cardBuff(s, cardId);
      const card: BoardCard = {
        uid: `b${s.uidSeq++}`,
        cardId: def.id,
        tribe: def.tribe,
        ...conjuredStats(s, def, cb),
        keywords: [...def.keywords],
        golden: false,
      };
      s.hand.push(card);
      landedGrants.set(handGrantUid(i), card);
      takeFromPool(s, cardId);
      if (gildAt.has(i) && !def.spell) gildMinion(card, s);
      const exact = exactAt.get(i);
      if (exact && !def.spell) Object.assign(card, { attack: exact.attack, health: exact.health, keywords: [...exact.keywords], golden: exact.golden });
      if (echoAt.has(i)) fireHandCardEcho(s, card);
      const wm = whisperMultAt.get(i);
      if (wm && wm > 1 && def.whisper) card.whisperMult = wm;
    });
  }
  // R-HAND-02 (owner 2026-09-09): "cards buffed in hand are always permanent" — a hand card a combat effect
  // buffed keeps the buff, applied here exactly as a recruit-phase hand buff would be (`addBuff`, so the
  // inspect panel attributes it). Matched by uid: a hand card summoned OUT mid-fight (Rope Wrangler) is no
  // longer in the hand and simply finds nothing. The label is the granting body's card name when the combat
  // uid resolves against the fight's initial snapshot, else the generic 'Combat'.
  if (result.playerHandBuffs) {
    for (const b of result.playerHandBuffs) {
      const card = s.hand.find((c) => c.uid === b.uid) ?? landedGrants.get(b.uid);
      if (!card) continue;
      // A hand card that grew ITSELF (Goldilox: source = its own uid) names itself (R-PROV-01).
      const srcId = b.source ? (b.source === b.uid ? card.cardId : result.initial.player.find((m) => m.uid === b.source)?.cardId) : undefined;
      // An Engraved hand copy's kept gain names its own original source (R-GRIFF-ENGRAVED-01).
      withoutDeepSlumber(() => addBuff(card, b.label ?? ((srcId && CARD_INDEX[srcId]?.name) || 'Combat'), b.attack, b.health)); // the fight already doubled it (`buffHand`)
    }
  }
  // Rune of the Trophy: the first friendly minion to Slaughter this combat arrives as a plain base-stat
  // copy in hand for the next shop (the same conjure shape as playerHandGrants above — run enchants +
  // tribe bonds apply; a full hand forfeits it).
  if (result.playerSlaughterCopy) {
    const def = CARD_INDEX[result.playerSlaughterCopy];
    if (def && s.hand.length < handCap(s)) {
      const cb = cardBuff(s, def.id);
      s.hand.push({
        uid: `b${s.uidSeq++}`,
        cardId: def.id,
        tribe: def.tribe,
        ...conjuredStats(s, def, cb),
        keywords: [...def.keywords],
        golden: false,
      });
    }
  }
  // Skullblade: permanent run-wide spell power gained from its combat Deathrattle (+Attack to your
  // spells), win or lose. Folds into spellAttackBonus / spellHealthBonus from now on, so every future
  // stat spell + its display picks it up. Stacks across combats.
  if (result.playerSpellPower) {
    s.spellBonus ??= { attack: 0, health: 0 };
    s.spellBonus.attack += result.playerSpellPower.attack;
    s.spellBonus.health += result.playerSpellPower.health;
  }
  // Grave Knit: a combat death permanently buffs the Grave Knit card type run-wide (+3/+2 to every
  // Grave Knit — board, hand, and future copies), win or lose. Mirrors Ritualist's Fodder enchant;
  // multiple deaths stack (each carried entry already sums this combat's firings).
  if (result.playerCardBuffs) {
    for (const { cardId, attack, health } of result.playerCardBuffs) {
      buffCardTypeRunWide(s, cardId, attack, health, CARD_INDEX[cardId]?.name ?? cardId);
    }
  }
  // Burial Imp: Fodder queued by its combat Deathrattle drops into the next tavern (a Demon eats it there).
  if (result.playerFodderGrants) {
    (s.pendingTavern ??= []).push(...Array(result.playerFodderGrants).fill('fred'));
  }
  // Pit Supplier: Fodder scheduled across the next several shops → merge index-for-index into fodderSchedule.
  if (result.playerFodderSchedule) {
    s.fodderSchedule ??= [];
    result.playerFodderSchedule.forEach((n, i) => { if (n > 0) s.fodderSchedule![i] = (s.fodderSchedule![i] ?? 0) + n; });
  }
  // Ryme re-firing an ECONOMY battlecry in combat (Soulfeeder's Fodder, Hoarder's Gold, Demonic Anomaly's shop
  // buff, a gain-a-minion) couldn't run in the pure fight — replay each through its recruit factory now, with
  // full RunState access. Recorded once per re-fire in combat, so Drakko's doubling is already baked in.
  // Since R-REALTIME-03 (owner 2026-09-26) ONLY the SHOP-ONLY Shouts land here (`SHOP_ONLY_SHOUTS`: a Starform, a
  // Shop meal, a Shop slot, Orbit, a Consume): they fired live in the fight (their line, every Shout counter), and
  // the Shop part applies now, once, acting as the re-fired body's own run card (`uid`).
  if (result.playerDeferredBattlecries) {
    for (const { cardId, golden, uid } of result.playerDeferredBattlecries) replayEconomyBattlecry(s, cardId, golden, uid);
  }
  // SET 3 DESIGN PASS: Starform growth banked in the fight (the Heralding Star, Stellar Echoes' graft …) lands now that
  // the Shop exists: AFTER the deferred Shop-only Shouts, so a combat Star Seed's creation is there to take it. No
  // Starform = nothing (exactly as in the Shop).
  for (const g of result.playerStarformGain ?? []) buffStarform(s, g.attack, g.health, g.source);
  // SHOUTS IN REAL TIME (R-REALTIME-03): the run-state grants Shouts made AT THE MOMENT they fired in combat (each
  // was logged live). Folded in exactly once here; nothing is replayed as a Shout.
  if (result.playerShoutCarry) {
    const c = result.playerShoutCarry;
    if (c.nextSpellExtraCasts) s.nextSpellExtraCasts = (s.nextSpellExtraCasts ?? 0) + c.nextSpellExtraCasts; // Nimbus
    if (c.nextSpellBonus) { // Sugarnova
      const prev = s.nextSpellBonus ?? { attack: 0, health: 0 };
      s.nextSpellBonus = { attack: prev.attack + c.nextSpellBonus.attack, health: prev.health + c.nextSpellBonus.health };
    }
    if (c.grimoireMult) s.grimoireMult = Math.max(s.grimoireMult ?? 0, c.grimoireMult); // Living Grimoire
    if (c.squirlScoutBuff) s.squirlScoutBuff = (s.squirlScoutBuff ?? 0) + c.squirlScoutBuff; // Squirl Scout
    if (c.conductorBuff) s.conductorBuff = (s.conductorBuff ?? 0) + c.conductorBuff; // Conductor: the improvement keeps (owner 2026-10-24)
    if (c.orchestralImproves) s.orchestralImproves = (s.orchestralImproves ?? 0) + c.orchestralImproves; // Orchestral: so do its improves
    // DUOS-ONLY CARDS (R-DUOS-CARDS-01): a combat body's team effects (an Echo, a combat Shout re-fire, a combat cast).
    // This run's half lands now; the teammate's half queues on the pass channel. Outside Duos the teammate half drops.
    // A mate half already queued when the fight LANDED (the real-time path, R-DUOS-RUNES-02) is never queued twice.
    const early = new Set((s.duos?.outbox ?? []).filter((e) => e.wave === s.wave && e.combatIdx != null).map((e) => e.combatIdx!));
    (c.teamEffects ?? []).forEach((t, i) => {
      if (t.self) applyOwnTeamEffect(s, t.effect);
      if (t.mate && !early.has(i)) queueTeamEffect(s, t.effect);
    });
    settleDuosMeters(s, c); // Shoutful Bounty / Echoing Results: the fight's final tick + payouts come home
    for (const b of c.runShopBuffs ?? []) applyRunShopBuff(s, b.attack, b.health, b.source, b.cardId); // Contract Butcher / Malphas
    for (const id of c.shopSpellHalves ?? []) applyShopSpellHalf(s, id); // Storm Chaser's split Veinstorm (owner 2026-10-10)
    // Set 3 Whispers (Whaloo, 2026-10-14): Runebind cast in combat improved PERMANENTLY. The carry holds the fight's END
    // totals (seeded from this run), so the run rises to them; never lowered.
    for (const [id, total] of Object.entries(c.whisperImprove ?? {})) {
      const map = (s.whisperImprove ??= {});
      if (total > (map[id] ?? 0)) map[id] = total;
    }
    for (const e of c.copiedEchoes ?? []) { // Gravetwin re-fired in combat (R-TARGET-06): the copy lands on its run card
      const gt = s.board.find((b) => b.uid === e.uid);
      if (!gt) continue;
      gt.copiedEcho = e.effects.map((x) => ({ ...x, ...(x.params ? { params: { ...x.params } } : {}) }));
      if (e.name) gt.copiedEchoName = e.name;
    }
  }
  // Imp King / Brood Matron Avenge: their in-combat Imp buffs are permanent — accrue them into the run-wide
  // Imp buff so future Imps (next fights) inherit them.
  // Rune of Overflow: fold the combat's permanent board buff onto the board. "Your minions" is the board only, never
  // the hand (R-RUNE-OVERFLOW-SHOP-01, player report 2026-12-25).
  if (result.playerBoardBuffGain) {
    const g = result.playerBoardBuffGain;
    for (const c of s.board) settleGain(c, 'Overflow', g.attack, g.health);
  }
  if (result.playerImpBuffGain) {
    // REPLACED, not mutated — same reason as `buffImpsRunWide`: the UI's live-text memos key on `impBuff` by
    // reference, so an in-place bump never reached the printed Imp stats (owner report 2026-08-19).
    const prevImp = s.impBuff ?? { attack: 0, health: 0 };
    s.impBuff = {
      attack: prevImp.attack + result.playerImpBuffGain.attack,
      health: prevImp.health + result.playerImpBuffGain.health,
    };
    // ...and the Imps you already hold get it too: the aura is BAKED into stored stats (like `buffImpsRunWide`),
    // so an Imp on the board or in hand was left behind by the bump alone (owner bug 2026-09-30, Impossible Todd:
    // "they receive the buff everywhere"). Their combat-time copy of the buff never carried back, so this is the
    // one and only time a held Imp is paid.
    const { attack, health } = result.playerImpBuffGain;
    for (const c of [...s.board, ...s.hand]) if (CARD_INDEX[c.cardId]?.imp) settleGain(c, 'Imp Aura', attack, health);
  }
  // Right Hand Hank's Echo: grow the run's right-most Shop-slot accumulator (the same total Market Tormentor
  // feeds). The next shop roll's applyShopRefreshed re-lands it on the right-most offer.
  if (result.playerRightmostSlotBuff) {
    s.rightmostSlotBuff = {
      attack: (s.rightmostSlotBuff?.attack ?? 0) + result.playerRightmostSlotBuff.attack,
      health: (s.rightmostSlotBuff?.health ?? 0) + result.playerRightmostSlotBuff.health,
    };
  }
  // Rune of Beastial Swarm: the Avenge(2) improvement raised the per-death buff amount — persist it.
  if (result.playerBeastialSwarmLevel) s.beastialSwarmLevel = result.playerBeastialSwarmLevel;
  // Rune of Packcraft (owner rework 2026-09-23): every friendly summon grew the per-summon grant — persist the
  // grown level so the next fight's first summon starts from it ("improve this permanently").
  if (result.playerPackcraftLevel) s.packcraftLevel = { ...result.playerPackcraftLevel };
  // Chorus Engine's Rally: its Attachment enchant is permanent and reaches them "wherever they are" — the
  // same contract Scrap Herald's Battlecry already has, so it is applied the same way rather than through a
  // second, subtly different path. Combat could only touch the UNWELDED Attachments still on the field; this
  // catches the welded hosts, the ones sitting in hand, and every future copy via the aura.
  if (result.playerMagneticBuffGain) {
    const { attack, health } = result.playerMagneticBuffGain;
    for (const card of [...s.board, ...s.hand]) {
      if (card.keywords.includes('M')) settleGain(card, 'Chorus Engine', attack, health);
    }
    s.magneticBuyAtk = (s.magneticBuyAtk ?? 0) + attack;
    s.magneticBuyHp = (s.magneticBuyHp ?? 0) + health;
  }
  // Bane (combat, via Ryme's battlecry replays): its run-wide Fodder enchant is permanent — apply it the
  // same way the recruit-phase Bane does, so every Fodder (board, hand, future copies) keeps the gain.
  if (result.playerFodderBuffGain) {
    buffFodderRunWide(s, result.playerFodderBuffGain.attack, result.playerFodderBuffGain.health, 'Bane');
  }
  // Soulsman: permanent max-Gold gained from its Avenge in combat (uncapped, like Nadja's Gold Font).
  // grantMaxGold is Soulsman-only, so playerMaxGoldGain IS Soulsman's contribution — tally it run-wide
  // for the "gained X Gold" metric shown on the card.
  if (result.playerMaxGoldGain) {
    // ABOVE THE CAP (R-COFFERS-EVERY-EOT-01 sibling): into `maxGoldBonus`, never the natural `maxEmbers` curve, whose
    // turn-start growth would eat any raise that pushes into the cap (Soulsman, Bone Taxer, Rune of Soul Taxes).
    s.maxGoldBonus = (s.maxGoldBonus ?? 0) + result.playerMaxGoldGain;
    s.soulsmanGold = (s.soulsmanGold ?? 0) + result.playerMaxGoldGain;
  }
  // ANCIENTS × Warden (a no-op unless the run has them): Fortune's Gold per friendly Ward break, Genesis' count.
  ancientAfterCombat(s, result);
  // Bounty Bot: one-time Gold granted into the next shop (added to the next turn's starting Gold).
  if (result.playerBonusGold) {
    s.bonusEmbersNextTurn = (s.bonusEmbersNextTurn ?? 0) + result.playerBonusGold;
  }
  // Gryphon: free shop rerolls banked from taking damage in combat.
  if (result.playerFreeRolls) {
    s.freeRolls += result.playerFreeRolls;
  }
  if (result.playerGuaranteedAttachments) {
    s.guaranteedAttachmentShops = (s.guaranteedAttachmentShops ?? 0) + result.playerGuaranteedAttachments;
  }
  // Taragosa: spells cast IN combat permanently bump the run's spellsCast — so they count toward
  // spell-count payoffs just like tavern spells. Guel's improvement is per-instance now (spells cast
  // while HE is on board), so combat casts also tick the on-board Guels' `spellProgress` — he was on
  // the board for the fight, so they count for him (parity with the old run-wide counter).
  if (result.playerSpellsCast) {
    s.spellsCast += result.playerSpellsCast;
    for (const c of s.board) {
      if (CARD_INDEX[c.cardId]?.effects.some((e) => e.do === 'spellCastBuffOthers' || e.do === 'spellCastImproveSelf')) {
        c.spellProgress = (c.spellProgress ?? 0) + result.playerSpellsCast;
      }
    }
  }
  // Discover spells cast mid-fight (Quil / Sporebat / a taught Pup): the modal can't open in combat, so the
  // cast carried back and the real pick queues here, exactly as a hand cast would have queued it.
  // A DISCOVER spell cast mid-combat grants a RANDOM pick from its pool (owner ruling 2026-08-08) — it no
  // longer opens the Discover UI at settle. The offer is still BUILT by the real `openDiscover` (same pools,
  // same tier rules, same rng stream), but the choice is rolled rather than asked, and the pick lands through
  // the exact take path a clicked Discover uses (`takeDiscoverPick`), so stat conjury and pool bookkeeping
  // can't drift from the interactive path.
  if (result.playerDiscoverCasts) {
    for (const id of result.playerDiscoverCasts) {
      if (oweCoreSpell(s, id)) continue; // the Shard Weaver's own spells pay in the next Shop
      const d = CARD_INDEX[id];
      const spec = d ? discoverSpecFor(s, d) : undefined;
      if (!spec) continue;
      openDiscover(s, { ...spec });
      if (s.discover && s.discover.length > 0) {
        const rng = makeRng(s.rngCursor);
        const pick = rng.int(s.discover.length);
        s.rngCursor = rng.state();
        takeDiscoverPick(s, pick);
      }
      // Clear the offer state whether or not a pick landed — nothing here may leave a modal open.
      s.discover = undefined;
      s.discoverLockTier = undefined; s.discoverLockGold = undefined; s.discoverLockWave = undefined;
      s.discoverBorrowed = undefined; s.discoverGolden = undefined; s.discoverSetStats = undefined; s.discoverExtraCasts = undefined;
    }
  }
  // Shop-buff spells cast mid-fight: a one-time buff for the NEXT shop (the `nextShopBuff` channel).
  if (result.playerNextShopBuff) {
    s.nextShopBuff ??= { attack: 0, health: 0 };
    s.nextShopBuff.attack += result.playerNextShopBuff.attack;
    s.nextShopBuff.health += result.playerNextShopBuff.health;
  }
  // Front to Back improved itself mid-fight (Quil casting it). The STATS that cast handed out were temporary
  // like any combat buff and are already gone; the SPELL keeps what it learned (owner ruling 2026-08-07), so
  // the escalation lands on the run here and the next hand cast grants the improved value.
  if (result.playerSpellEscalationGain) {
    s.frontToBackBonus += result.playerSpellEscalationGain.attack;
    s.frontToBackBonusH += result.playerSpellEscalationGain.health;
  }
  s.fxEscalationPreview = undefined; // the display preview retires — the real gain just landed above
  s.fxSpellPowerPreview = undefined; // ditto: `playerSpellPower` was applied above
  s.fxSpellsCastPreview = undefined; // ditto: `playerSpellsCast` was applied above
  s.fxFriendlyDeathPreview = undefined; // Cindara's live Avenge tracker retires — a new fight re-counts from 0
  s.fxBladeAttacksPreview = undefined; // Gorun's live counter retires — `bladeAttacks` already banked the real total
  s.fxScoutPreview = undefined; // Squirl Scout's live snowball retires — `playerShoutCarry.squirlScoutBuff` banks the real growth
  s.fxConductorPreview = undefined; // Conductor's too — `playerShoutCarry.conductorBuff` banked the player's real growth
  s.fxOrchestralPreview = undefined; // and Orchestral's (`playerShoutCarry.orchestralImproves`)
  // Permanent Undead attack AURA gained in combat (Karthus's on-kill, Deathswarmer re-fired by Ryme) —
  // stack into undeadBuyAtk AND apply to all current run-board Undead immediately so they benefit without
  // being re-bought. One 'Undead Aura' row, as every other rise (the source varies, the aura is one).
  if (result.playerUndeadBuyAtkGain) {
    const gain = result.playerUndeadBuyAtkGain;
    s.undeadBuyAtk = (s.undeadBuyAtk ?? 0) + gain;
    for (const c of [...s.board, ...s.hand]) {
      if (isTribeNatural(c, 'undead')) addBuff(c, UNDEAD_AURA_ROW, gain, 0); // a Unity body folds the Aura instead
    }
  }
  // Elderhorn refired in combat: extra BEAST trigger fires, stacked into the run exactly as its shop half does.
  if (result.playerBeastExtraGain) {
    if (result.playerBeastExtraGain.hunt) s.beastHuntExtra = (s.beastHuntExtra ?? 0) + result.playerBeastExtraGain.hunt;
    if (result.playerBeastExtraGain.ritual) s.beastRitualExtra = (s.beastRitualExtra ?? 0) + result.playerBeastExtraGain.ritual;
  }
  // Watcher's Lantern of Souls (combat): raise the run-wide Undead aura (+Attack/+Health everywhere) — the
  // same `undeadAttackBonus`/`undeadHealthBonus` channel a shop-cast Lantern uses, so it shows and behaves
  // identically on the run board.
  if (result.playerUndeadAuraGain) {
    s.undeadAttackBonus += result.playerUndeadAuraGain.attack;
    s.undeadHealthBonus += result.playerUndeadAuraGain.health;
  }
  // ── Quests: combat-phase objectives + combat-armed reward carry-backs ─────────────────────────────────
  // Advance combat objectives (attack / summonCombat / slaughter / deathrattle) from this fight's tally, +N,
  // tribe-narrowed. Completing here applies the reward straight into the post-combat state (grants → hand).
  const handBeforeQuests = s.hand.length;
  advanceCombatQuests(s, result);
  // A combat-completed quest may have granted a card to hand — if so, check for a triple (your 3rd copy → golden).
  if (s.hand.length > handBeforeQuests) checkTriples(s);
  // Decoy Sigil / Weaken were spent on the fight that just resolved — clear the banks.
  s.pendingDecoys = undefined;
  s.pendingWeaken = undefined;
  s.pendingSkeletons = undefined; // Overflowing Crypt: one fight only
  // Rune of Slaying (owner change 2026-07-31, second pass): kills BANK across combats — every 6th pays a
  // minion of the board's dominant type into hand (the same resolver Reinforcing Ale uses). Replaces the
  // max-Gold-per-Slaughter shape entirely; the leftover progress carries in `runeSlayingKills`.
  // RUNE OF ASHEN PAYROLL: 3 Imps summoned in a fight pays 4 Gold into next turn's opening, ONCE per combat
  // however far past the threshold the fight went ("Once per combat" is printed on the rune). Settled here off
  // the carried Imp tally rather than inside the sim, the same shape Rune of Slaying uses just below.
  // RUNE OF LIVING GROWTH, the combat half (owner ruling 2026-08-07: combat counts too). Every Growth a
  // MUSHY created during the fight ticks the improver at settle — read off the `toHand` events, whose
  // `source` is the granting body's uid, resolved against the starting board plus mid-fight summons so a
  // resummoned Mushy counts. Its shop grants tick live in the grant factories; this is the missing half.
  if (s.runeLivingGrowth) {
    const bodies = new Map<string, string>();
    for (const m of result.initial.player) bodies.set(m.uid, m.cardId);
    for (const e of result.events) if (e.type === 'summon' && e.side === 'player') bodies.set(e.minion.uid, e.minion.cardId);
    const grown = result.events.filter((e) =>
      e.type === 'toHand' && e.side === 'player' && season1ForkBase(e.cardId) === 'growth' // the Season 1 fork too
      && e.source && bodies.get(e.source) === 'd2_scalefeather').length;
    // +1 per Growth per copy held (recurring family, owner 2026-08-27).
    if (grown > 0) { procRuneId(s, 'rune_living_growth'); s.growthBonus = (s.growthBonus ?? 0) + grown * runeStacksOf(s, 'rune_living_growth'); }
  }
  // ── Set 3 batch 2 (2026-09-16) combat carry-backs ──
  // RUNE OF THE GRAVE ORBIT: +a/+h to the Starform for each friendly UNDEAD that Rose — the `reborn` events of
  // player-side Undead (the starting board plus mid-fight summons; a board-full Rise that stayed dead emits none).
  // Needs a Starform standing after the fight; × copies held.
  if (s.runeGraveOrbit) {
    const undead = new Set<string>();
    for (const m of result.initial.player) if (defIsTribe(CARD_INDEX[m.cardId], 'undead')) undead.add(m.uid);
    for (const e of result.events) if (e.type === 'summon' && e.side === 'player' && defIsTribe(CARD_INDEX[e.minion.cardId], 'undead')) undead.add(e.minion.uid);
    const rose = result.events.filter((e) => e.type === 'reborn' && undead.has(e.target)).length;
    if (rose > 0 && hasStarform(s)) {
      procRuneId(s, 'rune_grave_orbit');
      const go = runeStacksOf(s, 'rune_grave_orbit');
      buffStarform(s, s.runeGraveOrbit.attack * rose * go, s.runeGraveOrbit.health * rose * go, 'Grave Orbit');
    }
  }
  // RUNE OF THE LAST TOOL: the graft's combat Echo logged a `questTrigger` carry-back per Equip minion that died
  // (`srcCard` = the dying card, stamped by the simulator on every factory emit); its own `equip` effect names the
  // Equipment to bank free for next turn. The badge already pulsed on the event.
  for (const e of result.events) {
    if (e.type !== 'questTrigger' || e.flag !== 'runeLastTool' || e.side !== 'player') continue;
    const eq = equipmentOf(CARD_INDEX[e.srcCard ?? '']);
    if (eq && !(s.equipmentFreeNextTurn ??= []).includes(eq.id)) s.equipmentFreeNextTurn.push(eq.id);
  }
  // Rune of Ashen Payroll (owner 2026-08-11): 1 Gold next turn for EACH Imp summoned in combat — no threshold,
  // no once-per-combat cap. The armed flag just needs to be truthy.
  if (s.questFlags?.runeAshenPayroll) {
    procRune(s, 'runeAshenPayroll');
    s.bonusEmbersNextTurn = (s.bonusEmbersNextTurn ?? 0) + (result.playerImpsSummoned ?? 0);
  }
  // ── HERO TALLIES (owner batch 2026-08-23). Accumulated UNCONDITIONALLY, not gated on wielding the power.
  // A run can adopt Tempest or Blade Mastery mid-run through Mimic / Void / Power Shifter, and a tally that
  // only started on adoption would open at zero — printing a threshold the player had in fact already passed,
  // and (for Mimic, which re-picks every turn) resetting whenever they wielded something else for a round.
  // Counting always is both cheaper and the only version that reads honestly.
  if (result.playerQuestTally?.slaughter) s.tempestKills = (s.tempestKills ?? 0) + result.playerQuestTally.slaughter;
  if (result.playerQuestTally?.attack) s.bladeAttacks = (s.bladeAttacks ?? 0) + result.playerQuestTally.attack;
  if (result.playerHoardGain) {
    // REPLACED, not mutated — the same reference-identity rule `impBuff` documents above: the live-text memos
    // key on this object, so an in-place bump would never reach the printed Whelp stats.
    const prev = s.hoardWhelpBuff ?? { attack: 0, health: 0 };
    s.hoardWhelpBuff = {
      attack: prev.attack + result.playerHoardGain.attack,
      health: prev.health + result.playerHoardGain.health,
    };
    // CINDARA × GENESIS (owner 2026-12-05): "It keeps growing with Hoard." A Cindara Whelp on the Shop board (played from
    // hand) grew for the fight as a combat buff; it keeps that growth for good. One in hand already grew through `buffHand`.
    for (const c of s.board) {
      if (c.cardId === 'cindarawhelp') addBuff(c, 'Hoard', result.playerHoardGain.attack, result.playerHoardGain.health);
    }
  }
  // Set 3 rune batch 3 (owner 2026-09-25): the RUNNING meters. Combat already paid every trip it crossed (it was
  // seeded with this progress); settle advances the run's progress by the fight's friendly attacks / deaths, the
  // same counts combat ticked on, so the next fight and the badge continue from where this one stopped.
  if (s.questFlags?.runeCombatativeRubies) {
    s.runeCombatativeTick = ((s.runeCombatativeTick ?? 0) + (result.playerQuestTally?.attack ?? 0)) % COMBATATIVE_RUBIES_ATTACKS;
  }
  if (s.questFlags?.runeBodyCounting) {
    s.runeBodyCountTick = ((s.runeBodyCountTick ?? 0) + (result.playerDeaths ?? 0)) % BODY_COUNTING_DEATHS;
  }
  pocketDeaths(s, result.playerDeaths ?? 0); // MERRIN: the fight's friendly deaths join Pocket Magic's running count
  // SET 3 DRAGON RUNES (Basic): what the fight grew comes home. Rune of Borrowed Flame's improve is permanent; Rune of Spell Tempering's
  // meter advances by the fight's Whisper casts (its payouts already landed live, through the spell-power carry).
  if (s.questFlags?.runeBorrowedFlame && result.playerShoutCarry?.borrowedFlameGain) {
    s.runeBorrowedFlame = borrowedFlameValue(s) + result.playerShoutCarry.borrowedFlameGain;
  }
  // Warm-Up (Set 2 batch, 2026-11-12): the side-wide Pummel tally comes home (its payout already banked live).
  if (s.questFlags?.runeWarmUp && result.playerShoutCarry?.warmUpDealt !== undefined) s.runeWarmUpDealt = result.playerShoutCarry.warmUpDealt;
  // Season 1 Golden Handshake: a combat Gild improved it for the rest of the game.
  if (s.questFlags?.runeGoldenHandshake && result.playerShoutCarry?.season1HandshakeImproves !== undefined) s.season1HandshakeImproves = result.playerShoutCarry.season1HandshakeImproves;
  // RUNE OF SEQUENCING: the fight advanced the run's ONE sequence (and already paid its copies through
  // `playerHandGrants`); only the final sequence comes home, so the next Shop continues it with no double count.
  if (s.questFlags?.runeSequencing && result.playerShoutCarry?.runeSequence) s.runeSequence = [...result.playerShoutCarry.runeSequence];
  // WIZENED GEMS: the fight advanced the run's ONE count (and already paid its Rubies and its Ruby power through their own
  // carries); only the final count comes home.
  if (s.questFlags?.runeWizenedGems && result.playerShoutCarry?.wizenedGemsTick !== undefined) s.runeWizenedGemsTick = result.playerShoutCarry.wizenedGemsTick;
  if (s.questFlags?.runeSpellTempering && result.playerShoutCarry?.whispersCast) {
    s.runeSpellTemperingTick = ((s.runeSpellTemperingTick ?? 0) + result.playerShoutCarry.whispersCast) % SPELL_TEMPERING_PER;
  }
  if (s.questFlags?.runeSlaying && result.playerQuestTally?.slaughter) {
    s.runeSlayingKills = (s.runeSlayingKills ?? 0) + result.playerQuestTally.slaughter;
    // `SLAYING_KILLS` (5 — owner balance 2026-09-23, was 6) is the ONE threshold: the badge's x/N reads the same
    // constant, so the countdown the player watches is the number this loop pays on.
    while (s.runeSlayingKills >= SLAYING_KILLS) {
      procRune(s, 'runeSlaying'); // one per payout — 10 kills is two fires, and banking below the threshold is none
      s.runeSlayingKills -= SLAYING_KILLS;
      grantTopTypeMinion(s);
    }
  }
  // Pack Mentality's "Improve this" (owner ruling 2026-09-28, R-AURA-03): the LEVEL it grew this combat carries
  // back onto the quest — never onto the Beasts themselves (Beast buffs are combat-only; The Old Hunt and Beastial
  // Swarm no longer carry anything back at all).
  if (result.playerBeastBuyAtkGain || result.playerBeastBuyHpGain) {
    const pack = packMentalityOf(s);
    if (pack) {
      pack.attack = (pack.attack ?? 0) + (result.playerBeastBuyAtkGain ?? 0);
      pack.health = (pack.health ?? 0) + (result.playerBeastBuyHpGain ?? 0);
    }
  }
  // Pack Mentality: grow any scaling tribe auras by this combat's tally of their trigger event.
  growScalingAuras(s, result);
  // (Random spell/minion grants — Sporebat, Ryme re-firing Sea Urchin / Black Belt Brian — are now picked in
  //  combat and added above via playerHandGrants, so the real card animates in. No separate settle pick.)
  // Cassen's Collision: bank this combat's enemy kills; every 5 grants a minion of the board's most
  // common tribe (then spends 5). A failed grant (full hand / no tribe) keeps the kills banked for later.
  // Flash: the copy itself was granted INSIDE the fight (via `playerHandGrants`, so it flew to hand as it was
  // earned — owner ask 2026-08-17: real-time, not at resolution). Settle only spends the claim, and spends it
  // whether or not a body was available, so a fight with no kills cannot bank it for a later one.
  if (s.flashPick && hasPower(s, 'firstOrLast')) s.flashPick = undefined;
  if (hasPower(s, 'collision')) {
    s.cassenKills += result.enemyDeaths;
    while (s.cassenKills >= 5) {
      if (!grantTopTypeMinion(s)) break;
      s.cassenKills -= 5;
    }
  }
  // LOBBY / TUTORIAL: the seat already took this hit (with the lobby's own cap and stall pressure) and the run
  // was synced to it above, so applying it again here charges the player twice — visible as the HUD reading 2
  // lower than the table for the same fight. A tutorial or Gauntlet carries a lobby too, so each is excluded for the same reason.
  //
  // LOBBY-FAMILY (lobby / tutorial / practice on `normal` health): the SEAT owns health, and the table settles
  // later — at `resolveCombat` — so the eliminations, every seat's new health and your next opponent appear
  // together when you choose to leave the fight. That grouping is deliberate, but it also left YOUR OWN number
  // frozen at its pre-combat value all the way back to the shop (owner report 2026-08-25: the health number
  // doesn't change until returning to shop). Apply the player's own hit HERE, the moment the replay settles,
  // via the same shared `playerLossDamage` the loss counter animates and the same armor-first order the seat's
  // `hit()` uses — so when `settleLobbyRound` later syncs `s.resolve = me.resolve` it lands on the identical
  // number: nothing jumps, and nothing is charged twice (the seat damages its own pools from the same inputs).
  //
  // PRACTICE INVULNERABILITY is excluded on purpose: there `settleLobbyRound` restores the seat FROM the run
  // (`me.resolve = s.resolve`), so damaging the run here would leak into the seat and undo the invulnerability.
  // VERSUS (owner 2026-10-26, R-VERSUS-HEALTH-01: "move the normal lobby mode health/damage system to versus"): the
  // authoritative resolver charged the lobby's capped damage, Armor first, to the pools it owns, and stamped this
  // seat's (Duos: its team's) result with them. The run lands on them HERE, as the replay settles (the lobby's own
  // timing for your number), so the Health box, the rail and the server never disagree. A result from before
  // 2026-10-26 (the hearts era) carries none, and nothing moves.
  //
  // ONE IMPLEMENTATION (R-SPECTATE-HEALTH-LOSS-01): every branch above lives in `settleVitals`, which the watch screen
  // reads at its own strike impact too. `seatSeed` is set exactly when the lobby hit applies (lobby family, not
  // Versus, not invulnerable Practice).
  const vitals = settleVitals(s, result);
  const seed = vitals.seatSeed;
  if (s.lobby && seed) {
    // The RUN's pools are authoritative going INTO the hit: the seat was seeded from them once at creation and
    // otherwise only ever loses, so anything that RAISED them during the shop — Mend's "set Armor to 5", a
    // Resolve grant — lived on the run alone, and `settleLobbyRound`'s seat→run write-back snapped it straight
    // back to the stale seat value one round later (owner report 2026-09-10: "Mend's Armor falls off after a
    // turn"). Re-seed seat 0 from the run HERE, before either side is charged, so the seat's `hit()` and the
    // run's hit below start from the same number and the later write-back is a no-op.
    s.lobby = { ...s.lobby, seats: s.lobby.seats.map((x, i) => (i === 0 ? { ...x, resolve: seed.resolve, armor: seed.armor } : x)) };
  }
  s.resolve = vitals.resolve;
  s.armor = vitals.armor;
  // Maw of the Pit's one-combat Divine Shield is spent — strip the temp DS so it doesn't carry to the
  // next fight (consuming again re-arms it). Same for Lord of the Risen's one-combat Rise (temp R).
  for (const c of s.board) {
    if (c.tempShield) {
      c.keywords = c.keywords.filter((k) => k !== 'DS');
      c.tempShield = false;
    }
    if (c.tempReborn) {
      c.keywords = c.keywords.filter((k) => k !== 'R');
      c.tempReborn = false;
    }
    // Bloodlust is a one-combat mark — spent by the fight that just resolved (both the immune swing and its
    // welded Rally).
    if (c.bloodlust) c.bloodlust = false;
    if (c.bloodlustRally) c.bloodlustRally = false;
    // Parting Cry / Closed Casket are ONE-COMBAT marks too — spent by the fight they were bought for, whether
    // or not the body actually died in it.
    if (c.partingCry) c.partingCry = false;
    if (c.closedCasket) c.closedCasket = false;
  }
  // The side-wide one-combat spell banks are spent the same way (Solid Ground's remaining charges included —
  // an unspent charge does not roll into the next fight).
  s.solidGroundLeft = undefined;
  s.solidGroundStat = undefined;
  s.containFirstEnemySummon = undefined;
  s.stolenInitiative = undefined;
  // Pre-emptive Assault + Rallying Offensive are spent — each override covers exactly one fight.
  s.attackFirstNext = false;
  s.rallyDoubleNext = false;
  // …and the Start-of-Combat banks, which until 2026-10-07 were spent at End Turn, BEFORE the board snapshot was
  // captured (which is why a served board lost them). They now stay armed through the fight and lapse here.
  s.markEnemyRightmostTaunt = false;
  s.fleetingVigor = undefined;
  s.pendingCombatKeywords = undefined;
  s.pendingSCImps = undefined;
  s.combatSettled = true;
}

/** Advance past a settled combat: the terminal check (gameover / victory), else roll the next wave. */
function advanceCombat(s: RunState): void {
  // Practice runs the SAME fixed course as Ascent (`courseRounds`), so the HUD reads identically — it just
  // can't be lost (health is unlimited, so the resolve<=0 check never fires) and settles into a practice
  // summary instead of a scored victory. Ends when the course is done, regardless of W/L.
  // Both practice end-caps below are ONLY for the invulnerable case (`health` unlimited): a player who cannot die
  // needs a run length. With `health: 'normal'` the run ends by real elimination / the lobby finishing, so skip
  // them and let it run the full lobby (owner ask 2026-08-24).
  const practiceInvulnerable = s.mode === 'practice' && s.practiceConfig?.health !== 'normal';
  // The invulnerable player never earns an elimination placement (and the identical-board bots stalemate), so
  // stamp a WIN-BASED placement onto their seat as the run ends — else the end screen falls back to "alive
  // count" and a dominant run reads as dead-last (owner bug 2026-08-24).
  const endPractice = (): void => {
    s.phase = 'gameover';
    if (s.lobby) s.lobby.seats[0]!.placement = practicePlayerPlacement(s.lobby);
  };
  // The SCENE BUILDER sandbox is an invulnerable practice-bots lobby (2026-09-09) with NO curtain: a dev rig
  // has no run length — it ends only when its lobby does (every bot dead, or the stalemate backstop).
  const curtained = practiceInvulnerable && s.sandbox !== true;
  if (curtained && s.wave >= CONFIG.courseRounds) {
    endPractice();
    return;
  }
  // PRACTICE-lobby curtain: the player can't die (invulnerable), so the run ends after round 15 unless the
  // lobby already finished (every bot dead = the practice "win", handled by the lobby check below).
  if (curtained && s.lobby && !s.lobby.finished && s.wave >= 15) {
    endPractice();
    return;
  }
  // A lobby seat's Resolve is the LOBBY's to manage; the run's own copy is bookkeeping and must not end it.
  // The run ends when the PLAYER'S SEAT is knocked out, whatever the lobby does afterwards.
  if (s.lobby && s.mode !== 'versus') { // VERSUS: its display lobby never ends the run; the server match does
    if (playerEliminated(s.lobby) || s.lobby.finished) {
      s.phase = 'gameover';
      // An invulnerable practice run that ends here (its bot table actually resolved) still needs the win-based
      // placement rather than the just-cleared seat placement.
      if (practiceInvulnerable) s.lobby.seats[0]!.placement = practicePlayerPlacement(s.lobby);
      return;
    }
  } else if (s.resolve <= 0 && s.mode !== 'versus') { // VERSUS: the match (server) ends the game, never Resolve
    s.phase = 'gameover';
    return;
  }

  // Course complete (A1): a run plays a fixed course of `courseRounds` rounds; survive them all and the
  // run is done — the record IS the score, whatever it is. The just-fought round's result is already in
  // history. The only early exit is Resolve 0 (handled above); you never "win early" by a win count.
  // A LOBBY seat has no course clock: the lobby ends by elimination, with no fixed round count, so the seat
  // must keep shopping and scaling for as long as the lobby lasts. Without this a bot seat froze at wave 17
  // and every late round was fought with a stale board — the exact pacing failure the prototype measured.
  // Tutorial (and Gauntlet) are excluded alongside lobby/practice: each carries a lobby and ends by the lobby's round cap (above),
  // never by the 17-round course clock.
  if (s.mode !== 'practice' && s.mode !== 'lobby' && s.mode !== 'tutorial' && s.mode !== 'gauntlet' && s.mode !== 'versus' && s.wave >= CONFIG.courseRounds) { // VERSUS ends by knockouts, server-side
    s.phase = 'victory';
    return;
  }

  // Advance to the next wave (handoff A.1 step 5).
  s.wave += 1;
  // START OF TURN BEATS (R-SOT-BEAT-01, owner 2026-09-27: "yes they all need their own beat"): every Start of Turn
  // source below runs through `recordSotBeat`, which DIFFS what it changed into its own beat on `sotBeatFx` for the
  // Shop to play after the return wipe. Read-only: nothing here draws from the RNG or changes what the source does.
  // Labelled with the WIELDED power that fires (R-HERO-POWER-REPLACED-01): a Mimic wearing Chaos Bond shows "Chaos
  // Bond", not "Mimicry". Falls back to the native power's name (Cassen's pending Commission keeps her label).
  const heroSource = (kind?: HeroPowerKind): SotBeatSource => ({ kind: 'hero', id: s.heroId, label: (kind && activePowers(s).find((p) => p.kind === kind)?.name) || getHero(s.heroId).power.name });
  const runeSource = (id: string): SotBeatSource => ({ kind: 'rune', id, label: RUNE_INDEX[id]?.name ?? id });
  const runeKindSource = (kind: string): SotBeatSource => runeSource(s.runeIdByKind?.[kind] ?? kind);
  // Grow toward the cap (10) but never DROP maxEmbers — so Nadja / Mana Font bonuses that pushed it
  // past the cap persist instead of being clamped away each wave.
  s.maxEmbers = Math.max(s.maxEmbers, Math.min(CONFIG.embersCap, s.maxEmbers + CONFIG.embersPerWave));
  // Money Bot & co. raise the effective max above the base curve while on the board — added on
  // top of the cap (a deliberate economy card), recomputed each turn so selling it removes it.
  // Hoarder's Battlecry banks bonus Gold for this turn (consumed now).
  s.embers = s.maxEmbers + (s.maxGoldBonus ?? 0) + boardManaBonus(s) + (s.bonusEmbersNextTurn ?? 0);
  s.bonusEmbersNextTurn = 0;
  // Hazard Pay (Set 2 batch, 2026-11-12): after a LOST combat, 3 Gold + a free Refresh, as this Shop opens (its own beat).
  if (s.questFlags?.runeHazardPay && s.lastCombat?.result === 'lose') recordSotBeat(s, runeSource('rune_hazard_pay'), () => hazardPayTurnStart(s, true));
  s.heroReady = true;
  s.heroReady2 = true; // Void's second power recharges on the same clock
  s.heroUsesThisTurn = 0; // Fibbsy's twice-per-turn budget refills
  // Tutorial: a scripted shop reads roll 0 (the turn-start offer) each new wave. Reset before the wave's shop
  // rolls so the first roll of the turn serves the authored initial offer, refreshes then advancing 1, 2, …
  if (s.tutorialShopScript) s.tutorialShopRoll = 0;
  // Cassen: a commission that has come due pays out as this shop opens. Checked AFTER the wave bump, so
  // `dueWave` names the turn the reward actually lands on.
  // An Ancient that pays extras on the payout names the beat for itself, so its proc plays on it (R-FX-ANCIENT-PROC-01).
  const commissionSrc = (): SotBeatSource => ancientSotSource(s, heroSource('commission'), ['commissionBuffsBoard', 'commissionFreeRefreshes', 'commissionGrantsTierMinion', 'commissionPaysTwice']);
  if (s.commission && s.wave >= s.commission.dueWave) { const due = s.commission; recordSotBeat(s, commissionSrc(), () => payCommission(s, due)); }
  // Cassen × Ancient of Time (ancient pass 1): the second slot pays on its own beat (or moves up into the first slot).
  { const due2 = ancientTakeDueSecondCommission(s); if (due2) recordSotBeat(s, commissionSrc(), () => payCommission(s, due2, false)); }
  // SET 4 WHISPERS (owner 2026-10-13, R-WHISPER-02): last turn's Whisper grants come off now — kept through the fight
  // that just resolved, gone before anything this turn reads the board. Engraved never kept them (combat gains only).
  expireWhisperBuffs(s);
  // Pin the opponent match to the board you START the turn with, so it won't shift as you shop today.
  s.turnStartPower = s.board.reduce((sum, b) => sum + b.attack + b.health, 0);
  // PER-TURN-RESET BEGIN — Doc Bot's carry-over scan (docbot/carryOverScan.ts) parses the `s.<field> = …`
  // assignments between these markers to derive its subject list: every field cleared here is per-turn state
  // whose unspent value could carry meaning into the combat that just resolved (the War Drum bug class,
  // owner ruling 2026-08-26). Keep per-turn field clears INSIDE the markers; move a clear out only with a
  // scan-registry update.
  s.spellsThisTurn = 0; // Spirit Worgen's per-turn spell scaling resets each wave
  s.shopSpellsThisTurn = 0; // Cinderchef's Shop-spell tally resets each wave
  s.echoFirstUsedThisTurn = false; // Grave Contract's first-SHOP-Echo bonus re-arms each turn (see state.ts)
  // Set 2 — the per-minion "spells cast on this" counter is per TURN too (Mirrorwing / Runefire read "first
  // spell each turn"), so it clears with the rest. Cleared on hand cards as well: a minion can be bounced back
  // to hand and replayed, and a stale count would eat its first proc next turn.
  for (const c of [...s.board, ...s.hand]) {
    if (c.spellsOnThisTurn) c.spellsOnThisTurn = 0;
    if (c.rubiesOnThisTurn) c.rubiesOnThisTurn = 0; // Runefire counts Rubies landed on it per TURN too
    if (c.namedSpreadUsedThisTurn) c.namedSpreadUsedThisTurn = false; // Crash Course: "the first Star Crash on this each turn"
    if (c.whisperCopiedThisTurn) c.whisperCopiedThisTurn = false; // Tamby: "(Once per turn)" re-arms
    if (c.whisperKeptThisTurn && HUM_PER_TURN) c.whisperKeptThisTurn = 0; // Hum: "the first Whisper ... each turn" re-arms
    if (c.duosUses) c.duosUses = undefined; // DUOS (batch A): "(Once / Twice per turn)" team triggers re-arm
    if (c.lastingWordsUsedThisTurn) c.lastingWordsUsedThisTurn = undefined; // Rune of Lasting Words: "each Dragon each turn" re-arms
    // The per-instance "spells since placed" counter (Spellkeeper Drake, Ashscribe Whelp) is per-turn too
    // — clear both halves.
    if (c.boardSpellCount) c.boardSpellCount = 0;
    if (c.soldSeen) c.soldSeen = 0; // Voicekeeper: "each turn" — its per-instance sold counter resets
    if (c.teachTick) c.teachTick = 0; // Moonhowl Mentor: its per-instance teach latch re-arms
    if (c.boardFirstSpellId) c.boardFirstSpellId = undefined;
  }
  // A Mirrorwing / Crash Course sitting in the SHOP (a frozen or kept offer, or a Displacement-held body) counts its
  // "first Shop spell each turn" per instance too, so its counters re-arm with the board's (report 2026-10-23).
  for (const o of s.shop) {
    if (o.spellsOnThisTurn) o.spellsOnThisTurn = 0;
    if (o.namedSpreadUsedThisTurn) o.namedSpreadUsedThisTurn = false;
    if (o.held?.spellsOnThisTurn) o.held.spellsOnThisTurn = 0;
    if (o.held?.namedSpreadUsedThisTurn) o.held.namedSpreadUsedThisTurn = false;
  }
  s.playedThisTurn = []; // Pack Leader / Spirit Worgen: minions-played-this-turn resets each turn
  s.soldThisTurn = []; // Voicekeeper: minions-sold-this-turn resets each turn (symmetric with the above)
  s.moonhowlTeachesThisTurn = 0; // Moonhowl Mentor's per-turn teach cap resets (its Pups mint on the buy itself)
  s.goldSpentThisTurn = 0; // Patch Job's per-turn Gold-spent scaling resets each wave
  s.goldSpentExtraThisTurn = 0; // ...and Big Spender's extra count with it
  s.alesCastThisTurn = 0; // Chef Gary Toast's per-turn Ale tally resets each wave (Bucky read it at faceOmen)
  s.summonTauntsNextCombat = undefined; // Summoning Bulwark is for the NEXT combat only — spent or not, it lapses
  s.tavernBuyBonusTurn = undefined; // Merchant's Chorus: the THIS-TURN shop buff does not carry across the rollover
  for (const c of s.board) if (c.bredThisTurn) c.bredThisTurn = 0; // Brood Matron's shop breed cap resets per turn (owner ruling 2026-08-26)
  s.runeWarDrumUsedThisTurn = undefined; // Rune of the War Drum: its one charge comes back each turn
  s.openGraveUsedThisTurn = undefined;   // Rune of the Open Grave: the first Shop destroy of the new turn gains Rise
  s.shallowGravesUsedThisTurn = undefined; // Rune of Shallow Graves: the new turn's first Undead bought gains Rise
  s.requiemUsedThisTurn = undefined;      // Rune of Requiem: its 5 Aura rises a turn come back
  s.encoreUsedThisTurn = undefined;      // Rune of the Encore: the first Reveler sale of the new turn pays the hand
  s.welcomePartyUsedThisTurn = undefined; // Rune of the Welcome Party: the new turn's first Spirit is discounted again
  s.gemStarThisTurn = undefined;         // Rune of the Gem Star: the first 4 Rubies of the new turn feed the Starform
  s.hauntedHandThisTurn = undefined;     // Rune of the Haunted Hand: the first 5 hand gains of the new turn raise the Aura
  s.clearVoicesIds = undefined;          // Rune of Clear Voices: the turn's distinct Whispers count afresh
  s.clearVoicesPaid = undefined;         // …and its "Once per turn" re-arms
  s.openTreasuryUsed = undefined;        // Rune of the Open Treasury: the first spell bought of the new turn is copied
  // Batch-4 per-turn gates (Shared Pour / Aftermarket read "the first … each turn").
  s.sharedPourUsedThisTurn = undefined;
  s.lastOrdersArmed = undefined; // Last Orders (Cascades): "your next Ale THIS TURN" never outlives the turn
  s.aftermarketUsedThisTurn = undefined;
  // Aug-11 economy runes' per-turn latches.
  s.windowShopRolls = 0;
  s.restockUsedThisTurn = false;
  s.bargainBinUsedThisTurn = false;
  s.tradeInTribe = undefined;
  if (s.runeEchoedArrival?.firstEachTurn) s.runeEchoedArrival = { ...s.runeEchoedArrival, tick: 0 }; // Season 1: the new turn's first Echo minion
  s.collectorBoughtThisTurn = []; // Rune of the Collector: "3 minions in one turn" counts afresh (balance 9/23)
  s.consumeDoubleUsedThisTurn = false; // Bottomless Banquet re-arms each turn
  s.spellMultMark = 0; // Orivax: a new turn re-arms at the turn's first spell
  for (const t of s.runeThresholds ?? []) { t.usedThisTurn = false; if (t.resetEachTurn) t.tick = 0; } // oncePerTurn threshold runes re-arm; a per-TURN window (Deep Pockets, Rowdy Crowd) starts empty
  if (s.runeOpenMarket) s.runeOpenMarket.usedThisTurn = false; // the Open Market re-arms each turn
  // Set 3 batch 2 (2026-09-16) tranche-B per-turn latches.
  s.eventideUsedThisTurn = undefined;
  s.openConstellationUsedThisTurn = undefined;
  s.lastRitesUsedThisTurn = undefined;
  s.quickReleaseArmed = undefined;
  s.spellweavingCastsThisTurn = 0;
  s.counterrotationIds = undefined;
  s.equipmentActivationsThisTurn = 0;
  // Rune of the Last Tool: what last turn's Echoes banked is THIS turn's free list; the bank starts over.
  s.equipmentFreeThisTurn = undefined;
  if (s.equipmentFreeNextTurn?.length) s.equipmentFreeThisTurn = [...s.equipmentFreeNextTurn];
  s.equipmentFreeNextTurn = undefined;
  s.cardsBoughtThisTurn = 0; // Frenzied Excavator's per-turn cards-bought scaling resets each wave
  if (s.nextSellBonus) s.nextSellBonus = 0; // Quick Sale is a THIS-TURN bonus — expires unused at turn end
  // Funeral on Loan (owner 2026-07-31): the loan lasts ONE turn. A borrowed card that wasn't played stays in
  // hand (owner 2026-07-29 — it used to be discarded outright), and at the next turn the `borrowed` flag
  // clears: the die-on-play deal only applies the turn you Discovered it. From here on it plays as a perfectly
  // normal minion.
  for (const c of s.hand) if (c.borrowed) c.borrowed = undefined;
  s.pendingSummonBuff = undefined; // Wolvie's one-shot next-summon buff never carries past its shop turn
  if (s.scoutedNextOpponent) s.scoutedNextOpponent = undefined; // Farseer's Report: the scout is for one opponent — clear it as a new one is drawn
  for (const c of s.board) c.rubyRecvTick = 0; // Ruby Broker's per-turn Gold cap resets each wave
  s.attachmentsThisTurn = 0; // Tempering/Replication's "first Attachment each turn" gate resets each wave
  s.shoutsThisTurn = 0; // Rune of Refrain's Shout counter resets each wave
  s.shoutFiresThisTurn = 0; // Rune of Ancestral Roar's "Shouts you triggered this turn" (balance 9/23) resets each wave
  s.firstShoutUid = undefined;
  s.consumesThisTurn = 0; // Endless Appetite's "first Consume each turn" gate resets each wave
  s.firstSpellThisTurnId = undefined; // Rune of Recurrence's first-spell record resets each wave
  s.lastSpellThisTurnId = undefined; // Recaller's last-spell-this-turn record resets each wave
  s.firstShopSpellThisTurnId = undefined; // Rossler's Intelligent: the first Shop spell cast THIS turn
  s.rememberedThisTurn = false; // Runesnout Archivist may record one entry again next turn
  s.spellhideUsedThisTurn = false;  // Rune of Spellhide records one spell per turn
  s.lastWordUsedThisTurn = false;    // Rune of the Last Word triggers one sold Dragon's Shout per turn
  s.bequeathedUsedThisTurn = false;  // Rune of Bequeathed Secrets: the first Dragon sold each turn
  s.returnCustomersThisTurn = 0;      // Return Customers: the first 2 Dwarves sold each turn
  // Set 3 batch 2 (2026-09-16) — the tranche-A per-turn gates. `nextCardFree` is deliberately NOT cleared: an
  // armed free card carries until it is spent (an earned reward is never dropped).
  s.revelersSoldThisTurn = 0;          // Festival Wages / the Festival Circuit: "after you sell 3 Revelers" counts afresh
  s.meteorShowerUsedThisTurn = false;  // Rune of the Meteor Shower: the first Star Crash each turn
  s.spellIdsThisTurn = [];             // Charted Skies / the Astral Refrain count the turn's spells afresh
  s.revelryDoubledThisTurn = [];       // Rune of Shared Revelry: one double per Reveler type per turn
  s.processionPlayedThisTurn = 0;      // Rune of the Grand Procession: the first N Revelers played each turn
  s.banquetUsedThisTurn = false;     // Rune of the Banquet Hall feeds the board off one buy per turn
  s.spellhidePending = [];           // …and the recorded re-casts are spent by the combat that just began
  s.contrabandRubyUsed = undefined; // Rune of Contraband's two first-each-turn latches
  s.contrabandAleUsed = undefined;
  s.gemscriptSpellUsed = undefined; // Rune of Gemscript's two first-each-turn latches
  s.gemscriptRubyUsed = undefined;
  if (s.runeSpellEcho) s.runeSpellEcho = { ...s.runeSpellEcho, used: 0 }; // Living Magic / Perfect Recall refill
  // Set 2 — Living Grimoire RE-ARMS at the start of each turn, which is what makes its printed rule ("the
  // first spell you cast EACH TURN casts twice") true. It used to arm only on play and via the 3-Shout reset,
  // so on any later turn where you hadn't triggered 3 Shouts the card silently did nothing — the owner read
  // that as "it only works on targeted spells" (2026-07-24), since the turn it was played happened to be a
  // targeted cast. The 3-Shout reset still exists for a SECOND charge within the same turn.
  // Re-armed to the strongest Grimoire on board (golden = 3) so two copies don't compound; selling them all
  // leaves nothing to arm.
  {
    const grimoires = s.board.filter((c) => CARD_INDEX[c.cardId]?.effects.some((e) => e.do === 'battlecryArmGrimoire'));
    if (grimoires.length) {
      s.grimoireMult = Math.max(...grimoires.map((c) => (c.golden ? 3 : 2)));
      for (const c of grimoires) c.shoutTick = 0; // a fresh turn's charge restarts the Shout count
    }
  }
  s.extraEotThisTurn = false; // Chrono Staff's one-shot End-of-Turn extra is per-turn
  s.shoutFirstUsedThisTurn = false; // Warm Embers' "first Shout each round triggers twice" freebie resets each turn
  s.eldersVoiceShout = undefined; s.eldersVoiceUid = undefined; s.eldersVoiceSeen = undefined; // Elder's Voice: the new turn's first Shout is picked afresh
  // GIFTS — the turn-scoped channels (Demand an Encore, Arcane Clearance, Friends and Family) all expire here.
  s.shoutExtraTurn = 0;
  s.spellCostOffTurn = 0;
  s.minionCostOffTurn = 0;
  s.spiritDiscount = 0; // Festival Treasurer: "this turn"
  s.sellBonusWindow = undefined; // Thymepiece: an 8-second window never outlives the turn it opened in
  s.shopClockExpired = undefined; // a fresh turn's clock is running again (R-TIMER-LOCK-01)
  s.processionReturned = []; // Grand Procession: one return per Reveler type per turn
  s.handCopiedThisTurn = []; // the hand-summon mechanic's shop twin: one copy per hand card per turn
  s.dupeUsedThisTurn = false; // Dupes: the first-buy copy is a per-turn freebie
  s.gorrBuys = undefined; // Gorr: the per-turn minion-buy tally resets
  s.freeBuyUsedThisTurn = false; // Freedom rift: the first minion each turn is free again
  s.spellFirstUsedThisTurn = false; // Spell Thesis: "first spell each turn casts twice" resets each turn
  s.edictCharges = undefined; s.edictExtra = undefined; // Royal Edict: "your next 3 spells ... this turn" never outlives the turn
  // Choose-One BOTH charges are per-turn — cleared here, then Forked Crown's start-of-turn effect (below in
  // the same advance) re-grants its own. Clearing FIRST is what makes "the first Choose One each turn" true
  // rather than letting an unspent charge accumulate.
  s.chooseBothCharges = 0;
  // Rune of Choices (owner 2026-09-25): "your first Choose One card each turn gains both effects" — one charge per
  // copy held, armed right after the clear, the same channel Prismatic Pick and Forked Crown use.
  if (s.runeChoices) s.chooseBothCharges = runeStacksOf(s, 'rune_choices');
  // Ruby per-turn gates. NEITHER was reset before 2026-08-06 (owner report on Resonance): "first Ruby each
  // turn casts extra" fired once per RUN, and Gemscript's first-Ruby spell-power bump did the same.
  // Chef Gary Toast: clear each Chef's per-turn grant tally. NOT banked into a second field — the combat that
  // just finished already read the live figure when it was built, and banking here is precisely what made the
  // payout arrive a turn late (owner report 2026-08-07).
  for (const c of s.board) if (c.chefGranted) c.chefGranted = 0;
  s.rubyCastsThisTurn = 0;
  s.gemscriptRubyUsed = false;
  // Rune of the Treasure Map: tick the countdown at each new shop; pay out and retire at zero.
  if (s.runeTreasureMap) recordSotBeat(s, runeKindSource('runeTreasureMap'), () => {
    if (!s.runeTreasureMap) return;
    const tm = { ...s.runeTreasureMap, turns: s.runeTreasureMap.turns - 1 };
    if (tm.turns <= 0) {
      procRune(s, 'runeTreasureMap'); // the countdown REACHED zero — ticking down is not a fire
      gainGold(s, tm.gold);
      s.runeTreasureMap = undefined;
    } else {
      s.runeTreasureMap = tm;
    }
  });
  // The ARRAY variant (every purchase since the 2026-08-27 duplicate rulings) — each entry ticks and pays
  // independently, so a duplicate Map is a real second payout on its own schedule.
  if (s.runeTreasureMaps?.length) recordSotBeat(s, runeKindSource('runeTreasureMap'), () => {
    if (!s.runeTreasureMaps?.length) return;
    const still: { turns: number; gold: number }[] = [];
    for (const tm of s.runeTreasureMaps) {
      if (tm.turns - 1 <= 0) {
        procRune(s, 'runeTreasureMap');
        gainGold(s, tm.gold);
      } else {
        still.push({ turns: tm.turns - 1, gold: tm.gold });
      }
    }
    s.runeTreasureMaps = still.length > 0 ? still : undefined;
  });
  s.fodderConsumedThisTurn = { attack: 0, health: 0 }; // Abhorrent Horror's SoC window resets each wave
  // PER-TURN-RESET END — see the BEGIN marker above (Doc Bot carry-over scan boundary).
  for (const c of s.board) {
    c.resummon = false; // The Reclaimer's mark is a per-turn choice
  }
  if (s.tier < maxTierFor(s.rift)) {
    s.upgradeCost = Math.max(CONFIG.upgradeCostFloor, s.upgradeCost - CONFIG.upgradeDiscountPerWave);
  }
  const previous = s.threat;
  s.threat = selectThreat(s.wave, makeRng(mixSeed(s.seed, s.wave, TAG.THREAT)), previous);

  // A frozen tavern carries over, but still tops up any empty minion slots / missing spell
  // (freezing a partial shop shouldn't leave you with fewer options); otherwise full reroll.
  // Either way, queued Fodder (Soulfeeder) still gets injected — freezing must not strand the
  // promised Fodder in `pendingTavern` forever.
  // Quest-turns (waves 5 & 11 — consolidated from the old 4/8/12): open the quest shop. The tavern still ROLLS
  // this turn — deferred to just after `checkTriples` below (the same rngCursor point the old post-`buyQuest` roll
  // used, so runs stay byte-identical) — so the shop sits behind the quest overlay and the pick is shop-informed.
  // An empty offer (no content, or quests disabled) falls through to a normal turn — a content gap never soft-locks.
  // The "quest phase" is just "questOffer is set" (no new phase enum); the modal guard locks every action but
  // buyQuest until it resolves. Fi's Errand (bonus Lesser offer on turn 3) and Coran's Pathfinder (turn-11 bucket on
  // turn 7, no turn-5 quest) are folded into `questOfferPlan`.
  // TUTORIAL: quests and the Runeforge are DISABLED until the course teaches them (blueprint §6.4) — they must
  // never pop over a coached step and hijack the turn.
  const questPlan = s.mode === 'tutorial' ? null : questOfferPlan(s);
  const questOffer = questPlan ? generateQuestOffer(s, questPlan) : [];
  // Runesmith: the Runeforge opens exactly once, on turn 5 — offer RUNEFORGE_OFFER (4) of the runes for the
  // player to buy ONE. Like the quest shop, the tavern is rolled behind the overlay so the shop is ready once
  // the forge closes. The HERO forge is turn 5 — deliberately EARLIER than the universal system's turn-6 basic
  // forge, so a Runesmith is ahead of the curve rather than redundant with it (owner 2026-07-31).
  // Follows the HELD power (R-HERO-POWER-REPLACED-02): whoever holds Forgemaster on turn 5 (either slot) visits,
  // on that power's own latch; Runesmith who shifted it away does not.
  const forge = s.mode !== 'tutorial' && hasPower(s, 'runeforge') && s.wave === RUNESMITH_FORGE_WAVE && !powerLatchSpent(s, runeforgeHolderId(s));
  if (forge) {
    s.runeforgeEpic = undefined; // basic forge — set before runeforgePool so it reads the normal set
    s.runeforgeRerolled = undefined;
    const forgeRng = makeRng(mixSeed(s.seed, s.wave, TAG.QUEST));
    const drawn = drawRuneOffer(s, forgeRng);
    s.runeforgeOffer = drawn.offer;
    s.runeforgeDiscounts = drawn.discounts;
    applyHeroForgeDiscount(s, forgeRng);
  } else if (s.mode === 'tutorial' && s.tutorialRuneScript?.[s.wave] && !s.tutorialRuneScript[s.wave]!.epic) {
    // TUTORIAL: the course's own scripted BASIC forge (round 6). Queued like every other start-of-turn modal
    // so it sequences behind whatever else the round opens, rather than racing it.
    s.pendingBasicForge = { deferred: false };
  } else if (s.mode !== 'tutorial' && (CONFIG.runeforgeEnabled || s.rift === 'runic') && s.wave === 6) {
    // Universal basic Runeforge on turn 6 — driven by EITHER the runeforge system (CONFIG.runeforgeEnabled) or
    // the "Runic Behavior" rift. Either way it opens exactly ONE free (no hero-power charge) forge, queued so it
    // slots into the normal start-of-turn modal priority (behind any quest offer, via openNextStartOfTurnModal).
    // Turn 6 has no quest, so it opens directly. (Runesmith still gets its own turn-5 forge on top — this is an
    // extra visit, not a replacement.)
    s.pendingBasicForge = { deferred: false };
  }
  if (s.mode === 'tutorial' && s.tutorialShopScript) {
    // The scripted shop ALWAYS wins on a new tutorial turn: a frozen tavern would otherwise carry the last
    // round's offers (topped up from the pool), and the round's lesson would never see the card it needs. The
    // freeze lesson stays coherent by re-scripting the kept card into the next round's offers. Clear the freeze
    // so the fresh scripted roll takes — `refreshTavern` → `rollShop` serves `tutorialShopScript`.
    s.frozen = false;
    refreshTavern(s, true);
  } else if (questOffer.length > 0) {
    s.questOffer = questOffer;
  } else if (s.frozen) {
    // The right-most slot's growth from the fight just settled (Right Hand Hank's Echo) rides into the top-up, which
    // lands the slot enchants once the frozen row is refilled (owner ruling 2026-11-30, R-SHOP-FREEZE-SLOT-01).
    topUpTavern(s, { slotGain: s.lastCombat?.playerRightmostSlotBuff });
    injectPendingTavern(s, true); // defer the eat — a Runeforge / queued modal may be about to open (see holdFodderConsume)
    frozenShardOffer(s, (id) => returnToPool(s, id)); // THE SHARD WEAVER: the turn's first Shop always holds a Shard
    s.frozen = false;
  } else {
    refreshTavern(s, true);
    // A NEW TURN's shop is a fresh roll too — the most common one. Firing the event only on the manual reroll
    // meant Market Tormentor never touched the turn-start row (owner report 2026-07-25). A FROZEN shop is
    // deliberately excluded above: it wasn't re-rolled, so it fires no refresh watchers; its slot enchants land
    // inside `topUpTavern` instead (a gap-filler in the right-most slot takes the full total).
    applyShopRefreshed(s);
  }
  // Start-of-turn modals resolve ONE AT A TIME, in priority order (Quest > Runeforge > Discover/other). A quest
  // offer or the Runesmith forge (set above) shows first; the Epic Runeforge + any queued Discovers wait their
  // turn and open as each higher modal closes (see openNextStartOfTurnModal, called from every modal-close path).
  s.phase = 'recruit';
  // A BOOKED Epic Runeforge (Guardian's turn 8 / Rune of the Epic Forge's turn 8) has come due — turn every
  // forge booked for that wave into a pending open (a COUNT: Guardian + the rune book two for turn 8, owner
  // 2026-09-22), which the start-of-turn sequencing below presents one after the other (behind any quest offer
  // / Runesmith forge). Never in a tutorial.
  if (s.mode !== 'tutorial' && s.epicForgeWave != null && s.wave >= s.epicForgeWave) {
    // Guardian's own visit follows the HELD power (R-HERO-POWER-REPLACED-02): when one of the forges booked here is
    // the power's, and Runeguard is no longer wielded on the turn it comes due, that one visit is dropped. Any other
    // booking for the turn (Rune of the Epic Forge) still opens.
    const powerForgeDropped = heroEpicForgeBooked(s) && !hasPower(s, 'epicRuneforge') ? 1 : 0;
    s.heroEpicForgeBooked = false;
    s.pendingEpicRuneforge = pendingEpicForges(s) + Math.max(0, (s.epicForgeCount ?? 1) - powerForgeDropped);
    s.epicForgeWave = undefined;
    s.epicForgeCount = undefined;
  }
  // Runeforge system: EVERY hero visits the Epic Runeforge on turn 9 (free — openEpicRuneforge flags it
  // no-charge). Independent of Runeguard's own epic forge on turn 8, which its power schedules separately.
  // The tutorial teaches runes in its own scripted way (or defers them), so it never auto-opens the forge.
  // The standing turn-9 Epic Runeforge — UNLESS the run already claimed its Epic forge early. Rune of the
  // Ornate Clock reads "next turn INSTEAD OF turn 9", so without this guard the player got BOTH (owner report
  // 2026-08-26): the rune opened its forge next turn and this line opened a second one on turn 9.
  if (s.mode !== 'tutorial' && CONFIG.runeforgeEnabled && s.wave === 9 && !s.epicForgeClaimed) s.pendingEpicRuneforge = pendingEpicForges(s) + 1;
  // TUTORIAL: the course's own scripted EPIC forge (round 9).
  if (s.mode === 'tutorial' && s.tutorialRuneScript?.[s.wave]?.epic) s.pendingEpicRuneforge = pendingEpicForges(s) + 1;
  // Promote any forge armed mid-turn (deferred): now that we're at the START of the next turn, it's openable.
  s.pendingForgeDeferred = false;
  if (s.pendingBasicForge) s.pendingBasicForge.deferred = false;
  // Bloodbinder: its Rally alternates the stat it gives Fodder — flip each board Bloodbinder every turn
  // (undefined/'atk' ↔ 'hp'), so this turn's combat reads the freshly-swapped stat.
  for (const c of s.board) if (c.cardId === 'bloodbinder') c.bloodbinderMode = c.bloodbinderMode === 'hp' ? 'atk' : 'hp';
  // MIMIC: a fresh power Discover at the start of EVERY turn (owner spec 2026-08-22); the previous turn's
  // disguise stays wielded until the pick lands, so the run is never power-less mid-modal. VOID: the one-time
  // turn-4 double ceremony. Both are QUEUED rather than opened, so a quest offer on the same turn keeps its
  // place at the front (the sequencer opens the power pick right behind it).
  if (s.mode !== 'tutorial') {
    const nativeKind = getHero(s.heroId).power.kind;
    // ANCIENT OF GENESIS × Mimic: Mimicry no longer opens by itself. Last turn's disguise ends here and Mimicry's own
    // (pressable, once per turn) power takes the slot back until it is used.
    if (nativeKind === 'mimic' && ancientMimicManual(s) > 0) {
      const outgoing = s.adoptedPowerId ?? s.mimicPowerId;
      if (outgoing) { s.adoptedPowerId = undefined; s.mimicPowerId = undefined; swapPowerLatch(s, 0, outgoing, s.heroId); }
    } else
    if (nativeKind === 'mimic') s.pendingPowerOffer = { slot: 'mimic' };
    if (nativeKind === 'voidTwin' && s.wave === 4 && !s.voidPowerIds?.length) s.pendingPowerOffer = { slot: 'void1' };
    // ROSSLER (owner 2026-12-03, R-HERO-ROSSLER-01): the turn-4 Choose One of two of his three faces, once, kept for the run.
    if (rosslerOfferDue(s)) s.pendingPowerOffer = { slot: 'rossler' };
  }
  openNextStartOfTurnModal(s);
  // Rune of the Long Shift (owner 2026-08-11): Discover 2 Shop spells at the start of each turn. Queued AFTER
  // the start-of-turn modal so any quest offer / forge takes priority and the two Discovers stack behind it.
  // These are shop-phase Discovers, so the window opens normally (the no-window rule is END-of-turn only).
  if (s.runeLongShift) recordSotBeat(s, runeSource('rune_long_shift'), () => { procRuneId(s, 'rune_long_shift'); queueDiscover(s, { kind: 'spell' }); queueDiscover(s, { kind: 'spell' }); });
  // Rune of Resonance (owner Ruby batch 2026-09-24): "Start of Turn: get a random Ruby." — one per copy held.
  if (s.runeRubyDrip) recordSotBeat(s, runeSource('rune_resonance'), () => { procRuneId(s, 'rune_resonance'); mintRandomRubies(s, runeStacksOf(s, 'rune_resonance')); });
  // Set 3 batch 2 (2026-09-16): Rune of the Astral Draft (a Shop-spell Discover that casts an additional time) and
  // Rune of the Traveling Festival (a random Reveler per copy) — the same start-of-turn slot as the Long Shift.
  if (s.runeAstralDraft) recordSotBeat(s, runeSource('rune_astral_draft'), () => payAstralDraft(s));
  if (s.runeRevelerDrip) { const n = s.runeRevelerDrip; recordSotBeat(s, runeSource('rune_traveling_festival'), () => payRevelerDrip(s, n)); }
  // GIFTS (owner design 2026-08-26). Merry Christmas offers a Gift every Start of Turn; Happy Birthday hands
  // one over every SECOND turn (its tick counts the waves between payouts). Both queue behind the start-of-turn
  // modal like the Long Shift, so a quest offer or forge still takes priority.
  // CADENCES (owner balance 2026-10-10): Merry Christmas repeats every 2 turns and Happy Birthday every 3. Each tick
  // counts turn setups since the last payout and pays when it reaches the rune's `every` (armed on the run at
  // purchase). A run that bought either before the cadence keeps its old rhythm: Christmas every turn, Birthday 2.
  if (s.runeMerryChristmas) {
    const every = s.giftChristmasEvery ?? 1;
    s.giftChristmasTick = (s.giftChristmasTick ?? 0) + 1;
    if (s.giftChristmasTick >= every) { s.giftChristmasTick = 0; recordSotBeat(s, runeSource('rune_merry_christmas'), () => { procRuneId(s, 'rune_merry_christmas'); queueDiscover(s, { kind: 'pool', ids: [...GIFT_IDS] }); }); }
  }
  if (s.runeHappyBirthday) {
    const every = s.giftBirthdayEvery ?? 2;
    s.giftBirthdayTick = (s.giftBirthdayTick ?? 0) + 1;
    // One Gift per copy held (recurring family, owner 2026-08-27).
    if (s.giftBirthdayTick >= every) { s.giftBirthdayTick = 0; recordSotBeat(s, runeSource('rune_happy_birthday'), () => { procRuneId(s, 'rune_happy_birthday'); for (let k = 0; k < runeStacksOf(s, 'rune_happy_birthday'); k++) grantRandomGift(s); }); }
  }
  // GIFT — Royal Allowance: once cast, a Gold Pouch every Start of Turn for the rest of the run.
  if (s.giftAllowance) {
    const pouch = CARD_INDEX['emberpouch'];
    if (pouch) recordSotBeat(s, { kind: 'gift', id: 'giftAllowance', label: 'Royal Allowance' }, () => conjureToHand(s, [pouch], 1));
  }
  // Gravetwin: if it survived the last combat, fire its copied Echo now (start of the shop). Then clear the
  // survivor list so it fires exactly once per fight.
  // One beat per surviving Gravetwin (its own medallion), in board order: the same order the Echoes fire.
  fireGravetwinEchoes(s, (twin, fire) => recordSotBeat(s, { kind: 'minion', uid: twin.uid, cardId: twin.cardId, label: CARD_INDEX[twin.cardId]?.name ?? twin.cardId }, fire, { always: true }));
  s.lastSurvivorCardIds = undefined;
  // Chaos hero power: at the START of every 5th turn, add a Chaos Attachment token to the hand
  // (the checkTriples below also combines it if it completes a triple). The hero starts with one token
  // (createRun); this is the recurring grant — turns 5, 10, 15, …
  if (hasPower(s, 'chaos') && s.wave % 5 === 0) recordSotBeat(s, heroSource('chaos'), () => {
    const def = CARD_INDEX['symbioticattachment'];
    if (def && s.hand.length < handCap(s)) {
      const grantUid = `b${s.uidSeq++}`;
      // Same instantiation as settleCombat's hand grants: the run's per-card enchant + the tribe-gated
      // Undead buy bonus (the old inline version applied undeadBuyAtk raw, tribe-unchecked, and skipped
      // the card enchant).
      const cb = cardBuff(s, 'symbioticattachment');
      s.hand.push({
        uid: grantUid,
        cardId: 'symbioticattachment',
        tribe: def.tribe,
        ...conjuredStats(s, def, cb),
        keywords: [...def.keywords],
        golden: false,
      });
      // Signal the UI to fly the new token in from the hero portrait (one-shot, like fodderEatenSeq).
      s.chaosGrantSeq = (s.chaosGrantSeq ?? 0) + 1;
      s.chaosGrantUid = grantUid;
    }
  });
  // Gildmaster: get a Goldcrafter (a spell that makes a friendly minion golden) at the START of every 4th
  // turn — turns 4, 8, 12, …. Conjured to hand (hand-cap-safe); a granted spell can't complete a triple.
  if (hasPower(s, 'recurringGoldcrafter') && s.wave % 4 === 0) {
    recordSotBeat(s, heroSource('recurringGoldcrafter'), () => conjureToHand(s, CARD_INDEX['goldcrafter'] ? [CARD_INDEX['goldcrafter']!] : [], 1));
  }
  // KINDNESS — Great Presence (owner design 2026-08-26): Discover a Gift at the start of every 4th turn
  // (4, 8, 12, …), the same cadence Gildmaster's grant uses. Queued like the other start-of-turn Discovers,
  // so a quest offer or forge still takes priority.
  if (hasPower(s, 'greatPresence') && s.wave % 4 === 0) {
    // ANCIENTS × Kindness (no-ops unless picked): GENESIS tags the Discover so two of its Gifts can be picked; DEATH and
    // WAR send their named Gift to hand on this same beat.
    recordSotBeat(s, ancientSotSource(s, heroSource('greatPresence'), ['greatPresenceGrantsCard']), () => { // named for the Ancient when it adds a Gift (R-FX-ANCIENT-PROC-01)
      queueDiscover(s, { kind: 'pool', ids: [...GIFT_IDS], ...ancientGreatPresenceSpec(s) });
      ancientAfterGreatPresence(s);
    });
  }
  // Quest delayed rewards (Trail Rations' "repeat in 2 turns"): tick each pending grant down a turn and
  // re-apply the ones that come due — WITHOUT re-scheduling (allowRepeat=false) — here with the other
  // shop-open hand grants (Chaos above), so a granted copy can still complete a triple below.
  if (s.pendingQuestRewards?.length) {
    const remaining: { questId: string; turnsLeft: number }[] = [];
    for (const p of s.pendingQuestRewards) {
      if (p.turnsLeft - 1 <= 0) {
        // Resolve the scheduling def — a quest OR a rune (Rune of the Gilded Spark's "get another in 2 turns").
        const d = QUEST_INDEX[p.questId] ?? (RUNE_INDEX[p.questId] as unknown as QuestDef | undefined);
        if (d) recordSotBeat(s, QUEST_INDEX[p.questId] ? { kind: 'quest', id: p.questId, label: d.name } : runeSource(p.questId), () => applyQuestReward(s, d, false));
      } else {
        remaining.push({ questId: p.questId, turnsLeft: p.turnsLeft - 1 });
      }
    }
    s.pendingQuestRewards = remaining;
  }
  // Feed the Alpha: the recurring end-of-turn grant — conjure each armed card to hand every turn setup for the
  // rest of the run (one Feed the Alpha spell per turn). Hand-cap-safe (conjureToHand no-ops on a full hand).
  if (s.questRecurringGrants?.length) {
    for (const id of s.questRecurringGrants) {
      recordSotBeat(s, recurringGrantSource(s, id), () => {
        const gid = forkedCardId(setIdOf(s), id); // the pinned set's fork when it has one (Season 1 Hoardflame, Gamble)
        conjureToHand(s, CARD_INDEX[gid] ? [CARD_INDEX[gid]!] : [], 1);
        if (id === 'hoardflame') procRuneId(s, 'rune_hoardflame');
        if (id === 'sp_dragonflame') procRuneId(s, 'rune_dragon_breath');
        if (id === 'starcrash') procRuneId(s, 'rune_falling_embers');
      });
    }
  }
  // The CADENCED twin of the list above (Clockwork Promotion / the Muckbroker / Rare Goods): a card every
  // `everyTurns` turn setups instead of every one. `tick` counts setups since the last payout, so the badge's
  // x/N countdown and the payout read the same number. `overflow` for the same reason as every earned grant.
  for (const g of s.runeCadenceGrants ?? []) {
    g.tick += 1;
    if (g.tick < g.everyTurns) continue;
    g.tick = 0;
    const def2 = CARD_INDEX[forkedCardId(setIdOf(s), g.cardId)]; // the pinned set's fork when it has one
    if (!def2) continue;
    const src = g.sourceId ?? '';
    recordSotBeat(s, QUEST_INDEX[src] ? { kind: 'quest', id: src, label: QUEST_INDEX[src]!.name } : runeSource(src), () => {
      // A quest cadence keeps its never-dropped overflow; a RUNE cadence over-caps only while a rune is being acquired (R-HAND-RUNE-TURN-01).
      conjureToHand(s, [def2], 1, RUNE_INDEX[src] && !QUEST_INDEX[src] ? runeGrantOverflow() : true);
      procRuneId(s, g.sourceId);
    });
  }
  // Rune of Shifting Facets: one tick per turn setup is the whole alternation — the axis is DERIVED from its
  // parity (see `questCombatMods`), so nothing can drift out of step with the printed side.
  if (s.questFlags?.runeShiftingFacets) s.runeShiftingFacetsTick = (s.runeShiftingFacetsTick ?? 0) + 1;
  // Rune of the Deep (Epic): each turn setup, a random minion of the armed tier — `payDeep`, the SAME payout
  // the purchase fires immediately ("Get … Repeat at Start of Turn", owner 2026-09-23).
  // Cadenced since 2026-10-07 ("Repeat every 2 turns"): `runeDeepTick` counts setups since the last payout, the
  // same shape as the cadenced grants above. A run with no `runeDeepEvery` (bought before the cadence) pays every turn.
  if (s.runeDeep) {
    const every = s.runeDeepEvery ?? 1;
    s.runeDeepTick = (s.runeDeepTick ?? 0) + 1;
    if (s.runeDeepTick >= every) { s.runeDeepTick = 0; recordSotBeat(s, runeSource('rune_deep'), () => payDeep(s)); }
  }
  // Rune of Basic/Epic <tribe>: the same turn-setup faucet as the Deep, filtered by TRIBE instead of tier.
  // `payTribeDrip` is THE payout — shared verbatim with the immediate one at purchase, so the tier cap, the
  // tribe filter and the count can never drift between "the turn it was taken" and every turn after.
  for (const drip of s.runeTribeDrip ?? []) recordSotBeat(s, runeSource(`rune_${drip.count >= 2 ? 'epic' : 'basic'}_${drip.tribe}`), () => payTribeDrip(s, drip));
  // Rune of the Runic Primer (Set 3 Dragon runes): "Repeat each turn", the tribe-drip shape (2 Runebinds per copy held).
  if (s.questFlags?.runeRunicPrimer) recordSotBeat(s, runeSource('rune_runic_primer'), () => runicPrimerTurnStart(s));
  // Rune of the Pendant: gild a random friendly minion at or below the armed tier. Seeded off the run cursor
  // like every other random pick, and a no-op when nothing on the board qualifies (or it is already gilded).
  if (s.runePendant) recordSotBeat(s, runeSource('rune_pendant'), () => {
    if (!s.runePendant) return;
    // One gild per copy held (recurring family, owner 2026-08-27) — each draws a fresh eligible pick.
    for (let k = 0; k < runeStacksOf(s, 'rune_pendant'); k++) {
      const eligible = s.board.filter((c) => !c.golden && (CARD_INDEX[c.cardId]?.tier ?? 99) <= (typeof s.runePendant === 'number' ? s.runePendant : 99));
      if (eligible.length === 0) break;
      const rng = makeRng(s.rngCursor);
      const pick = eligible[rng.int(eligible.length)]!;
      s.rngCursor = rng.state();
      gildMinion(pick, s);
      procRuneId(s, 'rune_pendant');
    }
  });
  // Rune of the Guiding Candle: the per-turn allowance of tier-locked refreshes refills at each shop.
  if (s.runeGuidingCandle) s.runeGuidingCandle = { ...s.runeGuidingCandle, left: s.runeGuidingCandle.count };
  // ── EQUIPMENT REBUILD — THE FIRST Start-of-Turn operation (owner handoff 2026-08-28) ──────────────────
  // Deliberately ahead of every rune, quest and board Start-of-Turn effect: anything that reads or spends
  // Equipment this turn must see THIS turn's collection, not last turn's. The engine has no Start-of-Turn
  // priority layers (it is an imperative sequence), so this guarantee is POSITIONAL — `equipment.test.ts`
  // pins it by proving a Start-of-Turn effect observes the rebuilt state.
  //
  // Clears the collection, resets the shared allowance, re-equips every surviving source left to right, and
  // restores the last-used Equipment when its source survived. One cue per SOURCE BODY for the UI, even
  // though duplicates collapse into a single selector entry.
  // One Start of Turn beat PER SOURCE BODY (R-SOT-BEAT-01): the body and the slot ring on its own beat. The rebuild
  // itself is one operation (it must finish before anything reads Equipment), so each cue is recorded after it.
  for (const cue of rebuildEquipment(s)) {
    stampEquipFx(s, { kind: 'reequip', uid: cue.uid, cardId: cue.cardId, equipmentId: cue.equipmentId });
    pushSotBeat(s, {
      source: { kind: 'equipment', uid: cue.uid, cardId: cue.cardId, equipmentId: cue.equipmentId, label: CARD_INDEX[cue.cardId]?.name ?? cue.cardId },
      gains: [],
      equipFx: [s.equipFx![s.equipFx!.length - 1]!],
    });
  }
  // RUNE OF THE GRAND WORKSHOP (Epic; set 3 batch 2, 2026-09-16): "Start of Turn: repeat this" — Amplify every
  // Equipment the rebuild just handed back (capped at one stack each, so a stack that carried over is untouched).
  if (s.runeGrandWorkshop) {
    recordSotBeat(s, runeSource('rune_grand_workshop'), () => {
      const amped = amplifyAllHeld(s);
      if (amped.length > 0) procRuneId(s, 'rune_grand_workshop', amped.length);
    });
  }
  // Rune of Copies (Epic): each turn setup, copy a random board minion to hand (the immediate copy fired on
  // buy) — one copy per rune copy held (recurring family, owner 2026-08-27).
  if (s.runeCopies) {
    recordSotBeat(s, runeSource('rune_copies'), () => {
      if (s.board.length > 0) procRuneId(s, 'rune_copies');
      for (let k = 0; k < runeStacksOf(s, 'rune_copies'); k++) copyRandomBoardMinion(s);
    });
  }
  // Rune of the Conductor (Epic): the shop OPENS by triggering all your End of Turn effects — the warband's
  // EoT minions + quest/rune recurring rewards, exactly like a real End of Turn (Chronos repeats included).
  // Per-turn scalers (Rune of Spending / Rune of Action read Gold-spent / cards-played) see the FRESH turn's
  // zeroed counters at shop open, so those specific rewards contribute nothing here by design. Wrapped
  // sourceless for FX (descends onto every gainer via the recruitFxSeq boundary), and the triggers count
  // toward "Trigger N End of Turn effects" quests like real ones.
  // (Rune of the Conductor's old start-of-shop EoT re-trigger lived here; the 2026-07-31 rework moved it to
  // `endOfTurnExtra` — the rune now simply repeats your End of Turn twice more, like Parliament of Flame.)
  // Rune of the Summit: turns 9 and 11 open a Tier 7 Discover. `exactTier: 7` is a FIXED-tier offer, so it
  // resolves with no rift active — which is the entire point (Tier 7 is otherwise unreachable outside one).
  // Owner 2026-11-23 (Set 3 rune review): FIXED turns 9 and 11 (was every 2nd shop since purchase). Bought late, it pays
  // only the turns still ahead. One Discover per copy held (recurring family, owner 2026-08-27); they queue in sequence.
  // `runeSummitTick` still counts shops opened (old saves carry it); it no longer decides anything.
  if (s.runeSummit) {
    s.runeSummitTick = (s.runeSummitTick ?? 0) + 1;
    if (SUMMIT_TURNS.includes(s.wave)) recordSotBeat(s, runeKindSource('runeSummit'), () => { procRune(s, 'runeSummit'); for (let k = 0; k < runeStacksOf(s, 'rune_summit'); k++) queueDiscover(s, { kind: 'minion', tier: 7, exactTier: 7 }); }); // turns 9 and 11
  }
  // Set 2 — the warband's own Start-of-Turn effects (Gemline Martyr), the symmetric twin of End of Turn. Fired
  // here as the shop opens, alongside the Start-of-Turn rune rewards below.
  // Each board minion's Start of Turn is its OWN beat (its medallion pulses, then what it made lands), left to right.
  applyStartOfTurn(s, (card, fire) => recordSotBeat(s, { kind: 'minion', uid: card.uid, cardId: card.cardId, label: CARD_INDEX[card.cardId]?.name ?? card.cardId }, fire, { always: true }));
  // QUEST (minion keyword): every Quest minion has stood on the board one more turn ("stay on your board for N
  // turns"), then every full Quest pays as its OWN Start of Turn beat, left to right. This is where a Quest that
  // filled at End of Turn or mid-fight hands over its Discover / card / max Gold / Shop buff / Triple Reward.
  // Then (owner 2026-12-19) every Quest that completed before this turn RESETS and counts from 0 (`startOfTurnMinionQuests`).
  startOfTurnMinionQuests(s, {
    shop: true,
    tripleReward: grantGoldenDiscover,
    wrap: (card, pay) => recordSotBeat(s, { kind: 'minion', uid: card.uid, cardId: card.cardId, label: CARD_INDEX[card.cardId]?.name ?? card.cardId }, pay, { always: true }),
  });
  // ANCIENT OF TIME x Lord of the Risen (a no-op unless the run has it): Start of Turn, +3/+2 to your minions for each
  // minion you summoned in the last combat.
  ancientStartOfTurn(s);
  // RUNE OF FIRST LIGHT (Set 3 batch 2): Start of Turn — no Starform out → create one (it arrives with the rune's
  // +8/+8 like every creation, and eats the right-most minion when the row is full, as any create does).
  if (s.runeFirstLight && !hasStarform(s)) recordSotBeat(s, runeSource('rune_first_light'), () => createStarform(s, { cardId: 'rune_first_light', name: 'First Light' }), { always: true });
  // Rune of the Strange Caravan: Start of Turn, get a random minion from a type you do NOT control.
  if (s.runeStrangeCaravan) recordSotBeat(s, runeKindSource('runeStrangeCaravan'), () => {
    procRune(s, 'runeStrangeCaravan');
    // One minion per copy held (recurring family, owner 2026-08-27) — each re-reads what is uncontrolled.
    for (let k = 0; k < runeStacksOf(s, 'rune_strange_caravan'); k++) {
      const un = uncontrolledTribes(s);
      if (un.length === 0) break;
      const rng = makeRng(s.rngCursor);
      const tribe = un[rng.int(un.length)]!;
      s.rngCursor = rng.state();
      grantRandomTribeMinion(s, tribe, 1, runeGrantOverflow());
    }
  });
  // Rune of Fresh Pages: Start of Turn, Discover a Shop spell (queues behind any start-of-turn modal).
  if (s.runeFreshPages) recordSotBeat(s, runeKindSource('runeFreshPages'), () => { procRune(s, 'runeFreshPages'); queueDiscover(s, { kind: 'spell' }); });
  // Rune of Grudge (Set 2 Epic, owner 2026-11-12): "After you lose a combat, Discover a minion from the Tier above your
  // Shop. (Up to Tier 7.)" A Discover can only open in the Shop, so it opens as the next Shop does (its own Start of Turn
  // beat). A draw is not a loss. Shop Tier + 1, capped at 7 (owner ruling: the cap is Tier 7, so a Tier 6 Shop offers
  // Tier 7, like the Summit's fixed-tier offer). One Discover per copy held.
  if (s.questFlags?.runeGrudge && s.lastCombat?.result === 'lose') recordSotBeat(s, runeSource('rune_grudge'), () => {
    procRuneId(s, 'rune_grudge');
    const tier = Math.min(7, s.tier + 1);
    for (let k = 0; k < Math.max(1, s.flagCopies?.runeGrudge ?? 1); k++) queueDiscover(s, { kind: 'minion', tier, exactTier: tier });
  });
  // Triples can be completed by a combat carry-back that lands a 3rd copy in the hand (e.g. a
  // Deathrattle-granted minion) AFTER the last recruit action that would have checked. Every other
  // path checks on the mutation; this is the one entry the player never triggers, so check once here
  // as the shop opens. Idempotent + loop-guarded, and the only settle/advance-path call (no double-Discover).
  // No hand overflow here: checkTriples pulls BOARD copies first (owner rule 2026-09-25), and
  // `combineIntoGolden` lands the golden on the board — in a slot the combine just freed — whenever the hand is
  // full, so the hand never grows past the cap.
  checkTriples(s);
  // Quest turns roll the tavern HERE (after checkTriples — matching the old deferred `buyQuest` roll's rngCursor
  // position, so the run stays byte-identical) so the shop is populated behind the quest overlay for a
  // shop-informed pick. Honors a carried-over freeze; `buyQuest` now just closes the offer (no re-roll).
  if (s.questOffer) {
    if (s.frozen) {
      topUpTavern(s, { slotGain: s.lastCombat?.playerRightmostSlotBuff }); // same slot-enchant rule as above
      injectPendingTavern(s, true); // defer the eat until the quest offer closes (openNextStartOfTurnModal)
      frozenShardOffer(s, (id) => returnToPool(s, id)); // same rule as above
      s.frozen = false;
    } else {
      refreshTavern(s, true);
      applyShopRefreshed(s); // same fresh-roll rule as the main start-of-turn path above
    }
  }
  // ANCIENTS: the combat just fought fills the meter as the next Shop opens (a no-op unless the run has Ancients).
  // If it fills, the awakening offer opens behind whatever start-of-turn modal is up; the UI presents it after.
  ancientsCombatTick(s);
}

/** Advance every active, incomplete quest whose objective matches `pred`, by 1; complete + apply the reward at
 *  the threshold. Called once per tracked action (buy/play/sell/roll/shout) and once per newly-summoned minion. */
function advanceQuests(s: RunState, pred: (o: QuestObjective) => boolean): void {
  advanceQuestsBy(s, pred, 1);
}

/** The Author's Hand compound objective: bump one key (Shout / Echo / Rally) toward the shared `count`; complete
 *  when all three reach it. `progress` mirrors the min of the three (for the panel bar). */
function bumpAuthorsHand(s: RunState, key: 'shout' | 'echo' | 'rally', n: number): void {
  if (n <= 0) return;
  for (const aq of s.activeQuests ?? []) {
    if (aq.completed) continue;
    const def = QUEST_INDEX[aq.questId];
    if (!def || def.objective.event !== 'authorsHand') continue;
    const sp = (aq.subProgress ??= { shout: 0, echo: 0, rally: 0 });
    sp[key] = Math.min(def.objective.count, sp[key] + n);
    aq.progress = Math.min(sp.shout, sp.echo, sp.rally);
    if (sp.shout >= def.objective.count && sp.echo >= def.objective.count && sp.rally >= def.objective.count) {
      aq.completed = true;
      applyQuestReward(s, def, true);
    }
  }
}

/** Advance every active, incomplete quest matching `pred` by `amount` (≥1); complete + apply the reward at the
 *  threshold. Used for amount-based objectives (spendGold, tribeStats, End-of-Turn / Shout trigger counts). */
function advanceQuestsBy(s: RunState, pred: (o: QuestObjective) => boolean, amount: number): void {
  if (amount <= 0) return;
  for (const aq of s.activeQuests ?? []) {
    if (aq.completed) continue;
    const def = QUEST_INDEX[aq.questId];
    if (!def) continue;
    if (def.objective.event === 'compound') {
      // Route the tick to whichever compound parts match this predicate (a compound can mix recruit + combat events).
      advanceCompound(s, aq, def, (def.objective.parts ?? []).map((p) => (pred(p as QuestObjective) ? amount : 0)));
      continue;
    }
    if (!pred(def.objective)) continue;
    aq.progress += amount;
    resolveQuestThreshold(s, aq, def);
  }
}

/** Advance a compound quest's parts by the per-part `amounts` (index-aligned with `objective.parts`); complete +
 *  apply the reward once EVERY part has filled. `progress` = Σ part progress (the panel renders per-part lines). */
function advanceCompound(s: RunState, aq: ActiveQuest, def: QuestDef, amounts: number[]): void {
  const parts = def.objective.parts ?? [];
  const pp = (aq.partProgress ??= parts.map(() => 0));
  let changed = false;
  parts.forEach((part, i) => {
    const add = amounts[i] ?? 0;
    if (add > 0 && pp[i]! < part.count) { pp[i] = Math.min(part.count, pp[i]! + add); changed = true; }
  });
  if (!changed) return;
  aq.progress = pp.reduce((a, b) => a + b, 0);
  if (parts.every((part, i) => (pp[i] ?? 0) >= part.count)) {
    aq.completed = true;
    aq.completionCount = (aq.completionCount ?? 0) + 1;
    applyQuestReward(s, def, true);
  }
}

/** Complete a quest at its threshold (apply the reward, mark done) — or, for a REPEATABLE quest (Ossuary Rite),
 *  fire the reward and re-arm (subtract the count, stay active) as many times as the progress covers, so one big
 *  combat can grant it more than once. */
function resolveQuestThreshold(s: RunState, aq: ActiveQuest, def: QuestDef): void {
  if (def.repeatable) {
    while (aq.progress >= def.objective.count) {
      aq.progress -= def.objective.count;
      aq.completionCount = (aq.completionCount ?? 0) + 1; // never sets `completed`; bumps so telemetry still sees it
      applyQuestReward(s, def, true);
    }
  } else if (aq.progress >= def.objective.count) {
    aq.completed = true;
    aq.completionCount = (aq.completionCount ?? 0) + 1;
    applyQuestReward(s, def, true);
  }
}

/** Conjure `reps` random minions of `tribe` (≤ current tier) into the hand — the quest-reward draw (Grave
 *  Toll's "random Undead", Trail Rations' "random Beast"). Shares `conjureToHand`'s seeded pick + hand cap. */
function grantRandomTribeMinion(s: RunState, tribe: Tribe, reps: number, overflow = false): void {
  const pool = poolOf(s).buyable.filter((c) => defIsTribe(c, tribe, s) && c.tier <= s.tier); // R-ALL-TYPES-EVERYWHERE-01
  conjureToHand(s, pool, reps, overflow);
}

/** Season 1 Menagerie (R-S6-MENAGERIE-01): one random minion of each of the run's tribes, never the same card twice (an
 *  All-types minion drawn for three tribes would combine into one Gilded copy). */
function grantOneOfEachTribe(s: RunState, overflow = false): void {
  const given = new Set<string>();
  for (const t of runTribesInOrder(s)) {
    const all = poolOf(s).buyable.filter((c) => defIsTribe(c, t, s) && c.tier <= s.tier);
    const fresh = all.filter((c) => !given.has(c.id));
    const before = new Set(s.hand.map((c) => c.uid));
    conjureToHand(s, fresh.length > 0 ? fresh : all, 1, overflow);
    for (const c of s.hand) if (!before.has(c.uid)) given.add(c.cardId);
  }
}

/** Conjure `reps` random buyable minions of EXACTLY `tier` (in your tribes / neutral) — Rune of the Pair's
 *  "2 random Tier 4 minions". */
function grantRandomTierMinion(s: RunState, tier: number, reps: number, overflow = false): void {
  const pool = poolOf(s).buyable.filter((c) => c.tier === tier && inRunTribes(c, s.tribes));
  conjureToHand(s, pool, reps, overflow);
}

/** Whether a card matches a reward's minion "class" filter (a Shout=Battlecry, an End-of-Turn, an Echo=Deathrattle,
 *  a Rally=RL keyword, or an Attachment=Magnetic). Shared by the filtered grant + the recurring-attachment EoT. */
function matchesFilter(c: CardDef, filter: 'shout' | 'endOfTurn' | 'echo' | 'rally' | 'attachment'): boolean {
  switch (filter) {
    case 'shout': return hasBattlecry(c);
    case 'endOfTurn': return c.effects.some((e) => e.on === 'endOfTurn');
    case 'echo': return c.effects.some(isEchoEffect);
    case 'rally': return c.keywords.includes('RL');
    case 'attachment': return c.keywords.includes('M');
  }
}

/** Conjure `reps` random buyable minions matching a class filter into the hand. `exactTier` restricts to the
 *  CURRENT tavern tier (fallback ≤ tier if none there); otherwise ≤ current tier. Powers the "get a random
 *  Shout / End-of-Turn / Echo / Rally / Attachment minion" rewards. */
function grantRandomFilterMinion(s: RunState, filter: 'shout' | 'endOfTurn' | 'echo' | 'rally' | 'attachment', reps: number, exactTier = false, overflow = false): void {
  const base = poolOf(s).buyable.filter((c) => matchesFilter(c, filter));
  let pool = base.filter((c) => (exactTier ? c.tier === s.tier : c.tier <= s.tier));
  if (pool.length === 0) pool = base.filter((c) => c.tier <= s.tier); // exact-tier gap → fall back to ≤ tier
  conjureToHand(s, pool, reps, overflow);
}

/**
 * Apply a completed quest's reward. `allowRepeat` gates the delayed re-grant so the repeat fire itself doesn't
 * schedule another (Trail Rations). Keep in lockstep with the `QuestReward` union in @game/core:
 *  - buffBoard   → a flat +atk/+hp on every board minion (itemized via `addBuff`).
 *  - grant       → conjure the random-tribe minion(s) + each listed card (Gold Pouch) to hand; maybe schedule
 *                  the whole reward to repeat `repeatInTurns` turns later.
 *  - shoutDouble → bank charges so the next N played Shouts each trigger twice (spent in `shoutFireCount`).
 */
/** How many runes each Runeforge visit offers (basic + Epic). */
const RUNEFORGE_OFFER = 4;

/** Hero-power kinds that get value from a double trigger — the (dormant) gate for Rune of Empowerment. Keep in
 *  sync with the `reps`-reading branches in the `heroPower` case (scalingGold / gainMaxMana / fortify / dynamiteDig). */
/**
 * The hero powers a "your Hero Power triggers twice" rune may be offered for (Rune of the Wishbone; the
 * retired Rune of Empowerment shared this gate). The owner named the roster 2026-08-19.
 *
 * ONLY the ACTIVE powers are listed. Their reducer branch runs `reps` times, so doubling is real the moment
 * the rune is held. The owner also named ten PASSIVE powers — Emerald Warden (`vanguard`), Emissary
 * (`unitedFront`), Ayse (`luckySeat`), Keshi (`crownTally`), Gorr (`fourPeat`), Re-Pete (`secondHand`), Braum
 * (`investment`), Flash (`firstOrLast`), Odelle (`exhibition`), Juggler (`baldgecoin`) — which never pass
 * through the activation branch at all and each need doubling at their own fire site. They are DELIBERATELY
 * absent until that lands: a rune offered to a hero it silently does nothing for is worse than one that is
 * offered less often. Add each here as its passive learns to repeat.
 */
export const DOUBLEABLE_POWERS = new Set([
  // ACTIVE — their branch in the power-activation switch runs `reps` times.
  'empowerment',      // Albus — the Discover steps TWO tiers (the pick replaces the offer, so a second
                      //         Discover would have nothing to land on)
  'replayBattlecry',  // Auctioneer (Pulse) / Myra — the Battlecry is replayed twice
  'buyout',           // Harlan — two consecutive Shops (take, reroll, take again)
  'roundedSpellbook', // Hunch — two copies of the last spell
  'dynamiteDig',      // Jensen — 2 Discovers
  'pocketMagic',      // Merrin — 2 Shop spells
  'gainMaxMana',      // Nadja — +2 max Gold
  'archive',          // Quillen — the type is banked twice; the overflow carries to the next bucket
  'dragonTamer',      // Tiff — 2 Discovers
  'soulkeeper',       // Underdweller — a second Discover, queued behind the first
  'copyMachine',      // Xerox — two copies, each needing its own board slot
  'investment',       // Braum — two counts banked per use
  // PASSIVE — no activation to run twice, so each doubles at its OWN fire site via `wishboneReps`.
  'luckySeat',        // Ayse — the prize pays twice
  'vanguard',         // Emerald Warden — the tavern-up hands over 2
  'unitedFront',      // Emissary — the Start-of-Combat grant pays double
  'fourPeat',         // Gorr — another copy, re-rolled among the same three
  'baldgecoin',       // Juggler — 2 Carnival Coins
  'crownTally',       // Keshi — the purchase banks its tier twice
  'exhibition',       // Odelle — the Exhibition trio is paid twice
  'secondHand',       // Re-Pete — 2 copies per fire (stacks with Chronos: each End-of-Turn repeat fires it again)
  'firstOrLast',      // Flash — the CLAIM grants 2 copies (owner ruling 2026-08-19). The mark itself can't
                      //         double — arming it twice is the same mark — so the payout is what doubles.
]);

/** The eligible rune-id pool for whichever forge is open (normal or Epic), filtered by the current hero's power:
 *  a `requiresDoublePower` rune (Empowerment) is dropped for a hero whose power can't double. */
export function runeforgePool(s: RunState): string[] {
  const set = s.runeforgeEpic ? EPIC_RUNES : RUNES;
  const canDouble = activePowers(s).some((p) => DOUBLEABLE_POWERS.has(p.kind)); // a mimicked/Void-held power doubles too
  // SET SCOPING (owner report 2026-07-29): a rune whose reward names another set's mechanics — Fodder,
  // Attachments and Undead in set 1; Rubies and Ales in set 2 — can never pay off in this run, and offering it
  // burns one of the forge's few slots. `sets` absent means "general mechanics only", so it stays offerable
  // everywhere; the run's PINNED set decides, never the live registry.
  const runSet = setIdOf(s);
  return set
    .filter((rn) => !rn.requiresDoublePower || canDouble)
    .filter((rn) => runeOfferedIn(rn, runSet))
    // DUOS-ONLY RUNES (R-DUOS-RUNES-01): only a Duos run's forge (Versus Duos, Ranked Duos) offers them.
    .filter((rn) => !rn.duos || !!s.duos)
    // TRIBE GATE (owner 2026-09-10): a rune whose text names a tribe on the board is offered only when that tribe
    // is one of the run's rolled tribes — a "your Dragons" rune in a Dragon-less run is dead weight in a forge slot.
    .filter((rn) => !rn.tribes || rn.tribes.some((t) => s.tribes.includes(t)))
    // FORGE FILTER (owner approve 2026-08-27, q-runedup-forge-filter): never re-offer an owned rune whose
    // duplicate would only pay the sweetener (or, for the ruled-unique ones, nothing). Stacking runes stay
    // offerable; Rune of Duplication still reaches everything deliberately.
    .filter((rn) => !forgeFilteredDuplicate(s, rn.id))
    .map((rn) => rn.id);
}

/**
 * BOARD-FIT thresholds (owner 2026-09-22): a rune that names a TRIBE "fits the board" only when the board
 * holds at least this many minions of that tribe — 2 at a Basic forge, 3 at an Epic forge. One minion of a
 * tribe is a body, not a build. An All-types minion counts as ONE of EVERY tribe and a dual-tribe minion
 * counts once for each of its tribes ("make sure all types count as 1 of everything").
 */
export const BASIC_FORGE_TRIBE_FIT = 2;
export const EPIC_FORGE_TRIBE_FIT = 3;

/** How many BOARD minions count as each tribe (neutral excluded), through the shared `isTribe` helper so an
 *  All-types body (universalTribe / `allTribes`), a dual-tribe card and a spell-added tribe each count where
 *  they should. The 7 board slots only: the hand is uncommitted (it may be sold or never played) and a forge
 *  opens at the start of a turn, when the board is what just fought — the truest read of the build. */
export function boardTribeCounts(s: RunState): Map<Tribe, number> {
  const counts = new Map<Tribe, number>();
  for (const c of s.board) {
    for (const t of TRIBES) {
      if (t === 'neutral' || !isTribe(c, t)) continue;
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  return counts;
}

/** The tribes the player is "in" for the open forge: the tribes the BOARD holds at the forge's board-fit threshold
 *  (`BASIC_FORGE_TRIBE_FIT` / `EPIC_FORGE_TRIBE_FIT`, by `epic`). TRIBES ONLY (owner 2026-12-10: "I wanna remove the
 *  mechanic matching piece. It should just have the tribe based matching"): the mechanic tags a board used to carry
 *  (Rally, Echo, Shout, Avenge, Consume, Ruby, Ale, spells, Gold, summon) no longer count. `epic` defaults to the
 *  forge that is open. */
export function boardSynergyTags(s: RunState, epic: boolean = !!s.runeforgeEpic): Set<SynergyTag> {
  const tags = new Set<SynergyTag>();
  const need = epic ? EPIC_FORGE_TRIBE_FIT : BASIC_FORGE_TRIBE_FIT;
  for (const [tribe, n] of boardTribeCounts(s)) if (n >= need) tags.add(tribe);
  return tags;
}

/** The pivot-discount roll: offered runes that do NOT follow the board get a seeded chance of a Gold discount
 *  (basic 1–2, epic 2–4) — a nudge toward changing direction rather than a tax on staying the course. */
const PIVOT_DISCOUNT_CHANCE = 0.4;

/** SECOND TRIBE (owner 2026-12-10: "if the player is in 2 tribes, another rune has a 30% chance to be of the tribe not
 *  guaranteed"): every tribe the player is in that the offer holds no rune of rolls this chance to take one slot. */
export const SECOND_TRIBE_CHANCE = 0.3;

/** The tags a rune follows for the forge: its text-derived `runeSynergies` PLUS its tribe gate (`tribes`). A
 *  gated rune whose text never prints the tribe word (Rune of Baal, Rune of Chimerus, Rune of the Whelps, …) is
 *  still a Dwarf / Dragon rune: the gate is the content's own statement of which tribe it serves. */
export function runeFitTags(rn: RuneDef): readonly SynergyTag[] {
  // TRIBES ONLY (owner 2026-12-10): the mechanic words in a rune's text are not a fit any more.
  const text = runeSynergies(rn).filter((t) => (TRIBES as readonly string[]).includes(t));
  if (!rn.tribes || rn.tribes.length === 0) return text;
  return [...text, ...rn.tribes.filter((t) => !text.includes(t))];
}

/** Build a forge offer with the synergy guarantee (owner ask 2026-07-31): ONE slot is drawn from the runes
 *  that follow something on the player's board, when any such rune exists; the rest draw uniformly, every
 *  eligible rune weighted equally (no pity). TRIBE FIRST (owner 2026-10-08, a 4 Dragon + 3 Dwarf board shown
 *  Broodpit / Wild Hunt / Food Chain / Gemstorm: "he should have at least 1 rune that is tribe aligned here"):
 *  when the board holds a tribe at the forge's board-fit threshold, the guaranteed slot is a rune of one of
 *  those tribes, and a rune that only shares a MECHANIC tag (a Demon rune that says "summon") no longer
 *  satisfies it. TRIBES ONLY (owner 2026-12-10): mechanic matching is gone altogether, so a board with no tribe at the
 *  threshold has no guarantee, and every rune that is not of a tribe the player is in rolls the pivot discount. Returns the ids plus the
 *  aligned pivot discounts, both seeded off `rng` so replays hold. `avoid` = runes a re-roll or an earlier
 *  forge this turn already showed (preferred fresh, never a hard exclusion). */
function drawRuneOffer(s: RunState, rng: ReturnType<typeof makeRng>, avoid: Set<string> = new Set()): { offer: string[]; discounts: (number | undefined)[] } {
  // TUTORIAL: an AUTHORED offer, never a draw. The coach names what each rune does, which it can only do for
  // runes the course chose. No pivot discounts either — a discounted price is a lesson of its own, and this
  // round is teaching what a rune IS.
  const scripted = s.mode === 'tutorial' ? s.tutorialRuneScript?.[s.wave] : undefined;
  if (scripted && scripted.runes.length > 0) {
    const offer = scripted.runes.filter((id) => RUNE_INDEX[id]);
    if (offer.length > 0) return { offer, discounts: offer.map(() => undefined) };
  }
  const pool = runeforgePool(s);
  // The tribes the player is "in" (2+ on the board at a Basic forge, 3+ at an Epic). A rune fits when it is a rune of
  // at least one of them. Nothing else is a fit (owner 2026-12-10: tribe matching only).
  const tags = boardSynergyTags(s);
  const matches = (id: string): boolean => {
    const rn = RUNE_INDEX[id];
    return !!rn && runeFitTags(rn).some((t) => tags.has(t));
  };
  const synergyPool = pool.filter((id) => matches(id) && !avoid.has(id));
  const offer = drawRunes(pool, RUNEFORGE_OFFER, rng, avoid);
  // Guarantee: if nothing drawn is a rune of a tribe the player is in but one exists, swap one in at a seeded slot.
  if (synergyPool.length > 0 && !offer.some(matches)) {
    const pick = synergyPool[rng.int(synergyPool.length)]!;
    offer[rng.int(offer.length)] = pick;
  }
  // Second tribe: a player in 2+ tribes rolls 30% per tribe the offer still misses. A hit replaces a slot that matches
  // none of the player's tribes (never a matching one, so the guaranteed rune is safe) with a rune of that tribe.
  const inTribes = TRIBES.filter((t) => t !== 'neutral' && tags.has(t));
  if (inTribes.length >= 2) {
    const ofTribe = (id: string, t: Tribe): boolean => { const rn = RUNE_INDEX[id]; return !!rn && runeFitTags(rn).includes(t); };
    for (const t of inTribes) {
      if (offer.some((id) => ofTribe(id, t))) continue;
      const candidates = pool.filter((id) => ofTribe(id, t) && !avoid.has(id) && !offer.includes(id));
      const free = offer.map((id, i) => (matches(id) ? -1 : i)).filter((i) => i >= 0);
      if (candidates.length === 0 || free.length === 0) continue;
      if (rng.next() >= SECOND_TRIBE_CHANCE) continue;
      offer[free[rng.int(free.length)]!] = candidates[rng.int(candidates.length)]!;
    }
  }
  // Pivot discounts — only on runes that do NOT follow the board.
  const span = s.runeforgeEpic ? [2, 3, 4] : [1, 2];
  const discounts = offer.map((id) => {
    if (matches(id)) return undefined;
    if (rng.next() >= PIVOT_DISCOUNT_CHANCE) return undefined;
    return span[rng.int(span.length)]!;
  });
  return { offer, discounts };
}

/** Draw `n` distinct rune ids from `ids`, preferring ones not in `avoid` (a re-roll's current offer) but falling
 *  back to the avoided set if there aren't enough fresh ones — so a small Epic pool still yields a full offer. */
function drawRunes(ids: string[], n: number, rng: ReturnType<typeof makeRng>, avoid: Set<string> = new Set()): string[] {
  const fresh = ids.filter((id) => !avoid.has(id));
  const rest = ids.filter((id) => avoid.has(id));
  const picks: string[] = [];
  const take = (arr: string[]) => { while (picks.length < n && arr.length > 0) picks.push(arr.splice(rng.int(arr.length), 1)[0]!); };
  take(fresh);
  take(rest);
  return picks;
}

/**
 * Guardian + Runesmith: EVERY forge they visit is discounted across every slot (owner ask 2026-08-17, and the
 * owner confirmed the every-forge reach on 2026-09-22: "fine"). The discount keys off the HERO's power kind,
 * not off which route opened the forge — the universal turn-6 / turn-9 visits, a rune-booked forge and their
 * own power's forge are all their shop (see forgeDiscount.test.ts).
 *
 * Fills the gaps rather than overwriting: a slot that already earned a PIVOT discount keeps it, since that one
 * can be larger and the two would otherwise fight. Uses the same span as the pivot so a "discounted rune"
 * means one consistent thing, and draws from the passed `rng` so replays hold.
 */
function applyHeroForgeDiscount(s: RunState, rng: ReturnType<typeof makeRng>): void {
  // The HELD power, either slot (R-HERO-POWER-REPLACED-02): Runesmith / Guardian who shift the power away lose the
  // discount, and anyone holding Forgemaster or Runeguard (Void's slot 1 included) has it.
  if (!hasPower(s, 'runeforge') && !hasPower(s, 'epicRuneforge')) return;
  const span = s.runeforgeEpic ? [2, 3, 4] : [1, 2];
  s.runeforgeDiscounts = (s.runeforgeOffer ?? []).map((_, i) =>
    s.runeforgeDiscounts?.[i] ?? span[rng.int(span.length)]!);
}

/** How many Epic Runeforges are waiting to open. Saves written before 2026-09-22 hold a boolean in
 *  `pendingEpicRuneforge`; `true` reads as one forge. */
export function pendingEpicForges(s: Pick<RunState, 'pendingEpicRuneforge'>): number {
  const v = s.pendingEpicRuneforge as number | boolean | undefined;
  return typeof v === 'number' ? v : v ? 1 : 0;
}

/** Is one of the Epic forges booked in `epicForgeWave` Runeguard's own power visit (booked by `createRun` or an adoption)?
 *  Saves from before 2026-11-01 carry no flag: a native Guardian whose booking is still ahead of (or on) turn 8 holds it. */
function heroEpicForgeBooked(s: RunState): boolean {
  if (s.heroEpicForgeBooked != null) return s.heroEpicForgeBooked;
  return getHero(s.heroId).power.kind === 'epicRuneforge' && s.epicForgeWave === GUARDIAN_FORGE_WAVE && s.wave <= GUARDIAN_FORGE_WAVE;
}

/** Guardian's own Epic Runeforge turn — the literal `createRun` books (`epicForgeWave = 8`). `buyRune` reads it to
 *  tell his forge from an earlier Epic visit (Rune of the Ornate Clock), and an adopted Guardian books no earlier. */
const GUARDIAN_FORGE_WAVE = 8;

/** Book an Epic Runeforge for `wave`. A booking on top of one already held COUNTS a second forge for the held
 *  wave rather than overwriting it or sliding to the next turn (owner 2026-09-22, Guardian + Rune of the Epic
 *  Forge: "can we just book 2 runeforges here" — yes). The held wave is always ahead of the current turn (it is
 *  consumed at the start of the turn it names) and every booker today names turn 8 or "next turn", so the fold
 *  never pulls a forge earlier than its printed turn; `max` keeps that true if a later booker ever names a
 *  later wave. */
function bookEpicForge(s: RunState, wave: number): void {
  if (s.epicForgeWave == null) { s.epicForgeWave = wave; s.epicForgeCount = undefined; return; }
  s.epicForgeWave = Math.max(s.epicForgeWave, wave);
  s.epicForgeCount = (s.epicForgeCount ?? 1) + 1;
}

/** Open the EPIC Runeforge: present RUNEFORGE_OFFER (4) of the eligible Epic runeset. Reuses the same
 *  offer/buy/skip/reroll machinery as the Basic forge, flagged `runeforgeEpic` so the reroll draws from the Epic
 *  pool, the UI labels it "Epic", and closing it doesn't spend a hero-power charge. Salted distinct from the
 *  Basic forge's stream. A SECOND Epic forge on the same turn (Guardian + Rune of the Epic Forge) draws from its
 *  own stream (turn + its index) and prefers runes the first one did not show; the first forge's stream is
 *  unchanged, so every replay recorded before the second forge existed still reproduces. */
export function openEpicRuneforge(s: RunState): void {
  s.runeforgeEpic = true;
  s.runeforgeNoCharge = true; // reached by a quest/rune, not the hero power
  s.runeforgeRerolled = undefined;
  const opened = s.epicForgesOpened?.wave === s.wave ? s.epicForgesOpened.offers : [];
  const index = opened.length;
  const epicRng = makeRng(index === 0 ? mixSeed(s.seed, s.wave, TAG.QUEST, 2) : mixSeed(s.seed, s.wave, TAG.QUEST, 2, index));
  const drawn = drawRuneOffer(s, epicRng, new Set(opened.flat()));
  s.runeforgeOffer = drawn.offer;
  s.runeforgeDiscounts = drawn.discounts;
  applyHeroForgeDiscount(s, epicRng);
  s.epicForgesOpened = { wave: s.wave, offers: [...opened, [...drawn.offer]] };
}

/** Open the BASIC Runeforge from a quest/rune (The Runeforge quest), granting `gold` this turn. Uses the normal
 *  runeset but is flagged `runeforgeNoCharge` (it's not the Runesmith hero power, so buying spends no charge). */
function openScheduledBasicRuneforge(s: RunState, gold = 0): void {
  s.runeforgeEpic = undefined;
  s.runeforgeNoCharge = true;
  s.runeforgeRerolled = undefined;
  const schedRng = makeRng(mixSeed(s.seed, s.wave, TAG.QUEST, 3));
  const drawn = drawRuneOffer(s, schedRng);
  s.runeforgeOffer = drawn.offer;
  s.runeforgeDiscounts = drawn.discounts;
  // The discount follows the HERO, not the route: Runesmith's forge can also arrive on this scheduled path,
  // and it is still his shop either way.
  applyHeroForgeDiscount(s, schedRng);
  if (gold > 0) gainGold(s, gold);
}

/** The distinct minion ids that GREATER-tier quests grant as rewards (grant/recurringGrant/multi cards) — the pool
 *  Rune of the Second Path Discovers from. Excludes spells. */
function greaterQuestRewardMinions(): string[] {
  const ids = new Set<string>();
  const collect = (r: QuestDef['reward']): void => {
    if (r.kind === 'grant') for (const id of r.cards ?? []) ids.add(id);
    else if (r.kind === 'recurringGrant') for (const id of r.cards) ids.add(id);
    else if (r.kind === 'multi') for (const sub of r.rewards) collect(sub);
  };
  for (const q of Object.values(QUEST_INDEX)) if (q.tier === 'greater') collect(q.reward);
  return [...ids].filter((id) => CARD_INDEX[id] && !CARD_INDEX[id]!.spell);
}

/** Rune of Copies: conjure a fresh copy of a RANDOM board minion into the hand (base card + run auras, like the
 *  Dupes copy). No-op on an empty board or a full hand. */
/** Rune of the Deep's payout — a random drawable minion of the armed tier to hand, one per copy held (recurring
 *  family, owner 2026-08-27), `overflow` so an earned reward is never dropped to a full hand. THE one payout:
 *  the purchase fires it immediately and every turn setup fires it again (owner 2026-09-23: "Get a random Tier 7
 *  minion. Repeat at Start of Turn"), so the two can never pay different things. */
export function payDeep(s: RunState): void {
  if (!s.runeDeep) return;
  const pool = poolOf(s).all.filter((c) => !c.spell && !c.token && !c.ruby && c.tier === s.runeDeep);
  if (pool.length > 0) { procRuneId(s, 'rune_deep'); conjureToHand(s, pool, runeStacksOf(s, 'rune_deep'), runeGrantOverflow()); }
}

/** Who a recurring hand grant (`questRecurringGrants`) belongs to, for its Start of Turn beat's pulse: the rune that
 *  armed it when one did (Hoardflame / Dragon Breath / Falling Embers), else the active quest whose reward lists the
 *  card (Feed the Alpha), else a sourceless Gift-style beat. Display only. */
function recurringGrantSource(s: RunState, cardId: string): SotBeatSource {
  const rune = cardId === 'hoardflame' ? 'rune_hoardflame' : cardId === 'sp_dragonflame' ? 'rune_dragon_breath' : cardId === 'starcrash' ? 'rune_falling_embers' : null;
  if (rune && (s.ownedRunes ?? []).includes(rune)) return { kind: 'rune', id: rune, label: RUNE_INDEX[rune]?.name ?? rune };
  for (const aq of s.activeQuests ?? []) {
    const def = QUEST_INDEX[aq.questId];
    if (def && JSON.stringify(def.reward).includes(`"${cardId}"`)) return { kind: 'quest', id: aq.questId, label: def.name };
  }
  return { kind: 'gift', id: cardId, label: CARD_INDEX[cardId]?.name ?? cardId };
}

function copyRandomBoardMinion(s: RunState): void {
  const pool = s.board.map((c) => CARD_INDEX[c.cardId]).filter((d): d is CardDef => !!d && canCopy(d.id));
  conjureToHand(s, pool, 1);
}

/** Close any open forge — clears the offer + its per-visit flags. */
function closeRuneforge(s: RunState): void {
  s.runeforgeOffer = undefined;
  s.runeforgeDiscounts = undefined;
  s.runeforgeEpic = undefined;
  s.runeforgeNoCharge = undefined;
  s.runeforgeRerolled = undefined;
}

/** Open the next start-of-turn modal in priority order — **Quest > Runeforge > Discover / other** — but only if
 *  none is currently open. This lets a turn that lines up several start-of-turn events (a quest offer, the Epic
 *  Runeforge, queued Discovers) resolve them SEQUENTIALLY instead of dropping or deferring the lower-priority ones.
 *  Quest offers + the Runesmith forge are opened directly by `advanceCombat` (top priority); this drains what waits
 *  behind them, and is called from every modal-close path (buyQuest / forge close / discover resolve). */
/**
 * Open a hero-power Discover: 2 random eligible hero powers (owner spec 2026-08-22). `void2` re-derives the
 * pool with the first pick excluded. Draws from `rngCursor` like every other shop-side pick. An empty pool
 * (impossible with the shipped roster, but a content change could starve it) opens nothing — the turn just
 * proceeds, the same no-soft-lock rule the quest offer follows.
 */
function mintPowerOffer(s: RunState, slot: 'mimic' | 'void1' | 'void2' | 'rossler', options = 2): void {
  const rng = makeRng(s.rngCursor);
  // ROSSLER: two of his three faces (face ids, not hero ids), drawn off the run cursor like every other pick.
  if (slot === 'rossler') {
    const ids = rosslerOfferIds(rng);
    s.rngCursor = rng.state();
    if (ids.length > 0) s.powerOffer = { heroIds: ids, slot };
    return;
  }
  const pool = powerDiscoverPool(slot === 'mimic' ? 'mimic' : 'void', s.voidPowerIds ?? [], s.tribes);
  const heroIds: string[] = [];
  while (heroIds.length < options && pool.length > 0) heroIds.push(pool.splice(rng.int(pool.length), 1)[0]!);
  s.rngCursor = rng.state();
  if (heroIds.length > 0) s.powerOffer = { heroIds, slot };
}

/**
 * Seed the minimum run-state an ADOPTED power needs to function mid-run. Most powers are self-contained, but
 * a few passives normally get set up at `createRun` — without this a mimicked Lucky Seat would pay its prize
 * off an unset suit and show a blank suit card.
 */
function seedAdoptedPower(s: RunState, heroId: string): void {
  const power = getHero(heroId).power;
  const kind = power.kind;
  // PRICE CLOCKS — re-based on EVERY adoption, before the once-per-run guard below. The shrinking-cost powers
  // (Hunch's Rounded Spellbook, Harlan's Buyout) and Rascal's climbing All In key their countdown off a
  // `*ResetWave` that a NATIVE hero implicitly starts at wave 1 (`?? 1`); an adopter never set it, so a Void
  // picking Rounded Spellbook on turn 4 was already at 3 − (4 − 1) = 0 Gold — the coin vanished and the power
  // was free from the moment it landed (owner report 2026-09-15). Adoption IS this wielder's run start, so the
  // clock starts here: 3 on the pick turn, 2 the next, as Hunch himself sees on turns 1 and 2. Not guarded:
  // re-basing only ever moves a price UP (or a payout DOWN), so a Mimic re-adopting can't farm it.
  if (kind === 'roundedSpellbook') s.hunchResetWave = s.wave;
  if (kind === 'buyout') s.harlanResetWave = s.wave;
  if (kind === 'allIn') s.rascalResetWave = s.wave;
  // Tiff's discount bank counts Dragons/spells bought SINCE THE LAST USE — a fresh wielder starts at the full
  // 5, exactly as Tiff does at wave 1 (the bank only ever fills while the power is held, so this only matters
  // to a Mimic who held it before; a fresh clock there keeps every adoption reading the same way).
  if (kind === 'dragonTamer') s.tiffDiscount = 0;
  // ONCE per hero per run. Mimic re-picks every turn, so an unguarded seed turns every creation-time grant
  // into a faucet — re-adopting Brackus was a Tier-7 Discover per turn.
  if (s.seededPowers?.includes(heroId)) return;
  (s.seededPowers ??= []).push(heroId);
  // The slot's spend state (once-per-game latch, whole-game use count) is NOT reset here any more: it used to be,
  // but only on the FIRST adoption of each hero, so a power found a second time inherited whatever the power it
  // replaced had spent (Copy Machine arriving spent after a used Masterwork, owner report 2026-10-20). The
  // callers now swap per-power latches at the moment of adoption (`swapPowerLatch`, R-HERO-POWER-FRESH-01).
  if (kind === 'luckySeat') {
    if (!s.ciaSuit) {
      const rng = makeRng(s.rngCursor);
      s.ciaSuit = (['hearts', 'spades', 'diamonds', 'clubs', 'ace'] as const)[rng.int(5)];
      s.rngCursor = rng.state();
    }
    // …and the shop already on screen rolls its Enchanted marks NOW — otherwise the power sits inert until
    // the next fill, which on Mimic's one-turn disguise could be never.
    rollCiaEnchants(s);
  }
  // CREATION-TIME powers pay their start-of-game reward ON ADOPTION (owner ask 2026-08-22: "for hero powers
  // that grant a minion — Yirin for a Void selection — Void should get that start-of-game reward"). Each
  // block mirrors its `createRun` twin; without these the power's whole value lives at a moment the adopter
  // was someone else.
  if (kind === 'startingReflector') {
    const def = CARD_INDEX['n2_reflector'];
    if (def && s.hand.length < handCap(s)) {
      s.hand.push({ uid: `b${s.uidSeq++}`, cardId: def.id, tribe: def.tribe, attack: def.attack, health: def.health, keywords: [...def.keywords], golden: false });
    }
  }
  if (kind === 'chaos') {
    const def = CARD_INDEX['symbioticattachment'];
    if (def && s.hand.length < handCap(s)) {
      s.hand.push({ uid: `b${s.uidSeq++}`, cardId: 'symbioticattachment', tribe: def.tribe, attack: def.attack, health: def.health, keywords: [...def.keywords], golden: false });
    }
  }
  // Brackus: the Tier-7 pick, still locked behind 65 Gold spent THIS RUN — an adopter who has already spent
  // 65 gets it unlocked, which is the same rule the native hero lives under (the lock reads run.goldSpent).
  if (kind === 'summitLock') queueDiscover(s, { kind: 'minion', tier: 7, exactTier: 7, lockGold: SUMMIT_LOCK_GOLD });
  // Guardian: book the Epic Runeforge — turn 8 as authored when that is still ahead, else the next turn
  // (an adopted power must never schedule a visit into the past, which would simply never open). Booked
  // BESIDE any forge the run already holds for that turn (Rune of the Epic Forge), never in its place.
  if (kind === 'epicRuneforge') { bookEpicForge(s, Math.max(GUARDIAN_FORGE_WAVE, s.wave + 1)); s.heroEpicForgeBooked = true; }
}

function openNextStartOfTurnModal(s: RunState): void {
  if (s.questOffer || s.powerOffer || s.runeforgeOffer || s.discover || s.chooseOne || s.pendingTarget) return; // one modal at a time
  // A deferred hero-power Discover (Mimic's turn-start / Void's turn 4) — behind a quest offer, ahead of the
  // forges: the power shapes what the forge/Discover picks are worth, so it resolves first.
  if (s.pendingPowerOffer) { const slot = s.pendingPowerOffer.slot; s.pendingPowerOffer = undefined; mintPowerOffer(s, slot); if (s.powerOffer) return; }
  // A forge armed MID-TURN is `deferred` — it must wait for the NEXT turn's start (advanceCombat promotes it by
  // clearing the flag) so a mid-turn modal-close drain can't open it on the completing turn (owner bug 2026-07-13).
  // Epic forges before Discovers — ONE per pass; a second one booked for this turn opens when this one closes
  // (buyRune / skipRuneforge drain back through here).
  if (pendingEpicForges(s) > 0 && !s.pendingForgeDeferred) { s.pendingEpicRuneforge = pendingEpicForges(s) - 1; openEpicRuneforge(s); return; }
  if (s.pendingBasicForge && !s.pendingBasicForge.deferred) { const g = s.pendingBasicForge.gold ?? 0; s.pendingBasicForge = undefined; openScheduledBasicRuneforge(s, g); return; }
  if (openNextHeroOffer(s)) return;
  if (s.discoverQueue?.length) { openDiscover(s, s.discoverQueue.shift()!); return; } // then any queued start-of-turn Discovers
  // Every start-of-turn modal has cleared — the recruit phase is now interactive, so run any DEFERRED Fodder eat
  // (held at turn setup so the player saw the Fodder in the shop behind the quest/Runeforge overlay first).
  if (s.holdFodderConsume) { s.holdFodderConsume = undefined; consumeTavernFodder(s); }
}

/**
 * CHOREOGRAPHER PR 15 — quest/rune payouts announce themselves.
 *
 * `applyQuestReward` is the single chokepoint for BOTH quest completions and rune acquisitions, so wrapping
 * it here gives ~100 classified-but-silent keys a beat without touching a hundred reward branches.
 *
 * Consequences are discovered by DIFFING the reward, the same technique the End-of-Turn primitive uses: a
 * reward can move board stats, hand contents and Gold through many helpers, and instrumenting each one would
 * be a hundred chances to miss one. Read-only with respect to gameplay — the diff never mutates.
 */
function withQuestRewardBeat(s: RunState, key: string | undefined, label: string, kind: 'quest' | 'rune', id: string, run: () => void): void {
  const collector = currentCollector();
  if (!collector.enabled || !key) { run(); return; }
  const statOf = (c: { uid: string; attack: number; health: number }) => [c.uid, { a: c.attack, h: c.health }] as const;
  const before = new Map([...s.board, ...s.hand].map(statOf));
  const handBefore = new Set(s.hand.map((c) => c.uid));
  const goldBefore = s.embers;
  const maxGoldBefore = s.maxEmbers;
  collector.withTrigger(
    { phase: 'recruit', source: { kind, id, label, side: 'player' }, trigger: 'reward', ...beatIdentity(key) },
    () => {
      run();
      for (const c of [...s.board, ...s.hand]) {
        const was = before.get(c.uid);
        if (!was) continue; // a card that did not exist before is a GRANT, emitted below
        const da = c.attack - was.a;
        const dh = c.health - was.h;
        if (da === 0 && dh === 0) continue;
        const zone = s.hand.some((h) => h.uid === c.uid) ? 'hand' : 'board';
        collector.emit({ type: 'statsChanged', target: { zone, uid: c.uid, cardId: c.cardId, side: 'player' }, attack: da, health: dh, permanent: true, channel: 'ordinary' });
      }
      for (const c of s.hand) {
        if (handBefore.has(c.uid)) continue;
        collector.emit({ type: 'cardGranted', target: { zone: 'hand', uid: c.uid, cardId: c.cardId, side: 'player' }, cardId: c.cardId });
      }
      if (s.embers !== goldBefore) collector.emit({ type: 'resourceChanged', resource: 'gold', amount: s.embers - goldBefore, valueAfter: s.embers });
      if (s.maxEmbers !== maxGoldBefore) collector.emit({ type: 'resourceChanged', resource: 'maxGold', amount: s.maxEmbers - maxGoldBefore, valueAfter: s.maxEmbers });
    },
  );
}


/**
 * ONE tribe-faucet payout (Rune of Basic/Epic Beasts/Demons/Dragons/Dwarves/Kobolds).
 *
 * Capped at the TAVERN tier (a rune must not hand you a card the shop couldn't offer) and filtered on either
 * printed tribe. `overflow` so an earned grant is never dropped to a full hand, matching every other rune
 * grant. Extracted (2026-08-20) because the rune now pays TWICE from two call sites — once immediately when
 * it is taken and once at every following turn setup — and the owner's report was exactly the drift a second
 * copy invites: taking the rune granted nothing at all until the next turn.
 */
function payTribeDrip(s: RunState, drip: { tribe: Tribe; count: number }): void {
  const pool = poolOf(s).all.filter((c) =>
    !c.spell && !c.token && !c.ruby && c.tier <= s.tier && defIsTribe(c, drip.tribe, s)); // R-ALL-TYPES-EVERYWHERE-01
  if (pool.length === 0) return;
  conjureToHand(s, pool, drip.count, runeGrantOverflow());
  procRuneId(s, `rune_${drip.count >= 2 ? 'epic' : 'basic'}_${drip.tribe}`);
}

/** Rune of the Traveling Festival's faucet: `count` random Revelers to hand — shared by the purchase and every turn
 *  setup, so the two can never drift. Overflow-safe like every earned reward. */
function payRevelerDrip(s: RunState, count: number): void {
  const pool = REVELER_IDS.map((id) => CARD_INDEX[id]).filter((c): c is CardDef => !!c);
  if (pool.length === 0 || count <= 0) return;
  conjureToHand(s, pool, count, runeGrantOverflow());
  procRuneId(s, 'rune_traveling_festival');
}

/** Rune of the Astral Draft's Discover: a Shop-spell offer whose pick casts an additional time — one per copy
 *  held. Queued (not opened) so it stacks behind any modal already up. */
function payAstralDraft(s: RunState): void {
  procRuneId(s, 'rune_astral_draft');
  for (let k = 0; k < runeStacksOf(s, 'rune_astral_draft'); k++) queueDiscover(s, { kind: 'spell', extraCasts: 1 });
}

/** Apply ONE copy of a rune's reward — the shared path for a bought rune (`buyRune`, incl. Rune of Duplication's
 *  extra copy) and a God Mode grant (`godGrantRune`), so a second copy behaves the same however it arrived.
 *  DUPLICATES (owner rulings 2026-08-27, decisions q-runedup-*): a duplicate that cannot meaningfully
 *  stack pays the universal SWEETENER (Gold = half the rune's printed cost rounded up, plus a free
 *  refresh); a ruled-UNIQUE duplicate (Ornate Clock) does nothing at all; every OTHER duplicate simply
 *  re-applies its reward — and the counted `runeStacks` (ticked in `applyQuestReward`) is what turns
 *  that re-application into real stacking behaviour at every consumer (see runeDup.ts). */
function applyRuneCopyTo(s: RunState, rune: RuneDef, isDuplicate: boolean): void {
  if (isDuplicate && RUNE_DUP_UNIQUE.has(rune.id)) return; // owner: unique — a duplicate does nothing
  if (isDuplicate && RUNE_DUP_SWEETENER.has(rune.id)) {
    gainGold(s, Math.ceil(rune.cost / 2));
    s.freeRolls += 1;
    return;
  }
  // ONE-SHOT re-grants that cannot pay right now BANK to next turn (owner 2026-08-27: "rune of the
  // armory would get 10 random attachments, and then next turn it would fire again, since you cannot
  // have 20 cards in hand"). The pendingQuestRewards channel resolves rune ids at the rollover.
  if (isDuplicate && (rune.id === 'rune_armory' || rune.id === 'rune_spare_parts')) {
    const count = (rune.reward as { randomFilterCount?: number }).randomFilterCount ?? 0;
    if (count > 0 && s.hand.length + count > handCap(s)) {
      (s.pendingQuestRewards ??= []).push({ questId: rune.id, turnsLeft: 1 });
      return;
    }
  }
  if (isDuplicate && rune.id === 'rune_altar' && s.board.length === 0) {
    (s.pendingQuestRewards ??= []).push({ questId: rune.id, turnsLeft: 1 }); // an empty board sells nothing — fire next turn instead
    return;
  }
  // Reuse the quest-reward engine — it reads only `reward` + `name` off the def.
  applyQuestReward(s, { id: rune.id, name: rune.name, reward: rune.reward } as unknown as QuestDef, true, 'rune');
}

/** A rune's on-pick Armor (`RuneDef.armorOnPick`): adds to the run's Armor and lifts `maxArmor` to fit. */
function gainRunePickArmor(s: RunState, amount: number): void {
  if (amount <= 0) return;
  s.armor += amount;
  s.maxArmor = Math.max(s.maxArmor ?? 0, s.armor);
}

function applyQuestReward(s: RunState, def: QuestDef, allowRepeat: boolean, sourceKind: 'quest' | 'rune' = 'quest'): void {
  // RUNE DUPLICATE STACKING (owner rulings 2026-08-27): count every rune-reward application — buy, Rune of
  // Duplication's copy, a granted rune — so consumers can scale by the copy count (`runeStacksOf`). Ticked
  // here, the one chokepoint every rune application flows through. Banked re-fires (pendingQuestRewards)
  // arrive with sourceKind 'quest', so they never inflate the count.
  if (sourceKind === 'rune') s.runeStacks = { ...(s.runeStacks ?? {}), [def.id]: (s.runeStacks?.[def.id] ?? 0) + 1 };
  // ON-PICK ARMOR (owner 2026-11-15, R-RUNE-PICK-ARMOR-01): Grudge / Hazard Pay "Gain N Armor" — once per copy taken, at
  // this same chokepoint so a bought, duplicated or granted copy all pay it. A banked re-fire arrives as 'quest' and
  // never re-pays. `maxArmor` rises with it so the bar shows the gain; seat 0 re-seeds from the run before every hit.
  if (sourceKind === 'rune') gainRunePickArmor(s, RUNE_INDEX[def.id]?.armorOnPick ?? 0);
  const collector = currentCollector();
  if (collector.enabled) {
    // Resolve the key the SURFACE files this content under, rather than guessing a phase segment — a guessed
    // key would be an orphan identity presentation could not time.
    const key = sourceKind === 'rune' ? surfaceKeyForRune(def.id) : surfaceKeyForQuest(def.id);
    if (key) {
      withQuestRewardBeat(s, key, def.name, sourceKind, def.id, () => applyQuestRewardInner(s, def, allowRepeat));
      return;
    }
  }
  applyQuestRewardInner(s, def, allowRepeat);
}

function applyQuestRewardInner(s: RunState, def: QuestDef, allowRepeat: boolean): void {
  const r = def.reward;
  // Every rune reward records which rune installed it, so a trigger site can attribute itself back to the
  // badge. Harmless for quests (they key their own pulse off `completionCount`) and cheap — one write per
  // purchase, never on a hot path.
  //
  // A `combatFlag` reward is keyed by its FLAG, not by the kind: 29 runes share that one kind, so keying by
  // kind would credit every combat proc to whichever was bought last. Flags are `runeXxx` and reward kinds
  // are distinct names, so the two never collide in this map. (`runeThreshold` — the other shared kind —
  // needs no entry here: those are stored as a list, each carrying its own `sourceId`; see `procRuneId`.)
  const attrKey = r.kind === 'combatFlag' && typeof (r as { flag?: string }).flag === 'string'
    ? (r as { flag: string }).flag
    : r.kind;
  s.runeIdByKind = { ...(s.runeIdByKind ?? {}), [attrKey]: def.id };
  switch (r.kind) {
    case 'buffBoard':
      for (const c of s.board) addBuff(c, `Quest: ${def.name}`, r.attack, r.health);
      break;
    case 'grant': {
      // Quest / rune reward cards are guaranteed delivery — they OVERFLOW the hand cap rather than being dropped
      // when hand + board are full (owner ruling: never lose an earned reward). `overflow = true` on every grant.
      // A RUNE's grant over-caps only while that rune is being acquired (R-HAND-RUNE-TURN-01, owner 2026-10-20, narrowed
      // 2026-10-21 to the moment of the pick): true at its pickup (the buy wraps the reward in `withRuneAcquisition`),
      // but a banked re-fire later (Rune of the Gilded Spark's "another in 2 turns") respects the cap, on any turn.
      // Quest rewards keep the unconditional overflow.
      const ov = RUNE_INDEX[def.id] && !QUEST_INDEX[def.id] ? runeGrantOverflow() : true;
      if (r.eachRunTribe) grantOneOfEachTribe(s, ov);
      if (r.randomTribe && (r.randomCount ?? 0) > 0) grantRandomTribeMinion(s, r.randomTribe, r.randomCount!, ov);
      if ((r.randomSpell ?? 0) > 0) conjureToHand(s, runSpells(s).filter((c) => c.tier <= s.tier), r.randomSpell!, ov); // Hoard Spark's random spell
      // Set 2 — N random Dwarven ALES specifically (owner 2026-07-29). Drawn from the run's pool like every other
      // grant, so a set without the Ales grants nothing instead of injecting cards the run can't otherwise have.
      if ((r.randomAle ?? 0) > 0) conjureToHand(s, runSpells(s).filter((c) => ALE_IDS.includes(c.id)), r.randomAle!, ov);
      // Rubies are MINTED, never conjured: a Ruby's stats are base 1/1 plus the run's live `rubyBonus`, so
      // handing over a raw pool copy would give a late-run Kobold deck 1/1 Rubies while every other source
      // pays full strength.
      if ((r.randomRuby ?? 0) > 0) mintRubies(s, r.randomRuby!);
      if (r.randomFilter) grantRandomFilterMinion(s, r.randomFilter, r.randomFilterCount ?? 1, r.randomFilterExactTier, ov); // "N random Shout/Echo/Rally/Attachment minions"
      if (r.randomTier) grantRandomTierMinion(s, r.randomTier, r.randomCount ?? 1, ov); // Rune of the Pair — N random Tier-K minions
      // SET FORKS (2026-09-14): a granted id resolves to the pinned set's fork when one exists (`SET_FORKS` — empty
      // since Yazzus was unified 2026-09-16, kept for the next set that needs one).
      for (const raw of r.grantGolden ?? []) { // Leader of the Pack / Stormcalling — a GILDED copy (board-overflow safe)
        const id = forkedCardId(setIdOf(s), raw);
        if (!CARD_INDEX[id]) continue;
        const card = grantMinionToHandOrBoard(s, CARD_INDEX[id]!, true, ov);
        if (r.noTripleReward) card.noTripleReward = true; // Golden Bell / Gilded Wings: THIS copy gives no Triple Reward
      }
      for (const raw of r.cards ?? []) {
        const id = forkedCardId(setIdOf(s), raw);
        if (!CARD_INDEX[id]) continue;
        const card = grantMinionToHandOrBoard(s, CARD_INDEX[id]!, false, ov);
        // Apex Hunt: stamp the granted card (a Badgington) with extra keywords (Flurry + Ward) on the way in.
        if (r.grantKeywords) for (const kw of r.grantKeywords) if (!card.keywords.includes(kw)) card.keywords.push(kw);
      }
      if (allowRepeat && (r.repeatInTurns ?? 0) > 0) {
        (s.pendingQuestRewards ??= []).push({ questId: def.id, turnsLeft: r.repeatInTurns! });
      }
      break;
    }
    case 'shoutDouble':
      s.shoutDoubleCharges = (s.shoutDoubleCharges ?? 0) + r.count;
      break;
    case 'tribeAura':
      // Den Marker: "your <tribe> have +A/+H wherever they are" — fold into the tribe's run aura + buff now.
      grantTribeAura(s, r.tribe, r.attack, r.health, `Quest: ${def.name}`);
      break;
    case 'scalingTribeAura':
      if (r.event === 'summonCombat' && TRIBE_BEAST_REWARD.has(r.tribe)) {
        // Pack Mentality (owner ruling 2026-09-28, R-AURA-03): Beast buffs are COMBAT-ONLY. Nothing is granted to
        // the board, hand or Shop now; the quest banks its LEVEL (`attack`/`health`), which `simulate` gives all
        // Beasts at Start of Combat for that fight only, and which grows by the step every `per` combat summons.
        (s.questScalingAuras ??= []).push({ tribe: r.tribe, per: r.per, event: r.event, stepAttack: r.stepAttack, stepHealth: r.stepHealth, progress: 0, attack: r.attack, health: r.health });
        break;
      }
      // Any other tribe: apply the base aura now, then register it to GROW as its trigger event accrues.
      grantTribeAura(s, r.tribe, r.attack, r.health, `Quest: ${def.name}`);
      (s.questScalingAuras ??= []).push({ tribe: r.tribe, per: r.per, event: r.event, stepAttack: r.stepAttack, stepHealth: r.stepHealth, progress: 0 });
      break;
    case 'recurringGrant':
      // Feed the Alpha: conjure these cards to hand at the end of every turn for the rest of the run.
      // `everyTurns` (2026-08-20) is the CADENCE: absent = every turn (the flat list); set = the cadenced list,
      // which carries its own tick so the badge can count down. One field, one reader — not three rune flags.
      if ((r.everyTurns ?? 1) > 1) {
        for (const cardId of r.cards) (s.runeCadenceGrants ??= []).push({ cardId, everyTurns: r.everyTurns!, tick: 0, sourceId: def.id });
      } else {
        (s.questRecurringGrants ??= []).push(...r.cards);
        // …and a RUNE pays its first copy IMMEDIATELY, on top of the recurrence (owner report 2026-09-01:
        // "rune of hoardflame did not grant me a hoardflame"). The recurrence pays at TURN SETUP, and the
        // Runeforge opens partway THROUGH a shop turn — after that turn's setup has already run — so without
        // this the rune you just paid for hands you nothing until next turn. Exactly the bug (and the fix)
        // `runeTribeDrip` below carries from 2026-08-20, and it is what these runes print: "Get a Hoardflame.
        // Repeat every Start of Turn" — the *get* is now, the *repeat* is the list above.
        //
        // Scoped to runes on purpose. A QUEST's recurring grant completes mid-turn and keeps the one-turn
        // delay it has always had; changing that would silently re-balance four shipped quests that never
        // promised an immediate copy.
        // Keyed off the DEF ID, not `sourceKind`: `multi` re-enters `applyQuestReward` without it (deliberately
        // — that is what stops a multi-reward rune counting twice in `runeStacks`), and Hoardflame's grant is a
        // sub-reward of a `multi`. `def.id` survives the spread; the parameter does not.
        if (RUNE_INDEX[def.id]) {
          for (const cardId of r.cards) {
            const cardDef = CARD_INDEX[forkedCardId(setIdOf(s), cardId)]; // the pinned set's fork when it has one
            if (!cardDef) continue;
            conjureToHand(s, [cardDef], 1);
            procRuneId(s, def.id); // the badge pulses for the copy it just handed over, as it does every turn
          }
        }
      }
      break;
    // ── 2026-08-19 owner rune batch ──────────────────────────────────────────────────────────────────────
    case 'runeTribeDrip': {
      // Rune of Basic/Epic <tribe>: a per-turn tribe faucet. PUSHED (not assigned) so two tribe runes both pay.
      const drip = { tribe: r.tribe, count: r.count };
      (s.runeTribeDrip ??= []).push(drip);
      // …and it pays ONCE IMMEDIATELY on top of the recurrence (owner report 2026-08-20: taking the rune
      // granted nothing until the next turn). Same rule Rune of Ruby Resonance follows above — buying a rune
      // mid-turn must not feel like buying nothing. The Runeforge opens DURING a shop turn, after that turn's
      // setup faucet has already run, so this can't double-pay on the turn it is taken.
      payTribeDrip(s, drip);
      break;
    }
    case 'runeSpellDouble':
      // Rune of Hoardflame / Dragon Breath: this spell id casts an extra time. Pushed so a duplicated rune
      // stacks (`spellCasts` multiplies once per entry), matching how the other multicast sources behave.
      (s.runeSpellDouble ??= []).push(r.spellId);
      break;
    case 'runeGlider':
      // Rune of the Glider: stacks additively, so two Gliders give the Dragon both grants on a play.
      s.runeGlider = { attack: (s.runeGlider?.attack ?? 0) + r.attack, health: (s.runeGlider?.health ?? 0) + r.health };
      break;
    case 'runeWarDrum':
      // Stacks: two Drums make the turn's charged Shout trigger that many more times.
      s.runeWarDrum = (s.runeWarDrum ?? 0) + r.extra;
      break;
    case 'runeEmbers':
      s.runeEmbers = true;
      break;
    case 'runeRefreshments':
      s.runeRefreshments = true;
      break;
    case 'runeBaller':
      // `sales` starts at 0 — the FIRST sale after taking it is the +1 Attack step.
      s.runeBaller = { step: r.step, sales: s.runeBaller?.sales ?? 0 };
      break;
    case 'runeWishbone':
      s.runeWishbone = true;
      break;
    case 'runeMight':
      s.runeMight = true;
      break;
    case 'runeChipperSticker':
      s.runeChipperSticker = true;
      break;
    // ── 2026-08-20 owner rune batch ──────────────────────────────────────────────────────────────────
    case 'runeSpellEcho':
      // ONE budget shared by Living Magic (1) and Perfect Recall (2): holding both raises the per-turn ceiling
      // to 3 rather than the two firing independently. `used` is preserved so a mid-turn purchase doesn't
      // silently refund a copy already spent this turn.
      s.runeSpellEcho = { uses: (s.runeSpellEcho?.uses ?? 0) + r.uses, used: s.runeSpellEcho?.used ?? 0 };
      break;
    case 'runeDraconicCuriosity':
      s.runeDraconicCuriosity = true;
      break;
    case 'runeSeasonedLedger':
      // Accumulates: a second copy makes every play pay both grants, and the shared `played` count keeps one
      // countdown rather than two drifting ones.
      s.runeSeasonedLedger = {
        attack: (s.runeSeasonedLedger?.attack ?? 0) + r.attack,
        health: (s.runeSeasonedLedger?.health ?? 0) + r.health,
        per: r.per,
        played: s.runeSeasonedLedger?.played ?? 0,
      };
      break;
    case 'runeEchoedArrival':
      s.runeEchoedArrival = { per: r.per, tick: s.runeEchoedArrival?.tick ?? 0, ...(r.firstEachTurn ? { firstEachTurn: true } : {}) };
      break;
    case 'runeSharedSpoils':
      s.runeSharedSpoils = true;
      break;
    case 'runeHeavyPayroll':
      s.runeHeavyPayroll = {
        attack: (s.runeHeavyPayroll?.attack ?? 0) + r.attack,
        health: (s.runeHeavyPayroll?.health ?? 0) + r.health,
      };
      break;
    case 'runeHeldStrength':
      // OWNER REWORK 2026-08-27 (q-runedup-oneshot revise): no longer a one-shot on acquire — now a standing
      // "Start of Combat: give your left and right-most minions the stats of the left-most card in your hand"
      // rune. Armed here; the held stats are read LIVE when the combat is built (`questCombatMods`), and a
      // duplicate fires the grant once per copy (`runeStacksOf`).
      s.runeHeldStrength = true;
      break;
    case 'runePendant':
      // Rune of the Pendant: a duplicate can only ever RAISE the ceiling it gilds within, never lower it.
      s.runePendant = Math.max(s.runePendant ?? 0, r.maxTier);
      break;
    case 'impAura':
      // Imp Census: permanently improve your Imps +A/+H run-wide (bumps `impBuff`; also buffs current board/hand
      // Imps). Repeats via the reward's `repeatInTurns` (folded through `multi`).
      buffImpsRunWide(s, r.attack, r.health, `Quest: ${def.name}`);
      break;
    case 'beastPlayBuff':
      // Den Marker: arm the run-wide Den-Mother aura — every Beast played/summoned gains +A/+H (climbing every
      // `per` Beasts). Applied in the recruit onSummon path (see `applyDenMarker`); stacks with a real Den Mother.
      s.denMarker = { attack: r.attack, health: r.health, step: r.step, per: r.per, count: 0 };
      break;
    case 'combatFlag': {
      // Blood Trail / Echoing Coop / Law of Teeth / The Old Hunt / Shared Circuit: arm the run-wide combat mod.
      s.questFlags ??= {};
      // DUPLICATION (owner ruling 2026-08-06). Applying the same combat flag twice used to write the same
      // value over itself, so Rune of Duplication was a silent no-op on 23 Epic runes — the owner held two
      // Rune of the Procession and saw one trigger. Two shapes, both handled here:
      //  · AMOUNT-carrying flags ACCUMULATE (`+=`), so two Finality = 14 Imps, two Gemstorm = 4 Rubies.
      //  · BOOLEAN flags can't express "more", so the copy count is recorded and the DISPATCHER fires that
      //    many times (see `flagCopies` + `runeAvenge`).
      const add = (prev: number | undefined, amount: number): number => (prev ?? 0) + amount;
      s.flagCopies ??= {};
      if (r.season1) s.season1Runes = { ...(s.season1Runes ?? {}), [r.flag]: true }; // set 6: this flag runs its Season 1 rule
      if (r.flag === 'oldHunt') s.questFlags.oldHunt = add(s.questFlags.oldHunt, r.amount ?? 0);
      else if (r.flag === 'sharedCircuit') s.sharedCircuitWard = add(s.sharedCircuitWard, r.amount ?? 0); // amount = Mechs warded at SoC
      else if (r.flag === 'pitWithoutEnd') s.pitWithoutEndImps = add(s.pitWithoutEndImps, r.amount ?? 0); // amount = Imps on board wipe
      else if (r.flag === 'assemblyLine') s.questFlags.assemblyLine = r.amount ?? 4; // Avenge N → a Money Bot to hand
      // The Burning Legion carries a USE COUNT rather than a boolean — an unbounded "Imps copy themselves"
      // fills the board on the first swing.
      else if (r.flag === 'burningLegion') s.questFlags.burningLegion = add(s.questFlags.burningLegion, r.amount ?? 3);
      else if (r.flag === 'runeFinality') s.questFlags.runeFinality = add(s.questFlags.runeFinality, r.amount ?? 7); // amount = Warded Imps summoned
      else if (r.flag === 'runeCinderLedger') s.questFlags.runeCinderLedger = add(s.questFlags.runeCinderLedger, r.amount ?? 6); // amount = the Imp improve
      else if (r.flag === 'runeGemstorm') s.questFlags.runeGemstorm = add(s.questFlags.runeGemstorm, r.amount ?? 2); // amount = Rubies per Kobold
      else if (r.flag === 'runeEngraving') s.questFlags.runeEngraving = true;
      else if (r.flag === 'runeUnderdog') s.questFlags.runeUnderdog = true;
      else if (r.flag === 'runeStokedMenagerie') s.questFlags.runeStokedMenagerie = true;
      else if (r.flag === 'runeGemGolem') s.questFlags.runeGemGolem = true;
      else if (r.flag === 'runeChef') s.questFlags.runeChef = true;
      else if (r.flag === 'runeDragonscale') s.questFlags.runeDragonscale = add(s.questFlags.runeDragonscale, r.amount ?? 3);
      else if (r.flag === 'runeTemperedTime') s.questFlags.runeTemperedTime = true;
      else if (r.flag === 'runeSavagery') s.questFlags.runeSavagery = true;
      else if (r.flag === 'runeCrucible') s.questFlags.runeCrucible = add(s.questFlags.runeCrucible, r.amount ?? 3);
      else if (r.flag === 'runeHerald') s.questFlags.runeHerald = true;
      else if (r.flag === 'runeBloodAndCoin') s.questFlags.runeBloodAndCoin = add(s.questFlags.runeBloodAndCoin, r.amount ?? 4); // amount = Gold banked
      else if (r.flag === 'runeWildHunt') s.questFlags.runeWildHunt = add(s.questFlags.runeWildHunt, r.amount ?? 1);        // amount = Health per Beast attack (the rune authors 1 since the 2026-08-02 rebalance; the old ?? 3 fallback was a trap)
      else if (r.flag === 'runeRemains') s.questFlags.runeRemains = add(s.questFlags.runeRemains, r.amount ?? 3);           // amount = Shop buff per 5 summons
      else if (r.flag === 'runeReinvestment') s.questFlags.runeReinvestment = add(s.questFlags.runeReinvestment, r.amount ?? 1); // amount = Shop buff per summon
      else if (r.flag === 'runeBrood') s.questFlags.runeBrood = add(s.questFlags.runeBrood, r.amount ?? 3);               // amount = Imps per combat
      else if (r.flag === 'runeLivingEchoes') s.questFlags.runeLivingEchoes = add(s.questFlags.runeLivingEchoes, r.amount ?? 3); // amount = Heralds per combat
      else if (r.flag === 'runeAttackingGems') s.questFlags.runeAttackingGems = add(s.questFlags.runeAttackingGems, r.amount ?? 1); // amount = Rubies per attack
      else if (r.flag === 'runeOverflow') s.questFlags.runeOverflow = add(s.questFlags.runeOverflow, r.amount ?? 4);           // amount = the permanent board buff
      else if (r.flag === 'runeCarrionCoin') s.questFlags.runeCarrionCoin = add(s.questFlags.runeCarrionCoin, r.amount ?? 3); // amount = the Avenge threshold (3, balance 9/23)
      else if (r.flag === 'runeUndertow') s.questFlags.runeUndertow = add(typeof s.questFlags.runeUndertow === 'number' ? s.questFlags.runeUndertow : 0, r.amount ?? 4); // amount = the Ward budget
      else if (r.flag === 'runeAshenPayroll') s.questFlags.runeAshenPayroll = add(s.questFlags.runeAshenPayroll, r.amount ?? 3); // amount = Imps needed
      // The 2026-08-20 pair: `amount` is a THRESHOLD, not a magnitude, so a second copy must NOT accumulate it
      // (two Returning Packs would mean "every 12 Beasts" — strictly worse than one). Assigned, and the copy
      // count below is what makes the dispatcher pay twice per trip.
      else if (r.flag === 'runeReturningPack') s.questFlags.runeReturningPack = r.amount ?? 5;   // amount = Beasts per payout (5, balance 9/23)
      else if (r.flag === 'runeGraveRefreshment') s.questFlags.runeGraveRefreshment = r.amount ?? 2; // amount = Echoes per free refresh
      else s.questFlags[r.flag] = true;
      // Rune of the Runic Primer (Set 3 Dragon runes): "Get 2 Runebinds" pays NOW for the copy just acquired; every Start of Turn
      // after pays for every copy held (`runicPrimerTurnStart`).
      if (r.flag === 'runeRunicPrimer') payRunicPrimer(s, 1);
      // Every flag records how many copies are held; the boolean ones are the reason it exists (a second
      // `true` says nothing), and the amount ones carry it harmlessly for the badge/live-text layer.
      s.flagCopies[r.flag] = (s.flagCopies[r.flag] ?? 0) + 1;
      // Set 3 rune batch 3: the two AURA-STYLE grafts (Echoing Kobolds, Aggressive Golems) land on every body the
      // run already holds, board and hand; later arrivals are stamped at their arrival + the action-boundary sweep.
      if (r.flag === 'runeEchoingKobolds' || r.flag === 'runeAggressiveGolems' || r.flag === 'runeStellarEchoes' || r.flag === 'runeImpLegion' || r.flag === 'runeRankAndFile' || r.flag === 'runeWarmUp') for (const c of [...s.board, ...s.hand]) applyRuneGrafts(s, c);
      // SHOP MADNESS (Set 2 Basic, owner 2026-11-13): "Minions in your Shop have +3/+3" is the permanent run-wide Shop
      // buff (every offer now and every one that enters later, per copy taken); "always 6 minions" fills the row now.
      // DEEP BOND: a Mountainbond already past the new 5 (it was counting to 8) keeps its progress just short of a payout,
      // so taking the rune never pays by itself and the meter under it reads true.
      // HIGH KING: the same rule for a Brill that was counting to 10.
      if (r.flag === 'runeHighKing') {
        for (const c of [...s.board, ...s.hand]) {
          if (season1ForkBase(c.cardId) === BRILL_ID && (c.goldTick ?? 0) >= HIGH_KING_EVERY) c.goldTick = HIGH_KING_EVERY - 1; // a Season 1 fork too
        }
      }
      if (r.flag === 'runeGrevlinInc') grevlinIncOnAcquire(s);
      if (r.flag === 'runeDiscoverability') queueDiscover(s, { kind: 'spell' }); // the pick itself casts twice too
      if (r.flag === 'runeDeepBond') {
        for (const c of [...s.board, ...s.hand]) {
          if (c.cardId === MOUNTAINBOND_ID && (c.goldTick ?? 0) >= DEEP_BOND_EVERY) c.goldTick = DEEP_BOND_EVERY - 1;
        }
      }
      if (r.flag === 'runeShopMadness') {
        captureRuneStir(s, 'rune_shop_madness', () => applyRunShopBuff(s, SHOP_MADNESS_BUFF.attack, SHOP_MADNESS_BUFF.health, 'Shop Madness'));
        refillShopMadness(s);
      }
      // END OF QUARTER (Set 2 Basic, owner 2026-11-13): the cards already in the Shop roll now (this copy's roll only);
      // every card that enters later rolls as it arrives (`stampNewShopOffers` / the spell slot).
      if (r.flag === 'runeEndOfQuarter') rollEndOfQuarter(s, [...s.shop, s.spell]);
      break;
    }
    case 'questGoldTribeBuff':
      s.questGoldTribeBuff = { tribe: r.tribe, per: r.per, attack: r.attack, health: r.health, tick: 0 };
      break;
    case 'rubyStatGain': {
      // Raises Ruby STRENGTH rather than buffing anything on the board: Rubies in hand grow with it (see
      // `rubyStatGain` in recruit.ts), and every future Ruby is minted at the new value.
      const rb = s.rubyBonus ?? { attack: 0, health: 0 };
      s.rubyBonus = { attack: rb.attack + r.attack, health: rb.health + r.health };
      for (const c of s.hand) if (CARD_INDEX[c.cardId]?.ruby) { c.attack += r.attack; c.health += r.health; }
      break;
    }
    case 'rubyExtraCasts':
      if (r.scope === 'firstEachTurn') {
        s.rubyFirstExtraCasts = (s.rubyFirstExtraCasts ?? 0) + r.amount;
        // The widest window wins when sources stack (Gem Circuit's 1 + Resonance's 2 → 2).
        s.rubyFirstCastWindow = Math.max(s.rubyFirstCastWindow ?? 1, r.firstN ?? 1);
      } else s.rubyExtraCasts = (s.rubyExtraCasts ?? 0) + r.amount;
      break;
    case 'runeFacetwright':
      s.runeFacetwright = true;
      break;
    case 'runeDuplication':
      s.runeDuplication = true;
      break;
    case 'runeSpellstone': {
      s.runeSpellstone = true;
      // Fold the run's CURRENT spell power into Rubies already in hand (2026-08-14). A minted Ruby bakes its
      // stats, and the spell-power hand-walk in `reduce` only fires on a DELTA — buying the rune moves no
      // delta, so without this a Ruby you were holding would sit at its old value forever while every Ruby
      // minted after the purchase came in bigger. Same bookkeeping `rubyStatGain` does for a `rubyBonus` gain.
      const spA = spellAttackBonus(s);
      const spH = spellHealthBonus(s);
      if (spA > 0 || spH > 0) {
        for (const card of s.hand) {
          if (CARD_INDEX[card.cardId]?.ruby) { card.attack += spA; card.health += spH; }
        }
      }
      break;
    }
    case 'runeWhiteWolf':
      // A COUNT, so a duplicated copy is a second Mentor's worth of teaching (owner ruling 2026-08-06).
      // `=== true` covers a legacy save that stored the old boolean.
      s.runeWhiteWolf = (typeof s.runeWhiteWolf === 'number' ? s.runeWhiteWolf : s.runeWhiteWolf === true ? 1 : 0) + 1;
      break;
    case 'runeProfitSharing':
      // ACCUMULATES: a duplicate makes every Gold gain pay both grants (recurring family, owner 2026-08-27).
      s.runeProfitSharing = { tribe: r.tribe, attack: (s.runeProfitSharing?.attack ?? 0) + r.attack, health: (s.runeProfitSharing?.health ?? 0) + r.health };
      break;
    case 'runeSharedTable':
      // ACCUMULATES: a duplicate doubles what each Ale cast hands out (unique-engine doubling, owner 2026-08-27).
      s.runeSharedTable = { attack: (s.runeSharedTable?.attack ?? 0) + r.attack, health: (s.runeSharedTable?.health ?? 0) + r.health };
      break;
    case 'runeDistillation':
      s.runeDistillation = true;
      break;
    case 'runeLiquidation':
      s.runeLiquidation = true;
      break;
    case 'runeRedirection':
      s.runeRedirection = true;
      break;
    case 'runeBrokerage':
      s.runeBrokerage = true;
      break;
    case 'runeSellRubies':
      s.runeSellRubies = (s.runeSellRubies ?? 0) + r.count;
      break;
    case 'runeOpenMarket':
      // ACCUMULATES (+ keeps the turn gate): a duplicate doubles the permanent Shop buff per trigger
      // (unique-engine doubling, owner 2026-08-27).
      s.runeOpenMarket = { attack: (s.runeOpenMarket?.attack ?? 0) + r.attack, health: (s.runeOpenMarket?.health ?? 0) + r.health, usedThisTurn: s.runeOpenMarket?.usedThisTurn ?? false };
      break;
    case 'runeThreshold':
      // An ARRAY: several threshold runes can be held at once, each banking its own remainder.
      // `buff` is CLONED, never shared with the (frozen, module-level) rune def: an escalating threshold
      // (Compounding Wages' `step`) mutates its own grant in place, and writing through to the def would
      // grow the printed rune for every future run in the process.
      (s.runeThresholds ??= []).push({ sourceId: def.id, meter: r.meter, per: r.per, tick: 0, grantSpell: r.grantSpell, grantAle: r.grantAle, grantRuby: r.grantRuby, grantCards: r.grantCards ? [...r.grantCards] : undefined, exceptShoutsFrom: r.exceptShoutsFrom ? [...r.exceptShoutsFrom] : undefined, castStatSpell: r.castStatSpell, buff: r.buff ? { ...r.buff, step: r.buff.step ? { ...r.buff.step } : undefined } : undefined, rubyAll: r.rubyAll, replaceShopWith: r.replaceShopWith, demonConsumeShop: r.demonConsumeShop, oncePerTurn: r.oncePerTurn, once: r.once, grantGoldNextTurn: r.grantGoldNextTurn, resetEachTurn: r.resetEachTurn, grantGold: r.grantGold, improveRuby: r.improveRuby ? { ...r.improveRuby } : undefined, grantOneOf: r.grantOneOf ? [...r.grantOneOf] : undefined, grantRandomTribe: r.grantRandomTribe, castCards: r.castCards ? [...r.castCards] : undefined, grantRandomRuby: r.grantRandomRuby, grantRandomWhisper: r.grantRandomWhisper, discoverSpell: r.discoverSpell, armAleRepeat: r.armAleRepeat });
      break;
    case 'motherlode':
      // ACCUMULATES: two Motherlodes play each incoming Ruby on 4 random minions (recurring family, owner 2026-08-27).
      s.motherlode = { count: (s.motherlode?.count ?? 0) + r.count, tribe: r.tribe };
      break;
    case 'consumeDoubleFirstEachTurn':
      s.consumeDoubleFirstEachTurn = true;
      break;
    case 'spellCost':
      s.spellCostMod += r.cost;
      break;
    case 'endlessVerse':
      s.spellFirstDoubleEachTurn = true;
      s.endlessVerse = { per: r.per, tick: 0 };
      break;
    case 'shopBuff':
      applyRunShopBuff(s, r.attack, r.health, 'Quest reward');
      break;
    case 'shopBuffPerShouts':
      s.shopBuffPerShouts = { per: r.per, attack: r.attack, health: r.health, tick: 0 };
      break;
    case 'shopBuffOnRefresh':
      s.shopBuffOnRefresh = { attack: r.attack, health: r.health, step: r.step, per: r.per, grown: 0, tick: 0 };
      break;
    case 'shopAuraGrowing':
      // Rune of the Wheel: the base +A/+H lands ONCE, now — it's a standing aura, so it rides the permanent
      // `tavernBuyBonus` channel (current AND future offers inherit it). The meter then improves it by
      // +step/+step every `per`-th refresh — see `applyShopRefreshQuestBuff`.
      captureRuneStir(s, 'rune_wheel', () => applyRunShopBuff(s, r.attack, r.health, 'Wheel'));
      s.shopAuraGrow = { step: r.step, per: r.per, tick: 0, grown: 0 };
      break;
    case 'aleExtraCasts':
      s.aleExtraCasts = (s.aleExtraCasts ?? 0) + (r.amount ?? 1);
      break;
    case 'tribeRallySlaughterExtra':
      // War Council: arm the tribe-scoped extra trigger. One field, any tribe — see the note on the flag.
      s.questTribeRallySlaughter = r.tribe;
      break;
    case 'shoutRepeat':
      // Hoardwake / The Hoard Wakes (always) → +1 permanent Battlecry trigger (stacks); Warm Embers
      // (firstEachRound) → the first Shout each turn triggers twice.
      if (r.scope === 'always') s.shoutExtraAlways = (s.shoutExtraAlways ?? 0) + 1;
      else s.shoutFirstDoubleEachRound = true;
      break;
    case 'endOfTurnRepeat':
      // Parliament of Flame: your End-of-Turn effects trigger an extra time (stacks, like Chronos).
      s.endOfTurnExtra = (s.endOfTurnExtra ?? 0) + 1;
      break;
    case 'recurringEndOfTurn':
      // Ruby grants pay out ONCE IMMEDIATELY on top of the per-turn recurrence (owner ask 2026-08-06:
      // "when you get the rune it should give you a gem immediately") — buying Resonance mid-turn should
      // not feel like buying nothing until End of Turn. Scoped to the Ruby effects only: the other
      // recurring effects (shop-eating Demons, Facetwright) are turn-structure rituals, not resources.
      if (r.effect === 'grantRuby') mintRubies(s, 1);
      if (r.effect === 'grantRuby2') mintRubies(s, 2);
      // Echoing Roar / The Hoard Wakes: a recurring End-of-Turn effect fired every turn for the rest of the run.
      // `turns` bounds the recurrence (Quick Study); without it the effect lasts the run, as before.
      if (r.turns) (s.questRecurringLimited ??= []).push({ effect: r.effect, turnsLeft: r.turns });
      else (s.questRecurringEndOfTurn ??= []).push(r.effect);
      break;
    case 'gainGold':
      // `immediate` → spend it THIS shop (Rune of Small Fortune: "Get N Gold immediately"). Otherwise bank it
      // into your NEXT shop (Bone Ledger — the standard "Get N Gold" channel, surviving the per-turn embers
      // reset like Hoarder / Bounty Bot's bonus Gold). A Runeforge opens during a shop turn, so += is immediate.
      if (r.immediate) gainGold(s, r.amount);
      else s.bonusEmbersNextTurn = (s.bonusEmbersNextTurn ?? 0) + r.amount;
      break;
    case 'echoRepeat':
      // Funeral Engine (always) → +1 permanent Echo trigger (stacks like Sylus); Grave Contract / Last Rites
      // (firstEachCombat) → the first Echo each combat fires one extra time (additive across both).
      if (r.scope === 'always') s.echoExtraAlways = (s.echoExtraAlways ?? 0) + 1;
      else s.echoFirstEachCombat = (s.echoFirstEachCombat ?? 0) + 1;
      break;
    case 'boneThrone':
      // The Bone Throne: every `every` friendly deaths in combat, trigger your leftmost Echo (permanent).
      s.boneThroneStep = r.every;
      break;
    case 'rallyRepeat':
      // Infinite Assembly (always) → +1 permanent Rally trigger; Spark Permit / Overclocked Core
      // (firstEachCombat) → the first Rally each combat fires one extra time (additive across both).
      if (r.scope === 'always') s.rallyExtraAlways = (s.rallyExtraAlways ?? 0) + 1;
      else s.rallyFirstEachCombat = (s.rallyFirstEachCombat ?? 0) + 1;
      break;
    case 'fodderReward':
      // Small Offering: queue Fodder into your next shop + a persistent run-wide Fodder buff.
      for (let i = 0; i < (r.fodder ?? 0); i++) (s.pendingTavern ??= []).push('fred');
      if ((r.attack ?? 0) > 0 || (r.health ?? 0) > 0) buffFodderRunWide(s, r.attack ?? 0, r.health ?? 0, `Quest: ${def.name}`);
      break;
    case 'gainMaxGold':
      s.maxGoldBonus = (s.maxGoldBonus ?? 0) + r.amount; // Shop License: permanent +max Gold, above the cap
      gainGold(s, r.amount); // reflect the raised max in THIS turn's spendable Gold too
      break;
    case 'discover': {
      // Reward-kind 'discover' — open a minion Discover at your CURRENT tier, or at `r.tier` when the reward
      // PINS one (Rune of the Scout → Tier 5, Rune of the Champion → Tier 6, Rune of the Summit → Tier 7).
      // An AUTHORED tier is honoured as written: it is deliberate content, and clamping it to the run's
      // ceiling would silently downgrade a Tier 7 reward to Tier 6 whenever the Summit rift is off — which
      // is exactly when those rewards are the ONLY way to reach Tier 7. Only a DERIVED tier (falling back to
      // the live shop tier) is clamped, since that one can legitimately overshoot.
      const t = r.tier ?? Math.min(s.tier, maxTierFor(s.rift));
      // queueDiscover, NOT openDiscover: a quest can complete on the same turn the Runeforge opens, and two
      // quests can pay out together — a direct open would draw this offer on top of the other modal.
      // `filter` (Catacomb / Rising Echoes → an Echo minion) narrows the offer; `grantKeywords` (Rising Echoes
      // → Rise + Taunt) rides on the RUN rather than the spec, because it is consumed when the PICK is taken,
      // not when the offer opens. Note it drops `exactTier` when filtered: pinning the exact tier as well as
      // the trigger usually empties the pool, and an empty Discover is a reward that silently never arrives.
      if (r.filter) queueDiscover(s, { kind: 'minion', tier: t, filter: r.filter });
      else queueDiscover(s, { kind: 'minion', tier: t, exactTier: t });
      if (r.grantKeywords?.length) s.discoverKeywords = [...r.grantKeywords];
      break;
    }
    case 'discoverGreaterQuest':
      // Rune of the Second Path: Discover one of the minions Greater Quests grant as rewards.
      queueDiscover(s, { kind: 'pool', ids: greaterQuestRewardMinions() });
      break;
    case 'dupeFirstBuy':
      s.dupeFirstBuyEachTurn = true; // Dupes: the first minion bought each turn is copied to hand
      break;
    case 'spellRepeat':
      // Ancient Runes (always) → all spells cast twice; Spell Thesis (firstEachTurn) → first spell each turn twice.
      if (r.scope === 'always') s.spellDoubleAlways = true;
      else s.spellFirstDoubleEachTurn = true;
      break;
    case 'minionCost':
      s.minionCostOverride = r.cost; // Merchant's Mark / Coran's Merchant's Road: shop minions cost this much
      break;
    // ── Hero quest rewards (Fi / Coran, 2026-08-21) ──
    case 'duosRune':
      armDuosRune(s, r); // DUOS-ONLY RUNES (R-DUOS-RUNES-01): the engines in `duosRunes.ts`
      break;
    case 'grantRune': {
      // Spare Forge / Runic Passage: a random rune of that rarity, handed over outright — no forge, no pick,
      // no Gold. It goes through the SAME apply-then-own path a BOUGHT rune takes (`case 'buyRune'`), so a
      // granted rune is indistinguishable from a forged one downstream: badge row, tallies, saves, replays.
      // SET SCOPING (owner ruling 2026-09-24, "limit to the runs own set only"): draw only runes offered in the
      // run's PINNED set (`setIdOf`, never the live registry) — `sets` absent means every set, the same test the
      // Runeforge applies. Archived runes live in neither array, so they never come up.
      const owned = new Set(s.ownedRunes ?? []);
      const runSet = setIdOf(s);
      const pool = (r.rarity === 'epic' ? EPIC_RUNES : RUNES)
        .filter((rn) => runeOfferedIn(rn, runSet))
        .filter((rn) => !rn.duos || !!s.duos) // Duos-only runes: a Duos run only (R-DUOS-RUNES-01)
        .filter((rn) => !owned.has(rn.id));
      if (pool.length === 0) break; // owns every rune of the rarity — a no-op beats granting a duplicate
      const rng = makeRng(s.rngCursor);
      const rune = pool[rng.int(pool.length)]!;
      s.rngCursor = rng.state();
      // A granted rune is an acquired rune: its own reward resolution may over-cap the hand (R-HAND-RUNE-TURN-01).
      withRuneAcquisition(() => applyQuestReward(s, { id: rune.id, name: rune.name, reward: rune.reward } as unknown as QuestDef, true, 'rune'));
      (s.ownedRunes ??= []).push(rune.id);
      break;
    }
    case 'freeFirstBuy':
      // First Pick: shares the Freedom rift's per-turn spend marker, so holding both never yields two freebies.
      s.questFreeFirstBuy = true;
      break;
    case 'tier7Access':
      s.tier7Access = true; // Open Road / Summit Passage — the flag `hasTier7Access` reads
      break;
    case 'gildCopies':
      s.gildCopies = r.copies; // Gilded Shortcut: Gild at 2 copies (read via `gildCopiesNeeded`)
      break;
    case 'upgradeShopTier': {
      // Summit Passage's free step: raise the tier without charging, then re-base the next price off the new
      // tier exactly as a paid upgrade does (the `payCommission` citadel idiom). Reads `hasTier7Access`, so the
      // Tier-7 unlock sitting EARLIER in the same `multi` reward is already in effect and this step can use it.
      const ceiling = hasTier7Access(s) ? 7 : maxTierFor(s.rift);
      const tierBefore = s.tier;
      for (let i = 0; i < r.by && s.tier < ceiling; i++) s.tier += 1;
      s.upgradeCost = s.tier >= ceiling ? 0 : (CONFIG.upgradeCost[s.tier + 1] ?? 0);
      lateBloomerOnUpgrade(s, s.tier - tierBefore); // Late Bloomer (Set 2 batch): a free upgrade is an upgrade
      break;
    }
    case 'attachmentDeal':
      // Attachment Issues: every shop is guaranteed a Magnetic offer, and every Attachment costs `cost` Gold.
      s.attachmentCost = r.cost;
      s.alwaysAttachmentShop = true;
      // Apply to the CURRENT shop right away: price every Magnetic offer at the deal (the next roll re-applies +
      // guarantees one). No Magnetic in the current shop → it appears after the next refresh.
      for (const o of s.shop) if (CARD_INDEX[o.cardId]?.keywords.includes('M')) o.cost = r.cost;
      break;
    case 'friedCircuits':
      s.friedCircuitsStepAtk = r.stepAttack; // Fried Circuits: each buy buffs shop Mechs by step × buys (escalating)
      s.friedCircuitsStepHp = r.stepHealth;
      s.friedCircuitsBuys = 0;
      break;
    case 'undeadSpellAura':
      s.forsakenWillAttack = r.attack; // Forsaken Will: each spell cast grants your Undead aura +attack
      break;
    case 'baneDemonAura':
      // Bane's Existence: arm the widen — Banes now also buff all your Demons run-wide on each Battlecry trigger.
      s.baneBuffsDemons = { attack: r.attack, health: r.health };
      break;
    case 'slaughterRepeat':
      s.slaughterFirstEachCombat = (s.slaughterFirstEachCombat ?? 0) + 1; // Author's Hand
      break;
    case 'shoutEdgeBuff':
      // Twin Sun Oath: every Shout you trigger buffs your leftmost + rightmost board minion (stacks if re-armed).
      // Rune of the Drake Skull (balance 9/23) carries a `tribe`: the left- and right-most DRAGON instead —
      // its own field, so a Twin Sun Oath held beside it keeps buffing the board's ends.
      if (r.tribe) {
        s.shoutEdgeTribeBuff = {
          tribe: r.tribe,
          attack: (s.shoutEdgeTribeBuff?.attack ?? 0) + r.attack,
          health: (s.shoutEdgeTribeBuff?.health ?? 0) + r.health,
        };
        break;
      }
      s.shoutEdgeBuff = {
        attack: (s.shoutEdgeBuff?.attack ?? 0) + r.attack,
        health: (s.shoutEdgeBuff?.health ?? 0) + r.health,
      };
      break;
    case 'goldFodder':
      // Food for Gold: arm the per-`per`-Gold Fodder drip (spendGold ticks it). Fresh remainder on arm.
      s.foodForGold = { per: r.per, attack: r.attack, health: r.health };
      s.foodForGoldTick = 0;
      break;
    // ── Runeforge rune rewards ──
    case 'runeSpellDrip':
      s.spellDripPer = r.per; // Rune of Spellslinging: every `per` Gold spent → a random spell (spendGold ticks it)
      s.spellDripTick = 0;
      break;
    case 'runeStructure':
      s.runeStructure = true; // Rune of Structure: playing an Attachment also gives a random spell
      break;
    case 'runeConsume':
      // Rune of Consumption: each Consume bumps the Fodder aura. ACCUMULATES — a duplicate doubles the bump
      // per Consume (recurring family, owner 2026-08-27).
      s.runeConsume = { attack: (s.runeConsume?.attack ?? 0) + r.attack, health: (s.runeConsume?.health ?? 0) + r.health };
      break;
    case 'goldPouchValue':
      // Rune of Pillaging: your Gold Pouches are worth this much (never LOWERED: Midas × Ancient of Fortune makes them 3).
      s.goldPouchValue = Math.max(s.goldPouchValue ?? 0, r.value);
      break;
    case 'runeSummoning':
      s.runeSummoning = true; // Rune of Summoning: each spell cast improves your Imps +1/+1
      break;
    case 'runeKindling':
      s.runeKindling = true; // Rune of Kindling: each spell cast gives your leftmost minion +3/+3
      break;
    case 'runeScales':
      s.runeScales = true; // Rune of Scales: each spell cast gives your Dragons +1/+1
      break;
    case 'runeHappyBirthday':
      // GIFTS (owner design 2026-08-26): a random Gift now, then another every `every` turns (3 since the owner's
      // 2026-10-10 balance; 2 before). The tick counts waves since the last payout, so the cadence is exact
      // regardless of when the rune was bought.
      s.runeHappyBirthday = true;
      s.giftBirthdayEvery = r.every ?? 2;
      s.giftBirthdayTick = 0;
      grantRandomGift(s);
      break;
    case 'runeMerryChristmas':
      // The epic half: a CHOICE of Gift, first one immediately (like the Long Shift), then every `every` turns (2 since
      // the owner's 2026-10-10 balance; every Start of Turn before). Happy Birthday's counter pattern.
      s.runeMerryChristmas = true;
      s.giftChristmasEvery = r.every ?? 1;
      s.giftChristmasTick = 0;
      queueDiscover(s, { kind: 'pool', ids: [...GIFT_IDS] });
      break;
    case 'runeRubyDrip':
      // Rune of Resonance: a random Ruby every Start of Turn — and the first one NOW, on purchase (the owner's
      // 2026-08-06 ask for this rune: "when you get the rune it should give you a gem immediately").
      s.runeRubyDrip = true;
      mintRandomRubies(s, 1);
      break;
    case 'runeLongShift':
      s.runeLongShift = true; // Rune of the Long Shift: Discover 2 Shop spells, repeated every Start of Turn
      // Owner reword 2026-08-17 ("Discover 2 Shop Spells. Repeat every start of turn"): the first pair fires
      // the moment you take the rune, rather than making you wait a turn for a 2-cost epic to do anything.
      queueDiscover(s, { kind: 'spell' });
      queueDiscover(s, { kind: 'spell' });
      break;
    case 'runeBartering':
      s.runeBartering = true; // Rune of Bartering: Shout minions sell for 2 Gold
      break;
    case 'runeTwinGilding':
      s.runeTwinGilding = true; // Rune of Twin Gilding: Gild at 2 copies instead of 3
      break;
    case 'runeDenMother':
      s.runeDenMother = true; // Rune of the Den Mother: Den Mother buffs herself too
      break;
    case 'runeDisplayCase':
      s.runeDisplayCase = true; // Rune of the Display Case: Market Tormentor also enchants the left-most slot
      break;
    case 'runeBlart':
      s.runeBlart = true; // Rune of Blart: Bob Blart gains both end Shop minions' stats
      break;
    case 'runeVaultkeeper':
      s.runeVaultkeeper = true; // Rune of the Vaultkeeper: Vaultkeeper also buffs an adjacent minion
      break;
    case 'runeSellersMarket':
      s.runeSellersMarket = true; // sell → board +A/+H
      if (r.attack !== undefined || r.health !== undefined) s.runeSellersMarketStats = { attack: r.attack ?? 0, health: r.health ?? 0 }; // the Season 1 fork's +4/+4
      break;
    case 'runeButcherBoard': s.runeButcherBoard = true; break; // Display Case (Season 1): Contract Butchers buff your minions too
    case 'runeFreshPages':
      s.runeFreshPages = true; // Discover a Shop spell, repeated every Start of Turn
      // Owner reword 2026-08-20 ("Discover a spell. Repeat at start of turn."), same shape as
      // `runeLongShift`: the first Discover fires on purchase instead of making you wait a turn.
      queueDiscover(s, { kind: 'spell' });
      break;
    case 'runeStrangeCaravan': if (r.endOfTurn) s.runeStrangeCaravanEot = true; else s.runeStrangeCaravan = true; break; // Start of Turn: uncontrolled-type minion
    case 'runeWindowShopping': s.runeWindowShopping = true; break; // first 3 Refreshes each turn are free
    case 'runeOpenEnrollment': s.runeOpenEnrollment = true; break; // Refresh offers an extra dominant-type minion
    case 'runeTradeIn': if (r.sells) s.runeTradeInSells = r.sells; else s.runeTradeIn = true; break;             // first sale → next minion of that type −1 Gold
    case 'runeRestocking': s.runeRestocking = true; break;       // first buy refills its slot with a 2-Gold minion
    case 'runeCollector': s.runeCollector = true; break;         // 3 types bought → Discover one of them
    case 'runeBargainBin': s.runeBargainBin = true; break;       // first Refresh fills the Shop with 1-Gold minions
    case 'runeShopkeep':
      // Rune of Shopkeep: reduce the upgrade cost by 3 NOW, and again each End of Turn (see applyEndOfTurn).
      s.runeShopkeep = true;
      s.upgradeCost = Math.max(CONFIG.upgradeCostFloor, s.upgradeCost - 3);
      break;
    case 'runeScale':
      s.runeScale = { count: r.count, attack: r.attack, health: r.health, per: r.per, tick: 0 }; // Gold-spend buffs random allies
      break;
    case 'runeCopies':
      // Rune of Copies: arm the per-turn copy — at the start of each shop, copy a random board minion to hand.
      s.runeCopies = true;
      break;
    case 'runeEmpowerment':
      s.runeEmpowerment = true; // Rune of Empowerment (Epic): your hero power triggers twice
      break;
    case 'runeTempering':
      s.runeTempering = true; // Rune of Tempering: the first Attachment each turn also grants Ward
      break;
    case 'runeReplication':
      s.runeReplication = true; // Rune of Replication: the first Attachment each turn copies onto the leftmost Mech
      break;
    case 'runeCoffers': s.runeCoffers = true; break;
    case 'runeEnchantment': s.runeEnchantment = true; break;
    // Rune of the Crown ACCUMULATES its payoff: same 6-spell meter, doubled extra per copy (threshold family,
    // owner 2026-08-27: "double the OUTPUT", never the meter).
    case 'runeCrown': s.runeCrown = { per: r.per, attack: (s.runeCrown?.attack ?? 0) + r.attack, health: (s.runeCrown?.health ?? 0) + r.health }; break;
    case 'runeLapidary': s.runeLapidary = true; break;
    case 'runeLastingCadence': s.runeLastingCadence = true; break;
    case 'runeCombatProwess': s.runeCombatProwess = true; break;
    // The Deep pays its first minion NOW (owner 2026-09-23: "Get a random Tier 7 minion. Repeat at Start of
    // Turn") — the same rule the tribe drips and the every-turn grants follow: the Runeforge opens partway through
    // a shop turn, after that turn's setup has run, so without this the rune hands over nothing until next turn.
    // The cadence (owner 2026-10-07: "Repeat every 2 turns") starts counting from the purchase; a second copy
    // keeps the running countdown rather than restarting it (it pays per copy at the next due turn anyway).
    case 'runeDeep':
      s.runeDeep = r.tier;
      if (s.runeDeepTick == null) { s.runeDeepEvery = r.every ?? 1; s.runeDeepTick = 0; }
      payDeep(s);
      break;
    // Guiding Candle ACCUMULATES the window: two copies = the first FOUR refreshes each turn are Tier-6-only
    // (unique-engine doubling, owner 2026-08-27). The live `left` widens with it so the extra lands this turn too.
    case 'runeGuidingCandle': s.runeGuidingCandle = { count: (s.runeGuidingCandle?.count ?? 0) + r.count, tier: r.tier, left: (s.runeGuidingCandle?.left ?? 0) + r.count }; break;
    // Muster COUNTS its armed refreshes: a duplicate re-arms, so two copies make the next two refreshes
    // musters (one-shot family, owner 2026-08-27: "work for the first 2 refreshes this turn").
    case 'runeMuster': s.runeMuster = (typeof s.runeMuster === 'number' ? s.runeMuster : s.runeMuster ? 1 : 0) + 1; break;
    // Foundry keeps its meter on a re-apply (a duplicate must not reset progress); the payout doubles via
    // `runeStacksOf` at the trip (threshold family, owner 2026-08-27).
    case 'runeFoundry': s.runeFoundry = { per: r.per, sold: s.runeFoundry?.sold ?? 0 }; break;
    // Rune of the Voicekeeper (2026-10-07): a duplicate keeps the meter (its banked sales survive); the payout
    // doubles via `runeStacksOf` at the trip (threshold family, owner 2026-08-27), like the Foundry.
    case 'runeVoicekeeper': s.runeVoicekeeper = { per: r.per, tribe: r.tribe, sold: s.runeVoicekeeper?.sold ?? [] }; break;
    // RUNE-OWNED EQUIPMENT (2026-10-07): record the ownership (the Start-of-Turn rebuild re-grants from it) and hand
    // the Equipment over NOW, with its own charge ready — a rune bought this turn is usable this turn. A second copy
    // of the rune collapses into the one entry (`grantRuneEquipment` is idempotent), as duplicate sources do.
    case 'runeEquip': {
      const list = (s.runeEquipment ??= []);
      if (!list.some((x) => x.equipmentId === r.equipmentId)) list.push({ runeId: def.id, equipmentId: r.equipmentId });
      // THE EQUIP ANIMATION (owner ruling 2026-10-07: "the same animation that an equip unit uses"): the full
      // `equip` cue. Unlike a minion's, a rune's grant of an Equipment you already hold adds nothing (no charge), so
      // it is silent. The rune has no body: the cue names the RUNE and the UI starts the
      // animation from its badge in the rune rack.
      const news = !holdsEquipment(s, r.equipmentId);
      grantRuneEquipment(s, def.id, r.equipmentId);
      if (news) stampEquipFx(s, { kind: 'equip', uid: `rune:${def.id}`, cardId: def.id, equipmentId: r.equipmentId, runeId: def.id });
      break;
    }
    case 'runeCorruptedTome': s.runeCorruptedTome = true; break;
    case 'runeGroveweaver': s.runeGroveweaver = true; break;
    case 'runeSharedPour': s.runeSharedPour = true; break;
    case 'runeAftermarket': s.runeAftermarket = true; break;
    case 'runeSpellhide': s.runeSpellhide = true; break;
    case 'runeLastWord': s.runeLastWord = true; break;
    case 'runeRunicHoard': s.runeRunicHoard = true; break;
    case 'runeBanquetHall': s.runeBanquetHall = true; break;
    // Owner rework 2026-09-23: an End-of-Turn recurrence (the Lapidary shape — a boolean the EoT builder turns
    // into one virtual entry per copy held) and a Lasso-cast watcher read by `castSpell`.
    case 'runeFiveBanners': s.runeFiveBanners = true; if (r.health) s.runeFiveBannersHealth = r.health; break;
    case 'runeLassoing': s.runeLassoing = true; break;
    case 'runeCrucibleChoir': s.runeCrucibleChoir = true; break;
    case 'runeEldersVoice': s.runeEldersVoice = true; break; // End of Turn: the first played Shout fires twice
    case 'runeFullMeasure': s.runeFullMeasure = true; break;
    case 'runeMountainTrade': s.runeMountainTrade = true; break;
    case 'runeOpenAppetite': s.runeOpenAppetite = true; break;
    // ── Set 3 batch 2 (2026-09-16), tranche C ──
    case 'runeAmplification': s.runeAmplification = true; break; // pays at End of Turn (`amplifyUnactivated`)
    case 'runeGrandWorkshop': {
      // "Amplify your equipment" NOW, then every Start of Turn (the rebuild site).
      s.runeGrandWorkshop = true;
      const amped = amplifyAllHeld(s);
      if (amped.length > 0) procRuneId(s, 'rune_grand_workshop', amped.length);
      break;
    }
    case 'runeRedGiant': s.runeRedGiant = true; break; // pays per Starform consume (`redGiantSpellBite`)
    case 'runeGambleBoth': s.runeGambleBoth = true; break; // Rune of Gambling: `spellGambleTierPull` pays a minion AND a spell
    case 'runeSoulScript':
      s.runeSoulScript = true;
      starformSoulScriptBake(s); // a token already out inherits the standing Undead Aura at once
      break;
    case 'runeBroodmaster': s.runeBroodmaster = true; break;
    case 'cardTribes': {
      // Rune of Drakko: a RUN-LEVEL type override, union-only (a second copy is a no-op). Stamped onto every copy
      // already in hand / on the board at once; Shop offers and pools read it through `defIsTribe(def, t, state)`.
      const cur = s.cardTribes?.[r.cardId] ?? [];
      const next = [...cur, ...r.tribes.filter((t) => !cur.includes(t))];
      s.cardTribes = { ...(s.cardTribes ?? {}), [r.cardId]: next };
      syncRunTribes(s);
      break;
    }
    // ── Set 3 batch 2 (2026-09-16) — tranche A (Spirit / Celestial runes) ──────────────────────────────────
    // Amount-carrying rewards ACCUMULATE (a duplicate doubles the output); boolean flags multiply at their site.
    case 'runeChosenVessel': s.runeChosenVessel = { attack: (s.runeChosenVessel?.attack ?? 0) + r.attack, health: (s.runeChosenVessel?.health ?? 0) + r.health }; break;
    case 'runeDeepCurrents': s.runeDeepCurrents = { count: r.count, attack: (s.runeDeepCurrents?.attack ?? 0) + r.attack, health: (s.runeDeepCurrents?.health ?? 0) + r.health }; break;
    case 'runeRevelerDrip': {
      // Rune of the Traveling Festival: a random Reveler now AND every turn setup (the tribe-drip rule — buying a
      // rune mid-turn must not feel like buying nothing; the setup faucet has already run this turn).
      s.runeRevelerDrip = (s.runeRevelerDrip ?? 0) + r.count;
      payRevelerDrip(s, r.count);
      break;
    }
    // Rune of the Traveling Festival's "+2/+2 more" is applied ONCE per Reveler trigger (owner 2026-09-16: "the 2/2 is
    // 1 time") — it never accumulates per copy held or across triggers. A second copy still pays its drip half.
    case 'runeRevelerExtra': s.revelerExtra = { attack: Math.max(s.revelerExtra?.attack ?? 0, r.attack), health: Math.max(s.revelerExtra?.health ?? 0, r.health) }; break;
    case 'runeGrowingChorus': s.runeGrowingChorus = { attack: (s.runeGrowingChorus?.attack ?? 0) + r.attack, health: (s.runeGrowingChorus?.health ?? 0) + r.health, improve: (s.runeGrowingChorus?.improve ?? 0) + r.improve, played: s.runeGrowingChorus?.played ?? [] }; break;
    case 'runeChartedSkies': s.runeChartedSkies = { at: r.at }; break;
    case 'runeStarCrashBonus': s.starCrashBonus = { attack: (s.starCrashBonus?.attack ?? 0) + r.attack, health: (s.starCrashBonus?.health ?? 0) + r.health }; break;
    case 'runeFestivalWages': s.runeFestivalWages = true; break;
    case 'runeMeteorShower': s.runeMeteorShower = true; break;
    case 'runeAstralRefrain': s.runeAstralRefrain = { at: r.at }; break;
    case 'runeAstralDraft':
      // Start-of-Turn Discover, paid ONCE NOW as well (the "Get X. Repeat every Start of Turn" convention): the
      // forge opens after this turn's setup, so without this the rune hands over nothing until next turn.
      s.runeAstralDraft = true;
      payAstralDraft(s);
      break;
    case 'runeDreamMirror': s.runeDreamMirror = true; break;
    case 'runeWakingDreams': s.runeWakingDreams = { attack: (s.runeWakingDreams?.attack ?? 0) + r.attack, health: (s.runeWakingDreams?.health ?? 0) + r.health }; break;
    case 'runeSharedRevelry': s.runeSharedRevelry = true; break;
    case 'runeProcessionPlay': s.runeProcessionPlay = (s.runeProcessionPlay ?? 0) + r.count; break; // +N returns per copy (repeat family)
    case 'runeFestivalCircuit': s.runeFestivalCircuit = r.count; break; // the window doubles per copy at the sell site
    case 'runeSharedReflection': s.runeSharedReflection = true; break;
    case 'runeUnbrokenVein': s.runeUnbrokenVein = true; break;
    case 'runeLivingGrowth': s.runeLivingGrowth = true; break;
    case 'runeSecondLife': {
      // Taunt + Rise on every Scavver, the ones already on the board included — a rune that only reached
      // FUTURE copies would read as doing nothing to the board you bought it for. New arrivals are covered by
      // `applySecondLife` on the buy/play paths.
      s.runeSecondLife = true;
      for (const c of s.board) applySecondLife(s, c);
      for (const c of s.hand) applySecondLife(s, c);
      break;
    }
    case 'runeConduit': s.runeConduit = true; break;
    case 'runeVault': s.runeVault = true; break;
    case 'runeAltar': {
      // Sell the ENTIRE board through the sell case's own rituals: the shared value helper, then the on-sell
      // and minion-sold notifications, so Hoard Whelp / Voicekeeper behave exactly as a manual sell. The
      // 3-Gold premium lands once per body on top of the normal sell value.
      const toSell = [...s.board];
      for (const sold of toSell) {
        const i = s.board.findIndex((c) => c.uid === sold.uid);
        if (i < 0) continue; // an on-sell effect removed it already
        s.board.splice(i, 1);
        gainGold(s, sellValueWithBonus(sold, s) + (r.goldPer ?? 3));
        if (s.nextSellBonus) s.nextSellBonus = 0;
        fireOnSell(s, sold);
        s.soldThisTurn = [...(s.soldThisTurn ?? []), sold.cardId];
        fireOnMinionSold(s, sold);
        tradeInOnSale(s);
      }
      break;
    }
    // ── Set 3 batch 2 (2026-09-16) — tranche B (Starform / Equipment / Undead runes) ──
    case 'runeFirstLight':
      // Creates the token NOW (a second copy simply re-arms the +8/+8 doubling; the create is a no-op with one out —
      // the buy path's "immediate value" is the token itself).
      s.runeFirstLight = true;
      createStarform(s, { cardId: def.id, name: def.name });
      break;
    case 'runeAccretion': s.runeAccretion = true; break;
    case 'runeEventide': s.runeEventide = true; break;
    case 'runeEfficientTooling': s.runeEfficientTooling = (s.runeEfficientTooling ?? 0) + r.less; break; // −2 per copy
    case 'runeQuickRelease': s.runeQuickRelease = true; break;
    case 'runeResonantArms':
      // ONE meter, doubled payout per copy (meter family) — the tick survives a duplicate.
      s.runeResonantArms = { per: r.per, attack: r.attack, health: r.health, tick: s.runeResonantArms?.tick ?? 0 };
      break;
    case 'runeLastRites': s.runeLastRites = true; break;
    case 'runeCrowdedCrypt': s.runeCrowdedCrypt = { attack: r.attack, health: r.health, times: r.times }; break;
    case 'runeOpenConstellation': s.runeOpenConstellation = true; break;
    case 'runeSupernova': s.runeSupernova = true; break;
    case 'runeStolenConstellations': s.runeStolenConstellations = true; break;
    case 'runeSpellweaving': s.runeSpellweaving = (s.runeSpellweaving ?? 0) + r.count; break; // 3 casts per copy
    case 'runeOvercharge': s.runeOvercharge = (s.runeOvercharge ?? 0) + 1; break; // one free activation per copy
    case 'runeDismantling': s.runeDismantling = true; break;
    case 'runeCounterrotation': s.runeCounterrotation = r.count; break;
    case 'runeEmptyHands':
      // A Discover narrowed to Equip minions (any tier up to the shop's); the pick is stamped free on TAKE.
      s.runeEmptyHands = true;
      s.discoverEquipFree = true;
      queueDiscover(s, { kind: 'minion', tier: Math.min(s.tier, maxTierFor(s.rift)), filter: 'equip' });
      break;
    case 'runeLastTool':
      s.runeLastTool = true;
      for (const c of [...s.board, ...s.hand]) applyRuneGrafts(s, c);
      break;
    case 'runeEndlessMarch':
      s.runeEndlessMarch = true;
      for (const c of [...s.board, ...s.hand]) applyRuneGrafts(s, c); // a duplicate re-sweeps the Skeleton count
      break;
    case 'runeGraveOrbit': s.runeGraveOrbit = { attack: r.attack, health: r.health }; break;
    // ── Set 3 rune batch 3 (owner 2026-09-25) ──
    case 'runeGemmedDecisions': s.runeGemmedDecisions = true; break;
    case 'runeRedStorm': {
      // "Get a Veinstorm." on pickup (a rune reward is never dropped to a full hand), then the cast rider below.
      s.runeRedStorm = true;
      const vs = CARD_INDEX[forkedCardId(setIdOf(s), 'veinstorm')]; // the pinned set's fork when it has one (Season 1)
      if (vs) conjureToHand(s, [vs], 1, true);
      break;
    }
    case 'runeStormingVeins': {
      s.runeStormingVeins = (s.runeStormingVeins ?? 0) + r.extra; // +2 per copy held (repeat family)
      const vs = CARD_INDEX[forkedCardId(setIdOf(s), 'veinstorm')]; // the pinned set's fork when it has one (Season 1)
      if (vs) conjureToHand(s, [vs], 1, true);
      break;
    }
    case 'runeChoices':
      // The Prismatic Pick mechanism (owner ruling 2026-09-25): a Choose-Both charge, re-armed at every turn setup
      // (after the per-turn clear). The turn you take it counts too: one charge NOW, per copy applied.
      s.runeChoices = true;
      s.chooseBothCharges = (s.chooseBothCharges ?? 0) + 1;
      break;
    case 'runeSoldChoices': s.runeSoldChoices = true; break;
    case 'runeLorekeeping': s.runeLorekeeping = true; break;
    case 'runeThrift': s.runeThrift = true; break;
    case 'runeFlagship': s.runeFlagship = true; break;
    case 'runeBrew': s.runeBrew = true; break;
    case 'runeEvolution': {
      // Transform each board minion into a random minion of `tier` from the run's pinned pool. Buffs and
      // golden do NOT carry — this rune's own contract (Strange Revision, by contrast, keeps the body's stats and golden).
      const pool = poolOf(s).all.filter((c) => !c.spell && !c.token && !c.ruby && c.tier === (r.tier ?? 4));
      if (pool.length > 0) {
        const rng = makeRng(s.rngCursor);
        s.board = s.board.map((c) => {
          if (isCore(c)) return c; // NEXUS: the Core is never replaced
          const pick = pool[rng.int(pool.length)]!;
          return { uid: c.uid, cardId: pick.id, tribe: pick.tribe, attack: pick.attack, health: pick.health, keywords: [...pick.keywords], golden: false };
        });
        s.rngCursor = rng.state();
      }
      break;
    }
    case 'runeTranscription': s.runeTranscription = (s.runeTranscription ?? 0) + (r.count ?? 2); break;
    // Treasure Map schedules into an ARRAY: a duplicate books a SECOND payout with its own countdown instead
    // of resetting the first (one-shot family, owner 2026-08-27). Legacy single-slot saves still tick.
    case 'runeTreasureMap': (s.runeTreasureMaps ??= []).push({ turns: r.turns ?? 2, gold: r.gold ?? 10 }); break;
    case 'runeGoldenSplinter': s.runeGoldenSplinter = { at: r.at ?? 15, tier: r.tier ?? 5 }; break;
    case 'runeRefrain':
      s.runeRefrain = true; // Rune of Refrain: your 3rd Shout each turn returns the turn's first Shout to hand
      break;
    case 'runeTransfusion':
      s.runeTransfusion = true; // Rune of Transfusion: a Demon Consume also feeds your leftmost minion
      break;
    case 'runeEndlessAppetite':
      s.runeEndlessAppetite = true; // Rune of Endless Appetite: the first Consume each turn fans out to all other Demons
      break;
    case 'runeSummit':
      // Rune of the Summit: turns 9 and 11 open a Tier 7 Discover (owner 2026-11-23). The tick only counts shops.
      s.runeSummit = true;
      s.runeSummitTick = 0;
      break;
    case 'mintRubies':
      // Rune of Gemcutting: Rubies at a FIXED stat line, not 1/1 + rubyBonus.
      mintRubies(s, r.count, undefined, { attack: r.attack, health: r.health });
      break;
    case 'runeSecondPath':
      // Two Tier-6 Discovers whose picks are overwritten to 20/20 (owner sheet 2026-07-31).
      queueDiscover(s, { kind: 'minion', tier: 6, exactTier: 6, setStats: { attack: 20, health: 20 } });
      queueDiscover(s, { kind: 'minion', tier: 6, exactTier: 6, setStats: { attack: 20, health: 20 } });
      break;
    case 'runeChampion': {
      // A T4, T5 and T6 Discover of the board's dominant tribe, resolved NOW (forge time) — the same
      // dominant-tribe read Tribe Portal uses. No dominant tribe (empty/neutral board) → untyped Discovers.
      const champTribe = dominantBoardTribe(s) ?? undefined;
      for (const t of [4, 5, 6]) queueDiscover(s, { kind: 'minion', tier: t, exactTier: t, tribe: champTribe });
      break;
    }
    case 'runeContraband':
      s.runeContraband = true;
      break;
    case 'runeCadence':
      s.runeCadence = true;
      break;
    case 'runeGemscript':
      s.runeGemscript = true;
      break;
    case 'runeMatriarch':
      s.runeMatriarch = true;
      break;
    case 'runeConductor':
      // Owner sheet 2026-07-31: End of Turn effects trigger 2 MORE times — riding `endOfTurnExtra`, the same
      // permanent repeat counter Parliament of Flame uses (was: a start-of-shop full EoT re-trigger).
      s.endOfTurnExtra = (s.endOfTurnExtra ?? 0) + 2;
      break;
    case 'runeMastery':
      s.runeMastery = true; // Rune of Mastery: every Improve step applies twice (shop + combat)
      break;
    case 'openEpicRuneforge':
      // Deferred: arm it now, open at the START of NEXT turn (after this turn's combat). `pendingForgeDeferred`
      // blocks the mid-turn modal-close drains from opening it early (owner bug 2026-07-13: it opened mid-turn
      // and the player had already spent the Gold they needed for the runes). Reached by The Epic Runeforge quest.
      s.pendingEpicRuneforge = pendingEpicForges(s) + 1;
      s.pendingForgeDeferred = true;
      break;
    case 'scheduleRuneforge':
      // Arm a Runeforge visit for a future turn's start (opened by advanceCombat's start-of-turn sequencing).
      // `onWave` BOOKS the Epic forge for an absolute wave (Rune of the Epic Forge → 8, or next turn when that
      // has passed); a booking on top of one the run already holds (Guardian's own turn 8) COUNTS a second
      // forge for that turn — both open on turn 8, one after the other (owner 2026-09-22: "can we just book 2
      // runeforges here"; until then the rune's forge slid to the turn after purchase, audit find 2026-08-06).
      // Otherwise it's next turn — deferred so a mid-turn modal-close can't open it on the turn the rune was
      // bought (owner bug 2026-07-13).
      if (r.onWave != null) bookEpicForge(s, Math.max(r.onWave, s.wave + 1));
      else if (r.forge === 'epic') {
        s.pendingEpicRuneforge = pendingEpicForges(s) + 1;
        s.pendingForgeDeferred = true;
        // "…next turn INSTEAD OF turn 9": claim the run's Epic forge so the standing turn-9 one stands down.
        s.epicForgeClaimed = true;
        // Rune of the Ornate Clock: "Gain 2 Gold" is paid NOW, on resolve, exactly once (owner 2026-09-22, "fix
        // rune of ornate clock": the reward carried `gold: 2` but only the Basic branch below ever paid it).
        if (r.gold) gainGold(s, r.gold);
      }
      else s.pendingBasicForge = { gold: r.gold, deferred: true }; // the Basic forge pays its Gold the turn it opens
      break;
    case 'multi':
      // The Hoard Wakes: several rewards at once — apply each sub-reward through this same path.
      for (const sub of r.rewards) applyQuestReward(s, { ...def, reward: sub }, allowRepeat);
      break;
  }
}

/** Fold a persistent "your <tribe> have +A/+H wherever they are" aura into the run: stack it into the tribe's
 *  buy-time aura channel (so future creations inherit it) AND buff every current board + hand member now. Only
 *  Beast ships a quest aura today (its `beastBuyAtk`/`beastBuyHp` channel); other tribes still get the immediate
 *  board/hand buff and wire their own buy-channel when they get auras. Shared by tribeAura / scalingTribeAura /
 *  The Old Hunt / Pack Mentality growth. */
/** Reward tribes whose "aura" is a COMBAT-ONLY grant (R-AURA-03) — quest data, not a body tribe check. */
const TRIBE_BEAST_REWARD: ReadonlySet<Tribe> = new Set<Tribe>(['beast']);

function grantTribeAura(s: RunState, tribe: Tribe, attack: number, health: number, label: string): void {
  if (tribe === 'beast') {
    s.beastBuyAtk = (s.beastBuyAtk ?? 0) + attack;
    s.beastBuyHp = (s.beastBuyHp ?? 0) + health;
  }
  if (attack !== 0 || health !== 0) {
    for (const c of [...s.board, ...s.hand]) {
      if (isTribe(c, tribe)) addBuff(c, label, attack, health);
    }
  }
}

/** This combat's count of a quest objective's event (combat-phase only): the Echo objective reads the
 *  Deathrattle tally; attack / summonCombat / slaughter read `playerQuestTally`, tribe-narrowed. */
function combatEventCount(result: CombatResult, o: { event: QuestObjectiveEvent; tribe?: Tribe }): number {
  if (o.event === 'deathrattle') return result.playerDeathrattles;
  if (o.event === 'friendlyDeath') return result.playerDeaths ?? 0;
  if (o.event === 'rally') return result.playerRallies ?? 0;
  if (o.event === 'summonImp') return result.playerImpsSummoned ?? 0;
  const t = result.playerQuestTally;
  if (!t) return 0;
  if (o.event === 'attack') return o.tribe ? (t.attackByTribe[o.tribe] ?? 0) : t.attack;
  // A `summon` objective (Forest Grove's "Summon 5 Beasts") counts summons in BOTH phases — recruit summons tick
  // via the reducer's `advanceQuests`, and combat summons add here (they read the same combat summon tally).
  if (o.event === 'summonCombat' || o.event === 'summon') return o.tribe ? (t.summonCombatByTribe[o.tribe] ?? 0) : t.summonCombat;
  if (o.event === 'slaughter') return o.tribe ? (t.slaughterByTribe[o.tribe] ?? 0) : t.slaughter;
  if (o.event === 'slaughterKeyword') return t.slaughterKeyword; // The Red Trail — tribe-agnostic
  // "Give <tribe> N total stats" (Skybound Pact / Taragosa's Inheritance): combat buffs to that tribe, on top of
  // the recruit-phase diff (see the `tribeStats` advance in advanceQuests).
  if (o.event === 'tribeStats') return o.tribe ? (t.statGainByTribe[o.tribe] ?? 0) : 0;
  return 0;
}

/** Advance every active, incomplete COMBAT-phase quest by this fight's tally (+N); complete + apply the reward
 *  at the threshold. Called once per settled combat (the recruit-phase `advanceQuests` handles +1 actions). */
function advanceCombatQuests(s: RunState, result: CombatResult): void {
  for (const aq of s.activeQuests ?? []) {
    if (aq.completed) continue;
    const def = QUEST_INDEX[aq.questId];
    if (!def) continue;
    if (def.objective.event === 'compound') {
      advanceCompound(s, aq, def, (def.objective.parts ?? []).map((p) => combatEventCount(result, p)));
      continue;
    }
    const inc = combatEventCount(result, def.objective);
    if (inc <= 0) continue;
    aq.progress += inc;
    resolveQuestThreshold(s, aq, def);
  }
}

/** Pack Mentality: grow each registered scaling aura by this combat's tally of its trigger event, stepping the
 *  aura up once per `per` accrued (leftover carries in `progress`). */
function growScalingAuras(s: RunState, result: CombatResult): void {
  for (const sa of s.questScalingAuras ?? []) {
    // A Beast + summon-in-combat aura (Pack Mentality) grows LIVE during the fight — its level is already folded
    // in via `playerBeastBuy*Gain` above, so here we only sync the leftover progress the engine reported
    // (re-growing from the tally would double-count).
    if (sa.tribe === 'beast' && sa.event === 'summonCombat') {
      if (result.playerBeastScaleProgress !== undefined) sa.progress = result.playerBeastScaleProgress;
      continue;
    }
    const inc = combatEventCount(result, { event: sa.event, tribe: sa.tribe });
    if (inc <= 0) continue;
    sa.progress += inc;
    while (sa.progress >= sa.per) {
      sa.progress -= sa.per;
      grantTribeAura(s, sa.tribe, sa.stepAttack, sa.stepHealth, 'Pack Mentality');
    }
  }
}

/** The ONGOING combat mods a not-yet-completed quest's reward would arm — so `simulate` can activate them the
 *  instant the quest completes MID-COMBAT (Feeding Line → `{feedingLine:true}`). Only boolean `combatFlag`
 *  rewards whose mod key equals the flag name (the common ongoing effects); the amount-based flags
 *  (oldHunt / assemblyLine / sharedCircuit / pitWithoutEnd) and non-flag rewards get no mid-combat mod — they
 *  still complete + arm at settle for the NEXT fight. Walks `multi` rewards. Returns undefined when none. */
function pendingQuestMods(reward: QuestDef['reward']): QuestCombatMods | undefined {
  const out: Record<string, boolean> = {};
  const walk = (r: QuestDef['reward']): void => {
    if (r.kind === 'combatFlag' && r.flag !== 'oldHunt' && r.flag !== 'assemblyLine' && r.flag !== 'sharedCircuit' && r.flag !== 'pitWithoutEnd') {
      out[r.flag] = true;
    } else if (r.kind === 'multi') for (const sub of r.rewards) walk(sub);
  };
  walk(reward);
  return Object.keys(out).length ? (out as QuestCombatMods) : undefined;
}

/** The first CARD a quest's reward grants (named grant / gilded copy), walking `multi` — flown to hand as the
 *  live "→ hand" visual the moment the quest completes mid-combat. Undefined for non-card rewards. */
function pendingRewardCard(reward: QuestDef['reward']): string | undefined {
  let found: string | undefined;
  const walk = (r: QuestDef['reward']): void => {
    if (found) return;
    if (r.kind === 'grant') found = r.cards?.[0] ?? r.grantGolden?.[0];
    else if (r.kind === 'multi') for (const sub of r.rewards) walk(sub);
  };
  walk(reward);
  return found;
}

/** The player's active, INCOMPLETE quests whose objective counts a COMBAT event — threaded into `simulate` so
 *  they can complete + activate mid-fight (see `CombatSideState.pendingQuests`). Compound / recruit-only
 *  objectives are excluded (they settle post-combat as before). */
const PENDING_COMBAT_EVENTS = new Set<QuestObjectiveEvent>(['attack', 'summonCombat', 'summon', 'slaughter', 'slaughterKeyword', 'deathrattle', 'rally']);
export function buildPendingCombatQuests(s: RunState): PendingCombatQuest[] {
  const out: PendingCombatQuest[] = [];
  for (const aq of s.activeQuests ?? []) {
    if (aq.completed) continue;
    const def = QUEST_INDEX[aq.questId];
    if (!def) continue;
    const o = def.objective;
    if (!PENDING_COMBAT_EVENTS.has(o.event) || typeof o.count !== 'number') continue;
    out.push({ questId: aq.questId, event: o.event, count: o.count, tribe: o.tribe, progress: aq.progress, mods: pendingQuestMods(def.reward), rewardCardId: pendingRewardCard(def.reward) });
  }
  return out;
}

/** Build the run-wide combat modifiers (`QuestCombatMods`) threaded into `simulate()`: the Beast Health aura
 *  plus any armed quest combat flags. */
/** Pack Mentality's registered scaling entry (the Beast + summon-in-combat one), if armed. A quest-DATA match, not
 *  a body tribe check. Since 2026-09-28 (R-AURA-03) it carries the combat-only level (`attack`/`health`). */
function packMentalityOf(s: RunState): NonNullable<RunState['questScalingAuras']>[number] | undefined {
  return (s.questScalingAuras ?? []).find((a) => a.tribe === 'beast' && a.event === 'summonCombat');
}

/** The `shout` threshold meters a fight can carry and pay (see `QuestCombatMods.shoutMeters`). */
function shoutMetersFor(s: RunState): QuestCombatMods['shoutMeters'] {
  const out: NonNullable<QuestCombatMods['shoutMeters']> = [];
  for (const t of s.runeThresholds ?? []) {
    if (t.meter !== 'shout' || !t.sourceId || t.oncePerTurn || t.once) continue;
    // Rune of the Echoing Shouts (2026-10-07): a `tribe` buff with no escalation pays mid-fight too — the side's
    // living members of the tribe, for this fight (the Drake Skull / Starsong combat rule).
    const tribeBuff = t.buff?.target === 'tribe' && t.buff.tribe && !t.buff.step
      ? { tribe: t.buff.tribe, attack: t.buff.attack, health: t.buff.health, label: RUNE_INDEX[t.sourceId]?.name ?? 'Rune' }
      : undefined;
    if (!t.grantSpell && !t.grantOneOf?.length && !t.grantCards?.length && !tribeBuff) continue;
    out.push({
      sourceId: t.sourceId, per: t.per, tick: t.tick, grantSpell: t.grantSpell, grantOneOf: t.grantOneOf ? t.grantOneOf.map((id) => forkedCardId(setIdOf(s), id)) : undefined, // the set's fork (Season 1 Hoardflame)
      ...(t.grantCards?.length ? { grantCards: t.grantCards.map((id) => forkedCardId(setIdOf(s), id)) } : {}), // Rune of the Whelps (2026-10-07)
      ...(t.exceptShoutsFrom?.length ? { exceptShoutsFrom: [...t.exceptShoutsFrom] } : {}), // a Brood Whelp's Shout never counts (2026-12-11)
      ...(tribeBuff ? { buff: tribeBuff } : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

/** The run's armed next-combat banks as per-side combat mods (omitted when unarmed, so an unarmed board's mods and
 *  snapshot are byte-identical to before). Keyword grants are keyed by RUN-BOARD INDEX: the player's combat board
 *  (`playerBoardMinions`) and `snapshotBoard` both map `s.board` in order, so the index names the same body. */
function nextCombatBankMods(s: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  if (s.rallyDoubleNext) out.rallyDouble = true;
  if (s.markEnemyRightmostTaunt) out.markFoeRightmostTaunt = true;
  if (s.fleetingVigor && (s.fleetingVigor.attack !== 0 || s.fleetingVigor.health !== 0)) out.fleetingVigor = { ...s.fleetingVigor };
  const kws = (s.pendingCombatKeywords ?? [])
    .map((g) => ({ g, index: s.board.findIndex((b) => b.uid === g.uid) }))
    .filter(({ index }) => index >= 0) // its minion was sold or died — nothing to grant
    .map(({ g, index }) => ({ index, keyword: g.keyword, ...(g.critChance !== undefined ? { critChance: g.critChance } : {}) }));
  if (kws.length) out.bankedKeywords = kws;
  if (s.pendingSCImps) out.bankedImps = s.pendingSCImps;
  if (s.attackFirstNext) out.attackFirstNext = true; // captured only; see `QuestCombatMods.attackFirstNext`
  return out;
}

/**
 * The given parts merged into one object WITHOUT their `undefined` fields, in the order written (R-PERF-SPARSE-MODS-01).
 * `questCombatMods` names about 260 mods and a side owns a handful. One object with that many properties is past what
 * V8 keeps in its fast form, so building it cost about half a millisecond each time and every spread of it paid again,
 * several times an End Turn. So it is written in parts of under 100 properties, and only what the side owns is kept.
 */
function definedOnly(...parts: QuestCombatMods[]): QuestCombatMods {
  const out: Record<string, unknown> = {};
  for (const part of parts) {
    for (const [k, v] of Object.entries(part)) if (v !== undefined) out[k] = v;
  }
  return out as QuestCombatMods;
}

export function questCombatMods(s: RunState): QuestCombatMods {
  const f = s.questFlags;
  // Pack Mentality's LIVE growth config, if a Beast + summon-in-combat scaling aura is armed — the combat engine
  // grows the aura per `per` Beasts summoned and carries the gain back (so settle skips re-growing it, below).
  const beastScale = packMentalityOf(s);
  return definedOnly({
    beastAuraHp: s.beastBuyHp || undefined,
    beastSummonScale: beastScale ? { per: beastScale.per, stepAttack: beastScale.stepAttack, stepHealth: beastScale.stepHealth, progress: beastScale.progress, ...(beastScale.attack !== undefined ? { attack: beastScale.attack, health: beastScale.health ?? 0 } : {}) } : undefined,
    flagCopies: s.flagCopies, // Duplication: how many copies of each flag — dispatchers fire that many times
    // Balance 9/23: the "when you trigger N Shouts" rune meters ride into the fight with their shop ticks (the
    // Chorus / Hoardcalling). Only meters whose payout a fight can deliver (a hand grant) are threaded; a
    // shop-only payout (the Merchant's Chorus' this-turn Shop buff) stays a shop meter.
    shoutMeters: shoutMetersFor(s),
    duosMeters: duosMetersMods(s), // Shoutful Bounty / Echoing Results (Duos runes): the one counter, carried in
    duosPepTalk: duosPepTalkMods(s), // Pep Talk (Duos rune): my combat Shouts buff my waiting teammate's left-most
    duosLinks: duosLinkMods(s), // Cindy × Ancient of Bonds: my Linked cards, mirrored onto a waiting reserve twin (R-ANCCINDY-06)
    // Sable: the bond only carries into the fight it was forged for (it "lasts 1 turn", combat included).
    soulbind: s.sableBond && s.sableBond.wave === s.wave ? { a: s.sableBond.a, b: s.sableBond.b } : undefined,
    flashPick: hasPower(s, 'firstOrLast') ? s.flashPick : undefined,
    flashCopies: hasPower(s, 'firstOrLast') ? wishboneReps(s) * ancientFlashCopies(s) : undefined, // Wishbone: 2 copies; Flash × Ancient of Genesis: 2 per claim (they multiply)
    bloodTrail: f?.bloodTrail,
    echoingCoop: f?.echoingCoop,
    lawOfTeeth: f?.lawOfTeeth,
    tribeRallySlaughterExtra: s.questTribeRallySlaughter, // War Council: the tribe-scoped twin
    oldHuntStep: f?.oldHunt,
    runeMatriarch: s.runeMatriarch || undefined, // the combat half of Runebloom's proc doubles too
    runeMammoth: s.questFlags?.runeMammoth || undefined, // Mammoths give Health 1:1
    runeVaultkeeper: s.runeVaultkeeper || undefined, // Vaultkeepers' gain-Attack pulse reaches every Dragon (owner 2026-10-10)
    runeWarpath: s.questFlags?.runeWarpath || undefined, // left-most's attack chains into the right-most's
    echoExtraAlways: s.echoExtraAlways || undefined,
    echoFirstEachCombat: s.echoFirstEachCombat || undefined,
    boneThroneStep: s.boneThroneStep || undefined,
    assemblyLineStep: f?.assemblyLine || undefined, // Assembly Line: Avenge N → a Money Bot to hand
    rallyExtraAlways: s.rallyExtraAlways || undefined,
    rallyFirstEachCombat: s.rallyFirstEachCombat || undefined,
    sharedCircuitWard: s.sharedCircuitWard || undefined,
    deepHunger: f?.deepHunger,
    contractRewrite: f?.contractRewrite,
    pitWithoutEndImps: s.pitWithoutEndImps || undefined,
    doubleLeftmostAttack: f?.doubleLeftmostAttack,
    possession: hasPower(s, 'possession') || undefined, // Atrius: SoC leftmost/rightmost stat trade
    // GORUN + CINDARA (owner batch 2026-08-23). Both go through `hasPower`, not `heroId`, so an ADOPTED power
    // (Mimic / Void / Power Shifter) behaves identically to the native one. And because `questCombatMods` is
    // the same builder a SNAPSHOT uses, a rival seat that ran either hero brings its own values into the fight
    // on its own side — which is why both are read via `modsFor(side)` in simulate rather than player-side.
    bladeMastery: hasPower(s, 'bladeMastery') ? { attacks: s.bladeAttacks ?? 0 } : undefined,
    // ROSSLER (owner 2026-12-03): the picked face's combat half (Handsome's Avenge heal, Charming's Start-of-Combat Wards).
    // Through `rosslerActiveFace` (the wielded power), and the same builder a snapshot uses, so a served Rossler seat
    // brings its own face into the fight.
    rosslerHandsome: rosslerActiveFace(s) === 'handsome' ? { ...ROSSLER_HANDSOME, flag: ROSSLER_HANDSOME_FLAG, label: 'Handsome' } : undefined,
    rosslerCharming: rosslerActiveFace(s) === 'charming' ? { ...ROSSLER_CHARMING, flag: ROSSLER_CHARMING_FLAG, label: 'Charming' } : undefined,
    hoard: hasPower(s, 'hoard') ? { ...(s.hoardWhelpBuff ?? { attack: 0, health: 0 }) } : undefined,
    slaughterFirstEachCombat: s.slaughterFirstEachCombat || undefined,
    feedingLine: f?.feedingLine,
    umbralEnergy: f?.umbralEnergy,
    emptyGraves: f?.emptyGraves,
    crateringMissive: f?.crateringMissive, // Cratering Missive: Hulk overflow buffs ALL tribes, not just Undead
    passingSpears: f?.passingSpears, // Passing Spears: Spear Wardens give their stats to a friendly minion on death

    runeWarding: f?.runeWarding, // Rune of Warding: SoC give leftmost minion Ward
    runeFury: f?.runeFury, // Rune of Fury: Avenges trigger twice
    candlelightToll: f?.candlelightToll, // Candlelight Toll: a dying Kobold grants a Ruby
    gemheartCharge: f?.gemheartCharge,   // Heart of the Mountain: Gemheart Golems attack on summon
    burningLegionUses: f?.burningLegion, // The Burning Legion: bounded Imp self-copies
    decoySigils: s.pendingDecoys || undefined, // Decoy Sigil: next-combat Training Dummy slot-fillers
    weakenTargets: s.pendingWeaken || undefined, // Weaken: SoC set N random enemies to 1 Health
    bankedSkeletons: s.pendingSkeletons || undefined, // Overflowing Crypt: SoC summon N Skeletons
    runeVanguard: f?.runeVanguard,         // Rune of the Vanguard: SoC Crit + Ward on your 3 left-most
    runeFinality: f?.runeFinality,         // Rune of Finality: your last death summons Warded Imps
    // Rune of the Hatchery and Rayse's Empowering Vines share one channel — both are "bodies summoned in
    // combat enter +A/+H with Taunt" — and they SUM when held together (rune +5/+5, Rayse +2/+3).
    runeHatchery: f?.runeHatchery || hasPower(s, 'empoweringVines')
      ? {
          // The rune half pays +5/+5 (owner balance 2026-09-23, was +3/+3) once per copy held (boolean-flag
          // family, owner 2026-08-27).
          // ANCIENT OF TIME × Rayse (owner 2026-11-16): Vines' grant improves every End of Turn (`ancientVinesBonus`, 0 otherwise).
          attack: (f?.runeHatchery ? 5 * Math.max(1, s.flagCopies?.runeHatchery ?? 1) : 0) + (hasPower(s, 'empoweringVines') ? 2 + ancientVinesBonus(s).attack : 0),
          health: (f?.runeHatchery ? 5 * Math.max(1, s.flagCopies?.runeHatchery ?? 1) : 0) + (hasPower(s, 'empoweringVines') ? 3 + ancientVinesBonus(s).health : 0),
        }
      : undefined,
    runeLastCall: f?.runeLastCall,           // Avenge (3): a random Dwarven Ale to hand
    runeCinderLedger: f?.runeCinderLedger,   // Avenge (3): improve your Imps run-wide
    runeProcession: f?.runeProcession,       // Avenge (4): double your right-most minion
    runeGemstorm: f?.runeGemstorm,           // Avenge (2): Rubies onto every friendly Kobold
    runeBloodAndCoin: f?.runeBloodAndCoin,   // every 4 friendly deaths banks Gold for next turn
    runeWildHunt: f?.runeWildHunt,           // a Beast attacking pumps a board-wide Health aura
    runeLivingTreasure: f?.runeLivingTreasure, // Gemheart Golems gain the exact-copy Echo
    runeRemains: f?.runeRemains,             // every 5 combat summons buffs the Shop
    // Rune of Reinvestment: +3/+4 per friendly combat summon (owner 2026-09-23), × copies held (`questFlags`
    // holds the copy count), paid to the Shop at settle. ONE constant feeds this and the badge's live readout.
    runeReinvestment: f?.runeReinvestment
      ? { attack: REINVESTMENT_PER_SUMMON.attack * f.runeReinvestment, health: REINVESTMENT_PER_SUMMON.health * f.runeReinvestment }
      : undefined,
    runeHuntingBell: f?.runeHuntingBell,     // Avenge (3): fire your left-most Rally, free
    runeBrood: f?.runeBrood,                 // fill a free slot with a Warded, Taunting Imp (bounded)
    runeLivingEchoes: f?.runeLivingEchoes,   // fill a free slot with a Sunmane Herald that strikes now
    runeWarChorus: f?.runeWarChorus,         // your first Rally each combat fires your left-most Shout
    runeFoodChain: f?.runeFoodChain,         // your first summon inherits your left-most Demon's stats
    runeAttackingGems: f?.runeAttackingGems, // every friendly attack plays a Ruby on your whole board
    runeOverflow: f?.runeOverflow,           // an overflowed summon permanently buffs your warband
    runeCounterpoint: f?.runeCounterpoint,   // a friendly death frees your left-most for a swing
    avengeFirstDouble: f?.avengeFirstDouble, // The Sealed Vault: the FIRST Avenge each combat triggers twice
    runeRallying: f?.runeRallying, // Rune of Rallying: SoC trigger your Rally (on-attack) effects
    runeForthcoming: f?.runeForthcoming, // Rune of Forthcoming: SoC left-most gains Ward + attacks immediately (2026-07-31 rework)
    runeRisingGraves: f?.runeRisingGraves, // Rune of Rising Graves: SoC give 2 Undead Rise
    runeBroodpit: f?.runeBroodpit, // Rune of the Broodpit: Avenge 4 → 2 Taunt Imps (the '6' here was stale)
    runeSpearline: f?.runeSpearline, // Rune of the Spearline: Avenge 4 → Spear Warden attacks now
    runeAppraisal: f?.runeAppraisal, // Rune of Appraisal: Avenge 3 → spells +1/+1
    runeSoulTaxes: f?.runeSoulTaxes, // Rune of Soul Taxes: Avenge 4 → +1 max Gold
    runeFirstClaws: f?.runeFirstClaws, // Rune of First Claws: SoC leftmost+rightmost Beasts attack now
    runePackcraft: f?.runePackcraft, // Rune of Packcraft: each combat summon gains the current level, which then grows
    packcraftLevel: f?.runePackcraft ? { ...(s.packcraftLevel ?? PACKCRAFT_STEP) } : undefined, // the live per-summon grant (run-persisted)
    baneDemonWiden: s.baneBuffsDemons, // Bane's Existence widen fires in combat too (owner ruling 2026-08-04)
    runeInheritance: f?.runeInheritance, // Rune of Inheritance: leftmost dies → rightmost gains its stats
    runeSalvage: f?.runeSalvage, // Rune of Salvage: friendly Mech loses Ward → Attachment to hand
    runeTwilight: f?.runeTwilight, // Rune of Twilight: your Start-of-Combat effects trigger an extra time
    runeWarden: f?.runeWarden, // Rune of the Warden: SoC summon a Spear Warden if there's room
    runeRebirth: f?.runeRebirth, // Rune of Rebirth: your minions Rise with full Health
    runeAftershocks: f?.runeAftershocks, // Rune of Aftershocks: Echo summons gain +4/+4
    runeEngraving: f?.runeEngraving,         // Rune of Engraving: Avenge (3) — Rubies permanently +1 Health
  }, {
    runeUnderdog: f?.runeUnderdog,           // Rune of the Underdog: SoC — double the two lowest-Attack minions
    runeStokedMenagerie: f?.runeStokedMenagerie, // Rune of the Stoked Menagerie: SoC — all types → double 3 at random
    summonTaunts: s.summonTauntsNextCombat,  // Summoning Bulwark: the first N summons this combat gain Taunt
    runeGemGolem: f?.runeGemGolem,           // Rune of the Gem Golem: a dying Kobold leaves a token of its Rubies
    runeRuins: f?.runeRuins,                 // Rune of Ruins: a friendly Demon's landed hit buffs that board
    runeGolems: f?.runeGolems,               // Rune of the Golems (reserved — see the Gem Golem note in runes.ts)
    runeEngravingGems: f?.runeEngravingGems, // Rune of Engraving Gems: combat Rubies carry back
    runeHerdingHorn: f?.runeHerdingHorn,     // Rune of the Herding Horn: each Rally banks a free refresh
    runeDeathtouchedApple: f?.runeDeathtouchedApple, // Rune of the Deathtouched Apple: Rise re-arms (2/combat)
    runeChef: f?.runeChef,                   // Rune of the Chef: the Chef's Rally pays last turn's granted total
    runeCarrionCoin: f?.runeCarrionCoin,     // Rune of Carrion Coin: Avenge (N) grants a Shop spell
    runeFiveBanners: f?.runeFiveBanners,     // Rune of the Five Banners: SoC — one of each type +6/+6
    // Emissary: SoC — one friendly of each type gains +1/+1 for EVERY spell cast this game.
    // (EMISSARY × ANCIENT OF TIME: it fires at End of Turn instead, so it has no Start of Combat fire.)
    unitedFront: hasPower(s, 'unitedFront') && !ancientUnitedFrontAtEot(s) ? s.spellsCast * wishboneReps(s) : undefined, // Wishbone: triggers twice
    solidGroundLeft: s.solidGroundLeft,           // Solid Ground: first N summons next combat land bigger
    solidGroundStat: s.solidGroundStat,
    containFirstEnemySummon: s.containFirstEnemySummon, // Containment Rune: pin the foe's first summon to 1/1
    stolenInitiative: s.stolenInitiative,         // Stolen Initiative: strike back after their opening swing
    // The next-combat banks that used to be PLAYER-ONLY (owner 2026-10-07: "these should carry over"; "rallying
    // offensive and marked target should work for opponents"). Here, they reach the player's own fight AND every
    // snapshot of this board; `simulate` applies them for whichever side holds them (core `bankedOpeners.ts`).
    // They stay armed on the run until `settleCombat`, so a snapshot taken after End Turn still carries them.
    ...nextCombatBankMods(s),

    runeCenterline: f?.runeCenterline,       // Rune of the Centerline: SoC — middle minion Ward + Crit
    runeEmberline: f?.runeEmberline,         // Rune of Emberline: the first dead Imp feeds the next one
    runeAshenPayroll: f?.runeAshenPayroll,   // Rune of Ashen Payroll: read at SETTLE off the Imp tally
    runeBackbeat: f?.runeBackbeat,           // Rune of Backbeat: first Echo also fires the left-most Rally
    runeSpareChair: f?.runeSpareChair,       // Rune of the Spare Chair: the 7th seat arrives Warded + swinging
    runeAncestralRoar: f?.runeAncestralRoar, // Rune of Ancestral Roar: a dying Dragon fires its own Shout
    runeRubyShrapnel: f?.runeRubyShrapnel,   // Rune of Ruby Shrapnel: a dying Ruby body splits its stats
    runeSharedScripture: f?.runeSharedScripture, // Rune of Shared Scripture: first combat cast → Shout + Rally
    runeMoonhowl: f?.runeMoonhowl,           // Rune of Moonhowl: a dying Mage-Pup casts its taught spell
    runeFloodedVault: f?.runeFloodedVault,   // Rune of the Flooded Vault: the Avenge also casts the left-most hand spell
    runeBattleRefraction: f?.runeBattleRefraction, // Rune of Battle Refraction: Prismcasters repeat combat Rubies
    runeWrangler: f?.runeWrangler,           // Rune of the Wrangler: Imp Wrangler's Imps get Ward + Taunt
    runeLivingGeode: f?.runeLivingGeode,     // Rune of the Living Geode: Geode Guardian's Golems get Ward
    runeDawnclaw: f?.runeDawnclaw,           // Rune of Dawnclaw: Dawnclaws also fire their Echo at Start of Combat
    runeSylus: f?.runeSylus,                 // Rune of Sylus: your Sylus double their own Health at Start of Combat
    oldPack: f?.oldPack,                     // Rune of the Old Pack: first Beast resummoned each combat returns at full stats
    runeJungle: f?.runeJungle,               // Rune of the Jungle: a summoned Beast doubles its Health
    runeBurrow: f?.runeBurrow,               // Rune of the Burrow: first Echo-Beast death is resummoned without its Echo
    runeBeastialSwarm: f?.runeBeastialSwarm, // Rune of Beastial Swarm: your Beasts gain +N/+N per friendly Beast death
    runeZoo: f?.runeZoo,                     // Rune of the Zoo: Beardsley's summon buff scales with the summon count
    beastialSwarmLevel: f?.runeBeastialSwarm ? (s.beastialSwarmLevel ?? 2) : undefined, // the current per-death amount (run-persisted)
    runeSecondLitter: f?.runeSecondLitter,   // Rune of the Second Litter: the first Beast summoned copies
    runeGroveweaver: s.runeGroveweaver,      // Rune of the Groveweaver: the self-buff works in combat too
    runeBroodmaster: s.runeBroodmaster,      // Rune of the Broodmaster: the Imp buff also lands on the Broodwright
    // Rune of Enchantment: a COMBAT cast gives +4/+6 (shop half gives +2/+3) — passed as the COPY COUNT since
    // the 2026-08-27 duplicate rulings, so a duplicate doubles the combat grant too (`true` in old snapshots = 1).
    runeEnchantment: s.runeEnchantment ? runeStacksOf(s, 'rune_enchantment') : undefined,
    runeDragonscale: f?.runeDragonscale,     // Rune of Dragonscale: N Dragon attacks earn Ward this combat
    runeTemperedTime: f?.runeTemperedTime,   // Rune of Tempered Time: SoC — +Health equal to half Attack
    runeSavagery: f?.runeSavagery,           // Rune of Savagery: a summoned Beast doubles its Attack
    runeCrucible: f?.runeCrucible,           // Rune of the Crucible: sacrifice N left-most, resummon at the end
    runeHerald: f?.runeHerald,               // Rune of the Herald: SoC — trigger all your Echoes
    runeUndertow: f?.runeUndertow, // Rune of the Undertow: the first N combat summons gain Ward (stale comment fixed 2026-08-08 — it never granted charge)
    runeMirrorMarch: f?.runeMirrorMarch, // Rune of the Mirror March: SoC summon a copy of your leftmost
    runeTrophy: f?.runeTrophy, // Rune of the Trophy: first Slaughter → a copy of the slaughterer next shop
    // Rune of Mastery: +1 extra Improve step per copy held (repeat family, owner 2026-08-27) — the COPY COUNT
    // rides in (`true` in old snapshots = 1), and simulate's `improveRepsFor` turns it into 1 + copies.
    runeMastery: s.runeMastery ? runeStacksOf(s, 'rune_mastery') : undefined,
    runeSpellstone: s.runeSpellstone, // Rune of the Spellstone: combat Rubies also count as spell casts
    // Rune of the Conduit (owner 2026-10-16: "rune of the conduit should work in combat"): the COPY COUNT rides in
    // (repeat family), so a combat Ruby cast bounces once more per copy, exactly like the Shop half.
    runeConduit: s.runeConduit ? runeStacksOf(s, 'rune_conduit') : undefined,
    runeFullMeasure: s.runeFullMeasure || undefined, // Rune of Full Measure: a combat-fired Baby Gastrid pays Attack too (R-REALTIME-03)
    // ── 2026-08-20 rune batch ──
    runeReturningPack: f?.runeReturningPack || undefined,       // every N Beasts summoned → a random Beast next shop
    runeGraveRefreshment: f?.runeGraveRefreshment || undefined, // every N friendly Echoes → a free refresh next turn
    // Rune of Shifting Facets: the AXIS in force this turn rides in, not a boolean — even turn-ticks are the
    // printed Health half, odd are Attack, so the fight resolves whatever the shop was advertising.
    runeShiftingFacets: f?.runeShiftingFacets ? ((s.runeShiftingFacetsTick ?? 0) % 2 === 0 ? 'health' : 'attack') : undefined,
    runeDeepeningVein: f?.runeDeepeningVein,   // Avenge (3): Rubies +1/+1 and a Ruby on every friendly Kobold
    // ── Set 3 batch 2 (2026-09-16), tranche C ──
    runeFinalGate: f?.runeFinalGate,           // Rune of the Final Gate: first board wipe → 3 random dead Undead return
    runeDreamedGraves: f?.runeDreamedGraves,   // Rune of Dreamed Graves: the first hand-summon gains Rebirth
    // ── Set 3 batch 2 (2026-09-16), tranche D ──
    runeOpenHand: f?.runeOpenHand,             // Rune of the Open Hand: every hand-summon gives its stats to another friendly minion
    runeKindredRally: f?.runeKindredRally,     // Kindred Rally (2026-11-23): every hand-summon fires the left-most Rally
    runeDeepSlumber: f?.runeDeepSlumber,       // Deep Slumber (2026-11-23): a hand stat gain is paid twice
    runeWakingReserve: f?.runeWakingReserve,   // Rune of the Waking Reserve: SoC — a copy of the highest-stat hand minion (card not marked)
    // ── Set 3 rune batch 3 (owner 2026-09-25) ──
    runeEchoingKobolds: f?.runeEchoingKobolds,       // combat-summoned Kobolds get the "Echo: get a Ruby" graft
    runeRubywire: f?.runeRubywire,                   // a Shop spell cast in combat casts a Ruby on 2 friendly Kobolds
    runeCombatativeRubies: f?.runeCombatativeRubies, // every 3rd friendly attack: a permanent Ruby on 2 friendly Kobolds
    runeCombatativeTick: f?.runeCombatativeRubies ? (s.runeCombatativeTick ?? 0) : undefined, // the carried meter
    runeBodyCounting: f?.runeBodyCounting,           // every 8th friendly death: a random Undead
    runeBodyCountTick: f?.runeBodyCounting ? (s.runeBodyCountTick ?? 0) : undefined, // the carried meter
    runeAggressiveGolems: f?.runeAggressiveGolems,   // combat-summoned Gemheart Golems get the Rally graft
    runeRupturedRubies: f?.runeRupturedRubies,       // every combat Ruby bounces twice
    // ── Set 3 rune design pass (owner 2026-09-27), tranche 1: Undead ──
    runeWake: f?.runeWake,                           // an Undead Echo trigger raises the Undead Aura +1 Attack
    runeSecondWind: f?.runeSecondWind,               // a risen body gains +2/+2 permanently
    runeSoulToll: f?.runeSoulToll,                   // Avenge (4): the Undead Aura +1 Attack
    runeSoulFurnace: f?.runeSoulFurnace,             // the Undead Aura's Health term re-derives live mid-fight
    runeRestless: f?.runeRestless,                   // a risen body's Echo triggers
    // ── Set 3 new-concept runes, Undead (owner review 2026-11-23) ──
    runeGraveTithe: f?.runeGraveTithe,               // the 3rd friendly Rise of the fight banks 2 Gold next turn
    runeDeadWeight: f?.runeDeadWeight,               // an Overflow raises the Undead Aura +2 Attack
    runeRankAndFile: f?.runeRankAndFile,             // summoned Footmen / Spear Wardens have Taunt
    runeBonePile: f?.runeBonePile,                   // Start of Combat: a Skeleton per 2 Undead
    runeSecondBurial: f?.runeSecondBurial,           // a body that already Rose dies: a Skeleton with its Attack
    runeNightWatch: f?.runeNightWatch,               // Start of Combat: a Spear Warden with double its bonus
    runeRequiem: f?.runeRequiem,                     // an Undead Aura rise: your Undead +1/+1 permanently…
    requiemLeft: f?.runeRequiem ? requiemLeftThisTurn(s) : undefined, // …up to the turn's cap, the Shop's uses spent
    runeUndyingLegion: f?.runeUndyingLegion,         // Avenge (5): a random Undead, summoned from hand
    // ── tranche 2: Celestial ──
    runeHeraldingStar: f?.runeHeraldingStar,         // a Celestial Shout banks +3/+3 for the Starform
  }, {
    runeStellarEchoes: f?.runeStellarEchoes,         // combat-summoned Celestials get the Starform Echo graft
    runeStarsong: f?.runeStarsong,                   // a Celestial Shout gives the living Celestials +2/+2
    runeGuidingStar: f?.runeGuidingStar,             // a Celestial Echo casts a Star Crash on a random Celestial
    runeMeteorStorm: f?.runeMeteorStorm,             // every Star Crash casts again on a different Celestial
    // ── tranche 3: Spirit + Dwarf ──
    runeCallAndAnswer: f?.runeCallAndAnswer,         // a Spirit Shout / Rally buffs the left-most hand minion
    runeAnvil: f?.runeAnvil,                         // a Dwarf's Attack gain also gives that much Health
    runeSharpened: f?.runeSharpened,                 // Cascades: a Dwarf's Attack gain also gives +2 Health
    runeSatchel: f?.runeSatchel,                     // a card to hand gives the living Dwarves +1/+1
    // ── tranche 4: hybrids ──
    runeGemCrypt: f?.runeGemCrypt,                   // a Rise keeps its Rubies
    runePallbearer: f?.runePallbearer,               // a friendly Undead death buffs the left-most hand minion
    runeStarTap: f?.runeStarTap,                     // an Ale cast banks +3/+3 for the Starform
    runeGrimToast: f?.runeGrimToast,                 // non-Undead Dwarves get the Undead Aura
    runeGemStar: f?.runeGemStar,                     // the first 4 Rubies cast each turn also feed the Starform
    gemStarLeft: f?.runeGemStar ? Math.max(0, GEM_STAR_CAP - (s.gemStarThisTurn ?? 0)) : undefined, // the turn's remaining Gem Star Rubies
    runeKeepsakeGem: f?.runeKeepsakeGem,             // every Ruby also lands on the left-most hand minion
    // ── Set 3 new hybrid runes (owner review board 2026-11-23) ──
    runeGemWhispers: f?.runeGemWhispers,             // a Whisper cast on a friendly minion also casts a Ruby on it
    runeBrewedWhispers: f?.runeBrewedWhispers,       // a Dwarven Ale cast gets a random Whisper
    runeHauntedHand: f?.runeHauntedHand,             // a hand minion gaining stats raises the Undead Aura +1 Attack
    hauntedHandLeft: f?.runeHauntedHand ? Math.max(0, HAUNTED_HAND_CAP - (s.hauntedHandThisTurn ?? 0)) : undefined, // the turn's remaining pays
    // ── tranche 5 ──
    runeHeavyHand: f?.runeHeavyHand,                 // friendly damage counts double toward Pummel
    runeUnity: f?.runeUnity,                         // all 5 types controlled → every minion counts as every type
    runeSunpony: f?.runeSunpony,                     // Rune of the Sunpony: a Beast attack spreads +1 Attack + Sunmane's Rally
    // ── Set 3 Dragon runes, Basic (owner 2026-10-21) ──
    runeSpellFedScales: f?.runeSpellFedScales,       // a Shop Spell cast: a random Dragon +6/+7
    runeBorrowedFlame: f?.runeBorrowedFlame ? borrowedFlameValue(s) : undefined, // the per-copy value right now
    runeSpellTempering: f?.runeSpellTempering,       // every 4th Whisper cast: spell power +1/+1
    runeSpellTemperingTick: f?.runeSpellTempering ? (s.runeSpellTemperingTick ?? 0) : undefined, // the carried meter
    runeDeepBreaths: f?.runeDeepBreaths,             // the first 2 Dragon attacks cast Growth
    runeDefiantWings: f?.runeDefiantWings,           // SoC: 2 Dragons +3/+6 and Ward
    runeFinalUtterance: f?.runeFinalUtterance,       // Avenge (4): a Whisper and a Shop Spell
    runeEmberInheritance: f?.runeEmberInheritance,   // the first Echo Dragon death gives its Attack left-most
    // ── Set 3 Dragon runes, Epic A (owner 2026-10-21) ──
    runeWarCouncil: f?.runeWarCouncil,               // Start of Combat: Runebind on 3 random Dragons
    runeGrowingInferno: f?.runeGrowingInferno,       // a Dragon attack casts Growth
    runeRuneboundBrood: f?.runeRuneboundBrood,       // a summoned Drake Pup casts Runebind on itself
    runeUnbrokenScales: f?.runeUnbrokenScales,       // the first 2 Dragon Ward losses each combat: +10/+10 and Ward
    runeRunicTransposition: f?.runeRunicTransposition, // a Whisper's Health on a Dragon also gives that much Attack
    // ── Set 3 Kobold runes (owner 2026-10-22) ──
    runeGoleming: f?.runeGoleming,                   // Avenge (5): a Gemheart Golem with 6 Rubies cast on it
    runeRedStart: f?.runeRedStart,                   // Start of Combat: a permanent Ruby on each friendly Kobold
    runeRoseysGarden: f?.runeRoseysGarden,           // every Ruby cast: a random friendly minion +4/+5 permanently
    starCrashBonus: s.starCrashBonus && (s.starCrashBonus.attack || s.starCrashBonus.health) ? { ...s.starCrashBonus } : undefined, // Falling Embers, for a combat Star Crash
    // SHOP→COMBAT CARRY-OVER (owner ruling 2026-08-26): "war drum should have a 1/1 use, and that use resets
    // at start of turn, therefore if it is not used in shop, then the first shout triggered in combat should
    // work." Present only while the per-turn charge is UNSPENT; combat consumes it on the first triggered
    // Shout. Warm Embers' legacy shoutDouble charges ride the same channel (next N combat Shouts fire twice) —
    // combat use does NOT decrement the run's charge pool (no carry-back channel; the shop pool stays intact).
    // Because snapshots build their questMods through this same function, a served rival's unspent charges
    // carry onto its own side for free.
    warDrumExtra: s.runeWarDrum && !s.runeWarDrumUsedThisTurn ? s.runeWarDrum : undefined,
    shoutDoubleCharges: s.shoutDoubleCharges || undefined,
    // Demand an Encore (R-TURN-01, owner ruling 2026-08-27: "'this turn' … runs from shop through that
    // turn's combat"): the turn-scoped Shout extras apply to every Shout triggered in combat too. Threaded
    // whenever armed — it is a turn-long buff (the shop counter never consumes it), so there is no
    // "unspent" latch to check; the rollover that clears `shoutExtraTurn` happens after the combat.
    encoreExtra: s.shoutExtraTurn || undefined,
    // Rune of the Choir & co. (R-SHOUT-TRIGGER-01, owner 2026-10-03): the permanent Shout extras apply to every
    // Shout TRIGGERED in combat too (cross-phase by default). Like the Encore, a standing buff with no latch.
    shoutExtraAlways: s.shoutExtraAlways || undefined,
    // Warm Embers / Opening Act: each fight carries its OWN first-Shout double (R-SHOUT-01, per phase).
    warmEmbersFirst: s.shoutFirstDoubleEachRound ? 1 : undefined,
    // Twin Sun Oath / Rune of the Drake Skull hear combat Shouts too (R-SHOUT-TRIGGER-01, cross-phase).
    shoutEdgeBuff: s.shoutEdgeBuff && (s.shoutEdgeBuff.attack || s.shoutEdgeBuff.health) ? { ...s.shoutEdgeBuff } : undefined,
    shoutEdgeTribeBuff: s.shoutEdgeTribeBuff ? { ...s.shoutEdgeTribeBuff } : undefined,
    // Rune of Held Strength (owner rework 2026-08-27 — was a one-shot on purchase): Start of Combat, the left
    // and right-most minions gain the stats of the LEFT-MOST non-spell card in hand, read live here at combat
    // build; `copies` fires the grant once per copy held. No qualifying held card → no grant this fight.
    runeHeldStrength: (() => {
      if (!s.runeHeldStrength) return undefined;
      const held = s.hand[0];
      const hd = held ? CARD_INDEX[held.cardId] : undefined;
      if (!held || !hd || hd.spell || hd.ruby) return undefined;
      return { attack: held.attack, health: held.health, copies: runeStacksOf(s, 'rune_held_strength') };
    })(),
    // ── Set 2 rune batch, Basic neutral (owner 2026-11-12) ──
    runeShieldWall: f?.runeShieldWall,               // SoC: Taunt minions +4/+6
    runeShatterproof: f?.runeShatterproof,           // a Ward loss: that minion +5/+5 permanently
    runeWarmUp: f?.runeWarmUp,                       // side-wide Pummel (180): 2 Gold next turn, twice per combat
    runeWarmUpDealt: f?.runeWarmUp ? s.runeWarmUpDealt ?? 0 : undefined, // ...its lifetime tally (the Pummel carry-over)
    runeGoldenHandshake: f?.runeGoldenHandshake,     // a combat Gild: your minions +2/+2
    // ── Set 2 rune batch, Basic tribal (owner review 2026-11-12); copies ride `flagCopies` ──
    runeBloodscent: f?.runeBloodscent,               // a Beast's kill: it gains +4/+4 permanently
    runeLastHowl: f?.runeLastHowl,                   // the first Echo Beast to die each combat is resummoned
    runeTrophyHunter: f?.runeTrophyHunter,           // a Beast's kill banks 1 Gold (3 per combat)
    runePitchforks: f?.runePitchforks,               // a summoned Imp deals 3 damage to 2 enemies
    runeImpLegion: f?.runeImpLegion,                 // combat-summoned Imps carry the Echo graft too
    runeFlamekeeper: f?.runeFlamekeeper,             // a Dragonflame cast: your Dragons +2/+2 permanently
    runeSequencing: f?.runeSequencing,               // Set 2 Epic: 3 different spells cast = a copy of the first one
    runeSequence: f?.runeSequencing && s.runeSequence?.length ? [...s.runeSequence] : undefined, // ...the carried sequence
    runeRubyDust: f?.runeRubyDust,                   // a friendly minion with Rubies dies: a permanent Ruby on a Kobold
    runeRoughCut: f?.runeRoughCut,                   // a Ruby cast on a Kobold also casts on a non-Kobold
    // ── Set 2 rune batch, Epic neutral (owner 2026-11-12) ──
    runeDoubleBill: f?.runeDoubleBill,               // Start of Combat: trigger the left-most and right-most Shouts
    runeBulwarkLine: f?.runeBulwarkLine,             // Start of Combat: Taunt minions gain Ward
    runeBastion: f?.runeBastion,                     // the first Ward loss each combat: the Ward comes back
    runeMirrorSheen: f?.runeMirrorSheen,             // a Ward loss: that minion deals its Attack to a random enemy
    // ── Set 2 rune batch, Epic tribal (owner 2026-11-12) ──
    runeFeralReturn: f?.runeFeralReturn,             // SoC: the left-most Beast gains Rise; a Rising Beast gains +5/+5
    runePackTactics: f?.runePackTactics,             // an attacked Beast fires its own Rally
    runeBloodFrenzy: f?.runeBloodFrenzy,             // a Beast's kill fires the left-most Rally
    runeHellfire: f?.runeHellfire,                   // a Demon's attack or death: that Demon deals 1 to all enemies
    runeWildfire: f?.runeWildfire,                   // a friendly minion's kill: the dead enemy's Attack to a random enemy (3 per combat)
    runeGemRain: f?.runeGemRain,                     // SoC: 2 permanent Rubies on every friendly minion
    // ── Set 2 Epic runes, owner design 2026-11-23 ──
    runeUninvitedGuests: f?.runeUninvitedGuests,     // Party Crasher's Avenge Rubies also land on your Beasts
    // ── Set 2 runes, owner design 2026-12-10 ──
    runeEarthquaking: f?.runeEarthquaking,           // your Earthbreakers trigger twice
    runeWalkThePlank: f?.runeWalkThePlank,           // your Gangplanks buff 3 Dwarves
    runeGoodBoy: f?.runeGoodBoy,                     // your Kennelmasters also give Health
    runeSharpenedMugs: f?.runeSharpenedMugs,         // a Dwarf's Attack gain also gives +3 Health
    runeSymphony: f?.runeSymphony,                   // your Conductors trigger twice
    runeGriffsNest: f?.runeGriffsNest,               // Griff's Nest: a Griff in hand can be summoned twice per combat
    // ── Season 1 runes (set 6, 2026-12-21) ──
    season1Runes: s.season1Runes ? { ...s.season1Runes } : undefined, // the shipped flags under their Season 1 rule
    season1HandshakeImproves: f?.runeGoldenHandshake && s.season1HandshakeImproves ? s.season1HandshakeImproves : undefined,
    runeAggressive: f?.runeAggressive,               // an attacking Beast: 1 damage and +3/+3, twice
    runeHornedUp: f?.runeHornedUp,                   // a Beast's attack: friendly and summoned Beasts +3 Attack
    runeArmoredHide: f?.runeArmoredHide,             // a damaged Beast: +2/+2
    runeFated: f?.runeFated,                         // a Shop spell cast: a minion of each type +2/+3
    runeWizenedGems: f?.runeWizenedGems,             // Set 2 + 3 Basic: every 3 Shop spells, Rubies +1/+1 and a Ruby
    runeWizenedGemsTick: f?.runeWizenedGems && s.runeWizenedGemsTick ? s.runeWizenedGemsTick : undefined, // ...the running count
  });
}

/**
 * The combat modifiers a set of runes gives a side that owns them — for an AUTHORED opponent (Gauntlet), which has
 * no run of its own. Applies each rune's reward to a scratch run through the same `applyQuestReward` the Runeforge
 * uses (with the Runeforge's duplicate rules: a unique or sweetener-only duplicate adds nothing), then reads
 * `questCombatMods`, so an opponent's rune behaves in combat exactly like a player's. A rune whose reward only acts
 * in the shop (Gold, refreshes, Discovers, End of Turn) leaves no combat modifier: an authored opponent has no
 * recruit phase, so such a rune does nothing for it. Pure and deterministic (fixed scratch seed).
 */
export function runeCombatModsFor(runeIds: readonly string[]): QuestCombatMods {
  const s = createRun(1, DEFAULT_HERO_ID, 'gauntlet');
  for (const id of runeIds) {
    const rune = RUNE_INDEX[id];
    if (!rune) continue;
    const isDuplicate = (s.ownedRunes ?? []).includes(rune.id);
    if (!(isDuplicate && (RUNE_DUP_UNIQUE.has(rune.id) || RUNE_DUP_SWEETENER.has(rune.id)))) {
      applyQuestReward(s, { id: rune.id, name: rune.name, reward: rune.reward } as unknown as QuestDef, true, 'rune');
    }
    (s.ownedRunes ??= []).push(rune.id);
  }
  return questCombatMods(s);
}

/**
 * Refresh the tavern: roll new offers, inject any Fodder queued for the next tavern
 * (Soulfeeder), then let your Demons devour Fodder that just entered. Both the manual
 * Refresh and the post-combat refresh route through here, so anything that interacts
 * with "tavern refresh" hooks in one place.
 */
function refreshTavern(s: RunState, hold = false): void {
  rollTavern(s, hold);
  // ANCIENTS × Tradesman (a no-op otherwise): a Shop REFRESH (never the turn-start roll) cuts the upgrade cost (Bonds)
  // and ticks Genesis' count; its Lasso is cast HERE, after the new row is in, so it steals from the fresh Shop.
  if (!hold) ancientAfterRefresh(s);
}

function rollTavern(s: RunState, hold: boolean): void {
  ancientTradesNewShop(s); // TRADESMAN × FORTUNE: every new Shop may bank one free Refresh from a minion buy again
  // ANCIENTS: every Shop REFRESH fills the meter (paid or free, no distinction). `hold` marks the turn-start
  // roll, which is the new Shop rather than a refresh. A no-op unless the run has Ancients.
  if (!hold) ancientsRefreshTick(s);
  // Rune of the Muster: the armed free refresh is stocked with PLAIN copies of your board instead of a draw.
  // Spent on use, and only when there is a board to copy (an empty board would produce an empty shop).
  if (s.runeMuster && s.board.some((c) => canCopy(c.cardId))) {
    procRuneId(s, 'rune_muster');
    // Spend ONE armed muster per refresh (a duplicate armed a second — owner one-shot ruling 2026-08-27).
    const armed = gateUses(s.runeMuster);
    s.runeMuster = armed > 1 ? armed - 1 : undefined;
    withStarformPinned(s, () => { // the Starform keeps its slot through a Muster (rule 3)
      for (const offer of s.shop) returnToPool(s, offer.cardId);
      s.shop = s.board.filter((c) => canCopy(c.cardId)).map((c) => ({ uid: `s${s.uidSeq++}`, cardId: c.cardId })); // plain: no board buffs, never golden
      stampNewShopOffers(s, s.shop, { onRefresh: true, cia: true }); // …but the shop's own buffs, like any new offer
    });
    injectPendingTavern(s, hold);
    return;
  }
  // Rune of the Guiding Candle: the turn's first `count` refreshes draw ONLY tier-`tier` minions. `rollShop`
  // reads the lock off the state, so the allowance is spent AFTER the draw — decrementing first made the
  // second refresh see left=0 and go unrestricted (off-by-one, caught by its own test).
  const gc = s.runeGuidingCandle;
  if (gc && gc.left > 0) procRuneId(s, 'rune_guiding_candle');
  rollShop(s);
  if (gc && gc.left > 0) s.runeGuidingCandle = { ...gc, left: gc.left - 1 };
  // Apples (Choose One → "the next shop"): fold the banked buff onto the freshly-rolled offers, then clear it.
  const nb = s.nextShopBuff;
  if (nb && (nb.attack || nb.health)) {
    for (const offer of s.shop) addOfferBuff(offer, 'Apples', nb.attack, nb.health);
    s.nextShopBuff = undefined;
  }
  injectPendingTavern(s, hold);
  // Croupier Ayse (Lucky Seat): roll the fresh offers for Enchanted marks — see `rollCiaEnchants`.
  rollCiaEnchants(s);
}

/** Pay a matured commission and clear it. Called from the turn advance, so the reward lands as the shop opens (and,
 *  under Cassen × Ancient of Death, from the action boundary the moment a Shop Avenge brings it due). Cassen × Ancient of
 *  Bonds pays it twice; each payout then runs the picked Ancient's extras (`ancientAfterCommission`). */
function payCommission(s: RunState, c: Commission, firstSlot = true): void {
  if (firstSlot) s.commission = undefined; // the second slot (Cassen × Time) clears itself in `ancientTakeDueSecondCommission`
  for (let r = 0; r < ancientCommissionReps(s); r++) {
    payCommissionOnce(s, c);
    ancientAfterCommission(s);
  }
}

/** One commission payout (owner rework 2026-11-16). Shed: Discover a Shop spell. House: gain 4 Gold. Bridge: Discover a
 *  minion from your Shop Tier. Castle: your Shop upgrade costs 3 less. Zeppelin (the Castle's Tier 6 form): Discover a
 *  Tier 7 minion. No payout gives max Gold (owner 2026-11-25, R-CASSEN-03; each gave +1 from 2026-11-16). A save made
 *  before the rework that is working a Citadel / Fortress pays the new Castle / Zeppelin (same ids, same art). */
function payCommissionOnce(s: RunState, c: Commission): void {
  if (c.kind === 'gold') gainGold(s, COMMISSION_HOUSE_GOLD);
  else if (c.kind === 'citadel') {
    // Same floor every other discount honours (the per-turn discount, Duos' upgradeDiscount). At the top tier there is
    // no upgrade left to discount.
    if (s.tier < maxTierFor(s.rift)) s.upgradeCost = Math.max(CONFIG.upgradeCostFloor, s.upgradeCost - COMMISSION_CASTLE_DISCOUNT);
  } else if (c.kind === 'spell') queueDiscover(s, { kind: 'spell' });
  // `exactTier: 7` is a FIXED-tier offer, honoured with no rift (the Rune of the Summit idiom).
  else if (c.kind === 'fortress') queueDiscover(s, { kind: 'minion', tier: 7, exactTier: 7 });
  // `queueDiscover` builds the offer itself from the spec (same pools / tier rules / rng stream as every other
  // Discover), so there is nothing to pre-roll here.
  else queueDiscover(s, { kind: 'minion', tier: s.tier, exactTier: s.tier });
}

/** Croupier Ayse's four rewards, and the suit that will pay next.
 *
 * The suit is PUBLIC and chosen in advance (`RunState.ciaSuit`) rather than rolled at payout time, because the
 * hero-power button shows its art — the player is meant to see what they are working toward. After a payout
 * the next suit is drawn from the OTHER THREE, so it can never repeat twice in a row (owner spec 2026-08-16).
 */
const CIA_SUITS: readonly CiaSuit[] = ['hearts', 'spades', 'diamonds', 'clubs', 'ace'];

/** Draw the next suit, excluding `avoid`. Seeded like every other pick, so a replay lands the same sequence. */
function rollCiaSuit(s: RunState, avoid?: CiaSuit): CiaSuit {
  const pool = CIA_SUITS.filter((x) => x !== avoid);
  const rng = makeRng(s.rngCursor);
  const next = pool[rng.int(pool.length)]!;
  s.rngCursor = rng.state();
  return next;
}

/**
 * Juggler (Baldgecoin): every 3 minions bought hands over a Carnival Coin.
 *
 * The counter WRAPS at 3 rather than accumulating, so a full hand costs you that pouch instead of banking it
 * — the same call Ayse's prize makes. Counted on every buy route, since a hook wired to only one of them is
 * the recurring bug in this file (see `applySpellBought`).
 */
function jugglerBuy(s: RunState, cardId?: string): void {
  if (!hasPower(s, 'baldgecoin')) return;
  // ANCIENTS × Juggler (3 and 1 unless picked): Genesis pays every 2 buys; Bonds counts a minion of your most common
  // type twice (the count past the payout carries over, so the second count is never lost).
  const need = ancientCoinNeed(s);
  const n = (s.jugglerBuys ?? 0) + ancientCoinBuyCount(s, cardId);
  if (n < need) { s.jugglerBuys = n; return; }
  s.jugglerBuys = n - need;
  const coin = CARD_INDEX['carnivalcoin'];
  if (coin && s.hand.length < handCap(s)) conjureToHand(s, [coin], wishboneReps(s)); // Wishbone: two coins
}

/**
 * Croupier Ayse (Lucky Seat): count an Enchanted purchase, and pay the queued suit on the 3rd.
 *
 * Called from EVERY buy path (spell slot in the minion row, a restored/held offer, and the ordinary minion
 * buy) rather than one of them — the same lesson as `applySpellBought`, which silently did nothing for spells
 * bought from the row because it was only wired to the slot.
 *
 * The counter resets and the suit re-rolls whether or not the reward could land (a full hand forfeits it, like
 * a Discover into a full hand), so a streak can never be banked indefinitely.
 */
function ciaBuyEnchanted(s: RunState, offer: ShopCard): void {
  if (!offer.enchanted || !hasPower(s, 'luckySeat')) return;
  const n = (s.ciaEnchantedBought ?? 0) + 1;
  if (n < LUCKY_SEAT_NEED) { s.ciaEnchantedBought = n; return; }
  s.ciaEnchantedBought = 0;
  const suit = s.ciaSuit ?? 'hearts';
  const cap = randomTierCeiling(s); // R-RANDOM-TIER7-01: a random prize reaches Tier 7 only from a Tier 7 Shop
  // Wishbone: the prize pays TWICE (owner ruling — "doubles reward"). Wrapped around the whole switch rather
  // than doubling each arm, so a suit added later doubles for free instead of silently paying once.
  for (let rep = 0; rep < wishboneReps(s); rep++)
  switch (suit) {
    case 'hearts': {
      // Discover a minion of your CURRENT tier.
      const pool = poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier === s.tier);
      if (pool.length > 0) {
        const rng = makeRng(s.rngCursor);
        const opts = [...pool];
        const picks: string[] = [];
        while (picks.length < discoverOptionCount(s) && opts.length > 0) picks.push(opts.splice(rng.int(opts.length), 1)[0]!.id); // Second Opinion
        s.rngCursor = rng.state();
        s.discover = picks;
      }
      break;
    }
    case 'spades': {
      // DISCOVER a Shop spell (owner change 2026-08-22 — was two random ones conjured straight to hand). A pick
      // beats a handful: two random spells often landed dead, where choosing one lets the prize answer the
      // board in front of you.
      //
      // `queueDiscover` rather than assigning `s.discover` (what the Hearts arm above still does): this prize
      // fires from a BUY, which can happen while another modal is mid-flight, and queueing stacks behind it
      // instead of clobbering it. It is also what makes Wishbone's second rep open a second pick rather than
      // overwrite the first.
      // `kind: 'spell'` — the purpose-built spell Discover (tier-capped, honouring DISCOVER_EXCLUDED_SPELLS).
      // NOT `kind: 'pool'`: that spec filters spells OUT by construction (it exists for minion id-lists), so
      // handing it spell ids yields an empty pool and opens nothing at all.
      queueDiscover(s, { kind: 'spell' });
      break;
    }
    case 'diamonds': {
      // A random minion from the tier ABOVE you, under the standard Tier-7 ceiling (Pete's clamp).
      const pool = poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier === Math.min(s.tier + 1, cap));
      if (pool.length > 0 && s.hand.length < handCap(s)) conjureToHand(s, pool, 1);
      break;
    }
    case 'clubs':
      gainGold(s, 3);
      break;
    case 'ace': {
      // THE ACE (owner 2026-08-22): a coin flip between two halves.
      //   · −`ACE_TIER_DISCOUNT` Gold off the next Shop upgrade — offered ONLY at Tier 5 and below.
      //   · Discover a minion from the tier ABOVE you, reaching Tier 7 (see below).
      //
      // Above Tier 5 the discount half is not merely unlikely, it is OFF THE TABLE: at Tier 6 a discount buys
      // at most one more step and at the ceiling it buys nothing, so a coin flip there would pay out dead half
      // the time. The flip collapses to the Discover, which is always worth something.
      const canDiscount = s.tier <= ACE_DISCOUNT_MAX_TIER;
      const rng = makeRng(s.rngCursor);
      const discount = canDiscount && rng.int(2) === 0;
      s.rngCursor = rng.state();
      if (discount) {
        // Banked, not applied to `upgradeCost` directly: that number is re-based on every tier-up, so writing
        // the discount into it would be erased by the next upgrade rather than spent by it.
        s.aceTierDiscount = (s.aceTierDiscount ?? 0) + ACE_TIER_DISCOUNT;
        break;
      }
      // "Up to Tier 7" — AUTHORED, so this reaches Tier 7 from a Tier-6 shop without Summit/`tier7Access`,
      // the same licence Teleport Summit's authored `reward.tier` takes. Deliberately unlike the DIAMONDS
      // arm above, which clamps to the run's own ceiling.
      const target = Math.min(s.tier + 1, 7);
      const pool = poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier === target);
      if (pool.length > 0) queueDiscover(s, { kind: 'minion', tier: target, exactTier: target });
      break;
    }
  }
  s.ciaSuit = rollCiaSuit(s, suit); // never the same suit twice running
}

/**
 * Inject any Fodder queued for this tavern (Soulfeeder) into the shop, then let Demons devour what
 * just arrived. Runs for both a fresh reroll and a frozen carry-over, so a queued Fred always
 * arrives (and is consumed) exactly once rather than being stranded in `pendingTavern`.
 */
function injectPendingTavern(s: RunState, hold = false): void {
  // Multi-shop schedule (Soulfeeder / Pit Supplier): pop THIS refresh's due Fodder into the pending queue, then
  // shift the schedule down so the rest arrive on later refreshes.
  if (s.fodderSchedule?.length) {
    const due = s.fodderSchedule.shift() ?? 0;
    for (let i = 0; i < due; i++) (s.pendingTavern ??= []).push('fred');
    if (s.fodderSchedule.length === 0) s.fodderSchedule = undefined;
  }
  const pending = s.pendingTavern ?? [];
  s.pendingTavern = []; // always cleared — Fodder is never stored; with no Demon to eat it, it's wasted
  if (pending.length === 0) return;
  // Only bring queued Fodder out if a Demon is on the board to consume it — otherwise it would just
  // clutter the tavern with un-buyable garbage, so it goes to waste instead (handoff: no Fodder storage).
  if (!s.board.some((c) => isTribe(c, 'demon'))) return; // dual-types (Bane = Dragon/Demon) count as Demons
  for (const id of pending) {
    if (CARD_INDEX[id]) s.shop.push({ uid: `s${s.uidSeq++}`, cardId: id });
  }
  // `hold`: a turn-setup roll behind a start-of-turn modal defers the eat — the Fodder sits in the shop (visible
  // to the player) and `openNextStartOfTurnModal` runs the consume once the quest/Runeforge overlay clears.
  if (hold) s.holdFodderConsume = true;
  else consumeTavernFodder(s); // the Demons eat the Fodder that just arrived
}

/** Hand over ONE random Gift (owner design 2026-08-26) — the payout Happy Birthday and Kindness's power share.
 *  Drawn from `GIFT_IDS` (the whole class) with the run's seeded RNG, so a replay reproduces the same Gift. */
function grantRandomGift(s: RunState): void {
  const pool = GIFT_IDS.map((id) => CARD_INDEX[id]).filter((d): d is CardDef => !!d);
  if (pool.length === 0) return;
  const rng = makeRng(s.rngCursor);
  const pick = pool[rng.int(pool.length)]!;
  s.rngCursor = rng.state();
  conjureToHand(s, [pick], 1);
}
