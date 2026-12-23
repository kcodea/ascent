import { RETURN_CUSTOMERS_PER_TURN, CLEAR_VOICES_DISTINCT, SPELL_TEMPERING_PER, kindredHandValue, grimToastFold, GEM_STAR_CAP, unityTypeCount, runeStacksOf, PACKCRAFT_STEP, REINVESTMENT_PER_SUMMON, REVELER_METER, SLAYING_KILLS, INVESTMENT_SELLS, ANCESTRAL_ROAR_STEP, recurringTickCount, duosRuneTally, SUMMIT_TURNS, type RunState, type RuneLiveState } from '@game/sim';
import { countedGoldSpentThisTurn } from '@game/sim';
import { requiemLeftThisTurn } from '@game/sim';
import { CARD_INDEX } from '@game/content';
import { SEASON1_RUNES, forkBaseId, CASCADES_DK_RUNES, COMBATATIVE_RUBIES_ATTACKS, BODY_COUNTING_DEATHS, DRAGON_RUNES_BASIC, GOLEMING_AVENGE, BROODPIT_AVENGE, SET2_BASIC_NEUTRAL, SET2_TRIBAL_RUNES, ROYAL_TREASURY_PER, SEQUENCING_DISTINCT, SET3_UNDEAD_RUNES, WIZENED_GEMS, isCardOrFork } from '@game/core';

/**
 * LIVE RUNE TALLIES (owner ask 2026-08-03: "make sure our runes/quests all have tally trackers like the
 * avenge tracker — this should always show x/10g so I know how far off I am from triggering its effect").
 *
 * A rune whose effect fires on a METER (spend 10 Gold, cast 3 spells, buy 5 cards…) is otherwise invisible:
 * the card states the threshold but nothing on screen says how close you are, so the payout reads as random.
 * This turns each of those into the same `4/10g` progress the Avenge counters already show on units.
 *
 * COMPLETED QUESTS need the same thing (owner ask 2026-08-04, "parse all quest/runes to make sure they have
 * counters where they should"). A PENDING quest already shows its objective progress on the badge, but a quest
 * whose REWARD is itself an ongoing meter — Food for Gold's "every 7 Gold", Bane's Presence's "every 3 Shouts"
 * — went silent the moment it completed, which is exactly when the meter starts mattering. See `questTally`.
 *
 * The audit that produced this list is in `tallyCoverage.test.ts`: it walks every rune and quest and asserts
 * that anything whose text promises a recurring threshold has a tally, so the next one can't ship without.
 */

/** The unit suffix each meter counts in, so `4/10g` reads as Gold and `2/3` as casts. */
const METER_SUFFIX: Record<string, string> = {
  gold: 'g',
  spellCast: '',
  anySpell: '',
  spellCastNonAle: '',
  castRuby: '',
  cardsBought: '',
  shout: '',
};

/**
 * The live `x/N` tally for a rune, or null when it has no meter to show (most runes are passive or
 * one-shot). Pure — safe to call per render.
 */
/** SEASON 1 (set 6): the badge of a rune whose rule the season changed. `undefined` = it reads like the shipped one. */
function season1RuneTally(run: RunState, runeId: string): string | null | undefined {
  switch (runeId) {
    // Trade-In: this turn's sales out of 3, then the free card it armed.
    case 's6_rune_trade_in':
      if (!run.runeTradeInSells) return null;
      return run.tradeInFree ? 'next card free' : `${Math.min(run.soldThisTurn?.length ?? 0, run.runeTradeInSells)}/${run.runeTradeInSells}`;
    // Echoed Arrival: once a turn, 1/1 when it is spent.
    case 's6_rune_echoed_arrival':
      return run.runeEchoedArrival ? `${Math.min(1, run.runeEchoedArrival.tick)}/1` : null;
    case 's6_rune_warm_up': case 's6_rune_requiem': return null; // no meter, no cap
    default: return undefined;
  }
}

export function runeTally(run: RunState, runeId: string): string | null {
  const s1 = season1RuneTally(run, runeId);
  if (s1 !== undefined) return s1;
  // A Season 1 fork carries its base's badge (a meter armed by the fork is stamped with the fork's own id, so it reads first).
  return tallyOf(run, runeId) ?? (forkBaseId(runeId) !== runeId ? tallyOf(run, forkBaseId(runeId)) : null);
}

