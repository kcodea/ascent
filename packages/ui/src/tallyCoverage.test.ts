import { describe, it, expect } from 'vitest';
import { EPIC_RUNES, QUEST_DEFS, RUNES, season1ForkBase } from '@game/content';
import { createRun, reduce, type RunState } from '@game/sim';
import { questRewardText } from './questText';
import { questTally, runeTally, runeCombatTally } from './runeTally';

/**
 * EVERY RECURRING THRESHOLD SHOWS ITS PROGRESS.
 *
 * A rune or quest that pays out "every N Gold / 3 Shouts / 6 kills" is invisible without a counter: the card
 * states the rule, nothing on screen says how close you are, and the payout reads as random. Rune of Slaying
 * was the reported case (owner 2026-08-04) — it banks kills ACROSS combats, so its payout arrives rounds after
 * the kills that earned it.
 *
 * These tests re-derive the question rather than pinning today's answer: they walk all 130 runes and 103
 * quests, decide from the TEXT whether a threshold is promised, and demand a tally for each. A new card gets
 * caught here instead of shipping silent.
 *
 * Two traps this file is shaped around, both of which bit during the audit:
 *
 *  1. **Quest defs have no `rewardText` field.** The reward text is GENERATED from the reward object by
 *     `questRewardText`. A sweep that read `q.rewardText` found nothing and reported a clean bill of health —
 *     the instrument lying, not an all-clear. So this reads the generated text, the same string the player sees.
 *  2. **Generated text isn't markdown-bolded.** Matching `**N**` works on rune text and silently misses every
 *     quest. The pattern below matches a bare number too.
 */

/** A recurring payout gated on a COUNT — "every 5 Gold", "when you kill 6 enemies", "after you trigger 3 Shouts". */
const THRESHOLD = /(?:Every|every|When you|Whenever you|After you|After every|improving every|improve by[^.]*every)[^.]{0,45}?\*{0,2}\d+/;

/**
 * Text that LOOKS like a threshold but isn't a meter, with the reason. Each is a magnitude or a per-event
 * effect that fires every time — there is no "progress toward" anything to show.
 */
