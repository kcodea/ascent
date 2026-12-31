export * from './config';
export * from './nameFilter'; // the name filter: block a slur, flag the rest for review (R-NAME-FILTER-01)
export * from './heroes';
export * from './rossler'; // Rossler's turn-4 Choose One, faces and art key (owner 2026-12-03)
export { heroGrantOf } from './heroGrant';
export * from './heroTips';
export * from './heroReroll'; // the one hero re-roll per hero select (owner 2026-10-15, R-HERO-REROLL-01)
export * from './threats';
export * from './shop';
export * from './starform';
export * from './whisper'; // Set 4 Whispers (owner 2026-10-13): the lifecycle + the live value the text reads
export * from './ancients';
export { endOfTurnCadenceCountdown, endOfTurnCadenceDue, heroPowerTurnCountdown, runeTurnCountdown, questRepeatCountdown, RUNESMITH_FORGE_WAVE, PREPARATION_LOCK_TURNS, LESSER_QUEST_WAVE, PATHFINDER_WAVE, RECURRING_GOLDCRAFTER_EVERY, type TurnCountdown } from './turnCountdown'; // every turn-countdown badge (R-TEXT-TURN-PIPS-01)
export * from './ancientBuffFx';
export * from './ancientProcs';
export * from './ancientsRelease'; // the Ancients RELEASE SWITCH (owner 2026-11-16): read only at run creation
export * from './discoverPick'; // the one Discover pick body + its offer preview (`discoverOfferCard`)
export * from './state';
export * from './practiceTribes';
export { alignmentAt, alignmentsOf, alignmentOf, boardHasCelestial } from './alignment';
export { poolOf, setIdOf, legalRandomMinionPool, randomTierCeiling } from './cardPool';
export * from './quests';
export * from './buildTags';
export * from './contribution';
export * from './reducer';
export { settleVitals, type SettledVitals } from './settleVitals'; // the settle's Health/Armor math, shared with the watch screen (R-SPECTATE-HEALTH-LOSS-01)
export { CAP_LIFT, capLifted, modeLossCap, SOLO_CAP_LIFT, DUOS_CAP_LIFT, VERSUS_CAP_LIFT, type CapLiftRule } from './lossCap'; // per-mode cap lifts (R-LOSS-CAP-LIFT-01)
export { DUOS_PASS_GOLD, DUOS_TEAM_WIRE_ID, duosPassBlocked, duosPassCost, duosFreePassesOf, duosFreeKind, duosWaitingCount, landWaitingPasses, duosWireCard, duosWireOf, isDuosTeamWire, type DuosRunState, type DuosOutboxEntry, type DuosPassSource } from './duosPass'; // VERSUS DUOS passing (R-DUOS-PASS-01) + the Duos-only cards' team channel (R-DUOS-CARDS-01)
export { duosRuneTally, duosCatchAllowance, duosCatchUsed, type DuosRuneState, type DuosRuneMeter } from './duosRunes'; // the Duos-only runes (R-DUOS-RUNES-01)
export { gratitudeView, type GratitudeView, type GratitudeState } from './goldenGratitude'; // Cindy's Golden Gratitude (Duos only, R-DUOS-CINDY-01)
export { MAGIC_HAT_BUYS, MAGIC_HAT_PER_TURN, magicHatView, magicHatSentThisTurn, type MagicHatView } from './magicHat'; // Magician's Magic Hat (Duos only, R-DUOS-MAGICIAN-01)
export { POCKET_CHARGE_DEATHS, pocketCharges, pocketChargeView, pocketUsesBadge } from './pocketCharge'; // Merrin's charges
export { heroPowerArmed } from './powerArmed'; // "the next action, or the end of this turn, fires this power" (the armed glow)
export { mostCommonTribe, mostCommonMateTribe, mateTribeCounts, runReadsMateTribes, passMinionToTeammate, passariaTarget, passariaHasTarget, effectPassCard, applyOwnTeamEffect } from './recruit'; // DUOS-ONLY CARDS: the team primitives (R-DUOS-CARDS-01)
export * from './shopClock';
export * from './preparedAction';
export * from './beatProbe';
export { currentCollector, withActiveCollector } from './activeCollector';
export * from './odds';
export * from './snapshot';
export { pendingAimAnswer } from './aimAnswer'; // the one answer a scripted driver gives a pending aim
export * from './runBuffRows';
export * from './emotes';
export * from './boardSide';
export * from './boardElo';
export * from './boardFeatures';
export * from './boardModel';
export * from './runModel';
export * from './lobby';
export * from './tutorial';
export * from './productionBots';
export * from './opponents';
export { CAST_TALLY_COUNTER } from './recruit';
export * from './heroOffers'; // choose 1 of 3: adventures, Awakenings, Equipment
export * from './story'; // The Storyteller (Fable)
export * from './nexusCore'; // Nexus (the Core)
export { isShardId } from './nexusOffer';
export * from './minionQuest'; // QUEST, the minion keyword (not the run quests)
export * from './rating';
export * from './playerRating';
export * from './rank';
export * from './lobbyStrength';
export * from './synthesize';
export * from './balanceReport';
export { BOTS, BOT_BY_ID, DEFAULT_BOT, type BotPolicy, type BotWeights } from './bots';
export * from './replayV2';
export * from './replayStream';
export * from './bugReport'; // shared bug-reporter envelope/capsule + inbox shapes — ui AND tools read these
export * from './qaScenario'; // QaScenarioV1 — the ONE shared QA scenario envelope + pure runner (Scene Builder, Docbot, bug repro, regressions)
export * from './windowReplay'; // WP C — exact per-action report replay from the capsule's rolling window (tools + the dev report panel share one verdict)
export * from './semanticTrace'; // WP C — the unified recruit+combat semantic trace + first-divergence locator
export * from './versus'; // VERSUS (2026-10-13): the real-time 1v1 mode's resolver, constants and wire helpers