function tallyOf(run: RunState, runeId: string): string | null {
  // DUOS-ONLY RUNES (R-DUOS-RUNES-01): the meters, per-turn and per-game allowances, live.
  const duos = duosRuneTally(run, runeId);
  if (duos) return duos;
  // RUNE OF REINVESTMENT: the badge shows what THIS rune alone has given the Shop so far, off the provenance
  // ledger (owner ask 2026-09-10). Null until it has paid once.
  if (runeId === 'rune_reinvestment') {
    const v = run.tavernBuyBonusSources?.['Reinvestment'];
    return v && (v.atk > 0 || v.hp > 0) ? `+${v.atk}/+${v.hp}` : null;
  }
  // SPELL APPETITE (Set 2, 2026-11-14) bites on EVERY spell (`per: 1`): an x/1 meter would always read 0/1, so no badge.
  if (runeId === 'rune_spell_appetite') return null;
  // Threshold runes (Gemspam, Spending, Action, …) — `sourceId` is stamped when the meter is armed.
  const t = run.runeThresholds?.find((x) => x.sourceId === runeId);
  // RUNE OF COMPOUNDING WAGES (2026-08-20) escalates, so the countdown alone under-sells it: the badge names
  // the SIZE of the next payout beside the meter. Read before the generic branch below, which would otherwise
  // answer first with the bare `x/N`.
  if (runeId === 'rune_compounding_wages' && t?.buff) {
    return `${Math.min(t.tick, t.per)}/${t.per}g · +${t.buff.attack}/+${t.buff.health}`;
  }
  if (t && t.per > 0) {
    // `oncePerTurn` runes that already paid out this turn read as full rather than as a fresh 0 — the meter
    // is banked, it just can't fire again until next turn.
    if (t.oncePerTurn && t.usedThisTurn) return `${t.per}/${t.per}${METER_SUFFIX[t.meter] ?? ''}`;
    return `${Math.min(t.tick, t.per)}/${t.per}${METER_SUFFIX[t.meter] ?? ''}`;
  }
  // RUNE OF THE SOUL FURNACE (Set 3 design pass): the Health the Undead Aura gives RIGHT NOW (the live-value rule).
  if (runeId === 'rune_soul_furnace' && run.questFlags?.runeSoulFurnace) return `+${run.soulFurnaceHp ?? 0} Health`;
  // RUNE OF THE KINDRED HAND (owner pick 2026-09-27): what the NEXT Spirit you play pays right now: +1/+1 for each
  // Spirit you will control once it lands (the board's Spirits plus that one), the live-value rule.
  if (runeId === 'rune_kindred_hand' && run.questFlags?.runeKindredHand) { const n = kindredHandValue(run, 1); return `next +${n}/+${n}`; }
  // RUNE OF THE GRIM TOAST (Set 3 design pass tranche 4): the Undead Aura your Dwarves get RIGHT NOW (the live-value rule).
  if (runeId === 'rune_grim_toast') { const g = grimToastFold(run); if (g) return `+${g.attack}/+${g.health}`; }
  // RUNE OF UNITY (tranche 5): the minion types the board controls right now, out of the active 5 (the full house is on
  // at 5/5). Plain integers, no "types" word (owner 2026-10-22: "we dont want to show 'refreshes' etc in our counter text").
  if (runeId === 'rune_unity' && run.questFlags?.runeUnity) { const u = unityTypeCount(run); return `${u.have}/${u.of}`; }
  // CASCADES, Kobold Basic runes (2026-11-29): Ruby cards cast from hand toward the next payout.
  if (runeId === 'rune_sleight_of_hand' && run.questFlags?.runeSleightOfHand) return `${run.runeSleightOfHandTick ?? 0}/${CASCADES_DK_RUNES.sleightOfHandEvery}`;
  if (runeId === 'rune_loose_change' && run.questFlags?.runeLooseChange) return `${run.runeLooseChangeTick ?? 0}/${CASCADES_DK_RUNES.looseChangeEvery}`;
  // WIZENED GEMS: Shop spells cast toward the next +1/+1 and Ruby (it carries across turns and fights).
  if (runeId === 'rune_wizened_gems' && run.questFlags?.runeWizenedGems) return `${run.runeWizenedGemsTick ?? 0}/${WIZENED_GEMS.per}`;
  // RUNE OF THE GEM STAR: the turn's Rubies that already fed the Starform, out of the cap ("the first 4 each turn").
  if (runeId === 'rune_gem_star' && run.questFlags?.runeGemStar) return `${Math.min(GEM_STAR_CAP, run.gemStarThisTurn ?? 0)}/${GEM_STAR_CAP}`;
  // RUNE OF THE OPEN GRAVE: its one charge a turn, as the War Drum shows it (1 ready, 0 spent).
  if (runeId === 'rune_open_grave' && run.questFlags?.runeOpenGrave) return run.openGraveUsedThisTurn ? '0/1' : '1/1';
  // SET 3 UNDEAD RUNES (2026-11-23). Shallow Graves: its one charge a turn (1 ready, 0 spent). Requiem: what is left of
  // its 5 a turn (the live-value rule: the cap is part of the printed text).
  if (runeId === 'rune_shallow_graves' && run.questFlags?.runeShallowGraves) return run.shallowGravesUsedThisTurn ? '0/1' : '1/1';
  if (runeId === 'rune_requiem' && run.questFlags?.runeRequiem) return `${requiemLeftThisTurn(run)}/${SET3_UNDEAD_RUNES.requiemPerTurn}`;
  // ── Set 3 Dragon runes, Basic (owner 2026-10-21): the N/X integer counter convention. ──
  // Rune of Clear Voices: distinct Whispers cast from hand this turn, toward the 3 that pay (full once paid this turn).
  if (runeId === 'rune_clear_voices' && run.questFlags?.runeClearVoices) {
    return run.clearVoicesPaid ? `${CLEAR_VOICES_DISTINCT}/${CLEAR_VOICES_DISTINCT}` : `${Math.min(CLEAR_VOICES_DISTINCT, run.clearVoicesIds?.length ?? 0)}/${CLEAR_VOICES_DISTINCT}`;
  }
  // Rune of Sequencing (Set 2 Epic, 2026-11-14): different spells in the current sequence, toward the 3 that pay.
  if (runeId === 'rune_sequencing' && run.questFlags?.runeSequencing) return `${Math.min(SEQUENCING_DISTINCT, run.runeSequence?.length ?? 0)}/${SEQUENCING_DISTINCT}`;
  // Rune of Spell Tempering: Whispers cast toward the next improve (a running meter across turns and fights).
  if (runeId === 'rune_spell_tempering' && run.questFlags?.runeSpellTempering) return `${Math.min(SPELL_TEMPERING_PER, run.runeSpellTemperingTick ?? 0)}/${SPELL_TEMPERING_PER}`;
  // Rune of the Open Treasury: its one copy a turn (1 ready, 0 spent), as the Open Grave shows it.
  if (runeId === 'rune_open_treasury' && run.questFlags?.runeOpenTreasury) return run.openTreasuryUsed ? '0/1' : '1/1';
  // Set 3 Dragon Epics B (2026-10-21): Bequeathed Secrets' one Dragon sale a turn (the Open Grave shape), and the Opened
  // Vault's armed double while it waits for the next Whisper cast from hand.
  if (runeId === 'rune_bequeathed_secrets' && run.questFlags?.runeBequeathedSecrets) return run.bequeathedUsedThisTurn ? '0/1' : '1/1';
  // Return Customers (Set 3 Dwarf Epic, 2026-10-23): Dwarves sold this turn that returned a copy, out of the 2 that do
  // (the N/X integer counter, counting up).
  if (runeId === 'rune_return_customers' && run.questFlags?.runeReturnCustomers) return `${Math.min(RETURN_CUSTOMERS_PER_TURN, run.returnCustomersThisTurn ?? 0)}/${RETURN_CUSTOMERS_PER_TURN}`;
  if (runeId === 'rune_opened_vault' && run.questFlags?.runeOpenedVault && run.openedVaultArmed) return 'next Whisper x2';
  // Rune of the Wheel: refreshes toward the aura's next +2/+2 improve (`shopAuraGrow`).
  if (runeId === 'rune_wheel' && run.shopAuraGrow?.per) {
    return `${Math.min(run.shopAuraGrow.tick, run.shopAuraGrow.per)}/${run.shopAuraGrow.per}`;
  }
  // ── Set 3 batch 2 (2026-09-16) — tranche A. `x/N` in the same language as the rest; the "improves" runes
  //    print the CURRENT bonus beside the meter (card-text live-accuracy rule).
  // Rune of the Growing Chorus: Reveler TYPES played toward the three that pay out.
  if (runeId === 'rune_growing_chorus' && run.runeGrowingChorus) {
    return `${Math.min(run.runeGrowingChorus.played.length, 3)}/3`;
  }
  // Rune of Charted Skies / the Astral Refrain: spells cast this turn (every kind — owner 2026-09-18) toward the
  // one that fires.
  if (runeId === 'rune_charted_skies' && run.runeChartedSkies) {
    return `${Math.min((run.spellIdsThisTurn ?? []).length, run.runeChartedSkies.at)}/${run.runeChartedSkies.at}`;
  }
  if (runeId === 'rune_astral_refrain' && run.runeAstralRefrain) {
    return `${Math.min((run.spellIdsThisTurn ?? []).length, run.runeAstralRefrain.at)}/${run.runeAstralRefrain.at}`;
  }
  // Rune of the Traveling Festival: NO tally. Its "+2/+2" is a flat, one-time addition to every Reveler's grant
  // (owner 2026-10-23: "this rune doesn't grow, it just gives +2 to the bonus of the revelers"), already printed
  // on the rune, so it reads like every other flat-bonus rune. The growing number is the Reveler's own, and each
  // Reveler's text prints it with the +2/+2 folded in (`spiritText`, `revelerExtra`). It used to show
  // "+X+2/+X+2" here, which read as the rune itself growing.
  // Rune of Falling Embers: what a Star Crash grants right now, beyond its printed base.
  if (runeId === 'rune_falling_embers' && run.starCrashBonus) {
    return `+${run.starCrashBonus.attack}/+${run.starCrashBonus.health}`;
  }
  // Rune of the Grand Procession (Epic) / the Festival Circuit: Revelers played / sold this turn toward the cap.
  if (runeId === 'rune_grand_procession' && run.runeProcessionPlay) {
    return `${Math.min(run.processionPlayedThisTurn ?? 0, run.runeProcessionPlay)}/${run.runeProcessionPlay}`;
  }
  // Rune of the Festival Circuit / Festival Wages: Revelers sold this turn toward the next payout — "after you sell
  // 3 Revelers" is every third sale (owner 2026-09-18), so the meter wraps once it pays.
  if (runeId === 'rune_festival_circuit' && run.runeFestivalCircuit) {
    return `${(run.revelersSoldThisTurn ?? 0) % run.runeFestivalCircuit}/${run.runeFestivalCircuit}`;
  }
  // Rune of Festival Wages: an armed free card is the whole point — say so while it is held; otherwise the meter.
  if (runeId === 'rune_festival_wages') {
    if ((run.nextCardFree ?? 0) - (run.tradeInFree ?? 0) > 0) return `next card free`;
    return `${(run.revelersSoldThisTurn ?? 0) % REVELER_METER}/${REVELER_METER}`;
  }
  // Rune of Spellslinging keeps its own Gold meter rather than joining `runeThresholds`.
  if (runeId === 'rune_spellslinging' && run.spellDripPer) {
    return `${Math.min(run.spellDripTick ?? 0, run.spellDripPer)}/${run.spellDripPer}g`;
  }
  // Owner 2026-11-23: it pays on FIXED turns (9 and 11), so the badge counts the turn toward the next payout.
  if (runeId === 'rune_summit' && run.runeSummit) {
    const next = SUMMIT_TURNS.find((w) => w >= run.wave);
    return next == null ? null : `${run.wave}/${next}`;
  }
  // Rune of the Deep (owner 2026-10-07: "Repeat every 2 turns"): turn setups since the last Tier 7 minion, of the
  // cadence. A run that bought it before the cadence existed pays every turn and shows no countdown.
  if (runeId === 'rune_deep' && run.runeDeep && (run.runeDeepEvery ?? 1) > 1) {
    return `${Math.min(run.runeDeepTick ?? 0, run.runeDeepEvery!)}/${run.runeDeepEvery}`;
  }
  // The Gift cadences (owner balance 2026-10-10): Happy Birthday every 3 turns, Merry Christmas every 2. Turn setups
  // since the last payout, of the cadence, the Deep's shape. A Christmas bought before its cadence pays every turn and
  // shows no countdown; a Birthday bought before keeps its old 2.
  if (runeId === 'rune_happy_birthday' && run.runeHappyBirthday) {
    const every = run.giftBirthdayEvery ?? 2;
    return `${Math.min(run.giftBirthdayTick ?? 0, every)}/${every}`;
  }
  if (runeId === 'rune_merry_christmas' && run.runeMerryChristmas && (run.giftChristmasEvery ?? 1) > 1) {
    return `${Math.min(run.giftChristmasTick ?? 0, run.giftChristmasEvery!)}/${run.giftChristmasEvery}`;
  }
  // ── Set 3 batch 2, tranche B (2026-09-16) ──
  // Rune of Resonant Arms: Equipment TRIGGERS banked toward the next +8/+5 (a run-wide meter).
  if (runeId === 'rune_resonant_arms' && run.runeResonantArms) {
    return `${Math.min(run.runeResonantArms.tick, run.runeResonantArms.per)}/${run.runeResonantArms.per}`;
  }
  // Rune of Spellweaving: stat-granting Shop spells fed to the Starform so far THIS turn, of the turn's allowance.
  if (runeId === 'rune_spellweaving' && run.runeSpellweaving) {
    return `${Math.min(run.spellweavingCastsThisTurn ?? 0, run.runeSpellweaving)}/${run.runeSpellweaving}`;
  }
  // Rune of Counterrotation: DIFFERENT Equipment activated this turn, toward the 3 that re-fire.
  if (runeId === 'rune_counterrotation' && run.runeCounterrotation) {
    return `${Math.min((run.counterrotationIds ?? []).length, run.runeCounterrotation)}/${run.runeCounterrotation}`;
  }
  // Rune of the Collector (balance 9/23): MINIONS bought this turn toward the 3rd that hands over a copy — every
  // third pays, so the meter wraps.
  if (runeId === 'rune_collector' && run.runeCollector) {
    return `${(run.collectorBoughtThisTurn ?? []).length % 3}/3`;
  }
  // Rune of Investment (balance 9/23): minions sold toward the 4th that improves + mints Rubies.
  if (runeId === 'rune_investment' && run.runeSellRubies) {
    return `${Math.min(run.runeSellRubiesSold ?? 0, INVESTMENT_SELLS)}/${INVESTMENT_SELLS}`;
  }
  // Rune of Ancestral Roar (balance 9/23): the Shouts triggered THIS turn and the lump they will pay every Dragon
  // at End of Turn — the card-text live-accuracy rule, on the badge (× copies held).
  if (runeId === 'rune_ancestral_roar' && run.questRecurringEndOfTurn?.includes('runeAncestralRoar')) {
    const n = run.shoutFiresThisTurn ?? 0;
    const amt = ANCESTRAL_ROAR_STEP * n * runeStacksOf(run, 'rune_ancestral_roar');
    return `${n} Shout${n === 1 ? '' : 's'} · +${amt}/+${amt}`;
  }
  // Rune of Slaying banks KILLS ACROSS COMBATS (`runeSlayingKills`) and pays every 6 — the owner's report
  // 2026-08-04. A cross-combat meter with nothing on screen is the worst case of all: the payout arrives
  // rounds after the kills that earned it, so without this it reads as pure randomness.
  if (runeId === 'rune_slaying' && run.questFlags?.runeSlaying) {
    return `${Math.min(run.runeSlayingKills ?? 0, SLAYING_KILLS)}/${SLAYING_KILLS}`;
  }
  // SET 3 RUNE BATCH 3 (owner 2026-09-25): the two RUNNING meters, carried across fights (and, for Body Counting,
  // the Shop's deaths too) — the countdown to the next payout, the card-text live-accuracy rule on the badge.
  // RUNE OF THE RETURNING PACK (owner ask 2026-12-03): its Beast count resets every combat, so outside one it reads
  // 0 of its threshold; mid-fight `runeLiveTally` answers first with the replay's `runeMeter` count.
  if (runeId === 'rune_returning_pack' && run.questFlags?.runeReturningPack) return `0/${run.questFlags.runeReturningPack}`;
  // Grave Refreshment: the same combat-local shape (Echoes toward the next free refresh), 0 outside a fight.
  if (runeId === 'rune_grave_refreshment' && run.questFlags?.runeGraveRefreshment) return `0/${run.questFlags.runeGraveRefreshment}`;
  if (runeId === 'rune_combatative_rubies' && run.questFlags?.runeCombatativeRubies) {
    return `${Math.min(run.runeCombatativeTick ?? 0, COMBATATIVE_RUBIES_ATTACKS)}/${COMBATATIVE_RUBIES_ATTACKS}`;
  }
  if (runeId === 'rune_body_counting' && run.questFlags?.runeBodyCounting) {
    return `${Math.min(run.runeBodyCountTick ?? 0, BODY_COUNTING_DEATHS)}/${BODY_COUNTING_DEATHS}`;
  }
  // RUNE OF PACKCRAFT (owner rework 2026-09-23): an escalating combat-summon grant — the pill prints what the
  // NEXT summon will get (the run-persisted level × copies held), the card-text live-accuracy rule. The base
  // step until the first fight grows it.
  if (runeId === 'rune_packcraft' && run.questFlags?.runePackcraft) {
    const lvl = run.packcraftLevel ?? PACKCRAFT_STEP;
    const copies = Math.max(1, run.flagCopies?.runePackcraft ?? 1);
    return `+${lvl.attack * copies}/+${lvl.health * copies}`;
  }
  // END-OF-TURN ACCUMULATORS (audit 2026-08-12, from the Lapidary report): "for every card you played / Gold
  // spent this turn" runes bank silently all turn — the badge shows the count they will pay out on. A plain
  // count (like Bucky's Ales), not `x/N`: there is no threshold, every unit is worth another payout.
  // RUNE OF THE BALLER (owner ask 2026-08-19): it has no threshold — every sale pays — but WHICH stat and HOW
  // MUCH both move, so the pill shows the NEXT payout rather than a count. `sales` is what has already been
  // paid, so the next sale is `sales + 1`: odd = Attack, even = Health, at `step x sale`.
  if (runeId === 'rune_baller' && run.runeBaller) {
    const next = run.runeBaller.sales + 1;
    // × copies held (duplicate stacking, owner 2026-08-27) — the pill shows what the next sale actually pays.
    return `+${run.runeBaller.step * Math.ceil(next / 3) * runeStacksOf(run, 'rune_baller')} ${next % 2 === 1 ? 'Atk' : 'Hp'}`;
  }
  // RUNE OF HELD STRENGTH (owner rework 2026-08-27): a Start-of-Combat grant read live off the hand — the
  // pill shows the CURRENT left-most held minion's stats (× copies), i.e. exactly what the ends will gain.
  if (runeId === 'rune_held_strength' && run.runeHeldStrength) {
    const held = run.hand[0];
    const hd = held ? CARD_INDEX[held.cardId] : undefined;
    if (!held || !hd || hd.spell || hd.ruby) return null; // nothing qualifying held → no grant this fight
    const reps = runeStacksOf(run, 'rune_held_strength');
    return `+${held.attack * reps}/+${held.health * reps}`;
  }
  // RUNE OF THE COFFERS (owner report 2026-10-06, R-COFFERS-EVERY-EOT-01): the max Gold it has added so far, so each
  // End of Turn's raise is visible on the badge (the live-value rule).
  if (runeId === 'rune_coffers' && run.runeCoffers) return `+${run.runeCoffersGold ?? 0} max Gold`;
  // ROYAL TREASURY (Set 2 Epic tribal runes, owner 2026-11-12): the Dwarf meter and the max Gold it has given so far.
  if (runeId === 'rune_royal_treasury' && run.questFlags?.runeRoyalTreasury) return `${run.royalTreasuryTick ?? 0}/${ROYAL_TREASURY_PER} · +${run.royalTreasuryGold ?? 0} max Gold`;
  if (runeId === 'rune_lapidary' && run.runeLapidary) {
    const n = (run.playedThisTurn ?? []).length;
    return `${n} card${n === 1 ? '' : 's'}`;
  }
  // RUNE OF ACTION, the REPEAT form (owner rework 2026-09-25): the live number of times the +2/+2 lands this End of
  // Turn, the base plus one per card played (`recurringTickCount`, the count the commit itself reads).
  if (runeId === 'rune_action' && run.questRecurringEndOfTurn?.includes('runeAction')) {
    return `×${recurringTickCount(run, 'runeAction')}`;
  }
  if (runeId === 'rune_spending' && run.questRecurringEndOfTurn?.includes('runeSpending')) {
    return `${countedGoldSpentThisTurn(run)}g`;
  }
  // Rune of Bulk Order keeps its own Gold meter on `runeScale` rather than joining `runeThresholds`.
  // RUNE OF BUCKY (owner ask 2026-08-07): the Ales cast THIS turn — i.e. what you are currently banking for
  // NEXT combat, since Bucky pays off last turn's brewing. A plain count, not `x/N`: there is no threshold,
  // every Ale is worth another +5/+5.
  if (runeId === 'rune_bucky') {
    const ales = run.alesCastThisTurn ?? 0;
    return ales > 0 ? `${ales} Ale${ales === 1 ? '' : 's'}` : null;
  }
  // RUNE OF THE CHEF (owner ask 2026-08-07): show the buff the Rally is actually going to hand out, not a
  // countdown — the rune's whole question is "how big is it this fight?". That figure is each Chef's BANKED
  // `chefGrantedLast`, summed across the board (two Chefs each pay their own Dwarf, so the total is what the
  // rune pays this combat). Nothing banked → no pill, which correctly reads as "this fight pays nothing".
  if (runeId === 'rune_chef' && run.questFlags?.runeChef) {
    const banked = run.board.reduce((n, c) => n + (isCardOrFork(c.cardId, 'dw_chef') ? (c.chefGranted ?? 0) : 0), 0);
    return banked > 0 ? `+${banked}/+${banked}` : null;
  }
  // RUNE OF BEASTIAL SWARM (owner ask 2026-08-24): show the CURRENT per-death buff, not just the Avenge (2)
  // countdown. The amount starts +2/+2 and Avenge (2) grows it permanently (`beastialSwarmLevel`, carried
  // across combats), so the number the player actually wants is "how big is each Beast death now" — the same
  // "show the size" treatment the Chef gets above. The x/2 countdown to the next improve still shows during
  // combat via `runeCombatTally`; this is the shop-phase readout of what it currently pays.
  if (runeId === 'rune_beastial_swarm' && run.questFlags?.runeBeastialSwarm) {
    const lvl = run.beastialSwarmLevel ?? 2;
    return `+${lvl}/+${lvl}`;
  }
  // Rune of the Crown: spells cast toward the one-time step. Latches at per/per once earned — the bonus is
  // permanent from then on, so a cyclic counter would lie about it turning off.
  if (runeId === 'rune_crown' && run.runeCrown) {
    return `${Math.min(run.spellsCast, run.runeCrown.per)}/${run.runeCrown.per}`;
  }
  // Rune of the Foundry: minions sold toward the next Dragon.
  if (runeId === 'rune_foundry' && run.runeFoundry) {
    return `${Math.min(run.runeFoundry.sold, run.runeFoundry.per)}/${run.runeFoundry.per}`;
  }
  // Rune of the Voicekeeper (2026-10-07): Dragons sold toward the copy (the sales banked since the last payout).
  if (runeId === 'rune_voicekeeper' && run.runeVoicekeeper) {
    return `${Math.min(run.runeVoicekeeper.sold.length, run.runeVoicekeeper.per)}/${run.runeVoicekeeper.per}`;
  }
  if (runeId === 'rune_scale' && run.runeScale?.per) {
    return `${Math.min(run.runeScale.tick ?? 0, run.runeScale.per)}/${run.runeScale.per}g`;
  }
  // ── the 2026-08-20 batch ────────────────────────────────────────────────────────────────────────────────
  // The CADENCED grants (Clockwork Promotion / the Muckbroker / Rare Goods): turns until the next body. The
  // meter lives in a LIST (several can be held), so it is matched on the rune that armed it, not by index.
  const cadence = run.runeCadenceGrants?.find((g) => g.sourceId === runeId);
  if (cadence) return `${Math.min(cadence.tick, cadence.everyTurns)}/${cadence.everyTurns}`;
  // LIVING MAGIC / PERFECT RECALL share one budget, so the badge shows COPIES LEFT rather than an x/N —
  // "1 left" is the number that decides whether your next cast pays.
  if ((runeId === 'rune_living_magic' || runeId === 'rune_perfect_recall') && run.runeSpellEcho) {
    return `${Math.max(0, run.runeSpellEcho.uses - run.runeSpellEcho.used)} left`;
  }
  // THE SEASONED LEDGER escalates: the live grant AND the countdown to the next step, per the live-text rule.
  const ledger = run.runeSeasonedLedger;
  if (runeId === 'rune_seasoned_ledger' && ledger) {
    // It improves on every play (owner 2026-11-13), so there is no countdown to print: a "0/1" would say nothing.
    if (ledger.per <= 1) return `+${ledger.attack}/+${ledger.health}`;
    return `+${ledger.attack}/+${ledger.health} · ${ledger.played % ledger.per}/${ledger.per}`;
  }
  // ECHOED ARRIVAL: Echo minions played toward the next free Echo.
  const arrival = run.runeEchoedArrival;
  if (runeId === 'rune_echoed_arrival' && arrival) {
    return `${arrival.tick % arrival.per}/${arrival.per}`;
  }
  // SHIFTING FACETS: no threshold in the shop — what the player cannot see is WHICH half the next Avenge
  // improves, which flips every turn. Even ticks are the printed Health half. (Its Avenge cadence itself is
  // covered by `runeCombatTally`, like every other Avenge rune.)
  if (runeId === 'rune_shifting_facets' && run.questFlags?.runeShiftingFacets) {
    return (run.runeShiftingFacetsTick ?? 0) % 2 === 0 ? '+1 Hp' : '+1 Atk';
  }
  // ── Set 2 rune batch, Basic neutral (owner 2026-11-12): the N/X integer counter convention. ──
  // Piggy Bank, the REPEAT form: how many times the +1/+3 lands this End of Turn (the base plus one per unspent Gold).
  if (runeId === 'rune_piggy_bank' && run.questRecurringEndOfTurn?.includes('runePiggyBank')) return `×${recurringTickCount(run, 'runePiggyBank')}`;
  // Loyal Customer: minions bought toward the free one (3/4 = the next minion is free).
  if (runeId === 'rune_loyal_customer' && run.questFlags?.runeLoyalCustomer) return `${(run.loyalCustomerBuys ?? 0) % SET2_BASIC_NEUTRAL.loyalCustomerEvery}/${SET2_BASIC_NEUTRAL.loyalCustomerEvery}`;
  // Warm-Up: the side-wide Pummel tally toward the next multiple of 150 (it carries across fights).
  if (runeId === 'rune_warm_up' && run.questFlags?.runeWarmUp) return `${(run.runeWarmUpDealt ?? 0) % SET2_BASIC_NEUTRAL.warmUp.every}/${SET2_BASIC_NEUTRAL.warmUp.every}`;
  return null;
}

