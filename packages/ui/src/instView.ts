import { type CoreState, type CardDef, type MinionQuestDef, damageMeterOf, foldTribes, type GrantedEchoSummon, type Keyword, type Tribe } from '@game/core';
import { CARD_INDEX, CORE_SHARD_INDEX, matchingCutText, shardCardText } from '@game/content';
import { ancientClearanceSellValue, sellValueOf, spiritsPlayedThisTurn, playedThisTurnFor, anySpellsCastThisTurn, CONFIG, chooseBothActive, dominantBoardTribe, hasTier7Access, rubyStatBonus, runeStacksOf, spellAttackBonus, spellDisplayText, spellHealthBonus, type BoardCard, type RunState, grimToastFold, unityAuraFold, defIsTribe, runTallyFor, conductorBuffLive, orchestralImprovesLive } from '@game/sim';
import { UNDEAD_AURA_ROW, bankedSpellPowerLive, countedGoldSpent, countedGoldSpentThisTurn } from '@game/sim';
import type { CardView } from './Card';
import { grantedEchoSummonsOfBoard, grantedTriggersOfBoard } from './grantedTriggers';
import { INDY_MINION_ID, ancientIndyEvery } from '@game/sim'; // Pete × Genesis
import {
  abhorrentHorrorText, minionQuestText, ascendProgressText, asymSummonBuffText, cadenceProgressText, cardTypeTallyText, grimKillText, deathTallySummonText, chefRaagText, clingProgressText,
  cryptDrakeText, drunkenOafText, aleTierText, sellDiscoverTierText, shredderText, questBuffImproveText, firstShopSpellDiscountText, karthusText, engraveTallyText, escalatingCastText, guelProgressText, herzogText, hunterText, vaultkeeperText, warColtText, equipRepeatPerPlayedText, improvingRubyGrantText, monkProgressText, overflowPerPlayedText, packLeaderText, runescaleText, scTribeBuffPerPlayedText,
  archivistText, ashenHeirText, chooseBothText, attackGrantImproveText, castSpellPerGoldText, copyCastSpellText, runeModifiedNote, runeRewrittenText, type RuneTextFlags, improvingSummonText, perCardPlayedText, rougeRogueText, perGoldSpentText, rallySpreadText, shopBuffImproveText, shoutGainImprovingText, spellPowerEchoText, spellThresholdText, ritualistText, sergeantText, soulsmanText, squirlScoutText, conductorText, perPlayedTargetText, stepProgress, sporebatText, stewardText, thundeerText, summonBuffText, summonEscalatingText, summonFlatZooText, summonImproveText, sellImproveText, rubyCastGainText, summitTierText, summonScalingText, shootingStarText, shopSpellRallyText, echoTallyText,
  ancientWandererText, musterTrooperText, spellImproveGrantText, shopSpellGrowthText, deathGainText,
  taughtSpellText, trailForagerText, transformProgressText, watcherText, withGrantedKeywords, withImpStats, spiritText, whisperGranterText, whisperCasterText, avengeSummonCapText, attackImmuneText, humKeepText, duosTurnCapText, seedEchoNote, grantedEchoSummonNote } from './cardText';

/** Run-wide state + optional per-instance accruals for the live-text chain. Per-instance fields are absent
 *  (0) for a not-yet-owned shop / Discover preview — those helpers then fall back to the printed text. */

/**
 * The TRIBE LINE a card face prints: its printed pair folded with any instance-added tribes (Anomaly Reactor, Soul
 * Script) and the run's type overrides (Rune of Drakko: `RunState.cardTribes`, so a Shop / Discover Drakko reads
 * Dragon / Spirit too). One fold (`foldTribes`, the same one combat uses), so no surface can disagree.
 */
export function tribeFace(c: { id: string; tribe: Tribe; tribe2?: Tribe }, added?: readonly Tribe[], cardTribes?: Record<string, Tribe[]>): { tribe: Tribe; tribe2?: Tribe } {
  const run = cardTribes?.[c.id];
  const extra = run?.length ? [...(added ?? []), ...run] : added;
  return foldTribes(c.tribe, c.tribe2, extra);
}