export * from './runTelemetry';
export * from './rankAtStart'; // R-TELEMETRY-RANK-01: the rank a rated game started at, pinned on the run + stamped into telemetry
export * from './godMode'; // GOD MODE (owner 2026-10-08): the practice playground's run stamp, fixed config + gates
export { CLEAR_VOICES_DISTINCT, SPELL_TEMPERING_PER, borrowedFlameValue } from './dragonRunesBasic'; // Set 3 Dragon runes, Basic (2026-10-21): the badge tallies + live text
export * from './runeLiveState'; // R-RUNE-LIVE-TEXT-01 (owner 2026-10-16): a self-improving rune's CURRENT value, folded into its text
export * from './runeDup'; // rune duplicate stacking (owner rulings 2026-08-27): stack counts + sweetener/unique/forge-filter sets
export * from './goldSpent'; // Big Spender: the COUNTED Gold spent every spend mechanic reads (owner 2026-11-17)
export type { DisplayTally } from './displayTally'; // the run's display tally: Refreshes, buys, sales, tier rounds (R-SPECTATE-GAMESOFAR-01)
export * from './runDerive';
export * from './reportCohorts'; // the honest-associations cohorts (2026-09-22): segments, exposed diagnostic, episodes, adjusted association, Welch, evidence
export * from './reportSources'; // the export fix (2026-10-03): best source per field (live > derived > replay), the regime stamp + inference
export * from './reportOutliers'; // the Balance Report's at-a-glance read (2026-11-19): outliers, never picked, never offered, Ancients
export * from './playerReport'; // the Balance Report's read side (2026-09-22): set/ladder filters, per-card impact, the whole-dataset export
export * from './opponentPool.data';
export { MATCHMAKING, adjustedWinRate, bandWeight, boardRecord, clearBoardRecords, registerBoardRecords, selectionWeight, type BoardRecord } from './matchmaking';
export { RECRUIT_FACTORY_IDS } from './recruit';
export { ownLedger } from './recruit'; // what a gain watcher gave itself (R-TANKERCHIEF-GOLD-01)
export { UNDEAD_AURA_ROW } from './recruit'; // the BUFFS row's name (R-UNDEAD-AURA-ROW-01)
export { openGravePending } from './recruit'; // the Open Grave's souls set out before the death (R-RUNE-KEYWORD-GIVEN-01)
export { auraFxTargets } from './recruit'; // End of Turn: who shows a rune's Undead Aura rise (R-RUNE-SOUL-EDGE-01)
export { boardBuffImproveGrant } from './minionQuest'; // Gilligan's live Reward value
export { battlecryTargetAllowed, hasEndOfTurnEffect, handCardLocked } from './recruit'; // Roomworks (2026-10-10): the aimed-Shout target filter the aim UI mirrors // Doc Bot: the recruit dispatch surface, keys only
export { goldSpentEvery, MOUNTAINBOND_ID, BRILL_ID, HIGH_KING_EVERY, doubleTapLeft, bankedSpellPowerLive } from './recruit'; // Set 2 Epic runes (2026-11-23): Deep Bond's threshold, Double Tap's turn budget, Spellmaiden's live sale value, for the live-text chains
export { aleHandMagnitude, EDWARD_ID } from './recruit'; // Edward Keg-hands (R-EDWARD-01, owner 2026-11-14): a hand Ale's x2 / x3 numbers, for its live text
export { taughtAimSpell } from './recruit'; // the targeting prompt (packages/ui targetPrompt.ts) phrases a Mage-Pup's taught aimed spell
export { shopArrivals } from './recruit'; // Shop Madness: which new offer took which eaten slot (R-SHOPMADNESS-REALTIME-01)
export { INVESTMENT_SELLS, ANCESTRAL_ROAR_STEP, LOREKEEPING_STEP, applyLorekeeping, fireRunicHoard, distillationEdges, improveRubies } from './recruit'; // balance 9/23 rune reworks A: the badge reads the same constants the reducer pays
export { recurringTickCount, RUNE_ACTION_GRANT, kindredHandValue, grimToastFold, GEM_STAR_CAP, unityAuraFold, unityHolds, unityTypeCount, syncUnity } from './recruit'; // Rune of Action REPEAT form (owner 2026-09-25): the badge reads the commit's tick count
export { TRIGGER_PHASES, PHASE_EXCUSED, COMBAT_CASTING_FACTORIES, TRIBE_RATCHET, PREDICATE_FILES, RAW_TRIBE_COMPARE_SOURCE, RUNE_DIFF_EXCUSED, SPELL_POWER_EXCUSED, TURN_RESET_EXCUSED, runeSwallowScan, playScan, combatScan, combatModScan, heroScan, PLAY_EXCUSED, WATCHER_EXCUSED, type PhaseExcuse } from './docbot';
// PR 8 — coverage-guided corpus + nightly lifecycle lane (tools consume these through the public entrypoint)
export { coverageKeysFor, buildCoverageCorpus, corpusDigest, CORPUS_CONFIG, driveTrajectory, minimizeFailure, specToScenario, scenarioRepro, violationPredicate, makeFinding, fingerprintFinding, emitFindingsJson, runNightly, nightlyReportJson, DEFAULT_NIGHTLY, NIGHTLY_ACKS, nightlyVerdict, describeAck, buildNightlyStatus, formatNightlyStatus, LOCAL_NIGHTLY_STATUS_PATH, type NightlyAck, type NightlyVerdict, type NightlyStatus, type NightlyStatusFinding, type CorpusBuildResult, type CorpusEntry, type NightlyConfig, type NightlyReport, type DocbotFinding } from './docbot';
// Doc Bot 2.0 WP B — contract extraction + triangle screening + convention clustering (tools consumers)
export { extractAllContracts, activeContentIds, archivedInventory, ARCHIVED_CONTENT_TYPES, EXTRACTOR_ID, corroborateContracts, CORROBORATION_ASPECTS, buildConventionQuestions, conventionClusters, triggerGroupOf, CONVENTION_QUEUE, type ConventionCluster, type ParkedSuppression, type ExtractionResult, type CorroborationReport, type CorroborationSources, type CorroborationDisagreement } from './docbot';
// Doc Bot 2.0 WP D — contract verification at scale (tools consumers: docbot-contracts + nightly)
export { runContractSweep, releaseBlockerFindings, planCases, sampleRotation, CONTRACT_LANE, type ContractSweepReport, type ContractSweepOptions, type MetamorphicCheck } from './docbot';
// Doc Bot 2.0 WP E — text intelligence (tools consumers: docbot-text CLI + nightly)
export { parseObjectText, runTextSweep, runRewriteAdvisor, buildWordingQuestions, estimatedSittingMinutes, wordingCorpus, textObjectOf, TEXT_LANE, ADVISOR_LANE, WORDING_QUEUE, TERM_VARIANTS, type TextSweepReport, type TextSweepOptions, type TextObjectRow, type ParsedTextContract, type TextBucket, type TextMismatch } from './docbot';
// Doc Bot 2.0 WP F — interaction intelligence (tools consumers: docbot-interactions + nightly)
export {
  buildInteractionGraph, candidatePairs, graphErrors, graphStats, runInteractionSweep, verifyInteractionTable,
  runAnomalyOracle, buildInteractionQuestions, combinationKey, combinationParts, RETRO_INTERACTION_MAP, retroMapErrors,
  PAIR_FAMILIES, TRIPLE_FAMILIES, INTERACTION_LANE, ANOMALY_LANE, INTERACTION_QUEUE, RULED_MULTIPLIER_FAMILIES,
  type InteractionGraph, type InteractionRun, type InteractionSweepReport, type InteractionVerdict,
  type CandidateReport, type AnomalyOracleReport, type RetroMapEntry,
} from './docbot';
// The retro catalog — the forward catch-rate ledger (tools consumers: docbot:retro + docbot:report + bugs:catalog)
export {
  RETRO_CATALOG, RETRO_CATALOG_IDS, RETRO_SUITE_EXTRA, applyPatchOp, retroCatalogErrors, retroCatchRate,
  type RetroCatalogEntry, type RetroPatchOp, type RetroVerdict, type RetroVerifiedBy, type RetroCatchRate, type PatchApplyResult,
} from './docbot';
// Doc Bot 2.0 WP G — the learning loop (consumers: bugs:graduate, docbot:ledger, the QA Workbench)
export {
  BUG_TAXONOMY, BUG_CLASS_IDS, bugClass, bugTaxonomyErrors, mergeGraduation, emitGraduationLedger,
  foldLedger, emptyLedger, emitLedgerJson, parseLedger, summarizeFold, bucketOf, LEDGER_SCHEMA_VERSION,
  type BugClassEntry, type GraduationRecord, type GraduationLedger,
  type LedgerFile, type LedgerEntry, type LedgerBatch, type LedgerBucket, type LedgerFoldSummary,
  type FindingClass, type FindingSeverity, type FindingConfidence, type FindingStatus, type FirstDivergence,
} from './docbot';
export { canRallyInShop, ralliersOf, fireShopRally, fireRallies, runeLastingCadenceBeats, instanceEffects } from './recruit'; // the shop-side RALLY dispatcher (Effect Arena Step 4) — a new disruptor is a call, not a wiring project
export { socBoardEffects, fireShopStartOfCombat, fireStartOfCombats, runeCombatProwessBeats } from './recruit'; // the shop-side START-OF-COMBAT dispatcher (Effect Arena Step 4) — Rune of Combat Prowess
export { addBuff, boardManaBonus, cardBuff, conjuredStats, dragonTamerCostOf, roundedSpellbookCostOf, buyoutCostOf, heroPowerCostOf, allInPayoutOf, exhibitionGrantOf, tempestGrantOf, bladeMasteryGrantOf, hoardWhelpStatsOf, TEMPEST_KILLS_PER_STEP, BLADE_ATTACKS_PER_STEP, heroPowerText, heroPowerParts, CIA_SUIT_TEXT, COMMISSION_TEXT, COMMISSION_NAME, COMMISSION_REWARD, commissionRewardOf, COMMISSION_HOUSE_GOLD, COMMISSION_CASTLE_DISCOUNT, commissionOffer, aegisGrantOf, COMMISSION_DELAY, threeDistinctTypes, stampSableBond, heroOfferPrice, endOfTurnRepeats, eotTickCount, endOfTurnTicksOf, isTribe, defIsTribe, runTribesOf, hasRunTribe, syncRunTribes, magnetizeTargets, modalOpen, chooseBothActive, chooseBothStateOf, spendChooseBothCharge, type ChooseBothState, chooseOneNeedsChoice, offerBuyStats, projectEndOfTurnSteps, questEndOfTurnBeats, sellValueOf, sellValueWithBonus, spellCasts, runeExtraCasts, rubyCastCount, giftCastCount, spellCostReduction, shopSpellsBoughtThisTurn, isStatSpell, isStatGrantingSpell, castSpellWithoutAim, implosionCasts, dragonflameCasts, spiritsPlayedThisTurn, playedThisTurnFor, tribesPlayedThisTurn, revelerValue, REVELER_METER, RETURN_CUSTOMERS_PER_TURN, LAST_CALL_ID, ENDLESS_MARCH_TOKEN, anySpellsCastThisTurn, spellDisplayText, chooseOneBranchText, chooseOneBranchTextFor, effectFoldsSpellPower, isStatSpellFactory, dominantBoardTribe, gildMinion, effectiveTargetTribe, spellStatBonus, spellAttackBonus, spellHealthBonus, spellAttackBonusLive, spellHealthBonusLive, spellEscalationLive, squirlScoutBuffLive, conductorBuffLive, orchestralImprovesLive, rubyStatBonus, undeadBuyBonus, pickShopMinionFor, buffThisShopOffers, primeExtraPrimaryLands, type EotStepFx } from './recruit';
export * from './heroSurface';