/**
 * COMBAT-LOCAL rune meters (audit 2026-08-06): the ten rune-granted Avenge effects — plus Blood and Coin
 * (every 4 friendly deaths) and the Remains (every 5 summons) — metered silently. A minion's Avenge hangs
 * its counter on the unit; a rune has no body, so its counter hangs on the BADGE, fed by the replay's live
 * `CombatQuestDelta` (friendly deaths / combat summons this fight). Each mirrors its registration in
 * `simulate.ts` — the sim owns the behaviour, this only reports it.
 *
 * Deliberately absent: Rune of Counterpoint (Avenge 1 — fires on every death, a 1/1 meter is noise),
 * the Brood / Living Echoes (space-triggered, no player-facing count), Finality (a one-shot latch).
 */
const RUNE_DEATHS_PER: Record<string, number> = {
  rune_broodpit: BROODPIT_AVENGE, rune_spearline: 4, rune_appraisal: 3, rune_last_call: 4, rune_cinder_ledger: 3, // Last Call: Avenge (4) — owner 2026-08-11
  rune_hunting_bell: 3, rune_gemstorm: 2, rune_procession: 4, rune_soul_taxes: 4,
  rune_blood_and_coin: 4, rune_engraving: 3, // Blood and Coin: Avenge (4) — balance 9/23 (owner 2026-08-11 had 5); Engraving: Avenge (3)
  rune_carrion_coin: 3, // Carrion Coin: Avenge (3) — balance 9/23 (was 4) — a random Shop spell per proc
  rune_beastial_swarm: 2, // Beastial Swarm: Avenge (2) — raises the per-death buff amount
  // 2026-08-20 batch — both Avenge (3), both improving Rubies.
  rune_shifting_facets: 3, rune_deepening_vein: 3,
  rune_soul_toll: 4, // Set 3 design pass (2026-09-27): Avenge (4) raises the Undead Aura
  rune_final_utterance: DRAGON_RUNES_BASIC.finalUtteranceAvenge, // Set 3 Dragon runes (2026-10-21): Avenge (4), a Whisper and a Shop Spell
  rune_goleming: GOLEMING_AVENGE, // Set 3 Kobold runes (2026-10-22): Avenge (5), a Gemheart Golem with 6 Rubies cast on it
  rune_undying_legion: SET3_UNDEAD_RUNES.undyingLegionAvenge, // Set 3 Undead runes (2026-11-23): Avenge (5), a random Undead summoned from hand
};
const RUNE_SUMMONS_PER: Record<string, number> = { rune_remains: 5 };