export interface LiveTextParams {
  tier: number;
  golden: boolean;
  /** Rune of the Mammoth owned — the Mammoth's live text goes 1:1 symmetric. */
  runeMammoth?: boolean;
  /** Runes that change a specific card's printed RULE — surfaced as a green note on that card. */
  runeFlags?: RuneTextFlags;
  spellBonus: number; spellBonusH: number; frontToBackBonus: number; frontToBackBonusH?: number; growthBonus?: number; juggler?: boolean; carnivalCoin?: { gold: number; attack: number; health: number };
  /** NEXUS: the Core's Pulse, for a Shard's own numbers. */
  shardsBought?: number;
  /** The last Shard bought, by card id (Matching Cut). */
  lastShard?: string;
  spellsThisTurn: number; spellsCast: number; deathrattlesTriggered: number;
  /** Grim's live total counts its OWN Echo on top of `deathrattlesTriggered` (the tally is bumped before an Echo
   *  fires). False only for an ENEMY combat body, whose snapshot tally is frozen and never bumped mid-fight. */
  echoIncludesSelf?: boolean;
  /** Starpath Vendor's banked next-SHOP-spell bonus. `spellBonus` already folds it (it rides `spellAttackBonus`);
   *  a Gift's preview subtracts it back out, because a Gift neither reads nor spends it. */
  nextSpellBonus?: { attack: number; health: number };
  /** Rubies cast this run — the other half of the spell umbrella Herzog/Vaultkeeper read. */
  rubyCasts?: number;
  /** Set 3 — spells of ANY kind cast this turn (Shop spells + Gifts + Rubies): Stellar Chorus prints its live total. */
  anySpellsThisTurn?: number;
  /** SHOP spells cast this turn (R-SHOPSPELL-01): Cinderchef prints its live per-Rally gain. In COMBAT it is the
   *  side's recruit-turn count plus the fight's Shop casts so far (the `shopSpellTally` marker). */
  shopSpellsThisTurn?: number;
  /** Rune of Mastery: how many times an Improve step applies (2 with the rune, else 1). Spirit Worgen's
   *  per-spell scaling folds it so the printed per-play grant matches what the sim actually adds. */
  improveReps?: number;
  clingEnchant?: { attack: number; health: number };
  fodderConsumed?: { attack: number; health: number };
  undeadBuyAtk: number; soulsmanGold: number; cardBuffs?: Record<string, { attack: number; health: number }>;
  /** The run-wide Imp Aura — Chef Raag's Echo grants your board this much (floored at +1/+1). Player-only:
   *  `enemyScalers` doesn't carry it, so an enemy Raag falls back to its printed text. */
  impAura?: { attack: number; health: number };
  /** QUEST (minion keyword): this copy's counter, paid mark and rolled type (`minionQuestText`). */
  minionQuestProgress?: number; minionQuestDone?: boolean; minionQuestTribe?: Tribe; minionQuestRolled?: MinionQuestDef; core?: CoreState;
  spellProgress?: number; spiritTally?: number; revelerX?: number; revelerExtra?: { attack: number; health: number }; spiritDiscount?: number; spiritsPlayed?: number; ascendProgress?: number; summonBonus?: number; overflowBonus?: number; hpGrantBonus?: number; eotTick?: number; eotBonus?: number; sellBonus?: number; soldProgress?: number; tier7Access?: boolean;
  /** Card ids you've played this recruit turn — Pack Leader / Spirit Worgen show their live per-play scaling. In
   *  COMBAT an enemy passes a pre-counted NUMBER instead (its snapshot doesn't carry the played ids). */
  playedThisTurn?: string[] | number;
  /** The per-tribe "played this turn" map (Bicycle Bob's Undead count). Optional: the player's is derived from the
   *  `playedThisTurn` ids when absent; a served foe in COMBAT passes its snapshot's map (the ids aren't carried). */
  tribesPlayed?: Partial<Record<Tribe, number>>;
  /** Rune of Drakko: the run's type overrides (`RunState.cardTribes`), so a "per Spirit / Dragon played" count sees a
   *  re-typed card the way the sim does. */
  cardTribes?: Record<string, Tribe[]>;
  /** Combat-only per-instance accruals (from the MinionSnapshot), so the unified text covers combat-scaling cards
   *  too: Crypt Drake's total Attack seen, and an Engrave minion's permanent run gain. Absent (0) in the shop. */
  attackSeen?: number;
  permaGain?: { attack: number; health: number };
  /** Squirl Scout's run-wide accrued grant size — its live "+N/+N" next grant. */
  squirlScoutBuff?: number;
  /** Conductor's RUN-WIDE improvement (owner 2026-10-24) — every Conductor prints base + this, on every surface. */
  conductorBuff?: number;
  /** ORCHESTRAL (R-S6-ORCHESTRAL-01): improves so far, a count. Each Orchestral minion prints its own amount for each. */
  orchestralImproves?: number;
  /** True once the card is a real body (board or combat) rather than a shop/hand offer. */
  onBoard?: boolean;
  /** True for a card sitting in the player's HAND (the hand row) — Goldilox prints its doubled in-hand gain. */
  inHand?: boolean;
  /** Edward Keg-hands (R-EDWARD-01): a Dwarven Ale in HAND prints its numbers x this (2 / 3 with an Edward on board).
   *  Only the hand row passes it: a Shop / Discover copy is not cast from hand by being there. */
  aleMag?: number;
  /** Gold spent this recruit turn — Patch Job shows the current total it'll grant (steps × per-step value). */
  goldSpent?: number;
  /** Gold spent across the WHOLE RUN (`RunState.goldSpent`) — Ancient Wanderer's "+1/+1 per 3 Gold spent this
   *  run" prints the bonus it is actually carrying. Deliberately separate from `goldSpent` above, which is the
   *  per-TURN meter every other helper here reads: the two say different things and a card names which it
   *  means. Player-only in combat (an enemy snapshot carries no run), like the other run-scoped scalers. */
  goldSpentRun?: number;
  /** Rune of Pillaging's raised Gold Pouch payout — the pouch's text shows its live value ("Gain 2 Gold."). */
  goldPouchValue?: number;
  /** Name of the most recent spell cast this run (`lastSpellCastId` → name) — Steward of Spells shows what it copies. */
  lastSpellName?: string;
  /** Runesnout Archivist's journal, resolved to spell NAMES. */
  rememberedSpellNames?: readonly string[];
  /** Ashen Heir's banked Imp stats (combat only). */
  impBank?: { attack: number; health: number };
  /** The first / last Shop spell cast THIS TURN (names) — Spellvault Drake and Recaller print what they copy. */
  firstSpellThisTurnName?: string;
  lastSpellThisTurnName?: string;
  /** Spell Warden's own since-placed first-spell record (`BoardCard.boardFirstSpellId` → name). */
  keeperFirstSpellName?: string;
  /** The board's dominant tribe — Ruby Shipment names the type it would hand over right now. */
  topTribe?: string | null;
  /** Triple-reward Discover spell: the tier captured when it was granted, so its "peek one tier up" text stays
   *  frozen (falls back to the live run tier when absent). */
  grantedTier?: number;
  /** The run's tier ceiling (`maxTierFor(run.rift)`) — Summit raises it to 7, so the Discover spell's printed
   *  "Tier N" must clamp to the RUN's ceiling, not the global one. Falls back to CONFIG.maxTier. */
  maxTier?: number;
  /** The run's Ruby bonus (Set 2) — Veinstorm shows the live Ruby stat line (1/1 + this) it grants the shop. */
  rubyBonus?: { attack: number; health: number };
  /** Set 3 — the run's Clue value above base (a held Clue prints `1 + clueBonus`). */
  clueBonus?: number;
  /** Set 3 — Rune of Falling Embers' extra on every Star Crash (a held Star Crash prints base + power + this). */
  starCrashBonus?: { attack: number; health: number };
  /** Sunmane Herald's live escalating rally value (combat-only) — its printed "+3" is only the opening rung. */
  rallySpreadAtk?: number;
  /** ANCIENTS × the Auctioneer (War): this instance carries the granted "Rally: trigger this minion's Shout" (a
   *  `grantedEffects` graft in the shop, the snapshot's `grantedRallyShout` in combat). Printed as a blue note. */
  grantedRallyShout?: boolean;
  /** SEED (Set 3, 2026-10-15): the granted Drake Pup Echo stacks this body carries (Shop: permanent + this turn's;
   *  combat: the snapshot's count). Printed as a blue note with the stack count. */
  seedEchoes?: number;
  /** GRANTED SUMMON ECHOES (owner 2026-12-01, R-TEXT-GRANTED-ECHO-01): the grafted / copied summon Echoes this body carries
   *  beyond its print (a Runic Beetle's T-Rex Baby), resolved by `grantedEchoSummonOf` (Shop: `grantedEchoSummonsOfBoard`;
   *  combat: the snapshot's `grantedEchoSummons`). Printed as blue notes. */
  grantedEchoSummons?: readonly GrantedEchoSummon[];
  /** HATCHER (Set 3, 2026-10-15): its Whisper's tier progression (`BoardCard.whisperTick`; the combat snapshot's copy). */
  whisperTick?: number;
  /** HUM (Set 3, 2026-10-15): Whispers it has already kept this turn (its live "N left this turn"). */
  whisperKeptThisTurn?: number;
  /** DUOS-ONLY CARDS (batch A): this copy's uses of its "(Once / Twice per turn)" team trigger this turn. */
  duosUsesThisTurn?: number;
  /** IMMUNE IGGY (Set 3, 2026-10-15, combat): this body's swings so far this fight (its live immune countdown). */
  attacksMade?: number;
  /** FRANK × ANCIENT OF FORTUNE: this Clearance minion's CURRENT sell value (owner 2026-09-30: "just add sells for 2g if
   *  it is a fortune frank purchase"). Printed as a blue note; absent = no line. */
  clearanceSellGold?: number;
  /** Golden Bell / Gilded Wings (2026-11-23): this Gilded copy gives no Triple Reward when played (a note in hand). */
  noTripleReward?: boolean;
  /** A Shop offer (Darah's swapped-away Gilded minion, R-SWAP-GILDED-01): print the `noTripleReward` note there too. */
  noTripleRewardInShop?: boolean;
  /** Huntsman (2026-11-23): a copy on the Shop board, where each death pays double. Unset in hand and in combat. */
  inShopPhase?: boolean;
  /** Mage-Pup: the spell Moonhowl Mentor taught THIS token, so its Shout line can print that spell's actual
   *  rule instead of "the spell this was taught". Absent on every other card. */
  taughtSpellId?: string;
  /** Choose One: the branch this INSTANCE picked (`BoardCard.chosenOption`). Once chosen, the card only does
   *  that one thing, so it prints only that branch — listing the road not taken is a lie about what the body
   *  on your board now does (owner 2026-07-24). Absent for a shop/Discover preview, which still shows both. */
  chosenOption?: number;
  /** (BOTH): every branch of this Choose One is already enabled for this instance — a golden `chooseBothWhenGolden`
   *  card, or Facetwright / Veinbreaker under their runes. Computed by the ONE shared predicate
   *  (`chooseBothActive` in `@game/sim`) that also decides whether the reducer prompts, so the printed text and
   *  the actual behaviour can never disagree: the card prints a coloured (Both) with BOTH option texts. */
  chooseBoth?: boolean;
  /** Dwarven Ales cast this recruit turn (`run.alesCastThisTurn`) — Drunken Oaf prints how many times its
   *  Start of Combat will actually fire. Player-only: an enemy's snapshot carries no Ale count, so a served
   *  Oaf falls back to its printed text like every other run-scoped scaler. */
  alesThisTurn?: number;
  /** Held Equipment whose charge is still unspent this turn — Shredder's live End-of-Turn total (set 3, 2026-09-18). */
  unusedEquipment?: number;
  /** Payouts so far, by card id, of the Quest Rewards that improve (`run.questBuffImprove`; Gilligan). */
  questBuffImprove?: Record<string, number>;
  /** Shop spells bought this recruit turn (`shopSpellsBoughtThisTurn`). Scrollz prints whether its first-spell discount
   *  is still ready. Recruit surfaces only: combat passes nothing, so the printed text stands (there is no Shop). */
  shopSpellsBought?: number;
  /** Rune of the Zoo (combat only): the player's combat-summon tally at the current beat — Beardsley prints
   *  the buff the NEXT summon will actually get (base × golden × (this + 1)). Undefined = no rune / shop. */
  zooSummons?: number | null;
  /** This instance's CURRENT keywords (board / hand / offer / combat body). A Rise the printed card lacks (granted
   *  by Undying, Last Stand, …) leads the text as "**Rise.**" (owner 2026-09-26). Absent for a plain preview. */
  keywords?: readonly string[];
  /** Set 4 WHISPERS: the run's per-Whisper improvement (Runebind), and the held Whisper copy's multiplier (a Gilded
   *  granter's copy is worth double). With `spellsCast` + `rubyCasts`, everything a Whisper's live value reads. */
  whisperImprove?: Record<string, number>;
  whisperMult?: number;
  /** Whaloo (combat): Whispers this body has cast so far this fight, for its live "(N left this combat)". */
  whisperCastsUsed?: number;
  /** Brood Matron (combat): friendly deaths this body has counted this fight (the replay's Avenge count), for its live
   *  "(N Imps left this combat)". Undefined outside a fight. */
  avengeSeen?: number;
}