const NOT_A_METER: Record<string, string> = {
  rune_mama_drake: 'pays on EVERY Shop spell cast; the 4 is the Health, not a count-up (owner batch 2026-12-10)',
  rune_bone_pile: 'a Start of Combat COUNT (a Skeleton per 2 Undead, read once when it fires); nothing accrues toward a threshold (Set 3 Undead runes, 2026-11-23)',
  rune_bounty_board: 'pays on EVERY completed minion Quest and every Evolve; the 3 is the Gold, not a count-up (each Quest minion prints its own counter)',
  rune_drunk_shopkeeper: 'pays on EVERY Ale cast; the 2/2 is the step, and the running total is printed in its live text ("(Now +X/+X.)")',
  rune_spell_appetite: 'bites on EVERY spell cast (a per: 1 meter); nothing to count toward, so runeTally returns null',
  rune_end_of_quarter: 'the 30% is a per-card chance and the 1 a price cut; nothing counts up (each card shows its own green price)',
  rune_rubywire: 'the 2 is how many Kobolds each Shop spell gives a Ruby to; it pays on EVERY cast, nothing to count toward',
  rune_roseys_garden: 'fires on EVERY Ruby cast; the digits are the +4/+5 grant, not a count-up (Set 3 Kobold runes, 2026-10-22)',
  rune_motherlode: 'the 2 is how many minions a Ruby copies onto, not a count-up',
  rune_finality: 'the 3 is how many Imps arrive; the trigger is "your last minion dies"',
  rune_ashen_payroll: 'combat-local — the Imps-summoned count ticks during the replay, not across turns',
  rune_blood_and_coin: 'combat-local — covered by runeCombatTally (the badge ticks during the replay)',
  rune_remains: 'combat-local — covered by runeCombatTally',
  q_umbral_energy: 'a multiplier ("+2/+2 for every Shop spell cast"), not a threshold',
  q_blueprint_cache: 'a multiplier ("for every Attachment they have"), not a threshold',
  q_the_old_hunt: 'fires on every Beast attack — no threshold to be part-way toward',
  q_feeding_line: 'fires on every Beast Slaughter',
  q_motherlode: 'the 2 is how many Kobolds a Ruby copies onto',
  rune_glider: 'fires on EVERY card played; the digits are the +4/+4 grant, not a count-up',
  rune_lorekeeping: 'fires on EVERY targeted cast; the digits are the +3/+3 grant, not a count-up (balance 9/23)',
  rune_runic_hoard: 'fires on EVERY spell cast; the 3 is how many Dragons take the +2/+3, not a count-up (balance 9/23)',
  rune_drake_skull: 'fires on EVERY Shout; the digits are the +6/+6 grant, not a count-up (balance 9/23)',
  rune_baller: 'fires on EVERY sell — it ESCALATES rather than filling a threshold, so there is nothing to be part-way toward',
  rune_scales: 'fires on EVERY Shop spell; the digits are the +2/+2 grant',
  rune_profit_sharing: 'fires on EVERY Gold gain; the digits are the +3/+3 grant',
  rune_sellers_market: 'fires on EVERY sell; the digits are the +4/+3 grant, not a count-up',
  rune_vault: 'a one-shot latch (reach Tier 5) — the shop-tier gem IS the meter',
  rune_flagship: 'fires on EVERY Shop spell; the digits are the +2/+2 grant',
  rune_brew: 'fires on EVERY Gold spend; the digits are the +4/+3 grant',
  rune_golden_splinter: 'a one-shot latch (reach 15 Gold) — the Gold counter IS the meter',
  rune_enchantment: 'fires on EVERY combat Shop-spell cast; the digits are the +6/+8 grant (balance 9/23)',
  // ── the 2026-08-20 batch ──
  rune_heavy_payroll: 'fires on EVERY Dwarf gained; the digits are the +12/+12 grant, not a count-up',
  rune_deep_currents: 'fires on EVERY Spirit played; the digits are the 2-target +2/+2 grant, not a count-up',
  rune_spell_fed_scales: 'fires on EVERY Shop Spell cast; the digits are the +6/+7 grant, not a count-up (2026-10-21)',
  // ── Set 2 batch, Basic neutral (2026-11-12) ──
  rune_hazard_pay: 'fires on EVERY lost combat; the digits are the 4 Gold grant, not a count-up',
  rune_golden_handshake: 'fires on EVERY Gild; the digits are the +2/+2 grant, not a count-up',
  rune_late_bloomer: 'fires on EVERY Shop upgrade; the digits are the 2 Gold and +3/+3 grant, not a count-up',
  rune_top_shelf: 'the 1 is how many offers each Refresh gets from the Tier above; it pays on EVERY Refresh, nothing to count toward (Set 2 Epic, 2026-11-13)',
};