// EQUIPMENT (owner handoff 2026-08-28) — the public read surface. The UI derives its whole slot from these:
// nothing about Equipment lives in a visual component, so moving it to a dedicated button later is a UI
// change only.
export {
  BASE_EQUIPMENT_ACTIVATIONS, equipmentCostOf, equipmentPrintedCost, equipmentParams, equipmentSourceAlive, equipmentState,
  equipIsNews, equipmentText, equipmentChargesOf, equipmentOwnChargeOf, equipmentPool, equipmentUsesLeft, holdsEquipment,
  rebuildEquipment, selectEquipment, selectedEquipment, selectedEquipmentDef, spendEquipmentCharge, syncStarDestroyer,
  // RUNE-OWNED Equipment (owner batch 2026-10-07): the rune path's grant + its rebuild sync.
  grantRuneEquipment, syncRuneEquipment,
  // AMPLIFIED (owner design 2026-09-16): the blue-charge read + the two rune writers + the activation consumer.
  EQUIPMENT_AMPLIFY_MAX, EQUIPMENT_AMPLIFIED_COUNTER, equipmentAmplifiedOf, amplifyEquipment, amplifyAllHeld, amplifyUnactivated, consumeAmplified,
  calibrationPendingOf, armCalibration, consumeCalibration, equipmentWillAmplify, equipmentPermanentlyAmplified, quickReleaseApplies, unusedEquipmentCount,
  type ReequipCue,
} from './equipment';
export { runTallyFor, tribeUnionPlaysOf, tribeUnionKey } from './runTally';