/** A Ruby's printed sentence with its "+A/+H" grant swapped for `grant` (already `{{…}}`-wrapped when it is above
 *  the printed base). Keeps each Ruby type's own Kobold-rider wording (owner Ruby batch 2026-09-24). */
export function rubyLiveText(printed: string, grant: string): string {
  return /\*\*\+\d+\/\+\d+\*\*/.test(printed) ? printed.replace(/\*\*\+\d+\/\+\d+\*\*/, `**${grant}**`) : printed;
}

/**
 * Compose a card's LIVE rule text (scaling values folded in — Guel's current grant, Grim's tally, Taragosa,
 * Sergeant, …, each green via `{{…}}`) plus its golden variant. The single source of truth used by the recruit
 * board (`instView`), the shop, and Discover, so a card ALWAYS shows its current value wherever it's offered.
 */
/** The blue note a Pulsed minion wears under Ancients × the Auctioneer (War). */
export const GRANTED_RALLY_SHOUT_NOTE = "[[Rally: trigger this minion's Shout.]]";
/** Golden Bell / Gilded Wings: the blue note their granted Gilded copy wears in hand. */
export const NO_TRIPLE_REWARD_NOTE = '[[No Triple Reward when played.]]';
/** Frank × Ancient of Fortune: the Clearance minion's sale line, at the value it sells for right now. */
export const clearanceSellNote = (gold: number): string => `[[Sells for ${gold} Gold.]]`;
/** CINDY × ANCIENT OF BONDS (R-ANCCINDY-06): the gold status tag a Linked card wears (the `desctemp` gold marker, the one
 *  a next-combat grant's tag uses), on the shop / board / hand card and on the combat card alike. */
export const LINKED_TAG = '((Linked))';

export function liveCardText(cardId: string, p: LiveTextParams): { text: string; goldenText: string | undefined } {
  if (CORE_SHARD_INDEX[cardId]) return { text: shardCardText(cardId, p.tier, p.shardsBought ?? 0), goldenText: undefined };
  const cut = matchingCutText(cardId, p.lastShard); // Matching Cut names the Shard it adds right now
  if (cut) return { text: cut, goldenText: undefined };
  const core = liveCardTextCore(cardId, p);
  // QUEST (minion keyword): the live counter (or "complete") on BOTH variants, on every surface this chain feeds.
  const r = CARD_INDEX[cardId]?.quest || p.core
    ? { text: minionQuestText(cardId, core.text, p), goldenText: core.goldenText !== undefined ? minionQuestText(cardId, core.goldenText, p) : undefined }
    : core;
  if (!p.keywords?.some((k) => k === 'R' || k === 'CR' || k === 'EG')) return r;
  // Granted Rise ends BOTH variants (owner 2026-09-26), and so does a granted Critical Strike / Engraved, which have no
  // mark on the card body (owner 2026-11-16). A golden with no goldenText of its own renders `text`.
  return {
    text: withGrantedKeywords(cardId, r.text, p.keywords),
    goldenText: r.goldenText !== undefined ? withGrantedKeywords(cardId, r.goldenText, p.keywords) : undefined,
  };
}