/** A run with every meter armed, so `questTally` has something to report for each quest under test. */
const armedRun = (): RunState => ({
  runeTradeInSells: 3, // Season 1 Trade-In: this turn's sales toward the free card
  denMarker: { attack: 2, health: 2, step: 2, per: 3, count: 1 },
  foodForGold: { per: 7, attack: 1, health: 1 },
  foodForGoldTick: 4,
  shopBuffPerShouts: { per: 3, attack: 1, health: 1, tick: 2 },
  runeCrown: { per: 6, attack: 4, health: 4 }, // Rune of the Crown — spells cast toward its one-time step
  runeFoundry: { per: 5, sold: 2 },            // Rune of the Foundry — minions sold toward the next Dragon
  runeVoicekeeper: { per: 3, tribe: 'dragon', sold: ['d2_embermouth'] }, // Rune of the Voicekeeper — Dragons sold toward the copy (2026-10-07)
  shopBuffOnRefresh: { attack: 5, health: 5, step: 1, per: 2, grown: 0, tick: 1 },
  shopAuraGrow: { step: 2, per: 4, tick: 1, grown: 0 }, // Rune of the Wheel — refreshes toward the next improve
  questGoldTribeBuff: { tribe: 'dwarf', per: 5, attack: 3, health: 3, tick: 3 },
  questScalingAuras: [{ tribe: 'beast', per: 5, event: 'summon', stepAttack: 4, stepHealth: 4, progress: 2 }],
  runeSlayingKills: 4,
  questFlags: { runeSlaying: true, runePackcraft: true, runeClearVoices: true, runeSpellTempering: true, runeLoyalCustomer: true, runeRoyalTreasury: true, runeSequencing: true, runeWizenedGems: true, runeSleightOfHand: true, runeLooseChange: true /* Cascades Kobold runes: n/3 and n/4 */, runeReturningPack: 5 /* 0/5 outside combat (owner 2026-12-03) */, runeGraveRefreshment: 2 /* 0/2 outside combat */ }, // + Sequencing's n/3 (Set 2 Epic, 2026-11-14) // + Loyal Customer's N/4 (Set 2 batch 2026-11-12) // Packcraft prints its live per-summon grant (owner rework 2026-09-23); the two Set 3 Dragon meters (2026-10-21)
  clearVoicesIds: ['w4_tome'],
  runeSpellTemperingTick: 2,
  runeScale: { count: 3, attack: 3, health: 3, per: 5, tick: 2 },
  // Spellslinging and Summit keep their own meters outside `runeThresholds`; unarmed, they correctly report
  // nothing, so the sweep needs them armed or it reads their silence as a missing counter.
  spellDripPer: 5,
  spellDripTick: 3,
  runeSummitTick: 1,
  runeDeep: 7, runeDeepEvery: 2, runeDeepTick: 1, // Rune of the Deep (2026-10-07): every 2 turns, one setup in
  // The Gift cadences (owner balance 2026-10-10): both now print a live turn countdown.
  runeHappyBirthday: true, giftBirthdayEvery: 3, giftBirthdayTick: 1,
  runeMerryChristmas: true, giftChristmasEvery: 2, giftChristmasTick: 1,
  runeCollector: true,
  collectorBoughtThisTurn: [],
  runeSellRubies: 2, // Rune of Investment (balance 9/23): sells toward the 4th
  runeSellRubiesSold: 1,
  questRecurringEndOfTurn: ['runeAncestralRoar'], // Rune of Ancestral Roar (balance 9/23): the turn's Shout count + lump
  shoutFiresThisTurn: 2,
  // The 2026-08-20 batch keeps three meters outside `runeThresholds` too — the cadenced grants (a per-rune
  // turn countdown), the Seasoned Ledger's escalating grant and Echoed Arrival's Echo count.
  runeCadenceGrants: [
    { cardId: 'n2_clockwork', everyTurns: 2, tick: 1, sourceId: 'rune_clockwork_promotion' },
    { cardId: 'n2_muckslinger', everyTurns: 2, tick: 1, sourceId: 'rune_muckbroker' },
    { cardId: 'n2_salesman', everyTurns: 2, tick: 1, sourceId: 'rune_rare_goods' },
    { cardId: 'lanternofsouls', everyTurns: 2, tick: 1, sourceId: 'rune_lantern_keeper' }, // Set 3 design pass (2026-09-27)
    { cardId: 'crescendo', everyTurns: 2, tick: 1, sourceId: 'rune_overture' }, // Set 3 design pass tranche 3
    { cardId: 'k_veinbreaker', everyTurns: 2, tick: 1, sourceId: 'rune_unbroken_vein' }, // cadenced by the owner balance 2026-11-06
  ],
  runeSeasonedLedger: { attack: 1, health: 1, per: 5, played: 2 },
  runeEchoedArrival: { per: 5, tick: 2 },
  // Set 3 batch 2 (2026-09-16): the two Shop-spell counters share one per-turn list.
  runeChartedSkies: { at: 3 },
  runeAstralRefrain: { at: 3 },
  spellIdsThisTurn: ['growth'], // every spell kind since 2026-09-18
  revelersSoldThisTurn: 1, // Festival Wages / the Festival Circuit's shared "after you sell 3 Revelers" meter (2026-09-18)
  runeFestivalCircuit: 3,
  runeThresholds: [],
} as unknown as RunState);

