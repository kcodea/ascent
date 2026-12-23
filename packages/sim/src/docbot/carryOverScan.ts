/**
 * DOC BOT — the RUN-STATE CARRY-OVER scan (recruit→combat bridge), shared with `carryOver.test.ts`.
 *
 * The bug class (owner report 2026-08-26): Rune of the War Drum's charge lived ONLY on RunState
 * (`runeWarDrum` + the per-turn latch `runeWarDrumUsedThisTurn`) and was consumed ONLY by the recruit-side
 * Shout counter — an UNSPENT charge simply evaporated at combat, even though the owner's ruling is "if it is
 * not used in shop, then the first shout triggered in combat should work". Warm Embers' legacy
 * `shoutDoubleCharges` had the identical shape. Nothing could catch the class, because no instrument asked
 * the question: DOES THIS PER-TURN FIELD'S UNSPENT VALUE REACH THE COMBAT THAT ENDS THE TURN?
 *
 * The lane asks it mechanically, with a DERIVED subject list — never hand-curated:
 *   · The reducer's turn-rollover reset block is fenced by `PER-TURN-RESET BEGIN/END` marker comments; the
 *     test reads reducer.ts at run time and regexes every `s.<field> = …` clear between the markers, so ANY
 *     new per-turn field is auto-swept the day it lands. (`EXTRA_CARRY_SUBJECTS` below adds the known carry
 *     channels that are charge POOLS rather than per-turn clears — shoutDoubleCharges — which the marker
 *     block can never contain.)
 *   · For each field: resolve the SAME combat through the real reducer (`faceOmen`, which builds the combat
 *     side via `questCombatMods` — the actual bridge) with the field armed to a sentinel and unarmed, same
 *     seed, and diff the full serialized `lastCombat`. `oddsInput` is stripped first: it echoes the BUILT
 *     side state (questMods included), so comparing it would mark a threaded-but-UNCONSUMED field as
 *     differing and make the scan vacuous.
 *   · Identical output ⇒ the field needs an entry in `CARRY_OVER_EXCUSED` (a verifiable reason it has no
 *     combat meaning) or it counts as needs-triage. An excused field that now DOES differ is a stale excuse
 *     and fails. The needs-triage backlog is ratcheted in the test.
 *
 * The fixture stages a combat-TRIGGERED Shout on purpose: Rune of the Herald (`runeHerald`) fires every
 * friendly Echo at Start of Combat, Ryme's Echo re-fires its neighbour's Battlecry, and Pennycat (`alley`)
 * is that neighbour — so a Shout reliably fires inside `simulate()` and the War Drum carry has a consumer.
 * The base fixture also arms `runeWarDrum: 2`, so arming the LATCH (`runeWarDrumUsedThisTurn = true`)
 * visibly REMOVES the carry — the scan's own proof that the bridge exists.
 *
 * Residual, documented: per-INSTANCE per-turn clears inside the block (`c.spellsOnThisTurn`, rune-threshold
 * `t.usedThisTurn`, …) are not swept — the regex only matches top-level `s.<field>` assignments. They are a
 * different shape (per-card state rides the board snapshot into combat already).
 */
import { CARD_INDEX } from '@game/content';
import type { BoardCard, RunState } from './../state';
import { createRun } from './../state';
import { reduce } from './../reducer';

/** Carry channels that are charge POOLS (never cleared at rollover, so never inside the marker block) but
 *  belong to the same owner-ruled class: their unspent value must reach combat. */
export const EXTRA_CARRY_SUBJECTS: readonly string[] = ['shoutDoubleCharges'];

/** Parse the per-turn reset field names out of reducer.ts source (the test reads the file and passes the
 *  region text in, keeping this module fs-free like combatModScan). Matches top-level `s.<field> = …`
 *  assignments only — a nested `s.foo.bar = …` is per-instance state and out of scope. */
export function parseResetFields(regionSrc: string): string[] {
  const names = new Set<string>();
  for (const m of regionSrc.matchAll(/\bs\.([A-Za-z0-9_]+)\s*=[^=]/g)) names.add(m[1]!);
  return [...names];
}