function liveCardTextCore(cardId: string, p: LiveTextParams): { text: string; goldenText: string | undefined } {
  const c = CARD_INDEX[cardId];
  // A RESOLVED Choose One prints only the branch it became — the other option is no longer something this body
  // can do. Applies to every Choose One card, golden included (a golden reads its option's `goldenText`, which
  // is where the doubled magnitude lives). Returned before the scaling chain below because no Choose One option
  // currently carries a live-scaling value; when one does, its helper must be threaded through here too.
  const picked = p.chosenOption !== undefined ? c.chooseOne?.[p.chosenOption] : undefined;
  if (picked) return { text: picked.text, goldenText: picked.goldenText ?? picked.text };
  // A RUBY offered as a card (Prismatic Pick's Ruby Discover, a forge preview) prints the grant it will MINT at:
  // its printed base plus the run's live Ruby strength — the same number the minted card will carry in hand.
  if (c.ruby && p.rubyBonus && (p.rubyBonus.attack > 0 || p.rubyBonus.health > 0)) {
    const t = rubyLiveText(c.text, `{{+${c.attack + p.rubyBonus.attack}/+${c.health + p.rubyBonus.health}}}`);
    return { text: t, goldenText: t };
  }
  // (BOTH) — the branches are all enabled, so there is no choice to print. Deliberately AFTER `picked`: a body
  // that already resolved one branch keeps doing only that branch even if a rune arrives afterwards.
  // Spell power threads through (minus the Gift's own pending bonus, as the plain spell chain below does), so a
  // Crest of the Climb doing both branches prints the numbers both casts will land (bug 23c340fb follow-up).
  if (p.chooseBoth) {
    const both = chooseBothText(cardId, p.golden,
      p.spellBonus - (c.gift ? (p.nextSpellBonus?.attack ?? 0) : 0),
      p.spellBonusH - (c.gift ? (p.nextSpellBonus?.health ?? 0) : 0));
    if (both) return { text: both, goldenText: both };
  }
  // A taught Mage-Pup prints the spell it will cast, resolved through the SAME live spell-text chain the shop
  // uses — so a taught Spirit Fire shows its spell-power-boosted numbers, not the printed base.
  if (p.taughtSpellId) {
    const taught = taughtSpellText(c.id, p.taughtSpellId, spellDisplayText(
      p.taughtSpellId, p.spellBonus, p.frontToBackBonus, p.spellBonusH, p.goldSpent ?? 0,
      p.frontToBackBonusH ?? p.frontToBackBonus, p.goldPouchValue ?? 0,
      { rubyBonus: p.rubyBonus, clueBonus: p.clueBonus, starCrashBonus: p.starCrashBonus, playedThisTurn: Array.isArray(p.playedThisTurn) ? p.playedThisTurn : undefined, cardTribes: p.cardTribes, tier: p.tier, anySpellsThisTurn: p.anySpellsThisTurn },
    ));
    if (taught) return { text: taught, goldenText: taught };
  }
  const text =
    c.id === 'discoverspell'
      ? `**Discover** a **Tier ${Math.min(p.maxTier ?? CONFIG.maxTier, (p.grantedTier ?? p.tier) + 1)}** minion.` // frozen at grant tier
      : c.spell
        ? spellDisplayText(c.id, p.spellBonus - (c.gift ? (p.nextSpellBonus?.attack ?? 0) : 0), p.frontToBackBonus, p.spellBonusH - (c.gift ? (p.nextSpellBonus?.health ?? 0) : 0), p.goldSpent ?? 0, p.frontToBackBonusH ?? p.frontToBackBonus, p.goldPouchValue ?? 0, { rubyBonus: p.rubyBonus, clueBonus: p.clueBonus, starCrashBonus: p.starCrashBonus, playedThisTurn: Array.isArray(p.playedThisTurn) ? p.playedThisTurn : undefined, cardTribes: p.cardTribes, tier: p.tier, topTribe: p.topTribe as never, growthBonus: p.growthBonus, anySpellsThisTurn: p.anySpellsThisTurn, gambleBoth: p.runeFlags?.gambling, carnivalCoin: p.carnivalCoin, spellsCast: p.spellsCast, rubyCasts: p.rubyCasts, whisperImprove: p.whisperImprove, whisperMult: p.whisperMult, whisperTier: p.grantedTier, aleMag: p.aleMag })
        : whisperGranterText(c.id, p.golden, { spellsCast: p.spellsCast, rubyCasts: p.rubyCasts, whisperImprove: p.whisperImprove, whisperTick: p.whisperTick }) ?? // Set 4: Galas / Tolan print their Whisper's live value
            whisperCasterText(c.id, p.golden, p.whisperCastsUsed) ?? // Whaloo: its per-combat cap counts down live in combat
            attackImmuneText(c.id, p.golden, p.attacksMade) ?? // Immune Iggy: its immune swings count down live in combat
            avengeSummonCapText(c.id, p.golden, p.avengeSeen) ?? // Brood Matron: its Imps left this combat
            humKeepText(c.id, p.golden, p.whisperKeptThisTurn) ?? // Hum: the keeps left this turn
            duosTurnCapText(c.id, p.golden, p.duosUsesThisTurn) ?? // Duos: Galfagan / Hippie Hulk / Bratworst uses left this turn
            transformProgressText(c.id, p.spellProgress ?? 0) ??
            ascendProgressText(c.id, p.ascendProgress ?? 0) ??
            cryptDrakeText(c.id, p.golden, p.attackSeen ?? 0, p.summonBonus ?? 0) ?? // live grant + combat countdown
            rallySpreadText(c.id, p.golden, p.rallySpreadAtk) ?? // Sunmane: the rally's CURRENT (doubled) grant
            karthusText(c.id, p.golden, p.summonBonus ?? 0) ?? // Karthus: live per-Slaughter grant
            engraveTallyText(c.id, p.permaGain) ?? // combat-only: null in the shop (no permaGain)
            watcherText(c.id, p.golden, p.spellBonus, p.spellBonusH) ?? // Watcher: live Lantern buff +x/+y (base + spell power, both stats)
            spellPowerEchoText(c.id, p.golden, p.spellBonus, p.spellBonusH) ?? // Grim: its Echo grant with the live spell power folded in
            deathTallySummonText(c.id, p.golden, p.cardBuffs) ?? // Season 1 Mort: the Skeletons its Echo summons right now
            grimKillText(c.id, p.golden, p.cardBuffs) ?? // Season 1 Grim: its Echo grant with the run's Grim-kill tally folded in
            abhorrentHorrorText(c.id, p.fodderConsumed, p.golden) ??
            spiritText(c.id, p.golden, { revelerX: p.revelerX, revelerExtra: p.revelerExtra, spiritDiscount: p.spiritDiscount, spiritTally: p.spiritTally, spiritsPlayed: p.spiritsPlayed, onBoard: p.onBoard }) ?? // set 3 Spirits: the Reveler value, tallies, Spirits played
            summonScalingText(c.id, p.spellsThisTurn * (p.improveReps ?? 1), p.golden) ?? // Spirit Worgen: recruit-only per-play scaling (per-spell part ×2 under Rune of Mastery)
            shootingStarText(c.id, p.spellsThisTurn, p.golden) ??
            shopSpellRallyText(c.id, p.golden, p.shopSpellsThisTurn ?? 0) ?? // Cinderchef: the live per-Rally gain (Shop spells this turn) // Shooting Star (set 3 Celestials): this shop +3/+3 × spells cast this turn
            chefRaagText(c.id, p.golden, p.impAura) ?? // Chef Raag: live Imp-Aura grant (floored at +1/+1)
            runescaleText(c.id, p.golden, p.spellProgress ?? 0) ??
            spellImproveGrantText(c.id, p.golden, p.spellProgress ?? 0) ?? // Petah: the grant it gives right now
            scTribeBuffPerPlayedText(c.id, p.golden, p.playedThisTurn) ??
            // Humphry: the live lump (+X/+Y). Board AND combat bodies (combat passes no zone) count what was played;
            // a hand / Shop / Discover copy also counts its own play.
            perPlayedTargetText(c.id, p.golden, (tribe) => p.tribesPlayed?.[tribe as Tribe] ?? (Array.isArray(p.playedThisTurn) ? playedThisTurnFor({ playedThisTurn: p.playedThisTurn, cardTribes: p.cardTribes }, tribe as Tribe) : 0)) ??
            overflowPerPlayedText(c.id, p.golden, (tribe) => p.tribesPlayed?.[tribe] ?? (Array.isArray(p.playedThisTurn) ? playedThisTurnFor({ playedThisTurn: p.playedThisTurn, cardTribes: p.cardTribes }, tribe) : 0)) ?? // Bicycle Bob: the current per-Undead-played grant
            drunkenOafText(c.id, p.golden, p.alesThisTurn) ?? // Drunken Oaf: how many times it repeats right now
            firstShopSpellDiscountText(c.id, p.golden, p.shopSpellsBought) ?? // Scrollz: is this turn's discount still ready
            shredderText(c.id, p.golden, p.unusedEquipment) ??
            questBuffImproveText(c.id, p.golden, p.questBuffImprove?.[c.id]) ?? // Gilligan: the grant its next payout gives // Shredder: the End-of-Turn total for the Equipment still unused

            packLeaderText(c.id, p.summonBonus ?? 0, p.golden) ??
            asymSummonBuffText(c.id, p.summonBonus ?? 0, p.golden) ?? // Groveweaver: live asymmetric grant
            summonEscalatingText(c.id, p.golden, p.summonBonus, p.zooSummons) ?? // Beardsley: the current escalating grant + countdown
            summonFlatZooText(c.id, p.golden, p.zooSummons) ?? // Beardsley under Rune of the Zoo: the NEXT summon's live grant
            summonBuffText(c.id, p.summonBonus ?? 0, p.golden) ??
            summitTierText(c.id, p.tier7Access ?? false) ?? // Beyond the Summit: only promise Tier 7 when reachable
            aleTierText(c.id, p.golden, p.tier) ?? // Doubletap Brewer: the Ales its End of Turn pays at this Shop Tier
            sellDiscoverTierText(c.id, p.golden, p.tier) ?? // Golden Monkey: the Tier its Sell Discover offers right now
            summonImproveText(c.id, p.summonBonus ?? 0, p.golden) ??
            attackGrantImproveText(c.id, p.summonBonus ?? 0, p.golden, p.runeMammoth) ?? // Menagerie Mammoth: escalating grant (+Health with the rune)
            // Runic Archivist / Mariet / Valyou: no text helper, their countdown is the N/4 counter (owner 2026-10-21)
            sellImproveText(c.id, p.golden, p.soldProgress ?? 0) ?? // Leeds: the current grant (its countdown is the counter)
            rubyCastGainText(c.id, p.golden, p.eotTick ?? 0) ?? // Rosey: the current per-Ruby grant (its countdown is the counter)
            hunterText(c.id, p.summonBonus ?? 0, p.golden) ??
            vaultkeeperText(c.id, p.golden, p.spiritTally ?? 0) ?? // Vaultkeeper: its current per-Dragon gain
            warColtText(c.id, p.golden, (tribe) => p.tribesPlayed?.[tribe] ?? (Array.isArray(p.playedThisTurn) ? playedThisTurnFor({ playedThisTurn: p.playedThisTurn, cardTribes: p.cardTribes }, tribe) : 0)) ?? // War Colt: the current Rally grant (Beasts played this turn)
            equipRepeatPerPlayedText(c.id, p.golden, (tribe) => p.tribesPlayed?.[tribe] ?? (Array.isArray(p.playedThisTurn) ? playedThisTurnFor({ playedThisTurn: p.playedThisTurn, cardTribes: p.cardTribes }, tribe) : 0)) ?? // Fetch: how many times Treat Bag lands right now
            herzogText(c.id, p.golden, p.spellsCast + (p.rubyCasts ?? 0)) ?? // Vaultkeeper (R-VAULT-02): scales with the SPELL umbrella (Shop Spells + Rubies)
            improvingRubyGrantText(c.id, p.golden, p.summonBonus ?? 0) ?? // Alchemist Brisbane: its current Ruby grant
            trailForagerText(c.id, p.golden, p.sellBonus ?? 0) ??
            thundeerText(c.id, p.summonBonus ?? 0, p.golden) ??
            squirlScoutText(c.id, p.golden, p.squirlScoutBuff ?? 0) ??
            conductorText(c.id, p.golden, (p.conductorBuff ?? 0) + (p.summonBonus ?? 0), p.orchestralImproves ?? 0) ?? // Conductor: (base + run-wide improvement) × golden, every surface (owner 2026-10-24)
            sergeantText(c.id, p.golden, p.hpGrantBonus ?? 0) ??
            ritualistText(c.id, p.golden, p.eotBonus ?? 0) ?? // Ritualist: live per-tick Fodder/Imp grant (climbs each End of Turn)
            stewardText(c.id, p.golden, p.lastSpellName) ??
            sporebatText(c.id, p.golden, p.lastSpellName) ?? // Sporebat: name the stored spell it will cast
            archivistText(c.id, p.golden, p.rememberedSpellNames) ?? // Runesnout Archivist: name its whole journal
            ashenHeirText(c.id, p.impBank) ?? // Ashen Heir: what the next Imp actually inherits
            copyCastSpellText(c.id, p.golden, { firstThisTurn: p.firstSpellThisTurnName, lastThisTurn: p.lastSpellThisTurnName, keeperFirst: p.keeperFirstSpellName }) ?? // the Dragon copiers name the spell they will give
            improvingSummonText(c.id, p.summonBonus ?? 0, p.golden) ?? // Oona / Broodwright: the Avenge-improved grant
            rougeRogueText(c.id, p.golden, p.summonBonus ?? 0) ?? // Rouge Rogue: its per-combat escalating Imp grant
            echoTallyText(c.id, p.deathrattlesTriggered, p.golden, p.echoIncludesSelf ?? true) ?? // Grim: its Echo's live TOTAL in place (owner ruling 2026-09-25)
            ancientWandererText(c.id, p.goldSpentRun ?? 0, p.golden) ?? // Ancient Wanderer: the +A/+H it HAS right now
            musterTrooperText(c.id, p.summonBonus ?? 0, p.golden) ?? // Muster General: the Trooper's live stat line
            perGoldSpentText(c.id, p.goldSpent ?? 0, p.golden) ?? // Baby Gastrid: the Health it grants RIGHT NOW
            shopSpellGrowthText(c.id, p.golden, p.inHand) ?? // Goldilox: the doubled gain it takes while in hand
            deathGainText(c.id, p.golden, p.inShopPhase) ?? // Huntsman: the doubled gain a Shop death pays right now
            castSpellPerGoldText(c.id, p.goldSpent ?? 0, p.golden) ?? // Rope Wrangler: live Lasso cast count
            perCardPlayedText(c.id, Array.isArray(p.playedThisTurn) ? p.playedThisTurn.length : 0, p.golden) ?? // Foreman: same, per card played
            shopBuffImproveText(c.id, p.summonBonus ?? 0, p.golden) ?? // Soul Defiler: its climbing Shop buff
            shoutGainImprovingText(c.id, p.golden, p.summonBonus ?? 0) ?? // Sunscale: the gain a Shout gives it right now
            guelProgressText(c.id, p.golden, p.spellProgress ?? 0) ??
            spellThresholdText(c.id, p.golden, p.spellProgress ?? 0) ?? // Mykel: spells remaining until it fires // per-instance: a shop/hand Guel reads at base
            monkProgressText(c.id, p.golden, p.summonBonus ?? 0, p.overflowBonus ?? 0) ??
            clingProgressText(c.id, p.clingEnchant) ??
            cadenceProgressText(c.id, p.eotTick ?? 0, p.golden) ??
            escalatingCastText(c.id, p.golden, p.eotTick ?? 0, p.spellBonus, p.spellBonusH) ??
            cardTypeTallyText(c.id, p.cardBuffs?.[c.id], p.golden) ?? // Spear Warden: the live "+4/+2 per death" total, in place
            c.text;
  const metric =
    soulsmanText(c.id, p.soulsmanGold) ??
    '';
  // Golden card whose live text resolved (differs from the printed fallback) → that IS the golden-aware live
  // value; feed it as the golden text. Otherwise fall back to the printed goldenText.
  const goldenBase = p.golden && text !== c.text ? text : c.goldenText;
  // RUNE-NOTE post-pass (owner rule 2026-08-02): a rune that changes this card's printed RULE says so on the
  // card, composing with whatever live values the chain injected above. Both variants carry it.
  // …and a rule GRANTED to this instance (Ancients × the Auctioneer's War Pulse) prints as a blue [[…]] note.
  const grantNote = p.grantedRallyShout ? GRANTED_RALLY_SHOUT_NOTE : '';
  // …and Frank × Ancient of Fortune's Clearance sale price, at its CURRENT value (the "2 Gold is a floor" rule folded in).
  const saleNote = p.clearanceSellGold !== undefined ? clearanceSellNote(p.clearanceSellGold) : '';
  // …and every SEED stack it carries (Gardener's Whisper): "Echo: Summon a 3/3 Drake Pup with Taunt (xN)".
  const seedNote = seedEchoNote(p.seedEchoes);
  // …and every grafted / copied summon Echo (a Runic Beetle's): "Echo: Summon a T-Rex Baby with Taunt." (R-TEXT-GRANTED-ECHO-01)
  const echoNote = grantedEchoSummonNote(p.grantedEchoSummons);
  // …and Golden Bell / Gilded Wings' copy, while it waits in hand: it will not pay a Triple Reward when played.
  const tripleNote = p.noTripleReward && (p.inHand || p.noTripleRewardInShop) ? NO_TRIPLE_REWARD_NOTE : '';
  const runeNote = [runeModifiedNote(c.id, p.runeFlags), grantNote, saleNote, seedNote, echoNote, tripleNote].filter(Boolean).join(' ');
  // RUNE REWRITES (Deep Bond, Uninvited Guests, Spellmaiden): the rune changes a number / target IN the rule itself.
  const textR = runeRewrittenText(c.id, text, p.runeFlags, false);
  const goldenR = goldenBase !== undefined ? runeRewrittenText(c.id, goldenBase, p.runeFlags, true) : undefined;
  const noted = runeNote ? `${textR} ${runeNote}` : textR;
  const notedGolden = goldenR !== undefined && runeNote ? `${goldenR} ${runeNote}` : goldenR;
  // Live Imp-stat annotation (owner 2026-08-11): fold the summoned Imp's current X/Y into the "summon … Imp"
  // phrase, ON TOP of whatever the scaling chain produced. A no-op for non-summoners. Both variants carry it.
  const impText = withImpStats(cardId, noted, p.impAura);
  const impGolden = notedGolden !== undefined ? withImpStats(cardId, notedGolden, p.impAura) : undefined;
  // (The old Rune of Rebirth `[[Rebirth]]` text tag is gone — 2026-09-16 the rune grants the REBIRTH KEYWORD,
  // so the granted body wears the `RB` pill like any other keyword grant, per instance by construction.)
  return {
    text: impText + metric,
    goldenText: impGolden !== undefined ? impGolden + metric : undefined,
  };
}