// BALANCE BOT (docs/balance-bot-roadmap.md) — the shared contract + the PURE identity half. Node-only inputs (git,
// the effect source text) live in `packages/tools/src/balance/identity.ts`; this stays browser-safe.
export * from './balance/types';
export { stateHash } from './balance/hash';
export {
  digest, canonicalJson, MANIFEST_DEFAULTS, resolveManifest, contentSurface, contentDigestFor, poolDigestFor,
  effectFactoryIds, effectDigestFor, manifestDigestOf, computeExperimentIdentity, UNKNOWN_ENVIRONMENT,
  type ResolvedManifest, type EnvironmentIdentity,
} from './balance/identity';
export * from './set2RunesBasicNeutral'; // Set 2 rune batch, Basic neutral (owner 2026-11-12)
export { hatchlingRoostPrice } from './set2RunesBasicTribal'; // Set 2 rune batch, Basic tribal (2026-11-13)
export { shopOfferIsMinion, hoardDiscoverTier } from './cascadesDemonsDragons'; // Cascades, Demons + Dragons (2026-11-29)
export { equipmentAimLegal, equipmentAimStepLegal, equipmentHasLegalAim, equipmentAimTargets, equipmentRandomSecondPool, resolveEquipmentAim, type ResolvedEquipmentAim } from './equipmentAim'; // the ONE Equipment aim rule (Cascades)
export type { HelpfulBonus, HelpfulKind, HelpfulRefreshState } from './helpfulRefresh'; // Smart Refreshes (2026-12-22)
export { handshakeGrant, minionSoldEvery } from './season1Runes'; // Season 1 runes (2026-12-21)
export { requiemLeftThisTurn } from './set3UndeadRunes'; // Set 3 Undead runes (2026-11-23): Requiem's live budget