/** The live `x/N` combat tally for a rune, or null. `deaths` / `summons` come from the replay's per-beat
 *  quest delta, so the badge ticks in lockstep with the unit Avenge counters. Cyclic 1..N, like theirs. */
/**
 * A meter read off a rune's LIVE state (`RuneLiveState`: the run, a captured board, either advanced by the replay), so
 * it ticks mid-fight on every surface and on an opponent's rail too. Null when the rune keeps no such meter.
 */
export function runeLiveTally(runeId: string, live: RuneLiveState | null | undefined): string | null {
  // Rune of Sequencing: the sequence's length out of 3, the moment each combat cast moves it (R-REALTIME-01).
  if (runeId === 'rune_sequencing' && live?.sequence) return `${Math.min(SEQUENCING_DISTINCT, live.sequence.length)}/${SEQUENCING_DISTINCT}`;
  // Wizened Gems: the same x/3, the moment each combat Shop spell moves it.
  if (runeId === 'rune_wizened_gems' && live?.wizenedGems != null) return `${live.wizenedGems}/${WIZENED_GEMS.per}`;
  // Rune of the Returning Pack (owner ask 2026-12-03): Beasts summoned this fight toward the next payout. 0/5 in the Shop
  // (it resets each combat); mid-fight it ticks per Beast summon and drops to 0 on the beat it pays.
  if (runeId === 'rune_returning_pack' && live?.returningPack) return `${live.returningPack.count}/${live.returningPack.per}`;
  // Grave Refreshment (2026-12-03): friendly Echoes this fight toward the next free refresh, the same way.
  if (runeId === 'rune_grave_refreshment' && live?.graveRefreshment) return `${live.graveRefreshment.count}/${live.graveRefreshment.per}`;
  return null;
}