/**
 * Compose a live `CardView` for a board/hand minion instance — the single source of truth for how a minion
 * reads on the recruit board AND the end-screen final warband. It folds every live value into the card:
 * scaling rule text (Guel's current grant, Sergeant's climbing Deathrattle, Mama Bear, Taragosa, …) with the
 * changed number wrapped in `{{…}}` (green), run-wide auras (Lantern of Souls on Undead), and appended metric
 * tags (Soulsman's Gold, the undeadBuyAtk a new Undead inherits, Eternal Knight's run-wide enchant). Pure —
 * given the instance + the run-wide live inputs, it derives the display without touching game state.
 */
/** The run fields a minion's sell value reads (`sellValueOf`), for the Fortune sale line. */
export type SellTextState = Pick<RunState, 'runeBartering' | 'runeStacks' | 'ancientsEnabled' | 'ancients' | 'heroId'> & Partial<Pick<RunState, 'sellBonusWindow'>>;

/** FRANK × ANCIENT OF FORTUNE: a Clearance minion's current sell value while Fortune is live, else undefined (no line). */
export function clearanceSellGoldOf(inst: BoardCard, s: SellTextState | undefined): number | undefined {
  if (!s || !inst.clearanceBuy || ancientClearanceSellValue(inst, s) === undefined) return undefined;
  return sellValueOf(inst, s);
}

/** The form a ROLLED Evolve Quest leads to (Fable's legend). */
export const rolledFormOf = (q?: MinionQuestDef): string | undefined => (q?.reward.kind === 'evolve' ? q.reward.into : undefined);

/** Does this card play as a SPELL from the hand (a cast, not a minion landing)? The Triple Reward (`discoverspell`) is
 *  data-flagged as a minion-shaped token but plays and shows as a spell. One rule for the hand view and the watch screen. */
export const playsAsSpell = (def: { id: string; spell?: boolean } | undefined): boolean => !!def && (def.spell === true || def.id === 'discoverspell');