/** The Duos-only runes (R-DUOS-RUNES-01) keep their engines on the run's Duos record: arm every one. */
const duosArmed = (run: RunState): RunState => ({
  ...run,
  duos: {
    outbox: [], received: [], refused: [],
    runes: {
      spellTheory: 1, synergyLeft: 3, salesman: 2, catchOwn: 3, handMeDowns: 1, handMeDownsCap: 2,
      meters: [
        { sourceId: 'rune_shoutful_bounty', meter: 'shout', per: 2, tick: 0, cap: 3, paid: 0 },
        { sourceId: 'rune_echoing_results', meter: 'echo', per: 3, tick: 0, cap: 2, paid: 0 },
      ],
    },
  },
});

describe('runes with a threshold show a tally', () => {
  const all = [...RUNES, ...EPIC_RUNES];

  it('the sweep actually sees the runes (guards against an empty instrument)', () => {
    expect(all.length).toBeGreaterThan(100);
    expect(all.filter((r) => THRESHOLD.test(r.text)).length).toBeGreaterThan(10);
  });

  it('no threshold rune is left without a counter', () => {
    const run = armedRun();
    const missing: string[] = [];
    for (const r of all) {
      if (!THRESHOLD.test(r.text) || NOT_A_METER[r.id] || NOT_A_METER[season1ForkBase(r.id)]) continue; // a Season 1 fork keeps its base's reason
      // A `runeThreshold` reward is metered generically off `runeThresholds`; the rest need a branch.
      if (r.reward.kind === 'runeThreshold') continue;
      // A Season 1 fork (`s6_<base>`) meters through its base's branch; the armed fixture above arms the base ids.
      if (!runeTally(r.duos ? duosArmed(run) : run, r.id) && !runeTally(r.duos ? duosArmed(run) : run, season1ForkBase(r.id))) missing.push(`${r.id} — "${r.text.slice(0, 60)}"`);
    }
    expect(missing, 'add a branch to runeTally (or an entry to NOT_A_METER with the reason)').toEqual([]);
  });

  it('Rune of Slaying specifically — the reported case', () => {
    expect(runeTally(armedRun(), 'rune_slaying')).toBe('4/5'); // threshold 5 since the owner balance 2026-09-23
  });

  it('Unbroken Vein: the REAL purchase arms the cadence, so the badge counts down to the card it pays', () => {
    // Bought through the Runeforge, not hand-armed: `multi` re-enters the reward with `def.id` intact, so the entry
    // carries the `sourceId` that `runeTally` matches on.
    let s = reduce({ ...createRun(3, 'runesmith', 'ascent', undefined, 'set2'), wave: 7, tier: 6, phase: 'recruit', embers: 40, hand: [], runeforgeOffer: ['rune_unbroken_vein'] } as RunState,
      { type: 'buyRune', index: 0 }) as RunState;
    const cutters = (): number => [...s.hand, ...s.board].filter((c) => c.cardId === 'k_veinbreaker').length;
    const turn = (): void => { s = reduce(reduce(s, { type: 'faceOmen' }) as RunState, { type: 'resolveCombat' }) as RunState; };
    expect(cutters(), 'the first Cave Cutter lands on purchase').toBe(1);
    expect(runeTally(s, 'rune_unbroken_vein')).toBe('0/2');
    turn();
    expect(runeTally(s, 'rune_unbroken_vein')).toBe('1/2');
    expect(cutters(), 'turn 1 is the countdown').toBe(1);
    turn();
    expect(runeTally(s, 'rune_unbroken_vein')).toBe('0/2');
    expect(cutters(), 'turn 2 pays').toBe(2);
  });

  it('Rune of Bulk Order counts Gold', () => {
    expect(runeTally(armedRun(), 'rune_scale')).toBe('2/5g');
  });

  it('a passive rune shows nothing rather than a meaningless 0/0', () => {
    expect(runeTally(armedRun(), 'rune_fury')).toBeNull();
  });
});