export function runeCombatTally(runeId: string, deaths: number, summons: number, reinvestCopies = 1, fires = 0, run?: RunState): string | null {
  // SEASON 1 (set 6): Bulwark Line's Wards given out of the fight's 3; Requiem and Grave Tithe have no cap any more. Every
  // other fork counts like its base.
  if (runeId === 's6_rune_bulwark_line') return `${Math.min(fires, SEASON1_RUNES.bulwarkLinePerTurn)}/${SEASON1_RUNES.bulwarkLinePerTurn}`;
  if (runeId === 's6_rune_requiem' || runeId === 's6_rune_grave_tithe') return null;
  runeId = forkBaseId(runeId);
  // REQUIEM (Set 3 Undead rune, 2026-11-23): what is left of its 5 a turn, live: the Shop's leftover budget less this
  // fight's fires (each fire is one paid Aura rise).
  if (runeId === 'rune_requiem' && run?.questFlags?.runeRequiem) return `${Math.max(0, requiemLeftThisTurn(run) - fires)}/${SET3_UNDEAD_RUNES.requiemPerTurn}`;
  // GRAVE TITHE: its once-per-combat payout, spent (1/1) once the fight's 3rd Rise paid it.
  if (runeId === 'rune_grave_tithe') return `${Math.min(fires, 1)}/1`;
  // TROPHY HUNTER (Set 2 rune batch, 2026-11-13): "(3 per combat.)" Its paid kills this fight out of the 3 (the replay's
  // own trigger count for the badge, `fires`), so the cap is visible as it fills.
  if (runeId === 'rune_trophy_hunter') return `${Math.min(fires, SET2_TRIBAL_RUNES.trophyHunterPerCombat)}/${SET2_TRIBAL_RUNES.trophyHunterPerCombat}`;
  // RUNE OF REINVESTMENT: not a countdown — the Shop buff this fight has EARNED so far (+3/+4 per friendly summon
  // per copy held, `REINVESTMENT_PER_SUMMON` — the same constant settle pays), ticking with the replay's summon
  // delta (owner ask 2026-09-10; amounts owner balance 2026-09-23).
  if (runeId === 'rune_reinvestment') {
    const a = REINVESTMENT_PER_SUMMON.attack * reinvestCopies * summons;
    const h = REINVESTMENT_PER_SUMMON.health * reinvestCopies * summons;
    return summons > 0 ? `+${a}/+${h}` : null;
  }
  const cyc = (v: number, per: number): string => `${v <= 0 ? 0 : ((v - 1) % per) + 1}/${per}`;
  const dp = RUNE_DEATHS_PER[runeId];
  if (dp) return cyc(deaths, dp);
  const sp = RUNE_SUMMONS_PER[runeId];
  if (sp) return cyc(summons, sp);
  return null;
}