export function instView(
  inst: BoardCard,
  tier = 1,
  override?: { attack: number; health: number },
  spellBonus = 0,
  spellBonusH = 0,
  spellsThisTurn = 0,
  deathrattlesTriggered = 0,
  undeadAtkBonus = 0,
  undeadHpBonus = 0,
  frontToBackBonus = 0,
  _wave = 1, // (was Hoarder's sell-scaling; kept positional so call sites don't shift)
  spellsCast = 0,
  clingEnchant?: { attack: number; health: number },
  fodderConsumed?: { attack: number; health: number },
  live?: { /** Matching Cut: the last Shard bought */ lastShard?: string; /** Gold in hand, for the Gold plate's within-reach state. */ goldHeld?: number; cardTribes?: Record<string, Tribe[]>; grimToast?: { attack: number; health: number }; unityAura?: { attack: number; health: number }; nextSpellBonus?: { attack: number; health: number }; undeadBuyAtk?: number; soulsmanGold?: number; impAura?: { attack: number; health: number }; cardBuffs?: Record<string, { attack: number; health: number }>; castMult?: number; aleMag?: number; goldSpent?: number; goldSpentRun?: number; goldPouchValue?: number; playedThisTurn?: string[]; squirlScoutBuff?: number; conductorBuff?: number; orchestralImproves?: number; lastSpellName?: string; rememberedSpellNames?: readonly string[]; impBank?: { attack: number; health: number }; firstSpellThisTurnName?: string; lastSpellThisTurnName?: string; topTribe?: string | null; frontToBackBonusH?: number; onBoard?: boolean; inHand?: boolean; eotTickOverride?: number; improveReps?: number; rubyCasts?: number; rubyBonus?: { attack: number; health: number }; clueBonus?: number; starCrashBonus?: { attack: number; health: number }; revelerX?: number; revelerExtra?: { attack: number; health: number }; spiritDiscount?: number; spiritsPlayed?: number; anySpellsThisTurn?: number; shopSpellsThisTurn?: number; grimoireCharged?: boolean; runeMammoth?: boolean; runeFlags?: RuneTextFlags; tier7Access?: boolean; alesThisTurn?: number; unusedEquipment?: number; questBuffImprove?: Record<string, number>; shopSpellsBought?: number; /** The run flags the (Both) predicate reads (`runeFacetwright` / `runeUnbrokenVein`) — passed rather than a precomputed boolean so the ONE predicate stays the only place the rule lives. */ chooseBothState?: { runeFacetwright?: boolean; runeUnbrokenVein?: boolean }; /** What the sell value reads (Frank × Fortune's Clearance sale line). */ sellState?: SellTextState; /** Set 4: the run's Whisper improvements (Runebind), by Whisper id. */ whisperImprove?: Record<string, number>; /** Rune of Living Growth's accrual: a Growth in hand prints it, as everywhere else (R-TEXT-SURFACES-01). */ growthBonus?: number; /** Vaultkeeper: the run-wide "Dragons or Dwarves played this game" tallies; replaces the copy's own tally for a run-tally card. */ tribeUnionPlays?: Record<string, number>; /** JUGGLER x Ancients: `carnivalCoinLive(run)`, so a Carnival Coin in hand prints Fortune's Gold and War / Time's improved buff (R-ANCJUGGLER-COIN-HAND-TEXT-01). */ carnivalCoin?: { gold: number; attack: number; health: number } },
): CardView {
  const c = CARD_INDEX[inst.cardId];
  const spell = playsAsSpell(c);
  // During the End-of-Turn animation the cadence tick is PROJECTED one turn ahead (the reducer only commits
  // it in `faceOmen`, after the beats play), so the card text + step counter climb in sync with the medallion
  // pulse instead of jumping a turn later. Outside the animation this is the committed value.
  const eotTickShown = live?.eotTickOverride ?? inst.eotTick;
  // Vaultkeeper: a RUN-WIDE tally (owner 2026-10-20) rides the same slot as the per-copy tribe-played tally, so its
  // text and step counter read the run's count. A served foe has no run map and reads the count its snapshot stamped.
  const spiritTallyShown = (live?.tribeUnionPlays ? runTallyFor(inst.cardId, live.tribeUnionPlays) : undefined) ?? inst.spiritTally;
  // The full live rule text (+ golden variant) — shared with the shop / Discover via liveCardText.
  // (BOTH) — the ONE predicate, shared with the printed text below and with the reducer's prompt decision.
  const chooseBoth = chooseBothActive(live?.chooseBothState ?? {}, inst, c);
  // The keywords this body shows (a next-combat grant like Last Stand previews its badge) — also what the granted
  // "**Rise.**" lead in the text reads, so the pill and the text always agree.
  const shownKeywords = inst.tempGrants?.length
    ? [...inst.keywords, ...inst.tempGrants.map((g) => g.keyword as Keyword).filter((k) => !inst.keywords.includes(k))]
    : inst.keywords;
  const { text, goldenText } = liveCardText(inst.cardId, {
    tier, golden: !!inst.golden, spellBonus, spellBonusH, frontToBackBonus, frontToBackBonusH: live?.frontToBackBonusH ?? frontToBackBonus, growthBonus: live?.growthBonus, spellsThisTurn, spellsCast, rubyCasts: live?.rubyCasts,
    deathrattlesTriggered, clingEnchant, fodderConsumed,
    undeadBuyAtk: live?.undeadBuyAtk ?? 0, soulsmanGold: live?.soulsmanGold ?? 0, nextSpellBonus: live?.nextSpellBonus, cardBuffs: live?.cardBuffs, impAura: live?.impAura,
    goldSpent: live?.goldSpent ?? 0, goldSpentRun: live?.goldSpentRun ?? 0, goldPouchValue: live?.goldPouchValue ?? 0,
    spellProgress: inst.spellProgress, spiritTally: spiritTallyShown, ascendProgress: inst.ascendProgress, summonBonus: inst.summonBonus,
    minionQuestProgress: inst.minionQuestProgress, minionQuestDone: inst.minionQuestDone, minionQuestTribe: inst.minionQuestTribe, minionQuestRolled: inst.minionQuestRolled, core: inst.core, // QUEST (minion keyword)
    overflowBonus: inst.overflowBonus,
    hpGrantBonus: inst.hpGrantBonus, eotTick: eotTickShown, eotBonus: inst.eotBonus, sellBonus: inst.sellBonus, soldProgress: inst.soldProgress,
    playedThisTurn: live?.playedThisTurn, cardTribes: live?.cardTribes, squirlScoutBuff: live?.squirlScoutBuff, conductorBuff: live?.conductorBuff, orchestralImproves: live?.orchestralImproves, onBoard: live?.onBoard, inHand: live?.inHand, aleMag: live?.aleMag, alesThisTurn: live?.alesThisTurn, unusedEquipment: live?.unusedEquipment, questBuffImprove: live?.questBuffImprove, shopSpellsBought: live?.shopSpellsBought,
    lastShard: live?.lastShard, lastSpellName: live?.lastSpellName, grantedTier: inst.grantedTier, improveReps: live?.improveReps,
    rememberedSpellNames: live?.rememberedSpellNames, impBank: live?.impBank,
    firstSpellThisTurnName: live?.firstSpellThisTurnName, lastSpellThisTurnName: live?.lastSpellThisTurnName,
    keeperFirstSpellName: inst.boardFirstSpellId ? CARD_INDEX[inst.boardFirstSpellId]?.name : undefined,
    topTribe: live?.topTribe,
    runeMammoth: live?.runeMammoth,
    runeFlags: live?.runeFlags,
    rubyBonus: live?.rubyBonus, clueBonus: live?.clueBonus, starCrashBonus: live?.starCrashBonus, revelerX: live?.revelerX, revelerExtra: live?.revelerExtra, spiritDiscount: live?.spiritDiscount, spiritsPlayed: live?.spiritsPlayed, anySpellsThisTurn: live?.anySpellsThisTurn, shopSpellsThisTurn: live?.shopSpellsThisTurn,
    tier7Access: live?.tier7Access,
    chosenOption: inst.chosenOption, // a resolved Choose One prints only the branch it became
    chooseBoth, // (Both) — no choice to print
    taughtSpellId: inst.taughtSpellId, // a Mage-Pup prints the spell it was taught
    grantedRallyShout: !!inst.grantedEffects?.some((e) => e.do === 'rallyTriggerOwnShout'), // Auctioneer × War
    seedEchoes: (inst.seedEchoes ?? 0) + (inst.seedEchoesTemp ?? 0), // Seed: the Drake Pup Echo stacks (permanent + this turn's)
    grantedEchoSummons: grantedEchoSummonsOfBoard(inst), // a Runic Beetle's grafted Echo (R-TEXT-GRANTED-ECHO-01)
    whisperKeptThisTurn: inst.whisperKeptThisTurn, // Hum: the keeps left this turn
    duosUsesThisTurn: inst.duosUses ? Object.values(inst.duosUses).reduce((a, b) => a + b, 0) : undefined, // Duos: uses left this turn
    whisperTick: inst.whisperTick, // Hatcher: its Whisper's current tier
    clearanceSellGold: clearanceSellGoldOf(inst, live?.sellState), // Frank × Fortune: "Sells for 2 Gold."
    noTripleReward: inst.noTripleReward, // Golden Bell / Gilded Wings: no Triple Reward when played
    inShopPhase: live?.onBoard, // Huntsman: on the Shop board (a combat body renders through Unit; a hand copy gains nothing)
    keywords: shownKeywords, // a granted Rise leads the text (owner 2026-09-26)
    whisperImprove: live?.whisperImprove, whisperMult: inst.whisperMult, // Set 4: a Whisper's / a granter's live value
    carnivalCoin: live?.carnivalCoin, // Juggler x Ancients: a Coin in hand prints its improved buff (R-ANCJUGGLER-COIN-HAND-TEXT-01)
  });
  // `override` shows transient stats during the End-of-Turn animation (the per-proc value the minion
  // is at on this beat), so its numbers visibly tick up as each effect procs. Otherwise the real stats.
  // Lantern of Souls is a run-wide Undead aura — fold it on top of the shown stats for any Undead so
  // the board/hand reflect it in the shop too (combat re-derives the same bump). Spells are never Undead.
  const undead = !spell && (inst.tribe === 'undead' || defIsTribe(c, 'undead', live)); // `live.cardTribes`: a type the run gave this card (as `foldedAuraOf`)
  // RUNE OF THE GRIM TOAST (Set 3 design pass): a NON-Undead Dwarf folds the whole Undead Aura too (`grimToastFold`).
  const grim = !spell && !undead && live?.grimToast && defIsTribe(c, 'dwarf', live) ? live.grimToast
    // Rune of Unity: a board body the full house made "every type" folds the whole Aura too (`unityAuraFold`).
    : !spell && !undead && live?.unityAura && (inst as { unityTribes?: boolean }).unityTribes ? live.unityAura : undefined;
  const auraAtk = undead ? undeadAtkBonus : grim?.attack ?? 0;
  const auraHp = undead ? undeadHpBonus : grim?.health ?? 0;
  const shownAtk = (override?.attack ?? inst.attack) + auraAtk;
  const shownHp = (override?.health ?? inst.health) + auraHp;
  // A Ruby renders with the spell look (no stat footer), so its GRANT must live in the text — "+A/+H" where
  // A/H are the stats it was minted with (base 1/1 + the run's rubyBonus). Live by construction: the numbers
  // ARE the card's current stats.
  // A BUFFED Ruby (minted above its printed 1/1 by the run's `rubyBonus`, or grown in hand) shows its grant in
  // green via the standard `{{…}}` modified-value marker — the same cue every other scaled number uses.
  const rubyVal = `+${shownAtk}/+${shownHp}`;
  // Next-combat spell grants (Last Stand, …): the granting spell's name rides the text as a gold
  // parenthesized tag — ((label)) renders via the Card's `desctemp` marker — and the promised keyword badge
  // previews on the minion until combat spends it.
  const tempTags = (inst.tempGrants ?? []).map((g) => ` ((${g.label}))`).join('');
  // CINDY × ANCIENT OF BONDS (R-ANCCINDY-06): a Linked card says so, in the same gold status tag, on both copies.
  const linkTag = inst.duosLink ? ` ${LINKED_TAG}` : '';
  // Every Ruby type prints its own authored sentence (the Kobold rider — Ward, Gold, bounce, ripple, devour —
  // owner Ruby batch 2026-09-24) with its printed "+A/+H" swapped for the live grant.
  const shownText = c.ruby ? rubyLiveText(c.text, shownAtk > c.attack || shownHp > c.health ? `{{${rubyVal}}}` : rubyVal) : text;
  return {
    name: c.name, cardId: c.id, ...tribeFace({ id: c.id, tribe: inst.tribe, tribe2: c.tribe2 }, inst.addedTribes),
    chosenOption: inst.chosenOption, // a resolved Choose One also wears the ART of the branch it became
    // (Both) MARKER hook — a card still WAITING to be played (hand). A body already on the board has resolved
    // its Choose One, so it is not a promise any more and carries no marker.
    chooseBothKey: chooseBoth && !live?.onBoard ? inst.uid : undefined,
    // FUNERAL ON LOAN: a borrowed card still WAITING in hand wears the "On Loan" marker (its text + the smoke loop
    // bound to this key). The body that lands on the board for its Echo is already resolving, so it carries none;
    // the sim clears `borrowed` at the next turn.
    onLoanKey: inst.borrowed && !live?.onBoard ? inst.uid : undefined,
    // SET 4 WHISPER: a Whisper waiting in hand wears the Whisper look + text (it fades at End of Turn if not cast).
    whisperKey: c.whisper && !live?.onBoard ? inst.uid : undefined,
    // A GILDED Whisper (minted by a Gilded granter, `whisperMult` 2+; spells are never `golden`) wears the gold plate.
    whisperGilded: c.whisper && (inst.whisperMult ?? 1) > 1 ? true : undefined,
    universalTribe: !!c.universalTribe || !!(inst as { allTribes?: boolean }).allTribes || !!(inst as { unityTribes?: boolean }).unityTribes, // + Rune of Unity's full house (Set 3 design pass)
    attack: shownAtk, health: shownHp,
    keywords: shownKeywords, text: shownText + tempTags + linkTag,
    goldenText: goldenText !== undefined && linkTag ? goldenText + linkTag : goldenText,
    golden: inst.golden,
    ...(inst.core ? { core: inst.core } : {}),
    becomes: rolledFormOf(inst.minionQuestRolled),
    tier: c.tier, spell, ruby: c.ruby, target: c.target,
    // Rubies show the ×N badge too (owner 2026-07-24) — this gate dropped it for anything not flagged `spell`,
    // and a Ruby carries `ruby: true` WITHOUT `spell: true`, so a multi-cast Ruby showed no badge at all.
    castMult: spell || c.ruby ? live?.castMult : undefined,
    baseAttack: inst.golden ? c.attack * 2 : c.attack,
    baseHealth: inst.golden ? c.health * 2 : c.health,
    buffs: withAuraRow(inst, c, withSeedRows(inst), { attack: auraAtk, health: auraHp }, undead ? live?.undeadBuyAtk ?? 0 : 0),
    // Granted triggers (a Seed's Echo, permanent or this turn's; a copied Echo; a graft) join the medallion
    // (R-MEDAL-GRANTED-01). Live: a Whisper's temporary stack is stripped at the next turn and the badge drops with it.
    grantedTriggers: grantedTriggersOfBoard(inst),
    // Shop/board counter: only render once it has PROGRESS — a fresh 0/N reads as noise (owner ruling), so
    // hide at 0 and surface it from 1/N up. (Combat keeps its own 0/N → fades in on the first tick.)
    stepProgress: live?.onBoard
      ? ((): ReturnType<typeof stepProgress> => {
          const sp = stepProgress(inst.cardId, {
            core: inst.core,
            spellProgress: inst.spellProgress, spiritTally: spiritTallyShown, summonBonus: inst.summonBonus, // spiritTally: Festival Keeper / Aspect (owner 2026-09-11)
            ascendProgress: inst.ascendProgress, eotTick: eotTickShown ?? 0, goldTick: inst.goldTick, buyTick: inst.buyTick, playTick: inst.playTick, rubyCastTick: inst.rubyCastTick,
            shoutTick: inst.shoutTick, soldProgress: inst.soldProgress, grimoireCharged: live?.grimoireCharged,
            orbitTick: inst.orbitTick, // CELESTIAL Orbit (N) — the shop-phase cadence counter
            // QUEST (minion keyword): the tally, only for the copy that owns its Quest (`minionQuestOwner`). A golden
            // waiting in hand or a copy that never armed has none.
            minionQuestProgress: inst.minionQuestOwner === inst.uid ? (inst.minionQuestProgress ?? 0) : undefined, minionQuestDone: inst.minionQuestDone, minionQuestRolled: inst.minionQuestRolled,
            // PUMMEL (Han Gover, Goldvein): the LIFETIME damage meter, read straight off the run card — the shop
            // prints progress toward the NEXT payout (`total mod X`: 47 → 7/40), the same value the next fight
            // seeds from (carry-over ruling 2026-09-21).
            damageDealt: inst.damageDealt,
            // ROPE WRANGLER: the turn's Gold spent toward its next Lasso repeat (owner ask 2026-10-13).
            goldSpentTurn: live?.goldSpent ?? 0,
            deepBond: live?.runeFlags?.deepBond, // Deep Bond: a Mountainbond's meter counts to 5
            indyEvery: live?.runeFlags?.indyEvery, // Pete × Genesis: an Indy's meter counts to 4
            grevlinInc: live?.runeFlags?.grevlinInc, // Grevlin Incorporated: a Grevlin's meter counts to 2
            highKing: live?.runeFlags?.highKing, // High King: a Brill's meter counts to 8
          });
          // Normally a fresh 0/N is hidden as noise (owner ruling). Two deliberate exceptions: the Living
          // Grimoire — 0/3 is the whole point there, it's how you see the card is SPENT and how far the recharge
          // has come (owner ask 2026-07-24) — and the PUMMEL METERS (Han Gover, Goldvein): 0/X is a real reading
          // there (a fresh body, or a lifetime tally sitting exactly on a multiple of X after a payout — 40 reads
          // 0/40), and it advertises the threshold the next fight counts toward (owner 2026-09-19).
          // A QUEST tally shows from 0/N too: the goal is the whole card, and 0/6 is how you see it has started counting.
          // TURN PIPS show from the first turn: the whole wait is the point (R-TEXT-TURN-PIPS-01).
          const showsZero = inst.cardId === 'd2_grimoire' || !!damageMeterOf(c) || !!sp?.quest || !!sp?.turns || !!inst.core;
          if (!sp || !(sp.current > 0 || showsZero)) return null;
          // GOLD PLATE: the Gold in hand lets the plate show it is within reach (R-TEXT-GOLD-PLATE-01).
          return sp.gold && live?.goldHeld !== undefined ? { ...sp, goldHeld: live.goldHeld } : sp;
        })() ?? undefined
      : undefined,
  };
}