/** Slice the fenced rollover block out of the reducer source; throws loudly if a marker went missing so a
 *  refactor can never silently blind the scan. */
export function resetRegion(reducerSrc: string): string {
  const begin = reducerSrc.indexOf('PER-TURN-RESET BEGIN');
  const end = reducerSrc.indexOf('PER-TURN-RESET END');
  if (begin < 0 || end < 0 || end <= begin) {
    throw new Error('carryOverScan: PER-TURN-RESET BEGIN/END markers not found in reducer.ts — restore them (or move them with the reset block), the carry-over scan derives its subject list from that region.');
  }
  return reducerSrc.slice(begin, end);
}

/** Type-appropriate arm values for the shaped fields; everything else arms with `2` (truthy for boolean
 *  gates, a real magnitude for counters). Shapes verified against state.ts on 2026-08-26. */
export const SENTINELS: Readonly<Record<string, unknown>> = {
  runeWarDrumUsedThisTurn: true, // arming the LATCH removes the base fixture's carry — the headline subject
  playedThisTurn: ['alley'],
  soldThisTurn: ['alley'],
  collectorBoughtThisTurn: ['alley'],
  tradeInTribe: 'beast',
  spellhidePending: [{ spellId: 'growth', uid: 'pS0' }],
  fodderConsumedThisTurn: { attack: 2, health: 2 },
  runeTreasureMap: { turns: 3, gold: 5 },
  runeSpellEcho: { uses: 2, used: 0 },
  scoutedNextOpponent: [{ cardId: 'alley', attack: 2, health: 2 }],
  pendingSummonBuff: { tribe: 'beast', attack: 2, health: 2, source: 'scan' },
  tavernBuyBonusTurn: { atk: 2, hp: 2 },
  gorrBuys: ['alley'],
  firstShoutUid: 'pS0',
  firstSpellThisTurnId: 'growth',
  lastSpellThisTurnId: 'growth',
};

const bc = (cardId: string, uid: string): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false };
};

/** The staged run: a combat-triggered Shout (Herald → Ryme's Echo → Pennycat's Battlecry), an Echo summoner
 *  (so summon-scoped carries have a consumer), and the War Drum armed with its charge UNSPENT. */
export function fixtureRun(): RunState {
  const s = createRun(7, 'drakko');
  return {
    ...s,
    board: [bc('alley', 'pS0'), bc('ryme', 'pS1'), bc('thunderingabomination', 'pS2')],
    hand: [],
    runeWarDrum: 2, // base: charge armed + unspent, so the latch subject can visibly remove the carry
    questFlags: { ...s.questFlags, runeHerald: true }, // SoC: trigger every friendly Echo → a guaranteed combat Shout
  };
}

/** Resolve the fixture's combat through the REAL reducer bridge (faceOmen → questCombatMods → simulate) and
 *  serialize the full result. `arm` doctors the state first (the armed lane); omitted = baseline. */
export function resolveFixture(arm?: (s: RunState) => void): string {
  const s = fixtureRun();
  arm?.(s);
  const after = reduce(s, { type: 'faceOmen' } as never);
  if (!after.lastCombat) throw new Error('carryOverScan: faceOmen did not resolve a combat — the fixture is broken');
  const lc = { ...(after.lastCombat as unknown as Record<string, unknown>) };
  // The side-state echo: it contains questMods verbatim, so keeping it would mark a threaded-but-UNCONSUMED
  // field as "differing" — the scan must only see combat CONSEQUENCES.
  delete lc.oddsInput;
  return JSON.stringify(lc);
}

export interface CarryOverScanResult {
  /** Fields whose armed sentinel changed the resolved combat — the carry bridge exists for them. */
  differing: string[];
  /** Fields whose armed sentinel changed nothing — each needs an excuse or counts as needs-triage. */
  identical: string[];
  /** Fields whose sentinel broke the resolve (a shape the scan can't fake) — must stay empty or be excused. */
  errored: string[];
}