/**
 * The live `x/N` tally for a COMPLETED quest whose reward is a recurring meter, or null when it has none.
 *
 * Only completed quests: a pending quest shows its OBJECTIVE progress instead (`questProgressText` on the
 * badge), and showing both would be two different numbers in the same slot.
 */
export function questTally(run: RunState, questId: string): string | null {
  switch (questId) {
    // Den Marker — every `per` Beasts played, the grant climbs.
    case 'q_den_marker':
      return run.denMarker?.per
        ? `${Math.min(run.denMarker.count ?? 0, run.denMarker.per)}/${run.denMarker.per}`
        : null;
    // Food for Gold — every `per` Gold spent adds a Fodder.
    case 'q_food_for_gold':
      return run.foodForGold?.per
        ? `${Math.min(run.foodForGoldTick ?? 0, run.foodForGold.per)}/${run.foodForGold.per}g`
        : null;
    // Bane's Presence — every `per` Shouts triggered, the Shop grows.
    case 'q_banes_presence':
      return run.shopBuffPerShouts?.per
        ? `${Math.min(run.shopBuffPerShouts.tick, run.shopBuffPerShouts.per)}/${run.shopBuffPerShouts.per}`
        : null;
    // Endless Inventory — the refresh buff improves every `per` refreshes.
    case 'q_endless_inventory':
      return run.shopBuffOnRefresh?.per
        ? `${Math.min(run.shopBuffOnRefresh.tick, run.shopBuffOnRefresh.per)}/${run.shopBuffOnRefresh.per}`
        : null;
    // Golden Ledger — every `per` Gold spent buffs the tribe.
    case 'q_golden_ledger':
      return run.questGoldTribeBuff?.per
        ? `${Math.min(run.questGoldTribeBuff.tick, run.questGoldTribeBuff.per)}/${run.questGoldTribeBuff.per}g`
        : null;
    // Pack Mentality — the aura improves every `per` of its trigger event. Its meter lives in a LIST (a run can
    // hold several scaling auras), so it is matched on the tribe the quest granted rather than by index.
    case 'q_pack_mentality': {
      const aura = run.questScalingAuras?.find((a) => a.tribe === 'beast');
      return aura?.per ? `${Math.min(aura.progress, aura.per)}/${aura.per}` : null;
    }
    default:
      return null;
  }
}