/** A live `CardView` for a final-warband minion — wires the run-wide inputs into `instView` so scaling cards
 *  (Guel, Sergeant, Taragosa, …) show their *accumulated* magnitude at run's end, not the printed base, and
 *  run-wide auras (Lantern of Souls on Undead) fold into the shown stats. Shared by the end screen and the
 *  final-board capture (leaderboard / Career), so all three read identically.
 *  `onBoard`: the card stands on the board (the end screen's final warband), so it wears its step counters, the Quest
 *  tally included, the same as on the Shop board (R-MINIONQUEST-TALLY-02, owner 2026-12-03: "That is our standard is
 *  real time updating"). Left off for a hand card and for the final-board capture, which stores text, not counters. */
export function liveBoardView(m: BoardCard, run: RunState, onBoard = false): CardView {
  return instView(
    m, run.tier, undefined, spellAttackBonus(run), spellHealthBonus(run), run.spellsThisTurn,
    run.deathrattlesTriggered, run.undeadAttackBonus, run.undeadHealthBonus, run.frontToBackBonus,
    run.wave, run.spellsCast, run.cardBuffs?.cling, run.fodderConsumedThisTurn,
    // The FULL live object (audit 2026-08-06: this passed 4 fields, so Squirl Scout / Kringle / Steward /
    // the Dragon copiers / rune notes all read base on the final warband). Mirrors Recruit's `live` memo.
    {
      grimToast: grimToastFold(run), // Rune of the Grim Toast: the Dwarves' share of the Undead Aura
      unityAura: unityAuraFold(run), // Rune of Unity: a full-house body's share of the Undead Aura
      undeadBuyAtk: run.undeadBuyAtk, soulsmanGold: run.soulsmanGold ?? 0, nextSpellBonus: run.nextSpellBonus, cardBuffs: run.cardBuffs,
      improveReps: run.runeMastery ? 1 + runeStacksOf(run, 'rune_mastery') : 1, impAura: run.impBuff, // +1 per Mastery copy (owner 2026-08-27)
      rubyCasts: run.rubyCasts, // Vaultkeeper's spell umbrella — dropped here until the 2026-09-10 parity pass
      tribeUnionPlays: run.tribeUnionPlays ?? {}, // Vaultkeeper: the run-wide improve tally (owner 2026-10-20); {} = "the player's, none yet", never the copy's own
      goldSpent: countedGoldSpentThisTurn(run), goldSpentRun: countedGoldSpent(run), goldPouchValue: run.goldPouchValue, goldHeld: run.embers,
      playedThisTurn: run.playedThisTurn, cardTribes: run.cardTribes, squirlScoutBuff: run.squirlScoutBuff, conductorBuff: conductorBuffLive(run), orchestralImproves: orchestralImprovesLive(run),
      lastSpellName: run.lastSpellCastId ? CARD_INDEX[run.lastSpellCastId]?.name : undefined,
      rememberedSpellNames: (run.rememberedSpellIds ?? []).map((id) => CARD_INDEX[id]?.name).filter((n): n is string => !!n),
      firstSpellThisTurnName: run.firstSpellThisTurnId ? CARD_INDEX[run.firstSpellThisTurnId]?.name : undefined,
      lastSpellThisTurnName: run.lastSpellThisTurnId ? CARD_INDEX[run.lastSpellThisTurnId]?.name : undefined,
      topTribe: dominantBoardTribe(run), rubyBonus: rubyStatBonus(run), clueBonus: run.clueBonus, starCrashBonus: run.starCrashBonus, revelerX: run.revelerX, revelerExtra: run.revelerExtra, spiritDiscount: run.spiritDiscount, spiritsPlayed: spiritsPlayedThisTurn(run), anySpellsThisTurn: anySpellsCastThisTurn(run), shopSpellsThisTurn: run.shopSpellsThisTurn ?? 0, tier7Access: hasTier7Access(run),
      runeMammoth: !!run.questFlags?.runeMammoth,
      runeFlags: { matriarch: !!run.runeMatriarch, brokerage: !!run.runeBrokerage, livingTreasure: !!run.questFlags?.runeLivingTreasure, gambling: !!run.runeGambleBoth, vaultkeeper: !!run.runeVaultkeeper, deepBond: !!run.questFlags?.runeDeepBond, highKing: !!run.questFlags?.runeHighKing, uninvitedGuests: !!run.questFlags?.runeUninvitedGuests, griffsNest: !!run.questFlags?.runeGriffsNest, walkThePlank: !!run.questFlags?.runeWalkThePlank, goodBoy: !!run.questFlags?.runeGoodBoy, earthquaking: !!run.questFlags?.runeEarthquaking, symphony: !!run.questFlags?.runeSymphony, insatiability: run.questFlags?.runeInsatiability ? run.flagCopies?.runeInsatiability ?? 1 : 0, grevlinInc: !!run.questFlags?.runeGrevlinInc, indyEvery: ancientIndyEvery(run, INDY_MINION_ID, 5), bankedSpellPower: bankedSpellPowerLive(run) },
      chooseBothState: { runeFacetwright: run.runeFacetwright, runeUnbrokenVein: run.runeUnbrokenVein },
      whisperImprove: run.whisperImprove, // Set 4: Tolan's live Runebind value on the final warband
      ...(onBoard ? { onBoard: true } : {}),
    },
  );
}