export function carryOverScan(fields: readonly string[]): CarryOverScanResult {
  const baseline = resolveFixture();
  const differing: string[] = [];
  const identical: string[] = [];
  const errored: string[] = [];
  for (const f of fields) {
    try {
      const armed = resolveFixture((s) => { (s as unknown as Record<string, unknown>)[f] = f in SENTINELS ? SENTINELS[f] : 2; });
      (armed !== baseline ? differing : identical).push(f);
    } catch {
      errored.push(f);
    }
  }
  return { differing, identical, errored };
}

export interface CarryOverExcuse {
  /**
   *  'no-combat-meaning' — the field is pure shop/presentation bookkeeping; a fight has nothing to read it
   *                        for (say what it books).
   *  'combat-covered'    — the value the fight needs IS threaded, through a channel the fixture's diff can't
   *                        see or that reads a sibling field (cite the channel).
   *  'needs-staging'     — threaded into the combat side, but only a specific card/quest consumes it and the
   *                        generic fixture stages none (cite the consumer).
   *  'needs-triage'      — the scan found the gap; no ruling exists. Tolerated, counted, must not grow.
   */
  kind: 'no-combat-meaning' | 'combat-covered' | 'needs-staging' | 'needs-triage';
  /** One line a future reader can verify. */
  why: string;
}

/** The excuse table for IDENTICAL fields — same doctrine as PHASE_EXCUSED (phaseRegistry.ts): worklists
 *  re-derive from source; asymmetries get a verifiable reason; unknowns are needs-triage, counted and
 *  ratcheted in carryOver.test.ts. Seeded 2026-08-26 from a full run of the scan. */