describe('completed quests whose REWARD is a threshold show a tally', () => {
  const rewardTextOf = (q: (typeof QUEST_DEFS)[number]) =>
    questRewardText(q.reward, { completed: true, shoutCharges: 0, repeatTurns: 0 });

  it('the sweep reads GENERATED reward text, not a field that does not exist', () => {
    // The bug this guards: `q.rewardText` is undefined on every quest, so a sweep reading it reports zero
    // findings and looks like a pass.
    expect(QUEST_DEFS.length).toBeGreaterThan(50);
    expect(rewardTextOf(QUEST_DEFS[0]!).length, 'reward text must be non-empty for the sweep to mean anything')
      .toBeGreaterThan(0);
    expect(QUEST_DEFS.filter((q) => THRESHOLD.test(rewardTextOf(q))).length).toBeGreaterThan(3);
  });

  it('no threshold quest is left without a counter', () => {
    const run = armedRun();
    const missing: string[] = [];
    for (const q of QUEST_DEFS) {
      if (!THRESHOLD.test(rewardTextOf(q)) || NOT_A_METER[q.id]) continue;
      if (!questTally(run, q.id)) missing.push(`${q.id} — "${rewardTextOf(q).slice(0, 60)}"`);
    }
    expect(missing, 'add a case to questTally (or an entry to NOT_A_METER with the reason)').toEqual([]);
  });

  it('each metered quest reports its own progress', () => {
    const run = armedRun();
    expect(questTally(run, 'q_food_for_gold')).toBe('4/7g');
    expect(questTally(run, 'q_banes_presence')).toBe('2/3');
    expect(questTally(run, 'q_golden_ledger')).toBe('3/5g');
    expect(questTally(run, 'q_den_marker')).toBe('1/3');
    expect(questTally(run, 'q_endless_inventory')).toBe('1/2');
    expect(questTally(run, 'q_pack_mentality')).toBe('2/5');
  });

  it('an unarmed meter shows nothing — a quest you have not completed has no tally', () => {
    const bare = { } as RunState;
    for (const id of ['q_food_for_gold', 'q_banes_presence', 'q_golden_ledger', 'q_den_marker',
      'q_endless_inventory', 'q_pack_mentality']) {
      expect(questTally(bare, id), `${id} invented a tally from an empty run`).toBeNull();
    }
  });

  it('a plain grant quest has no tally', () => {
    expect(questTally(armedRun(), 'q_forest_grove')).toBeNull();
  });
});

describe('rune AVENGE / combat-local meters have a combat tally (audit 2026-08-06)', () => {
  // The original THRESHOLD regex cannot see "**Avenge (3):**", which is how ten rune meters shipped with no
  // counter at all. This sweep closes the class: every rune whose text carries an Avenge cadence (or a
  // per-combat death/summon threshold) must either report through runeCombatTally or carry a documented
  // exemption below.
  const COMBAT_EXEMPT: Record<string, string> = {
    rune_counterpoint: 'Avenge (1) — fires on every death; a 1/1 meter is noise',
    rune_first_claws: 'Start of Combat, not a meter',
    rune_forthcoming: 'Start of Combat, not a meter',
  };
  it('every Avenge rune reports a live x/N during combat', () => {
    const avenge = [...RUNES, ...EPIC_RUNES].filter((r) => /Avenge \(\d+\)/.test(r.text));
    expect(avenge.length, 'the sweep must actually see the Avenge runes').toBeGreaterThanOrEqual(9);
    const missing = avenge
      .filter((r) => !COMBAT_EXEMPT[r.id])
      .filter((r) => runeCombatTally(r.id, 1, 1) === null)
      .map((r) => r.id);
    expect(missing, 'add the rune to RUNE_DEATHS_PER (or COMBAT_EXEMPT with the reason)').toEqual([]);
  });
  it('the tally mirrors the printed Avenge number', () => {
    for (const r of [...RUNES, ...EPIC_RUNES]) {
      const m = /Avenge \((\d+)\)/.exec(r.text);
      if (!m || COMBAT_EXEMPT[r.id]) continue;
      const per = Number(m[1]);
      expect(runeCombatTally(r.id, per, 0), `${r.id} full meter`).toBe(`${per}/${per}`);
    }
  });
});