/** The buffs panel's SEED rows (Set 3, 2026-10-15: "the buffs panel lists them"): a Hum's permanent Drake Pup Echo
 *  stacks ("Drake Pup Echo", kept) and this turn's temporary ones ("Seed", which the expiry note marks "until your next
 *  turn"), after the stat ledger. A row with no stats renders as an Echo grant (Inspect). */
function withSeedRows(inst: BoardCard): BoardCard['buffs'] {
  const perm = inst.seedEchoes ?? 0, temp = inst.seedEchoesTemp ?? 0;
  if (perm <= 0 && temp <= 0) return inst.buffs;
  return [
    ...(inst.buffs ?? []),
    ...(perm > 0 ? [{ source: SEED_KEPT_ROW, attack: 0, health: 0, count: perm }] : []),
    ...(temp > 0 ? [{ source: CARD_INDEX['w3_seed']?.name ?? 'Seed', attack: 0, health: 0, count: temp }] : []),
  ];
}
/**
 * ONE "Undead Aura" row with the whole Aura (R-UNDEAD-AURA-ROW-01): the part laid over the card (`fold`: Lantern of Souls, the
 * runes) plus the part written into its Attack (`baked`: Forsaken Mage and co.). A copy made AFTER a rise carries the baked part
 * with no row of its own, so what the other rows do not explain counts, up to the run's `baked` total.
 */
function withAuraRow(inst: BoardCard, c: CardDef, rows: BoardCard['buffs'], fold: { attack: number; health: number }, baked: number): BoardCard['buffs'] {
  const own = rows?.find((b) => b.source === UNDEAD_AURA_ROW);
  if (!own && fold.attack === 0 && fold.health === 0 && baked <= 0) return rows;
  const rest = (rows ?? []).filter((b) => b !== own);
  const gildRow = rest.some((b) => b.source === 'Gild' || b.source === 'Golden Touch');
  const base = c.attack * (inst.golden && !gildRow ? 2 : 1);
  const unexplained = inst.attack - base - rest.reduce((n, b) => n + b.attack, 0);
  const kept = Math.max(own?.attack ?? 0, Math.min(baked, Math.max(0, unexplained)));
  const attack = fold.attack + kept, health = fold.health + (own?.health ?? 0);
  return attack === 0 && health === 0 ? (rest.length > 0 ? rest : undefined) : [...rest, { source: UNDEAD_AURA_ROW, attack, health, count: 1 }];
}
/** The buffs-panel label of a Hum's kept Seed stacks. */
export const SEED_KEPT_ROW = 'Drake Pup Echo';