export const CARRY_OVER_EXCUSED: Readonly<Record<string, CarryOverExcuse>> = {
  // ── pure shop-economy bookkeeping: no fight reads these ──
  runeEchoedArrival: { kind: 'no-combat-meaning', why: 'Echoed Arrival: counts Echo minions PLAYED from hand (Season 1 resets it each turn); no fight plays a card' },
  handCopiedThisTurn: { kind: 'no-combat-meaning', why: 'the hand-summon mechanic\'s SHOP-side once-per-turn latch; combat keeps its own per-fight set (handCopiedUids in simulate)' },
  spiritDiscount: { kind: 'no-combat-meaning', why: 'Festival Treasurer: Gold off the next Spirit BOUGHT this turn — a shop price, no fight reads it' },
  processionReturned: { kind: 'no-combat-meaning', why: 'Grand Procession: which Reveler types already returned a copy this turn — a per-turn sell latch, no fight reads it' },
  goldSpentThisTurn: { kind: 'no-combat-meaning', why: 'Patch Job\'s per-turn Gold tally; combat has no Gold. (Baby Gastrid\'s combat gap is separately excused as state-missing in phaseRegistry.)' },
  goldSpentExtraThisTurn: { kind: 'no-combat-meaning', why: 'Big Spender extra counted Gold this turn; combat reads the counted total through the combat side goldSpentThisTurn (countedGoldSpentThisTurn), never this field' },
  runeTreasureMaps: { kind: 'no-combat-meaning', why: 'Treasure Map\'s pending Gold payouts (the array slot since the 2026-08-27 duplicate rulings); ticked and paid at turn start — pure shop economy, no fight reads a countdown.' },
  cardsBoughtThisTurn: { kind: 'needs-staging', why: 'threaded into the combat side (combatSide.cardsBoughtThisTurn) for Frenzied Excavator; the fixture stages none' },
  moonhowlTeachesThisTurn: { kind: 'no-combat-meaning', why: 'per-turn teach CAP for Moonhowl Mentor buys; teaching happens on the buy itself, never mid-fight' },
  windowShopRolls: { kind: 'no-combat-meaning', why: 'Window Shopping\'s free-roll tally; rolls are a shop action' },
  chooseBothCharges: { kind: 'no-combat-meaning', why: 'the armed "take BOTH halves" charges from Dealer; Choose One resolves when a HAND card is played in the shop, and a fight never plays one — the charge is spent or cleared before combat begins' },
  restockUsedThisTurn: { kind: 'no-combat-meaning', why: 'Restock\'s per-turn shop latch; shop-only' },
  bargainBinUsedThisTurn: { kind: 'no-combat-meaning', why: 'Bargain Bin\'s per-turn shop latch; shop-only' },
  tradeInTribe: { kind: 'no-combat-meaning', why: 'Trade-In\'s per-turn chosen tribe for the shop swap; shop-only' },
  collectorBoughtThisTurn: { kind: 'no-combat-meaning', why: 'Collector\'s per-turn minion-buy list (balance 9/23); buys are shop actions' },
  dupeUsedThisTurn: { kind: 'no-combat-meaning', why: 'Dupes\' first-buy-copy latch; buys are shop actions' },
  gorrBuys: { kind: 'no-combat-meaning', why: 'Gorr\'s per-turn minion-buy tally; buys are shop actions' },
  freeBuyUsedThisTurn: { kind: 'no-combat-meaning', why: 'Freedom rift\'s first-free-minion latch; buys are shop actions' },
  nextSellBonus: { kind: 'no-combat-meaning', why: 'Quick Sale\'s next-sell Gold bonus; sells are shop actions' },
  spellCostOffTurn: { kind: 'no-combat-meaning', why: 'Arcane Clearance\'s this-turn spell discount; costs are shop-only (R-TURN-01 conform: nothing in the combat half of the turn can pay a cost)' },
  minionCostOffTurn: { kind: 'no-combat-meaning', why: 'Friends and Family\'s this-turn minion discount; costs are shop-only (R-TURN-01 conform: nothing in the combat half of the turn can pay a cost)' },
  edictCharges: { kind: 'no-combat-meaning', why: 'the Royal Edict "next 3 spells cast from hand this turn" charges (Vellum, 2026-10-23); only a hand cast in the shop spends one, a fight never casts from hand, and the turn rollover clears them' },
  lastOrdersArmed: { kind: 'no-combat-meaning', why: 'Last Orders\' "your next Ale this turn casts twice" charges (Cascades); only an Ale cast from hand in the shop spends them, a fight never casts from hand, and the turn rollover clears them' },
  edictExtra: { kind: 'no-combat-meaning', why: 'the extra casts per Royal Edict charge (paired with edictCharges); read only by shop hand casts' },
  sellBonusWindow: { kind: 'no-combat-meaning', why: 'Thymepiece\'s 8-second sell-bonus window (a shop sell price on the turn clock, closed by faceOmen before the fight is built); selling is shop-only' },
  shopClockExpired: { kind: 'no-combat-meaning', why: 'the recruit clock hit 0:00 (R-TIMER-LOCK-01): it only refuses Shop player actions, and faceOmen clears it before the fight is built' },
  tavernBuyBonusTurn: { kind: 'no-combat-meaning', why: 'Merchant\'s Chorus\' this-turn SHOP-offer buff; enchants offers, not the fought board' },
  banquetUsedThisTurn: { kind: 'no-combat-meaning', why: 'Banquet Hall\'s once-per-turn buy latch; shop-only' },
  contrabandRubyUsed: { kind: 'no-combat-meaning', why: 'Contraband\'s per-turn Ruby latch (shop Ruby casts); the combat Ruby lane has its own mods' },
  contrabandAleUsed: { kind: 'no-combat-meaning', why: 'Contraband\'s per-turn Ale latch; Ales are shop casts' },
  gemscriptSpellUsed: { kind: 'no-combat-meaning', why: 'Gemscript\'s per-turn first-spell latch; the spell-power it grants is already folded into the side at build' },
  gemscriptRubyUsed: { kind: 'no-combat-meaning', why: 'Gemscript\'s per-turn first-Ruby latch; same folding as the spell half' },
  sharedPourUsedThisTurn: { kind: 'no-combat-meaning', why: 'Shared Pour\'s per-turn Ale latch; Ales are shop casts' },
  aftermarketUsedThisTurn: { kind: 'no-combat-meaning', why: 'Aftermarket\'s per-turn sell latch; sells are shop actions' },
  consumeDoubleUsedThisTurn: { kind: 'no-combat-meaning', why: 'Bottomless Banquet\'s per-turn Consume latch; Consume is a shop mechanic' },
  attachmentsThisTurn: { kind: 'no-combat-meaning', why: 'Tempering/Replication\'s first-Attachment-each-turn gate; Attachments are played in the shop' },
  runeTreasureMap: { kind: 'no-combat-meaning', why: 'a Gold-payout countdown ticked at each new shop; pure economy' },
  scoutedNextOpponent: { kind: 'no-combat-meaning', why: 'Farseer\'s Report scouting DISPLAY (a MODAL — modalOpen() refuses faceOmen while it is set, which is why the scan records it as errored, not identical); the fight resolves from the real opponent, never the scout' },
  pendingSummonBuff: { kind: 'no-combat-meaning', why: 'Wolvie\'s one-shot NEXT-SUMMON buff; summons it waits for are shop plays, and it expires unspent at the rollover by design' },
  consumesThisTurn: { kind: 'no-combat-meaning', why: 'Endless Appetite\'s "first Consume each turn" gate; Consume is a shop mechanic' },
  extraEotThisTurn: { kind: 'needs-staging', why: 'Chrono Staff\'s one-shot End-of-Turn extra — folded into endOfTurnRepeats at faceOmen (stats bake before combat); the fixture stages no End-of-Turn minion' },

  // ── shop-side Shout/spell/echo latches whose COMBAT halves ride their own channels ──
  // (`shoutExtraTurn` — Demand an Encore — used to sit here as needs-triage; the owner ruled 2026-08-27
  //  (R-TURN-01) and it now CARRIES via questCombatMods.encoreExtra, so the scan sees it differ.)
  shoutFirstUsedThisTurn: { kind: 'combat-covered', why: 'Warm Embers\' per-turn FREEBIE latch (shoutFirstDoubleEachRound); the legacy charge POOL (shoutDoubleCharges) is the carried channel and the scan proves it differs. R-TURN-02: a charge consumed by a combat-triggered Shout and the next turn\'s fresh freebie are SEPARATE — no double-dip question here' },
  shoutsThisTurn: { kind: 'no-combat-meaning', why: 'Refrain\'s per-turn SHOP-Shout counter (progress display); combat Shout counting has its own event stream' },
  shoutFiresThisTurn: { kind: 'no-combat-meaning', why: 'Ancestral Roar\'s per-turn Shout-fire count: spent by the End-of-Turn lump BEFORE the fight is built; combat Shouts feed the cross-phase rune meters through QuestCombatMods.shoutMeters instead (balance 9/23)' },
  firstShoutUid: { kind: 'no-combat-meaning', why: 'Refrain\'s record of WHICH shop Shout was first; bookkeeping for the shop rune' },
  echoFirstUsedThisTurn: { kind: 'combat-covered', why: 'Grave Contract\'s per-turn SHOP-Echo latch; the combat half rides questMods.echoFirstEachCombat (its own per-combat latch in simulate)' },
  spellFirstUsedThisTurn: { kind: 'no-combat-meaning', why: 'Spell Thesis\' per-turn first-spell latch; spells are cast in the shop, combat casts ride the arena lane' },
  spellMultMark: { kind: 'no-combat-meaning', why: 'Orivax\'s per-turn re-arm marker for the shop spell multiplier' },
  grimoireMult: { kind: 'needs-staging', why: 'Living Grimoire\'s armed shop-cast multiplier; consumed by shop casts (the fixture casts none) — combat named-spell casts have their own lane' },
  runeSpellEcho: { kind: 'no-combat-meaning', why: 'Living Magic / Perfect Recall\'s per-turn shop-cast echo budget; shop casts only' },
  firstSpellThisTurnId: { kind: 'no-combat-meaning', why: 'Recurrence\'s record of the first shop spell; shop-only' },
  firstShopSpellThisTurnId: { kind: 'no-combat-meaning', why: 'the Intelligent face of Rossler: the Shop spell it copies at the shop End of Turn; a hero face, so no combat End of Turn replay reads it' },
  lastSpellThisTurnId: { kind: 'combat-covered', why: 'Recaller\'s shop-side record; the combat stored-spell lane reads combatSide.lastSpellCastId (s.lastSpellCastId), a different field, threaded at build' },
  rememberedThisTurn: { kind: 'no-combat-meaning', why: 'Runesnout Archivist\'s once-per-turn journal latch; recording happens in the shop, the JOURNAL itself is threaded (rememberedSpellIds)' },
  spellhideUsedThisTurn: { kind: 'no-combat-meaning', why: 'Spellhide\'s per-turn RECORD latch; recording happens on the shop cast, the recorded re-casts ride spellhidePending' },
  lastWordUsedThisTurn: { kind: 'no-combat-meaning', why: 'Last Word\'s per-turn sold-Dragon latch; selling is a shop action' },
  returnCustomersThisTurn: { kind: 'no-combat-meaning', why: 'Return Customers: per-turn count of Dwarves sold that returned a copy (Set 3 Dwarf Epic, 2026-10-23); selling is a shop action' },
  bequeathedUsedThisTurn: { kind: 'no-combat-meaning', why: 'Bequeathed Secrets: per-turn first-Dragon-sold latch (Set 3 Dragon Epic, 2026-10-21); selling is a shop action' },
  // ── Set 3 batch 2 (2026-09-16) — tranche A per-turn gates: every one is a SHOP latch (sells, buys, casts, plays) ──
  revelersSoldThisTurn: { kind: 'no-combat-meaning', why: 'Festival Wages / the Festival Circuit\'s per-turn Revelers-sold meter ("after you sell 3 Revelers"); selling is a shop action' },
  meteorShowerUsedThisTurn: { kind: 'no-combat-meaning', why: 'Meteor Shower\'s per-turn first-Star-Crash latch; keyed at noteSpellCast, a shop cast' },
  spellIdsThisTurn: { kind: 'no-combat-meaning', why: 'the turn\'s spell cast list, every kind (Charted Skies / Astral Refrain); shop casts only, and the runes pay in the shop' },
  revelryDoubledThisTurn: { kind: 'no-combat-meaning', why: 'Shared Revelry: which Reveler types already fired twice this turn — a per-turn sell latch' },
  gemStarThisTurn: { kind: 'no-combat-meaning', why: 'Gem Star (Set 3 design pass): the SHOP count; combat reads what is left through `gemStarLeft`, threaded from this field' },
  hauntedHandThisTurn: { kind: 'no-combat-meaning', why: 'Haunted Hand (Set 3 hybrid, 2026-11-23): the SHOP count; combat reads what is left through `hauntedHandLeft`, threaded from this field' },
  encoreUsedThisTurn: { kind: 'no-combat-meaning', why: 'Encore (Set 3 design pass): the per-turn charge for a Reveler SALE; combat never sells' },
  shallowGravesUsedThisTurn: { kind: 'no-combat-meaning', why: 'Rune of Shallow Graves (Set 3 Undead, 2026-11-23): the per-turn first-Undead-BUY charge; buying is a Shop action' },
  requiemUsedThisTurn: { kind: 'combat-covered', why: 'Rune of Requiem (Set 3 Undead, 2026-11-23): the Shop half of the 5-a-turn budget; the fight reads what is left through questCombatMods.requiemLeft (only with the rune held, which the fixture lacks)' },
  welcomePartyUsedThisTurn: { kind: 'no-combat-meaning', why: 'Welcome Party (Set 3, 2026-11-23): the per-turn first-Spirit discount on a Shop BUY; combat never buys' },
  openGraveUsedThisTurn: { kind: 'no-combat-meaning', why: 'Open Grave (Set 3 design pass): the per-turn charge for a SHOP destroy; combat never destroys in the Shop' },
  processionPlayedThisTurn: { kind: 'no-combat-meaning', why: 'Grand Procession: Revelers PLAYED this turn toward its cap; playing is a shop action' },
  rubyCastsThisTurn: { kind: 'no-combat-meaning', why: 'per-turn shop Ruby-cast tally for threshold runes; combat Ruby casts ride the arena lane' },

  // ── threaded into the side, but only a specific consumer reads it and the fixture stages none ──
  shopSpellsThisTurn: { kind: 'needs-staging', why: 'threaded (combatSide.shopSpellsThisTurn) for Cinderchef, live in combat via spellResolved; the fixture stages none' },
  spellsThisTurn: { kind: 'needs-staging', why: 'threaded (combatSide.spellsThisTurn) for Runescale Drake-class readers; the fixture stages none' },
  playedThisTurn: { kind: 'needs-staging', why: 'threaded as beastsPlayed (Pack Leader) at the faceOmen build; the fixture stages no Pack Leader' },
  soldThisTurn: { kind: 'no-combat-meaning', why: 'Voicekeeper reads it during the SHOP phase; not threaded into the combat side' },
  alesCastThisTurn: { kind: 'needs-staging', why: 'threaded (combatSide.alesLastTurn) for Bucky\'s payout; the fixture stages no Bucky' },
  fodderConsumedThisTurn: { kind: 'needs-staging', why: 'threaded (combatSide.fodderConsumedAtk/Hp) for Abhorrent Horror\'s SoC window; the fixture stages none' },
  // ── Set 3 batch 2, tranche B (2026-09-16): shop-only rune latches (Starform / Equipment runes) ──
  eventideUsedThisTurn: { kind: 'no-combat-meaning', why: "Eventide's per-turn latch on the first Starform Consume/Collapse; both are shop moments" },
  openConstellationUsedThisTurn: { kind: 'no-combat-meaning', why: "Open Constellation's per-turn latch on the first Starform Consume; a shop moment" },
  lastRitesUsedThisTurn: { kind: 'no-combat-meaning', why: "Last Rites' per-turn latch on the first SHOP destroy of an Undead; a combat death is not a destroy" },
  quickReleaseArmed: { kind: 'no-combat-meaning', why: "Quick Release's armed 0-cost activation; Equipment activates only in the shop, so the arm is spent or expired before any fight" },
  spellweavingCastsThisTurn: { kind: 'no-combat-meaning', why: "Spellweaving's per-turn Shop-spell cast count; the Starform it feeds is a shop offer" },
  counterrotationIds: { kind: 'no-combat-meaning', why: "Counterrotation's distinct-Equipment set for this turn; Equipment activates only in the shop" },
  equipmentActivationsThisTurn: { kind: 'no-combat-meaning', why: 'the per-turn Equipment activation count (Efficient Tooling / Overcharge read "first"); activation is a shop action' },
  equipmentFreeThisTurn: { kind: 'no-combat-meaning', why: "Last Tool's free-Equipment list for THIS turn — a shop price; promoted from the bank at the rollover" },
  equipmentFreeNextTurn: { kind: 'no-combat-meaning', why: "Last Tool's bank for NEXT turn — written by a shop Echo now and by settleCombat from the combat Echo's questTrigger carry-back; only a shop price reads it" },
  // Set 3 Dragon runes, Basic (2026-10-21)
  clearVoicesIds: { kind: 'no-combat-meaning', why: "Clear Voices' distinct Whispers cast FROM HAND this turn; only the Shop casts from hand" },
  clearVoicesPaid: { kind: 'no-combat-meaning', why: "Clear Voices' once-per-turn Gold latch; a Shop payout" },
  openTreasuryUsed: { kind: 'no-combat-meaning', why: "Open Treasury's first-spell-bought latch; buying is a Shop action" },
  // Set 2 Epic tribal runes (2026-11-12)
  eldersVoiceShout: { kind: 'no-combat-meaning', why: "Elder's Voice (rework 2026-11-21): the turn's first PLAYED Shout card; read only by the Shop's End of Turn" },
  eldersVoiceUid: { kind: 'no-combat-meaning', why: "LEGACY Elder's Voice field (pre-2026-11-21 Start-of-Combat body); no longer read anywhere" },
  eldersVoiceSeen: { kind: 'no-combat-meaning', why: "LEGACY Elder's Voice latch (pre-2026-11-21); no longer read anywhere" },
};