describe('Rune of Reinvestment shows its own contribution (owner ask 2026-09-10)', () => {
  it('in combat: the buff earned so far this fight, per summon per copy held', () => {
    // +3/+4 per summon per copy since the owner balance 2026-09-23 (was +1/+1).
    expect(runeCombatTally('rune_reinvestment', 0, 0, 1)).toBeNull();
    expect(runeCombatTally('rune_reinvestment', 0, 3, 1)).toBe('+9/+12');
    expect(runeCombatTally('rune_reinvestment', 2, 3, 2), 'two copies pay double per summon').toBe('+18/+24');
  });
  it('in the shop: what the rune alone has given, off the provenance ledger', () => {
    const run = { tavernBuyBonusSources: { 'Reinvestment': { atk: 4, hp: 4 }, 'Staff of Guel': { atk: 2, hp: 2 } } } as unknown as RunState;
    expect(runeTally(run, 'rune_reinvestment')).toBe('+4/+4');
    expect(runeTally({} as unknown as RunState, 'rune_reinvestment'), 'nothing paid yet → no counter').toBeNull();
  });
});

describe('per-turn ACCUMULATOR runes show a live count (audit 2026-08-12)', () => {
  // The THRESHOLD regex above needs a NUMBER in the text, so "for every card you played this turn" — a meter
  // with no printed threshold — sailed past it, and Rune of the Lapidary shipped with no counter at all (the
  // owner's report). This sweep closes that class: every rune whose text banks "for every / for each / per …
  // this turn" must report a live count through runeTally, or carry a documented exemption.
  const ACCUMULATOR = /(?:for (?:every|each)|per)[^.]{0,45}this turn/i;
  const ACC_EXEMPT: Record<string, string> = {};
  it('every per-turn accumulator rune reports a live count', () => {
    // A run mid-turn with every accumulator armed and non-zero, so a wired tally must return non-null.
    const run = {
      shoutFiresThisTurn: 2, // Rune of Ancestral Roar (balance 9/23) — armed in the list below
      runeLapidary: true,
      questRecurringEndOfTurn: ['runeAction', 'runeSpending', 'runeAncestralRoar'],
      playedThisTurn: ['a', 'b'],
      goldSpentThisTurn: 3,
    } as unknown as RunState;
    const acc = [...RUNES, ...EPIC_RUNES].filter((r) => ACCUMULATOR.test(r.text));
    expect(acc.length, 'the sweep must actually see the accumulator runes').toBeGreaterThanOrEqual(3);
    const missing = acc
      .filter((r) => !ACC_EXEMPT[r.id])
      .filter((r) => runeTally(run, r.id) === null)
      .map((r) => r.id);
    expect(missing, 'add the rune to runeTally (or ACC_EXEMPT with the reason)').toEqual([]);
  });
  it('the counts read the right meters', () => {
    const run = {
      runeLapidary: true,
      questRecurringEndOfTurn: ['runeAction', 'runeSpending'],
      playedThisTurn: ['a', 'b', 'c'],
      goldSpentThisTurn: 7,
    } as unknown as RunState;
    expect(runeTally(run, 'rune_lapidary')).toBe('3 cards');
    expect(runeTally(run, 'rune_action')).toBe('×4'); // the REPEAT form (owner 2026-09-25): the base + one per card played
    expect(runeTally(run, 'rune_spending')).toBe('7g');
    // Un-armed → no badge (the rune isn't held).
    expect(runeTally({ playedThisTurn: ['a'] } as unknown as RunState, 'rune_lapidary')).toBeNull();
  });
});
