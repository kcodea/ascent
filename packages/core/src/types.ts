import type { Rng } from './rng';
import type { CombatBus } from './events';

/** The five Set 2 "Dwarven Ale" spells — what a Dwarf's "get a Dwarven Ale" draws from. Lives in core because
 *  BOTH the recruit factories and the combat ones (Slaughter / Rally / Echo grants) need it. */
export const ALE_IDS: readonly string[] = ['wo_mine', 'wo_reinforcement', 'wo_champion', 'wo_health', 'wo_attack'];
/** How many Dwarven Ales one `grantRandomAle` fire hands over: `count`, plus `bonusCount` when the side's Shop Tier is
 *  at least `bonusAtTier` (Doubletap Brewer, owner 2026-10-10: "Get another if you are Shop Tier 5+."), all doubled by
 *  a gilded body. The ONE count both phases read (the shop's `state.tier`, combat's `tierFor(side)`) and the live card
 *  text names, so the tier condition cannot drift between them. */
export function aleGrantCount(params: Record<string, unknown> | undefined, tier: number, golden: boolean): number {
  const n = (k: string, d: number): number => (typeof params?.[k] === 'number' ? (params[k] as number) : d);
  const at = n('bonusAtTier', 0);
  const extra = at > 0 && tier >= at ? n('bonusCount', 1) : 0;
  return (n('count', 1) + extra) * (golden ? 2 : 1);
}

/** THE RUBY TYPES (owner Ruby batch 2026-09-24). "A random Ruby" draws from ALL SIX at equal odds with the seeded
 *  RNG (owner ruling: "the pool is all 6 types"), so Ruby Shipment, Kobe's Pummel and every future "random Ruby"
 *  read this one list. Lives in core beside `ALE_IDS` because BOTH phases draw from it (the shop mint and the
 *  combat `grantRandomRubies` carry-back). Order is load-bearing: a draw is `rng.int(length)` over it. */
export const RUBY_TYPE_IDS: readonly string[] = ['ruby', 'warding-ruby', 'golden-ruby', 'splintered-ruby', 'ripple-ruby', 'dark-ruby'];
/** DANNY (Season 1, owner planner 2026-12-21): how many MORE times a Ruby cast on this body casts — its def's
 *  `rubyOnSelfExtraCast`, x2 Gilded, 0 for every other card. One function for the hand Ruby path, the Shop arena and
 *  combat's `playRubyOn`, so the three can never disagree. */
export function rubyOnSelfExtraCasts(body: { golden?: boolean }, def: { rubyOnSelfExtraCast?: number } | undefined): number {
  return (def?.rubyOnSelfExtraCast ?? 0) * (body.golden ? 2 : 1);
}
/** The five SPECIAL Rubies (every type but the plain one): what every "Special Ruby" is drawn from, each at equal odds (owner
 *  2026-11-25, R-RUBY-SPECIAL-01; "a random Ruby" drew from all six until then). Prismatic Pick's Discover offers 3 of these. */
export const SPECIAL_RUBY_IDS: readonly string[] = RUBY_TYPE_IDS.filter((id) => id !== 'ruby');

/** A Ruby's Kobold RIDER — what a special Ruby does ON TOP of its stats when it lands on a Kobold (owner batch
 *  2026-09-24). Ward is the older keyword rider (`rubyGrantKeyword`); these are the action riders:
 *   · `gold`    — Golden Ruby: gain 2 Gold.
 *   · `bounce`  — Splintered Ruby: the Ruby bounces once (Resonance Idol's hop) to a random other friendly minion.
 *   · `ripple`  — Ripple Ruby: it casts again on the same minion (a real second Ruby cast; never ripples again).
 *   · `devour`  — Dark Ruby: the Kobold consumes the Shop minion with the highest Health, gaining it AS RUBIES. */
export type RubyRider = 'gold' | 'bounce' | 'ripple' | 'devour';

/** PUMMEL (X) — the DAMAGE-DEALT meter family (owner keyword 2026-09-21: "Pummel (X): Triggers each time this
 *  minion has dealt another X damage. The damage count carries over between combats."). Passive markers the
 *  combat damage site reads (`noteDamageDealt` in simulate.ts) — one per-instance `damageDealt` tally. Han Gover
 *  pays a Dwarven Ale; Goldvein (2026-09-19) banks Gold for next turn. Every consumer of the tally (seed,
 *  carry-back, the step-counter badge, snapshots) keys off THIS registry, not a single factory id.
 *
 *  THE ONE RULE (owner 2026-09-21, later the same day as the keyword — "it is resetting to 0/X after combat. It
 *  needs to carry over from turn to turn and combat to shop etc."):
 *   · the tally is LIFETIME per instance — seeded from the run card into every combat (`instantiate`), advanced
 *     by every landed hit, carried back whole at settle (`playerDamageMeters`), snapshotted with the served
 *     board, kept by a Rise / Rebirth body (same combat instance), merged as the max on a triple;
 *   · a payout happens each time the tally crosses a MULTIPLE of X (`floor(after/X) - floor(before/X) > 0`);
 *   · but at most `params.maxPerCombat` payouts per combat (default 1 — the "(Once per combat)" rider; Han
 *     Gover's "(Max 5 per combat.)" is 5, owner 2026-09-24), counted by `pummelFires` on the combat Minion,
 *     fresh every fight. One hit that crosses several multiples pays once per multiple up to the cap left, and
 *     the uncredited crossings are SPENT, not banked (under a cap of 1: 120 in one hit pays once and the next
 *     payout is at 160). A crossing past the cap pays nothing; the tally still advanced.
 *  There is deliberately NO per-marker reset flag any more (the 2026-09-19 `resetEachCombat` was retired with
 *  this ruling): every consumer seeds, carries and prints the same way, so a flag would be a switch with no
 *  reader. The rider means one PAYOUT per combat, never a fresh tally. */
export const DAMAGE_METER_MARKERS: Readonly<Record<string, true>> = {
  dealtDamageAleMeter: true,     // Han Gover — "Pummel (40): Get a Dwarven Ale. (Once per combat)"
  dealtDamageGoldNextTurn: true, // Goldvein — "Pummel (6): Gain 3 Gold next turn. (Once per combat)"
  dealtDamageGrantRandomTribe: true, // Maestro Lux (2026-09-24) — "Pummel (12): Get a random Celestial. (Once per combat.)"
  dealtDamageGetRandomRuby: true, // Kobe (Ruby batch 2026-09-24) — "Pummel (15): Get a random Ruby. (Twice per combat)"
  dealtDamageSummonToken: true, // Impossible Todd (owner 2026-10-10) - "Pummel (20): Summon an Imp. (Once per combat.)"
};
export const DAMAGE_METER_DOS: readonly string[] = Object.keys(DAMAGE_METER_MARKERS);

/** The damage meter a card carries (its marker effect + threshold), or null for every other card. */
export interface DamageMeter {
  do: string;
  /** The threshold — the X of "Pummel (X)" (`params.every`: 40 for Han Gover, 6 for Goldvein). Always ≥ 1. */
  every: number;
}
export function damageMeterOf(def: { effects?: readonly { on?: string; do: string; params?: Record<string, unknown> }[] } | undefined): DamageMeter | null {
  const eff = def?.effects?.find((e) => e.on === 'passive' && DAMAGE_METER_DOS.includes(e.do));
  if (!eff) return null;
  const every = eff.params?.every;
  return { do: eff.do, every: Math.max(1, typeof every === 'number' ? every : 40) };
}

/** What the step-counter badge PRINTS for a damage meter, from the raw lifetime tally — ONE formula for the shop
 *  (`instView` → `stepProgress`) and combat (`Unit.tsx`), so the two surfaces can never disagree: progress toward
 *  the NEXT payout, `total mod every` (the 2026-09-19 rule, reaffirmed with the carry-over ruling 2026-09-21).
 *  Han Gover at 47 reads 7/40 in the shop AND in combat; a crossing lands on 0/40; 30 → 30/40, then a 15-hit →
 *  45 → 5/40 as the payout fires. Never a cumulative 47/40 and never a clamp at X/X: the tally keeps growing
 *  past this combat's payout, so the badge keeps showing live progress toward the multiple that pays NEXT
 *  combat. */
export function damageMeterReading(total: number, meter: DamageMeter): { current: number; total: number } {
  const t = Math.max(0, total);
  return { current: t % meter.every, total: meter.every };
}

export type Tribe = 'beast' | 'undead' | 'mech' | 'dragon' | 'demon' | 'neutral' | 'kobold' | 'dwarf' | 'celestial' | 'spirit'; // 'spirit' + 'celestial': set 3's new tribes (owner 2026-09-09)
/** Every tribe, as a list — complete BY CONSTRUCTION (the `Record<Tribe, true>` fails to compile when a tribe is
 *  added to the union and not here). The per-tribe "played this turn" map is built over it (2026-09-18). */
const TRIBE_SET: Record<Tribe, true> = { beast: true, undead: true, mech: true, dragon: true, demon: true, neutral: true, kobold: true, dwarf: true, celestial: true, spirit: true };
export const TRIBES: readonly Tribe[] = Object.keys(TRIBE_SET) as Tribe[];

/** A tinted Rise look (Ancients × Lord of the Risen): Death's regained Rise is BLUE, War's Undying Rise is RED. Absent =
 *  the ordinary aqua-green Rise. Presentation only. */
export type RiseTint = 'blue' | 'red';

/** Keyword codes (handoff A.4). */
export type Keyword =
  | 'T' // Taunt
  | 'DS' // Divine Shield
  | 'V' // Venomous — destroys what it damages; drops off after its first CLASH (a Cleave clash is simultaneous, so one venom can fell up to three bodies before dropping)
  | 'W' // Windfury
  | 'R' // Reborn
  | 'C' // Cleave
  | 'M' // Magnetic
  | 'SC' // Start of Combat
  | 'CN' // Consume
  | 'FD' // Fodder — a cheap minion meant to be Consumed
  | 'IMM' // Immune — takes no damage
  | 'ST' // Stealth — can't be targeted by attacks; lost on attacking
  | 'RL' // Rally — triggers an effect each time this attacks
  | 'SL' // Slaughter — triggers an effect each time this kills an enemy minion
  | 'CR' // Critical Strike — a chance (see CardDef.critChance) to deal double damage on attack
  | 'EG' // Engraved — stat gains during combat carry back to the run board (permanent)
  | 'RB' // Rebirth (owner 2026-09-16) — when this dies it returns ONCE with its FULL current body: stats, granted buffs, keywords, effects (Rise, by contrast, returns the PRINTED body at 1 Health). Spent on the return; not re-armed unless something re-grants it.
  | 'RW' // Resilient Ward (Ancients POC, owner 2026-09-26) — a Ward that takes 2 hits to break. Always carried ALONGSIDE 'DS' (so every "has Ward" check still sees a Ward): the first hit strips 'RW' only (absorbed, a `wardDowngrade` event), the second breaks the Ward as usual.
  | 'RC' // Ricochet (owner 2026-11-30, R-RICOCHET-01): when this attacks, half its damage (rounded up) is also dealt to 2 random OTHER enemy minions — resolved in the swing's clash like Cleave (combat only)
  | 'CH' // Charge (owner 2026-12-19, R-CHARGE-01): takes half damage (rounded down) from the defender's hit back during its OWN attack. NOT the `charge: true` summon param ("attacks immediately", Kurse etc.)
  | 'DY'; // Decoy (owner 2026-12-19, R-DECOY-01): when summoned in combat, the next enemy attack at its side hits it first; if that kills it, the attacker then attacks its first target too

/** RICOCHET (R-RICOCHET-01): how many random other enemy minions the splash hits. */
export const RICOCHET_TARGETS = 2;
/** RICOCHET: the splash each target takes for a swing that deals `swingDamage` to its target (Attack x Critical Strike):
 *  half, rounded UP, so a 1-Attack swing still splashes 1. */
export const ricochetSplashAmount = (swingDamage: number): number => Math.max(0, Math.ceil(swingDamage / 2));
/** RICOCHET: the presentation key stamped on each splash hit (its `dmg`, or the Ward that absorbed it). */
export const RICOCHET_HIT_KEY = 'kw:ricochet:hit';
/** CHARGE (R-CHARGE-01, owner 2026-12-19: "this minion takes 50% damage while attacking"): the hit back a Charge
 *  attacker takes from its defender during its own swing, halved and rounded DOWN (a 1 Attack hit back deals 0). */
export const chargeCounterDamage = (counter: number): number => Math.floor(Math.max(0, counter) / 2);
/** CHARGE: the presentation key stamped on the halved hit back (its `dmg`, or the Ward that absorbed it). */
export const CHARGE_HALVED_KEY = 'kw:charge:halved';
// NB: Transcendant grants Engraved as a LIVE ADJACENCY AURA rather than the keyword — see `engravedByAura`.

/** ENGRAVED KEYWORDS (owner 2026-10-21, R-ENGRAVE-03): the keywords an Engraved body keeps when it GAINS them in
 *  combat. The combat-behaviour keywords only. Left out on purpose: `EG` itself (a one-fight Engrave such as Taurus's
 *  Start of Combat grant must not become a permanent one), and the trigger markers (`RL`, `SL`, `SC`, `CN`, `FD`, `M`),
 *  which only label an effect: a combat graft's effect never reaches the run card, so its pill must not either. */
export const ENGRAVE_KEEPS_KEYWORDS: ReadonlySet<Keyword> = new Set<Keyword>(['T', 'DS', 'RW', 'V', 'W', 'R', 'RB', 'C', 'RC', 'IMM', 'ST', 'CR', 'CH', 'DY']);

/**
 * ── Trigger multipliers ────────────────────────────────────────────────────────────────────────────────
 * The families of trigger a card can make fire extra times. Before this existed, every multiplier
 * (Sylus, Drakko, Chronos) was a hardcoded `cardId === '…'` check in a DIFFERENT subsystem, with
 * inconsistent stacking rules and no single place to read them — the tech debt `docs/roadmap.md` flagged.
 * Uron, Oathbringer multiplies SIX families at once, which is what forced the generalisation.
 */
export type TriggerFamily =
  | 'battlecry' // Shout — onPlay
  | 'deathrattle' // Echo — onDeath
  | 'rally' // onAttack (RL)
  | 'slaughter' // onKill (SL)
  | 'endOfTurn'
  | 'startOfCombat';

/**
 * A card's declared trigger multiplication. TWO KINDS, and the card's own printed wording says which — the
 * owner's vocabulary rule, 2026-08-28:
 *
 *   · **"trigger twice"** → a MULTIPLIER (`factor`). Copies of the SAME card do not stack (two Drakkos still
 *     mean twice), but different multiplier cards MULTIPLY with each other.
 *   · **"trigger 1 additional time"** → ADDITIVE (`extra`). Every copy counts, and every additive card counts.
 *
 * They combine as `(1 + Σ extra) × Π factor`, which is what makes the owner's worked examples come out:
 *   two Sylus (additive)            → (1 + 1 + 1) × 1 = 3 fires
 *   two Drakko (multiplier)         → (1)         × 2 = 2 fires
 *   Drakko + Zyff (mult + additive) → (1 + 1)     × 2 = 4 fires
 *
 * GOLDEN. An additive card doubles its `extra` (Sylus: +1 → +2). A multiplier card gains ONE more trigger
 * rather than doubling its factor — golden Drakko is "three times", not "four" (owner ruling 2026-08-28),
 * which preserves the power gilding had under the old additive model.
 */
export type TriggerMultiplierDef = {
  families: readonly TriggerFamily[];
} & (
  | {
    /** ADDITIVE: this many extra fires per copy, summed across every copy and every additive card. */
    extra: number;
    factor?: never;
    /** Additive cards always stack — kept for the schema's benefit and for older data. */
    stacks?: boolean;
    /** TRIBE-SCOPED (Elderhorn, owner 2026-10-07: "Your Beasts' Rallies and Echoes trigger an additional time"):
     *  only a trigger whose SUBJECT (the rallying attacker / the dying Echo body) is of this tribe gets the extra.
     *  `extraTriggerFires` needs the caller's `subjectHasTribe` to grant it; without one it is skipped. */
    tribe?: Tribe;
  }
  | {
    /** MULTIPLIER: total fires are multiplied by this. Best single copy per card, product across cards. */
    factor: number;
    extra?: never;
    stacks?: never;
    tribe?: never;
  }
);

/**
 * Total fires ONE non-golden copy of a multiplier card produces on its own — `1 + extra` for an additive
 * card, `factor` for a multiplier. The single place that knows how to read either shape, so a caller that
 * only wants "how much does this card multiply by" (the Doc Bot interaction sweep, live card text) never has
 * to branch on the union itself.
 */
export function declaredFireFactor(mult: TriggerMultiplierDef): number {
  return mult.factor !== undefined ? mult.factor : 1 + (mult.extra ?? 0);
}

/**
 * Extra fires contributed by the multiplier cards among `minions`, for one trigger family. Returns the
 * ADDITIONAL count (0 = no multiplier), so callers keep using `1 + extraTriggerFires(...)` — the whole model
 * lives in here, and no call site had to change when it was rewritten.
 *
 * `(1 + Σ extra) × Π factor`, minus the base 1. See `TriggerMultiplierDef` for the vocabulary rule this
 * implements and the owner's worked examples.
 */
export function extraTriggerFires(
  family: TriggerFamily,
  minions: readonly { cardId: string; golden?: boolean }[],
  getCard: (id: string) => CardDef | undefined,
  /** The trigger's subject tribe test (`isTribeOf(subject, t, cards)` / `isTribe(subject, t)`), for TRIBE-SCOPED
   *  multipliers (Elderhorn). A call site that passes none never receives a tribe-scoped extra. */
  subjectHasTribe?: (tribe: Tribe) => boolean,
): number {
  let extra = 0; // ADDITIVE cards (Sylus, Zyff, Uron, Elderhorn): every copy of every card counts
  // MULTIPLIER cards (Drakko, Chronos): the best single copy PER CARD, multiplied across different cards.
  // Keyed by cardId so two Drakkos are still one ×2 while Drakko × a different multiplier is ×4.
  const factors = new Map<string, number>();
  for (const m of minions) {
    const mult = getCard(m.cardId)?.triggerMultiplier;
    if (!mult || !mult.families.includes(family)) continue;
    if (mult.tribe && !subjectHasTribe?.(mult.tribe)) continue; // Elderhorn: Beast triggers only
    if (mult.factor !== undefined) {
      // Golden adds ONE more trigger rather than doubling the factor (owner ruling 2026-08-28): ×2 → ×3.
      const f = mult.factor + (m.golden ? 1 : 0);
      factors.set(m.cardId, Math.max(factors.get(m.cardId) ?? 0, f));
    } else {
      extra += (mult.extra ?? 0) * (m.golden ? 2 : 1);
    }
  }
  let total = 1 + extra;
  for (const f of factors.values()) total *= f;
  return total - 1;
}

/**
 * WHICH board minions `extraTriggerFires` would credit for one trigger family: every copy of a multiplier card that
 * covers it (the same family + tribe filter). Presentation only: the "epic fired" signal (R-FX-EPIC-FIRE-01) pulses
 * these when they actually add a fire. Never changes a count.
 */
export function extraTriggerContributors<M extends { uid: string; cardId: string }>(
  family: TriggerFamily,
  minions: readonly M[],
  getCard: (id: string) => CardDef | undefined,
  subjectHasTribe?: (tribe: Tribe) => boolean,
): string[] {
  const out: string[] = [];
  for (const m of minions) {
    const mult = getCard(m.cardId)?.triggerMultiplier;
    if (!mult || !mult.families.includes(family)) continue;
    if (mult.tribe && !subjectHasTribe?.(mult.tribe)) continue;
    out.push(m.uid);
  }
  return out;
}

export const DRAKKO_ID = 'drummer';
/**
 * The Drakko that makes fire `r` (0 = the first) of a repeated Shout, or null when it is not one of Drakko's
 * (R-DRAKKO-BEAT-01). `extraTriggerFires` multiplies, so every fire something else already gave (the Shout itself, a
 * Gilded re-trigger, Zyff, Orivax) is followed by the ones Drakko adds to it: two fires apiece, three from a Gilded one.
 * Two Drakkos never add up, so only the best copy is named (Gilded first, then the left-most). Presentation only: it
 * never changes a count.
 */
export function drakkoOfFire<M extends { uid: string; cardId: string; golden?: boolean }>(
  minions: readonly M[],
  getCard: (id: string) => CardDef | undefined,
  r: number,
): string | null {
  if (r <= 0) return null;
  const copies = minions.filter((m) => m.cardId === DRAKKO_ID), best = copies.find((m) => m.golden) ?? copies[0];
  const factor = best ? (getCard(DRAKKO_ID)?.triggerMultiplier?.factor ?? 1) + (best.golden ? 1 : 0) : 1;
  return best && r % factor !== 0 ? best.uid : null;
}

export const CHRONOS_ID = 'chronos';
/**
 * The Chronos that makes fire `r` (0 = the first) of a repeated End of Turn effect, or null when it is not one of his
 * (R-CHRONOS-DRAW-01). `r` counts this End of Turn's repeats (`endOfTurnRepeats`): the first `1 + extraTriggerFires`
 * come from the End of Turn multipliers, where every fire something else gave (the effect itself, Uron) is followed by
 * the ones Chronos adds to it, and any after those (Chrono Staff, Parliament of Flame, an Ancient) are never his. Two
 * Chronos never add up, so only the best copy is named (Gilded first, then the left-most). Presentation only: it never
 * changes a count.
 */
export function chronosOfFire<M extends { uid: string; cardId: string; golden?: boolean }>(
  minions: readonly M[],
  getCard: (id: string) => CardDef | undefined,
  r: number,
): string | null {
  if (r <= 0 || r >= 1 + extraTriggerFires('endOfTurn', minions, getCard)) return null;
  const copies = minions.filter((m) => m.cardId === CHRONOS_ID), best = copies.find((m) => m.golden) ?? copies[0];
  const factor = best ? (getCard(CHRONOS_ID)?.triggerMultiplier?.factor ?? 1) + (best.golden ? 1 : 0) : 1;
  return best && r % factor !== 0 ? best.uid : null;
}

/** The card whose added Echo fires each announce themselves (R-SYLUS-ECHO-AGAIN-01). */
export const SYLUS_ID = 'sylus';

/**
 * WHICH Sylus makes each extra Echo fire: one uid per repeat he adds (two for a gilded one), in board order. The extra
 * fires of one Echo are identical, so the first of them are called his and any others (Uron, a rune) stay unmarked.
 * Presentation only: never changes a count.
 */
export function echoRepeatSources(minions: readonly { uid: string; cardId: string; golden?: boolean }[]): string[] {
  const out: string[] = [];
  for (const m of minions) {
    if (m.cardId !== SYLUS_ID) continue;
    out.push(m.uid);
    if (m.golden) out.push(m.uid);
  }
  return out;
}

/** The board minions whose Shout aura (`shoutExtraAura`, Orivax) adds fires: the `boardShoutExtras` credit list. */
export function boardShoutContributors<M extends { uid: string; cardId: string }>(
  minions: readonly M[],
  getCard: (id: string) => CardDef | undefined,
): string[] {
  return minions.filter((m) => (getCard(m.cardId)?.shoutExtraAura ?? 0) > 0).map((m) => m.uid);
}

/**
 * Orivax's board-aura Shout extras (`CardDef.shoutExtraAura`, owner 2026-10-07): the extra fires every Shout on this
 * side gets from the auras on `minions` (the side's LIVING board). Additive: every copy counts, golden doubles. THE
 * one definition read by the Shop fold (`shoutFireCount`) and the combat fold (`ctx.shoutCarryExtras`). "While on
 * board" (owner ruling 2026-10-07): it reads the board at the moment of the Shout, never a run-wide counter.
 */
export function boardShoutExtras(
  minions: readonly { cardId: string; golden?: boolean }[],
  getCard: (id: string) => CardDef | undefined,
): number {
  let extra = 0;
  for (const m of minions) {
    const e = getCard(m.cardId)?.shoutExtraAura ?? 0;
    if (e > 0) extra += e * (m.golden ? 2 : 1);
  }
  return extra;
}

/**
 * Rune of Twilight's extra Start-of-Combat passes — how many ADDITIONAL times each Start-of-Combat effect
 * fires beyond the base (+ Uron's card-data multiplier, which `extraTriggerFires` owns). THE single
 * definition consulted by BOTH the combat SC pass in `simulate` and the shop End-of-Turn replay under Rune
 * of Combat Prowess (owner reversal 2026-08-20: the two runes STACK — a trigger multiplier follows the
 * trigger to whatever phase it fires in), so the two counts can never drift.
 */
/** Set 3 rune batch 3 (owner 2026-09-25): the running-meter thresholds, shared by combat (the payout) and the run
 *  (the carried tick, the badge's x/N). Rune of Combatative Rubies: "When 3 allies attack". Rune of Body Counting:
 *  "When 6 friendly minions die" (8 before 2026-09-27). Rune of Ruptured Rubies bounces each combat Ruby this many times per copy. */
export const COMBATATIVE_RUBIES_ATTACKS = 3;
export const BODY_COUNTING_DEATHS = 6; // owner 2026-09-27 (Set 3 rune design pass): was 8
export const RUPTURED_RUBY_BOUNCES = 2;
/** Set 3 Kobold runes (owner 2026-10-22): the printed numbers both phases and the badge read. Goleming: "Avenge (5):
 *  Summon a Gemheart Golem and cast 6 Rubies on it." Rosey's Garden: "give a random minion +4/+5 permanently". */
export const GOLEMING_AVENGE = 5;
export const GOLEMING_RUBIES = 6;
/** Broodpit: "Avenge (5): summon 2 Imps with Taunt." The one number the engine and the badge counter read (owner
 *  2026-12-03, R-RUNE-BROODPIT-AVENGE5-01: 4 -> 5, so two copies no longer refill their own meter). */
export const BROODPIT_AVENGE = 5;
export const ROSEYS_GARDEN_GAIN = { attack: 4, health: 5 } as const;
/** Set 3 Dragon runes, Basic (owner 2026-10-21): the printed numbers both phases read (the Shop module
 *  `packages/sim/src/dragonRunesBasic.ts` and simulate), so the two halves cannot drift. */
export const DRAGON_RUNES_BASIC = {
  spellFedScales: { attack: 6, health: 7 },
  defiantWings: { count: 2, attack: 3, health: 6 },
  deepBreathsAttacks: 2,
  spellTemperingPer: 4,
  finalUtteranceAvenge: 4,
} as const;
/** Rune of the Soul Furnace (Set 3 design pass, owner 2026-09-27): "Your Undead Aura also gives Health equal to half
 *  its Attack." The derived Health term for an Aura Attack of `auraAttack` (the whole Undead Aura: the Lantern channel
 *  plus the buy channel), per copy held. Half rounds UP (the design doc's ceil). One function for both phases. */
export function soulFurnaceHealth(auraAttack: number, copies: number): number {
  return copies > 0 ? Math.ceil(Math.max(0, auraAttack) / 2) * copies : 0;
}

export function socTwilightExtraFires(mods: { runeTwilight?: boolean; flagCopies?: Record<string, number> } | undefined): number {
  // +1 extra Start-of-Combat pass per Twilight copy held (boolean-flag family, owner 2026-08-27) — the
  // `flagCopies` channel; single-copy runs and pre-counter snapshots read 1, byte-identical to before.
  return mods?.runeTwilight ? Math.max(1, mods.flagCopies?.runeTwilight ?? 1) : 0;
}

/**
 * THE Echo-multiplier set (owner principle 2026-08-20: trigger multipliers follow the trigger to whatever
 * phase it fires in). Both phases fold the SAME inputs additively — combat's `playerEchoExtras` and the
 * recruit-side `fireRecruitDeathrattles` each gather their phase's values and call this, so "how many extra
 * times does an Echo fire" has ONE definition:
 *   - `reaperExtras`  — Sylus (stacking) + Uron (best copy), from card data via `extraTriggerFires`;
 *   - `beastRitualExtra` — Elderhorn's Beast Ritual, for a BEAST echo only (caller gates the tribe);
 *   - `echoExtraAlways`  — Funeral Engine's permanent extra trigger;
 *   - `firstEchoBonus`   — Grave Contract / Last Rites / Rune of the Catacomb's first-Echo bonus, already
 *      gated + consumed by the caller for its own scope (per combat in a fight, per turn in the shop).
 */
export interface EchoExtraFireInputs { reaperExtras: number; beastRitualExtra: number; echoExtraAlways: number; firstEchoBonus: number }
export function foldEchoExtraFires(i: EchoExtraFireInputs): number {
  return i.reaperExtras + i.beastRitualExtra + i.echoExtraAlways + i.firstEchoBonus;
}

/** Shop tiers. 7 exists ONLY under the Summit rift — see `maxTierFor` in @game/sim, which is the
 *  single gate on whether a run can ever reach it. */
export type Tier = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type Side = 'player' | 'enemy';

/** Trigger names the effect system can subscribe to. */
/**
 * CELESTIAL ALIGNMENT (owner spec 2026-08-03) — the board splits into two halves around its CENTRE:
 * **Dawn** on the left, **Dusk** on the right, and the exact middle body is **Eclipse**, which counts as
 * BOTH. Derived from the board's SIZE and a minion's index, not from fixed slot numbers, so it re-centres as
 * minions arrive and leave: one minion alone is Eclipsed; an EVEN board has no Eclipse at all (everything
 * pairs off to a side). See `alignmentAt` in @game/sim.
 *
 * Alignment is a RECRUIT-PHASE property. It moves freely while you rearrange the shop board, then LOCKS at
 * the moment combat starts (frozen onto `BoardMinion.align`) — combat deaths never re-centre the board, so a
 * minion fights the alignment you built it with (owner ruling 2026-08-03).
 */
export type Alignment = 'dawn' | 'dusk' | 'eclipse';

export type GameEvent =
  | 'onPlay'
  /** CELESTIAL ORBIT: a card was PLAYED FROM HAND into a slot adjacent to this minion (owner ruling
   *  2026-08-03 — from hand only; not a summoned token, not a reorder that slides someone next to you).
   *  The arriving minion rides in the payload as `minion`; the orbiting watcher is `self`. */
  | 'orbit'
  /** CELESTIAL: fires when ANY Orbit on your board resolves — the board-wide watcher ("Whenever an Orbit
   *  triggers…"). `params.others: true` excludes the watcher's own Orbit (Orrery's "another Orbit"). The
   *  arriving minion rides as `minion`; the minion whose Orbit fired rides as `source`. */
  | 'orbitFired'
  | 'onSummon'
  | 'onDeath'
  | 'onRise' // a FRIENDLY minion returned via Rise — BOTH phases (owner 2026-09-09: Rise watchers fire on a shop Rise too, and a recruit-phase payout is permanent). Payload `{ minion, side }` = the risen body
  | 'onAttack'
  | 'onGainAttack' // a minion's Attack rose mid-combat (emitted by ctx.buff when the delta > 0) — Hunter
  | 'onGainStats' // Set 3 (2026-09-16): this minion gained Attack and/or Health in the SHOP, in hand or on the board (Handy Flame). Dispatched by the reducer's per-action stat diff; combat does not emit it yet.
  | 'onDamaged' // a minion took damage that landed (emitted by dealDamage) — Gryphon
  | 'friendlyDemonDealtDamage' // Set 2: a FRIENDLY Demon dealt combat damage (attack, retaliation, or incidental) — Impossible Todd / Leech / Axeman. A Ward-absorbed (0-damage) hit never reaches the emit, so it doesn't count.
  | 'onLoseDivineShield'
  | 'onConsume'
  | 'onKill'
  | 'startOfCombat'
  | 'avenge' // after X friendly minions have died in combat
  | 'minionSold' // Set 2: another minion was sold (Voicekeeper watches)
  | 'spellCastOnThis' // Set 2: a targeted spell resolved ON this minion (Mirrorwing / Runefire)
  | 'onBuy'
  | 'endOfTurn' // recruit phase: the turn ends (End Turn / timer hits 0)
  | 'battlecryTriggered' // recruit phase: a Battlecry just resolved (fires per Drakko repeat) — Karwind
  | 'cast' // a spell's own effect resolves (its chosen target is in the payload)
  | 'spellCast' // recruit phase: any spell was cast (for spell-tracking minions)
  | 'summonOverflow' // recruit phase: a summon couldn't fit on the full board (Flowing Monk)
  | 'goldSpent' // recruit phase: the player spent Gold — fires per threshold (Acid, Banksly)
  | 'cardsBought' // recruit phase: the player bought a card — fires per threshold (Korok, Banksly)
  | 'cardsPlayed' // recruit phase: the player PLAYED a card — the play-count twin of `cardsBought` (Mountainbond)
  | 'chooseOnePlayed' // recruit phase: the player played a CHOOSE ONE card specifically (Ruby Roach)
  | 'onSell' // recruit phase: this minion is sold (Hoard Whelp — get Gold, Beggy — get Rubies)
  | 'startOfTurn' // recruit phase: a shop turn begins — the symmetric twin of `endOfTurn` (Gemline Martyr)
  | 'onTribePlayed' // recruit phase: a minion of `params.tribe` was PLAYED from hand — board AND hand watchers (set 3 Spirits)
  | 'equip' // recruit phase: this minion GRANTS its Equipment — on play, and again at every Start of Turn
         // rebuild. Shout-shaped (it fires as the body enters play) but it is not a Shout: it re-fires on
         // the rebuild, and its payload is a grant to the PLAYER rather than an effect on the board.
  | 'equipmentActivated' // set 3 recruit phase (2026-09-18): the player ACTIVATED an Equipment from the slot — dispatched to BOARD bodies only (Rig); payload `{ minion, equipmentId }`
  | 'onGainCard' // recruit phase: a card was added to your hand via the conjure/grant path (Gangplank)
  | 'onRubyPlayed' // set 2 recruit phase: a Ruby was played on THIS minion (Ruby Broker → Gold, Resonance Idol → bounce)
  | 'rubyPlayedAnywhere' // Candle Conduit: a Ruby was played on ANY friendly minion (passive marker — the ruby paths scan for it; never dispatched through the bus)
  | 'onGetRuby' // set 2 recruit phase: you gained a Ruby (Candle Conduit → cast one on a random Kobold)
  | 'rubyCast' // set 2 recruit phase: a Ruby was cast — fires per threshold (Gemgorge Fiend: every 3 → Consume)
  | 'shopRefreshed' // set 2 recruit phase: the tavern was rolled (Hellrider counts refreshes)
  | 'passive' // declared but NEVER dispatched: marks a card whose effect is read by another system rather
  //  than fired by an event (Deepdelve Paragon — `playRubyOn` scans the board for it). Keeping it in the
  //  effects list means the card is still data-driven and greppable, instead of a card id hardcoded in core.
  | 'spellBought' // set 2 recruit phase: a Shop Spell was PURCHASED (Moonhowl Mentor teaches it to a Mage-Pup).
  //  Distinct from `onBuy`, which is minions only ("a spell isn't a minion") — widening onBuy would have
  //  changed what every existing buy-trigger sees.
  /** SET 3 CELESTIALS — the STARFORM shop token (owner design 2026-09-12). Recruit-only board watchers:
   *  `starformGained` fires whenever your Starform gains stats (Twin Star) — payload `starformAttack` /
   *  `starformHealth` carry the DELTA; `starformRemoved` fires when it leaves the Shop — consumed (Corona
   *  Devotee, the BUY into your left-most Celestial, or a Demon eating it) or collapsed (Nova Herald) — payload
   *  `starformReason` + the token's FULL stats at removal (Zenith-style payoffs). The Star Destroyer's silent
   *  exit never fires it (owner rules v2, 2026-09-13). See `sim/starform.ts`. */
  | 'starformGained'
  | 'starformRemoved'
  /** DUOS-ONLY CARDS (owner design 2026-10-30, `sim/duosTeam.ts`). Recruit-phase board watchers; passing only happens
   *  in the Shop. `passedCard`: YOU passed a card (payload `cardId`, `spell` when it was a Shop Spell).
   *  `teamPassedCard`: YOU or YOUR TEAMMATE passed a card (fires on both runs: the sender's at the pass, the receiver's
   *  when it lands). `teammateSold`: your teammate sold a minion (payload carries its stats). */
  | 'passedCard'
  | 'teamPassedCard'
  | 'teammateSold';

/**
 * Identifiers of registered effect primitives. Cards reference these by name
 * (data, not code). The combat simulator implements the combat-time set; the
 * run loop (`@game/sim`, M1) implements the recruit-time set. Grows as new
 * primitives are genuinely needed.
 */
export type EffectFactoryId =
  // combat-time (resolved inside simulate)
  // ── GIFTS (owner design 2026-08-26) + the shared one-per-tribe buff Great Pot uses ──
  | 'buffOnePerTribe'
  | 'giftShoutExtraTurn'
  | 'giftRoyalAllowance'
  | 'giftShopBuffGame'
  | 'giftIroncladFavor'
  | 'giftUnbridledMight'
  | 'giftRegalia'
  | 'giftGrandLarceny'
  | 'giftSpellDiscountTurn'
  | 'giftMinionDiscountTurn'
  | 'giftUpgradeDiscount'
  | 'giftTierAboveMinion'
  | 'giftSecondCalling'
  | 'giftPartingGifts'
  | 'deathrattleSummon'
  | 'deathrattleSummonOverflowBuff' // Nanon: Deathrattle — summon tokens; overflow buffs a tribe (Mech)
  | 'buffOnSummon' // Kennelmaster: when you summon a <tribe>, give it (base + Avenge accrual x step) x golden
  | 'deathrattleBuffTribe'
  | 'reAttackOnKill'
  | 'onKillBuffSelf' // on kill: buff self — permanent via Engraved
  | 'onKillBuffSpellPower' // on kill: permanently raise run-wide spell power +atk/+hp, carried back (Gnasher)
  | 'onKillGrantFreeRolls' // (dial) Slaughter — bank N free rerolls for next shop (carried back)
  | 'onKillGrantAttachmentRefreshes' // Moe: Slaughter — N free refreshes + N shops with a guaranteed Magnetic (carried back)
  | 'onKillGrantGold' // Bounty Bot: Slaughter — grant N Gold into the next shop (carried back)
  | 'onKillCastSpell' // Hoardbreaker Drake: Slaughter — cast a board-wide stat spell (Growth) in combat
  | 'rallyCastSpell' // Hoardbreaker Drake: Rally — cast that same board-wide stat spell on its own attack
  | 'rallyCastRandomStatSpell' // Spell Drummer: Rally — cast a random stat spell on a random friend + copy self to hand
  | 'avengeCastRandomStatSpell' // Spark Capacitor: Avenge — cast a random stat spell on your lowest-Health Mech
  | 'deathrattleDamageAll' // Deathrattle: damage every minion on both sides (Blaster)
  | 'deathrattleDestroyKiller' // Deathrattle: destroy the minion that dealt the killing blow (Jenkins & Fi)
  | 'deathrattleBuffTribeByTally' // Deathrattle: buff a tribe by +per per Deathrattle triggered this game (Grim)
  | 'scDamage'
  | 'scSplitDamage'
  | 'scAoePerTribe'
  | 'scArmBleed' // Bloodbinder: Start of Combat — arm Bleed (every N combat attacks, deal this minion's Attack to T random enemies)
  | 'scEngraveNeighbor' // Start of Combat: grant Engraved (EG) to the minion(s) adjacent to self (Taurus)
  | 'deathrattleBuffRandom'
  | 'deathrattleBuffAllRandomStat' // Deathrattle: coin-flip a stat, buff every friend +amount of it (Sporeling)
  | 'onFriendDeathBuffRandom'
  | 'rallyBuff' // Rally: when this attacks, buff your other minions (combat)
  | 'rallyGrantMagnetic' // Mechanical Jouster — Rally: when this attacks, add a random Magnetic Mech to hand
  | 'rallyProcDeathrattle' // Rally: when this attacks, fire your leftmost minion's Deathrattle first (Deathsayer)
  | 'deathrattleGrantSpell' // Deathrattle: add a spell to your hand after combat (Arcane Weaver)
  | 'deathrattleGetRubies' // Rune of Echoing Kobolds' graft (2026-09-25): Echo, get `count` Rubies (minted at the live Ruby line)
  | 'deathrattleBuffStarform' // Set 3 design pass — Rune of Stellar Echoes' graft: Echo: give your Starform +a/+h (combat: carried back via `gainStarform`)
  | 'deathrattleBuffHandTribe' // Echo: give the <tribe> minions IN YOUR HAND +a/+h — both phases; in combat it is permanent (R-HAND-02)
  | 'onRiseBuffSelfWard' // Set 3 Undead — Revenant: after a friendly minion Rises, this gains Ward and +a/+h (stacks)
  | 'onRiseBuffBoardAndHand' // Set 3 Undead — Rising Tide: when a friendly minion Rises, your minions on board AND in hand +a/+h
  | 'overflowBuffAllPermanent' // Set 3 Undead — Squatimus: a summon that does not fit → your minions +a/+h PERMANENTLY (both phases)
  | 'overflowGrowUndeadAura' // Set 3 Undead T7 — Ending (2026-10-23): a summon that does not fit → your run-wide Undead Aura +a/+h (both phases; combat carries it home)
  | 'overflowBuffRandomTribePerPlayed' // Set 3 Undead — Bicycle Bob: a summon that does not fit → a random OTHER friendly <tribe> +(a·(1+played))/+(h·(1+played)) PERMANENTLY, `played` = that tribe played this turn (both phases, 2026-09-18)
  | 'deathrattleBuffRandomTribe' // Set 3 Undead — Noggin: Echo — a random friendly <tribe> +a/+h (both phases)
  | 'onRiseSelfSummonToken' // Set 3 batch 2 — Rune of the Endless March graft: when THIS body Rises, summon a token (both phases)
  | 'deathrattleEquipmentFreeNextTurn' // Set 3 batch 2 — Rune of the Last Tool graft: Echo — this minion's Equipment costs 0 next turn (shop: run field; combat: a `questTrigger` carry-back)
  | 'battlecryDestroyForDiscover' // Set 3 Undead — Cage Breaker: Shout — destroy a friendly <tribe> (its Echo + Rise fire) to Discover a <tribe>; combat grants a random one
  | 'equipmentRiseThenDestroy' // Set 3 Undead — Deathfibrillator: give the target Rise, then destroy it (it returns)
  | 'avengeCastTribeAttack' // Set 3 Undead — Soul-Lantern Hierophant: Avenge (N) — cast Lantern of Souls (the Rally body, avenge-windowed)
  | 'battlecryBuffTribeImproving' // Scalechanter: Shout — buff a tribe by base + its improvements
  | 'onBattlecryImproveSelf' // Scalechanter: every N Shouts triggered, improve its own magnitude
  | 'deathrattleQueueNextSpellCopy' // Mushy: Echo — copy the first spell you cast next turn
  | 'battlecryArmGrimoire' // Living Grimoire: Shout — charge the first-spell multiplier
  | 'onBattlecryRearmGrimoire' // Living Grimoire: every 3 Shouts, recharge it
  | 'onMinionSoldCopyFirstOfTribe' // Voicekeeper: copy the first tribe minion sold each turn
  | 'minionSoldGrantSpell'         // Set 2 — Runic Archivist: every N minions sold, get a Shop spell
  | 'endOfTurnTriggerShouts'       // Set 2 — Moira (owner rework 2026-09-23): End of Turn, trigger every friendly Shout minion's Shout (was the two neighbours only)
  | 'onRallyPlayRubiesTribe'       // Set 2 — Mineral Master: any friendly Rally plays Rubies on your tribe
  | 'onRallyBuffOnePerTribe'       // Paragon: any friendly Rally buffs one minion of every type, permanently (`permanent: false` → for the fight only, and `selfOnly: true` → own Rally only, not a watcher: Standard Bearer)
  | 'onSpellCastOnThisRecast' // Mirrorwing Hatchling: the first spell on this each turn casts again
  | 'onSpellCastOnThisSpreadAdjacent' // Runefire: it also casts on adjacent Dragons
  | 'onSpellCastOnThisSpreadRandom' // Reflector (Yirin): it also casts on one random other friendly minion
  | 'onRubyPlayedSpreadAdjacent'
  | 'onRubyPlayedSpreadRandom' // Runefire: a RUBY played on it also lands on adjacent Dragons
  | 'scTriggerTribeShouts' // Thunderous Sovereign: Start of Combat — trigger your tribe's Shouts
  | 'rallyTriggerLeftmostTribeShout' // Chorus Drake: Rally — trigger your left-most other Dragon's Shout
  | 'onSpellCastBuffRandomTribe'
  | 'onSpellCastPlayRubiesAdjacent' // (retired 2026-09-18 — Livewire moved to the random form below; kept for saved replays)
  | 'onSpellCastPlayRubiesSelfAndRandomTribe' // Livewire (owner rework 2026-09-18): a Shop spell casts Rubies on this AND `others` random OTHER `tribe` minions
  | 'summonBuffTribeAsym' // Groveweaver: a summoned tribe minion gets +atk/+hp at the current magnitude
  | 'onSpellCastImproveSummon' // Groveweaver: each spell cast improves that grant
  | 'battlecryCastNamedSpell' // Facetbound Martyr — cast a named Shop spell N times (recruit)
  | 'grantRandomChooseOne' // Flagrunner / Prismpick Artificer — a random Choose One card to hand
  | 'discoverChooseOne' // Prismatic Pick (branch 1, 2026-09-09) — Discover a Choose One card (minion or spell)
  | 'discoverRuby' // Prismatic Pick (branch 1, Ruby batch 2026-09-24) — Discover a Ruby: 3 of the 5 special types
  | 'onGetRubyRandomRuby' // Gem Sage (Ruby batch 2026-09-24) — when you get a Ruby, also get `count` random Rubies (never re-triggered by a Sage's own grant)
  | 'getRandomRubies' // Ruby Shipment (Ruby batch 2026-09-24) — get N RANDOM Rubies, each drawn separately from all six types
  | 'battlecryPlayRubiesRandomTribe' // Shardluck (Ruby batch 2026-09-24) — play N Rubies, each on a random friendly `tribe` minion
  | 'onSummonCardPlayRubiesSelf' // Gemheart Legionnaire (Ruby batch 2026-09-24) — when a friendly `cardId` is summoned, play N permanent Rubies on this
  | 'dealtDamageSummonToken' // Impossible Todd (owner balance 2026-10-10): "Pummel (20): Summon an Imp. (Once per combat.)" - the shared damage meter with a summon body: each payout summons `params.count` (x2 gilded) `params.tokenId` beside the body through `ctx.summon`, capped by `params.maxPerCombat` (default 1). Zapdash (owner 2026-10-27) adds a `params.rubies` rider: that many plain Rubies (x2 gilded) cast on each token that landed; with the rider Gilded doubles the Rubies, not the bodies
  | 'endOfTurnDemonsConsumeShop' // Hydraskus (owner add 2026-10-10): End of Turn, EVERY friendly `params.tribe` minion (left to right) consumes a random Shop minion, one End-of-Turn tick each (`eotTickCount`); gilded eaters gain double (`times`)
  | 'dealtDamageGetRandomSpell' // Tauntbreaker (owner 2026-10-03): "Pummel (25): Get a random Shop Spell. (Once per combat)" — the shared damage meter with a random-Shop-Spell body (`grantRandomSpell`, x2 gilded), capped by `params.maxPerCombat` (default 1)
  | 'dealtDamageGetRandomRuby' // Kobe (Ruby batch 2026-09-24): "Pummel (15): Get a random Ruby. (Twice per combat)" — the shared damage meter with a random-Ruby body (`grantRandomRubies`, x2 gilded), capped by `params.maxPerCombat`
  | 'chooseOnePlayedPlayRubies' // Ruby Roach — a Choose One play casts Rubies on your board
  | 'armChooseBoth' // Dealer — arm THIS body's own first-Choose-One latch (per instance, not a run counter)
  | 'grantChooseBothCharges' // Dealer / Prismpick Artificer — the next N Choose Ones resolve both branches
  | 'battlecryCastTaughtSpell' // Mage-Pup: Shout — cast the spell this token was taught
  | 'grantMagePupTaught' // Moonhowl Mentor: a Shop Spell was bought — mint a Mage-Pup taught that spell, NOW
  | 'battlecryGrantBeastHunt' // Elderhorn (Hunt): your Beast Rallies + Slaughters fire an extra time
  | 'battlecryGrantBeastRitual' // Elderhorn (Ritual): your Beast Echoes fire an extra time
  | 'rallySpreadTribeBuff' // Sunmane Herald: Rally — buff your tribe AND graft this rally onto them
  | 'scSummonOnlyTribeAura' // Denkeeper Oona: minions you summon in combat enter buffed
  | 'rallyProcLeftmostEcho' // Echohorn Stag: Rally — trigger your left-most friendly Echo
  | 'deathrattleSummonRandomTribe' // Menagerie Mammoth: Echo — summon N random minions of a tribe
  | 'deathrattleSummonRandomTribeSetStats' // Bullseye: Echo — summon a random tribe minion set to fixed stats
  | 'onSummonTribeBuffFlat' // Beardsley: combat-only — a summoned tribe minion gets a flat +atk/+hp
  | 'avengeSummonImps' // Endless Overseer: Avenge (X) — summon N Imps with Taunt + Ward
  | 'avengeSummon' // Dunkey: Avenge (X) — summon a cardId (golden → gilded), no immediate attack
  | 'deathrattleBuffNextSummon' // Wolvie: Echo — the next Beast summoned this combat gets +atk/+hp (one-shot)
  | 'deathrattleBuffRightmostSlot' // Right Hand Hank: Echo — carry-back buff the right-most Shop slot
  | 'goldSpentBuffRightmostSlot' // Feastmaster Vhal: every N Gold spent, buff the right-most Shop slot
  | 'battlecryGrantSpellPowerRun' // Set 2 — Coppercoat Spellsword (Choose One): permanently raise run-wide spell power
  | 'endOfTurnCopyNeighbour' // Set 2 — Bellringer Voss: every N turns, a plain copy of the board neighbour(s) to hand
  | 'deathrattleSummonRandomTier' // Set 2 — Gravelight Acolyte (Echo): summon N random minions of an exact tier
  | 'summonImps' // Set 2 — Imp Wrangler: summon N Imps
  | 'rallySummonImpBuffImps' // Errand Fiend (2026-08-04): Rally — summon an Imp AND enchant your Imps +1/+1
  | 'deathrattleSummonRandomHandMinion' // Rope Wrangler (2026-08-04): Echo — summon a random minion FROM YOUR HAND (consumed)
  | 'rallyImpsAttackNow' // Set 2 — Riot Caller (Rally): your N left-most Imps attack immediately
  | 'onTribePlayedConsumeShop' // Set 2 — Chipper: playing a Demon makes a friendly Demon eat a Shop minion
  | 'onImpDeathSummonImp' // Set 2 — Endless Overseer: your first N Imp deaths each summon an Imp
  | 'onImpAttackSummonCopy' // Set 2 — Malphas (Legion): an attacking Imp summons a copy
  | 'endOfTurnEndDemonsConsumeSides' // Set 2 — Malphas (Feast): the end Demons eat their side of the row
  | 'onShopRefreshConsume' // Set 2 — Hellrider: every N refreshes, eat the right-most Shop minion
  | 'avengeImproveSummonBuff' // Set 2 — Broodwright: Avenge improves its own summon grant
  | 'onSummonImpBuff' // Set 2 — Broodwright: an Imp you summon gains +X/+Y (improvable via summonBonus)
  | 'scFillWithImpsAndBuff' // Set 2 — Legion Shepherd: fill the warband with Imps, then buff Imps per one summoned
  | 'onImpAttackBuffImps' // Set 2 — Rouge Rogue: an Imp attacking buffs your Imps, escalating
  | 'battlecryConsumeShopRandom' // Set 2 — Cinder Clerk: Shout — consume a random Shop minion
  | 'consumeShopRightmost' // Set 2 — Demon Horse / Hellrider: consume the right-most Shop minion
  | 'battlecryTargetConsumesShop' // Set 2 — Appetite Agent: the TARGET consumes N Shop minions
  | 'buffShopPermanent' // Set 2 — Contract Butcher / Soul Defiler: permanent buff to minions bought from the Shop
  | 'buffRightmostSlotPermanent' // Set 2 — Market Tormentor (Shout): the right-most Shop SLOT is buffed for the run
  | 'endOfTurnGainRightmostShopStats' // Set 2 — (legacy Bob Blart) gain the right-most shop minion's stats (no consume)
  | 'onShopRefreshAddToShop' // Set 3 — Indy: every N refreshes (per-instance meter), add a named card (the Golden Monkey token) to the Shop (recruit)
  | 'onShopRefreshGainRightmostShopStats' // Set 2 — Hellrider: every N refreshes, gain the right-most Shop minion's stats (no consume)
  | 'avengeGrantRandomTribeMinion' // Set 2 — Grobbus: Avenge (X) — get a random minion of a tribe
  | 'scBuffTribe' // Set 2 — Transcendant: Start of Combat, buff every friendly minion of a tribe
  | 'scBuffRandomTribePerAle' // Set 2 — Drunken Oaf: SoC buff a random tribe minion, once + once per Ale cast this turn
  | 'spellCopyTargetExact' // Copycat (rune gift): an EXACT copy of the target friendly minion, to hand
  | 'endOfTurnBuffSpellsAndImps' // Set 2 — Void Curator: buff your spells and Imps
  | 'onConsumeGoldFlat' // Set 2 — (legacy) the first consume each turn pays a flat Gold amount
  | 'onOtherDemonConsumeEcho' // Set 2 — Avarice Incarnate: another Demon's Shop consume makes Avarice consume too + Gold
  | 'spellCastDemonConsumesShop' // Set 2 — Baal: every N spells, a friendly Demon consumes a Shop minion
  | 'endOfTurnNeighboursConsumeShop' // Set 2 — Feastmaster Vhal: adjacent minions each consume N Shop minions
  | 'onBattlecryBuffTribeAdjacentMore' // Karwind: Shout triggers buff your tribe; neighbours get more instead
  | 'onSummonTribeBuffThenDouble' // Set 2 — King Oona: a summoned Beast gets +1/+1, then doubles (gilded: triples)
  | 'onSummonTribeBuffImproveSelf' // Set 2 — Menagerie Mammoth: a summoned Beast gets +N Attack; the grant improves permanently
  | 'deathrattleImpsOverflowGrant' // Set 2 — Legion Shepherd: Echo summon Imps; each overflow buffs your Imps everywhere
  | 'scGrantRightmostEcho'         // Set 2 — Endless Overseer: graft an Imp-summoning Echo onto your right-most minion
  | 'endOfTurnSelfAndNeighboursConsume' // Set 2 — Feastmaster Vhal: this minion + adjacent Demons each eat
  | 'rallyBuffShopPermanent' // Set 2 — Demon Horse: Rally buffs Shop minions permanently
  | 'deathrattleBuffShopPermanent' // Set 2 — Malphas Echo: death buffs Shop minions permanently
  | 'rallyBuffSelf' // Set 2 — Cinderchef: Rally gains +atk/+hp (`repeatPerShopSpell`: once, then again for each Shop spell cast this turn; `perShopSpell`: for each)
  | 'rallyCastNamedSpell' // Set 2 — Flamebeat Drake: Rally casts a named spell (Dragonflame)
  | 'rallyCastNamedSpellOnRight' // Set 3 Choosey Dragon (owner 2026-10-27): Rally casts a named TARGETED spell (Tribes Choice) on the minion to its right (both phases; golden twice)
  | 'onTribeAttackCastNamedSpell' // Set 2 — Warflame: a friendly Dragon attacks → cast a named spell (Dragonflame)
  | 'rallyGrantRandomShoutMinion' // Set 2 — Roarcollector: Rally adds a random Shout minion to hand
  | 'rallyTriggerTribeShouts' // Set 2 — Embercrest: Rally re-triggers your Dragon Shouts
  | 'rallyTriggerOwnShout' // Ancients × the Auctioneer (War): a grafted "Rally: trigger this minion's Shout"
  | 'spellBuffRandomPerTribe' // Set 2 — Dragonflame: buff a friendly, repeat per Dragon (random)
  | 'spellBuffHealthGrantFlurryDragon' // Set 2 — Flutter: +Health; a Dragon also gains Flurry
  | 'onRallyProcLeftmostEcho' // Set 2 — Hawkus: any friendly Rally triggers your left-most Echo
  | 'scTriggerLeftmostEchoes' // Set 2 — Spots: Start of Combat triggers your N left-most Echoes
  | 'spellCastBuffImps' // Set 2 — Rouge Rogue: a Shop spell buffs your Imps everywhere
  | 'rallyGrantSpellPower' // Set 2 — Chorus Drake: Rally raises Shop-spell power
  | 'onBattlecryBuffSelf' // Set 2 — Embermouth Whelp: a triggered Shout grows this minion
  | 'onBattlecryCastNamedSpell' // Firebird (owner batch 2026-10-07): a triggered Shout CASTS a named spell (Dragonflame), both phases
  | 'orbitBuffArriver' // Celestial ORBIT: buff the minion that just landed next to this one
  | 'orbitBuffRandomFriend' // Orbiting Familiar: buff a RANDOM friendly minion (not the arriver)
  | 'orbitSellValue' // Starpath Vendor (Dawn): this minion gains sell value, capped
  | 'orbitBuffAlignedCelestials' // Constellation Tender: buff your DAWN or DUSK Celestials
  | 'orbitBuffLowest' // Equinox Channeler: buff your lowest-Attack / lowest-Health minion
  | 'orbitGrantSpellPower' // Star Cartographer: improve your Shop spells
  | 'orbitCastSpell' // Worldseed Gardener: cast a named spell on the cadence
  | 'orbitCopyFirstSpell' // Spellwheel Savant (Dawn): copy the turn's first Shop spell
  | 'onOrbitBuffShopRightmost' // Astral Shopkeeper: after N orbits anywhere, buff the right-most Shop offer
  | 'onOrbitBuffAll' // Worldline Weaver: whenever an Orbit triggers, buff your whole board
  | 'onOrbitBuffShop' // Orrery: whenever ANOTHER Orbit triggers, buff the Shop
  | 'scGainKeyword' // Twilight Sentinel: Start of Combat — gain a keyword (align-gated halves)
  | 'orbitGainArriverBonus' // Horizon Collector: take the arriver's bonus stats (+ pass one axis along)
  | 'triggerAdjacentOrbits' // Astral Relay: fire the Orbits either side of this minion, with no arrival
  | 'orbitBuffCelestialsPerBuffStack' // Celestial Crucible: pay per stack of Shop buffs on the arriver
  | 'orbitDevourArriver' // Constellation Broker / Orrery: destroy the arriver, hand on its bonus stats
  | 'orbitBuffSelf' // Celestial ORBIT: this minion grows when something lands next to it
  | 'scBuffSelf' // Celestial — Daybreak Acolyte: Start of Combat, this minion gains stats (align-gated halves)
  | 'rallyBuffCelestials' // Celestial — Equinox Duelist (Dawn Rally): buff your Celestials
  | 'deathrattleBuffCelestials' // Celestial — Equinox Duelist (Dusk Echo): buff your Celestials
  | 'battlecryGetRubies' // Set 2 — Veinbreaker (Choose One): mint N Rubies
  | 'battlecryPlayRubiesAll' // Set 2 — Frenzied Excavator: play a Ruby on every friendly minion
  | 'spellCastBuffAll' // Set 2 — Scalechanter: each Shop spell gives your whole board +Attack
  | 'battlecryGrantShoutDragon' // Set 2 — Commander Warpath: get a random Dragon that has a Shout
  | 'onTribeAttackBuffAttacker' // Set 2 — Traveling Skald: a friendly Dragon that attacks gets +2/+1
  | 'rallyGrantKeywordRandomTribe' // Raven: Rally — give a random other friendly Beast a keyword (Execute)
  | 'avengeGrantKeywordRandomTribe' // Tort: Avenge (X) — give a random other friendly Beast a keyword (Execute)
  | 'onTribeAttackBuffAttackerAndSelf' // Beev: when a friendly Beast attacks, buff it and this
  | 'onSummonBuffTribeAll' // Flo Rida: when you summon a Beast, buff your Beasts
  | 'onFriendlyDemonDamageBuffSelf' // Set 2 — Impossible Todd / Leech / Axeman: buff self (and maybe Imps) when a friendly Demon deals damage
  | 'onFriendlyDemonDamageBuffTribe' // Set 2 — Ruinous Lord (2026-10-10): when a friendly Demon deals damage, give your living `tribe` minions +a/+h for this combat
  // ── CASCADES, DEMONS + DRAGONS (owner batch 2026-11-29) ──
  | 'equipmentDemonConsumesShopTarget' // Napkin (Fine Dining): a random friendly Demon Consumes the AIMED Shop minion (`payload.offerUid`; none aimed = a random one). Shop only
  | 'equipmentTargetConsumesShopAll' // Soul Jar (Jargus): the aimed friendly Demon Consumes every minion standing in the Shop. Shop only
  | 'equipmentDiscoverShopSpellOfTier' // Hoard (Keeper Crumb): Discover a Shop spell of exactly your Shop tier (`count` Discovers). Shop only
  | 'onConsumeBuffOthers' // Feast Master: `onConsume` by a friendly `tribe` eater, give your OTHER board minions +a/+h (Shop: Consume is a Shop action)
  | 'onFriendlyDamagedBuffImps' // Angie (Season 1 Demon, 2026-12-21): `onDamaged` on ANY friendly minion (itself included, a landed hit), your Imps +a/+h run-wide (`grantImpAura`); gilded x2 (both phases)
  | 'whenAttackedGiveAttackAdjacent' // Vault Lord (owner planner 2026-12-23): MARKER (`on: 'passive'`) the attack resolver runs when a swing is aimed at this body: both living neighbours gain the attacker's current Attack (x2 golden), combat-only
  | 'whenAttackedSummonDecoy' // Isaac (Season 1 Demon, 2026-12-21): MARKER (`on: 'passive'`) the attack resolver runs when an enemy swing is aimed at this body: summon `count` `tokenId` (default Imp) with Decoy, which then takes that swing (combat)
  | 'onFriendlyDamagedBuffVictim' // Backdraft (rework 2026-11-30): `onDamaged` on ANY friendly minion (itself included, any source), THAT minion +a/+h PERMANENTLY, before the hit's death check (both phases)
  | 'onTribeDeathDamageRandomEnemy' // Backdraft (rework 2026-12-10): `onDeath` of ANOTHER friendly `tribe` minion, this deals `amount` to `targets` (x2 Gilded) different random enemy minions (combat; the Shop has no enemies)
  | 'onTribeDamagedRetaliate' // Tyrant: `onDamaged` on a friendly `tribe` minion, THAT minion deals `amount` to `targets` random enemy minions; never triggered by this effect's own damage (combat; the Shop has no enemies)
  | 'afterAttackDamageAllEnemies' // Pit Lord: passive marker read by `simulate` after one of this body's swings resolves, it deals `amount` to every enemy minion (combat)
  | 'deathrattleCastNamedSpellOnRandomTribe' // Spark: Echo, cast the named spell for real on a random other friendly `tribe` minion (both phases; golden twice)
  | 'rallyCastNamedSpellOnSelf' // Sparkscale: Rally, cast the named spell for real on this minion (both phases; golden twice)
  | 'tribeHealthGainAlsoAttack' // Flashover (evolved): passive marker read where stat gains land (`ctx.buff`, `addBuff`), a board `tribe` minion that gains Health gains that much Attack (both phases; golden double)
  | 'onBattlecryBuffSelfImproving' // Sunscale: `battlecryTriggered`, this gains +(a + its improve tally)/+(h + tally) (both phases; golden doubles)
  | 'cardsPlayedImproveSelf' // Sunscale: `cardsPlayed` every N, raise this copy's improve tally (`summonBonus`) by the step (Shop: cards are played there)
  | 'scPlayRubiesSelfAndAdjacentTribe' // Set 2 — (Kobe's pre-2026-09-18 Start of Combat form): play N permanent Rubies on self + adjacent same-tribe
  | 'onDamagedPlayRubiesSelfAndAdjacentTribe' // Set 2 — Kobe (owner rework 2026-09-18): when THIS takes damage, play N permanent Rubies on self + adjacent same-tribe
  | 'rallyPlayRubiesSelf' // Set 2 — Boulderdash (Rally): play N permanent Rubies on itself
  | 'rallyPlayRubiesAll' // Set 2 — Blazer (Rally): play a permanent Ruby on all your minions
  | 'onSellGetRubies' // Set 2 — Beggy (onSell): get N Rubies when this is sold
  | 'onSellMultiplySpellPower' // Set 2 — Spellmaiden (onSell, 2026-11-23): multiply the run's Shop spell power (`spellBonus`)
  | 'startOfTurnGetSpellImproveRubies' // Set 2 — Gemline Martyr (Start of Turn): get a Veinstorm + improve your Rubies
  | 'goldSpentBuffRandomTribe' // Set 2 — Billings (goldSpent): give N random friendly tribe minions +atk/+hp
  | 'onGainCardBuffTribe' // Set 2 — Gangplank (onGainCard): a card added to hand buffs a friendly tribe minion
  | 'minionSoldConsumeRightmost' // Set 2 — Grevlin & Co. (minionSold): every N sells, a Demon consumes the right-most Shop minion
  | 'onConsumeBuffShop' // Set 2 — Enigma (onConsume): when you consume a minion, buff Shop minions for this turn
  | 'deathrattleDamageAllExceptTribe' // Set 2 — Fel Spikes (Echo): deal N to all minions except FRIENDLY <tribe>
  | 'rallyDamageAllExceptTribe' // Set 2 — Gasket (Rally): deal N to all minions except FRIENDLY <tribe> (Fel Spikes' spray)
  | 'deathrattleGrantWardRandom' // Set 2 — Lastlight: Echo — give N friendly minions Ward
  | 'onConsumeSelfGrantSpell'
  | 'spellPlayRubiesAll' // Ruby Excavation: play N Rubies on every friendly minion
  | 'spellGainSpellPower' // Quick Study (spell): permanently raise the run's spell power
  | 'spellDecoyNextCombat' // Decoy Sigil: bank a next-combat Training Dummy slot-filler
  | 'spellStealShop' // Deep Delve Writ / Ironclad Requisition: take Shop offers into hand for free
  | 'spellTargetConsumesShop' // Cupcakes: the targeted Demon Consumes N random Shop minions
  | 'deathrattleSummonGolemsWithRuby' // Geode Guardian: summon N Gemheart Golems with Taunt + play Rubies on them
  | 'rallyCastShopBuffSpell' // Ashen Broodlord: Rally casts a Staff of Guel (permanent tavern-buy buff)
  | 'spellSkeletonsNextCombat' // Overflowing Crypt (Set 3, 2026-10-23): bank a next-combat "Start of Combat: summon N Skeletons"
  | 'spellWeakenNextCombat' // Weaken: bank a next-combat "set a random enemy to 1 Health" // Set 2 — Ashen Broodlord: when THIS consumes, get a Shop spell
  | 'rallyBuffSelfPerTribe' // Packstrider: Rally — buff self per friendly tribe minion
  | 'avengeCopyLeftmostHandSpell' // Vault Curator: Avenge — copy the left-most spell in your hand
  | 'avengeBuffSpellPower' // Ashen Broodlord: Avenge — improve your spells (spell power)
  | 'onSpellCastFirstBuffSelf' // Ashscribe Whelp: the first spell each turn permanently grows this
  | 'onSpellCastSecondCopyFirst' // Spellkeeper Drake: your 2nd spell each turn copies the 1st
  | 'endOfTurnRecastFirstSpell' // Runic Archivist: End of Turn — re-cast this turn's first spell
  | 'battlecryGrantShoutExtra' // Orivax (Chorus): your Shouts trigger an additional time
  | 'battlecryGrantFirstSpellMult' // Orivax (Spellweave): first spell each turn casts N times
  | 'battlecryGrantTribeAndSpell' // Traveling Skald: Shout — a random tribe minion AND a random spell
  | 'battlecryGrantRandomSpell' // Hoard Chronicler: Shout — add random Tavern spells to hand
  | 'battlecryCopyCastSpell' // Recaller: Shout — copy the first/last spell you cast this turn
  | 'endOfTurnCopyCastSpell' // Spellvault Drake: End of Turn — the same copy, on the EoT beat
  | 'battlecryBuffOtherTribe' // Embermouth Whelp: Shout — buff one OTHER friendly of a tribe
  | 'deathrattleGrantMagnetic' // Deathrattle: add a random Magnetic minion to your hand after combat (Junkyard Titan)
  | 'deathrattleBuffSpellPower' // Deathrattle: permanently raise the run-wide spell power (+atk/+hp to spells), carried back (Skullblade)
  | 'deathrattleBuffCardTypeRunWide' // Deathrattle: permanently buff a card type run-wide (board/hand/future), carried back (Grave Knit)
  | 'deathrattleFillTribe'
  | 'avengeBuff' // Avenge (X): after X friendly deaths, buff self (combat)
  // Mechs — Divine Shield walls + shield-break payoffs (resolved in combat)
  | 'scTribeBuffPerAle' // Bucky: Start of Combat — buff your tribe +A/+H per Dwarven Ale cast LAST turn
  | 'scCastLeftmostHandSpell' // Quil: Start of Combat — cast the left-most spell in your hand on adjacent Beasts
  | 'deathrattleCastLastSpell' // Sporebat: Echo — cast the run's LAST-cast Shop spell on a random friendly Beast
  | 'rallyCastRandomTargetedSpell' // Badgington: Rally — cast a random targeted spell on another friendly Beast + copy to hand
  | 'deathrattleTriggerAdjacentRally' // Scavvers: Echo — trigger an adjacent minion's Rally
  | 'rubyBounceExtra' // Candle Conduit (passive marker): every Ruby played on your side bounces to 1 more minion
  // Trouble (passive marker, set 3): when a Ruby is cast on ANOTHER friendly minion, cast that many on
  // this. Scanned in `playRubyOn` like the bounce above, never dispatched through the bus.
  | 'rubySelfCastPerOtherRuby'
  | 'avengeCastRandomHandSpell' // Menagerie Mammoth: Avenge (N) — cast a random spell from your hand (kept, not consumed)
  | 'scGrantSpellCastExtra' // Runebloom Matriarch: Start of Combat — your Shop Spells cast N extra times this fight
  | 'scGrantShieldTribe'
  | 'scGrantReborn' // Gravewarden: Start of Combat — give a friendly Undead (not self) Rise; golden two
  | 'grantEquipment' // the `equip` factory: hands the player the Equipment named by `params.equipmentId`
  | 'equipmentRubyDuel' // Dueling Rubetta's — improve your Rubies, then Ruby your end Kobolds
  | 'equipmentSpellPowerAndStatSpell' // Spell Generator (Rune of the Wise Armory, 2026-10-07): +A/+H spell power, then a random stat-granting spell to hand
  | 'equipmentBuffTarget' // Bloodpot: one Equipment TRIGGER — +atk/+hp onto the chosen friendly minion
  | 'equipmentCastSpell' // an EQUIPMENT SPELL: casts its named Shop spell through the real cast pipeline
  | 'equipmentSetStats' // Titan Hammer: SETS the target's stats rather than adding to them
  | 'deathrattleGrantShield'
  | 'onShieldBreakGrantShield'
  | 'onShieldBreakDamage'
  | 'onShieldBreakBuffAll'
  | 'onLoseWardOnceBuffSelfRegain' // Set 3 Dwarves — Foamguard: the first time THIS loses Ward each combat, gain +a/+h and Ward
  // Demons — Consume / destroy (combat-resolved half)
  | 'scDestroyHighestAttack'
  | 'scGrantEnemyTaunt' // Arena Heckler: Start of Combat — give the enemy's rightmost minion Taunt; golden the two rightmost
  | 'scSummonCopy' // Mirrorhide Rhino: Start of Combat — summon a copy of this minion's current body; golden two
  | 'scTribeBuffPerSpell' // (legacy) Start of Combat — buff a tribe +N/+N, +M per spell cast this turn
  | 'scTribeBuffPerProgress' // Runescale Drake (legacy): Start of Combat — buff a tribe +N/+N, +1 per spell cast while this was on board
  | 'scTribeBuffPerSpellImproving' // Runescale Drake: Start of Combat — buff a tribe by (rate × spells cast this turn), rate improves every N spells on board
  | 'scTribeBuffPerPlayed' // (retired dial) Start of Combat — buff Beasts +N/+N, +M per Beast played this turn
  | 'scTribeBuffImproving' // Pack Leader: Start of Combat — buff Beasts +M/+M (base + accrued), improve permanently
  // recruit-time (resolved by @game/sim, baked into stats before combat)
  | 'battlecryBuffTribe'
  | 'battlecryBuffTarget' // Twilight Emissary: Battlecry — buff a CHOSEN friendly minion +atk/+hp (targetTribe-restricted)
  | 'battlecrySummon'
  | 'buffOnBuy'
  | 'buffBoardOnBuy' // On buy: buff your whole board (Brightwing Broker)
  | 'battlecryGrantKeyword'
  | 'battlecryGrantSummonEcho' // Runic Beetle (2026-11-29): Shout — graft "Echo: summon <token>" onto a chosen friendly minion
  | 'battlecryGainRandomMinion' // Battlecry: add a random minion of a tier to your hand (Buddy Buddy)
  | 'battlecryDiscoverSpell' // Battlecry: Discover a spell (golden: grants the pick + a second random spell) (Black Belt Brian)
  | 'onBattlecryBuffTribe' // when any Battlecry resolves, buff your tribe (Karwind)
  | 'onBattlecryBuffFodder' // when any Battlecry resolves, permanently buff the Fodder card type run-wide (Bane)
  | 'battlecryBuffFodder' // The Godfodder (Choose One): Battlecry — buff the Fodder card type +atk/+hp run-wide
  | 'battlecryBuffSpellPower' // Battlecry: permanently raise the run-wide spell power (+atk/+hp to spells) (Cinderwing Matron)
  | 'endOfTurnBuff' // End of Turn: buff self (recruit)
  | 'endOfTurnMagnetizeMechs' // End of Turn: merge a token's stats into N friendly Mechs (Combinator)
  | 'buffFodderEverywhere' // End of Turn: buff the Fodder card type for the whole run (Ritualist)
  // Demons — Consume (recruit-resolved half)
  | 'addTavernFodder' // Maw of the Pit (End of Turn): queue Fodder into the next tavern
  | 'addFodderNextShops' // Soulfeeder (Shout): queue Fodder across the next N shops (fodderSchedule)
  | 'deathrattleAddFodder' // Burial Imp: Deathrattle queues Fodder into your next tavern, carried back (Demon)
  | 'deathrattleBuffFodder' // Burial Imp: Deathrattle permanently buffs your Fodder +atk/+hp, carried back (Demon)
  | 'avengeAddFodder' // Pit Supplier: Avenge (N) queues a Fodder into your next shop, carried back (Demon)
  | 'avengeGrantSpellPower' // Spell Appraiser: Avenge (N) permanently raises run-wide spell power, carried back
  | 'avengeImproveSummon' // Kennelmaster: Avenge (X) permanently improves its summon buff
  | 'avengeMaxGold' // Soulsman: Avenge (X) raises your max Gold by 1, carried back (Undead)
  | 'scConsumeWeakestBuffDemons' // (retired from Speed Demon) Start of Combat — consume your weakest minion, Demons gain % of its stats
  | 'scBuffAlliesPctSelf' // Speed Demon: Start of Combat — give every other friendly minion %-of-self's stats (golden doubles the %)
  | 'rallyGrantNamedCard' // Roarcollector (owner 2026-12-10): Rally — get `cardId` (Help Wanted), golden 2 (both phases)
  | 'rallyGrantSelfCopy' // Herald of the Apocalypse: Rally — add a copy of this minion to your hand (golden 2 per attack)
  | 'scEngraveAll' // Taurus the Truth Bringer: Start of Combat — Engrave ALL your minions (triggers first) (neutral)
  | 'rallyGiveHealthToDragons' // Chimerus: Rally — give this minion's Health to 2 friendly Dragons (Dragon)
  | 'rallyGrantSpell' // Perfect Core: Rally (on-attack) — add a random spell to hand after combat (Mech)
  | 'rallyBuffAttachments' // Chorus Engine: Rally — buff your Magnetic ("Attachment") minions +atk/+hp in combat (Mech)
  | 'onKillGrantMagnetic' // Chorus Engine: Slaughter (on-kill) — add a random Magnetic minion to hand after combat (Mech)
  | 'avengeBonusGold' // Bone Taxer: Avenge (X) grants +amount Gold into your next shop, carried back (Undead)
  | 'deathrattleMaxGold' // Bone Taxer: Echo — permanently raise your max Gold by +amount, carried back (Undead)
  | 'avengeGrantSpell' // Arcane Weaver: Avenge (X) adds a copy of a spell to your hand after combat (Dragon)
  | 'deathrattleGrantReborn' // Mumi: Deathrattle — grant a random friendly Undead Rise (Undead)
  | 'deathrattleBuffAll' // Sporeling: Deathrattle — give all friendly minions +atk/+hp (Undead)
  | 'battlecryTriggeredOwnDeathrattle' // Sporeling: every Battlecry you trigger procs this minion's own Deathrattle (counts toward the tally)
  | 'avengeGiveAttack' // Stuntdrake: Avenge (X) hands this minion's Attack to N friends (Dragon)
  | 'endOfTurnGrantTribe' // Frontdrake: every N End-of-Turns, conjure a random minion of a tribe to hand (Dragon)
  | 'endOfTurnGrantRandomTierCard' // Hoard Whelp: End of Turn — conjure a random Tier-N card (spell OR minion) to hand
  | 'onFriendlyAttackBuffTribe' // Raptor: when another friendly minion of a tribe attacks, buff it (Beast)
  | 'onFriendlyAttackPlayRubies' // Portsmith: when a friendly minion of a tribe attacks, cast permanent Rubies on it
  | 'onAllyAttackBuffAll' // Crypt Drake: when any ally attacks, buff your minions — improving every N attacks
  | 'onAllyAttackCastGrowth' // Taragosa: when any ally attacks, cast Growth (+atk/+hp to all friends); golden ×2
  | 'onGainAttackBuffAll' // (legacy) when this minion's Attack rises, buff your minions' Health
  | 'onGainAttackBuffImproving' // Hunter: when this gains Attack, buff your minions +M/+M (scaling per-instance)
  | 'battlecryDiscoverMinion' // Sea Urchin: Battlecry — Discover a minion of a tribe (Beast)
  | 'onConsumeBuffSelf'
  | 'onConsumeGrantSelfKeyword'
  | 'onConsumeShieldNextCombat' // Maw of the Pit: on consume, gain a Divine Shield for the next combat only
  // Spells (recruit-resolved): a spell's own effect, and minions that cast spells
  | 'spellBuffTargetAndNeighbours' // Beefy: buff the chosen minion AND its two neighbours
  | 'spellMarkPartingCry'
  | 'spellMarkClosedCasket'
  | 'spellSolidGround'
  | 'spellContainFirstEnemySummon'
  | 'spellStolenInitiative'
  | 'spellGambleTierPull' // Gamble: roll 1-6, get a random minion or spell of that tier
  | 'spellBuffTarget' // cast: buff the chosen target +atk/+hp (+ optional keyword: Spirit Fire, Bulwark)
  | 'spellBuffTargetPerGold' // Patch Job: buff the target +atk/+hp per N Gold spent this turn (recruit)
  | 'spellBuffAll' // cast: buff every friendly minion on the board (Growth) — scales with spell power
  | 'spellSetStats' // Perfect Vision: cast — set the target's stats to a fixed value (absolute, no scaling)
  | 'spellStealAdjacentRubies' // Ruby Transfer: the target steals adjacent minions' Ruby buffs (board or shop row)
  | 'spellAverageStats' // Common Ground: cast — average two friendly minions' Attack and Health
  | 'spellSwapStats' // Turnabout: cast — swap the target's Attack and Health
  | 'spellGoldIfLostLast' // Insurance Policy: cast — gain Gold if you lost your last combat
  | 'spellBuffTavern' // Apples (Choose One): cast — buff every current tavern offer (lost on refresh, kept on freeze)
  | 'spellBuffNextShop' // Apples (Choose One): cast — bank a buff folded onto the NEXT tavern roll's offers
  | 'spellPendingSCBuff' // Fleeting Vigor: cast — bank a one-shot Start-of-Combat buff for the next combat
  | 'spellGrantKeywordNextCombat' // Field Maneuvers / Last Stand / Executioner's Edge: grant a keyword for the next combat only
  | 'spellNextSellBonus' // Quick Sale: cast — the next minion sold this turn is worth more
  | 'spellRefreshToTribe' // Sigil of Kinship: cast — refresh the shop with minions of the target's type
  | 'spellRefreshTierUp' // Elevation Ritual: cast — refresh the shop with minions one tier higher
  | 'spellLayaway' // Layaway: cast on an offer — keep it through rerolls and cut its cost
  | 'spellReturnToHand' // Second Draft: cast — return a friendly non-Gilded minion to hand
  | 'spellTransformTierUp' // Strange Revision: cast — transform a minion into a random one of the tier above it (T7 re-rolls at T7), keeping its current stats
  | 'spellMarkEnemyTaunt' // Marked Target: cast — the enemy's right-most minion gets Taunt next combat
  | 'spellSummonImpsNextCombat' // Open the Gates: cast — bank Imps to enter the next combat
  | 'spellBuffShopByRuby' // Veinstorm: cast — give every shop offer stats equal to your Rubies
  | 'spellBuffPerDragonPlayed' // Hoardflame: cast — +4/+4 plus +1/+1 per Dragon played this turn
  | 'spellDiscoverFromLastOpponent' // Rival's Reflection: cast — Discover a plain copy from the last opponent's warband
  | 'spellScoutNextOpponent' // Farseer's Report: cast — reveal 3 minions from the next opponent's warband
  | 'spellDemonConsumeFodder' // Consume: cast — a chosen Demon creates and eats N Fodder
  | 'deathrattleGrantRandomSpell' // Sporebat: Deathrattle — grant N random tavern-tier spells to the hand (Beast)
  | 'onDamagedGrantRefresh' // Gryphon: on taking damage, bank a free shop reroll (once per combat) (Beast)
  | 'summonBuffTribeImprove' // Mama Bear: on summoning a beast, buff it + improve the buff in/out of combat (Beast)
  | 'countTribeSummon' // Pack Leader: on summoning a tribe member, accrue a permanent per-instance tally (summonBonus)
  | 'spellPowerShift' // Power Shifter: Discover a new hero power, replacing the one you wield
  | 'spellDevour' // cast: destroy the target, giving its stats to a random friend (Devour Soul)
  | 'castSpell' // a minion casts a named spell (auto-targets a friend)
  | 'endOfTurnGetRandomSpells' // Crypt Scribe: End of Turn — conjure N random spells to hand
  | 'gainEmbers' // cast: gain Embers (untargeted — Ember Pouch)
  | 'spellCastBuffOthers' // spellCast: give N other friendly minions +atk/+hp (Archmagus Guel)
  | 'overflowBuffRandom' // summonOverflow: buff a random friendly minion (Flowing Monk)
  | 'spellCastTransform' // spellCast: tick a per-instance counter; at the threshold, transform into another card (Spirit Pup → Worgen)
  | 'spellCastImproveSelf' // spellCast: tick this instance's on-board spell tally (Runescale Drake) — no other effect
  | 'spellCastBuffSelf' // spellCast: buff self +atk/+hp per spell cast (Spirit Worgen)
  | 'summonBuffSelfTribe' // onSummon: buff self when a friendly minion of a given tribe is summoned (Spirit Worgen)
  // Spells (batch): tavern + run-level effects
  | 'spellBuffShop' // cast: buff every tavern offer +atk/+hp (Staff of Guel)
  | 'spellBuffShopRightmost' // cast: the right-most Shop SLOT is buffed +atk/+hp for the run, spell power folded (Picnic) — Market Tormentor's channel
  | 'gainMaxMana' // cast: raise max Mana permanently (Mana Font)
  | 'grantFreeRolls' // cast: bank N free rerolls (Refreshing Texts)
  | 'spellTauntNextSummons' // cast: the first N minions summoned in the NEXT combat gain Taunt (Summoning Bulwark)
  | 'spellGainOfTargetTribe' // cast: conjure a random minion of the target's tribe to hand (Tribes Choice)
  | 'spellGainRandomMinion' // cast: conjure a random buyable minion of a tier to hand (Summon Stone)
  | 'spellGildTarget' // cast: make the target Golden if its tier ≤ targetMaxTier (Eyes of Aresmar)
  | 'spellBuffTargetEscalating' // cast: +X/+X to the target, escalating per cast this run (Front to Back)
  | 'spellGrantTribeAttack' // cast: a tribe gets +Attack for the rest of the run (Lantern of Souls)
  | 'healHero' // cast: heal the hero (capped at max Resolve — Mend)
  | 'conjureTribeArmy' // cast: conjure N copies of a random buyable minion of a tribe to hand (Undead Army)
  | 'stealTavernMinion' // cast: steal a random minion offer from the tavern into the hand (Lasso)
  // --- combat factories (new content batch) ---
  | 'deathrattleGiveHealth' // Trickster: Deathrattle — give a random friendly minion this minion's HP (golden: twice)
  | 'scGainFodderStats' // Abhorrent Horror: Start of Combat — gain stats equal to all Fodder consumed this turn
  | 'onSummonSelfBuff' // Thundering Abomination: on any friendly summon in combat, buff self +atk/+hp (Engraved)
  | 'onSummonOverflowBuffTribe' // Thundering Abomination: on overflow summon, buff tribe +atk/+hp
  | 'deathrattleBuffAllHealth' // Sergeant: Deathrattle — give all friends +HP; improves when Sergeant gains Attack
  | 'onGainAttackImproveHpGrant' // Sergeant: when this gains Attack in combat, improve the Deathrattle HP grant
  | 'spellCastBuffUndeadAttack' // Forsaken Weaver (combat): on spell cast, give your Undead +Attack
  | 'deathrattleGrantCardToHand' // Pillager: Deathrattle — add a specific card to hand after combat
  | 'onKillBuffUndeadAttack' // Karthus: when this kills an enemy, give your Undead +Attack permanently
  | 'onKillBuffFodderImps' // Commander Impala: when this kills an enemy, buff your Fodder + Imps permanently
  | 'onDamagedGainAttack' // Target Dummy: on taking damage, gain +Attack permanently (once per hit)
  | 'deathrattleBuffImps' // Imp King: Deathrattle — buff all friendly Imps +atk/+hp (combat)
  | 'avengeBuffImps' // Brood Matron: Avenge (X) — buff all friendly Imps +atk/+hp (combat)
  | 'deathrattleReplayAdjacentBattlecry' // Ryme: Deathrattle — re-fire an adjacent minion's Battlecry in combat
  | 'battlecryBonusGoldNextTurn' // Hoarder: Battlecry — gain extra Gold next turn (recruit)
  | 'endOfTurnBonusGold' // Scrap Vendor: End of Turn — bank Gold into your next shop (recruit)
  | 'battlecryAllDemonsConsume' // Herald of the Apocalypse: Battlecry — every friendly Demon Consumes a Fodder (recruit)
  | 'spellBuffImpsPerDemon' // Implosion: cast — buff your Imps +atk/+hp, recast once per Demon you control (recruit)
  | 'getEchoAndTrigger' // Crypt Broker: Battlecry — get a random Echo minion + trigger its Echo (recruit)
  // --- recruit factories (new content batch) ---
  | 'battlecryBuffUndeadAttack' // Deathswarmer: Battlecry — give your Undead +Attack wherever they are; stacks into future buys
  | 'battlecryBuffBeastAttack' // (legacy) give your Beasts +Attack wherever they are; stacks into future buys
  | 'battlecryScoutSpread' // Squirl Scout: Battlecry — give a random friendly +N/+N per Beast owned; N snowballs per Squirl Scout played
  | 'battlecryBuffAdjacent' // Splitboon Adept: Shout — give adjacent minions +atk/+hp (golden doubles)
  | 'battlecryGetHandSpell' // Defender / Magnifying Glass: mint `count` copies of a hand spell (Tower Shield, Clue) — × golden
  | 'clueBuffTarget' // Clue (cast): give the target the run's current Clue value, then improve Clues by +1/+1
  | 'rallySummonAndGetRally' // Warband Recruiter: Rally — summon a random Rally minion AND get a copy in hand (both phases)
  | 'startOfTurnEquipmentCharge' // Equipment Charger: Start of Turn — +count Equipment activations this turn
  // ── set 3 SPIRITS (tranche 1, 2026-09-09) ──
  | 'rallyGainAttackPerSpiritsPlayed' // Kindled Sprite: Rally — +per Attack for each Spirit played this turn
  | 'battlecryBuffRandomTribeBoardAndHand' // Tidebud: Shout — a random `tribe` on board AND one in hand, +atk/+hp
  | 'revelerSell' // Flame / Tide / Grove Reveler: on sell, pay the shared Reveler value (stat: attack | health | both), then raise it
  | 'battlecryGrantRandomReveler' // Revelator / Revelmaker: a random Reveler to hand
  | 'minionSoldRevelerDiscount' // Festival Treasurer: a Reveler sold → the next Spirit this turn costs less (stacks to `max`)
  | 'minionSoldRevelerReturn' // Grand Procession: the first of each Reveler sold each turn returns a plain copy
  | 'battlecryBuffRandomTribePlusReveler' // Festival Luminary: Shout — N random `tribe` +atk/+hp plus the Reveler value
  | 'battlecryDiscoverTribeIfControl' // Gathering Guide: Shout — if you control a `tribe`, Discover one
  | 'endOfTurnBuffRandomTribeRepeatPerPlayed' // Nurturer: End of Turn — a random `tribe` +atk/+hp, repeated per Spirit played
  | 'scBuffTribePerTally' // Forest Colossus: Start of Combat — your `tribe` +atk/+hp per point of this body's tally
  | 'tribePlayedEveryNGrantRandomSpell' // Festival Keeper: every `every` `tribe` plays → a random Shop spell
  | 'tribePlayedGainSelfImproving' // Vaultkeeper (2026-10-13): a `tribes` minion played from hand counts toward the improve; a `gainTribe` one also pays THIS +a/+h x (1 + floor(prior / every))
  | 'goldSpentImproveSelf' // Alchemist Brisbane (2026-10-13): every `every` Gold spent steps this copy's improve accrual (`summonBonus`) by 1
  | 'tribePlayedBuffRandomTribeImproving' // Aspect: each `tribe` play → N random `tribe` +v/+v, v improving every `every`
  | 'tribePlayedTally' // Forest Colossus: count `tribe` plays since this was played
  | 'equipmentBuffRandomTribeBoardAndHand' // Spiritbinder: a random `tribe` on board AND a random `tribe` in hand, +atk/+hp (gilding rides gildedParams)
  | 'spellCastBuffRandomHand' // Dreamcurrent Mystic: a Shop spell cast → a random minion in hand +atk/+hp
  // ── set 3 SPIRITS (tranche 2, the hand-summon cards) ──
  | 'deathrattleSummonHighestHealthFromHand' // Tide Caller / Dreaming Deep: Echo — a COPY of the highest-Health hand minion (ward: Dreaming Deep)
  | 'rallySummonRandomTribeFromHand' // Seedling Spirit: Rally — a COPY of a random `tribe` minion from hand
  | 'scGainStatsOfHighestHealthHand' // Handbound Titan: Start of Combat — gain the highest-Health hand minion's stats this combat
  | 'rallyGiveTribeAttackOfHighestAttackHand' // Flamebanner Marshal: Rally — `count` friendly `tribe` minions gain the highest-Attack hand minion's Attack
  | 'onDamagedBuffRandomHand' // Hearth Whisperer: whenever this takes damage, a random hand minion +atk/+hp (permanent)
  | 'tribePlayedBuffSelfInHand' // Slumbering Colossus (hand watcher): whenever you play a `tribe`, this grows in hand
  | 'onGainStatsBuffRandomHand' // Handy Flame (rune token, 2026-09-16): whenever this gains stats, a random OTHER minion in your hand +a/+h
  | 'battlecryConductorAdjacent' // Conductor: Shout — give adjacent minions +(2+N)/+(2+N) (×2 gilded); N grows per Conductor PLAYED (recruit's conductorOnPlayed), not per trigger
  | 'battlecryBuffMagnetics' // Scrap Herald: Battlecry — give your Magnetic minions +atk/+hp wherever they are; stacks into future buys
  | 'battlecryBuffImps' // Imp Overseer: Battlecry — give your Imps +atk/+hp run-wide (shared impBuff enchant)
  | 'goldSpentBuffFodder' // Koron: every N Gold spent, permanently buff your Fodder run-wide (+ queue a Fodder)
  | 'goldSpentMagnetize' // Banksly: every N Gold spent, weld a random Magnetic onto self
  // --- tavern-spell batch (2026-06-26) ---
  | 'spellBuffByTier' // Lantern Light: cast — give the target +Tavern Tier / +Tavern Tier (recruit)
  | 'spellSellToDemon' // Fodder Treatment: cast — sell the target, give its stats to your left-most Demon (recruit)
  | 'spellSellToBeast' // Feed the Alpha: cast — sell the target, give its stats to your right-most Beast (recruit)
  | 'spellSellToShopRightmost' // Dissipate: cast — SELL the target (the full sale path) and give its stats to the right-most Shop minion (recruit)
  | 'spellReplayBattlecry' // Resonance: cast — re-trigger a friendly Battlecry minion's Battlecry (recruit)
  | 'spellExtraEndOfTurn' // Chrono Staff: cast — your End-of-Turn effects fire 1 extra time this turn (recruit)
  | 'spellGildRandomTavern' // Golden Touch: cast — make a random tavern minion Golden (recruit)
  | 'spellBuffLeftmost' // Set 2 — Champion's Ale: buff your left-most board minion
  | 'spellBuffRandomHand' // Set 3 — Aspect's Blessing: a random HAND minion +a/+h (cast)
  | 'spellBuffRandomBoardAndHand' // Set 3 — Shared Spirit: a random board minion AND a random hand minion +a/+h
  | 'spellBuffTargetAndRandomFriendly' // Set 3 — Star Crash: the target +a/+h, and the same on a random friendly minion
  | 'spellDestroyTargetGetSpell' // Set 3 — Grave Robbery: destroy the targeted friendly (two-step death), get N random Shop spells
  | 'spellBuffLeftmostHandMinion' // Set 3 — Hand Soap: the left-most MINION in hand +a/+h
  | 'spellBuffAllPerTribePlayed' // Set 3 — Crescendo: the board +a/+h per <tribe> played this turn
  | 'spellBuffTargetPerSpellsCast' // Set 3 — Stellar Chorus: target +a/+h, +per per spell (any kind) cast this turn
  | 'spellDiscoverMinion' // Set 3 — Split Decision branch: Discover a minion (standard pool)
  | 'spellDiscoverShopSpell' // Set 3 — Split Decision branch: Discover a Shop spell
  | 'spellBuffRandomFriendlies' // Set 2 — Defensive / Bloody Ale: buff N distinct random friendly minions
  | 'spellGrantTopTypeMinion' // Set 2 — Reinforcing Ale: get a minion of your most common tribe
  | 'spellDisplace' // Displacement: cast — swap the target friendly minion with a random tavern minion (recruit)
  | 'spellCopyRecent' // Steward of Spells: End of Turn — copy the most recent spell cast to hand (recruit)
  | 'spellRefreshToShards' // Shardfall: cast, refresh the Shop with 4 different Shards (the Shard Weaver)
  | 'spellAddLastShard' // Matching Cut: cast, add 2 copies of the last Shard you bought to the Shop
  | 'spellRefreshToSpells' // Spell Cart: cast — refresh the tavern full of spells (recruit)
  | 'battlecryTargetConsumeFodder' // Godfodder: Battlecry — targeted friendly minion consumes a Fodder from the shop
  // --- Slaughter (on-kill) + random-spell batch ---
  | 'avengeGrantRandomSpell' // Professor Greg: Avenge (X) — get a random tavern-tier spell (golden 2)
  | 'rallyGrantRandomSpell' // Badgington: Rally — when this attacks, get a random tavern-tier spell
  | 'onKillGrantRandomSpell' // Badgington: Slaughter — when this kills an enemy, get a random tavern-tier spell
  | 'onKillBuffFodder' // Sword and Bored: Slaughter — when this kills an enemy, buff your Fodder +atk/+hp
  // --- 2026-07-05 content batch ---
  | 'avengeSummonAttack' // Steadfast Champion: Avenge (X) — summon a `cardId` minion that attacks immediately
  | 'spellAttackFirst' // Pre-emptive Assault: cast — your board attacks first in the next combat (recruit)
  // --- 2026-07-06 content batch ---
  | 'scBeastAura' // Thunderous (archive; Kennelmaster until 2026-11-14): Start of Combat — Beast aura +N/+N (grown by Avenge), catches combat summons
  | 'rallyTribeAura' // Solaris Fang: Rally — Beast aura +N/+N for the rest of combat (catches combat summons)
  | 'rallyTribeAuraGrowing' // Trophy Stalker: Rally — Beast aura +N/+N (grows +step each attack via summonBonus)
  | 'rallyGiveDemonAttack' // (retired from Bloodbinder) Rally — give another friendly Demon +Attack = this minion's Attack
  | 'rallyBuffFodderHalf' // Bloodbinder: Rally — give your Fodder half this minion's Attack, as Attack/Health alternating each turn
  | 'rallyBuffFodder' // The Godfodder: Rally — permanently buff your Fodder +atk/+hp (carried back)
  | 'rallyDamageRandomEnemy' // Philippe: Rally — also deal its Attack to a random enemy (golden +2), no retaliation
  | 'avengeShieldAttack' // Solaris Fang: Avenge (X) — gain a Divine Shield and attack immediately
  | 'endOfTurnGrantSpellChoice' // Money Maker: every N turns, add a random card from a list to hand (recruit)
  | 'spellRallyDoubleNext' // Rallying Offensive: cast — your Rally effects trigger twice next combat (recruit)
  | 'rallyCastTribeAttack' // Watcher: Rally — cast Lantern of Souls (Undead +Attack run-wide) as a real spell cast
  | 'battlecryDoubleNextSpell' // Nimbus: Battlecry arms the next Tavern spell to cast twice (recruit)
  | 'battlecryBuffNextSpell' // Set 3 Celestials — Starpath Vendor: Shout banks +A/+H for your NEXT Shop spell (recruit)
  | 'spellCastEveryNBuffTribe' // Set 3 Celestials — Astral Spellcore: every N Shop spells cast while it is on the board, buff your `tribe` (recruit; per-copy `spellProgress` meter)
  | 'onSpellCastOnThisRecastNamed' // Set 3 Celestials — Crash Course: the first NAMED spell on this each turn casts N additional times on this, full re-casts (recruit)
  | 'rallyGrantFirstSpellCopy' // Set 3 Celestials — Comet Conductor: Rally — copy of the first spell cast this turn, once per combat (combat)
  | 'equipmentRoyalEdict' // Set 3 Dragons T7 — Royal Edict (Vellum's Equipment, 2026-10-23): spell power +a/+h, then `count` edict charges (each next hand-cast spell this turn casts `extra` more times) (recruit)
  | 'equipmentExtraNextSpellCasts' // Set 3 Celestials — Comet (Orrery Artificer's Equipment): bank N extra casts for the next spell (recruit)
  // ── Set 3 Celestials — THE STARFORM ROSTER (owner spec 2026-09-12); the token engine is `packages/sim/src/starform.ts` ──
  | 'battlecryCreateStarformOrBuff' // Star Seed: Shout — create the Starform, or give the existing one +A/+H (recruit)
  | 'onBuyBuffStarform' // (unused since 2026-09-14; kept for replays) whenever you buy a minion, the Starform gains +A/+H (recruit)
  | 'goldSpentCreateStarformOrBuff' // Stardust Peddler: every N Gold spent, create the Starform, or give the existing one +A/+H (recruit)
  | 'buffThisShop' // Wishing Star (Shout + Echo): every offer in the row right now +A/+H — the Starform keeps it (recruit)
  | 'equipmentBuffThisShop' // (unused since 2026-09-14) this shop +A/+H, params-only (recruit)
  | 'equipmentCreateStarformThenBuffThisShop' // Stellar Lens (Lens Grinder's Equipment): create the Starform if none, then this shop +A/+H, params-only (recruit)
  | 'endOfTurnCreateStarformThenBuff' // Roundabout: End of Turn — create a Starform if none is out, then give it +A/+H (recruit)
  | 'battlecryStarformConsumeShop' // Accretion Warden: Shout — the Starform eats the highest-Tier Shop minion, ties right-most (recruit)
  | 'battlecryBuffThisShopPerSpellsThisTurn' // Shooting Star: Shout — this shop +A/+H per Shop spell cast this turn (recruit; live text)
  | 'endOfTurnBuffStarform' // Orbit Keeper: End of Turn — the Starform gains +A/+H (recruit)
  | 'equipmentAmplifyAll' // Amplification Agnus: a PASSIVE marker (never dispatched) — while on board every Equipment activation is Amplified (recruit reads it: `equipmentAmplifiedByAura`)
  | 'collapseExtraTargets' // Nova Herald: a PASSIVE marker (never dispatched) — while on board every Collapse hits N extra random friendly Celestials, with replacement (recruit reads it: `collapseExtraTargetsOf`)
  | 'equipmentRemoveStarform' // Star Destroyer (the Starform's own Equipment, granted by the offer): the token leaves the Shop silently — no consume / collapse / watcher / buy (recruit)
  | 'deathrattleGiveMaxStatsRandomTribe' // Lodestar: Echo — a random other friendly `tribe` gains this body's MAX stats (both phases, arena body)
  | 'onStarformGainedBuffSelf' // Twin Star: whenever the Starform gains stats, this gains the same (recruit)
  | 'battlecryCollapseStarform' // Solburn (Corona Devotee): Sell since 2026-10-13 (was a Shout) — collapse the Starform: 3 unique random friendly Celestials + the extras (Nova Herald) each gain half (recruit)
  | 'spellCastBuffStarform' // Zenith: whenever you cast a spell (Rubies too), the Starform gains +A/+H (recruit)
  | 'onStarformRemovedRecreateHalf' // Zenith: when the Starform is consumed / collapses, create a new one with half its stats (recruit)
  | 'spellStarformConsumeShop' // Black Hole (spell): the Starform eats `count` random Shop minions (pick: random | highestHealth | highestTier) (recruit)
  | 'spellGrantSpell' // Accretion (spell): get N copies of a named spell — the cast-safe twin of battlecryGrantSpell (recruit)
  | 'endOfTurnCastSpellEscalating' // Vineweaver Drake: EoT casts a spell once per End of Turn seen (recruit)
  | 'endOfTurnCastSpellOnSelf' // Arnold: EoT casts a named spell aimed at this minion (recruit)
  | 'battlecryGrantSpell' // Field Mechanic: Battlecry adds a specific spell (Patch Job) to your hand (recruit)
  | 'battlecryGrantMinion' // Attachment Mechanic: Battlecry adds a specific minion (Money Bot) to your hand (recruit)
  | 'endOfTurnAdjacentConsumeFodder' // Abyssal Feeder: EoT — both board-adjacent minions Consume a Fodder (recruit)
  | 'endOfTurnFeastConsume' // Feasting Bogrot: EoT — self Consumes a Fodder + shares its stats to adjacent (recruit)
  | 'endOfTurnBuffPerTribePlayed' // Spirit Worgen: EoT — gain per Beast/Dragon played this turn, +per spell cast (recruit)
  | 'endOfTurnBuffWeakestDragon' // Skybound Archivist: EoT — weakest Dragon gains N% of strongest Dragon's stats (recruit)
  | 'onSellGainGold' // Hoard Whelp: Sell — gain Gold (recruit)
  | 'battlecryDestroyForSpell' // Graverobber: Battlecry — destroy a friendly (procs its DR), get a spell of its tier (recruit)
  | 'spellTriggerEcho' // Ossuary Rite: cast — trigger a friendly minion's Echo (Deathrattle) out of combat, without destroying it (recruit)
  | 'battlecryCopyEcho' // Gravetwin: Battlecry — copy a targeted friendly Echo minion's Deathrattle onto itself (recruit)
  | 'spellBloodlust' // Bloodlust: cast — mark a friendly minion to take an immediate immune attack at Start of Combat (recruit)
  | 'copyLeftmostEcho' // Grave Body: Start of Combat / on-summon — copy your leftmost friendly Echo as this minion's combat Deathrattle
  | 'deathrattleBuffAllByImpAura' // Chef Raag: Echo — give your minions stats equal to your Imp Aura (combat)
  | 'buffFodderImpsImproving' // Ritualist: End of Turn — buff Imps + Fodder, escalating each trigger (recruit)
  | 'spellAddTribe' // Anomaly Reactor: cast — give the target minion an extra tribe (a Mech type) for the run (recruit)
  | 'spellAddAllTribes' // Anomaly Reactor: cast — give the target minion ALL types for the run (recruit)
  | 'onAttackStripKeywords'
  // --- Tier 7 (Summit) minions, 2026-07-20 ---
  | 'onAllyTribeAttackBuffSelf' // Thundeer: an ally of a tribe attacks -> buff self, improving
  | 'deathrattleGrantRebornAll' // Anubis: Echo grants Rise to your whole board
  | 'deathrattleCastTribeAttack' // Anubis: Echo casts Lantern of Souls
  | 'onSellDiscover' // Salvatore McKlusky: selling this opens Discovers
  | 'deathrattleGainRandomMinion' // Lab Experiment: Echo conjures a random minion of a tier
  | 'getRubies' // Set 2 — Shout/Rally: mint N Rubies into hand
  | 'endOfTurnGetRubies' // Set 2 — Wardstone Jeweler: End of Turn, mint Rubies (Warding Ruby)
  | 'rubyStatGain' // Set 2 — "Your Rubies gain +X/+Y": raise the run's Ruby strength (hand + future)
  | 'scPlayRubies' // Set 2 — Start of Combat: play N Rubies on your [tribe] minions (permanent carry-back)
  | 'avengePlayRubies' // Set 2 — Avenge (X): play N Rubies on your [tribe] minions
  | 'goldSpentGetRubiesPlayOnTribe' // Set 2 — Mountainbond: every N Gold, mint Rubies to hand + play one on each tribe minion
  | 'cardsBoughtGetRubies'
  | 'grantRandomAle' // Set 2 Dwarves
  | 'battlecryBuffTribeOthersAttack' // Set 2 Dwarves
  | 'battlecryGainKeyword' // Set 2 Dwarves
  | 'goldSpentBuffTribeAttack' // Set 2 Dwarves
  | 'battlecryBuffTargetPerGoldSpent' // Set 2 Dwarves
  | 'endOfTurnBuffEndsTribePerCard' // Set 2 Dwarves
  | 'cardsBoughtGrantRandomSpell' // Set 2 Dwarves
  | 'battlecryGildTarget' // Set 2 Dwarves
  | 'goldSpentGrantTribeMinion' // Set 2 Dwarves
  | 'combatGrantAle' // Set 2 Dwarves (combat)
  | 'rallyGiveAttackToOthers' // Set 2 Dwarves (combat)
  | 'echoSummonCopyNoEcho' // Set 2 Dwarves (combat)
  | 'impInheritOnDeath' // Ashen Heir: bank a dying friendly Imp's stats
  | 'impInheritOnSummon' // Ashen Heir: the next Imp to arrive inherits the bank
  | 'echoCastRememberedSpells' // Runesnout Archivist: cast the whole journal on random friendly Beasts
  | 'echoResummonDeadBeasts' // Mossmemory Colossus: bring back the first 3 other dead Beasts
  | 'setArmor' // Mend (2026-08-07): set Armor to N — a floor, not a grant
  | 'echoSummonInheritAttackAndCharge' // Set 2 Dwarves (combat)
  | 'minionSoldBuffSelf' // Set 3 Dwarves — Shift Broker: when you sell a minion, this gains Attack
  | 'endOfTurnBuffAdjacentPerCard' // Set 3 Dwarves — Striker: End of Turn, adjacent minions +N Attack per card played
  | 'equipmentCastRandomAle' // Set 3 Dwarves — Pourman's Keg: cast a random Dwarven Ale through the spell pipeline
  | 'minionSoldBuffRandomTribeOthers' // Set 3 Dwarves — Hank Pepe (2026-10-21): when you Sell a minion, N random OTHER Dwarves +a/+h
  | 'minionSoldTally' // Set 3 Dwarves — Leeds (2026-10-21): count the minions you Sell while this is on the board (soldProgress)
  | 'tribePlayedBuffTribeSellImproving' // Set 3 Dwarves — Leeds (2026-10-21): when you play a Dwarf, your Dwarves +a/+h, improving every N Sells
  | 'deathrattleGoldNextTurn' // Set 3 Dwarves — Tromboneer: Echo — Gold next turn (both phases; uncapped bank)
  | 'onTribeGainAttackBuffSelf' // Set 3 Dwarves — Kneel / Tankerchief: when a friendly Dwarf gains Attack, this gains +a/+h
  | 'equipmentSellBonusWindow' // Set 3 Dwarves — Thymepiece: cards sell for +N Gold for the next N clock-seconds
  | 'shopSpellCastGrowSelf' // Set 3 Dwarves — Goldilox: a SHOP-POOL spell cast (any source, any phase) → this gains +a/+h permanently, `handMult`× while in hand
  | 'battlecryGainGoldNextTurn' // Set 2 Dwarves — Paymaster Pimm
  | 'cardsPlayedPlayRubies' // Set 2 Dwarves — Mountainbond
  | 'onTribeSummonedBuffTribe' // Set 2 Dwarves — Chef Gary Toast (watches OTHER plays, not its own Shout)
  | 'onSpellCastBuffOnePerTribe' // Set 2 — Fatecarver (Choose One A)
  | 'spellCastTriggerAdjacentShouts' // Set 2 Dwarves — High King Mykel // Set 2 — Hoardmaster Krik: every N cards bought, mint Rubies to hand
  | 'rallyGetRubies' // Set 2 — Rally: get N Rubies (carried back to hand after combat)
  | 'rallyGiveAttackToRight' // Rune of Aggressive Golems' graft (2026-09-25): Rally, the minion to the right gains this minion's Attack
  | 'rallyGoldNextTurn' // Ancient of War × Tradesman's graft (2026-10-02): Rally, gain N Gold next turn (shop: bonusEmbersNextTurn; combat: the bonus-Gold carry-back)
  | 'avengeRubyStatGain' // Set 2 — Avenge (X): buff your Rubies +X/+Y (carried back to rubyBonus)
  | 'scPlayRubiesPerBuy' // Set 2 — Frenzied Excavator: SoC play N Rubies per M cards bought this turn
  | 'avengeGetRubies' // Set 2 — Gemline Martyr: Avenge (X) get N Rubies
  | 'avengePlayRubiesLeftmost' // Set 2 — Gemline Martyr: Avenge (X) play N Rubies on your left-most minion
  | 'rubyPlayedBounce' // Set 2 — Resonance Idol: a Ruby played on this bounces to both adjacent minions
  // ── CASCADES, Dwarves + Kobolds (owner roster 2026-11-29) ──
  | 'battlecryRollRubies' // Gem Gambler: Shout, roll a die (`sides`), get that many Rubies (the Gamble spell's die). Both phases
  | 'rubyPlayedRegainWard' // Gem Bastion: `onRubyPlayed`, a Ruby cast on this while it has no Ward gives the Ward back. Both phases
  | 'handRubyCastAllTribe' // Hot Hands: passive marker. Every `every`th Ruby CARD cast from hand also lands on each board minion of `tribe` (Shop)
  | 'equipmentRubiesBecomeSpecial' // Loupe (Lapidary's Equipment): plain Rubies in hand become Special Rubies, then `bonus` more (Shop)
  | 'rubyPlayedGold' // Set 2 — Ruby Broker: a Ruby played on this gives Gold (capped per turn)
  | 'rubyGainedCast' // Set 2 — Candle Conduit: getting a Ruby casts one on a random friendly Kobold
  | 'damagedGainRubyBonus' // Set 2 — Faultline Scrapper: on-damage, buff your Rubies +X/+Y
  | 'damagedGetRubies' // Set 2 — Candleback Bulwark: on-damage, get N Rubies (capped per fight)
  | 'rallyRubyStatGain' // Set 2 — Crownvein: Rally buff your Rubies +X/+Y
  | 'rallyPlayRubiesTargets' // Set 2 — Crownvein: Rally play N Rubies each on the first M friends of a tribe
  | 'deathrattleRubyStatGain' // Set 2 — Alchemist Brisbane (Echo): on death, buff your Rubies +X/+Y
  | 'deathrattlePlayRubiesAdjacent' // Set 2 — Geode Guardian (Echo): on death, play N Rubies on each neighbour
  | 'deathrattlePlayRubiesTribe' // Set 2 — Kobebes (Echo): on death, play N Rubies on each friendly `tribe`
  | 'onTribePlayedBuffSelfPerSpell' // Set 2 — Herzog: +N/+N when you play a `tribe`; N = base + floor(spellsCast/per)
  | 'onGainAttackBuffAdjacentTribe' // Set 2 — Vaultkeeper (2026-10-10): when THIS gains Attack, give adjacent `tribe` +a/+h (all of them under Rune of the Vaultkeeper); one pulse per gain, no Vaultkeeper re-enters (R-VAULT-01)
  | 'battlecryReplayTargetEndOfTurn' // Set 2 — Roomworks (2026-10-10): targeted Shout, trigger the chosen minion's End of Turn (golden twice; R-ROOMWORKS-01 guard)
  | 'endOfTurnPlayRuby' // Set 2 — Alchemist Brisbane (EoT): play N Rubies on a random friendly Kobold
  | 'deathrattleSummonRubyStats' // Set 2 — Gemheart Carver: Echo summon a token with stats = its Rubies
  | 'avengeSummonRubyStats' // Set 3 — Kurse: Avenge (N) — Carver's Golem (1/1 + this minion's Rubies) on the avenge window
  | 'rubyStatMultiplier' // Set 2 — Deepdelve Paragon: Rubies applied IN COMBAT are worth 2× (3× Gilded)
  | 'rubyCastConsumeShop' // Set 2 — Gemgorge Fiend: every N Rubies cast, Consume a Shop minion
  // --- RUNE-ONLY minion batch (2026-08-20). Every one of these rides `token: true` (forge-only). ---
  | 'onGetRubyDuplicate' // Gem Sage: getting a Ruby mints an extra copy (never re-fires `onGetRuby` — no recursion)
  | 'goldSpentScaleSelf' // Ancient Wanderer: HAS +A/+H per N Gold spent this RUN — a synced stored buff, not a per-step grant
  | 'cardDeathScaler' // Spear Warden (owner rework 2026-09-18): HAS +A/+H per copy of `cardId` that DIED this run — a passive marker the combat death site reads (`noteCardDeath`); the grant rides the run-wide `cardBuffs` enchant
  | 'dealtDamageAleMeter' // Han Gover (Set 3 Dwarf/Undead, 2026-09-18; Pummel keyword 2026-09-21; carry-over ruling later that day): "Pummel (40): Get a Dwarven Ale. (Once per combat)" — a passive marker the combat damage site reads (`noteDamageDealt`): a LIFETIME per-instance `damageDealt` tally (seeded from the run card, carried back at settle, snapshotted); each time it crosses a multiple of `params.every` it grants `params.count` (×2 gilded) random Dwarven Ales via `grantToHand` (home through `playerHandGrants`), but at most ONCE per combat (`pummelFired`, fresh each fight) — a second crossing in the same fight is spent, not banked
  | 'buffShopOffersThisTurn' // Night Market Horror: after a buy, minions in the shop get +A/+H for THIS TURN
  | 'onSellDiscoverSingleton' // Traveling Salesman: selling this Discovers among minions you own exactly one copy of
  | 'onGainAleBuffSelf' // Kegheart Dwarf: gaining a Dwarven Ale buffs this body +A/+H
  | 'onBuyGrantSpellSameTier' // Ninefold Broker: after a buy, a random Shop spell OF THAT TIER — N charges per run
  | 'endOfTurnCopyLeftmostHandCard' // Stonehorn Archivist: every N turns, a plain copy of your left-most HAND card
  | 'endOfTurnTransformLeftTierUp' // Skybound Ascendant: End of Turn, the minion to its left becomes one tier higher
  | 'minionSoldDemonGainStats' // Arcane Behemoth: selling a Demon feeds it that body's stats
  | 'onAnyDeathGainSelf' // Huntsman (2026-11-23): ANY minion dies, either side → a living Huntsman +a/+h permanently (x `shopTimes` in the Shop)
  | 'onRubyPlayedRubyEachType' // Furlboggen (2026-11-23): a Ruby cast on this → a Ruby on another friend of each type
  | 'onFriendDeathGainEcho' // Echo Mimic (combat): another friendly dies → this gains that minion's Echo for the fight
  | 'avengeSummonAttackImproving' // Muster General (combat): Avenge summons an improving token that strikes at once
  | 'rallyDoubleSelf' // Evolving Abomination (combat): Rally doubles this minion's stats, capped per combat
  // ── Set 3 Neutrals, owner handoff 2026-09-18 ──
  | 'endOfTurnBuffEndsPerUnusedEquipment' // Shredder: End of Turn — the left-most + right-most minions gain +A/+H per held Equipment whose charge went unused this turn (recruit; live text)
  | 'equipmentCalibrate' // Calibration Wrench (Calibration Master's Equipment): the next N Equipment activations, other than the Wrench's own, are Amplified (recruit)
  | 'equipmentActivatedBuffSelf' // Rig: whenever you activate an Equipment, this board body gains +A/+H (recruit)
  // ── Set 3 Neutrals, owner handoff 2026-09-19 ──
  | 'onDamagedReflectRandomEnemies' // Yeti: the FIRST time this takes damage each combat, deal that amount to N distinct random enemies (combat)
  // ── Set 3 Kobolds, owner handoff 2026-09-19 ──
  | 'dealtDamageGrantRandomTribe' // Maestro Lux (Set 3 Celestial, owner 2026-09-24): "Pummel (12): Get a random Celestial. (Once per combat.)" — the shared damage meter (`noteDamageDealt`) with a random-`params.tribe`-minion body (`grantRandomMinion`, ×2 gilded), capped by `params.maxPerCombat` (default 1)
  // ── Set 4 (owner 2026-10-13): the WHISPER mechanic + the self-damage Beasts ──
  | 'grantWhisper' // Galas / Tolan (passive marker, never dispatched): this minion GRANTS the Whisper `params.cardId` — a copy in hand when it is played from hand and again at every Start of Turn while it is on the board (`sim/whisper.ts`)
  | 'whisperBuffTarget' // a Whisper's cast (Tome / Runebind): give the target a TEMPORARY +V/+V (expires at the next Start of Turn) where V = `attack` + the per-`perSpells` step (Tome) or the run's Runebind improvement (Runebind), then improve when `improve` is set (recruit)
  | 'whisperCastOnThisCopy' // Tamby: when a Whisper is cast on this, get a copy of it (once per turn, x golden copies) (recruit)
  | 'whisperEchoOnDragon' // Whisp (passive marker read by the cast path): when you cast a Whisper on a Dragon, also cast it on this (x golden) (recruit + combat)
  | 'onDragonAttackCastWhisper' // Whaloo (Set 3, 2026-10-14): when a friendly Dragon attacks, cast the Whisper `params.cardId` (Runebind) on it, `perCombat` times per combat; Gilded casts a gilded copy (combat)
  | 'grantRandomWhispers' // Jar of Secrets, Shush's Equipment (Set 3, 2026-10-14): get `count` random Whispers at multiplier `mult` (recruit)
  | 'combatSpellsCastExtra' // Queen Morro (Set 3, 2026-10-14): passive marker, read live by the combat cast path: every combat spell cast repeats +`extra` (x golden) (combat)
  | 'whisperReplayShout' // Ripple (Falx's Whisper, Set 3, 2026-10-14): trigger the target's Shout, x the cast Whisper's multiplier (recruit)
  | 'shoutWoundSelfMendTribe' // Hawg: Shout: deal `damage` to this and give your `tribe` minions +`health` Health (x golden ticks; never lethal) (both phases)
  | 'deathrattleWoundMendTribe' // Eatah: Echo: deal `damage` to your `tribe` minions and give them +`health` Health (x golden ticks; never lethal) (both phases)
  | 'onTribeDamagedBuffSelf' // Apua: when a friendly `tribe` minion takes damage, this gains +a/+h PERMANENTLY (both phases)
  | 'onTribeDamagedBuffRandomTribe' // Alan: when a friendly `tribe` minion takes damage, give a random friendly `tribe` minion +a/+h PERMANENTLY (both phases)
  // -- Set 3 Dragon batch 2 (owner 2026-10-15) --
  | 'rallyGrantRandomTribeMinion' // Gatherer: Rally: get `count` random `tribe` minions from the run's pool, tier-capped (x golden) (both phases)
  | 'deathrattleGiveAttackToOthers' // Gravus: Echo: give this minion's Attack to `count` different random other friendly minions (golden repeats the spread) (both phases)
  | 'whisperDiscoverTribe' // Well of Dragons (Well Watcher's Whisper): Discover a `tribe` minion, x the cast Whisper's multiplier (recruit)
  | 'avengeCastNamedSpell' // Riftwalker (Set 3, owner 2026-10-27): Avenge (`count`): cast the named Shop spell `spellId` for real through the combat named-spell path (Gilded: two casts) (combat)
  | 'avengeGrantRandomWhispers' // Woozy: Avenge (`count`): get `grant` random Whispers (Gilded: gilded Whispers) (combat)
  | 'whisperKeepOnThis' // Hum (passive marker read by the Shop Whisper cast path): the first `count` (x golden) Whispers cast on this each turn are permanent (recruit)
  | 'whisperGetTribeOfTier' // Hatcher's Whisper (Set 3, 2026-10-15): get a random `tribe` minion of the held Whisper's tier (`grantedTier`, default 1), x the cast Whisper's multiplier (recruit)
  | 'whisperGrantKeyword' // Warding Call (Whispwarder's Whisper, 2026-10-15): the target gains `keyword` until your next turn; a gilded copy grants `gildedKeyword` instead (recruit)
  | 'whisperGrantSeedEcho' // Seed (Gardener's Whisper): the target gains "Echo: summon a 3/3 Drake Pup with Taunt" until your next turn, x the cast Whisper's multiplier (recruit)
  | 'battlecryGrantFreeRolls' // Boy Scout (Set 3 Kobold, owner 2026-10-22): Shout, bank `count` (x2 gilded) free Refreshes (`freeRolls`); combat Shout replays bank through `grantFreeRolls` (the Gryphon carry-back)
  | 'anyAttacksAttackNow' // Charlie (Season 1 Dwarf, owner 2026-12-19): every `every` swings by OTHER minions, either side (per-combat `attackSeen`), this takes an out-of-turn strike through the immediate-attack queue; x2 strikes gilded (combat)
  | 'friendlyAttacksPlayRubiesSelf' // Frack Attack (owner 2026-10-22): every `every` FRIENDLY attacks this combat (each swing, itself included; per-combat `attackSeen`, reset on a Rise / Rebirth return) cast `count` (x2 gilded) plain Rubies on itself (combat)
  | 'rubyCastGainSelfImproving' // Rosey (owner 2026-10-22): passive marker the Ruby-cast chokepoints scan (`fireOnRubyPlayed` / `playRubyOn`) - per friendly Ruby cast, gain +attack/+health x (1 + floor(eotTick / every of its `shopRefreshTallySelf`)), x2 gilded, PERMANENTLY (combat gains carry back)
  | 'shopRefreshTallySelf' // Rosey: a player-pressed Refresh (`playerRoll`) while on the board ticks this copy's `eotTick` (its Improves meter, read with the sibling effect's `every`)
  | 'deathrattlePlayRubiesRandomFriendly' // Harry (Season 1 Kobold, owner planner 2026-12-21): Echo, cast `count` (x2 gilded) plain Rubies, each on a random OTHER friendly minion (`tribe` narrows it). Both phases
  | 'onFriendlyDamagedRubyVictimAndSelf' // Theo (Season 1 Kobold, owner planner 2026-12-21): `onDamaged` on ANY friendly minion (itself included), cast `count` (x2 gilded) PERMANENT Rubies on that minion and on this. Both phases
  | 'adjacentGainsOnly' // Subject 1 (Season 1 neutral, owner planner 2026-12-21): a PASSIVE marker (never dispatched) read at both stat-gain chokepoints (`addBuff`, `ctx.buff`): this gains no stats from anything aimed at it; when a minion ADJACENT to it gains stats (the positive part) it gains the same (x2 gilded). One hop
  | 'battlecryRubiesTargetStealAdjacent' // Soulminer (Season 1 Kobold, owner planner 2026-12-23): aimed Shout, cast `count` (x2 gilded) Rubies on the picked friendly minion, then THAT minion takes every Ruby buff off its adjacent minions (Ruby Transfer's steal). The steal is Shop-only; a combat Shout replay casts the Rubies
  | 'shoutWoundBuffAll' // Spinetail (Season 1 Beast, owner planner 2026-12-21): Shout, deal `damage` to all your minions (`tribe` narrows it), then +attack/+health each through `woundAll` (never lethal); Gilded repeats the step. Both phases
  | 'afterTribeAttackWoundBuffAll' // Bloodmoon (Season 1 fork): after a friendly `attackerTribe` minion attacks (`afterSwing`), deal `damage` to your minions and +attack/+health each (`woundAll`); Gilded repeats. Both phases (a Shop Rally pays at once)
  | 'onTribeDamagedBuffAllTribe' // Xavier (Season 1 Beast): `onDamaged` on a friendly `tribe` minion, all friendly and summoned `tribe` minions +a/+h (`buffAllOfTribe`); x2 gilded. Both phases
  | 'onTribeAttackBuffAllTribe' // Glowhorn (Season 1 Beast): a friendly `tribe` minion attacks (itself included), all friendly and summoned `tribe` minions +a/+h (`buffAllOfTribe`); x2 gilded. Both phases
  | 'equipmentGrantKeywordsNextCombat' // Poop (Pupu's Equipment, Season 1): the aimed friendly `tribe` minion gains the comma-separated `keywords` for the NEXT combat only (Last Stand's bank). Shop only
  | 'rallyBuffUndeadAttack' // Rallying Wraith (Season 1): Rally, give your Undead Aura +`amount` Attack (the Deathswarmer channel); golden doubles
  | 'deathrattleBuffUndeadAttack' // Gulaag (Season 1 Undead, owner planner 2026-12-21): Echo, give your Undead Aura +`amount` Attack (the Deathswarmer channel), x`shopTimes` in the Shop phase; golden double (both phases)
  | 'tribeAttackGainAlsoHealth' // Waster (Season 1 Undead): passive marker read where stat gains land (`ctx.buff`, `addBuff`), a board `tribe` minion that gains Attack gains that much Health (both phases; golden double; one hop, Flashover-guarded)
  | 'avengeGrantTribeMinionHeld' // Husk (Season 1 Undead): Avenge (`count`), get a random `tribe` minion (x2 golden) and REMEMBER it for this fight (combat)
  | 'deathrattleSummonHeldFromHand' // Husk (Season 1 Undead): Echo, summon a copy of each minion its Avenge got this fight, from hand (combat; the Spirit hand-summon path)
  | 'spellCastGainImproving' // Dragonslayer (Fable): a Shop spell was cast, this gains +attack/+health, growing by the step every `improveEvery` casts seen (`spellProgress`). Both phases
  | 'avengeReturnStrongest' // Avenger (Fable): Avenge (`count`), bring back the highest-Attack friendly minion that died this combat; it attacks at once
  | 'onSummonGiveOwnStats' // Warlord (Fable): a minion summoned in combat gains this minion's stats
  | 'startOfTurnDiscover' // Merchant Prince (Fable): Start of Turn, Discover a minion of Tier `tier` (Shop)
  | 'startOfTurnEquipment' // Inventor (Fable): Start of Turn, Discover an Equipment, free this turn with 2 uses (Shop)
  | 'firstPlayCopy' // King (Fable): passive MARKER, the first minion you play each turn: get a copy (sim)
  | 'spellCastRubySelf' // Gem Baron (Fable): a spell was cast, cast a Ruby on this. His own Ruby never wakes it. Both phases
  | 'onConsumeGainStatsToo' // World Eater (Fable): another minion Consumed a Shop minion, this gains the same stats (Shop)
  | 'corePulse' // The Core (Nexus): End of Turn, every minion to its left +Pulse Attack, every one to its right +Pulse Health (sim)
  | 'rallyBuffAll' // Battle Shard: Rally, your minions +attack/+health. Both phases
  | 'scGiveStatsToAdjacent' // Giant Core: Start of Combat, adjacent minions gain this minion's stats. Both phases
  | 'coreResonant' // Resonant Core: passive MARKER, adjacent minions' Echoes and Rallies fire an extra time
  | 'coreFollowsAttacks' // Nexus x War: passive MARKER, when an adjacent minion attacks, the Core attacks too
  | 'avengeGainWard' // Black Ice (Season 1 Undead, Revenant's evolve): Avenge (`count`), gain a Ward (combat; the `shieldUp` path)
  | 'tauntWhileWarded' // Black Ice: passive marker read by the combat sim on every Ward change (`shield` / `shieldUp` / a granted Ward): while Warded this has Taunt, and the Taunt it gave goes when the Ward breaks
  | 'shoutBuffDifferentTypes' // Symphony (Season 1): Shout, `count` random friendly minions of different types +attack/+health plus the run's Orchestral improvement, then improves it by `improve`; golden x2. Both phases
  | 'sellBuffAllImprove' // Phil (Season 1): Sell, your minions +attack/+health plus the run's Orchestral improvement, then improves it by `improve`; golden x2
  | 'copyLeftAtCombat' // Wick (Season 1 rune reward, owner planner 2026-12-22): passive marker. Each fight opens with it as an exact combat-only copy of the minion to its left (`core/combat/wick.ts`); golden x2 stats
  | 'scGainAdjacentStats' // N-Gin 1 (Season 1 rune reward): Start of Combat, gain the Attack and Health of adjacent minions (x2 golden). Both phases
  | 'minionSoldOfTierGetMinion' // Recycler (Season 1 rune reward): `minionSold`, a sold minion of printed Tier `soldTier` gets you `count` random Tier `tier` minions (x2 golden). Shop only
  | 'equipmentGiveOwnStats' // Disperse (Everything's Equipment, Season 1): the aimed friendly minion gains the granting body's stats x `mult`. Shop only
  | 'equipmentTriggerEndOfTurns' // Shriek (Elder Shrieker's Equipment, Season 1): your End of Turn effects trigger now, `times` times. Shop only
  | 'spellBuffAllWound' // Bloodletting (Season 1 Beast spell, owner planner 2026-12-21): cast, deal `damage` to every friendly minion, then +attack/+health each (spell power folds in) through `woundAll` (never lethal). Both phases
  // ── DUOS-ONLY CARDS (owner design 2026-10-30): the team primitives (`sim/duosTeam.ts`, R-DUOS-CARDS-01) ──
  | 'teamGainMaxGold' // you AND your teammate gain +amount max Gold (Richmond). Both phases (combat carries it back)
  | 'teamUpgradeDiscount' // you AND your teammate: upgrading the Shop costs `amount` less (Spencer). Both phases
  | 'giftTeammate' // give your teammate a card: `cardId` / `randomSpellTier` / `mateTribe` / `fromPayload` (Share the Wealth, Antsy, Toot Toot). Both phases
  | 'passTargetMinion' // cast: pass the targeted Shop or board minion to your teammate, free (Handout; CueBee's Pass)
  | 'duosFirstPassFree' // passive marker: your first pass each turn costs no Gold (Brian's Pal). Read by `duosPassCost`
  | 'teamPassBuffSelf' // `passedCard` / `teamPassedCard`: this gains +attack/+health permanently (Hitchhiker)
  | 'giftTeammateGold' // give your teammate `amount` Gold (Duos runes). Both phases (combat: lands at settle)
  | 'giftTeammateTripleReward' // give your teammate a Triple Reward (Duos runes). Both phases
  | 'teammateSoldGainStats' // `teammateSold`: this gains the sold minion's stats (`oncePerTurn`; gilded doubles) (Hippie Hulk)
  // ── DUOS-ONLY CARDS, batch A (owner design 2026-10-30) ──
  | 'aleCastBuffShop' // `spellCast` (Ale only): permanently buff every minion in the Shop (Aleus). Both phases
  | 'aleCastGiftTeammate' // `spellCast` (Ale only): give your teammate a copy of the cast Ale, `perTurn` times a turn (Bratworst Buck). Both phases
  | 'passedSpellGetCopy' // `passedCard` (`spellOnly`, `oncePerTurn`): get a copy of the passed Shop Spell (Galfagan)
  | 'demonConsumesShop' // `passedCard`: a random friendly Demon consumes a random Shop minion; gilded = double stats (Proxus)
  | 'spellBuffTeamLeftmost' // cast: your AND your teammate's left-most minion +attack/+health, spell power folded (Broshake)
  | 'megamimicCopy' // Megamimic (Duos rune token): passive marker. At every Start of Combat it becomes an exact combat-only copy of the teammate's highest-Health minion (`core/combat/megamimic.ts`, read by `simulate`)
  | 'discoverRestToTeammate' // cast: Discover a minion; your teammate gets the other options as gifts (Disco). Shop only (a Discover)
  | 'discoverSpellShareTeammate' // cast: Discover a spell; your teammate gets a copy of the pick (Double Down). Shop only (a Discover)
  | 'discoverMateTribePass' // Shout: Discover a minion of your teammate's most common type and pass it to them (Matchmaker). Combat: a random one, gifted at settle
  | 'dealtDamageGoldNextTurn' // Goldvein: "Pummel (6): Gain 3 Gold next turn. (Once per combat)" — Han Gover's damage-dealt meter (`noteDamageDealt`) with a Gold-next-turn body (`grantBonusGold`), latched once per combat on the instance (`pummelFired`); the tally is LIFETIME (seeded from the run card, carried back whole — carry-over ruling 2026-09-21), a payout per multiple of 6 crossed, one per combat; gilded doubles G (combat)
  // ── CASCADES BEASTS (owner 2026-11-29; bodies in `effects/cascadesBeasts.ts`) ──
  | 'onSummonTribeGainSelf' // Cluck: another friendly `tribe` minion is summoned (Shop play / Shop summon / combat summon) -> this gains +attack/+health PERMANENTLY, both phases
  | 'rallyBuffHandTribePerTribePlayedTurn' // War Colt (2026-12-11): Rally, a random `tribe` minion in hand gains +attack/+health for every `tribe` minion played this turn, permanently (both phases)
  | 'rallyBuffRightPerTribePlayedGame' // War Colt: Rally, the minion to the right gains +attack/+health for every `tribes` minion played this game (the run tally; both phases)
  | 'rallyBuffRightmostTribe' // Kong: Rally, your right-most `tribe` minion gains +attack/+health (both phases)
  | 'afterTribeAttackBuffTribe' // Bloodmoon: AFTER a friendly `tribe` minion attacks, your `tribe` minions gain +attack/+health (combat: once the swing resolves; Shop: on the Rally broadcast)
  | 'handSummonOnTribeDeath' // Griff (passive marker, read at combat's death site): while this is in HAND, a friendly `tribe` death summons a copy of it (the Spirit hand-summon), once per combat
  | 'equipmentBuffTribeTargetPerPlayed' // Treat Bag: the aimed `tribe` minion gains +attack/+health, repeated for every `tribe` minion played this turn (recruit)
  | 'equipmentReturnToHandBuff' // Leash: the aimed `tribe` minion returns to hand and gains +attack/+health (recruit)
  | 'equipmentDestroyGiveStats' // Culling Knife: destroy the aimed `tribe` minion and give its stats to a random other friendly minion (recruit)
  // ── Cascades, Neutrals + spells (2026-11-29) ──
  | 'spellGainGoldIfTypes' // Pocket Change: cast, gain `amount` Gold if you control minions of `types` different types (Shop only)
  | 'armNextAleExtraCast' // Last Orders: cast, your next Dwarven Ale cast from hand this turn casts an additional time (Shop only)
  | 'spellTuneUp' // Tune-Up: cast, refresh the selected Equipment's own charges; its next use costs `less` less (Shop only)
  | 'spellCopyTargetPlain' // Mirror Image: cast, get a plain copy of the target friendly minion (Shop only)
  | 'spellResetQuest' // Again!: cast, the target Quest minion that has paid its Reward counts its Quest from 0 again (Shop only)
  | 'equipmentUsesAndDiscount' // Grand Architect: a PASSIVE marker (never dispatched). While on board every Equipment has `uses` more own charges and costs `less` less (`equipmentAuraOf`)
  | 'deathrattleDamageLowestEnemy'; // Set 2 rune Imp Legion's graft: Echo — deal `amount` to the lowest-Health living enemy, `hits` times (both phases; the Shop has no enemies, so it is inert there by membership)

export interface EffectDef {
  on: GameEvent;
  do: EffectFactoryId;
  params?: Record<string, unknown>;
  /**
   * CELESTIAL gate — this effect only fires while its owner holds the named alignment. `'dawn'` fires for a
   * Dawn or ECLIPSE minion, `'dusk'` for a Dusk or Eclipse one; absent means "always", so every existing card
   * is unaffected. Eclipse getting BOTH halves falls straight out of that rule rather than needing a third
   * branch — which is the whole reason the gate lives on the effect instead of on a pair of card fields.
   */
  align?: 'dawn' | 'dusk';
  /**
   * COMBAT-ONLY gate (owner ruling 2026-08-20, Sunmane Herald): this effect fires in COMBAT only — the shop
   * dispatchers (`fireShopRally` / `socBoardEffects`) skip it entirely, so it never gets an End-of-Turn beat
   * and never counts as "a Rally/SoC to trigger" in the shop. Data-level, not a phase check inside a body:
   * Sunmane's viral Rally graft loops unboundedly under Rune of Lasting Cadence (every grant mints new
   * permanent ralliers), so the card is scoped out of the shop at the definition. Absent = fires in both
   * phases, so every existing card is unaffected.
   */
  combatOnly?: boolean;
}

/** Does an effect gated on `align` fire for a minion currently holding `have`? Eclipse counts as both sides;
 *  an ungated effect always fires; a gated effect on a board with no alignment context does not. */
export function alignAllows(effect: EffectDef, have: Alignment | undefined): boolean {
  if (!effect.align) return true;
  if (!have) return false;
  return have === 'eclipse' || have === effect.align;
}

/** Immutable card definition (data). Never mutated — cloned into Minions. */
/**
 * QUEST, THE MINION KEYWORD (owner design 2026-11-25). Not the run-level quests (`QUEST_DEFS`, hero quests, the
 * `journey` counter): this is a per-minion counter printed on the card. A Quest minion tracks ONE behaviour toward
 * `goal.count` while it stands on its owner's board and pays `reward` exactly once. Everything about it is named
 * `minionQuest*` in code so the two systems never get confused. Rules: docs/GAME-RULES.md, "Quest (minion keyword)".
 *
 * Goal kinds (where each is counted: `tickMinionQuests` in sim/minionQuest.ts for the Shop, `tickMinionQuests` in
 * simulate.ts for combat):
 *  - `play`         minions you play from hand. `tribe` narrows it; `ownType` narrows it to the type this copy rolled
 *                   when it showed up: in the Shop row, or on reaching the hand or board (`minionQuestTribe`).
 *  - `summonCombat` minions summoned on your side during combat (`tribe` narrows it).
 *  - `summon`       minions summoned on your side in EVERY phase (`tribe` narrows it): each Shop `onSummon` (a minion
 *                   played from hand and a token summoned in the Shop alike, the same arrivals Shop summon watchers hear)
 *                   and each combat summon. Season 1 Moshmellows (2026-12-21: "summon 6 Demons").
 *  - `rally`        Rally triggers on your side (every fire, re-fires included), Shop Rallies too.
 *  - `consume`      minions you Consume (Fodder and Shop minions).
 *  - `damageDealt`  damage THIS minion deals in combat.
 *  - `shout`        Shout triggers on your side (every fire), Shop, End of Turn and combat.
 *  - `spellCombat`  spells your side casts during combat.
 *  - `goldSpent`    Gold you spend (counted Gold, the `spendGold` chokepoint).
 *  - `buffed`       stat gains landing on THIS minion (one per gain), Shop and combat.
 *  - `rubyOnSelf`   Rubies cast on THIS minion, from any source (one per Ruby; a bounce hop is not a cast), Shop and combat.
 *  - `rubies`       Rubies you get, Shop and combat (a fight's Ruby counts on its `onGetRuby`, not again at settle).
 *  - `sell`         minions you Sell (`tribe` narrows it).
 *  - `turns`        turns this minion starts on your board.
 *  - `gainCard`     cards added to your hand, any card from any source (the `fireOnGainCard` chokepoint; a card a fight
 *                   hands you counts when it reaches the hand at settle). Season 1, Eugie (owner planner 2026-12-21).
 * FABLE'S goals (The Storyteller, owner 2026-12-26), counted in both phases where the thing can happen in both:
 *  - `cast`         spells you cast (a Ruby is not one).
 *  - `refresh`      times you Refresh the Shop.
 *  - `attack`       attacks made by your minions.
 *  - `friendDeath`  your minions that die.
 *  - `win`          fights you win.
 *  - `playTier`     minions you play of Tier `minTier` or higher.
 *  - `playGilded`   Gilded minions you play.
 *  - `shopTier`     a Shop Tier to reach: the count IS the Tier, so a Tier you already have counts.
 */
export type MinionQuestGoal =
  | { kind: 'play'; count: number; tribe?: Tribe; ownType?: boolean }
  | { kind: 'summonCombat'; count: number; tribe?: Tribe }
  | { kind: 'summon'; count: number; tribe?: Tribe }
  | { kind: 'sell'; count: number; tribe?: Tribe }
  | { kind: 'rally' | 'consume' | 'damageDealt' | 'shout' | 'spellCombat' | 'goldSpent' | 'buffed' | 'rubies' | 'rubyOnSelf' | 'turns' | 'equipment' | 'gainCard' | 'cast' | 'refresh' | 'attack' | 'friendDeath' | 'playTypes' | 'haveAttack' | 'buyInTurn' | 'playGilded' | 'shopTier'
    /* Fable (owner 2026-12-27, "we will need to have a good amount of objectives") */ | 'buyMinion' | 'playShout' | 'playEcho' | 'echo' | 'enemyDeath' | 'unspent' | 'fullBoard' | 'haveHealth' | 'teamAttack' | 'sameType'; count: number }
  | { kind: 'playEither'; count: number; tribes: [Tribe, Tribe] }
  | { kind: 'playTier'; count: number; minTier: number };
/**
 * What a completed minion Quest pays, once. A Gilded Quest minion doubles the NUMBERS (Discover count, max Gold, the
 * Shop buff, Triple Rewards), never the goal; its `card` reward is ONE Gilded copy per plain copy it would have
 * given, not two plain ones (owner 2026-11-29).
 *  - `card`         get `cardId` in hand (`count` copies, default 1).
 *  - `discover`     Discover a minion: `tier` (exact tier; absent = your Shop tier), `tribe`, `count` Discovers (default 1).
 *  - `evolve`       this minion becomes `into`, keeping its stats, buffs and keywords (Tara's ascend). Happens mid-fight.
 *                   A "becomes" reward (the minion gains a new text) is an `evolve` into a form with the same name and art.
 *  - `shopBuff`     minions in the Shop get +attack/+health (this Shop's row and every later offer).
 *  - `maxGold`      +`amount` max Gold.
 *  - `tripleReward` a Triple Reward (`count`, default 1).
 *  - `summon`       summon `count` (default 1) `cardId` beside this minion. Gilded doubles the count. Season 1, Chelsea Grin.
 *  - `randomMinion` get `count` (default 1) random minions of a class (`filter`: a Shout minion) at or below your Shop
 *                   tier, from the run's pool. Gilded doubles the count. Season 1, Eugie (owner planner 2026-12-21).
 */
export type MinionQuestReward =
  | { kind: 'card'; cardId: string; count?: number }
  | { kind: 'discover'; tier?: number; /** With `tier`: any tier from this one up to `tier` (Pack Mother: 5 or 6). */ minTier?: number; /** Time Capsule (owner 2026-12-15): exactly this many tiers ABOVE your Shop tier when it pays, capped at the run's top tier. */ aboveShopTier?: number; tribe?: Tribe; count?: number; /** White Belt Walter: each Discover is a PAIR, a Shop spell first and then the minion. */ withSpell?: boolean }
  | { kind: 'evolve'; into: string }
  | { kind: 'shopBuff'; attack: number; health: number }
  | { kind: 'maxGold'; amount: number }
  /** Pip: gain `amount` Gold when it pays. Gilded doubles. */
  | { kind: 'gold'; amount: number }
  /** Pip: Discover a Shop spell. Gilded: two Discovers. */
  | { kind: 'discoverSpell' }
  | { kind: 'tripleReward'; count?: number }
  | { kind: 'randomMinion'; filter: 'shout'; count?: number }
  /** Gilligan (owner 2026-12-15): your board minions get +attack/+health, then the reward IMPROVES by `improve` for
   *  every later payout of this card in the run (a second Gilligan, or the same one reset by Again!). */
  | { kind: 'boardBuffImprove'; attack: number; health: number; improve: number }
  /** Chelsea Grin (Season 1 Undead, owner planner 2026-12-21): "summon 3 Skeletons". `count` copies of `cardId` summoned
   *  onto the board beside the Quest minion (a full board Overflows, like any Shop summon). A Gilded Quest minion summons
   *  twice as many plain copies (owner 2026-12-23). */
  | { kind: 'summon'; cardId: string; count?: number };
export interface MinionQuestDef {
  goal: MinionQuestGoal;
  reward: MinionQuestReward;
  /** FABLE only (owner 2026-12-26): its fight goals keep counting for the whole fight after it dies. Every other Quest
   *  minion stops counting at its death. */
  countsWhenDead?: true;
}
/**
 * THE CORE (Nexus, owner 2026-12-26). Kept on the copy, so the board, the fight, a served snapshot and every text chain
 * read the same record. `sim/core.ts` owns every change to it and compiles it into `grantedEffects`.
 */
export interface CoreState {
  /** The number everything about the Core uses: 1, and more only from Shards. */
  pulse: number;
  /** How many of each Shard it holds, by Shard card id. */
  shards: Record<string, number>;
  /** What each kind has given in all. A Shard's number is fixed when it is bought, so this is a sum, not a product. */
  given: Record<string, number>;
  /** Shards bought this game (the Surge Shard). A Discovered or doubled one is not a purchase. */
  bought: number;
  /** The last Shard bought, by card id (Matching Cut). */
  last?: string;
  /** Its Awakening, by id. Never more than one. */
  awake: string[];
  /** Minions sold towards the Hungry Awakening, 0-2. */
  sold?: number;
  /** Gold spent towards the Frothing Awakening's next Ale. */
  spent?: number;
  /** Shop spells cast towards the Spellbound Awakening's next gift. */
  cast?: number;
  /** Ancient of Bonds, for the Core's own words: its End of Turn gives everything to every minion. */
  everyMinion?: true;
}

/** THE Quest this copy is on: the one it rolled, else its card's own. Every reader of a minion's Quest goes through here. */
export function minionQuestDefOf(def: Pick<CardDef, 'quest'> | undefined, copy?: { minionQuestRolled?: MinionQuestDef }): MinionQuestDef | undefined {
  return copy?.minionQuestRolled ?? def?.quest;
}
/** The type a counted minion (the one played / summoned / sold) must be for `goal`, for a copy that rolled `rolled`:
 *  a tribe, `undefined` = any minion counts, `false` = nothing counts yet (an `ownType` goal with no type rolled).
 *  The ONE tribe rule; each phase applies it with its own "is this body that type" predicate. */
export function minionQuestTribe(goal: MinionQuestGoal, rolled?: Tribe): Tribe | false | undefined {
  if (goal.kind === 'play' && goal.ownType) return rolled ?? false;
  return goal.kind === 'play' || goal.kind === 'summonCombat' || goal.kind === 'summon' || goal.kind === 'sell' ? goal.tribe : undefined;
}
/**
 * QUEST vs EVOLVE (owner 2026-12-19, R-EVOLVE-NOT-QUEST-01). Both ride `CardDef.quest` (one counter, one tally, one
 * combat half), but they are two different things to the player. An EVOLVE minion (`reward.kind === 'evolve'`) prints
 * "When <goal>, **Evolve** into **X**.", never resets, and is NOT a Quest for anything that reads Quests (Questie's
 * Discover; Bounty Board pays for an Evolve only because it names Evolves). A QUEST minion is every other `quest` card: it pays, then resets at the next Start of Turn.
 * Read these two, never `!!def.quest`, wherever "a Quest" matters.
 */
export function isEvolveMinion(def: Pick<CardDef, 'quest'> | undefined): boolean {
  return def?.quest?.reward.kind === 'evolve';
}
export function isQuestMinion(def: Pick<CardDef, 'quest'> | undefined): boolean {
  return !!def?.quest && def.quest.reward.kind !== 'evolve';
}

export interface CardDef {
  id: string;
  name: string;
  tribe: Tribe;
  /** Optional second tribe — a dual-type minion (e.g. Heckbinder = Demon/Mech). Counts as both
   *  tribes for tribe checks (Magnetic targeting, tribe buffs) and renders a split-hue card. */
  tribe2?: Tribe;
  /** Counts as EVERY non-neutral tribe simultaneously: receives all tribe buffs and can Magnetize onto
   *  any non-neutral minion (Chaos Attachment). Absent = normal tribe matching. */
  universalTribe?: boolean;
  /** ORCHESTRAL (Season 1, R-S6-ORCHESTRAL-01): one of the neutral musicians that share one run-wide count of improves
   *  (`orchestralImproves`), each growing by its own amount. A group, not a tribe: only text that names Orchestral minions reads it. */
  orchestral?: boolean;
  /** An "Imp" — the target of imp-buff effects (Fodder Feeder, Imp King, Brood Matron, Ritualist, Bane).
   *  Currently the 1/1 Imp token only. Run-wide imp buffs accrue into `RunState.impBuff` and apply to these
   *  in combat (imps are combat-summoned tokens); combat imp buffs target these directly. */
  imp?: boolean;
  tier: Tier;
  attack: number;
  health: number;
  keywords: Keyword[];
  effects: EffectDef[];
  /** Exact newcomer-facing text (handoff A.7), shipped verbatim. */
  text: string;
  /** Explicit golden (tripled) text — used verbatim when the card is golden, overriding the naive
   *  number-doubler. Needed when golden changes a *count* (Buddy Buddy adds two minions, Soulfeeder
   *  two Fodder) or for grammar ("1 more time" → "2 more times"). Cards where doubling the printed
   *  numbers is already correct leave this unset. */
  goldenText?: string;
  /** Non-buyable token (e.g. Pup, Stray, Imp). */
  token?: boolean;
  /** DUOS-ONLY (owner design 2026-10-30, R-DUOS-CARDS-01): drawable only in a Duos run (Versus Duos, Ranked Duos).
   *  These cards live in `cards/duos/`, outside every set manifest; `duosPoolFor` appends them to a set's pool when
   *  their tribe is one of the set's tribes (neutrals and spells always). Every other run never sees them. */
  duos?: boolean;
  /** CELESTIAL — this card's text changes with its board ALIGNMENT (Dawn / Dusk / Eclipse). Drives the
   *  alignment HUD: the strip appears once any Celestial is on the board. See `Alignment`. */
  celestial?: boolean;
  /** Binary Star: Orbits on the minions ADJACENT to this one trigger an additional time. */
  orbitExtraAdjacent?: boolean;
  /** Astraeus, Totality: while THIS is Eclipsed, every Orbit on your board triggers an additional time. */
  orbitExtraBoard?: boolean;
  /** HENCHMAN — a hero-bound recruit (owner spec 2026-08-03). A minion like any other, but never offered
   *  in shops: it is reachable only through the hero that names it (`HeroDef.henchman` in @game/sim), at a
   *  Gold cost that falls each round (win −3 / loss −2). Global-registry doctrine, same as tokens. */
  henchman?: boolean;
  /** This card NEVER combines into a golden, however many copies you hold. For cards whose identity lives on
   *  the INSTANCE rather than the def: a Mage-Pup carries the spell it was taught (`taughtSpellId`), so three
   *  of them are three different cards wearing one id, and a triple would have to silently pick one spell and
   *  bin the other two (owner ruling 2026-07-24: Mage-Pups cannot be tripled in any circumstance). */
  noTriple?: boolean;
  /** "This card can't be Gilded" (Triple Seeker, Cascades): copies never combine (it implies `noTriple`) and every
   *  effect that Gilds a minion skips it (`gildMinion` is a no-op on it; Golden Touch never picks its offer). */
  noGild?: boolean;
  /** A SPELL that only does something with an Equipment (Tune-Up, Cascades): the Shop, spell Discovers and random
   *  spell grants offer it only while the player holds an Equipment or a board minion grants one (`runSpells`). */
  needsEquipment?: boolean;
  /** A REWARD SPELL (Copycat): a token that is NOT a Shop spell — the reducer resolves it once, with no cast
   *  bookkeeping and no multipliers. Narrower than `token` on purpose: Implosion is a token AND a real
   *  Shop spell, so gating on `token` alone silenced its Nimbus doubling (caught by test 2026-08-02).
   *
   *  RENAMED from `gift` on 2026-08-26, when GIFTS became a real player-facing card class (see `gift`). The
   *  two are deliberately different: a reward spell counts as NO cast at all, while a Gift DOES count as a
   *  spell cast — it is only barred from being a *Shop* spell (no copies, no multipliers). */
  rewardSpell?: boolean;
  /** Tara → Taragosa: after being granted stats `ascendAt` times in combat, this card ascends to
   *  `ascendInto` at settle — keeping its accumulated (Engraved) stats, like Spirit Pup's transform. */
  ascendAt?: number;
  /** Bounty Bot: "immune while attacking" for this many combats after it enters play — the attacker takes no
   *  retaliation on its own swings. Tracked per-instance via `BoardMinion.attackImmuneLeft`. */
  attackImmuneTurns?: number;
  /** Mauron: "Immune while attacking" with NO charge limit — it never takes retaliation on its own swings.
   *  `attackImmuneTurns` is a DEPLETING counter (Bounty Bot spends one per swing), so an always-on version
   *  needs its own flag rather than a large sentinel number. Seeds `attackImmuneLeft` to 1 and the swing
   *  site skips the decrement, which keeps the per-instance value JSON-safe (no Infinity in a save). */
  attackImmuneAlways?: boolean;
  /** Immune Iggy (Set 3, 2026-10-15): a GILDED copy's `attackImmuneTurns` (Gilded: 4 immune swings, not 2). Absent =
   *  the gilded copy keeps `attackImmuneTurns` (Bounty Bot). */
  attackImmuneTurnsGilded?: number;
  /** Mauron: when this attacks it also damages an ADJACENT enemy — ONE of them, or BOTH when gilded. Not
   *  Cleave, which always hits both and is a player-facing keyword; this is a per-card splash. */
  splashAdjacent?: boolean;
  /** Porkbelly (set 3): when this attacks, it first summons a Gemheart Golem carrying this minion's Ruby
   *  tally (doubled when gilded), and the GOLEM takes the swing at Porkbelly's own target. If the golem
   *  fells it, Porkbelly settles — no swing, no retaliation. A card-def flag rather than an `onAttack`
   *  effect because it INTERRUPTS the exchange, which no effect factory can reach. */
  vanguardGolem?: boolean;
  /** This card makes whole FAMILIES of trigger fire extra times (Sylus, Drakko, Chronos, Uron). Resolved
   *  through `extraTriggerFires` — never by a hardcoded card-id check. */
  triggerMultiplier?: TriggerMultiplierDef;
  /** A BOARD-AURA Shout extra (Orivax, owner 2026-10-07: "Your Shouts trigger 2 additional times"): while this
   *  minion is on its side's board, every Shout that side triggers fires this many more times (golden doubles it;
   *  every copy stacks). Folded through `boardShoutExtras` into the SAME channel as the run-wide Shout extras
   *  (Rune of the Choir's `shoutExtraAlways`): Shop `shoutFireCount`, combat `ctx.shoutCarryExtras` — so it adds
   *  to them in both phases, rather than multiplying with them as a `triggerMultiplier` would in combat. */
  shoutExtraAura?: number;
  ascendInto?: string;
  /** QUEST (minion keyword, 2026-11-25): this minion's per-instance goal and one-time reward. See `MinionQuestDef`. */
  quest?: MinionQuestDef;
  /** Combat: this minion attacks immediately when summoned mid-fight, out of turn order — then joins the
   *  normal rotation (Twilight Whelp's 3/3 Whelp). Drained by the immediate-attack queue in `simulate`. */
  attackOnSummon?: boolean;
  /** A spell, not a minion: cast from hand for an effect, never takes a board slot. */
  spell?: boolean;
  /** A GIFT (owner design 2026-08-26). A Gift is a `spell` in every presentational sense — same plate, same
   *  art frame, cast from hand — and it DOES count as a spell cast (tallies, `spellCast` watchers, the
   *  Ruby+Spell umbrella). What it is NOT is a **Shop spell**: it never appears in the shop, is never offered
   *  by a spell Discover or a random-spell grant, and can never be duplicated by the spell-copy effects
   *  (Steward, Recaller, Recurrence, Mushy, the echo runes) or repeated by a cast multiplier. Gifts live
   *  outside every set manifest, so they are absent from `poolOf()` by construction; this flag is what the
   *  cast-time copy/repeat paths key on. Gifts are free (`cost: 0`) and arrive in hand from a rune or hero. */
  gift?: boolean;
  /** A TARGETED Gift the set-3 Yazzus may repeat (Tower Shield, Clue — owner 2026-09-09: "your targeted spells
   *  cast an additional time"). Every other cast multiplier still leaves a Gift alone. Only meaningful with
   *  `gift: true` and a `target`. */
  giftMulticast?: boolean;
  /** A CARD-MINTED SHOP SPELL (Tower Shield, Clue: owner 2026-12-02 "keep it as a shop spell", 2026-12-03 "tower
   *  shields are not getting shop spell buffs"). A card mints it into hand (`battlecryGetHandSpell`), so it is
   *  absent from every set manifest and can never appear in the shop or a spell Discover. In every RULE it is a Shop
   *  spell: it takes spell power, every cast multiplier and repeat, the copy effects, and it counts for "when you cast a
   *  Shop spell" (`isShopPoolSpell` accepts it without pool membership). Never set together with `gift`. */
  mintedShopSpell?: boolean;
  /** A WHISPER (Set 4, owner 2026-10-13): a Gift-class hand spell (`gift: true`) that a card GRANTS rather than
   *  hands over once. It counts as a spell cast (never a Shop spell), vanishes from hand at End of Turn if it was
   *  not cast (and then counts as nothing), and comes back at the next Start of Turn while its granting card is
   *  still on your board. Its stat grant is TEMPORARY: kept through that turn's combat, removed at the next Start
   *  of Turn (`BoardCard.whisperBuffs`). See `sim/whisper.ts`. */
  whisper?: boolean;
  /** Warding Ruby (set 2): a Ruby that ALSO grants this keyword (Ward = `DS`) to the minion it's played on —
   *  permanent when cast in the shop phase (the reducer's play-Ruby branch bakes it onto the board card). */
  rubyGrantKeyword?: Keyword;
  /** A special Ruby's KOBOLD rider (Golden / Splintered / Ripple / Dark — see `RubyRider`). Resolved by the
   *  reducer's play-Ruby branch on the Ruby's direct landing, only when the target is a Kobold. */
  rubyRider?: RubyRider;
  /** A **Ruby** (set 2 Kobolds): a spell-like token that is NOT a Shop Spell — it plays from hand like a
   *  targeted spell (drag onto a minion) to grant that minion the Ruby's current Attack/Health as a buff,
   *  but it does NOT count for Shop-Spell triggers (Archmagus Guel, `spellsCast`). Rubies have their own
   *  cast counter; some cards trigger on the umbrella of BOTH (see the cast taxonomy in the reducer). A Ruby
   *  carries stats (base 1/1 + the run's `rubyBonus`, baked when minted) and is consumed on cast. */
  ruby?: boolean;
  /** This spell resolves exactly once — spell-quantity multipliers can't make it fire twice
   *  (Channeling the Devourer: devouring two minions would be absurd). */
  singleCast?: boolean;
  /** Purchase cost. Minions omit this (they use CONFIG.minionCost); spells set it. */
  cost?: number;
  /** Requires picking a target when played/cast. `'friendly'` = a friendly board minion only (spells
   *  whose text says "a FRIENDLY minion", targeted Battlecries); `'any'` = a friendly minion OR a tavern
   *  offer — buff it pre-buy (spells whose text says just "a minion", e.g. Shatter, Front to Back). */
  target?: 'friendly' | 'any';
  /** Restricts a `target: 'friendly'` pick to one tribe and excludes self (Toxin Tender →
   *  another friendly Undead). Absent = any friendly minion may be chosen. */
  targetTribe?: Tribe;
  /** Restricts a `target: 'friendly'` pick to minions of this tier or lower (Eyes of Aresmar → a
   *  Tier 4 or lower minion). Absent = no tier cap on the pick. */
  targetMaxTier?: number;
  /** Excludes golden (tripled) minions from a `target: 'friendly'` pick (Displacement — you can't trade
   *  away a triple). Absent = goldens are valid targets. Mirrored by Darah's Displace power in `swapWithTavern`. */
  targetNoGolden?: boolean;
  /** Card ids a `target: 'friendly'` spell may never take (Second Draft can't return Recaller: the copy-and-replay
   *  loop, owner 2026-12-06). Read through `spellRefusesTarget`. Absent = no card is excluded. */
  targetNotCards?: readonly string[];
  /** A `target: 'friendly'` spell that never takes a Quest minion whose Quest is STILL IN PROGRESS (Again!, owner
   *  2026-12-15: "if it is cast on a QUEST minion that is in progress, it should fail that cast and go back to hand").
   *  Every other friendly minion is a legal aim, a minion with no Quest included (the cast is spent and does nothing
   *  to it). Read through `spellRefusesTarget`, so every cast path and the aim picker agree. Absent = no such rule. */
  targetNotOpenQuest?: boolean;
  /** Excludes the SOURCE minion from its own `target: 'friendly'` pick (Graverobber can't destroy itself).
   *  `targetTribe` already implies this; use this flag for an otherwise-unrestricted pick. Absent = self is a
   *  legal target. Enforced in the reducer (`battlecryTarget`, authoritative) and mirrored by the aim UI. */
  targetNotSelf?: boolean;
  /** Restricts a `target: 'friendly'` pick to minions that HAVE an End of Turn effect (Roomworks, owner 2026-10-10:
   *  "only minions with an End of Turn effect are valid"). Enforced by the reducer (`battlecryTargetAllowed`) and
   *  mirrored by the aim UI. */
  targetHasEndOfTurn?: boolean;
  /** Demons: stat multiplier when this minion consumes a Fodder (Voracious Imp = 2; golden = +1).
   *  Default (absent) is 1 — a plain Demon gains the fodder's base stats. */
  fodderMult?: number;
  /** Commander Impala: Critical Strike — the probability (0–1) that each of this minion's attack swings
   *  deals DOUBLE damage. Seeded off the combat RNG, rolled per swing. Pairs with the 'CR' keyword pill. */
  critChance?: number;
  /** Money Bot: while this (or a Mech it magnetized into) is on the board, the player's max mana
   *  per turn is raised by this much (golden doubles). Recruit-only; lost when the card leaves. */
  manaPerTurn?: number;
  /** Better Bot: base Rally amount — when this (or a Mech it's magnetized onto) attacks, your OTHER
   *  Mechs get +this Attack. Stacks: each Better Bot magnetized onto a host adds its amount to the host. */
  rallyMechAtk?: number;
  /** Harry Botter: passive spell-power aura — while this (or a Mech it magnetized into) is on the board,
   *  stat-granting spells get +this/+this (golden doubles). Recruit-only; read by `spellStatBonus`. */
  spellAura?: number;
  /** Prismcaster (set 2): while this (× golden) is on the board, a Ruby played FROM HAND casts this many EXTRA
   *  times — its buff (and any `onRubyPlayed`) applies `1 + Σ rubyExtraCast` times. Recruit-only. */
  rubyExtraCast?: number;
  /** Queen Morro (owner 2026-12-10): while on your board, every SHOP spell you cast from hand casts this many more
   *  times (x2 Gilded), added like every "additional time" source. Never a Ruby, a Gift or a Whisper. Recruit-only. */
  shopSpellExtraCast?: number;
  /** Suulomades (Season 1, owner planner 2026-12-21): while on your board, a TARGETED spell you cast from hand on a
   *  DRAGON casts this many more times (x2 Gilded), added like every "additional time" source. Shop spells, Rubies and
   *  aimed Whispers / Gifts alike (the Yazzus reach). Recruit-only; read by `dragonTargetExtraCasts`. */
  dragonTargetExtraCast?: number;
  /** Danny (Season 1, owner planner 2026-12-21): "Rubies cast on this cast an additional time." Every Ruby cast ON this
   *  minion (from hand, by a card, in the Shop or in combat) casts this many more times (x2 Gilded). Read at the Ruby
   *  chokepoints (`rubyOnSelfExtraCasts`: the hand Ruby path, the Shop arena's `playRubiesOn`, combat's `playRubyOn`). */
  rubyOnSelfExtraCast?: number;
  /** Heckbinder: passive Fodder aura — while this (or a host it magnetized into) is on the board, every
   *  NEW Fodder (tavern offer, conjure, steal) gets +attack/+health more (golden doubles). Recruit-only;
   *  folded into `cardBuff` via `fodderAuraLiveBonus`. */
  fodderAura?: { attack: number; health: number };
  /** Choose One: when played, the player picks one of these options; its `effects` then resolve
   *  as the card's Battlecry (in place of `onPlay`). Each option carries its own display text. */
  chooseOne?: { text: string; goldenText?: string; effects: EffectDef[]; target?: 'friendly' | 'any' }[];
  /** Set 2 — Orivax: when GOLDEN, a Choose-One applies ALL its options instead of the one picked ("Gilded:
   *  Gain both"). General flag, not Orivax-specific. Only meaningful with `chooseOne`. */
  chooseBothWhenGolden?: boolean;
  /** Discover-on-play: playing this card opens a Discover (a peek) and consumes the card — no board slot,
   *  no `cast` effect, and never multiplied by spell-quantity (Yazzus). Used by the tavern Discover spells
   *  (Sprout, Help Wanted, Tribe Portal, Corpse Board) and the golden Triple Reward token. The tier/tribe
   *  are resolved at play time from the live run (see `DiscoverOnPlay`). Replaces what was a per-card-id
   *  branch in the reducer — new Discover spells are now data-only. */
  discoverOnPlay?: DiscoverOnPlay;
}

/** Declarative spec for {@link CardDef.discoverOnPlay}. The offer tier is `exactTier` if set, otherwise the
 *  current tavern tier plus `tierOffset` (default 0). A bare `{}` Discovers from EVERY tier up to the current
 *  one (the standard Discover pool). Set `exactCurrentTier` to restrict the pool to your current tier ONLY. */
export interface DiscoverOnPlay {
  /** Fixed offer tier, ignoring the tavern tier (Sprout = always Tier 1). */
  exactTier?: number;
  /** Restrict the pool to your CURRENT tavern tier only (Key Findings: "a minion from your tier"), resolved at
   *  play time. Distinct from `exactTier` (a fixed number) — this tracks the live tier. */
  exactCurrentTier?: boolean;
  /** Added to the current tavern tier to choose the offer tier, engine-capped (Triple Reward = +1). */
  tierOffset?: number;
  /** Narrow the pool to minions with this trigger (`equip`: a minion that grants Equipment, Dig Site). */
  filter?: 'battlecry' | 'deathrattle' | 'equip' | 'quest';
  /** Restrict to one tribe; `'dominant'` resolves to the player's most-common board tribe at play time
   *  (Tribe Portal). A tribe-less board falls back to an unfiltered Discover. */
  tribe?: Tribe | 'dominant';
  /** Bias the offer toward the highest eligible tier when the pool spans tiers (the reward's peek-up bias). */
  topTierFirst?: boolean;
  /** Discover a SHOP SPELL instead of a minion (Rift-Sunk Codex). When set, every other field is ignored —
   *  a spell Discover always draws from the tavern spell pool up to the current tier. */
  spell?: boolean;
  /** Hourglass Reserve: the picked minion is locked in hand until NEXT turn (can't be played this turn). */
  lockUntilNextTurn?: boolean;
  /** Funeral on Loan: the picked minion is BORROWED — playing it triggers its Echo (Deathrattle) and destroys
   *  it instead of putting it on the board. */
  borrowed?: boolean;
  /** Cap the offer tier at this value instead of the rift's normal maximum, so a Discover can reach a tier the
   *  player couldn't otherwise (Beyond the Summit: current + 1, "up to Tier 7"). */
  maxTier?: number;
  /** Keywords baked onto the PICKED card as it enters hand (Grave Invitation: an Echo minion that also gains
   *  Rise + Taunt). Applied once, at the pick — the same shape the quest rewards' `grantKeywords` uses. */
  grantKeywords?: Keyword[];
}

// ── Quests ───────────────────────────────────────────────────────────────────────────────────────────────
/** A quest's tier — one per quest-turn: wave 4 = lesser, wave 8 = greater, wave 12 = capstone. */
export type QuestTier = 'lesser' | 'greater' | 'capstone';
/**
 * The player action a quest objective counts. Two families:
 *  - RECRUIT-phase (ticked +1 per action in the reducer): `buy` / `play` / `sell` / `roll`; `summon` counts
 *    every minion that ENTERS your board during recruit (plays PLUS tokens from Shouts/Echoes); `shout` counts
 *    Battlecry minions you play. `tribe` narrows `buy` / `summon` to one tribe.
 *  - COMBAT-phase (tallied inside `simulate()`, applied +N post-combat in settleCombat): `attack` = your
 *    minions' attacks; `summonCombat` = minions summoned to your board mid-fight; `slaughter` = enemy minions
 *    your minions kill (the on-kill / Slaughter hook); `deathrattle` = your Deathrattles ("Echoes") that fire.
 *    `tribe` narrows `attack` / `summonCombat` / `slaughter` to the acting/summoned minion's tribe. */
export type QuestObjectiveEvent =
  | 'buy' | 'play' | 'sell' | 'roll' | 'summon' | 'shout'
  | 'attack' | 'summonCombat' | 'slaughter' | 'deathrattle'
  // The Red Trail: `slaughterKeyword` counts Slaughter-KEYWORD triggers — a player minion with an on-kill effect
  // felling an enemy by attacking (distinct from `slaughter`, which counts ANY kill and reads "Kill N enemies").
  | 'slaughterKeyword'
  // Dragon set: `spendGold` counts Gold spent (advances by the amount); `endOfTurn` counts End-of-Turn effect
  // TRIGGERS (Chronos + the Parliament reward multiply it); `tribeStats` counts +Attack/+Health BUFFS granted to
  // `tribe` (base stats excluded) — advances by (attack + health) per buff.
  | 'spendGold' | 'endOfTurn' | 'tribeStats'
  // Undead set: `friendlyDeath` counts friendly minions that DIE in combat — a raw entity-death count, so unlike
  // `deathrattle` (Echo TRIGGERS, which Sylus/doublers multiply) it does NOT scale with echo doublers.
  | 'friendlyDeath'
  // Mech/neutral set: `rally` counts player Rally (on-attack) TRIGGERS incl. doubler re-fires (like `shout`);
  // `playAttachment` counts Magnetic ("Attachment") minions you play.
  | 'rally' | 'playAttachment'
  // Demon set: `consumeFodder` counts Fodder Consumed; `consumeStats` counts the total stats (Attack+Health) of
  // Consumed Fodder; `summonImp` counts Imps summoned (combat + recruit).
  | 'consumeFodder' | 'consumeStats' | 'summonImp'
  // Rulebreaker (neutral) set: `winRound` counts combat wins; `castSpell` counts spells cast; `authorsHand` is the
  // compound Shout+Echo+Rally objective (each must reach `count`; per-key progress in `ActiveQuest.subProgress`).
  | 'winRound' | 'castSpell' | 'authorsHand'
  // Set 2 (Kobold): `castRuby` counts RUBIES cast — its own meter, NOT `castSpell`. The two are deliberately
  // separate: a Kobold quest reading "Cast 8 Rubies" must not be filled by Shop Spells, and `castSpell`
  // (Shop Spells) must not be filled by Rubies. Advances by the multiplied cast count, so a Ruby that casts
  // 3 times moves the meter 3.
  | 'castRuby'
  // Set 2 (Demon): `shopStats` counts +Attack/+Health granted to SHOP minions — both direct offer buffs and
  // increases to the run's buy-bonus (which every future offer inherits). Advances by (attack + health).
  | 'shopStats'
  // Set 2 (Demon): `consumeShopMinion` counts SHOP minions your Demons eat — distinct from `consumeFodder`,
  // which counts set-1 Fodder. The two consume mechanics must not fill each other's quests.
  | 'consumeShopMinion'
  // HERO QUESTS (Fi / Coran, 2026-08-21): `journey` is the single shared counter every hero quest uses — the
  // "steps down the road" meter. It advances +1 for each MINION PLAYED from hand, each SPELL CAST, and each
  // SHOP UPGRADE. Deliberately ONE event for all ten hero quests: their objectives differ only in the number,
  // so the player never has to re-read what a given quest is asking for, only how far it is.
  | 'journey'
  // Compound (Fried Circuits / Forsaken Will): a general multi-part objective — `QuestObjective.parts` holds the
  // sub-objectives (each its own event + count), and the quest completes when ALL parts fill.
  | 'compound';
/** A quest objective: reach `count` of `event`. `tribe` narrows a tribe-aware objective (e.g. "Summon 4 Undead",
 *  "Give Dragons 80 stats"). `filter: 'shout'` narrows a `buy` to Battlecry minions ("Buy 3 Shout minions").
 *  `event: 'compound'` uses `parts` (each a normal objective) — all parts must fill. Live progress lives on the
 *  run's `ActiveQuest` (`partProgress` for compound). */
export interface QuestObjective {
  event: QuestObjectiveEvent;
  count: number;
  tribe?: Tribe;
  filter?: 'shout';
  /** Compound objective only: the sub-objectives (each its own event + count). All must fill to complete. */
  parts?: { event: QuestObjectiveEvent; count: number; tribe?: Tribe }[];
}
/**
 * What a completed quest grants — a discriminated union; the reward palette grows as content lands:
 *  - `buffBoard`   — a flat +atk/+hp to the whole board.
 *  - `grant`       — conjure cards to hand: `randomCount` random minions of `randomTribe`, plus every id in
 *                    `cards` (e.g. a Gold Pouch). `repeatInTurns` re-applies the WHOLE reward once, that many
 *                    recruit-turns later (Trail Rations' "repeat in 2 turns").
 *  - `shoutDouble` — your next `count` Shouts (Battlecry minions you play) each trigger twice (Warm Embers).
 */
export type QuestReward =
  | { kind: 'buffBoard'; attack: number; health: number }
  // `randomFilter` conjures a random buyable MINION matching a keyword/effect class (a Shout=Battlecry, an
  // End-of-Turn, an Echo=Deathrattle, a Rally, or an Attachment=Magnetic) — ≤ current tier, or EXACTLY current
  // tier when `randomFilterExactTier` (fallback ≤ tier if none). Powers the Mech/neutral "get a random X minion".
  // `randomTier` grants `randomCount` random minions of EXACTLY that Tier (any of your tribes / neutral) — Rune of
  // the Pair ("2 random Tier 4 minions").
  // `grantGolden` conjures each id as a GILDED (golden) copy — Rune of Stormcalling's "Gilded Karwind", Frontline
  // Glory's "Gilded Yazzus".
  | { kind: 'grant'; /** Season 1 Menagerie (owner 2026-12-21): one random minion of EACH of the run's tribes. */ eachRunTribe?: boolean; randomTribe?: Tribe; randomCount?: number; randomSpell?: number; /** Set 2 — N random Dwarven Ales (owner 2026-07-29: random, not a fixed trio). */ randomAle?: number; /** Set 2 — N Rubies, minted at the run's live `rubyBonus` like any other Ruby you're handed. */ randomRuby?: number; randomFilter?: 'shout' | 'endOfTurn' | 'echo' | 'rally' | 'attachment'; randomFilterCount?: number; randomFilterExactTier?: boolean; randomTier?: number; cards?: string[]; grantGolden?: string[]; /** The `grantGolden` copies give no Triple Reward when played (Golden Bell, Gilded Wings, 2026-11-23). */ noTripleReward?: boolean; grantKeywords?: Keyword[]; repeatInTurns?: number }
  | { kind: 'shoutDouble'; count: number }
  // A persistent "your <tribe> have +A/+H wherever they are" run aura (Den Marker) — folds into the tribe's
  // buy-time aura channel so current AND future minions of the tribe carry it (like Squirl Scout's board buff).
  | { kind: 'tribeAura'; tribe: Tribe; attack: number; health: number }
  // As `tribeAura`, but the aura GROWS: +stepAttack/+stepHealth each time `per` of `event` accrues over the run
  // (Pack Mentality: +3/+1, improve every 5 Beasts summoned in combat). Growth is tallied in settleCombat.
  | { kind: 'scalingTribeAura'; tribe: Tribe; attack: number; health: number; per: number; event: QuestObjectiveEvent; stepAttack: number; stepHealth: number }
  // Conjure `cards` to hand at the END OF EACH TURN, for the rest of the run (Feed the Alpha's recurring spell).
  /**
   * `everyTurns` (2026-08-20) is the general CADENCE field the recurring rewards were missing: absent = every
   * turn (what every existing user wants), `2` = every OTHER turn. Added because three runes in the 2026-08-20
   * batch are "every 2 turns, get a <minion>" and the alternative was three bespoke flags. NB: `turns` on
   * `recurringEndOfTurn` means something DIFFERENT (how many times it fires before stopping), which is exactly
   * why the cadence needed its own name rather than overloading that one.
   */
  | { kind: 'recurringGrant'; cards: string[]; everyTurns?: number }
  // ── 2026-08-19 owner rune batch ────────────────────────────────────────────────────────────────────────
  /** Rune of Basic/Epic <tribe>: every turn setup, conjure `count` random minions of `tribe` (the `runeDeep`
   *  shape, tribe-filtered instead of tier-filtered). Basic grants 1, Epic 2. */
  | { kind: 'runeTribeDrip'; tribe: Tribe; count: number }
  /** Rune of Hoardflame / Dragon Breath: THIS spell id casts an extra time. Card-scoped rather than global
   *  (the Ancient Runes / Spell Thesis shape), so only the granted spell multiplies — and because `spellCasts`
   *  is what the UI's ×N badge reads, the multicast modifier shows automatically while it is armed. */
  | { kind: 'runeSpellDouble'; spellId: string }
  /** Rune of the Glider: whenever you play a card, give a Dragon +atk/+hp. */
  | { kind: 'runeGlider'; attack: number; health: number }
  /** Rune of the Pendant: each turn setup, gild a random friendly minion of `maxTier` or below. */
  | { kind: 'runePendant'; maxTier: number }
  /** Rune of the War Drum: ONE Shout each turn triggers `extra` additional times (a per-turn charge). */
  | { kind: 'runeWarDrum'; extra: number }
  /** Rune of the Baller: each minion sold buffs your board, the magnitude climbing +`step` per sale and
   *  ALTERNATING Attack / Health (sale 1 = +1 Atk, sale 2 = +2 Health, sale 3 = +3 Atk, …). */
  | { kind: 'runeBaller'; step: number }
  | { kind: 'runeEmbers' }
  | { kind: 'runeRefreshments' }
  /** Rune of the Wishbone: your Hero Power triggers twice (gated to the powers that can express it). */
  | { kind: 'runeWishbone' }
  /** Rune of Might: every Shop spell you cast also casts Might of Aeon. */
  | { kind: 'runeMight' }
  /** Rune of Held Strength: your left- and right-most minions gain the stats of your left-most hand card. */
  | { kind: 'runeHeldStrength' }
  /** Rune of the Chipper Sticker: playing a Demon makes ANOTHER friendly Demon eat a Shop minion. A RECRUIT
   *  effect (the play happens in the shop), so it is its own reward rather than a `combatFlag`. */
  | { kind: 'runeChipperSticker' }
  // ── 2026-08-20 owner rune batch ────────────────────────────────────────────────────────────────────────
  /**
   * Rune of Living Magic (`uses: 1`) / Rune of Perfect Recall (`uses: 2`): after you cast a Shop spell, a COPY
   * of it lands in your hand — `uses` times per turn. ONE budget, parameterised: the two runes are the same
   * mechanism at different sizes, and holding both simply raises the ceiling.
   */
  | { kind: 'runeSpellEcho'; uses: number }
  /** Rune of Draconic Curiosity: taking a DRAGON out of a Discover hands you a random Shop spell. */
  | { kind: 'runeDraconicCuriosity' }
  /**
   * Rune of the Seasoned Ledger: every minion you PLAY from hand gains +attack/+health, and the grant itself
   * improves by the same amount every `per` minions played. The live magnitude is what the badge prints.
   */
  | { kind: 'runeSeasonedLedger'; attack: number; health: number; per: number }
  /** Rune of Echoed Arrival: every `per`-th Echo (Deathrattle) minion you play triggers its Echo on arrival. */
  // `firstEachTurn` (Season 1): only the first Echo minion played each turn, `per` unused.
  | { kind: 'runeEchoedArrival'; per: number; firstEachTurn?: boolean }
  /** Rune of Shared Spoils: a stat gain on your left-most Dwarf is mirrored onto your right-most Dwarf. */
  | { kind: 'runeSharedSpoils' }
  /** Rune of Heavy Payroll: whenever a DWARF arrives in your hand, your left-most minion gains +A/+H. */
  | { kind: 'runeHeavyPayroll'; attack: number; health: number }
  // Imp Census: permanently improve your Imps by +A/+H run-wide (bumps `impBuff`, so every current + future
  // friendly Imp inherits it). Repeats via the reward's `repeatInTurns` (folded through `multi`).
  | { kind: 'impAura'; attack: number; health: number }
  // Den Marker: a run-wide Den-Mother-style aura — every Beast you play/summon gains +attack/+health, and that
  // magnitude improves by +step/+step every `per` Beasts. Armed as `RunState.denMarker`, applied in the onSummon path.
  | { kind: 'beastPlayBuff'; attack: number; health: number; step: number; per: number }
  // Arm a run-wide combat modifier consumed by `simulate()` (see QuestCombatMods): Blood Trail, Echoing Coop,
  // Law of Teeth, The Old Hunt. `amount` parameterizes the flag where it needs a magnitude (Old Hunt's aura step).
  // `season1` (set 6): the flag's SEASON 1 rule instead of the shipped one (core/src/season1Runes.ts).
  | { kind: 'combatFlag'; flag: QuestCombatFlag; amount?: number; season1?: boolean }
  /** "Your <tribe> Rallies and Slaughters trigger an additional time" — the tribe-scoped twin of the Beast-only
   *  `lawOfTeeth` flag, so any tribe's version is data rather than a new hard-coded flag. */
  | { kind: 'tribeRallySlaughterExtra'; tribe: Tribe }
  /** "Your Dwarven Ales trigger an additional time" — run-wide extra CASTS (Edward Keg-hands multiplies each one's numbers). */
  | { kind: 'aleExtraCasts'; amount?: number }
  /** "Every N Gold spent, give your <tribe> +X/+X" — threshold-based and tribe-scoped. */
  | { kind: 'questGoldTribeBuff'; tribe: Tribe; per: number; attack: number; health: number }
  /** "Give your Rubies +X/+X permanently" — raises the run's Ruby STRENGTH (`rubyBonus`), so every Ruby still in
   *  hand AND every future one is minted stronger. Rubies already CAST keep the stats they landed with. */
  | { kind: 'rubyStatGain'; attack: number; health: number }
  /** "Your Rubies cast an additional time" — run-level extra casts, additive with Prismcaster. `scope`
   *  `firstEachTurn` limits it to the turn's FIRST Ruby (Gem Circuit); `always` applies to every Ruby
   *  (Unstable Riches). */
  | { kind: 'rubyExtraCasts'; amount: number; scope: 'always' | 'firstEachTurn'; /** With `firstEachTurn`:
   *  how many leading Ruby PLAYS each turn get the extra cast (default 1 — Gem Circuit; Resonance uses 2). */ firstN?: number }
  /** "Give Shop minions +X/+X" — one-shot, into the same `tavernBuyBonus` channel the Staff of Guel uses, so a
   *  quest and a card buffing the shop are the same mechanic. */
  | { kind: 'shopBuff'; attack: number; health: number }
  /** Bane's Presence: every `per` Shouts you trigger, buff the shop +X/+X. The remainder banks across turns. */
  | { kind: 'shopBuffPerShouts'; per: number; attack: number; health: number }
  /** Endless Inventory: after each shop refresh, buff the shop +X/+X — and improve THAT by +step/+step every
   *  `per` refreshes, so the reward compounds over a roll-heavy run. */
  | { kind: 'shopBuffOnRefresh'; attack: number; health: number; step: number; per: number }
  /** The Company Store: your Shop spells cost `cost` less for the rest of the run (the spell-side twin of
   *  `minionCost`). Feeds `spellCostMod`, which Lazarus also writes to, so the two stack. */
  | { kind: 'spellCost'; cost: number }
  /** The Endless Verse: the first spell each turn casts twice — and triggering `per` Shouts RE-ARMS it within
   *  the same turn, so a Shout-heavy board can spend the doubler more than once a turn. */
  | { kind: 'endlessVerse'; per: number }
  /** Motherlode: whenever you GET a Ruby, cast a copy of it on `count` random friendly Kobolds. */
  /**
   * A THRESHOLD rune: every `per` of `meter`, do one thing. One reward kind rather than a family of near-identical
   * ones, because the runes in this group differ only in which meter they watch and what they pay — Cindergem
   * (3 Rubies → Imps +2/+2), Infernal Ink (3 spells → Shop +3/+3), Overtime (15 Gold → an Ale), the Chorus
   * (3 Shouts → a spell), the Long Shift (3 buys → a spell), the Showcase (10 Gold → the right-most offer +4/+4).
   *
   * The remainder BANKS across transactions, like every other threshold in the game. `oncePerTurn` caps payouts
   * at one per turn (the Merchant's Chorus).
   */
  | { kind: 'runeThreshold'; meter: 'gold' | 'spellCast' | 'anySpell' | 'spellCastNonAle' | 'castRuby' | 'cardsBought' | 'cardsPlayed' | 'playDragon' | 'shout' | 'consume' | 'playSpirit' | 'playBeast' | 'whisperFromHand' | 'shopSpellFromHand' | 'refresh' | 'sell'; per: number;
      /** Rune of the Secret Exchange (Set 3 Dragon runes, owner 2026-10-21): open that many Shop-spell Discovers. */
      discoverSpell?: number;
      /** Rune of Minted Gems (Set 3 design pass): get that many RANDOM Rubies (all six types) when the meter trips. */
      grantRandomRuby?: number;
      grantSpell?: number; grantAle?: number; grantRuby?: number;
      /** Rune of Loose Tongues (Set 3 Dragon runes, 2026-10-21): get that many RANDOM Whispers (the gated pool) when the meter trips. */
      grantRandomWhisper?: number;
      /** Last Call (Set 3 Dwarf rune, owner 2026-10-23): ARM the next Dwarven Ale you cast from hand to cast an
       *  additional time (one charge waiting at most, the Opened Vault shape; +1 extra cast per copy held). */
      armAleRepeat?: boolean;
      /** Rune of the Deep Feast: hand over these exact card ids when the meter trips (the `grant` reward's
       *  `cards`, on a meter). Overflow-safe like every other earned reward. */
      grantCards?: string[];
      /** Rune of the Whelps (owner 2026-12-11): a `shout` meter never counts a Shout fired by one of these card ids
       *  (Shop and combat, every fire of it: Drakko repeats and re-fires included). */
      exceptShoutsFrom?: string[];
      /** Rune of the Gilded Ledger: CAST that many random stat-granting Shop spells when the meter trips. */
      castStatSpell?: number;
      /** `tribe` targets a tribe wherever it is (board + hand) — Compounding Wages' Dwarves. `step` makes the
       *  payout ESCALATE: every payout adds `step` to the grant, so the rune improves itself. */
      buff?: { target: 'imps' | 'shop' | 'shopRightmost' | 'shopTurn' | 'spells' | 'tribe' | 'tribeBoard' | 'hand'; tribe?: Tribe; attack: number; health: number; step?: { attack: number; health: number } };
      /** Rune of the Bubble Crown: pay ONCE ever, then the meter stops (its x/N counter stops with it). */
      once?: boolean;
      /** Rune of Gemspam: play a Ruby on EVERY friendly minion when the meter trips. */
      rubyAll?: boolean;
      /** Golden Monkey (Set 2 rune, owner 2026-11-13): REPLACE a random Shop minion with this card when the meter trips
       *  (Indy's Golden Monkey, swapped in rather than added). */
      replaceShopWith?: string;
      /** Gold for Grub (Set 2 rune, owner 2026-11-13): this many bites per trip, each a seeded-random friendly Demon eating a
       *  seeded-random Shop minion (the shared `consumeShopMinion`). No Demon or no Shop minion: nothing is eaten. */
      demonConsumeShop?: number;
      /** Rune of the Gem Dividend: pay Gold into NEXT turn's bank when the meter fills. */
      grantGoldNextTurn?: number;
      /** The meter is a per-TURN window (no remainder carries across the rollover). */
      resetEachTurn?: boolean;
      /** Balance 9/23 (rune reworks A): Gold paid NOW when the meter trips (Rune of the Gem Dividend). */
      grantGold?: number;
      /** Balance 9/23: IMPROVE the run's Rubies by this much when the meter trips (Rune of Gemspam) — the same
       *  `rubyBonus` channel "Your Rubies gain +X/+Y" uses, so held and future Rubies grow with it. */
      improveRuby?: { attack: number; health: number };
      /** Balance 9/23: hand over ONE of these card ids, chosen at random off the run cursor (Rune of Hoardcalling:
       *  "a Hoardflame or Dragonflame"). Overflow-safe like every other earned reward. */
      grantOneOf?: string[];
      /** Balance 9/23: a random buyable minion of this tribe at or below the shop tier (the Dragon's Pantry). */
      grantRandomTribe?: Tribe;
      /** Balance 9/23: CAST these exact spells (untargeted) when the meter trips — Rune of the Spellmarket's Staff
       *  of Guel. A real `castSpell`, so it emits the same cast beat the Gilded Ledger's rune-cast does. */
      castCards?: string[];
      oncePerTurn?: boolean }
  /** Rune of the Brokerage: your Ruby Brokers lose their per-turn cap. */
  | { kind: 'runeBrokerage' }
  /** Rune of the Shared Table: every Dwarven Ale cast gives one friendly minion of each type +X/+X. */
  | { kind: 'runeSharedTable'; attack: number; health: number }
  /** Rune of Redirection: a Ruby played on your left-most minion also casts on your right-most. */
  | { kind: 'runeRedirection' }
  /** Rune of Distillation: a spell cast on a SHOP minion also casts on your left-most board minion. */
  | { kind: 'runeDistillation' }
  /** Rune of Liquidation: selling a minion gives its BONUS stats to the right-most Shop minion. */
  | { kind: 'runeLiquidation' }
  /** Rune of Facetwright: your Facetwright casts give BOTH halves instead of one. */
  | { kind: 'runeFacetwright' }
  /** Rune of Duplication: after you forge your Epic Rune, this becomes a copy of it — its reward applies a
   *  second time. */
  | { kind: 'runeDuplication' }
  /** Rune of Profit Sharing: whenever you GAIN Gold, give your <tribe> +X/+X wherever they are. */
  | { kind: 'runeProfitSharing'; tribe: Tribe; attack: number; health: number }
  /** Rune of the White Wolf: once per turn, buying a Shop spell teaches it to a Mage-Pup. */
  | { kind: 'runeWhiteWolf' }
  /** Rune of the Spellstone: Rubies you cast FROM HAND count as Shop spells (R-SPELLSTONE-01); every Ruby gains the Shop-spell bonuses. */
  | { kind: 'runeSpellstone' }
  /** Rune of Investment: selling a minion mints `count` Rubies. */
  | { kind: 'runeSellRubies'; count: number }
  /** Rune of the Open Market: the FIRST Shop minion your Demons Consume each turn buffs the Shop +X/+X
   *  permanently. Shares the Bottomless Banquet trigger, not its effect. */
  | { kind: 'runeOpenMarket'; attack: number; health: number }
  | { kind: 'motherlode'; count: number; /** Absent = ANY friendly minion (Rune of the Motherlode); set = tribe-scoped (the quest). */ tribe?: Tribe }
  /** Bottomless Banquet: the first Shop minion your Demons Consume each turn, they Consume another. */
  | { kind: 'consumeDoubleFirstEachTurn' }
  // Dragon Shout rewards: `always` grants a permanent extra Battlecry trigger (Hoardwake / The Hoard Wakes,
  // stacks like Drakko); `firstEachRound` makes the FIRST Shout you play each turn trigger twice (Warm Embers).
  | { kind: 'shoutRepeat'; scope: 'always' | 'firstEachRound' }
  // Parliament of Flame: your End-of-Turn effects trigger an extra time (permanent, stacks like Chronos).
  | { kind: 'endOfTurnRepeat' }
  // A run-wide recurring End-of-Turn EFFECT granted by a quest: re-fire your leftmost Shout (Echoing Roar), or
  // conjure a random Shout minion to hand (The Hoard Wakes). Applied every End of Turn for the rest of the run.
  // `runeSpending` (Rune of Spending): End of Turn — +1 max Gold, and buff your leftmost minion +N/+N where N =
  // the Gold you spent this turn.
  // `runeAction` (Rune of Action): End of Turn — give 3 random friendly minions +2/+2. Repeat for every card played this turn.
  // `triggerLeftmostEcho` (Rune of the Reliquary): End of Turn — fire your leftmost minion's Echo (Deathrattle).
  // `weldMoneyBotsEdgeMechs` (Rune of Banking): End of Turn — weld a Money Bot onto your leftmost + rightmost Mech.
  // `buffMechsPerAttachment` (Blueprint Cache): End of Turn — give each friendly Mech +2/+2 for every Attachment
  // (Magnetic minion) welded onto it.
  // `undeadPlayedAtk` (Forsaken Speed): End of Turn — your Undead gain +3 Attack for each card you played this turn.
  // `attachClingDrones` (Clinging On): End of Turn — weld a Cling Drone onto up to 3 random friendly Mechs.
  /** `turns` (optional) BOUNDS the recurrence: it fires that many End-of-Turns and then stops, instead of
   *  lasting the run. Absent = forever, which is what every effect but Quick Study wants. */
  | { kind: 'recurringEndOfTurn'; turns?: number; effect: 'triggerLeftmostShout' | 'grantRandomShout' | 'grantRandomAttachments' | 'buffMechsPerAttachment' | 'runeSpending' | 'runeAction' | 'triggerLeftmostEcho' | 'weldMoneyBotsEdgeMechs' | 'undeadPlayedAtk' | 'attachClingDrones' | 'recastFirstSpell' | 'grantAles' | 'grantAles3' | 'quickStudy' | 'copyFirstSpell' | 'grantRuby' | 'grantRuby2' | 'demonEatsRightmostShop' | 'grantFacetwright' | 'lassoing' | 'runeAncestralRoar' | 'runePiggyBank' }
  // ── Runeforge runes (Runesmith) — purchased in the turn-6 Runeforge; no objective, effect for the run. ──
  // Rune of Spellslinging: every `per` Gold you spend, get a random spell.
  | { kind: 'runeSpellDrip'; per: number }
  // Rune of Structure: each Attachment (Magnetic) you PLAY from hand also gives you a random spell.
  | { kind: 'runeStructure' }
  // Rune of Consumption: every Fodder you Consume permanently bumps your run-wide Fodder aura +attack/+health.
  | { kind: 'runeConsume'; attack: number; health: number }
  // Rune of Pillaging half: your Gold Pouches are worth `value` Gold for the rest of the run.
  | { kind: 'goldPouchValue'; value: number }
  // Rune of Summoning: each spell you cast permanently improves your Imps +1/+1 wherever they are.
  | { kind: 'runeSummoning' }
  // Rune of Kindling: each spell you cast gives your leftmost minion +3/+3.
  | { kind: 'runeKindling' }
  // Rune of Scales: each spell you cast gives your Dragons +1/+1 (board + hand).
  | { kind: 'runeScales' }
  // Rune of the Long Shift: at the start of each turn, Discover 2 Shop spells.
  | { kind: 'runeLongShift' }
  // Rune of Resonance (owner Ruby batch 2026-09-24): a random Ruby now, then one every Start of Turn (per copy held).
  | { kind: 'runeRubyDrip' }
  | { kind: 'runeHappyBirthday'; every?: number } // GIFTS: a random Gift now, then another every `every` turns (3 since 2026-10-10; absent = the old 2)
  | { kind: 'runeMerryChristmas'; every?: number } // GIFTS (epic): Discover a Gift now, then every `every` turns (2 since 2026-10-10; absent = every turn)
  // Rune of Bartering: your Shout (Battlecry) minions sell for 2 Gold.
  | { kind: 'runeBartering' }
  // Rune of Twin Gilding: you only need 2 copies of a card to Gild (triple) it.
  | { kind: 'runeTwinGilding' }
  // Rune of the Den Mother: your Den Mother also buffs herself when she buffs another Beast.
  | { kind: 'runeDenMother' }
  // Rune of the Display Case: your Market Tormentors also enchant the LEFT-most Shop slot (permanently).
  | { kind: 'runeDisplayCase' }
  // Rune of Blart: your Bob Blarts gain the stats of BOTH the left and right-most Shop minions at End of Turn.
  | { kind: 'runeBlart' }
  // Rune of the Vaultkeeper: your Vaultkeepers also give their per-Dragon grant to an adjacent minion.
  | { kind: 'runeVaultkeeper' }
  // Aug-11 economy runes (recruit-phase flags).
  | { kind: 'runeSellersMarket'; attack?: number; health?: number }   // whenever you sell a minion, give your minions +attack/+health (absent: +6/+8; the Season 1 fork prints +4/+4)
  // Display Case (Season 1 fork, owner planner 2026-12-21): your Contract Butchers' Shout also gives your minions what it gives the Shop.
  | { kind: 'runeButcherBoard' }
  | { kind: 'runeFreshPages' }      // Discover a Shop spell, repeated every Start of Turn
  | { kind: 'runeStrangeCaravan'; endOfTurn?: boolean }  // Start of Turn: get a random minion from a type you do NOT control
  | { kind: 'runeWindowShopping' }  // your first 4 Refreshes each turn are free
  | { kind: 'runeOpenEnrollment' }  // after you Refresh, the Shop offers an extra minion of your most common type
  | { kind: 'runeShopkeep' }        // reduce your Shop's upgrade cost by 3; End of Turn: repeat
  // `sells` (Season 1): the `sells`-th minion sold in a turn makes the next card bought free, once per turn, instead.
  | { kind: 'runeTradeIn'; sells?: number }         // after your first sale each turn, your next minion of that type costs 1 less
  | { kind: 'runeRestocking' }      // the first minion you buy each turn refills its slot with a same-Tier 1-Gold minion
  | { kind: 'runeCollector' }       // buy 3 different types in a turn → Discover a minion of one of them (once/turn)
  | { kind: 'runeBargainBin' }      // your first Refresh each turn fills the Shop with 1-Gold minions that sell for 0
  // Rune of Scale (Epic): every time you spend Gold, give `count` random board minions +attack/+health.
  | { kind: 'runeScale'; count: number; attack: number; health: number; /** Gold threshold: pay once per `per` Gold, banking the remainder. Absent = once per spend transaction. */ per?: number }
  // Rune of Copies (Epic): copy a random board minion to your hand now, and again at the start of every turn.
  | { kind: 'runeCopies' }
  // Rune of Tempering: the first Attachment you play each turn also gives that minion Ward.
  | { kind: 'runeTempering' }
  // Rune of Replication (Epic): the first Attachment you play each turn also welds a copy onto your leftmost Mech.
  | { kind: 'runeReplication' }
  // Rune of Refrain: after your third Shout minion each turn, the first Shout you played returns to your hand.
  | { kind: 'runeRefrain' }
  | { kind: 'runeCoffers' } // End of Turn: max Gold +1
  | { kind: 'runeEnchantment' } // per Shop-spell cast: your minions +1/+1 (combat casts give +2/+2)
  | { kind: 'runeCrown'; per: number; attack: number; health: number } // after `per` casts, spells give +A/+H extra
  | { kind: 'runeLapidary' } // End of Turn: a Ruby on one friendly minion of each type
  | { kind: 'runeLastingCadence' } // End of Turn: trigger ALL your Rally effects (one beat each)
  | { kind: 'runeCombatProwess' } // your Start of Combat effects also trigger at End of Turn (one beat per effect)
  | { kind: 'runeDeep'; tier: number; every?: number } // a random minion of `tier` now, then every `every` turn setups (absent = every turn)
  | { kind: 'runeGuidingCandle'; count: number; tier: number } // the first `count` refreshes each turn are all `tier`
  | { kind: 'runeMuster' } // one free refresh stocked with plain copies of your board
  | { kind: 'runeFoundry'; per: number } // every `per` minions sold: a random Dragon
  /** Rune of the Voicekeeper (owner batch 2026-10-07): every `per` minions of `tribe` you sell → a PLAIN copy of
   *  one of those `per`, picked off the run cursor (the Voicekeeper minion's / Rune of the Collector's copy rule). */
  | { kind: 'runeVoicekeeper'; per: number; tribe: Tribe }
  /** RUNE-OWNED EQUIPMENT (owner batch 2026-10-07): owning the rune grants the named Equipment for the rest of the
   *  run — re-granted at every Start-of-Turn rebuild (`RunState.runeEquipment`), never tied to a board body. */
  | { kind: 'runeEquip'; equipmentId: string }
  | { kind: 'runeCorruptedTome' } // a Triple Reward grants two instead
  | { kind: 'runeGroveweaver' } // a Groveweaver's summon-buff also lands on itself
  | { kind: 'runeSharedPour' } // the first Ale each turn casts an extra time
  | { kind: 'runeAftermarket' } // the first sell each turn feeds the current Shop
  | { kind: 'runeSpellhide' } // the turn's first stat spell on a Beast re-casts at Start of Combat
  | { kind: 'runeLastWord' } // selling a Dragon with a Shout triggers it first
  | { kind: 'runeRunicHoard'; attack?: number; health?: number } // each spell cast: 3 random Dragons +attack/+health (owner 2026-10-07: +3/+4)
  | { kind: 'runeBanquetHall' } // the turn's first buy hands its stats to 2 random friendly minions (owner 2026-09-23)
  | { kind: 'runeFiveBanners'; health?: number } // End of Turn: one friendly minion of each type +5/+4 (owner 2026-09-23; was a Start-of-Combat flag)
  | { kind: 'runeLassoing' } // whenever Lasso is cast in the shop, your minions gain +2/+2 (owner 2026-09-23)
  | { kind: 'runeCrucibleChoir' } // End of Turn: the left-most Shout, then the left-most Echo
  | { kind: 'runeEldersVoice' } // End of Turn: the first Shout played this turn fires twice (owner rework 2026-11-21)
  | { kind: 'runeFullMeasure' } // Baby Gastrid also grants Attack, 1:1 with the Health
  | { kind: 'runeMountainTrade' } // a Mountainbond Ruby play also hands over an Ale
  | { kind: 'runeOpenAppetite' } // Appetite Agent's aim loses its Demon restriction
  // ── Set 3 batch 2 (2026-09-16), tranche C ──
  | { kind: 'runeAmplification' } // Equipment you do not activate becomes Amplified (triggers twice next activation; max 1 per Equipment)
  | { kind: 'runeGrandWorkshop' } // Amplify all your Equipment now, and again every Start of Turn
  | { kind: 'runeRedGiant' } // the Starform has a 50% chance to also Consume a Shop spell (a copy to hand, +8/+8)
  | { kind: 'runeSoulScript' }
  | { kind: 'cardTribes'; cardId: string; tribes: Tribe[] } // Rune of Drakko: every copy of `cardId` gains `tribes` for the rest of the run
  | { kind: 'runeGambleBoth' } // Rune of Gambling: every Gamble grants BOTH a minion and a spell of the rolled tier // the Starform counts as Undead (Undead consumes, buffs and auras reach it)
  | { kind: 'runeBroodmaster' } // a Broodwright's Imp buff also lands on itself
  // ── Set 3 batch 2 (2026-09-16) — tranche A (Spirit / Celestial runes) ──
  | { kind: 'runeChosenVessel'; attack: number; health: number } // whenever you play a Spirit: your LEFT-MOST minion in hand +a/+h
  | { kind: 'runeDeepCurrents'; count: number; attack: number; health: number } // whenever you play a Spirit: `count` random friendly Spirits +a/+h
  | { kind: 'runeRevelerDrip'; count: number } // a random Reveler now + every Start of Turn
  | { kind: 'runeRevelerExtra'; attack: number; health: number } // your Revelers' sell payout grows by +a/+h on the stat(s) they pay
  | { kind: 'runeGrowingChorus'; attack: number; health: number; improve: number } // after you play a Flame, Tide AND Grove Reveler: board + hand +a/+h, Reveler value +improve, reset
  | { kind: 'runeChartedSkies'; at: number } // after your `at`-th spell each turn (every kind): a copy of a random one of them (once per turn)
  | { kind: 'runeStarCrashBonus'; attack: number; health: number } // your Star Crashes give an extra +a/+h (shop casts)
  | { kind: 'runeFestivalWages' } // after every 3 Revelers sold (per turn), your next card costs 0
  | { kind: 'runeMeteorShower' } // after your first Star Crash each turn, get another
  | { kind: 'runeAstralRefrain'; at: number } // after your `at`-th spell each turn (every kind): 2 copies of the SECOND spell cast this turn (once per turn)
  | { kind: 'runeAstralDraft' } // Start of Turn: Discover a Shop spell that casts an additional time
  | { kind: 'runeDreamMirror' } // whenever a hand minion gains stats, a random friendly board minion gains the same
  | { kind: 'runeWakingDreams'; attack: number; health: number } // whenever a hand minion gains stats, your board +a/+h
  | { kind: 'runeSharedRevelry' } // the first Flame, Tide and Grove Reveler you sell each turn trigger twice
  | { kind: 'runeProcessionPlay'; count: number } // the first `count` Revelers you PLAY each turn return a plain copy to hand
  | { kind: 'runeFestivalCircuit'; count: number } // after every `count` Revelers sold (per turn), a random Celestial; your Revelers buff Celestials
  | { kind: 'runeSecondLife' } // your Scavvers carry Taunt + Rise
  | { kind: 'runeSharedReflection' } // Mirrorwing's first spell each turn also casts on adjacent Dragons
  | { kind: 'runeUnbrokenVein' } // Veinbreaker applies both Choose One options
  | { kind: 'runeLivingGrowth' } // each Growth Mushy creates improves Growth permanently
  | { kind: 'runeConduit' } // every Ruby played bounces one extra time
  | { kind: 'runeVault' } // 10 Gold at shop tier 5
  | { kind: 'runeAltar'; goldPer: number } // sell the whole board, +goldPer each
  | { kind: 'runeLorekeeping' } // targeted Shop spells give the target an extra +4/+4
  | { kind: 'runeThrift' } // stat-granting Shop spells cost 2 less
  | { kind: 'runeFlagship' } // per Shop-spell cast: Dwarves +2/+2
  | { kind: 'runeBrew' } // per Gold spend: a random friendly Dwarf +4/+3
  | { kind: 'runeEvolution'; tier: number } // transform the board into random minions of `tier`
  | { kind: 'runeTranscription'; count: number } // the next N buys each come with a free copy
  | { kind: 'runeTreasureMap'; turns: number; gold: number } // countdown payout
  | { kind: 'runeGoldenSplinter'; at: number; tier: number } // once: golden T`tier` minion at `at` Gold
  // Rune of Transfusion (Epic): whenever a Demon Consumes Fodder, your leftmost minion also gains its stats.
  | { kind: 'runeTransfusion' }
  // Rune of Endless Appetite (Epic): the first Fodder Consume each turn — all your other Demons Consume a copy.
  | { kind: 'runeEndlessAppetite' }
  // Rune of the Conductor (Epic): at the start of every shop, trigger all your End of Turn effects.
  | { kind: 'runeConductor' }
  | { kind: 'runeMatriarch' } // Runebloom Matriarchs trigger twice
  | { kind: 'runeContraband' } // first Ruby/turn → an Ale; first Ale/turn → a Ruby
  | { kind: 'runeCadence' } // buy-a-minion ↔ cast-a-spell alternating 1-Gold discounts
  | { kind: 'runeGemscript' } // first spell/turn → Ruby power +1/+1; first Ruby/turn → spell power +1/+1
  | { kind: 'mintRubies'; count: number; attack: number; health: number } // Gemcutting: Rubies at a FIXED stat line
  | { kind: 'runeSecondPath' } // Discover 2 Tier 6 minions, stats set to 20/20
  | { kind: 'runeChampion' } // Discover a T4, T5 and T6 minion of the board's dominant tribe
  /** Rune of the Summit: every 2nd shop opens a Tier 7 Discover (a counter, not a per-turn flag — the
   *  every-other-turn cadence is not expressible with `recurringEndOfTurn`, which fires every turn). */
  | { kind: 'runeSummit' }
  // Rune of Mastery (Epic): whenever one of your effects Improves, it improves an additional time.
  | { kind: 'runeMastery' }
  // Rune of Empowerment (Epic): your hero power's effect triggers twice (only offered to heroes whose power
  // benefits — see the sim's DOUBLEABLE_POWERS gate).
  | { kind: 'runeEmpowerment' }
  // ── Set 3 batch 2 (2026-09-16) — tranche B (Starform / Equipment / Undead runes) ──────────────────────
  /** Rune of First Light: create a Starform now; every Starform created from here on starts +8/+8; Start of
   *  Turn: create one if none exists. */
  | { kind: 'runeFirstLight' }
  /** Rune of Accretion: minions the Starform Consumes grant it twice their stats (×(1+copies)). */
  | { kind: 'runeAccretion' }
  /** Rune of Eventide: the first Starform Consume/Collapse each turn → 2 random Shop spells + spell power +1/+1. */
  | { kind: 'runeEventide' }
  /** Rune of Efficient Tooling: the first Equipment activation each turn costs `less` less. */
  | { kind: 'runeEfficientTooling'; less: number }
  /** Rune of Quick Release: selling an Equip minion arms a 0-cost next activation this turn. */
  | { kind: 'runeQuickRelease' }
  /** Rune of Resonant Arms: every `per`-th Equipment trigger → your minions +attack/+health. */
  | { kind: 'runeResonantArms'; per: number; attack: number; health: number }
  /** Rune of Last Rites: the first Undead destroyed in the Shop each turn returns a plain copy to hand. */
  | { kind: 'runeLastRites' }
  /** Rune of the Crowded Crypt: the SHOP half — an overflowed summon buffs your minions +a/+h, `times` times.
   *  (The combat half rides the existing `runeOverflow` combat flag with `amount: 1`.) */
  | { kind: 'runeCrowdedCrypt'; attack: number; health: number; times: number }
  /** Rune of the Open Constellation: the first Starform Consume each turn re-creates a token with its stats. */
  | { kind: 'runeOpenConstellation' }
  /** Rune of the Supernova: a Collapse hits EVERY friendly Celestial (plus the extras) instead of two. */
  | { kind: 'runeSupernova' }
  /** Rune of Stolen Constellations: every minion the Starform Consumes hands a plain copy to hand. */
  | { kind: 'runeStolenConstellations' }
  /** Rune of Spellweaving: the first `count` stat-granting Shop spells each turn also feed the Starform. */
  | { kind: 'runeSpellweaving'; count: number }
  /** Rune of Overcharge: the first Equipment activation each turn costs 0 and spends no charge. */
  | { kind: 'runeOvercharge' }
  /** Rune of Dismantling: the first Equip minion sold each turn fires its Equipment free before leaving. */
  | { kind: 'runeDismantling' }
  /** Rune of Counterrotation: after `count` DIFFERENT Equipment activate (per turn), re-trigger them all. */
  | { kind: 'runeCounterrotation'; count: number }
  /** Rune of Empty Hands: Discover an Equip minion; that CARD's Equipment costs 0 for the run. */
  | { kind: 'runeEmptyHands' }
  /** Rune of the Last Tool: grafts "Echo: this minion's Equipment costs 0 next turn" onto every Equip minion. */
  | { kind: 'runeLastTool' }
  /** Rune of the Endless March: grafts "when THIS rises, summon a 1/1 Skeleton" onto every friendly Undead. */
  | { kind: 'runeEndlessMarch' }
  /** Rune of the Grave Orbit: after combat, the Starform gains +a/+h per friendly Undead that Rose. */
  | { kind: 'runeGraveOrbit'; attack: number; health: number }
  // ── Set 3 rune batch 3 (owner 2026-09-25) ──
  /** Rune of Gemmed Decisions: after you play a Choose One card, get a Ruby. */
  | { kind: 'runeGemmedDecisions' }
  /** Rune of the Red Storm: get a Veinstorm; every Veinstorm cast also casts a Ruby on 2 friendly Kobolds. */
  | { kind: 'runeRedStorm' }
  /** Rune of Choices: your first Choose One card each turn gains both effects (a per-turn Choose-Both charge). */
  | { kind: 'runeChoices' }
  /** Rune of Storming Veins: get a Veinstorm; a Veinstorm cast from hand casts `extra` additional times. */
  | { kind: 'runeStormingVeins'; extra: number }
  /** Rune of Sold Choices: selling a Choose One minion repeats the option it chose when played. */
  | { kind: 'runeSoldChoices' }
  // Open the EPIC Runeforge — a quest reward that presents the Epic runeset (a random few of `EPIC_RUNES`) to
  // buy ONE, exactly like the Runesmith's forge but reachable by any hero via a quest.
  | { kind: 'openEpicRuneforge' }
  // Schedule a Runeforge visit at the start of a future turn (any hero). `forge` picks the runeset; `onWave` opens
  // it on that absolute wave (Rune of the Epic Forge → turn 9), else it opens NEXT turn (The Runeforge quest);
  // `gold` is granted that turn. Buying/skipping this forge never spends a hero-power charge.
  | { kind: 'scheduleRuneforge'; forge: 'basic' | 'epic'; onWave?: number; gold?: number }
  // Undead: `gainGold` grants Gold immediately on completion (Bone Ledger's "Get 10 Gold").
  | { kind: 'gainGold'; amount: number; immediate?: boolean }
  // Undead Echo rewards: `always` grants a permanent extra Echo (Deathrattle) trigger (Funeral Engine, stacks
  // like Sylus); `firstEachCombat` makes the FIRST Echo you trigger each combat fire one extra time (Grave
  // Contract / Last Rites, additive with itself + Funeral Engine + Sylus on that first Echo).
  | { kind: 'echoRepeat'; scope: 'always' | 'firstEachCombat' }
  // The Bone Throne: every `every` friendly deaths in combat, trigger your leftmost Echo (permanent).
  | { kind: 'boneThrone'; every: number }
  // Mech/neutral Rally rewards: `always` = a permanent extra Rally trigger (Infinite Assembly, stacks like
  // Law of Teeth); `firstEachCombat` = the FIRST Rally you trigger each combat fires an extra time (Spark
  // Permit / Overclocked Core, additive with itself + `always`).
  | { kind: 'rallyRepeat'; scope: 'always' | 'firstEachCombat' }
  // Demon (Small Offering): add `fodder` Fodder to your next shop AND give your Fodder a persistent +atk/+hp.
  | { kind: 'fodderReward'; fodder?: number; attack?: number; health?: number }
  // Rulebreaker (neutral) rewards. `gainMaxGold` raises max Gold. `discover` opens a minion Discover at your tier.
  // `dupeFirstBuy` = the first minion you buy each turn is duplicated to hand. `spellRepeat` = your spells cast
  // twice (`always` = Ancient Runes; `firstEachTurn` = Spell Thesis). `minionCost` overrides shop minion cost.
  // `slaughterRepeat` = your first Slaughter each combat fires an extra time (Author's Hand).
  | { kind: 'gainMaxGold'; amount: number }
  // `discover` opens a minion Discover — at your current tavern tier, or at `tier` when given (Rune of the Scout →
  // Tier 5, Rune of the Champion → Tier 6).
  | { kind: 'discover'; tier?: number; /** Rune of the Catacomb: narrow the offer to Echo (Deathrattle) minions; `equip` (Rune of Empty Hands) to Equip minions. */ filter?: 'battlecry' | 'deathrattle' | 'equip' | 'quest'; /** Rune of Rising Echoes: the pick arrives carrying these keywords. */ grantKeywords?: Keyword[] }
  // Rune of the Second Path: Discover one of the minions that Greater Quests grant as rewards (a fixed pool).
  | { kind: 'discoverGreaterQuest' }
  | { kind: 'dupeFirstBuy' }
  | { kind: 'spellRepeat'; scope: 'always' | 'firstEachTurn' }
  | { kind: 'minionCost'; cost: number }
  | { kind: 'slaughterRepeat'; scope: 'firstEachCombat' }
  // Twin Sun Oath (Dragon capstone): every Shout you TRIGGER buffs your leftmost + rightmost board minion +atk/+hp.
  | { kind: 'shoutEdgeBuff'; attack: number; health: number; /** Balance 9/23 (Rune of the Drake Skull): only the left- and right-most minion OF THIS TRIBE take the buff. */ tribe?: Tribe }
  // Food for Gold (Demon greater): every `per` Gold spent adds a Fodder to your next shop AND bumps the run-wide
  // Fodder aura by +attack/+health.
  | { kind: 'goldFodder'; per: number; attack: number; health: number }
  // Attachment Issues (Mech capstone): every shop is guaranteed a Magnetic ("Attachment") offer, and every
  // Attachment in the shop costs `cost` Gold — for the rest of the run.
  | { kind: 'attachmentDeal'; cost: number }
  // Fried Circuits (Mech capstone): each minion you buy buffs every Mech OFFER in the shop, escalating by `step`
  // per purchase (buy 1 → +step, buy 2 → +2·step, …).
  | { kind: 'friedCircuits'; stepAttack: number; stepHealth: number }
  // Forsaken Will (Undead greater): each spell you cast permanently grants your Undead aura +`attack` Attack
  // (applies in the shop AND combat, like Lantern of Souls).
  | { kind: 'undeadSpellAura'; attack: number }
  // Bane's Existence: after this, your Banes' after-Battlecry buff also gives all your Demons +A/+H run-wide.
  | { kind: 'baneDemonAura'; attack: number; health: number }
  // A quest that grants SEVERAL of the above at once (The Hoard Wakes = shoutRepeat + recurringEndOfTurn).
  /** Rune of the Wheel (2026-08-21): shop minions have a STANDING +A/+H aura, and the aura's magnitude grows
   *  +step/+step once every `per` refreshes. Distinct from `shopBuffOnRefresh` (Endless Inventory), which
   *  grants a NEW permanent buff on EVERY refresh — the rune shipped on that kind and stacked +2/+2 per
   *  refresh, ~5× its printed text. */
  | { kind: 'shopAuraGrowing'; attack: number; health: number; step: number; per: number }
  // ── Hero quest rewards (Fi / Coran, 2026-08-21) ──────────────────────────────────────────────────────
  /** Spare Forge / Runic Passage: hand over a random rune of that rarity IMMEDIATELY — no forge, no choice,
   *  no Gold. Distinct from `scheduleRuneforge` (which opens a picker next turn) and `openEpicRuneforge`. */
  | { kind: 'grantRune'; rarity: 'basic' | 'epic' }
  /** First Pick: the first shop MINION you buy each turn is free — the same channel the Freedom rift uses
   *  (`freeBuyUsedThisTurn`), so the two can never double-charge or double-refund. */
  | { kind: 'freeFirstBuy' }
  /** Open Road / Summit Passage: Tier 7 is unlocked for the rest of the run (sets `tier7Access`, the flag
   *  `hasTier7Access` already reads). */
  | { kind: 'tier7Access' }
  /** Gilded Shortcut: Gilding needs only `copies` copies instead of three. Read through `gildCopiesNeeded`. */
  | { kind: 'gildCopies'; copies: number }
  /** Summit Passage: raise the Shop tier by `by` right now, FREE, honouring the run's ceiling (including a
   *  Tier 7 unlocked in the same `multi` reward). */
  | { kind: 'upgradeShopTier'; by: number }
  /** DUOS-ONLY RUNES (owner design 2026-10-30, R-DUOS-RUNES-01): arm one of the Duos rune engines (`sim/duosRunes.ts`).
   *  `per` / `cap` are the meter runes' threshold and per-turn cap; `uses` the per-turn or per-game allowance. */
  | { kind: 'duosRune'; rune: 'spellTheory' | 'teammateSynergy' | 'salesman' | 'shoutfulBounty' | 'echoingResults' | 'playingCatch'
      /** Duos batch 2 (owner 2026-11-01). */
      | 'handMeDowns' | 'buddySystem' | 'gildPact' | 'pepTalk'; per?: number; cap?: number; uses?: number }
  | { kind: 'multi'; rewards: QuestReward[] };
export type QuestRewardKind = QuestReward['kind'];
/** A run-wide combat modifier a completed quest arms; `simulate()` reads them via `QuestCombatMods`. */
export type QuestCombatFlag = 'bloodTrail' | 'echoingCoop' | 'lawOfTeeth' | 'oldHunt' | 'sharedCircuit'
  | 'deepHunger' | 'contractRewrite' | 'pitWithoutEnd' | 'doubleLeftmostAttack' | 'feedingLine' | 'umbralEnergy' | 'emptyGraves' | 'assemblyLine' | 'crateringMissive' | 'passingSpears'
  // Runes (Runesmith): runeWarding = Start of Combat give your leftmost minion Ward; runeFury = your Avenges
  // trigger twice; runeSlaying = every Slaughter this combat banks +2 Gold for next turn (read at settle).
  | 'runeWarding' | 'runeFury' | 'runeSlaying'
  // Rune of Forthcoming: you always attack first in combat.
  | 'runeForthcoming'
  // Rune of Rallying: at Start of Combat, trigger each of your minions' Rally (on-attack) effects once.
  | 'runeRallying'
  // Epic combat runes (run-wide, no minion source): Rising Graves = Start of Combat give 2 Undead Rise;
  // Broodpit = Avenge 5 summon 2 Taunt Imps; Spearline = Avenge 4 summon a Spear Warden that attacks now;
  // Appraisal = Avenge 4 improve your spells +1/+1.
  | 'runeRisingGraves' | 'runeBroodpit' | 'runeSpearline' | 'runeAppraisal'
  // Rune of Soul Taxes: every 4 friendly deaths, gain +1 max Gold (carried back).
  | 'runeSoulTaxes'
  // 2026-08-19 rune batch: Ruins = a friendly Demon dealing damage buffs your minions (combat-only unless the
  // body is Engraved); Golems = a dying friendly Kobold summons a Gemheart Golem carrying its Rubies;
  // EngravingGems = Rubies applied in combat carry back to the run board.
  | 'runeRuins' | 'runeGolems' | 'runeEngravingGems'
  | 'runeHerdingHorn' // every Rally triggered banks a free Shop refresh
  | 'runeDeathtouchedApple' // a minion that Rises gets Rise back (2 per combat)
  | 'runeStokedMenagerie' // SoC: controlling every active type doubles 3 random minions
  // First Claws (SoC: leftmost+rightmost Beasts attack now); Packcraft (on combat summon → Beasts +1 Atk);
  // Inheritance (leftmost dies → rightmost gains its stats); Salvage (friendly Mech loses Ward → Attachment to hand).
  | 'runeFirstClaws' | 'runePackcraft' | 'runeInheritance' | 'runeSalvage'
  // Rune of Twilight: your Start-of-Combat effects trigger an ADDITIONAL time each fight (the "End of Turn" echo —
  // SoC effects run in the combat context, so they re-fire here rather than during the recruit End of Turn).
  | 'runeTwilight'
  // Rune of the Warden: at Start of Combat, if your board has room, summon a Spear Warden.
  | 'runeWarden'
  // Batch 7 combat runes: Rebirth (Rise with full Health), Aftershocks (Echo summons +4/+4), Undertow (Echo
  // summons attack immediately), Mirror March (SoC: summon a copy of your leftmost when there's room), Trophy
  // (first Slaughter each combat → a plain copy of the slaughtering minion lands in hand next shop).
  | 'runeRebirth' | 'runeAftershocks' | 'runeEngraving' | 'runeUnderdog' | 'runeGemGolem' | 'runeChef' | 'runeCarrionCoin' | 'runeFiveBanners' | 'runeCenterline' | 'runeSecondLitter' | 'runeDragonscale' | 'runeTemperedTime' | 'runeSavagery' | 'runeCrucible' | 'runeHerald' | 'runeUndertow' | 'runeMirrorMarch' | 'runeTrophy'
  // Aug-11 minion-grant runes: Wrangler (Imp Wrangler's imps get Ward+Taunt), Living Geode (Geode Guardian's
  // Gemheart Golems get Ward), Dawnclaw (Dawnclaws also fire their Echo at Start of Combat), Sylus (Sylus
  // doubles its own Health at Start of Combat).
  | 'runeWrangler' | 'runeLivingGeode' | 'runeDawnclaw' | 'runeSylus'
  // Aug-12 Beast batch: Jungle (a summoned Beast doubles its Health), Burrow (first Echo-Beast death each
  // combat is resummoned without its Echo), Beastial Swarm (your Beasts gain +N/+N on each friendly Beast death;
  // Avenge(2) raises N permanently).
  | 'runeJungle' | 'runeBurrow' | 'runeBeastialSwarm' | 'runeZoo'
  // Rune of the Old Pack: the first Beast you resummon each combat returns with its FULL stats.
  | 'oldPack'
  // The Sealed Vault: your FIRST Avenge each combat triggers twice — the once-per-fight sibling of `runeFury`
  // (which doubles every Avenge). Tracked per side, so a served enemy holding it gets its own single re-fire.
  | 'avengeFirstDouble'
  // Set 2 quests: candlelightToll = a friendly Kobold dying grants you a Ruby; gemheartCharge = Gemheart
  // Golems attack the moment they're summoned; burningLegion = an attacking Imp summons a copy of itself
  // (bounded by `burningLegionUses`, since an unbounded version fills the board on the first swing).
  | 'candlelightToll' | 'gemheartCharge' | 'burningLegion'
  // Rune batch 3: vanguard = SoC give your 3 left-most Critical Strike + Ward; finality = your LAST minion
  // dying summons 7 Imps with Ward (the Warded sibling of pitWithoutEnd); hatchery = Echo summons enter
  // +3/+3 with Taunt.
  | 'runeVanguard' | 'runeFinality' | 'runeHatchery'
  // Avenge runes (batch 5), all riding the existing `runeAvenge` helper: lastCall = an Ale to hand;
  // cinderLedger = improve your Imps run-wide; procession = double your right-most minion's stats.
  | 'runeLastCall' | 'runeCinderLedger' | 'runeProcession'
  // Rune of Gemstorm: Avenge (2) — play 2 Rubies on each friendly Kobold.
  | 'runeGemstorm'
  // Batch 7: bloodAndCoin = every N friendly deaths banks Gold for next turn; wildHunt = a Beast attacking
  // pumps a run-wide Health aura, escalating; livingTreasure = your Gemheart Golems gain Rise.
  | 'runeBloodAndCoin' | 'runeWildHunt' | 'runeLivingTreasure'
  // remains = every 5 combat summons buffs the Shop; reinvestment = after combat, the Shop gains per summon.
  | 'runeRemains' | 'runeReinvestment'
  // Rune of the Hunting Bell: Avenge (3) — trigger your left-most Rally, free.
  | 'runeHuntingBell'
  // Batch 10: brood = while there is room, summon a Warded+Taunt Imp (bounded); livingEchoes = the same shape
  // with a Sunmane Herald that strikes on arrival; warChorus = your first Rally each combat fires your
  // left-most Shout.
  | 'runeBrood' | 'runeLivingEchoes' | 'runeWarChorus'
  // Rune of the Warpath: the left-most minion's attack chains into the right-most's.
  | 'runeWarpath'
  | 'runeEmberline' // the first Imp to die each combat feeds the next one summoned
  | 'runeAshenPayroll' // 3 Imps summoned in a combat pays Gold next turn (once per combat)
  | 'runeBackbeat' // the first Echo each combat also fires the left-most Rally
  | 'runeSpareChair'
  | 'runeAncestralRoar' // your Dragons with a Shout gain "Echo: trigger this minion's Shout"
  | 'runeRubyShrapnel' // a dying Ruby-buffed minion splits its Ruby stats among the survivors
  | 'runeSharedScripture'
  | 'runeMoonhowl' // Mage-Pups gain "Echo: cast the Shop spell this learned"
  | 'runeFloodedVault' // Water Dragon's Avenge also casts the left-most hand spell, unconsumed
  | 'runeBattleRefraction'
  // Rune of the Mammoth: Menagerie Mammoths give Health too (1:1 with the Attack grant).
  | 'runeMammoth'
  // foodChain = your first summon inherits your left-most Demon's stats; attackingGems = every friendly attack
  // plays a Ruby on your whole board.
  | 'runeFoodChain' | 'runeAttackingGems'
  // Rune of Overflow: a summon that does not fit permanently buffs your whole warband.
  | 'runeOverflow'
  // Rune of Counterpoint: a friendly death sends your left-most minion in for a free swing.
  | 'runeCounterpoint'
  // ── 2026-08-20 rune batch ──
  // returningPack = every 5 Beasts you summon in combat hands you a random Beast next shop (owner 2026-12-03, was 6);
  // graveRefreshment = every 2 friendly Echoes triggered banks a free Shop refresh;
  // shiftingFacets = Avenge (3) improves your Rubies on ONE axis, alternating every turn;
  // deepeningVein = Avenge (3) improves your Rubies +1/+1 AND plays a Ruby on every friendly Kobold;
  | 'runeReturningPack' | 'runeGraveRefreshment' | 'runeShiftingFacets' | 'runeDeepeningVein'
  // ── Set 3 batch 2 (2026-09-16), tranche C ──
  // finalGate = the first time each combat your board becomes empty, summon three random Undead that died this
  // combat; dreamedGraves = the first minion summoned from your hand each combat gains Rebirth.
  | 'runeFinalGate' | 'runeDreamedGraves'
  // ── Set 3 batch 2 (2026-09-16), tranche D — the two combat-side runes tranche A deferred ──
  // openHand = when you summon a minion from your hand, another friendly minion gains its stats;
  // wakingReserve = Start of Combat: summon a copy of your highest-stat hand minion (the card is NOT marked).
  | 'runeOpenHand' | 'runeWakingReserve'
  // ── Set 3 new-concept runes, Spirits (owner review board 2026-11-23) ──
  // lastDance = a Reveler sold: the left-most board Spirit +3/+3 (Shop-only); welcomeParty = the first Spirit bought
  // each turn costs 1 less (Shop-only); bonfire = the Reveler payout also lands on the hand (Shop-only);
  // kindredRally = a minion summoned from hand in combat fires the left-most Rally; deepSlumber = every hand stat gain
  // is paid twice (`addBuff` outside combat, `buffHand` in combat).
  | 'runeLastDance' | 'runeWelcomeParty' | 'runeBonfire' | 'runeKindredRally' | 'runeDeepSlumber'
  // ── Set 3 rune batch 3 (owner 2026-09-25) ──
  // echoingKobolds = your Kobolds carry "Echo: get a Ruby" (a graft, combat summons included); rubywire = a Shop
  // spell cast casts a Ruby on 2 friendly Kobolds; combatativeRubies = every 3rd friendly attack (a running meter)
  // casts a permanent Ruby on 2 friendly Kobolds; bodyCounting = every 8th friendly death (a running meter) gets a
  // random Undead; aggressiveGolems = Gemheart Golems carry "Rally: give this minion's Attack to the minion to the
  // right"; rupturedRubies = every combat Ruby bounces twice after it lands.
  | 'runeEchoingKobolds' | 'runeRubywire' | 'runeCombatativeRubies' | 'runeBodyCounting' | 'runeAggressiveGolems' | 'runeRupturedRubies'
  // Set 3 rune design pass (owner 2026-09-27), tranche 1 (Undead): wake = an Undead Echo trigger raises the Undead
  // Aura +1 Attack; secondWind = a risen body gains +2/+2 permanently; soulToll = Avenge (4) raises the Undead Aura
  // +1 Attack; gravedigger = a Shop destroy gives your Undead +2/+2 (Shop only); soulFurnace = the Undead Aura also
  // gives Health = ceil(Attack / 2); restless = a risen body's Echo triggers; openGrave = the first Shop destroy each
  // turn gains Rise first (Shop only).
  | 'runeWake' | 'runeSecondWind' | 'runeSoulToll' | 'runeGravedigger' | 'runeSoulFurnace' | 'runeRestless' | 'runeOpenGrave'
  // Set 3 new-concept runes, Undead (owner review 2026-11-23): shallowGraves = the first Undead bought each turn gains
  // Rise (Shop); graveTithe = the 3rd friendly Rise of a combat banks 2 Gold; deadWeight = an Overflow raises the Undead
  // Aura +2 Attack; rankAndFile = Footmen and Spear Wardens have Taunt; bonePile = Start of Combat, a Skeleton per 2
  // Undead; secondBurial = a body that already Rose dies -> a Skeleton with its Attack; nightWatch = Start of Combat, a
  // Spear Warden with double its bonus; requiem = an Undead Aura rise gives your Undead +1/+1 permanently (5 a turn);
  // undyingLegion = Avenge (5), get a random Undead and summon it from hand.
  | 'runeShallowGraves' | 'runeGraveTithe' | 'runeDeadWeight' | 'runeRankAndFile' | 'runeBonePile' | 'runeSecondBurial'
  | 'runeNightWatch' | 'runeRequiem' | 'runeUndyingLegion'
  // Tranche 2 (Celestial): heraldingStar = a Celestial Shout gives your Starform +3/+3; stellarEchoes = Celestials carry
  // "Echo: give your Starform +2/+2"; scatteredLight = buying the Starform Collapses it instead (Shop only);
  // afterglow = the Starform leaving the Shop gets a Star Crash (Shop only); starsong = a Celestial Shout gives your
  // Celestials +2/+2; guidingStar = a Celestial Echo casts a Star Crash on a random friendly Celestial.
  | 'runeHeraldingStar' | 'runeStellarEchoes' | 'runeScatteredLight' | 'runeAfterglow' | 'runeStarsong' | 'runeGuidingStar'
  // gravity = every minion the Starform consumes gives your Celestials +2/+2 (Shop only: the Starform is a Shop token)
  | 'runeGravity'
  // meteorStorm = every Star Crash cast casts once more on a different friendly Celestial (never re-echoes)
  | 'runeMeteorStorm'
  // Tranche 3 (Spirit + Dwarf): callAndAnswer = a Spirit Shout / Rally gives the left-most hand minion +2/+2; encore = the
  // first Reveler sold each turn also pays the left-most hand minion (Shop); kindredHand = a Spirit played gives the
  // left-most hand minion +1/+1 per Spirit you control (Shop); whetstone = a Dwarf played gives your other Dwarves +1
  // Attack (Shop); anvil = a Dwarf's Attack gain also gives that much Health; satchel = a card to hand gives your
  // Dwarves +1/+1.
  | 'runeCallAndAnswer' | 'runeEncore' | 'runeKindredHand' | 'runeWhetstone' | 'runeAnvil' | 'runeSatchel'
  // Tranche 4 (hybrids): gemCrypt = a Rise keeps its Rubies; pallbearer = a friendly Undead death gives the left-most
  // hand minion +2/+2; starTap = an Ale cast gives the Starform +3/+3; closingTime = a Reveler sold gets an Ale (Shop);
  // grimToast = your Dwarves also get the Undead Aura; gemStar = the first 4 Rubies cast each turn also give the
  // Starform their stats; keepsakeGem = every Ruby also casts on the left-most hand minion.
  | 'runeGemCrypt' | 'runePallbearer' | 'runeStarTap' | 'runeClosingTime' | 'runeGrimToast' | 'runeGemStar' | 'runeKeepsakeGem'
  // Set 3 new hybrid runes (owner review board 2026-11-23): gemWhispers = a Whisper cast on a minion also casts a Ruby on
  // it; brewedWhispers = a Dwarven Ale cast gets a random Whisper; hauntedHand = a hand minion gaining stats raises the
  // Undead Aura +1 Attack (5 times per turn).
  | 'runeGemWhispers' | 'runeBrewedWhispers' | 'runeHauntedHand'
  // Tranche 5: heavyHand = friendly damage counts double toward Pummel; unity = all 5 types controlled → every type.
  | 'runeHeavyHand' | 'runeUnity'
  // Owner batch 2026-10-07: sunpony = when a Beast attacks, your Beasts +1 Attack and Sunmane's spreading Rally.
  | 'runeSunpony'
  // Set 3 Dragon runes, Basic (owner 2026-10-21). Shop-only: runicPrimer (2 Runebinds now + every Start of Turn),
  // clearVoices (3 distinct Whispers from hand in a turn = 2 Gold), openTreasury (copy the turn's first bought spell).
  // Both phases: spellFedScales (a Shop Spell cast = a random Dragon +6/+7), borrowedFlame (a Whisper cast on a Dragon =
  // the current value on it, then improve), spellTempering (every 4th Whisper cast = spell power +1/+1). Combat:
  // deepBreaths (the first 2 Dragon attacks cast Growth), defiantWings (SoC: 2 Dragons +3/+6 and Ward), finalUtterance
  // (Avenge (4): a Whisper and a Shop Spell), emberInheritance (the first Echo Dragon death gives its Attack left-most).
  | 'runeRunicPrimer' | 'runeClearVoices' | 'runeSpellFedScales' | 'runeBorrowedFlame' | 'runeSpellTempering' | 'runeOpenTreasury'
  | 'runeDeepBreaths' | 'runeDefiantWings' | 'runeFinalUtterance' | 'runeEmberInheritance'
  // Set 3 Dragon runes, Epic A (owner 2026-10-21): warCouncil = Start of Combat, Runebind on 3 random Dragons;
  // growingInferno = a Dragon attack casts Growth; runeboundBrood = a summoned Drake Pup casts Runebind on itself;
  // unbrokenScales = the first 2 Dragon Ward losses each combat give +10/+10 and Ward; runicTransposition = a Whisper's
  // Health on a Dragon also gives that much Attack.
  | 'runeWarCouncil' | 'runeGrowingInferno' | 'runeRuneboundBrood' | 'runeUnbrokenScales' | 'runeRunicTransposition'
  // Set 3 Dragon runes, Epic B (owner 2026-10-21), all Shop-only (Whispers are cast from hand): lastingWords = the first
  // Whisper cast from hand on each Dragon each turn is permanent; twinTongues = a Whisper cast from hand also casts on
  // another friendly Dragon; openedVault = after a Jar of Secrets activation the next Whisper cast from hand casts twice;
  // bequeathedSecrets = the first Dragon sold each turn gives its Whisper stats to the left-most Dragon permanently.
  | 'runeLastingWords' | 'runeTwinTongues' | 'runeOpenedVault' | 'runeBequeathedSecrets'
  // Set 3 Kobold runes (owner 2026-10-22): goleming = Avenge (5) summon a Gemheart Golem and cast 6 Rubies on it;
  // redStart = Start of Combat, a permanent Ruby on each friendly Kobold; roseysGarden = every Ruby cast gives a random
  // friendly minion +4/+5 permanently.
  | 'runeGoleming' | 'runeRedStart' | 'runeRoseysGarden'
  // Set 3 Dwarf rune, Epic (owner 2026-10-23), Shop-only (selling is a Shop action): returnCustomers = the first 2
  // Dwarves you Sell each turn return a plain copy to your hand.
  | 'runeReturnCustomers'
  // Set 2 rune batch, Basic neutral (owner 2026-11-12): hazardPay = after a lost combat, 4 Gold + 2 free Refreshes;
  // shieldWall = Start of Combat, Taunt minions +4/+6; shatterproof = a Ward loss gives that minion +5/+5 permanently;
  // warmUp = a side-wide Pummel (180) banking 2 Gold next turn, twice per combat; goldenHandshake = a Gild gives your
  // minions +2/+2; lateBloomer = a Shop upgrade gives 2 Gold and your minions +3/+3; loyalCustomer = every 4th minion
  // bought is free.
  | 'runeHazardPay' | 'runeShieldWall' | 'runeShatterproof' | 'runeWarmUp' | 'runeGoldenHandshake' | 'runeLateBloomer' | 'runeLoyalCustomer'
  // Set 2 rune batch, Basic tribal (owner review 2026-11-12): bloodscent = a Beast's kill gives it +4/+4 permanently;
  // lastHowl = the first Echo Beast to die each combat is resummoned; trophyHunter = a Beast's kill banks 1 Gold (3 per
  // combat); pitchforks = a summoned Imp deals 3 to 2 enemies; impLegion = Imps carry "Echo: deal 3 to the lowest-Health
  // enemy"; collections = selling a Demon gives the Shop +3/+2 permanently (Shop); flamekeeper = a Dragonflame cast gives
  // your Dragons +2/+2 permanently; hatchlingRoost = Shout Dragons cost 1 Gold (Shop); rubyDust = a friendly minion with
  // Rubies dying casts a permanent Ruby on a random friendly Kobold; roughCut = a Ruby cast on a Kobold also casts on a
  // random friendly non-Kobold.
  | 'runeBloodscent' | 'runeLastHowl' | 'runeTrophyHunter' | 'runePitchforks' | 'runeImpLegion' | 'runeCollections'
  | 'runeFlamekeeper' | 'runeHatchlingRoost' | 'runeRubyDust' | 'runeRoughCut'
  // Cascades, Dwarf + Kobold Basic runes (owner 2026-11-29): sharpened = a Dwarf's Attack gain also gives it +2
  // Health (both phases); pawnTicket = your Dwarves Sell for 1 more Gold (Shop); sleightOfHand = every 3rd Ruby card cast
  // from hand returns to hand (Shop); looseChange = every 4th Ruby card cast from hand gives 1 Gold (Shop).
  | 'runeSharpened' | 'runePawnTicket' | 'runeSleightOfHand' | 'runeLooseChange'
  // Cascades (2026-11-29): toolBelt = every Equipment has 1 more own charge each turn (per copy; `equipmentOwnCapacity`);
  // bountyBoard = completing a minion Quest, or a minion Evolving, gives 3 Gold (per copy; `settleMinionQuests`).
  | 'runeToolBelt' | 'runeBountyBoard'
  // Set 2 Epic Dragon rune Sequencing (owner 2026-11-14): 3 different spells cast (any phase) = a copy of the first one.
  | 'runeSequencing'
  // Set 2 rune batch, Epic neutral (owner 2026-11-12): topShelf = every Refresh offers 1 minion from the Tier above;
  // doubleBill = Start of Combat, trigger the left-most and right-most Shouts; bulwarkLine = Start of Combat, Taunt
  // minions gain Ward; wholesale = Shop minions cost 1 less; grudge = after a lost combat, Discover from the Tier above;
  // bastion = the first friendly Ward loss each combat regains Ward; mirrorSheen = a friendly Ward loss deals its Attack.
  | 'runeTopShelf' | 'runeDoubleBill' | 'runeBulwarkLine' | 'runeWholesale' | 'runeGrudge' | 'runeBastion' | 'runeMirrorSheen'
  // Set 2 rune batch, Epic tribal (owner 2026-11-12): bigSpender / royalTreasury are Shop
  // hooks; feralReturn = SoC Rise on the left-most Beast + a Rising Beast gains +5/+5; packTactics = an attacked Beast
  // fires its Rally; bloodFrenzy = a Beast's kill fires the left-most Rally; hellfire = a Demon attack/death: that Demon deals 1
  // to all enemies (Demon damage); wildfire = a friendly minion's kill deals the dead enemy's Attack to a random enemy
  // minion (3 per combat); gemRain = SoC
  // 2 permanent Rubies on every friendly minion.
  | 'runeBigSpender' | 'runeRoyalTreasury' | 'runeFeralReturn' | 'runePackTactics' | 'runeBloodFrenzy' | 'runeHellfire'
  | 'runeWildfire' | 'runeGemRain'
  // Set 2 rune batch, owner addition 2026-11-13: shopMadness = Shop minions +3/+3 (the run-wide Shop buff) and the Shop
  // always holds 6 minions (Shop-only; packages/sim/src/shop.ts refillShopMadness).
  | 'runeShopMadness'
  // Set 2 rune, owner design 2026-11-13: endOfQuarter = every card entering the Shop rolls 30% (per copy) for 1 Gold off
  // (Shop-only; packages/sim/src/shop.ts rollEndOfQuarter).
  | 'runeEndOfQuarter'
  // drunkShopkeeper = every Ale cast adds +2/+2 to the permanent run-wide Shop buff (Shop-only; set2RunesBasicTribal.ts).
  | 'runeDrunkShopkeeper'
  // Set 2 Epic runes, owner design 2026-11-23: deepBond = your Mountainbonds trigger every 5 Gold spent (Shop-only;
  // sim `goldSpentEvery`); uninvitedGuests = Party Crasher's Avenge Rubies also land on your Beasts (combat);
  // doubleTap = the first 3 targeted spells cast from hand each turn cast twice (Shop-only; sim `doubleTapCastMult`).
  | 'runeDeepBond' | 'runeUninvitedGuests' | 'runeDoubleTap'
  // High King (owner 2026-11-29): your Brills trigger every 8 Gold spent (Shop-only; sim `goldSpentEvery`).
  | 'runeHighKing'
  // Griff's Nest (Cascades Beasts, owner 2026-11-29): a Griff in hand can be summoned twice per combat (combat).
  | 'runeGriffsNest'
  // Wizened Gems (Set 2 + 3 Basic, owner design 2026-11-23): every 3 Shop spells, Rubies +1/+1 and a Ruby (both phases).
  | 'runeWizenedGems'
  // Set 2 runes, owner design 2026-12-10. earthquaking = your Earthbreakers trigger twice; walkThePlank = your Gangplanks
  // buff 3 Dwarves; goodBoy = your Kennelmasters also give Health; sharpenedMugs = a Dwarf's Attack gain also gives it +3
  // Health; symphony = your Conductors trigger twice (all both phases); mamaDrake = a Shop spell cast gives your minions
  // +4 Health (Shop-only, like the Runic Hoard).
  | 'runeEarthquaking' | 'runeWalkThePlank' | 'runeGoodBoy' | 'runeMamaDrake' | 'runeSharpenedMugs' | 'runeSymphony'
  // SEASON 1 runes (set 6, owner planner 2026-12-21; core/src/season1Runes.ts). insatiability = your Devour Souls feed one more
  // minion; grevlinInc = your Grevlin & Co. trigger every 2 Sells; discoverability = Discovered Shop spells cast twice (all
  // Shop-only). aggressive = an attacking Beast takes 1 damage and gains +3/+3, twice; hornedUp = a Beast attack gives all
  // friendly and summoned Beasts +3 Attack; armoredHide = a damaged Beast gains +2/+2; fated = a Shop spell gives a minion of
  // each type +2/+3 (all both phases).
  | 'runeInsatiability' | 'runeGrevlinInc' | 'runeDiscoverability' | 'runeAggressive' | 'runeHornedUp' | 'runeArmoredHide' | 'runeFated' | 'runeSmartRefreshes';
/** Quest-armed combat modifiers threaded into `simulate()` (one trailing options arg). Beast quest capstones +
 *  greaters live here so the pure combat engine can honor them without new positional params per flag. */
export interface QuestCombatMods {
  /** ANCIENT OF WAR (proof of concept, owner 2026-09-25): whenever a friendly minion dies, this side's GILDED
   *  minions gain +attack/+health, permanently (carried back as `permaGain`). Either side; rides a snapshot (`questMods`). */
  ancientWar?: { attack: number; health: number; label: string };
  /** ANCIENT OF TIME (proof of concept): Start of Combat, this side's right-most minion becomes Gilded for the
   *  fight only (the run card is never touched, so it reverts after). Either side; rides a snapshot (`questMods`). */
  ancientTimeGild?: { label: string };
  /** CINDY × ANCIENT OF WAR (Duos only, owner 2026-11-14, R-ANCCINDY-03): Start of Combat, this side's LEFT-MOST living
   *  minion becomes Gilded for the fight (the Time gild's shape). An ENGRAVED one keeps the Gilded status after the fight
   *  (`CombatCarryBacks.ancientGildKept`, its run uid; the doubled stats come home through the Engraved rule). */
  ancientSocGildLeftmost?: { label: string };
  /** CINDY × ANCIENT OF DEATH (Duos only, owner 2026-11-14, R-ANCCINDY-01; "When 15 friendly minions die" with `carry` since R-ANCIENT-CARRYOVER-01): "Avenge (15): give your teammate a
   *  Goldcrafter." A hero Avenge on ONE running count of friendly deaths across the Shop and combat (`tick` carried in,
   *  the Xerox Death shape). Each fire sends `gift` to the TEAMMATE through `sendTeam` (real time, a `teamSend` event on
   *  the death that paid it). Rune of Fury fires it again, like every hero Avenge. */
  ancientMateGiftAvenge?: { every: number; tick: number; gift: TeamEffect; label: string; /** CARRY-OVER (owner 2026-11-19, R-ANCIENT-CARRYOVER-01): "When N friendly minions die", not an Avenge. The Braum × Death counter: `tick` carried in counts, and Rune of Fury does not repeat it. */ carry?: true };
  /** CINDY × ANCIENT OF BONDS (Duos only, owner 2026-11-14, R-ANCCINDY-06): this side's LINKED cards (`BoardCard.duosLink`),
   *  as link id + run uid. Every run that holds one carries it, with or without an Ancient (the link lives on both
   *  teammates' cards). In a tag-team fight, while this board fights and its teammate's board is the waiting reserve, a
   *  stat GAIN on a linked body is mirrored onto its twin in the reserve, combat-only (Pep Talk's per-fight copy); one
   *  hop. Each body also shows "Linked" (`MinionSnapshot.linked`). The permanent half travels between the runs. */
  duosLinks?: { id: string; uid: string }[];
  /** ANCIENT OF BONDS × Warden (proof of concept, owner 2026-09-26): whenever one of this side's WARDED minions gains
   *  stats, a random OTHER Warded friendly minion gains +attack Attack. The grant never re-triggers it (guarded).
   *  Combat-only like every combat gain (Engraved keeps it). Either side; rides a snapshot (`questMods`). */
  ancientBonds?: { attack: number; label: string; /** R-FX-ANCIENT-ORIGIN-01 (presentation only): where the grant's tendril starts, stamped on the `buff` as `from`. Absent = the hero-power button. */ origin?: AncientGrantOriginMod };
  /** ANCIENT OF DEATH × Midas (owner 2026-10-27): "Gilded minions gain Echo: Get a Gold Pouch". A GILDED body summoned in
   *  the fight carries the graft too (the board's own Gilded bodies bring it from the Shop). Either side; rides a snapshot (`questMods`). */
  ancientGildedEcho?: { cardId: string };
  /** ANCIENT OF BONDS × Midas (owner 2026-10-27): whenever one of this side's GILDED minions gains stats, every OTHER
   *  living Gilded friendly minion gains +attack/+health. The grant never re-triggers it (guarded). Combat-only like every
   *  combat gain (Engraved keeps it). Either side; rides a snapshot (`questMods`). */
  ancientGildedBonds?: { attack: number; health: number; label: string; /** R-FX-ANCIENT-ORIGIN-01, as on `ancientBonds`. */ origin?: AncientGrantOriginMod };
  /** ANCIENT OF FORTUNE / GENESIS × Warden: record every FRIENDLY Ward that breaks (`CombatCarryBacks.wardBreaks`).
   *  Off by default so every other fight's result is byte-identical. Either side; rides a snapshot (`questMods`). */
  ancientTrackWardBreaks?: boolean;
  /** ANCIENT TRIGGER PROCS (R-FX-ANCIENT-PROC-01, presentation only): combat events that fire this side's Ancient where
   *  the Ancient's effect itself is paid later (at settle), so the simulator pulses `ANCIENT_PROC_FLAG` at the event.
   *  `wardBreak`: Warden × Fortune (each friendly Ward that breaks). */
  ancientProcOn?: { wardBreak?: boolean; /** Lord of the Risen × Fortune: each friendly Rise. */ rise?: boolean;
    /** Merrin × Time / Hunch × Genesis: the `every`th spell cast (running count `tick` carried in; paid at settle). */ spellEvery?: { every: number; tick: number } };
  /** ANCIENT OF GENESIS × Warden, REAL-TIME (owner 2026-09-26): the running window of friendly Ward breaks (cardIds)
   *  carried in from the run. Every break joins it; the moment it reaches `every`, a plain copy of one of those
   *  minions goes to hand DURING the fight (`grantToHand`, a live `toHand`) and the window empties. The window after
   *  the fight comes home as `CombatCarryBacks.wardWindow`. Either side; rides a snapshot (`questMods`). */
  ancientWardCopy?: { every: number; window: string[] };
  /** ANCIENT OF TIME × the Auctioneer (owner 2026-09-26): Start of Combat, trigger this side's left-most and right-most
   *  living minions with a Shout (once when they are the same minion), through the shared combat Shout path
   *  (`fireShout`), so every Shout watcher and tally hears them. Either side; rides a snapshot (`questMods`). */
  ancientEdgeShouts?: { label: string; /** ANCIENT PASS 1 (owner 2026-11-16): only the LEFT-MOST Shout minion (Drakko × Time). */ leftOnly?: boolean };
  /** ANCIENT OF BONDS × the Auctioneer (owner 2026-09-26): whenever one of this side's Shouts triggers
   *  (`battlecryTriggered`), the living minions next to the Shouting minion gain +attack/+health, right then.
   *  Combat-only like every combat gain (Engraved keeps it). Either side; rides a snapshot (`questMods`). */
  ancientShoutAdjacent?: { attack: number; health: number; label: string };
  /** ANCIENTS × Lord of the Risen: the run-board uids of the minions Undying marked for this fight (`tempReborn`),
   *  matched against each combat body's `sourceUid`. `regainRise` (Death): the body regains Rise right after its
   *  first Rise, once per combat (a BLUE Rise). `war` (War): every Rise of the body returns it with double Attack
   *  and it attacks immediately (a RED Rise). Either side; rides a snapshot (`questMods`). */
  ancientUndying?: { uids: string[]; regainRise?: boolean; war?: boolean; label: string };
  /** ANCIENT OF FORTUNE × Lord of the Risen: count every friendly Rise this fight (`CombatCarryBacks.rises`), the
   *  moment it happens; the run banks Gold for next turn per Rise. Either side; rides a snapshot (`questMods`). */
  ancientCountRises?: boolean;
  /** R-COMBAT-GOLD-EVENT-01: Fortune's Gold per friendly Ward break / per friendly Rise, so the fight can LOG each payout
   *  (`bonusGold`) the moment it happens. Report only: settle still pays from `wardBreaks` / `rises`. */
  ancientWardBreakGold?: number;
  ancientRiseGold?: number;
  /** ANCIENT OF GENESIS × Lord of the Risen: every friendly summon in combat summons `extra` more copies of the
   *  body it summoned (a Rise and a Rebirth included: the copy comes without the returning keyword). A copy never
   *  makes copies. On a full board the copy is a real overflow. Either side; rides a snapshot (`questMods`). */
  ancientSummonExtra?: number;
  /** ANCIENT OF GENESIS × Rayse (owner 2026-10-09): "The first 2 minions you summon in combat summon twice." A budget on
   *  `ancientSummonExtra`: only the first N friendly summons this fight (a Rise / Rebirth return counts, the Risen
   *  precedent) make their extra copies; the copies themselves never spend it. Absent = unlimited (Risen's rule).
   *  Either side; rides a snapshot (`questMods`). */
  ancientSummonExtraLimit?: number;
  /** ANCIENT OF GENESIS × Rayse (owner 2026-11-16: "only when you have room"): a summon makes its extra copy only when
   *  its side has a free slot right then (never an overflow), and a summon that had no room does not spend the
   *  `ancientSummonExtraLimit` budget. Either side; rides a snapshot (`questMods`). */
  ancientSummonExtraNeedsRoom?: boolean;
  /** ANCIENT OF WAR × Rayse (owner 2026-10-09): "Your first 3 summoned minions attack immediately." The first `count`
   *  friendly summons this fight (a return included) strike the moment they land, through the shared
   *  attacks-immediately queue (R-ORD-05). Either side; rides a snapshot (`questMods`). */
  ancientSummonsAttack?: { count: number; label: string };
  /** ANCIENT OF BONDS × Rayse (owner 2026-10-09): "When a minion is summoned in combat, give 2 friendly minions +3/+3."
   *  Every friendly summon (the summon-entry chokepoint, so a return too): `count` distinct random OTHER living friendly
   *  minions gain +a/+h, a combat buff. Either side; rides a snapshot (`questMods`). */
  ancientSummonBuffOthers?: { count: number; attack: number; health: number; label: string };
  /** ANCIENT OF DEATH × Rayse (owner 2026-10-09): "Avenge (4): Summon a 1/1 Sprout and improve this." A hero Avenge on
   *  ONE running count across Shop and combat (`tick` carried in, the Xerox Death shape). Each fire (Rune of Fury
   *  repeats) summons `cardId` at `size`/`size` (a real combat summon: Empowering Vines and every summon watcher apply),
   *  pulses a `questTrigger` of `flag`, and grows `size` by 1 for the rest of the fight; settle banks the growth.
   *  Either side; rides a snapshot (`questMods`). */
  ancientSproutAvenge?: { every: number; tick: number; cardId: string; size: number; flag: string; label: string };
  /** ANCIENT OF DEATH × Cassen (owner 2026-10-09; Avenge (5) since 2026-11-19): "Avenge (7): advance your commission 1 turn." A hero Avenge on ONE
   *  running count across Shop and combat; each fire (Rune of Fury repeats) pulses a `questTrigger` of `flag`, which
   *  settle counts to move the running commission. Either side; rides a snapshot (`questMods`). */
  ancientAvengePulse?: { every: number; tick: number; flag: string; label: string };
  /** ANCIENT OF WAR × Drakko (owner 2026-10-09): "Start of Combat: Give a minion +1/+1. Repeat for every Shout triggered
   *  this turn." `reps` steps (the base + one per Shout fired in the Shop turn that just ended), each its own beat, each
   *  a random living friendly minion gaining +a/+h, a combat buff. Either side; rides a snapshot (`questMods`). */
  ancientSocRandomBuffs?: { reps: number; attack: number; health: number; label: string };
  /** ANCIENT OF BONDS × Drakko (owner 2026-10-09): "Your Drakkos gain +2/+2 when you trigger a Shout." Every friendly
   *  Shout fire in combat gives every living `cardId` body +a/+h, PERMANENTLY (`permaGain` carries it home).
   *  Either side; rides a snapshot (`questMods`). */
  ancientShoutBuffsCard?: { cardId: string; attack: number; health: number; label: string; /** ANCIENT PASS 1 (owner 2026-11-16): Drakko × Bonds improves: every `improveEvery`th fire (counting from `shouts` carried in) the gain grows by `step`. */ improveEvery?: number; step?: number; shouts?: number; /** A `questTrigger` pulsed on every fire, so the replay ticks the live X / count (R-ANCSYS-04). */ flag?: string; /** R-FX-ANCIENT-ORIGIN-01, as on `ancientBonds`. */ origin?: AncientGrantOriginMod };
  /** ANCIENTS × Flash (owner 2026-10-09). `second` (Death): with First or Last armed, the 2nd enemy minion killed is also
   *  copied to hand, live. `pummel` (War): a hero Pummel (X) on the shared lifetime tally, once per combat, a copy of a
   *  random living enemy minion to hand. `soc` (Time): Start of Combat, a copy of a random enemy minion to hand.
   *  `exact` (Bonds): every one of Flash's copies arrives EXACT (`ShoutCarry.handExact`: its stats, keywords and Gilded).
   *  ANCIENT PASS 2 (owner 2026-11-16): `pummel.max` = payouts allowed per combat (War: 2; absent = 1). `gildOnLoss`
   *  (Fortune): First or Last's CLAIMED copies arrive Gilded when this side loses the fight (`ShoutCarry.handGilds`).
   *  `claimStats` (Time): each claimed copy also gives its stats to a random living friendly body, PERMANENTLY
   *  (`permaGain`). Either side; rides a snapshot (`questMods`). */
  ancientFlash?: { second?: boolean; pummel?: { every: number; dealt: number; max?: number }; soc?: boolean; exact?: boolean; gildOnLoss?: boolean; claimStats?: boolean; label: string };
  /** ANCIENT OF TIME × Lord of the Risen: count every friendly minion summoned this fight
   *  (`CombatCarryBacks.summonsMade`); the next Start of Turn pays per summon. Either side; rides a snapshot (`questMods`). */
  ancientCountSummons?: boolean;
  /** ANCIENT OF BONDS × Lord of the Risen: whenever a friendly minion Rises, trigger the Echo of a living minion next
   *  to it (random between two, nothing with none), through the shared Echo path. Either side; rides a snapshot (`questMods`). */
  ancientRiseEcho?: { label: string };
  /** ANCIENT OF WAR × Albus (owner 2026-09-28): "Pummel (80): Get 2 Strange Revisions. (Once per Combat)". A HERO-level
   *  Pummel: every hit a friendly minion LANDS adds to one side-wide tally (the same `noteDamageDealt` site and the
   *  same Heavy Hand share as the minion keyword). `dealt` is the LIFETIME tally carried in from the run (the keyword's
   *  carry-over rule); each crossing of a multiple of `every` pays `count` × `cardId` to hand through `grantToHand`
   *  (a live `toHand`), at most once per combat. The tally after the fight comes home as
   *  `CombatCarryBacks.ancientPummelDealt`. Either side; rides a snapshot (`questMods`). */
  ancientPummel?: { every: number; count: number; cardId: string; dealt: number; label: string };
  /** ANCIENT OF DEATH × Hunch (owner 2026-09-30): "Avenge (4) Improve your spells by +1/+1." Every `every`th friendly
   *  death in the fight improves the side's spells by +attack/+health through `grantSpellPower` (the Rune of
   *  Appraisal shape: Rune of Mastery's improve reps and Rune of Fury's extra Avenge fire both apply). The total the
   *  fight granted comes home as `CombatCarryBacks.ancientSpellImproved`. Either side; rides a snapshot (`questMods`). `tick` = the
   *  Shop deaths already on the ONE running count (owner 2026-11-16, R-ANCFIX-10; absent = 0). */
  ancientAvengeSpells?: { every: number; attack: number; health: number; label: string; tick?: number };
  /** ANCIENT OF WAR × Hunch (owner 2026-09-30): "Shop Spells cast an additional time in combat." Seeds the side's
   *  extra combat casts (`spellCastRepsFor`, Runebloom Matriarch's channel) at the start of the fight. */
  ancientSpellCastExtra?: number;
  /** ANCIENT OF BONDS × Hunch (owner 2026-09-30): "Casting spells grants your left and right-most minion +2/+3." Every
   *  combat spell cast (`ctx.castSpell`, once per repetition) buffs the side's left-most and right-most LIVING
   *  minions (once when they are the same body). A combat buff: it lasts the fight. Player-only. */
  ancientSpellEdges?: { attack: number; health: number; label: string };
  /** ANCIENT OF TIME × Warden (owner 2026-11-16): "your spells give Ward minions Attack". Every combat spell cast
   *  (`ctx.castSpell`, once per repetition) gives each LIVING friendly minion with Ward (`divineShield` intact) +attack
   *  Attack. A combat buff. Player-only. */
  ancientSpellWardAttack?: { attack: number; label: string };
  /** ANCIENT OF WAR × Frantic Frank (owner 2026-09-30): "Avenge (3): Gain a Clearance stack." A hero-level Avenge on the
   *  avenge bus (every `every` friendly deaths this fight; Rune of Fury fires it again). Each fire is one stack, shown
   *  live as a `questTrigger` with `flag`, and the fight's total comes home as `CombatCarryBacks.ancientClearanceStacks`.
   *  Either side; rides a snapshot (`questMods`). */
  ancientClearanceStacks?: { every: number; flag: string; label: string };
  /** ANCIENT OF DEATH × Xerox (owner 2026-10-02): "Avenge (5): Summon a copy of your highest attack minion." A hero
   *  Avenge on ONE running count of friendly deaths across the Shop and combat: `tick` = the deaths already counted
   *  (carried in from the run); every `every`th death (tick + the fight's count) summons an exact copy (current combat
   *  stats, keywords, Ward / Rise) of the side's highest-Attack living minion (ties: the left-most), room permitting.
   *  Rune of Fury fires it again. Settle advances the run's count by the fight's deaths. Either side; rides a snapshot (`questMods`). */
  ancientXeroxAvenge?: { every: number; tick: number; label: string };
  /** ANCIENT OF WAR × Xerox (owner 2026-10-02): "Start of Combat: Summon a copy of your highest health minion." An exact
   *  copy of the side's highest-Health living minion (ties: the left-most), room permitting. Player-only. */
  ancientXeroxSoc?: { label: string };
  /** ANCIENT OF BONDS × Xerox (owner 2026-10-02): "The copy and the original are bound. Stats one gains, the other gains
   *  too." Two run-board uids (matched on `sourceUid`): a stat GAIN on either living body is gained by the other, once
   *  (guarded, no echo). The mirrored grant is a combat buff; a permanent gain carries back and is mirrored by the Shop
   *  half at settle, so the mirror never accrues Engraved `permaGain` itself (no double count). Player-only. */
  ancientXeroxBond?: { a: string; b: string; label: string };
  /** ANCIENT OF DEATH × Tradesman (owner 2026-10-02): "Avenge (3): Gain a free Refresh." A hero Avenge on ONE running
   *  count of friendly deaths across the Shop and combat (`tick` carried in, the Xerox Death shape). Each fire banks a
   *  free Refresh through `grantFreeRolls` (the Gryphon carry-back) and emits a `questTrigger` with `flag` (the live
   *  text). Rune of Fury fires it again. Settle advances the run's count by the fight's deaths. Player-only. */
  ancientRefreshAvenge?: { every: number; tick: number; flag: string; label: string };
  /** ANCIENT OF WAR × Tradesman (owner 2026-10-02): "Your minions gain Rally: Gain 1g next turn." The board's bodies
   *  carry the graft from the Shop (`grantedEffects`); this grafts it onto bodies SUMMONED in the fight too. */
  ancientRallyGold?: { gold: number };
  /** ANCIENTS × Soren (owner pairings 2026-10-02). Reclaim's Start-of-Combat destroy + resummon, reshaped:
   *  `echoExtra` (Death): the Echo the Reclaim destroy triggers fires this many more times (one more `playerEchoExtras`
   *  fire for that body only, so every Echo watcher and the Echo tally hear each fire). `copies` (Time): the Reclaimed
   *  body is resummoned this many times in all (each waits for room; only the first carries the run card's `sourceUid`).
   *  `gain` (War): each returned copy gains +gain/+gain, a combat buff (Engraved keeps it, like every combat gain).
   *  `bonds` (Bonds): when a returned copy lands, its living neighbours gain Attack equal to its Attack, a combat buff.
   *  Either side; rides a snapshot (`questMods`). */
  ancientReclaim?: { echoExtra?: number; copies?: number; gain?: number; bonds?: boolean; label: string };
  /** ANCIENT OF DEATH × Robin (owner 2026-10-02): "Summoned minions gain +3/+2 for every count of Spoils this turn." The
   *  per-summon gain, already multiplied by the turn's Spoils count (fixed for the fight: nothing is sold mid-combat).
   *  Every FRIENDLY summon (a token, a Rise, a resummon: the summon-entry chokepoint) gains it as a combat buff
   *  (Engraved keeps it, like every combat gain). Either side; rides a snapshot (`questMods`). */
  ancientSummonGain?: { attack: number; health: number; label: string };
  /** ANCIENT OF DEATH × Re-Pete (owner 2026-10-02): "Get a copy of the last minion that died in combat" (owner: "Yours
   *  only"). The avenge bus (one emission per friendly death) remembers the side's last dead body; as the fight ends, a
   *  plain copy of it goes to hand through `grantToHand` (a live `toHand`, carried home in `handGrants`). No friendly
   *  death: nothing. Either side; rides a snapshot (`questMods`). */
  ancientLastDeathCopy?: { label: string };
  /** ANCIENT OF DEATH × Gorr (owner 2026-10-02): "Avenge (6): Get a copy of a minion you bought last turn." A hero Avenge
   *  on ONE running count of friendly deaths across the Shop and combat (`tick` carried in, the Xerox Death shape). Each
   *  fire sends a plain copy of a random one of `ids` (the minions bought LAST turn) to hand through `grantToHand`; none
   *  bought: nothing (the count still moves). Rune of Fury fires it again. Either side; rides a snapshot (`questMods`). */
  ancientGorrAvenge?: { every: number; tick: number; ids: string[]; label: string; /** ANCIENT PASS 1 (owner 2026-11-16): Emerald Warden × Death pays at most `limit` fires this fight, each pulsing a `questTrigger` of `flag`. */ limit?: number; flag?: string; /** FIBBSY × Death (owner 2026-12-29): each fire gives this many Rubies (`grantRubies`, live Ruby strength) instead of a card from `ids`. */ rubies?: number; /** CARRY-OVER (owner 2026-11-19, R-ANCIENT-CARRYOVER-01): Gildmaster × Death reads "When N friendly minions die", not an Avenge. The Braum × Death counter: `tick` carried in counts, and Rune of Fury does not repeat it. */ carry?: true };
  /** ANCIENT OF WAR × Gorr (owner 2026-10-02): "pummel (200): get a copy of a minion in your warband." A HERO-level Pummel
   *  on the same landed-hit tally as Albus' `ancientPummel` (`dealt` = the LIFETIME tally carried in, Heavy Hand's share),
   *  but REPEATING: every multiple of `every` crossed sends a plain copy of a random LIVING friendly minion to hand
   *  (`grantToHand`, a live `toHand`). The tally comes home as `CombatCarryBacks.ancientPummelDealt`. Player-only. */
  ancientPummelCopy?: { every: number; dealt: number; label: string; /** Payouts allowed per combat (absent = no cap; Gorr's "once per turn" = 1). */ max?: number };
  /** ANCIENT OF DEATH × Braum (owner 2026-10-06): "Investment becomes: When 16 friendly minions die, get a random Gilded
   *  minion." ONE running count of friendly deaths across the Shop and combat (`tick` carried in, the Rune of Body
   *  Counting meter shape: "when N die" is NOT an Avenge, so Rune of Fury does not repeat it). Every `every`th death sends
   *  a random minion (the side's pool, at or below its tier: `grantRandomMinion`) to hand, a live `toHand`; its index rides
   *  `ShoutCarry.handGilds` so settle hands it over GILDED. Either side; rides a snapshot (`questMods`). */
  ancientBramDeaths?: { every: number; tick: number; label: string };
  /** ANCIENT OF WAR × Braum (owner 2026-10-06): "Start of Combat: Give your minions +8/+8 for every Gilded minion you've
   *  played this game." The grant, already multiplied by the run's Gilded-play count (fixed for the fight: nothing is
   *  played mid-combat). Start of Combat: every living friendly minion gains it, a combat buff. Player-only. */
  ancientSocBuffAll?: { attack: number; health: number; label: string; /** FLINT × WAR: only living minions of this type gain it (absent = every minion). */ tribe?: Tribe; /** ANCIENT PASS 1 (owner 2026-11-16): Braum × War keeps it (`permaGain`). */ permanent?: boolean };
  /** ANCIENT OF BONDS × Braum (ancient pass 1, owner 2026-11-16): "Start of Combat, triple your Neutral minions' stats."
   *  Every living friendly minion with no type (Neutral; an All-types body is not Neutral) gains twice its current Attack
   *  and Health, a combat buff. Either side; rides a snapshot (`questMods`). */
  ancientTripleNeutrals?: { label: string };
  /** ANCIENT OF WAR × Magician (Duos only, owner 2026-11-10): "Start of Combat: A minion that both you and your teammate
   *  control copies of gain each others stats." TAG-TEAM fights only (`CombatConfig.reserve`): at the opening Start of
   *  Combat of a side whose first board OR waiting reserve carries this, for every card both boards hold, the left-most
   *  copy on each board gains the other's Attack and Health (both read before either gain), a combat buff: the fighting
   *  body through `ctx.buff`, the reserve's on its per-fight locked copy, so it steps in that much bigger. Once per fight
   *  per side. No reserve: nothing. Read per side, never by label (R-COMBAT-SIDES-SYMMETRIC). */
  ancientMateSwap?: { label: string };
  /** ANCIENT OF WAR × Darah (owner 2026-10-06): "Pummel (140): Get a charge of Swap. (Once per combat.)" A HERO-level
   *  Pummel on the same landed-hit tally as Albus' `ancientPummel` (`dealt` = the LIFETIME tally carried in, Heavy Hand's
   *  share), with Albus' once-per-combat latch: the first crossing of a multiple of `every` in the fight emits ONE
   *  `questTrigger` with `flag` (the replay counts it live; settle banks it as a Swap charge). The tally comes home as
   *  `CombatCarryBacks.ancientPummelDealt`. Either side; rides a snapshot (`questMods`). `perCombat` (default 1) = how many crossings
   *  may pay in one fight (Darah × War pays twice since ancient pass 1, owner 2026-11-16). */
  ancientPummelCharge?: { every: number; dealt: number; flag: string; label: string; perCombat?: number; /** REPEATING (Frank × War, ancient pass 2): every crossing pulses `flag`, no once-per-combat latch. */ repeat?: boolean };
  /** ANCIENT OF DEATH × Nadja (owner 2026-10-06): "Goldspring becomes: Avenge (6): Gain 1 max gold." A hero Avenge on ONE
   *  running count of friendly deaths across the Shop and combat (`tick` carried in, the Xerox Death shape). Each fire
   *  logs a `maxGold` event (+`gold`, the float) and a `questTrigger` with `flag`; the fires come home as
   *  `CombatCarryBacks.ancientMaxGoldFires` and the run pays `gold` max Gold per fire at settle. Rune of Fury fires it
   *  again. Settle advances the run's count by the fight's deaths. Either side; rides a snapshot (`questMods`). */
  ancientMaxGoldAvenge?: { every: number; tick: number; gold: number; flag: string; label: string };
  /** ANCIENT OF WAR × Nadja (owner 2026-10-06): "Start of Combat: Your left-most minion gains Rally: give your minions +3
   *  attack per gold spent this turn." `attack` = the Rally's Attack, already multiplied by the Gold spent in the Shop
   *  turn that just ended (fixed for the fight). At Start of Combat the left-most living minion gains Rally and a grafted
   *  `rallyBuff` (every friendly minion, itself included; `fixed`, so a Gilded body gives the same), a combat buff on the
   *  combat body only. Either side; rides a snapshot (`questMods`). */
  ancientSocRally?: { attack: number; label: string };
  /** ANCIENT OF DEATH × Brackus (owner 2026-10-06): "Avenge (3) Give all Tier 7 minions +6/+6." (owner: "this works in
   *  hand/shop"). A hero Avenge on ONE running count across the Shop and combat (`tick` carried in, the Xerox Death
   *  shape). Each fire gives the side's living Tier 7 bodies +a/+h as a PERMANENT gain (`permaGain`, the Indy War
   *  carry-back) and pulses a `questTrigger` of `flag`, which settle counts to pay the Tier 7 cards in hand and in the
   *  Shop. It pulses even with no Tier 7 on the board. Rune of Fury fires it again. Either side; rides a snapshot (`questMods`). */
  ancientBrackusAvenge?: { every: number; tick: number; attack: number; health: number; flag: string; label: string; /** ANCIENT PASS 1 (owner 2026-11-16): the tiers it buffs (default [7]). */ tiers?: number[] };
  /** ANCIENT OF WAR × Brackus (owner 2026-10-06): "Start of Combat: When you have space, summon a copy of your Tier 7
   *  minion." An exact copy of the left-most living Tier 7 (Xerox's `xeroxCopy`), right away when there is room, else
   *  queued and summoned the moment a slot opens (from its body then, or its Start-of-Combat body if it has died). No
   *  Tier 7: nothing. Either side; rides a snapshot (`questMods`). */
  ancientSummitCopy?: { label: string; /** ANCIENT PASS 1 (owner 2026-11-16): a plain copy also goes to hand (`grantToHand`). */ toHand?: boolean };
  /** EMISSARY × ANCIENTS (owner 2026-11-10), United Front reshaped. `reps` (War: "United Front triggers twice"): the Start
   *  of Combat grant fires that many times, each its own trigger. `all` (Bonds: "United Front hits all your minions"):
   *  every living friendly minion collects instead of one of each type. `avenge` (Death: "Avenge (4): Trigger United
   *  Front"): a hero Avenge on ONE running count across Shop and combat (`tick` carried in); each fire is a full United
   *  Front at the LIVE spell count (`spellTotals` x `mult`, Rune of Wishbone's doubling). Rune of Fury fires it again.
   *  Either side; rides a snapshot (`questMods`). */
  ancientFrontShape?: { reps?: number; all?: boolean; avenge?: { every: number; tick: number; mult: number }; label: string };
  /** MERRIN × ANCIENT OF BONDS (owner 2026-11-10): "Casting a spell gives a minion of each type +3/+4." Every combat spell
   *  cast (`ctx.castSpell`, once per repetition) buffs one living friendly minion of each type (United Front's
   *  selection: All-types bodies always collect). A combat buff. Player-only. */
  ancientSpellBanners?: { attack: number; health: number; label: string };
  /** EMISSARY × ANCIENT OF GENESIS (owner 2026-11-10): "Every 5 spells you cast, get a random Shop spell." The running
   *  count since the pick rides in as `tick`; each combat cast that lands on a multiple of `every` sends a random Shop
   *  spell to hand right then (`grantRandomSpell`). Settle adds the fight's casts to the run's count. Player-only. */
  ancientSpellCountGrant?: { every: number; tick: number; label: string; /** ANCIENT PASS 1 (owner 2026-11-16): the grant is drawn from these ids (Emissary: Tier 3+). */ ids?: string[] };
  // ── THE 2026-11-10 BATCH C (Underdweller, Gorun, Mimic; owner pairings 2026-11-10). Read per side off `modsFor`. ──
  /** ANCIENT OF WAR × Underdweller: record every minion that dies in this fight, BOTH sides, with the Attack, max Health
   *  and keywords it died with (a Rise / Rebirth first death is skipped: that body came back). Comes home as
   *  `CombatCarryBacks.ancientGraves`; changes nothing in the fight. */
  ancientGraves?: true;
  /** ANCIENT OF TIME × Underdweller: "After combat: get a plain copy of the first enemy minion that died." The first
   *  true death on the OTHER side is remembered; as the fight ends a plain copy goes to hand (a live `toHand`). */
  ancientFirstFoeDeathCopy?: { label: string };
  /** ANCIENT OF DEATH × Gorun: "When a friendly minion dies, give its Attack to a random friendly minion." Each friendly
   *  death (a Rise death included) gives the Attack it died with to one random living friendly minion, a combat buff,
   *  on its own beat. The pick draws from the side's grant stream. */
  ancientDeathGivesAttack?: { label: string; /** Gives left this turn (ancient pass 2: "twice per turn", the Shop's share already spent). Absent = no cap. */ left?: number; /** A `questTrigger` pulsed on every give, so the replay ticks "left this turn" (R-ANCSYS-04). */ flag?: string };
  /** ANCIENT OF WAR × Midas (owner 2026-11-18): "Start of Combat: give a friendly minion Ward for every Gilded minion
   *  you control." One distinct random living friendly body without Ward gains Ward for each living Gilded body on this
   *  side's OWN board at Start of Combat, for that combat. The picks draw from the side's grant stream. */
  ancientMidasWard?: { label: string };
  /** ANCIENT OF FORTUNE × Gorun: "Every 5 attacks, gain 1 Gold next turn." `tick` = the running count of friendly
   *  attacks carried in; every `every`th attack banks `gold` for the next Shop (`bonusGold`) and pulses a `questTrigger`
   *  of `flag`. The count comes home as `CombatCarryBacks.ancientAttackGoldTick`. */
  ancientAttackGold?: { every: number; tick: number; gold: number; flag: string; label: string; /** Fibbsy × War (owner 2026-12-29): the payout is a permanent Ruby cast on the attacker instead of Gold. */ ruby?: true };
  /** ANCIENT OF WAR × Gorun: "Blade Mastery also gives the same Health." Read at Blade Mastery's own grant. */
  ancientBladeHealth?: true;
  /** ANCIENT OF GENESIS × Gorun: "Start of Combat: your two left-most minions gain Ward and Flurry." The first `count`
   *  living minions, for that combat. */
  ancientSocWardFlurry?: { count: number; label: string };
  /** ANCIENT OF DEATH × Runesmith (owner 2026-12-29): Start of Combat, trigger your left-most Echo `reps` times. */
  ancientSocEcho?: { reps: number; label: string };
  /** ANCIENT OF WAR × Guardian (owner 2026-12-29): Start of Combat, your left-most minion gains Taunt and this grant (already
   *  multiplied by the runes owned). */
  ancientSocLeftmost?: { attack: number; health: number; label: string };
  /** ANCIENT OF DEATH × Guardian (owner 2026-12-29): a hero Avenge (`every`), per combat; each fire (Rune of Fury repeats) gives
   *  a random living friendly minion without Ward a Ward. */
  ancientWardAvenge?: { every: number; label: string };
  /** ANCIENT OF TIME × Gorun: "Start of Combat: each of your minions gains Blade Mastery once." Every living friendly
   *  minion gains the CURRENT Blade Mastery grant; it does not count as an attack. Needs `bladeMastery` on the side. */
  ancientSocBlade?: { label: string };
  /** ANCIENT OF BONDS × Gorun: "When a minion attacks, your next attacker also gets its bonus." Each attacker also gains
   *  the Blade Mastery grant the PREVIOUS friendly attacker earned (its own grant only, never a carried one, so it
   *  cannot chain upward). Needs `bladeMastery` on the side. */
  ancientBladeBonds?: { label: string };
  /** ANCIENT OF DEATH × Mimic: Soren's Reclaim, aimed automatically: at Start of Combat the left-most living minion
   *  with an Echo is marked for Reclaim (`resummon`), then Reclaim's own block destroys and resummons it. */
  ancientAutoReclaim?: { label: string };
  /** ANCIENT OF WAR × Mimic: Emissary's United Front, a second time: the spells cast this game. Fired through United
   *  Front's own block, after the wielded power's own grant when both are present. */
  ancientUnitedFront?: number;
  /** LEGACY (pre-2026-09-28 runs): the run-wide Beast Health channel `beastBuyHp`, re-added to from-base Beast
   *  bodies (summons / Reborn). Nothing feeds it any more — Beast buffs are combat-only (R-AURA-03). */
  beastAuraHp?: number;
  /** Pack Mentality (owner ruling 2026-09-28, R-AURA-03 — combat-only): "Start of Combat: give all Beasts +A/+H
   *  this combat. Improve this by +step every `per` Beasts summoned in combat." `attack`/`health` = the current
   *  level (absent on a pre-2026-09-28 run, whose level was baked into `beastBuyAtk`); applied at Start of Combat
   *  on both sides. The LIVE growth (every `per` Beasts summoned, the level and this fight's buff rise by
   *  `stepAttack`/`stepHealth`) is player-side only and carries back ONLY the level, via `playerBeastBuyAtkGain` /
   *  `playerBeastBuyHpGain` (+ leftover `progress` via `playerBeastScaleProgress`). */
  beastSummonScale?: { per: number; stepAttack: number; stepHealth: number; progress: number; attack?: number; health?: number };
  /** Balance 9/23 (owner: "make sure this and all trackers like this work in combat too and carries count
   *  through both"): the side's "when you trigger N Shouts" rune meters, carried INTO the fight with their shop
   *  ticks. Every combat Shout fire (`battlecryTriggered`) advances them; a trip pays through `handGrants`
   *  (a random Shop spell, never an Ale — `grantSpell`; or one of `grantOneOf`) and the fight reports the final
   *  ticks back (`CombatCarryBacks.shoutMeters`) so the run's ONE counter continues into the next shop. */
  /** DUOS RUNES (owner 2026-10-30, R-DUOS-RUNES-01): "When you trigger 2 Shouts / 3 Echoes, give your teammate a random
   *  spell / minion (N per turn)". Carried INTO the fight with the shop's tick and this turn's payouts, so the ONE
   *  counter continues across phases: every Shout fire (`battlecryTriggered`) / Echo fire (`bumpDeathrattles`) advances
   *  it, a trip sends `gift` to the teammate through `sendTeam` (real time, a `teamSend` event), at most `cap` per turn.
   *  The final tick and payouts ride `ShoutCarry.duosMeters` home. */
  duosMeters?: { sourceId: string; meter: 'shout' | 'echo'; per: number; tick: number; cap: number; paid: number; gift: TeamEffect }[];
  /** PEP TALK (Duos rune, owner 2026-11-01, R-DUOS-RUNES-04): "When you trigger a Shout, give your teammate's left-most
   *  minion +2/+3." Armed on the HOLDER's side. In a tag-team fight, while the holder's board is fighting and its
   *  teammate's board is still the waiting RESERVE, every Shout fire on that side gives the reserve's left-most minion
   *  `attack`/`health`, combat-only, so it steps in already buffed (owner: "if you go second, they have the buff"). */
  duosPepTalk?: { attack: number; health: number };
  shoutMeters?: { sourceId: string; per: number; tick: number; grantSpell?: number; grantOneOf?: string[];
    /** Rune of the Whelps (2026-10-07): these exact card ids to hand on a trip (the shop's `grantCards`). */
    grantCards?: string[];
    /** Rune of the Whelps (owner 2026-12-11): a Shout fired by one of these card ids never advances this meter. */
    exceptShoutsFrom?: string[];
    /** Rune of the Echoing Shouts (2026-10-07): on a trip, this side's LIVING `tribe` minions gain +A/+H for this
     *  fight (the Drake Skull / Starsong combat rule), labelled with the rune's name. */
    buff?: { tribe: Tribe; attack: number; health: number; label: string } }[];
  /** Gorun's Blade Mastery: a friendly attack grants the ATTACKER +3 Attack for the rest of the fight, and the
   *  grant improves by +3 for every 8 attacks made. `attacks` is the run-lifetime count BEFORE this fight, so
   *  the grant keeps stepping up mid-combat as the count rises past each multiple of 8 — the same total the
   *  shop panel prints. Per side: a served rival running Gorun brings its own offset through its snapshot. */
  bladeMastery?: { attacks: number };
  /** ROSSLER (owner 2026-12-03, R-HERO-ROSSLER-02): the HANDSOME face of "The Light": "Avenge (3):
   *  Fully heal all damaged Allies in combat. (2 times per combat)". A per-combat Avenge on the side's own friendly
   *  deaths (R-AVENGE-PER-COMBAT-01): every `every`th death restores each living, damaged friendly minion to its max
   *  Health (a `heal` event per body), at most `perCombat` fires a fight. Each fire pulses a `questTrigger` of `flag`
   *  (the replay's live "fires left"). Rune of Fury repeats a fire, and a repeat spends the budget too. */
  rosslerHandsome?: { every: number; perCombat: number; flag: string; label: string };
  /** ROSSLER, the CHARMING face (R-HERO-ROSSLER-04; owner 2026-12-06): "when an ally is attacked, give it ward. (2 times
   *  per combat)". A swing's living, un-Warded friendly target gains Ward before the hit lands, at most `perCombat` grants
   *  a fight. Each grant pulses a `questTrigger` of `flag` (the replay's live "left this combat"). */
  rosslerCharming?: { perCombat: number; flag: string; label: string };
  /** ROSSLER × ANCIENT OF DEATH (owner 2026-12-03): "When an enemy minion dies, a random friendly minion gains its
   *  Attack for this combat. (twice per combat)". Each enemy death (a Rise death included) gives the Attack it died
   *  with to one random living friendly minion, a combat buff, at most `perCombat` times a fight. */
  ancientRosslerFoeDeath?: { perCombat: number; label: string };
  /** ROSSLER × ANCIENT OF WAR: "Start of Combat: Your left-most minion gains Immune while attacking. (Twice per combat)".
   *  The left-most living minion gains `charges` swings of Bounty Bot's immunity (`attackImmuneLeft`). */
  ancientRosslerImmune?: { charges: number; label: string };
  /** ROSSLER × ANCIENT OF BONDS: "Start of Combat: Destroy your lowest health minion and grant its stats to 2 friendly
   *  minions." The lowest-Health living minion (ties: left-most) is destroyed (a real combat death), and `recipients`
   *  random other living friendly minions each gain the Attack and Health it had, a combat buff. Needs a minion left to
   *  receive: a lone minion is never destroyed. */
  ancientRosslerBonds?: { recipients: number; label: string };
  /** Cindara's Hoard: Avenge (4) summons a Whelp that attacks immediately, then improves EVERY living Whelp on
   *  that side by +2/+2 — retroactively, so two Whelps are never different sizes (owner ruling 2026-08-23).
   *  The value here is the banked improvement above the token's 1/1 base at the START of the fight; growth
   *  during the fight is carried back via `playerHoardGain`. Per side, like the Avenge runes. */
  hoard?: { attack: number; health: number };
  /** CINDARA's Ancients (owner 2026-12-05). Each field is one pairing; at most one is set (one Ancient per run).
   *  · `step`        Bonds: Hoard's buff (and the level it raises) is +step/+step instead of +2/+2.
   *  · `allDragons`  War: Hoard's buff goes to every living friendly Dragon, not only the Whelps.
   *  · `genesis`     Genesis: the first Hoard fire each combat also puts a Cindara Whelp in hand at the new size; Cindara
   *                  Whelps in hand grow with every later fire (`buffHand`, permanent).
   *  · `soc`         Time: Start of Combat, Hoard fires once (it counts as a fire for everything above).
   *  · `rise`        Death: the first Cindara Whelp to die each combat returns at the current Hoard size, full Health,
   *                  in its slot, and attacks immediately.
   *  · `whelpGold`   Fortune: every Cindara Whelp summoned in combat banks this much Gold next turn. */
  ancientHoard?: { step?: number; allDragons?: boolean; genesis?: boolean; soc?: boolean; rise?: boolean; whelpGold?: number; label: string };
  /** Sable's Soulbind: two bound player uids. A stat gain on either is mirrored onto the other, in full and
   *  ONCE (no echo back — owner ruling 2026-08-16). The bond lasts a single turn, so this is present only for
   *  the fight it was forged for; the recruit phase mirrors the same rule through `addBuff`. */
  soulbind?: { a: string; b: string };
  /** Flash's armed claim. Resolved INSIDE the fight so the copy flies to hand as it is earned, rather than
   *  materialising at resolution. `first` grants on the opening kill; `last` can only be known once the fight
   *  ends, so it grants at the final step — still within the replay, so it animates like any other grant. */
  flashPick?: 'first' | 'last';
  /** Rune of the Wishbone on Flash: how many copies the claim grants (2 while armed, else 1). */
  flashCopies?: number;
  /** Blood Trail: at Start of Combat your leftmost minion gains "Slaughter: get a random Beast" for this fight. */
  bloodTrail?: boolean;
  /** Echoing Coop: at Start of Combat, trigger every one of your minions' Echoes (Deathrattles) once. */
  echoingCoop?: boolean;
  /** Law of Teeth: your Beasts' Slaughters (on-kill) AND Rallies (on-attack) each trigger one extra time. */
  lawOfTeeth?: boolean;
  /**
   * The TRIBE-parameterised twin of `lawOfTeeth` ("your <tribe> Rallies and Slaughters trigger an additional
   * time"). Added because War Council needed the Dwarf version and `lawOfTeeth` is hard-gated on
   * `isBeast(attacker)` — reusing it would have silently granted BEAST triggers on a Dwarf quest. Any future
   * tribe gets this for free as data.
   */
  tribeRallySlaughterExtra?: Tribe;
  /** The Old Hunt: >0 arms it — every Beast attack gives all your Beasts +N/+N THIS COMBAT (living Beasts + later
   *  Beast summons). Combat-only since 2026-09-28 (R-AURA-03): nothing carries back. */
  oldHuntStep?: number;
  /** Funeral Engine: every one of your Echoes (Deathrattles) triggers this many extra times (stacks with
   *  Sylus + The Bone Throne's leftmost trigger — all additive). */
  echoExtraAlways?: number;
  /** Grave Contract / Last Rites: the FIRST Echo you trigger each combat fires this many extra times (on top of
   *  `echoExtraAlways` + Sylus for that first Echo). Additive across both quests. */
  echoFirstEachCombat?: number;
  /** ANCIENTS (Tobin × Death): the side's first Echo each combat triggers this many more times, beside the rune's. */
  ancientFirstEcho?: { extra: number };
  /** ANCIENTS (Tobin × Bonds): every body on this side counts as every type, summoned ones included. */
  ancientAllTypes?: boolean;
  /** The Bone Throne: >0 arms it — every this-many friendly deaths in combat, trigger your leftmost Echo. */
  boneThroneStep?: number;
  /** Assembly Line: >0 arms it — every this-many friendly deaths in combat, add a Money Bot to your hand
   *  (Avenge N). Player-only (`grantToHand` no-ops for a served enemy). */
  assemblyLineStep?: number;
  /** Infinite Assembly: every Rally (on-attack) trigger fires this many extra times (stacks with Law of Teeth +
   *  Rallying Offensive + Spark Permit — all additive). */
  rallyExtraAlways?: number;
  /** Spark Permit / Overclocked Core: the FIRST Rally you trigger each combat fires this many extra times (on
   *  top of `rallyExtraAlways` for that first Rally). Additive across both quests. */
  rallyFirstEachCombat?: number;
  /** Shared Circuit: >0 arms it — at Start of Combat, give this many friendly Mechs a Divine Shield (Ward). */
  sharedCircuitWard?: number;
  /** Deep Hunger: at Start of Combat your leftmost Demon gains "Slaughter: add 3 Fodder to your next shop". */
  deepHunger?: boolean;
  /** Contract Rewrite: at Start of Combat your rightmost Demon gains "Echo: summon 2 Imps with Ward". */
  contractRewrite?: boolean;
  /** Pit Without End: >0 arms it — the friendly death that empties your board summons this many Imps (once). */
  pitWithoutEndImps?: number;
  /** Rulebreaker's Crown: at Start of Combat your leftmost minion gains +Attack equal to its Attack (doubles it). */
  doubleLeftmostAttack?: boolean;
  /** Atrius's Possession (hero): at Start of Combat the leftmost living minion gains the rightmost's Attack, and
   *  the rightmost gains the leftmost's Health (simultaneous — both read pre-buff values; 1-minion boards no-op).
   *  Rides the quest-mods channel so a served Atrius board replays it. */
  possession?: boolean;
  /** Author's Hand: your FIRST Slaughter (on-kill) each combat fires this many extra times (additive with Law of
   *  Teeth). */
  slaughterFirstEachCombat?: number;
  /** Feeding Line (Beast capstone): whenever a Beast Slaughters (fells an enemy by attacking), your NEXT living
   *  Beast (in board order, after the killer) immediately takes an out-of-turn attack. Can chain (a granted
   *  attack that slaughters grants another), bounded by the immediate-attack guard. */
  feedingLine?: boolean;
  /** Umbral Energy (Dragon greater): at Start of Combat, give your Dragons +2/+2 for every spell cast this game
   *  (read from the run's `spellsCast`). */
  umbralEnergy?: boolean;
  /** Cratering Missive (Undead capstone): your Cratering Hulks' overflow Engrave buffs ALL your minions, not just
   *  your Undead — the sim reads this to drop the tribe filter on `onSummonOverflowBuffTribe`. */
  crateringMissive?: boolean;
  /** Passing Spears (Undead capstone): your Spear Wardens gain "Echo: when this dies, give its stats to a friendly
   *  minion" — the sim watches Spear Warden deaths and transfers their stats to your strongest other minion. */
  passingSpears?: boolean;
  /** Empty Graves (Undead capstone): the FIRST friendly death each combat summons a 1/1 Gravebody (which copies
   *  your leftmost Echo on summon). Once per fight. */
  emptyGraves?: boolean;
  /** Rune of Warding: at Start of Combat, give your leftmost living minion a Ward (Divine Shield). */
  runeWarding?: boolean;
  /** Rune of Fury: every Avenge you trigger fires one extra time (its effect runs twice). */
  runeFury?: boolean;
  /** The Sealed Vault: the first Avenge each combat re-fires (once per side per fight). */
  avengeFirstDouble?: boolean;
  /** Rune of the Vanguard: Start of Combat, give your 3 left-most minions Critical Strike and Ward. */
  runeVanguard?: boolean;
  /** Rune of Finality: how many WARDED Imps your last minion's death summons. */
  runeFinality?: number;
  /** Rune of the Hatchery: Echo summons enter with +attack/+health and Taunt. */
  runeHatchery?: { attack: number; health: number };
  /** Rune of Last Call: Avenge (3) — a random Dwarven Ale to hand. */
  runeLastCall?: boolean;
  /** Rune of the Cinder Ledger: Avenge (3) — improve your Imps by +6/+6 wherever they are. */
  runeCinderLedger?: number;
  /** Rune of the Procession: Avenge (4) — double your right-most minion's stats. */
  runeProcession?: boolean;
  /** How many COPIES of each rune-granted combat flag the run holds (Rune of Duplication). 1 = the normal
   *  single copy and is what an absent entry means, so every existing consumer reads correctly untouched.
   *  Only the DISPATCHERS consult it — a duplicated boolean rune fires its effect twice rather than setting
   *  the same `true` twice, which is why Duplication used to be a no-op on 23 combat-flag runes (owner
   *  report 2026-08-06: two Rune of the Procession, one trigger). Amount-carrying flags instead ACCUMULATE
   *  their amount (owner ruling: two Finality = 14 Imps), so they need no entry here. */
  flagCopies?: Record<string, number>;
  /** Rune of Gemstorm: Rubies played on each friendly Kobold at every second friendly death. */
  runeGemstorm?: number;
  /** Rune of Blood and Coin: Gold banked for next turn per 4 friendly deaths. */
  runeBloodAndCoin?: number;
  /** Rune of the Wild Hunt: Health granted board-wide per Beast attack, escalating by the same step. */
  runeWildHunt?: number;
  /** Rune of Living Treasure: your Gemheart Golems enter with Rise. */
  runeLivingTreasure?: boolean;
  /** Rune of the Remains: Shop buff per 5 friendly minions summoned in combat. */
  runeRemains?: number;
  /** Rune of Reinvestment: the Shop buff per friendly minion summoned (owner 2026-09-23: +3/+4, × copies held),
   *  paid once when the fight settles; the badge pulses on each summon. */
  runeReinvestment?: { attack: number; health: number };
  /** Rune of the Hunting Bell: every 3 friendly deaths, fire your left-most Rally without an attack. */
  runeHuntingBell?: boolean;
  /** Rune of the Brood: how many times a free board slot summons a Warded, Taunting Imp this combat. */
  runeBrood?: number;
  /** Rune of Living Echoes: how many times a free board slot summons a Sunmane Herald that attacks now. */
  runeLivingEchoes?: number;
  /** Rune of the War Chorus: your first Rally each combat also triggers your left-most Shout. */
  runeWarChorus?: boolean;
  /** Rune of the Food Chain: the first minion summoned each combat gains your left-most Demon's stats. */
  runeFoodChain?: boolean;
  /** Rune of Attacking Gems: how many Rubies land on your whole board per friendly attack. */
  runeAttackingGems?: number;
  /** Rune of the Matriarch: Runebloom Matriarchs trigger twice — threaded so the COMBAT half of her
   *  per-spell proc doubles exactly like the shop half (owner audit 2026-08-02). */
  runeMatriarch?: boolean;
  /** Rune of the Mammoth: Menagerie Mammoths' grant is 1:1 symmetric (+3/+3 instead of +3 Attack). */
  runeMammoth?: boolean;
  /** Rune of the Vaultkeeper (owner 2026-10-10): a Vaultkeeper's gain-Attack pulse reaches ALL your other Dragons
   *  rather than the adjacent ones. The combat twin of `RunState.runeVaultkeeper`. */
  runeVaultkeeper?: boolean;
  /** Rune of the Warpath: after your LEFT-most minion attacks, your RIGHT-most attacks too. */
  runeWarpath?: boolean;
  /** Bane's Existence (quest): the Demon-widen amounts. Carried into combat since the 2026-08-04 owner
   *  ruling — the widen fires on combat-triggered Battlecries too. */
  baneDemonWiden?: { attack: number; health: number };
  /** Rune of Overflow: stats granted to your whole board, permanently, per summon that does not fit. */
  runeOverflow?: number;
  /** Rune of Counterpoint: a friendly death makes your left-most living minion attack immediately. */
  runeCounterpoint?: boolean;
  // ── 2026-08-20 rune batch ──
  /** Rune of the Returning Pack: every N Beasts summoned this combat hands over a random Beast. The number
   *  IS the threshold, so a duplicate rune can't express "more" and the flag stays a plain count. */
  runeReturningPack?: number;
  /** Rune of Grave Refreshment: every N friendly Echoes triggered this combat banks a free Shop refresh. */
  runeGraveRefreshment?: number;
  /** Rune of Shifting Facets: Avenge (3) improves the side's Rubies on ONE axis. Which axis alternates every
   *  turn, so the value carried in is the axis in force for THIS fight — not a boolean. */
  runeShiftingFacets?: 'attack' | 'health';
  /** Rune of the Deepening Vein: Avenge (3) improves Rubies +1/+1 and plays a Ruby on every friendly Kobold. */
  runeDeepeningVein?: boolean;
  // ── Set 3 batch 2 (2026-09-16), tranche C ──
  /** Rune of the Final Gate: the first time each combat this side's board becomes EMPTY, summon three random
   *  Undead (printed bodies) that died this combat. Once per fight. */
  runeFinalGate?: boolean;
  /** Rune of Dreamed Graves: the first minion summoned FROM THE HAND each combat (a Spirit hand-summon, Rope
   *  Wrangler's Echo) gains Rebirth. Once per fight. */
  runeDreamedGraves?: boolean;
  // ── Set 3 batch 2 (2026-09-16), tranche D ──
  /** Rune of the Open Hand: whenever a minion is summoned FROM THE HAND (the same `pendingHandSummon` moment
   *  Dreamed Graves reads), another random friendly minion gains its current Attack/Health. Every hand-summon,
   *  one grant per copy held. */
  runeOpenHand?: boolean;
  /** Rune of the Waking Reserve: Start of Combat — summon a COPY of the highest-stat (Attack + Health) minion in
   *  hand when the board has room. The hand card is NOT marked as summoned. One copy per rune copy held. */
  runeWakingReserve?: boolean;
  // ── Set 3 new-concept runes, Spirits (owner review board 2026-11-23): the two with a combat half ──
  /** Kindred Rally: a minion summoned FROM THE HAND (the `pendingHandSummon` moment) fires the left-most Rally, a free
   *  Rally, once per copy held. */
  runeKindredRally?: boolean;
  /** Deep Slumber: a minion in your hand gains double stats from every source (each `buffHand` gain is paid once more
   *  per copy held). */
  runeDeepSlumber?: boolean;
  // ── Set 3 rune batch 3 (owner 2026-09-25) ──
  /** Rune of Echoing Kobolds: every Kobold SUMMONED this fight is grafted "Echo: get a Ruby" (bodies that started
   *  the fight carry the Shop graft already, via `grantedEffects`). One Ruby per copy held. */
  runeEchoingKobolds?: boolean;
  /** Rune of Rubywire: every Shop-pool spell this side casts (`spellResolved`) casts a Ruby on 2 random friendly
   *  Kobolds, once per copy held. */
  runeRubywire?: boolean;
  /** Rune of Combatative Rubies: every 3rd friendly attack casts a PERMANENT Ruby on 2 random friendly Kobolds. */
  runeCombatativeRubies?: boolean;
  /** …and the meter's carried progress (0-2) coming into this fight. Settle advances it by the fight's attacks. */
  runeCombatativeTick?: number;
  /** Rune of Body Counting: every 8th friendly death gets a random Undead (to hand, after combat). */
  runeBodyCounting?: boolean;
  /** …and the meter's carried progress (0-7) coming into this fight. Settle advances it by the fight's deaths. */
  runeBodyCountTick?: number;
  /** Rune of Aggressive Golems: every Gemheart Golem SUMMONED this fight is grafted the Rally (board bodies carry it). */
  runeAggressiveGolems?: boolean;
  /** Rune of Ruptured Rubies: every Ruby played in combat bounces twice (per copy held) after it lands. */
  runeRupturedRubies?: boolean;
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 1: Undead. Copies ride `flagCopies`. ──
  /** Rune of the Wake: every friendly Undead Echo TRIGGER (the `asEcho` chokepoint) raises the Undead Aura +1 Attack. */
  runeWake?: boolean;
  /** Rune of the Second Wind: every friendly Rise gives the risen body +2/+2, permanently (carried back). */
  runeSecondWind?: boolean;
  /** Rune of the Soul Toll: Avenge (4) raises the Undead Aura +1 Attack (a `runeAvenge`, so Fury doubles it). */
  runeSoulToll?: boolean;
  /** Rune of the Soul Furnace: the Undead Aura also gives Health = ceil(Aura Attack / 2) per copy. The fight is
   *  seeded with the term already inside `undeadHp`; a mid-fight Aura Attack rise re-derives it live. */
  runeSoulFurnace?: boolean;
  /** Rune of the Restless: every friendly Rise triggers the risen body's Echo (the shared forced-Echo path). */
  runeRestless?: boolean;
  // ── Set 3 new-concept runes, Undead (owner review 2026-11-23). Copies ride `flagCopies`; numbers in SET3_UNDEAD_RUNES. ──
  /** Grave Tithe: the 3rd friendly Rise of the fight banks 2 Gold next turn (`grantBonusGold`), once per combat. */
  runeGraveTithe?: boolean;
  /** Dead Weight: every friendly Overflow raises the Undead Aura +2 Attack (the Lantern channel, carried back). */
  runeDeadWeight?: boolean;
  /** Rank and File: every friendly Footman and Spear Warden summoned this fight has Taunt. */
  runeRankAndFile?: boolean;
  /** Bone Pile: Start of Combat, summon a Skeleton for every 2 living friendly Undead. */
  runeBonePile?: boolean;
  /** Second Burial: a friendly body that already Rose this fight dies -> summon a Skeleton with its Attack. */
  runeSecondBurial?: boolean;
  /** Night Watch: Start of Combat, summon a Spear Warden that gets double its death-count bonus. */
  runeNightWatch?: boolean;
  /** Requiem: every Undead Aura rise gives the living friendly Undead +1/+1 permanently, `requiemLeft` more times
   *  this turn (the Shop's uses already spent; the cap is SET3_UNDEAD_RUNES.requiemPerTurn). */
  runeRequiem?: boolean;
  requiemLeft?: number;
  /** Undying Legion: Avenge (5), get a random Undead minion and summon a copy of it from hand (the Spirit path). */
  runeUndyingLegion?: boolean;
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 2: Celestial ──
  /** Rune of the Heralding Star: a friendly Celestial's Shout fire banks +3/+3 for your Starform (`starformGain`). */
  runeHeraldingStar?: boolean;
  /** Rune of Stellar Echoes: every Celestial SUMMONED this fight is grafted "Echo: give your Starform +2/+2". */
  runeStellarEchoes?: boolean;
  /** Rune of the Starsong: a friendly Celestial's Shout fire gives your living Celestials +2/+2 (for the fight). */
  runeStarsong?: boolean;
  /** Rune of the Guiding Star: a friendly Celestial Echo trigger casts a Star Crash on a random living friendly Celestial. */
  runeGuidingStar?: boolean;
  /** Rune of the Meteor Storm: every Star Crash cast this side makes casts once more (per copy) on a different
   *  random living friendly Celestial; the extra cast never repeats itself. */
  runeMeteorStorm?: boolean;
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 3: Spirit + Dwarf ──
  /** Rune of Call and Answer: a friendly Spirit's Shout fire or Rally gives the left-most hand minion +2/+2 (R-HAND-02). */
  runeCallAndAnswer?: boolean;
  /** Rune of the Anvil: an Attack gain on a friendly Dwarf also gives that much Health (a Health gain never re-fires). */
  runeAnvil?: boolean;
  /** Sharpened (Cascades, 2026-11-29): an Attack gain on a friendly Dwarf also gives it +2 Health per copy (the
   *  Health it gives never re-fires it). */
  runeSharpened?: boolean;
  /** Rune of the Satchel: every card reaching this side's hand gives its living Dwarves +1/+1 (for the fight). */
  runeSatchel?: boolean;
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 4: hybrids ──
  /** Rune of the Gem Crypt: a risen body comes back with the Ruby stats it had (Shop Rubies + this fight's). */
  runeGemCrypt?: boolean;
  /** Rune of the Pallbearer: a friendly Undead death gives the left-most hand minion +2/+2 (R-HAND-02). */
  runePallbearer?: boolean;
  /** Rune of the Star Tap: a Dwarven Ale cast banks +3/+3 for the Starform. */
  runeStarTap?: boolean;
  /** Rune of the Grim Toast: this side's NON-Undead Dwarves also get its Undead Aura (Attack + buy Attack, Health),
   *  at seeding and on every live Aura rise. */
  runeGrimToast?: boolean;
  /** Rune of the Gem Star: the first 4 Rubies cast each turn also give the Starform their stats. */
  runeGemStar?: boolean;
  /** Rune of the Gem Star: how many more Rubies may still feed the Starform this turn (4 minus the Shop's). */
  gemStarLeft?: number;
  /** Rune of the Keepsake Gem: every Ruby cast also lands its stats on the left-most hand minion (a hand buff). */
  runeKeepsakeGem?: boolean;
  // ── Set 3 new hybrid runes (owner review board 2026-11-23). Copies ride `flagCopies`. ──
  /** Rune of Gem Whispers: every Whisper this side casts on a living friendly minion also casts a plain Ruby on it (per copy). */
  runeGemWhispers?: boolean;
  /** Rune of Brewed Whispers: every Dwarven Ale this side casts gets a random (tier-gated) Whisper to hand (per copy). */
  runeBrewedWhispers?: boolean;
  /** Rune of the Haunted Hand: a hand minion gaining stats raises this side's Undead Aura +1 Attack (per copy). */
  runeHauntedHand?: boolean;
  /** Rune of the Haunted Hand: how many more hand gains may still pay this turn (5 minus the Shop's). */
  hauntedHandLeft?: number;
  // ── tranche 5 ──
  /** Rune of the Heavy Hand: this side's damage counts double toward Pummel (one extra share per copy). */
  runeHeavyHand?: boolean;
  /** Rune of Unity: while this side controls every active minion type (naturally), its minions count as every type. */
  runeUnity?: boolean;
  /** Rune of the Sunpony (owner 2026-10-07): a friendly Beast attacking gives all your Beasts +1 Attack (per copy) and
   *  Sunmane Herald's spreading Rally, through Sunmane's own body. */
  runeSunpony?: boolean;
  // ── Set 3 Dragon runes, Basic (owner 2026-10-21). Copies ride `flagCopies`. ──
  /** Rune of Spell-Fed Scales: every Shop-pool spell this side casts gives a random living friendly Dragon +6/+7 per copy. */
  runeSpellFedScales?: boolean;
  /** Rune of Borrowed Flame: the per-copy value a Whisper cast on a Dragon gives right now (1 = unimproved). Each trigger grows
   *  it by `improveRepsFor`; the growth is carried back (`ShoutCarry.borrowedFlameGain`). */
  runeBorrowedFlame?: number;
  /** Rune of Spell Tempering: on, and the carried Whisper-cast meter (0-3) coming into this fight. */
  runeSpellTempering?: boolean;
  runeSpellTemperingTick?: number;
  /** Rune of Deep Breaths: the first 2 friendly Dragon swings each fight cast Growth (per copy). */
  runeDeepBreaths?: boolean;
  /** Rune of Defiant Wings: Start of Combat, 2 random friendly Dragons +3/+6 and Ward (per copy). */
  runeDefiantWings?: boolean;
  /** Rune of the Final Utterance: Avenge (4), a random Whisper and a random Shop Spell to hand. */
  runeFinalUtterance?: boolean;
  /** Rune of Ember Inheritance: the first friendly Dragon WITH an Echo to die each fight gives its Attack to the left-most
   *  living friendly Dragon (per copy). */
  runeEmberInheritance?: boolean;
  // ── Set 3 Dragon runes, Epic A (owner 2026-10-21) ──
  /** Rune of the War Council: Start of Combat, cast Runebind on 3 random friendly Dragons (per copy). */
  runeWarCouncil?: boolean;
  /** Rune of the Growing Inferno: every friendly Dragon attack casts Growth (per copy), the rune as caster. */
  runeGrowingInferno?: boolean;
  /** Rune of the Runebound Brood: a Drake Pup this side summons casts Runebind on itself (per copy). */
  runeRuneboundBrood?: boolean;
  /** Rune of Unbroken Scales: the first 2 times a friendly Dragon loses Ward each combat (side-wide), it gains
   *  +10/+10 (per copy) and Ward. */
  runeUnbrokenScales?: boolean;
  /** Rune of Runic Transposition: a Whisper cast on a friendly Dragon also gives it Attack equal to the Health it gives. */
  runeRunicTransposition?: boolean;
  // ── Set 3 Kobold runes (owner 2026-10-22) ──
  /** Goleming: Avenge (5), summon a Gemheart Golem and cast 6 Rubies on it (per copy). */
  runeGoleming?: boolean;
  /** Red Start: Start of Combat, cast a PERMANENT Ruby on each friendly Kobold (per copy). */
  runeRedStart?: boolean;
  /** Rosey's Garden: every Ruby cast gives a random friendly minion +4/+5 PERMANENTLY (per Ruby, per copy). */
  runeRoseysGarden?: boolean;
  /** Rune of Falling Embers' Star Crash bonus (the run's `starCrashBonus`), so a combat Star Crash pays it too. */
  starCrashBonus?: { attack: number; health: number };
  /** Rune of the War Drum's UNSPENT shop charge (owner ruling 2026-08-26: "1/1 use, resets at start of turn —
   *  if it is not used in shop, the first shout triggered in combat should work"). Present ONLY when the
   *  per-turn charge went unspent; the FIRST Shout triggered in combat on this side fires this many extra
   *  times. Consumed once per combat (its own latch, so it stacks with `shoutDoubleCharges` — mirroring the
   *  recruit fold's stacking in `shoutFireCount`). */
  warDrumExtra?: number;
  /** Warm Embers' legacy `shoutDouble` charges still unspent at combat (same 2026-08-26 ruling, extended):
   *  each of the next N Shouts triggered in combat fires twice (one extra fire per charge). */
  shoutDoubleCharges?: number;
  /** Demand an Encore's turn-scoped Shout extras (R-TURN-01, owner ruling 2026-08-27: "'This turn'
   *  terminology runs from shop through that turn's combat"). Unlike the charge channels above this is a
   *  turn-long BUFF, exactly as in the shop counter: EVERY Shout triggered in combat fires this many extra
   *  times, nothing is consumed. */
  encoreExtra?: number;
  /** The STANDING permanent Shout extras (`RunState.shoutExtraAlways`: Rune of the Choir, Blasting Voices,
   *  Hoardwake, Orivax's Chorus, Resonant Path). "Your Shouts trigger an additional time" is cross-phase
   *  (R-SHOUT-TRIGGER-01, owner report 2026-10-03): EVERY Shout triggered in combat fires this many extra times,
   *  nothing is consumed — the permanent sibling of `encoreExtra`. */
  shoutExtraAlways?: number;
  /** Warm Embers / Opening Act (`RunState.shoutFirstDoubleEachRound`): the FIRST Shout triggered in this fight fires
   *  this many extra times. Its own per-phase charge (R-SHOUT-01), consumed in `shoutCarryExtras` (R-SHOUT-TRIGGER-01). */
  warmEmbersFirst?: number;
  /** Twin Sun Oath (`RunState.shoutEdgeBuff`): every Shout fire in combat buffs this side's left- and right-most
   *  minion (R-SHOUT-TRIGGER-01, cross-phase). */
  shoutEdgeBuff?: { attack: number; health: number };
  /** Rune of the Drake Skull (`RunState.shoutEdgeTribeBuff`): every Shout fire in combat buffs the left- and
   *  right-most minion of `tribe` (R-SHOUT-TRIGGER-01, cross-phase). */
  shoutEdgeTribeBuff?: { tribe: Tribe; attack: number; health: number };
  /** Rune of Lasting Cadence: at Start of Combat, EVERY rally-capable friendly fires its Rally once (the
   *  board-wide sibling of `runeRallying`, which fires only the left-most). */
  /** Candlelight Toll: a friendly Kobold dying grants a Ruby to hand (carried back like any hand grant). */
  candlelightToll?: boolean;
  /** Heart of the Mountain: Gemheart Golems attack immediately when summoned. */
  gemheartCharge?: boolean;
  /** The Burning Legion: how many times an attacking Imp may summon a copy of itself this combat. */
  burningLegionUses?: number;
  /** Rune of Rallying: at Start of Combat, trigger each of your minions' Rally (on-attack) effects once. */
  runeRallying?: boolean;
  /** Rune of Forthcoming (2026-07-31 rework): Start of Combat — the left-most minion gains Ward and attacks
   *  immediately. (Was a turn-priority flag read by the reducer, not a combat mod.) */
  runeForthcoming?: boolean;
  /** Rune of the Spellstone is held. Combat counts NO Ruby as a Shop spell (R-SPELLSTONE-01, owner 2026-12-01: only a
   *  Ruby the player casts from hand counts, and combat has none; it did count them from 2026-07-31 until then). The
   *  flag still travels on a board's mods: a served snapshot captured before 2026-10-17 recomputes its Ruby strength
   *  from it (`snapshotRubyPower`, R-SNAPSHOT-RUBY-01). */
  runeSpellstone?: boolean;
  /** Rune of Full Measure: Baby Gastrid's Shout also grants Attack, 1:1 with the Health — read by its combat
   *  half too, so a Shout re-fired mid-fight pays the same +N/+N (R-REALTIME-03). */
  runeFullMeasure?: boolean;
  /** Decoy Sigil (next-combat spell): summon this many 1/1 Training Dummies (Taunt + Ward), one at a time,
   *  far right, whenever the board first has room — the Rune-of-the-Brood slot-filler machinery. */
  decoySigils?: number;
  /** Weaken (next-combat spell): at Start of Combat, set this many random living enemies to 1 Health. */
  weakenTargets?: number;
  /** Overflowing Crypt (next-combat spell, Set 3 2026-10-23): at Start of Combat, summon this many Skeletons
   *  (`u3_skeleton`) for this side. Real summons: the board cap applies and a body that does not fit Overflows. */
  bankedSkeletons?: number;
  /** Rune of Rising Graves: at Start of Combat, give two friendly Undead Rise (Reborn). */
  runeRisingGraves?: boolean;
  /** Rune of the Broodpit: every 5 friendly deaths (`BROODPIT_AVENGE`), summon 2 Imps with Taunt. */
  runeBroodpit?: boolean;
  /** Rune of the Spearline: every 4 friendly deaths, summon a Spear Warden that attacks immediately. */
  runeSpearline?: boolean;
  /** Rune of Appraisal: every 4 friendly deaths, improve your spells +1/+1 (carried back as spell power). */
  runeAppraisal?: boolean;
  /** Rune of Soul Taxes: every 4 friendly deaths, gain +1 max Gold (carried back). */
  runeSoulTaxes?: boolean;
  /** Rune of First Claws: at Start of Combat, your leftmost + rightmost Beasts attack immediately. */
  runeFirstClaws?: boolean;
  /** Rune of Packcraft (owner rework 2026-09-23): every body summoned in combat gains the CURRENT level, then the
   *  level grows by the printed step (+2/+1) permanently — the grown level carries back (`packcraftLevel`). */
  runePackcraft?: boolean;
  /** Rune of Packcraft — the current per-summon grant (starts +2/+1, grows by +2/+1 per summon, run-persisted).
   *  Absent = the base step. */
  packcraftLevel?: { attack: number; health: number };
  /** Rune of Inheritance: when your leftmost minion dies, your rightmost living minion gains its stats. */
  runeInheritance?: boolean;
  /** Rune of Salvage: whenever a friendly Mech loses its Ward, a random Attachment lands in your hand next shop. */
  runeSalvage?: boolean;
  /** Rune of Twilight: your Start-of-Combat effects trigger an additional time each fight. */
  runeTwilight?: boolean;
  /** Rune of the Warden: at Start of Combat, if your board has room, summon a Spear Warden. */
  runeWarden?: boolean;
  /** Rune of Rebirth (owner 2026-09-16): Start of Combat — a random friendly minion gains REBIRTH (`RB`). */
  runeRebirth?: boolean;
  /** Rune of Aftershocks: minions summoned by your Echoes (Deathrattles) gain +4/+4. */
  runeAftershocks?: boolean;
  runeEngraving?: boolean;
  runeUnderdog?: boolean;
  runeGemGolem?: boolean;
  /** Rune of the Chef: an attacking Chef Gary Toast buffs a random Dwarf by its banked `chefGrantedLast`. */
  runeChef?: boolean;
  /** Rune of Carrion Coin: Avenge (N) grants a random Shop spell. */
  runeCarrionCoin?: number;
  /** Rune of the Five Banners: Start of Combat, one friendly of each type gains +6/+6. */
  runeFiveBanners?: boolean;
  /** Solid Ground (spell): the first N minions you summon next combat gain +4/+4. Counts DOWN as they land. */
  solidGroundLeft?: number;
  /** Solid Ground: the per-summon grant (so the number lives with the spell, not the engine). */
  solidGroundStat?: number;
  /** Containment Rune (spell): set the FIRST enemy minion summoned next combat to 1/1. */
  containFirstEnemySummon?: boolean;
  /** Stolen Initiative (spell): after the enemy's FIRST attack, your right-most minion attacks immediately. */
  stolenInitiative?: boolean;
  // ── NEXT-COMBAT SPELL BANKS, PER SIDE (owner rulings 2026-10-07: "these should carry over", "rallying offensive
  //    and marked target should work for opponents"). Each was a player-only channel (a `CombatConfig` flag or a
  //    reducer pre-bake into the player's board, spent before the snapshot was captured), so a served board lost
  //    it. They now ride the side's mods like Weaken, so `snapshotBoard` captures them and `simulate` applies
  //    them for WHICHEVER side holds them (`applyBankedOpeners`). All optional: an older snapshot has none.
  /** Rallying Offensive: this side's Rally effects trigger an extra time this fight. */
  rallyDouble?: boolean;
  /** Marked Target: this side's FOE enters with Taunt on its right-most minion (a Start of Combat step). */
  markFoeRightmostTaunt?: boolean;
  /** Fleeting Vigor: this side's starting minions gain +attack/+health at Start of Combat (×Twilight). */
  fleetingVigor?: { attack: number; health: number };
  /** Field Maneuvers / Last Stand / Executioner's Edge: a keyword stamped onto the starting minion at board
   *  `index` for this fight only (an index, not a uid: a snapshot carries no uids; both the player's combat
   *  board and `snapshotBoard` map the run board in order). `spellId` names the granting spell for the beat. */
  bankedKeywords?: { index: number; keyword: Keyword; critChance?: number; spellId?: string }[];
  /** Open the Gates: this many Imps join this side's starting board (room permitting, ×Twilight). */
  bankedImps?: number;
  /** Pre-emptive Assault: PLAYER ONLY (owner 2026-10-07: "pre-emptive assault is a player only carry. dont let
   *  enemies cast this"; R-PREEMPTIVE-PLAYER-01). Present only on the player's own mods, for its Start of Combat
   *  cast beat; the effect itself is `CombatConfig.playerAttacksFirst`. Never captured on a snapshot (`snapshotBoard`
   *  omits it, `sideFromSnapshot` drops it), and an enemy side never announces or applies it. */
  attackFirstNext?: boolean;
  /** Emissary Vale (United Front): Start of Combat, one friendly of each type gains +N/+N (N = the hero's
   *  Tavern Tier when the fight began). Same "one banner per body" rule as Five Banners, just tier-scaled. */
  unitedFront?: number;
  /** Rune of the Centerline: SoC — mismatched end types give the middle minion Ward + Critical Strike. */
  runeCenterline?: boolean;
  /** Rune of the Second Litter: the first Beast summoned each combat summons another copy. */
  runeSecondLitter?: boolean;
  /** Rune of Emberline: the first friendly Imp to die hands its stats to the next Imp summoned. */
  runeEmberline?: boolean;
  /** Rune of Ashen Payroll: Imps-summoned threshold (3) for its once-per-combat Gold payout. Read at settle. */
  runeAshenPayroll?: number;
  /** Rune of Backbeat: the first Echo triggered each combat also fires your left-most Rally. */
  runeBackbeat?: boolean;
  /** Rune of the Spare Chair: on a board of exactly 6, the first minion summoned gets Ward + attacks now. */
  runeSpareChair?: boolean;
  /** Rune of Ancestral Roar: a dying Dragon with a Shout fires that Shout as an Echo. */
  runeAncestralRoar?: boolean;
  /** Rune of Ruby Shrapnel: a dying Ruby-buffed body splits its Ruby stats among the survivors. */
  runeRubyShrapnel?: boolean;
  /** Rune of Shared Scripture: the warband's first combat Shop-spell cast fires the left-most Shout + Rally. */
  runeSharedScripture?: boolean;
  /** Rune of the Broodmaster: a Broodwright's Imp buff also lands on itself (combat half). */
  runeBroodmaster?: boolean;
  /** Rune of Moonhowl: a dying Mage-Pup casts its taught spell (Echo). */
  runeMoonhowl?: boolean;
  /** Rune of the Flooded Vault: Water Dragon's Avenge also casts the left-most hand spell, unconsumed. */
  runeFloodedVault?: boolean;
  /** Rune of Battle Refraction: Prismcasters repeat Rubies played during combat too. */
  runeBattleRefraction?: boolean;
  /** Rune of the Wrangler: Imps summoned by your Imp Wranglers have Ward + Taunt. */
  runeWrangler?: boolean;
  /** Rune of the Living Geode: Gemheart Golems summoned by your Geode Guardians have Ward. */
  runeLivingGeode?: boolean;
  /** Rune of Dawnclaw: your Dawnclaws also trigger their Echo at Start of Combat. */
  runeDawnclaw?: boolean;
  /** Rune of Sylus: your Sylus double their own Health at Start of Combat. */
  runeSylus?: boolean;
  /** Rune of the Groveweaver: a Groveweaver's summon grant also lands on itself, in combat as well as shop. */
  runeGroveweaver?: boolean;
  /** Rune of Enchantment (combat half): a combat cast gives your minions +4/+6. Carries the COPY COUNT since
   *  the 2026-08-27 duplicate rulings (a duplicate doubles the grant); `true` in older snapshots reads as 1. */
  runeEnchantment?: number | boolean;
  /** Rune of Dragonscale: how many Dragon attacks still earn Ward this combat (the printed 3). */
  runeDragonscale?: number;
  runeTemperedTime?: boolean;
  runeSavagery?: boolean;
  /** Rune of the Jungle: a Beast summoned in combat doubles its Health (the Health sibling of Savagery). */
  runeJungle?: boolean;
  /** Rune of the Burrow: the first friendly Beast with an Echo that dies each combat is resummoned without it. */
  runeBurrow?: boolean;
  /** Rune of Beastial Swarm: your Beasts gain +N/+N when a friendly Beast dies; Avenge(2) raises N. `N` (the
   *  current per-death amount, ≥2) rides in on `beastialSwarmLevel` and the improved value carries back. */
  runeBeastialSwarm?: boolean;
  /** Rune of Beastial Swarm — the current per-death buff amount (starts 2, +2 per Avenge(2), run-persisted). */
  beastialSwarmLevel?: number;
  /** Rune of the Zoo — your Beardsleys' summon buff scales with the running combat-summon count. */
  runeZoo?: boolean;
  // 2026-08-19 rune batch.
  runeRuins?: boolean;
  runeGolems?: boolean;
  runeEngravingGems?: boolean;
  runeHerdingHorn?: boolean;
  runeDeathtouchedApple?: boolean;
  /** Rune of the Stoked Menagerie: SoC — controlling every active type doubles 3 random minions. */
  runeStokedMenagerie?: boolean;
  /** Summoning Bulwark: how many of the minions summoned in combat still get Taunt (the spell banks 2). */
  summonTaunts?: number;
  /** Rune of the Crucible: how many left-most minions to sacrifice at Start of Combat (the printed 3). */
  runeCrucible?: number;
  runeHerald?: boolean;
  /** Rune of the Undertow: minions summoned by your Echoes (Deathrattles) attack immediately. */
  /** Rune of the Undertow — how many combat summons may take a Ward (4). `boolean` is accepted because a
   *  run saved before the cap stored a bare `true`; the combat half reads that as the default 4. */
  runeUndertow?: number | boolean;
  /** Rune of the Mirror March: at Start of Combat, if your board has room, summon a copy of your leftmost
   *  minion (current combat stats). */
  runeMirrorMarch?: boolean;
  /** Rune of the Trophy: the first friendly Slaughter each combat records the slaughtering minion — a plain
   *  copy is conjured to hand next shop (carried back via `playerSlaughterCopy`). */
  runeTrophy?: boolean;
  /** Rune of Mastery (Epic): +1 extra "Improve" step per copy held (read via `CombatContext.improveRepsFor`;
   *  the recruit engine mirrors it off `RunState.runeMastery`). Carries the COPY COUNT since the 2026-08-27
   *  duplicate rulings; `true` in older snapshots reads as 1 (= the classic double). */
  runeMastery?: number | boolean;
  /** Rune of the Conduit: "Your Rubies all bounce an additional time." Carries the COPY COUNT (repeat family,
   *  owner 2026-08-27 — the recruit half reads `runeStacksOf(state, 'rune_conduit')`); every Ruby CAST in combat on
   *  this side hops to one extra random other living friendly minion per copy (owner 2026-10-16: cross-phase). */
  runeConduit?: number;
  /** Rune of the Old Pack: the first Beast resummoned each combat returns with its full stats. */
  oldPack?: boolean;
  /** Rune of Held Strength (owner rework 2026-08-27): Start of Combat, this side's left and right-most
   *  minions gain `attack`/`health` — the stats of the left-most non-spell card the run held in hand when the
   *  combat was built. `copies` fires the grant once per rune copy held (default 1). */
  runeHeldStrength?: { attack: number; health: number; copies?: number };
  // ── Set 2 rune batch, Basic neutral (owner 2026-11-12). Per copy held (`flagCopies`). ──
  /** Shield Wall: Start of Combat, every living friendly Taunt minion +4/+6 (a combat buff). */
  runeShieldWall?: boolean;
  /** Shatterproof: every time a friendly minion loses Ward, it gains +5/+5 PERMANENTLY (`permaGain`). No cap. */
  runeShatterproof?: boolean;
  /** Warm-Up: a side-wide Pummel (180) over every friendly minion's landed damage; the first crossing each fight banks
   *  2 Gold for next turn. */
  runeWarmUp?: boolean;
  /** Warm-Up's LIFETIME side-wide tally going into this fight (the Pummel carry-over rule); it comes home as
   *  `ShoutCarry.warmUpDealt`. */
  runeWarmUpDealt?: number;
  /** Golden Handshake: every combat Gild (Auric Runemaster, Ancient of Time) gives this side's minions +2/+2. */
  runeGoldenHandshake?: boolean;
  // ── Set 2 rune batch, Basic tribal (owner review 2026-11-12). Copies ride `flagCopies`. ──
  /** Bloodscent: a Beast's kill (its Slaughter) gives it +4/+4 permanently (per copy). */
  runeBloodscent?: boolean;
  /** Last Howl: the first friendly Beast with an Echo to die each combat is resummoned at base stats (one per copy). */
  runeLastHowl?: boolean;
  /** Trophy Hunter: a Beast's kill banks 1 Gold for next turn (per copy), the first 3 kills each combat. */
  runeTrophyHunter?: boolean;
  /** Pitchforks: an Imp summoned in combat deals 3 damage to 2 different random enemies (per copy). */
  runePitchforks?: boolean;
  /** Imp Legion: Imps summoned in combat carry "Echo: deal 3 damage to the lowest-Health enemy" (once per copy). */
  runeImpLegion?: boolean;
  /** Flamekeeper: every Dragonflame cast gives the side's living Dragons +2/+2 permanently (per copy). */
  runeFlamekeeper?: boolean;
  /** Sequencing (Set 2 Epic Dragon rune, 2026-11-14): "When you cast 3 different spells, get a copy of the first one."
   *  Every combat cast (`spellResolved`) advances `runeSequence` through core's `advanceSequence`; a completed sequence
   *  sends a copy of its first spell to the hand at once (`toHand`, one per copy held). */
  runeSequencing?: boolean;
  /** Sequencing: the side's sequence going INTO the fight (the run's `runeSequence`, carried across phases). */
  runeSequence?: string[];
  /** Ruby Dust: a friendly minion with Rubies dying casts a permanent Ruby on a random friendly Kobold (per copy). */
  runeRubyDust?: boolean;
  /** Rough Cut: a Ruby cast on a Kobold also casts one on a random friendly non-Kobold (per copy). */
  runeRoughCut?: boolean;
  // ── Set 2 rune batch, Epic neutral (owner 2026-11-12) ──
  /** Double Bill: Start of Combat, trigger the left-most and right-most friendly Shouts (per copy). */
  runeDoubleBill?: boolean;
  /** Bulwark Line: Start of Combat, every friendly Taunt minion gains Ward. */
  runeBulwarkLine?: boolean;
  /** Bastion: the first friendly minion to lose Ward each combat (side-wide; one per copy held) gains Ward again. */
  runeBastion?: boolean;
  /** Mirror Sheen: when a friendly minion loses Ward, it deals damage equal to its Attack to a random enemy (per copy). */
  runeMirrorSheen?: boolean;
  // ── Set 2 rune batch, Epic tribal (owner 2026-11-12) ──
  /** Feral Return: Start of Combat, the left-most Beast gains Rise; a Beast that Rises gains +5/+5 (per copy). */
  runeFeralReturn?: boolean;
  /** Pack Tactics: a Beast chosen as an attack's target fires its own Rally (per copy). */
  runePackTactics?: boolean;
  /** Blood Frenzy: a Beast that kills an enemy minion by attacking fires the left-most Rally (per copy). */
  runeBloodFrenzy?: boolean;
  /** Hellfire: a friendly Demon's attack or death has THAT Demon deal 1 damage to every enemy minion (per copy); it is
   *  Demon damage (owner 2026-11-13). */
  runeHellfire?: boolean;
  /** Wildfire: an enemy minion killed by a friendly minion's hit deals its Attack to one random enemy minion (3 per
   *  combat per copy; owner rework 2026-11-13). Sourceless, so it cannot chain. */
  runeWildfire?: boolean;
  /** Gem Rain: Start of Combat, 2 PERMANENT Rubies on every living friendly minion (per copy). */
  runeGemRain?: boolean;
  /** Uninvited Guests (Set 2 Epic, owner 2026-11-23): this side's Party Crashers also cast their Avenge Rubies on its
   *  Beasts (a Kobold Beast counted once). Either side; rides a snapshot (`questMods`). */
  runeUninvitedGuests?: boolean;
  /** Griff's Nest (Cascades Epic Beast, owner 2026-11-29): a Griff in this side's hand can be summoned TWICE per combat
   *  (`handSummonOnTribeDeath`). Either side; rides a snapshot (`questMods`). */
  runeGriffsNest?: boolean;
  /** Set 2 runes, owner 2026-12-10 (each rides a snapshot's `questMods`, so either side has it). Earthquaking: this
   *  side's Earthbreakers trigger twice. Walk the Plank: its Gangplanks buff 3 Dwarves. Good Boy: its Kennelmasters
   *  also give Health. Sharpened Mugs: an Attack gain on its Dwarf also gives +3 Health per copy. Symphony: its
   *  Conductors trigger twice. */
  runeEarthquaking?: boolean;
  runeWalkThePlank?: boolean;
  runeGoodBoy?: boolean;
  runeSharpenedMugs?: boolean;
  runeSymphony?: boolean;
  /** Wizened Gems (Set 2 + 3 Basic, owner 2026-11-23): every 3 Shop spells this side casts improve its Rubies +1/+1 and get
   *  a Ruby, mid-fight too (`wizenedGemsCombat`). Either side; rides a snapshot (`questMods`). */
  /** SEASON 1 (set 6): the shipped flags this side holds under their Season 1 rule (core/src/season1Runes.ts). */
  season1Runes?: Readonly<Record<string, boolean>>;
  /** Season 1 Golden Handshake: how many times it has improved this game, going into the fight. */
  season1HandshakeImproves?: number;
  /** Aggressive (Season 1): an attacking friendly Beast takes 1 damage and gains +3/+3, twice. */
  runeAggressive?: boolean;
  /** Horned Up (Season 1): a friendly Beast's attack gives all friendly and summoned Beasts +3 Attack this fight. */
  runeHornedUp?: boolean;
  /** Armored Hide (Season 1): a friendly Beast that takes damage gains +2/+2 this fight. */
  runeArmoredHide?: boolean;
  /** Fated (Season 1): a Shop spell cast gives a random friendly minion of each type +2/+3 this fight. */
  runeFated?: boolean;
  runeWizenedGems?: boolean;
  /** Wizened Gems: the running count (0-2) going INTO the fight (the run's `runeWizenedGemsTick`). */
  runeWizenedGemsTick?: number;
}
/** Immutable quest definition (data, never mutated). Offered in the quest shop on waves 4/8/12, "bought" for
 *  0 Gold; its objective ticks during play and, when met, applies its reward. `tribe: 'neutral'` is the
 *  build-agnostic slot offered every quest-turn. Objective/reward display text is DERIVED from this data. */
export interface QuestDef {
  id: string;
  name: string;
  tribe: Tribe; // 'neutral' = the always-offered, build-agnostic slot
  tier: QuestTier;
  objective: QuestObjective;
  /**
   * Which card SETS may offer this quest. Absent = every set. Mirrors `RuneDef.sets`, and for the same reason:
   * the set-1 and set-2 quest lists are DIFFERENT (owner 2026-07-29), and a quest whose objective names another
   * set's mechanics — Fodder, Attachments, Rubies, Ales — can never be completed in this run.
   */
  sets?: readonly ('set1' | 'set2' | 'set3' | 'set4' | 'set5' | 'set6' | 'set7' | 'set8' | 'set9')[];
  reward: QuestReward;
  /** Which quest turn this quest is offered on (owner's two-bucket table). Absent = derived from `tier`
   *  (Capstone → turn 11, else → turn 5); set explicitly only when a quest's bucket differs from that default
   *  (e.g. a Greater quest promoted into the turn-11 bucket). `questBucketFor` in @game/sim reads it. */
  wave?: 5 | 11;
  /** Undead (Ossuary Rite): a repeatable quest re-arms on completion (progress resets, reward can fire again)
   *  instead of staying done. */
  repeatable?: boolean;
  /**
   * HERO QUEST (Fi / Coran, 2026-08-21). Set = this quest belongs to that hero's own turn-1 Discover and is
   * NEVER drawn by the universal turn-5/11 offer (`generateQuestOffer` filters it out both ways). Hero quests
   * all share the `journey` objective and differ only in their count and reward.
   */
  heroQuest?: string;
  /**
   * Mutually-exclusive family. Opening Act (Fi) and Resonant Path (Coran) are each authored as THREE quests —
   * a Shout, an Echo and a Rally variant — and the owner's rule is that a player is never offered more than
   * one of a family at a time. The offer generator picks at most one quest per `variantGroup`.
   */
  variantGroup?: string;
}

/** Immutable Rune definition (data). Runes are sold at a Runeforge — every hero visits a Basic forge on turn 6
 *  and an Epic forge on turn 9, and heroes / runes / quests book more. Each visit offers 4 runes; you buy ONE
 *  for its `cost` in Gold, and its `reward` applies for the rest of the run (no objective, it just takes
 *  effect). Reuses the quest `QuestReward` application engine. */
export interface RuneDef {
  id: string;
  name: string;
  /** Gold to buy it in the Runeforge. */
  cost: number;
  /** Effect text (markdown) shown on the rune card + its run-buff badge. */
  text: string;
  reward: QuestReward;
  /** Part of the Epic Runeforge set (higher-power, quest-reached). Drives the forge's Epic styling/label. */
  epic?: boolean;
  /** Only offer this rune to heroes whose power gets value from a double trigger (the sim's DOUBLEABLE_POWERS
   *  set). Rune of Empowerment uses this so it never appears for a targeted/passive-power hero. */
  requiresDoublePower?: boolean;
  /** Card ids the forge's hover preview shows IN ADDITION to the reward's own grants — for a rune whose TEXT
   *  names a card its reward doesn't grant (Rune of Banking names Money Bot; Living Echoes names Sunmane
   *  Herald). Owner rule 2026-08-01: any rune that references a card shows that card on hover. Pinned by the
   *  runePreview audit test, which cross-checks every rune's text against the card index. */
  previewCards?: string[];
  /**
   * Which card SETS may offer this rune. Absent = every set (a rune built only from general mechanics).
   *
   * Load-bearing, because a rune's reward names mechanics that only exist in one set: a Fodder/Attachment/Undead
   * rune is dead weight in a set-2 run, and a Ruby/Ale rune is unbuyable filler in set 1 — both silently waste
   * one of the forge's few offer slots on something the run can never use (owner report 2026-07-29).
   */
  /** Mirrors `SetId` in `@game/content`, spelled out because content depends on core and not the reverse. */
  sets?: readonly ('set1' | 'set2' | 'set3' | 'set4' | 'set5' | 'set6' | 'set7' | 'set8' | 'set9')[];
  /**
   * TRIBE GATE (owner 2026-09-10: "tribe-gated runes and heroes are important"): the forge offers this rune only
   * when at least one of these is one of the RUN's rolled tribes. Absent = tribe-agnostic. Distinct from `sets`
   * (which set's MECHANICS it needs): a Dragon rune in a set that HAS Dragons is still dead in a run that did not
   * roll them. Tagged where the printed text names the tribe on the board ("your Dragons", "a friendly Kobold"),
   * where the rune GRANTS a tribe body (Kegheart), and where it works the tribe's tokens (Imps are Demons) —
   * owner ruling 2026-09-10.
   */
  tribes?: readonly Tribe[];
  /**
   * Explicit forge-synergy tags (a `SynergyTag` from `@game/content`'s runeSynergy), overriding the tags derived
   * from the printed text. For a rune whose text under-describes it: Rune of Drakko names a Spirit body, but the
   * text tagger has no Spirit pattern (owner 2026-10-03: "categorize it as a dragon and/or spirit rune").
   */
  synergy?: readonly string[];
  /** DUOS-ONLY RUNE (owner design 2026-10-30, R-DUOS-RUNES-01): offered only by a Duos run's forge (Versus Duos, Ranked
   *  Duos), the rune twin of `CardDef.duos`. Every other run's forge, grant and listing filters it out. */
  duos?: boolean;
  /** ON-PICK ARMOR (owner 2026-11-15, R-RUNE-PICK-ARMOR-01): Armor gained once, the moment a copy of this rune is taken
   *  (bought, Duplication's copy, a granted rune). Raises `armor` and `maxArmor` on the run; seat 0 re-seeds from the
   *  run before every lobby hit, so it absorbs before Resolve. Grudge (10) and Hazard Pay (5). */
  armorOnPick?: number;
}

/** One source's per-instance stat-buff contribution, surfaced in the inspect-panel breakdown
 *  ("Spirit Fire ×2: +6/+6"). Structurally mirrors `@game/sim`'s recruit-phase `CardBuff` so the
 *  run board's breakdown can ride into combat (carried through the snapshot to the combat inspect),
 *  and so the UI can merge in the buffs a minion gains mid-fight under the same shape. `count` = how
 *  many times that source buffed this minion. */
export interface MinionBuff {
  source: string;
  attack: number;
  health: number;
  count: number;
}

/**
 * A board minion as it enters combat — a card id plus its *current* stats
 * (after recruit-phase buffs have been baked in by `@game/sim`). For M0 the
 * harness constructs these directly.
 */
export interface BoardMinion {
  cardId: string;
  attack: number;
  health: number;
  /** CELESTIAL: the alignment this minion LOCKED IN when combat started. Stamped by the reducer at combat
   *  setup from the recruit board's live centring, then never recomputed — combat deaths don't re-centre
   *  (owner ruling 2026-08-03). Absent for every non-Celestial board. */
  align?: Alignment;
  /** Overrides the card's keywords if present (e.g. a granted Poison). */
  keywords?: Keyword[];
  /** ENGRAVED KEYWORDS (owner 2026-10-21, R-ENGRAVE-03): the entries of `keywords` that are TEMPORARY on the run card
   *  (Maw of the Pit's one-fight Ward, Lord of the Risen's one-fight Rise, a Whisper's keywords). Read only by the
   *  Engraved keyword tracker: a temporary starting copy never counts as a combat gain, but losing it and then
   *  regaining it from a combat effect does. Everything else in `keywords` is permanent. No combat effect reads it. */
  tempKeywords?: Keyword[];
  golden?: boolean;
  /** Executioner's Edge: a spell-seeded per-swing Critical Strike chance (0–1) for THIS combat, overriding the
   *  CardDef's `critChance` at `instantiate`. Absent for everyone else (they fall back to the CardDef value). */
  critChance?: number;
  /** Anomaly Reactor: extra instance tribes (a spell-added Mech type), folded into the combat minion's `tribe2`
   *  at `instantiate` when its `tribe2` slot is free. */
  addedTribes?: Tribe[];
  /** Better Bot: accrued Rally-Mech Attack this minion grants on attack (its own base + every Better Bot
   *  magnetized onto it). Combat reads it to buff other Mechs when this attacks. */
  rallyMechAtk?: number;
  /** Perfect Core: accrued "Rally: get a random spell" welded onto this minion. Combat reads it to grant
   *  this-many random spells when this attacks (standalone Perfect Core uses its own effect instead). */
  rallySpellWeld?: number;
  /** Gravetwin: the Deathrattle (onDeath EffectDefs) it copied from a friendly Echo minion — carried into combat
   *  as real Deathrattle effects so it procs when Gravetwin dies mid-fight (not only at the next shop). */
  copiedEcho?: EffectDef[];
  /** SEED (Gardener's Whisper, Set 3 2026-10-15): how many "Echo: summon a 3/3 Drake Pup with Taunt" stacks this body
   *  carries (a Hum's permanent stacks plus this turn's temporary ones). `instantiate` expands each into its own
   *  `onDeath` effect (`seedEchoEffects`), so every stack is its own Echo in combat. */
  seedEchoes?: number;
  /** Effects GRAFTED onto this body at runtime in the shop (Echo Mimic, Grave Body, Contract Rewrite's quest
   *  graft, Rune of Rebirth's shop half) — folded into the live `Minion.effects` at `instantiate`, the same
   *  channel `copiedEcho` rides, so a grafted Deathrattle fires in combat and on served boards
   *  (owner ruling 2026-08-27, q-snap-granted-effects). */
  grantedEffects?: EffectDef[];
  /** Exgalloper / Rune of Rebirth: a shop-created copy summoned "without Echo". `instantiate` filters the
   *  `onDeath` effects out of the live minion (the same rule combat's own `stripEchoes` applies), so a
   *  shop-stripped body stays silent when it dies in a fight (owner ruling 2026-08-27, q-snap-echostripped). */
  echoStripped?: boolean;
  /** Ashen Heir: the SHOP-banked Imp stats, riding into combat so the bank pays out to an Imp summoned
   *  mid-fight (`impInheritOnSummon` reads the live `Minion.impBank`, which `instantiate` seeds from this).
   *  Cloned at every boundary — combat spends its own copy; the run's bank is never consumed by a fight
   *  (owner ruling 2026-08-27, q-snap-impbank). */
  impBank?: { attack: number; health: number };
  /** Anomaly Reactor's "All" mode: this minion counts as every tribe (mirrors the CardDef `universalTribe`, but
   *  per-instance). Combat tribe checks OR it in. */
  universalTribe?: boolean;
  /** Bloodbinder: which stat its Rally gives Fodder this fight — `'hp'` on even turns, else Attack. Alternates
   *  each turn on the run board; read (not changed) in combat. */
  bloodbinderMode?: 'atk' | 'hp';
  /** Bloodlust: at Start of Combat this minion takes an immediate out-of-turn attack, immune to retaliation for
   *  that swing ("cannot die from that attack"). Spell-applied in recruit; consumed by this one combat. */
  bloodlust?: boolean;
  /** Bloodlust weld: the Bloodlust spell also grants its target a Rally — on each of its own attacks, give a
   *  random friendly minion Attack equal to this minion's Attack. One-fight, like `bloodlust` (stripped at settle). */
  bloodlustRally?: boolean;
  /** Choose One: the branch this instance picked in the shop (`BoardCard.chosenOption`). Display-only in
   *  combat — the chosen effects were already baked in during recruit — but carried so the combat card reads
   *  the SAME single branch the board showed, instead of reverting to the both-options printed text. */
  chosenOption?: number;
  /** Mage-Pup: the spell it was taught — display-only, so the combat card names the spell its Shout cast
   *  instead of the "the spell this was taught" placeholder. */
  taughtSpellId?: string;
  /** Extra magnitude added to this minion's summon-buff effect (Kennelmaster's Avenge
   *  improvements, persisted across the run). Default 0. */
  /** Chef Gary Toast: the COMBINED stats this instance handed out last shop turn (Rune of the Chef spends it
   *  as a combat Rally). `chefGranted` accrues during the current turn; the rollover moves it here. */
  chefGrantedLast?: number;
  summonBonus?: number;
  /** Ritualist: accrued End-of-Turn Fodder/Imp grant (climbs by `step` each trigger) — carried into combat so the
   *  live card text shows its current per-tick value there too. */
  eotBonus?: number;
  /** Trail Forager: accrued sell-value bonus (+1 per Beast played) — carried into combat purely so its card text
   *  reads its current sell value there too (no combat effect). */
  sellBonus?: number;
  /** Cadence/escalating End-of-Turn counter (Frontdrake, Money Maker, Vineweaver) — carried into combat so the
   *  live text shows the same "next in N turns" / cast-count read-out on mouseover. */
  eotTick?: number;
  /** Hatcher (Set 3, 2026-10-15): its Whisper's tier progression (display-only in combat). */
  whisperTick?: number;
  /** Flowing Monk: flat +X/+X on top of the stepped overflow grant — created by the TRIPLE combine (the
   *  golden starts at the SUM of the two highest copies' current grants). Static during combat. */
  overflowBonus?: number;
  /** Sergeant: accrued Deathrattle HP-grant bonus, seeded from the run board so combat continues from the
   *  shop-accumulated value (raised every time Sergeant gains Attack). Default 0. */
  hpGrantBonus?: number;
  /** Tara: accrued stat-grant count toward ascension, seeded from the run board so the live in-combat
   *  "N to ascend" tracker reflects the TOTAL (prior combats + this one), not just this fight. Default 0. */
  ascendProgress?: number;
  /** QUEST (minion keyword): this body's progress toward its card's `quest.goal`. DEFINED = this body tracks in
   *  combat (the run-board original, not yet complete); absent = it does not (a hand copy, a completed Quest). */
  minionQuestProgress?: number;
  /** QUEST: this copy's Quest already paid (display: the card prints "Quest complete"). */
  minionQuestDone?: boolean;
  /** QUEST (`goal.ownType`): the type this copy rolled when it showed up (Shop offer, hand or board). */
  minionQuestTribe?: Tribe;
  /** QUEST (Fable): the goal + reward THIS copy is on. Read through `minionQuestDefOf`. */
  minionQuestRolled?: MinionQuestDef;
  /** NEXUS'S CORE: see `CoreState`. */
  core?: CoreState;
  /** Guel: spells cast while this card has been on the run board — seeds the live combat card text
   *  (his per-instance improvement). Display-only in combat; no combat behavior reads it. */
  spellProgress?: number;
  /** Set 3 Spirits — this body's PER-INSTANCE tally of `onTribePlayed` triggers it witnessed (Festival Keeper's
   *  progress, Aspect's trigger count, Forest Colossus's "Spirits played since"). Forest Colossus's
   *  Start of Combat READS it; the others print it. Seeded from the run board. */
  spiritTally?: number;
  /** Pummel (Han Gover, Goldvein) — the LIFETIME damage THIS body has dealt (per-instance). Seeds the combat
   *  tally (`instantiate`), so the meter carries over from fight to fight; the combat total carries back via
   *  `playerDamageMeters`. Carried on served / snapshotted boards too. */
  damageDealt?: number;
  /** Runic Archivist: sales still owed (per-instance). Display-only in combat. */
  soldProgress?: number;
  /** Spell Warden: the first spell cast since it was placed (per-instance). Display-only in combat. */
  boardFirstSpellId?: string;
  /** The originating recruit board card's uid, so combat can report per-instance state
   *  (e.g. Avenge improvements) back for the run to persist. */
  sourceUid?: string;
  /** The Reclaimer's mark: at the start of combat this minion is destroyed (Deathrattle fires) and
   *  an exact copy is resummoned if there's room. */
  resummon?: boolean;
  /** Parting Cry (spell): this body's SHOUT fires when it dies next combat. */
  partingCry?: boolean;
  /** Closed Casket (spell): its Echo fires at Start of Combat, and is suppressed on its first death. */
  closedCasket?: boolean;
  /** Per-source recruit-phase buff breakdown carried from the run board, so the combat inspect panel can
   *  itemize where this minion's stats came from (Spirit Fire, triples, Battlecries…) — same as the shop. */
  buffs?: MinionBuff[];
  /** DISPLAY-ONLY: the minion's LIVE, end-of-run rule text (scaling values folded in — Sergeant's climbing
   *  grant, Guel, Taragosa, …), baked in when the *final* board is captured for the leaderboard / Career so
   *  those static views read the end-of-run magnitude, not the printed base. Absent on pool/combat snapshots
   *  (they fall back to the printed card text). Combat + matchmaking never read this. */
  text?: string;
  /** DISPLAY-ONLY: the golden variant of `text`, baked alongside it (see `text`). */
  goldenText?: string;
  /**
   * DISPLAY-ONLY: the card's NAME and TRIBE at capture time, baked in beside `text` for the same reason —
   * a stored board must not depend on the viewing build still having the card.
   *
   * Added 2026-08-20 after boards in the Career rendered as `d2_transcendence` / NEUTRAL with placeholder art.
   * Career + Leaderboard history is fetched from the SERVER, so a row can be written by one build and read by
   * another (two devs on divergent content branches share one database, and a packaged build lags the branch
   * that played the run). The reader resolved name/tribe from its own `CARD_INDEX` and fell back to the raw
   * id, which leaked an internal id into the UI. `text` was already baked, which is exactly why those cards
   * showed correct rule text under a wrong name — the tell that identified the bug.
   *
   * Art cannot be fixed this way: it is a local asset keyed by card id, so an unknown card still shows the
   * placeholder. Absent on pool/combat snapshots and on rows written before this shipped.
   */
  name?: string;
  tribe?: Tribe;
}

/** A live combat instance. Mutable for the duration of one `simulate()` call. */
export interface Minion {
  /** CELESTIAL: the alignment this body LOCKED IN when combat began (see `Alignment`). Never recomputed
   *  mid-fight — deaths don't re-centre the board. Absent for non-Celestial boards. */
  align?: Alignment;
  uid: string;
  cardId: string;
  name: string;
  tribe: Tribe;
  /** Optional second tribe (dual-type, e.g. Heckbinder = Demon/Mech) — counts for tribe buffs too. */
  tribe2?: Tribe;
  attack: number;
  health: number;
  maxHealth: number;
  keywords: Keyword[];
  divineShield: boolean;
  rebornAvailable: boolean;
  /** Tripled minion — combat-time effects fire at doubled magnitude. */
  golden: boolean;
  /** Anvilshade: the Attack floor this summoned body inherited from its summoner. Extra copies of the same summon
   *  (Ancient of Genesis, Echo Warden) inherit it too (R-GENESIS-INHERIT-01). Combat-only. */
  inheritedAttack?: number;
  /** Derived combat capability (Gnasher): attacks again after a kill. */
  reAttackOnKill: boolean;
  /** Commander Impala: Critical Strike — per-swing chance (0–1) to deal double damage. From the CardDef. */
  critChance?: number;
  /** Extra magnitude on this minion's summon-buff (Kennelmaster), grown by Avenge in
   *  combat and carried back to the run board afterwards. */
  chefGrantedLast?: number;
  summonBonus: number;
  /** Ritualist: accrued End-of-Turn grant seeded from the run board — read (not changed) in combat for live text. */
  eotBonus?: number;
  /** Choose One: the branch this body picked in the shop — display-only in combat (the effects already baked
   *  in during recruit), carried so the combat card prints that single branch, not both options. */
  chosenOption?: number;
  /** Sunmane Herald's escalating rally: the Attack this body grants on its NEXT rally attack. Doubles for every
   *  carrier each time any of them attacks. Per-INSTANCE and combat-only, deliberately: a body that dies loses
   *  its stacks (a Rise/resummon re-enters at the printed base), and one summoned mid-fight has none until a
   *  carrier attacks — both owner rules (2026-07-25), and both fall out of living on the instance.
   *  Absent = "use the printed base". Never carried back to the run. */
  rallySpreadAtk?: number;
  /** Mage-Pup: the spell it was taught — display-only, so the combat card names the spell its Shout cast
   *  instead of the "the spell this was taught" placeholder. */
  taughtSpellId?: string;
  /** Trail Forager sell bonus / cadence End-of-Turn counter — seeded from the run board, read (not changed) in
   *  combat, purely for the live card text. */
  sellBonus?: number;
  eotTick?: number;
  /** Hatcher (Set 3, 2026-10-15): its Whisper's tier progression (display-only in combat). */
  whisperTick?: number;
  /** Bounty Bot: swings of "immune while attacking" remaining this combat (>0 → this minion takes no
   *  retaliation on its own attack, then spends one charge). Seeded fresh each combat from CardDef.attackImmuneTurns. */
  attackImmuneLeft?: number;
  /** Flowing Monk: flat grant bonus from the triple combine (see BoardMinion.overflowBonus). Static. */
  overflowBonus?: number;
  /** Guel: spells-cast-while-on-board (seeded from the run card) — feeds the live combat text only. */
  spellProgress?: number;
  spiritTally?: number;
  /** Pummel (Han Gover, Goldvein): the body's LIFETIME damage tally — seeded from the run card at instantiate,
   *  ticked by `noteDamageDealt` on every landed hit it deals, kept through a Rise / Rebirth (same instance).
   *  Carries back whole to the run card via `playerDamageMeters`. */
  damageDealt?: number;
  soldProgress?: number; // Runic Archivist (display-only)
  boardFirstSpellId?: string; // Spell Warden (display-only)
  /** The originating run board card's uid (if any), for per-instance carry-back. */
  sourceUid?: string;
  /** Better Bot: total Rally-Mech Attack granted to other Mechs when this attacks (own base + welds). */
  rallyMechAtk?: number;
  /** Perfect Core (welded): number of random spells granted when this attacks. Standalone Perfect Core
   *  grants via its own onAttack effect instead, so a host never double-counts. */
  rallySpellWeld?: number;
  /** Empty Graves: granted at Start of Combat to your left-most minion — each time it attacks (Rally) it
   *  triggers your left-most living Echo. Combat-only (never persisted to a run board card). */
  emptyGravesRally?: boolean;
  /** Bloodlust: at Start of Combat, take an immediate out-of-turn attack, immune to retaliation for that swing. */
  bloodlust?: boolean;
  /** Bloodlust weld: on each of its own attacks, give a random friendly minion Attack equal to this minion's
   *  Attack (the Rally the Bloodlust spell grants alongside the immune swing). One-fight. */
  bloodlustRally?: boolean;
  /** Bloodbinder: which stat its Rally gives Fodder this fight (`'hp'` = Health, else Attack). Seeded from the
   *  run board (alternates each turn); read by its Rally factory. */
  bloodbinderMode?: 'atk' | 'hp';
  /** Anomaly Reactor's "All" mode: counts as every tribe (per-instance mirror of the CardDef `universalTribe`). */
  universalTribe?: boolean;
  /** Permanent stats this minion gained mid-combat (Flowing Monk's overflow gift) — carried back to
   *  the run board afterwards, unlike ordinary combat-only buffs. */
  permaGain?: { attack: number; health: number };
  /** The permanent gains `ctx.buffForGood` booked, one row per giver (R-PERMA-LABEL-01: a Squatimus gift goes home as
   *  Squatimus, never as another card). Also summed into `permaGain`. */
  permaGifts?: { label: string; attack: number; health: number }[];
  /** Set when a gain was engraved by Transcendant's live adjacency aura rather than the EG keyword. */
  auraEngraved?: boolean;
  /** The RUBY share of `permaGain`. Rubies applied in combat are permanent, and without knowing which part of
   *  the carry-back came from them the run board labelled the gain "Flowing Monk" — the only non-Engraved
   *  source that existed before Set 2. Subtracted out at collection so each share is labelled correctly. */
  permaRuby?: { attack: number; health: number };
  /** ENGRAVED GAINS BY ORIGINAL SOURCE (owner ruling 2026-11-03, R-ENGRAVE-05: "'Engraved' isn't a buff type, it just
   *  makes buffs and enchantments gained in combat permanent"). Every gain `ctx.buff` keeps on an Engraved body is
   *  booked here under the label the Shop would give it (a Ruby as 'Ruby', a spell under the spell's name, a minion's
   *  buff under that minion's name, a labelled grant under its label), so the run card's ledger shows "+20/+20 Growth",
   *  never a generic "Engraved". Also summed into `permaGain`; the carry-back emits one row per label. */
  permaRows?: { label: string; attack: number; health: number }[];
  /** A COPY summoned from a hand card (`summonCopyFromHand`: a Spirit, Griff): that hand card's uid. An Engraved copy carries
   *  its kept gains (`permaRows`) home to the hand card at settle, through the hand carry-back (R-GRIFF-ENGRAVED-01). */
  fromHandUid?: string;
  /** Set 2 — stats from RUBIES played onto this minion during COMBAT (`playRubyOn`). Tracked separately from
   *  the recruit-phase `Ruby` entry in `buffs` because `buffs` is SHARED BY REFERENCE with the run's board card
   *  (see `combat/minion.ts`) — appending to it from inside the simulation would mutate run state and break the
   *  pure-function contract. Read alongside that entry by anything that scales off "the Rubies on this minion"
   *  (Gemheart Carver), so a Ruby counts the same whether it was played in the shop or mid-fight. */
  rubyGain?: { attack: number; health: number };
  /** Set 2 — Candleback Bulwark: times this minion's on-damage Ruby has fired THIS combat (its per-fight cap).
   *  A fresh Minion per fight, so it resets naturally between combats. */
  rubyRecvTick?: number;
  /** A RISEN body's Avenge floor: friendly deaths tallied BEFORE its Rise no longer count as its progress
   *  (owner ruling 2026-08-08 — a risen 1/3 Avenge restarts at 0/3). Every avenge factory reads its count
   *  through `avengeCountFor`, which subtracts this. Absent = 0 = the whole side tally counts. */
  avengeBaseline?: number;
  /** Ashen Heir: stats banked from friendly Imps that have died, waiting for the next Imp to inherit them.
   *  Per-instance and per-combat, so two Heirs each keep their own bank and both pay out. */
  impBank?: { attack: number; health: number };
  /** Multiplier on every combat stat-gain this minion receives (golden Taurus doubles its neighbors'
   *  combat gains). Applied at the top of `ctx.buff`; absent/1 = normal. */
  gainMult?: number;
  /** Crypt Drake: how many ally attacks this minion has seen this combat — drives its "improve every N
   *  attacks" buff. Per-combat (reset each fight); absent = 0. */
  attackSeen?: number;
  /** (Retired 2026-09-18 — Neptus pays on every Rally now; the latch is no longer read. Kept for old snapshots.) */
  firstSpellCopyFired?: boolean;
  /** Gryphon: how many free refreshes it has banked this combat — it grants one per hit up to a cap
   *  (so a Taunt soaking many hits doesn't roll unlimited refreshes). Absent = 0. */
  grantedRefresh?: number;
  /** Yeti (Set 3 Neutral, 2026-09-19): its once-per-combat reflection has fired. On the INSTANCE like Gryphon's
   *  `grantedRefresh` / Candleback's `rubyRecvTick`; a fresh Minion per fight, and a Rise / Rebirth return resets it
   *  (owner 2026-10-21, R-RETURN-RESET-01, `resetPerCombatLimits`). */
  reflectFired?: boolean;
  /** Foamguard (Set 3 Dwarf, 2026-10-21): its "first time this loses Ward each combat → +10/+10 and Ward" has fired
   *  for THIS body. A Rise / Rebirth return RESETS it, like every per-body cap (R-RETURN-RESET-01) (owner 2026-10-21, R-DWARF-1021-02:
   *  "it should rise and gain ward, then reset when it's removed again"); a fresh Minion per fight re-arms it too. */
  wardRegainFired?: boolean;
  /** PUMMEL (X) — how many damage-meter payouts this body has made THIS combat (Goldvein's Gold, Han Gover's
   *  Ale, Maestro Lux's Celestial; `DAMAGE_METER_MARKERS`), checked against the marker's `maxPerCombat` (default
   *  1 = "(Once per combat)"; Han Gover 5, owner 2026-09-24). The tally itself is lifetime and keeps growing;
   *  only the payouts are counted. On the instance: a fresh Minion per fight re-arms it, and so does a
   *  Rise / Rebirth return (owner 2026-10-21, R-RETURN-RESET-01, `resetPerCombatLimits`). */
  pummelFires?: number;
  /** Sergeant: accumulated HP bonus on its Deathrattle (grows each time Sergeant gains Attack in
   *  combat). Applied on top of the base params.health when the Deathrattle fires. Absent = 0. */
  hpGrantBonus?: number;
  /** Tara: prior accumulated ascend grant-count seeded from the run board, so the live "N to ascend"
   *  tracker reads the TOTAL across combats rather than just this fight's grants. Absent = 0. */
  ascendProgress?: number;
  /** QUEST (minion keyword): seeded progress, ticked live by `tickMinionQuests` (simulate.ts) while this body tracks. */
  minionQuestProgress?: number;
  minionQuestDone?: boolean;
  minionQuestTribe?: Tribe;
  /** QUEST (Fable): the goal + reward THIS copy is on. Read through `minionQuestDefOf`. */
  minionQuestRolled?: MinionQuestDef;
  /** NEXUS'S CORE: see `CoreState`. */
  core?: CoreState;
  /** Brood Matron: how many Imps it has bred this combat — caps its friend-death summons. Absent = 0. */
  bredCount?: number;
  /** Whaloo (Set 3): how many Whispers it has cast this combat (its "3 times per combat" cap). Absent = 0. */
  whisperCastsUsed?: number;
  /** Tamby (Set 3) in combat: it already copied a Whisper cast on it this fight (its once-per-turn latch, combat half). */
  whisperCopiedThisCombat?: boolean;
  /** The Reclaimer's mark (see BoardMinion.resummon) — processed once at the start of combat. */
  resummon?: boolean;
  /** Parting Cry (spell): when this body dies next combat, its SHOUT fires. One-shot, spent on the death. */
  partingCry?: boolean;
  /** Closed Casket (spell): this body is DESTROYED at Start of Combat — a real death, so its Echo (and every
   *  other death watcher) fires naturally. */
  closedCasket?: boolean;
  /** Recruit-phase buff breakdown carried from the run board (see BoardMinion.buffs) — passed into the
   *  combat snapshot so the inspect panel itemizes recruit buffs in combat. Combat-only minions (summoned
   *  tokens, Reborn bodies) have none. */
  buffs?: MinionBuff[];
  side: Side;
  effects: EffectDef[];
  dead: boolean;
}

/** One granted summon Echo as the card text names it: `count` x `tokenId` (Gilded when `gilded`), each with `keyword`.
 *  Built by `grantedEchoSummonOf` (effects/echo.ts); carried on `MinionSnapshot.grantedEchoSummons`. Display-only. */
export interface GrantedEchoSummon { tokenId: string; count: number; gilded?: true; keyword?: string }

export interface MinionSnapshot {
  uid: string;
  cardId: string;
  name: string;
  tribe: Tribe;
  /** The body's second tribe, ONLY when it differs from the card's printed one (an added tribe folded in by
   *  `foldTribes`: Rune of Drakko, Anomaly Reactor), so the combat card face prints it. Absent otherwise. */
  tribe2?: Tribe;
  attack: number;
  health: number;
  keywords: Keyword[];
  /** Tripled — so the UI can render the golden treatment in combat too. */
  golden?: boolean;
  /** Current summon-buff bonus (Kennelmaster) — for the live combat card text. */
  chefGrantedLast?: number;
  summonBonus?: number;
  /** Ritualist: current End-of-Turn grant step (seeded) — for the live combat card text (per-tick Fodder/Imp value). */
  eotBonus?: number;
  /** Choose One: the branch this body picked in the shop — display-only in combat (the effects already baked
   *  in during recruit), carried so the combat card prints that single branch, not both options. */
  chosenOption?: number;
  /** Sunmane Herald's escalating rally — the Attack it grants on its next rally attack, so the combat card can
   *  print its CURRENT value rather than the printed base. Display-only. */
  rallySpreadAtk?: number;
  /** ANCIENTS × the Auctioneer (War): this body carries the grafted "Rally: trigger this minion's Shout"
   *  (`rallyTriggerOwnShout` in its effects), so the combat card prints it. Display-only. */
  grantedRallyShout?: true;
  /** Seed (Set 3, 2026-10-15): the granted Drake Pup Echo stacks this body carries, for the live combat text. */
  seedEchoes?: number;
  /** GRANTED TRIGGERS (owner 2026-10-15, R-MEDAL-GRANTED-01): the triggers this body carries BEYOND its printed card (a
   *  Gravetwin's copied Echo, a Shop graft from Echo Mimic / Grave Body / a rune, a Start-of-Combat graft), as compact
   *  `{ on, do }` pairs deduped, so the portrait medallion can show a granted trigger the print lacks. Seed stacks ride
   *  `seedEchoes` and the Auctioneer's Rally rides `grantedRallyShout`, so neither repeats here. Display-only; absent
   *  when the body carries nothing extra. */
  grantedTriggers?: { on: GameEvent; do: EffectFactoryId }[];
  /** GRANTED SUMMON ECHOES (owner 2026-12-01, R-TEXT-GRANTED-ECHO-01): one entry per grafted / copied `deathrattleSummon`
   *  Echo beyond the print (a Runic Beetle's "Echo: summon a T-Rex Baby with Taunt"), resolved by `grantedEchoSummonOf`,
   *  so the combat card prints it as the Shop card does. Seed stacks ride `seedEchoes`. Display-only; absent when none. */
  grantedEchoSummons?: GrantedEchoSummon[];
  /** ANCIENTS × Lord of the Risen: this body's Rise wears a tinted look (War's RED Rise on the Undying target).
   *  Display-only. */
  riseTint?: RiseTint;
  /** CINDY × ANCIENT OF BONDS (R-ANCCINDY-06): this body is one of a Linked pair (its side's `duosLinks`), so the combat
   *  card prints "Linked". Display-only. */
  linked?: true;
  /** Mage-Pup: the spell it was taught — display-only, so the combat card names the spell its Shout cast
   *  instead of the "the spell this was taught" placeholder. */
  taughtSpellId?: string;
  /** Trail Forager sell bonus / cadence End-of-Turn counter (seeded) — for the live combat card text. */
  sellBonus?: number;
  eotTick?: number;
  /** Hatcher (Set 3, 2026-10-15): its Whisper's tier progression (display-only in combat). */
  whisperTick?: number;
  /** Flowing Monk's flat grant bonus (triple combine) — for the live combat card text. */
  overflowBonus?: number;
  /** Current Sergeant Deathrattle HP-grant bonus (seeded value) — for the live combat card text from frame 1. */
  hpGrantBonus?: number;
  /** Tara's prior ascend progress (seeded from the run board) — so the live combat "N to ascend" tracker
   *  starts from the real total and counts up, matching the shop card. */
  ascendProgress?: number;
  /** QUEST (minion keyword): the seeded counter (the replay follows `minionQuestProgress` events), for the live text. */
  minionQuestProgress?: number;
  minionQuestDone?: boolean;
  minionQuestTribe?: Tribe;
  /** QUEST (Fable): the goal + reward THIS copy is on. Read through `minionQuestDefOf`. */
  minionQuestRolled?: MinionQuestDef;
  /** NEXUS'S CORE: see `CoreState`. */
  core?: CoreState;
  /** Guel's spells-cast-while-on-board (seeded from the run board) — for the live combat card text. */
  spellProgress?: number;
  spiritTally?: number;
  damageDealt?: number; // Pummel (Han Gover, Goldvein): the seeded lifetime damage tally (the replay counts this fight's hits on top of it)
  soldProgress?: number; // Runic Archivist (display-only)
  boardFirstSpellId?: string; // Spell Warden (display-only)
  /** Per-source recruit-phase buff breakdown (see Minion.buffs) — lets the combat inspect panel itemize a
   *  minion's recruit buffs, the same breakdown the shop shows. Absent for combat-summoned tokens. */
  buffs?: MinionBuff[];
}

/**
 * The replayable combat log. The UI animates these on its own clock and never
 * recomputes outcomes. Vocabulary matches the prototype's proven set plus
 * `summon`/`buff` for combat-time effects (Deathrattles, summon buffs).
 */
/** Resolution-step tag: `simulate()` stamps every event with the id of the atomic resolution that emitted
 *  it (one attack swing's exchange, one death's rattle, one Start-of-Combat cast, …). Pure presentation
 *  metadata — it never affects outcomes — letting the UI's moment compiler know true simultaneity instead
 *  of inferring it. Optional so synthetic fixtures (tests) can omit it; real sim output always carries it. */
export type CombatEvent = (
  | { type: 'sc'; source: string; text: string; cast?: true; side?: Side; spellId?: string; rune?: string; heroPower?: true; setHealth?: number; target?: string; whisperImprove?: number; /** PRESENTATION ONLY: as on `shout` (a parting cry fires its Shout as a cast, R-DRAKKO-BEAT-01). */ drakko?: string } // `target` + `whisperImprove` (Set 3 Whispers, 2026-10-14): a combat WHISPER cast (Whaloo's Runebind, Whisp's echo) names the body it landed on, and the side's improvement for that Whisper AFTER it, so the replay's live texts (Tolan, the Whisper) read the improved value on that beat. `setHealth` = this cast SET `source`'s Health to that absolute value (Weaken: 1; owner 2026-10-13). The replay folds it the way it folds a `dmg`'s `remainingHp`, so the card's Health drops on this beat instead of staying full until the next hit. `rune` = the RUNE that cast `spellId` (Rune of Spellhide's Start-of-Combat re-cast, the Flooded Vault's free cast), when a rune is the caster: `source` is then the body the cast resolved through, and the presentation stems the spell's effect from the rune's node on the rail (owner ruling 2026-09-24: "spells cast from runes and cards should use the spell effects … they can stem from the rune if there needs to be a source position"). `heroPower` = the grant came from the HERO's power (an Ancient: Hunch × Death's Avenge), so the presentation anchors it on the hero-power button, never on `source`'s body.
  // `cast` = a genuine Start-of-Combat damage cast (UI plays the zap + bolt + flash); absent = mid-combat narration (spell-power gain, etc.) — log + trigger pulse only. `side` is stamped on side-scoped gain telegraphs (Ruby Power — BOTH sides can gain it) so the Buffs drawer counts only the player's; player-only channels (Spell Power) never emit for an enemy and need no tag. (`grantsEcho`, the old Rune of Rebirth marker, retired 2026-09-16 — the rune grants the Rebirth KEYWORD now, a plain `keyword` event.) `spellId` is the CARD ID of the spell this cast resolved, stamped by every "X casts Y" emit: without it a cast is identified only by the BODY that cast it, so an authored spell effect had to be bound to each caster and a new caster arrived silently unanimated (owner ask 2026-09-01: Dragonflame's animation must play "anytime dragonflame is played … anything").
  // A NEXT-COMBAT SPELL resolving at Start of Combat (owner ask 2026-10-07: "we need to show these spells being cast
  // in a start of combat beat"): `side` cast `spellId` last shop (×`count` when it was cast more than once). A
  // presentation marker only: it changes no unit, and the effect it announces follows as ordinary events (a
  // `buff`, a `keyword`, a `summon`, the Weaken `sc`), or arms for later in the fight (Decoy Sigil, Solid Ground).
  | { type: 'bankedCast'; side: Side; spellId: string; count?: number }
  // `immune` = this swing is IMMUNE WHILE ATTACKING (Bounty Bot / Immune Iggy's per-combat charges, Mauron's always-on,
  // a Bloodlust swing): the attacker takes no retaliation from this clash. Stamped at the wind-up from the same
  // `attackImmuneLeft` the clash reads, so a spent charge never carries the flag. Presentation-only marker (the
  // immune shield FX, owner 2026-10-18); the immunity itself is the skipped retaliation.
  // `charge` = the attacker has CHARGE this swing (R-CHARGE-01): the hit back it takes is halved. Presentation marker
  // (the Charge flare); the halving itself happens in the clash, which stamps the halved hit `kw:charge:halved`.
  // `decoyFrom` = DECOY (R-DECOY-01): this swing was aimed at `decoyFrom` and was redirected onto `defender`, a Decoy
  // summoned this fight (the swing's wind-up turns onto it). `followUp` = the separate attack an attacker makes at its
  // first target after killing the Decoy that took its swing (one swing, never Flurried, never redirected again).
  | { type: 'attack'; attacker: string; defender: string; swing: number; crit?: boolean; immune?: true; charge?: true; decoyFrom?: string; followUp?: true }
  | { type: 'dmg'; target: string; amount: number; remainingHp: number; source?: string } // `source` = the uid that dealt this hit (attacker, poisoner, an AoE's caster). Optional: truly sourceless damage omits it. Lets presentation attribute a sourceless-looking damage MOMENT to its actor — e.g. Fel Spikes' Echo volley fires FROM the dying body (source→target FX), the way an `sc` event carries a Start-of-Combat cast's source.
  | { type: 'proccrit'; source: string; mult: number }
  | { type: 'shopSpellTally'; side: Side; count: number; /** Wizened Gems (2026-11-23): its running count (0-2) after this cast, only while that side holds the rune. */ wizened?: number } // a SHOP spell (R-SHOPSPELL-01) resolved mid-fight: `count` = that side's Shop spells THIS TURN so far (recruit turn + this fight). Presentation only, silent and zero hold: Cinderchef's live text reads it in real time (R-CINDERCHEF-01)
  | { type: 'spellcast'; side: Side; count: number } // a Shop Spell resolved mid-fight (Quil/Mammoth/Taragosa/…). `count` = that side's running total. The UI's live counters (Yirin's Attunement, Guel-style tallies) tick off this — carry-backs land at settle, so without it nothing can move in real time. // a chance-to-repeat effect rolled its multiplier (Karwind's 20% double) — the UI floats a crit-style "Nx" above `source`. Presentation only; the repeat itself is already in the buff events.
  | { type: 'shield'; target: string; source?: string } // `source` = the dealer whose WAVE hit (a thrown volley) this Ward absorbed, for the spike's origin; absent otherwise
  | { type: 'wardDowngrade'; target: string; source?: string } // a RESILIENT Ward took its first hit: the hit is absorbed and it drops to a plain Ward ('RW' stripped, 'DS' kept). Not a break — `onLoseDivineShield` does not fire. The UI plays it on the Ward-break beat (the orange layer cracks away)
  | { type: 'shieldUp'; target: string }
  /** A HEAL (Rossler's Handsome, owner 2026-12-03): ONE event per fire, so the fire is one beat. Each entry of `heals`
   *  is a body on `side` restored to `health` (its max Health in combat), having regained `amount`. `label` names the
   *  power. The replay sets each body's Health to `health` (absolute, like a `dmg`'s `remainingHp`) and leaves its max
   *  untouched. Never emitted with an empty `heals`. */
  | { type: 'heal'; side: Side; label: string; heals: { target: string; health: number; amount: number }[] }
  | { type: 'poison'; target: string }
  | { type: 'reborn'; target: string; hp: number; attack: number; keywords: Keyword[]; after?: string; rebirth?: true; tint?: RiseTint; /** As on `summon`. */ wardFrom?: string } // returns at base stats; `after` = the uid the Rise re-slots to the RIGHT of (a Rise whose Deathrattle summoned tokens into its old slot). `rebirth` = a REBIRTH return (full body, not the printed one) — the UI reuses the Rise beat/FX for it (placeholder until the owner authors one)
  | { type: 'death'; target: string; side: Side; rise?: true } // `side` lets the UI count enemy kills (Cassen) without uid-matching; `rise` marks a Rise's FIRST death — shown (the body vacates its slot) but NOT counted as a kill, since it returns
  | { type: 'reveal'; target: string } // a Stealth minion attacked and lost Stealth
  | { type: 'tribeAura'; side: Side; tribe: Tribe | 'any'; attack?: number; health?: number; aura?: string } // a run-wide aura rose in combat (Ryme / Lantern / Imp King / Fodder Feeder …). UI blooms the board wash (by `tribe`) AND ticks the matching Buffs-panel row live (by `aura` key + amounts), mirroring recruit-phase `auraFxSeq`
  | { type: 'keyword'; target: string; keyword: Keyword; source?: string; tint?: RiseTint } // a combat effect grants a keyword (Mumi → Rise, Ryme-replayed keyword battlecries) — the UI folds it into the unit's pills
  | { type: 'keywordLost'; target: string; keyword: Keyword; source?: string } // a combat effect STRIPS a keyword (Tauntbreaker → Taunt/Rise off the enemy it hit) — the UI drops that pill
  | { type: 'venomLost'; target: string } // a Venomous minion procced and lost Venomous
  // TAG-TEAM (Versus Duos, owner 2026-10-25, R-DUOS-TAGTEAM-01): `side`'s board (team member `member`) is wiped and its
  // fight is over; the reserve steps in next. Emitted once per fallen board, before its `tagIn`. Presentation beat.
  | { type: 'boardFallen'; side: Side; member: number }
  // DUOS REAL-TIME TEAM EFFECT (R-DUOS-RUNES-02): `side`'s board (team member `member`) just sent its teammate the team
  // effect at `idx` of that member's `ShoutCarry.teamEffects` (an Antsy Echo, a Shoutful Bounty gift). The sender's
  // client ships it when its replay reaches this event, so the teammate sees the card arrive mid-fight. Presentation
  // marker: it changes no unit, rides the beat of the trigger that caused it (no step of its own).
  // `uid`: the body that sent it (Toot Toot's Rally, Antsy's Echo), where the sender's screen starts the pass's stream
  // (R-DUOS-PASS-FLIGHT-01). Absent for a rune meter's gift (no body).
  | { type: 'teamSend'; side: Side; member: number; idx: number; uid?: string }
  // A combat-local rune METER moved (owner ask 2026-12-03, R-RUNE-RETURNING-PACK-01): `side`'s rune with combat
  // flag `flag` now stands at `count` of `per` toward its next payout (0 on the beat it paid; it never holds full). Emitted
  // at the rune's single counting chokepoint (Rune of the Returning Pack: every friendly Beast summon; Rune of Grave
  // Refreshment: every friendly Echo trigger). Presentation only,
  // silent and zero hold: the rune's x/N pill and its tooltip read it in real time (R-REALTIME-01), so the UI never
  // re-derives the count. The payout itself rides its own `questTrigger` + `toHand`.
  | { type: 'runeMeter'; side: Side; flag: string; count: number; per: number }
  | { type: 'runeSequence'; side: Side; seq: string[] } // Rune of Sequencing (2026-11-14): `side`'s spell sequence after a combat cast moved it (the ids so far, empty once it paid). Presentation only, silent and zero hold: the rune's live text and its x/3 meter read it in real time (R-REALTIME-01); the copy itself rides a `toHand`.
  // ...and `side`'s RESERVE board (team member `member`, its own run) steps in: `minions` is the board as it enters
  // (instantiated, run-wide auras folded, before its Start of Combat, which follows as ordinary events). The replay
  // replaces that side's board with these bodies (the fallen board's dead are gone).
  | { type: 'tagIn'; side: Side; member: number; minions: MinionSnapshot[] }
  // TAG-TEAM FLY-IN (Versus Duos / Ranked Duos, owner 2026-11-02, R-DUOS-FLYIN-01): the fight is over and `side` WON with
  // its FIRST board, so its teammate's board (team member `member`, which never fought) flies in after the last kill:
  // `minions` are its left-most bodies, as many as fit, landing in that side's board from slot `index` (the count of
  // survivors) rightwards, up to 7. They trigger nothing (no Start of Combat, no summon triggers, no auras) and are not
  // fighting bodies; they only join the survivors the damage counts (`damageBreakdown.survivorUids` lists them).
  // Emitted at most once per side, once the fight is decided (after the last kill). Presentation beat.
  | { type: 'flyIn'; side: Side; member: number; index: number; minions: MinionSnapshot[] }
  | { type: 'summon'; minion: MinionSnapshot; side: Side; index: number; source?: string; fromHandUid?: string; fromHandLeft?: number; /** The flag of the rune whose Ward this body arrived with (Undertow). Presentation only. */ wardFrom?: string } // `fromHandUid`: a COPY summoned from that hand card (set 3 Spirits, Griff) — the card stays in hand, greyed for the fight once spent; `fromHandLeft`: summons that card still has this fight (Griff's Nest), absent = spent
  | { type: 'ascend'; target: string; into: string; gild?: true } // `gild`: an in-fight GILD (Ancient of Time) — same card, now golden; its doubled stats arrive as a `buff` // mid-combat transform (Tara → Taragosa, Spirit Pup → Spirit Worgen)
  // `ruby`: this stat gain came from a RUBY landing on `target` (set 2 Kobolds), not from an ordinary buff.
  // Pure presentation metadata in the same spirit as `avenge` below — never read by the sim, never affects
  // outcomes. It exists because `applyRubyStats` routes through the same `ctx.buff` as every other stat gain,
  // leaving a Ruby indistinguishable in the log; the UI needs to tell them apart to play the Ruby cue on the
  // minion that received it (`ruby-gem-apply`) without firing on all 40-odd other buff sources.
  // `bounce` (2026-09-15): this buff is a RE-CAST onto a DIFFERENT body as a consequence of a cast that landed on
  // `bounce.from` — Trouble's self-Ruby off a Ruby cast elsewhere, Candle Conduit's extra landing, a Resonance
  // Idol / Reflector spread. Presentation-only provenance like `ruby`: the UI plays the `ruby-bounce` /
  // `spell-bounce` ribbon from `bounce.from` to `target`. Only stamped for CROSS-target hops (a same-target
  // recast — Mirrorwing, Resonance's extra Ruby — carries none; owner ruling 2026-09-15). Never read by the sim.
  | { type: 'buff'; target: string; attack: number; health: number; source: string; ruby?: true; spellId?: string; bounce?: BounceProvenance; /** PRESENTATION ONLY (R-FX-ANCIENT-ORIGIN-01): the body a LABEL-sourced grant visibly comes from (the minion that set an Ancient's grant off; the recipient itself for a self-buff). `source` keeps the label (Engraved rows, tallies). Absent on every other buff. */ from?: string; /** PRESENTATION ONLY (R-FX-SUNMANE-WAVE-01): this buff is the spreading Rally (Sunmane, a carrier, Rune of the Sunpony), drawn as the Solar Wave. Absent on every other buff, and on logs from before 2026-12-18. */ rallySpread?: true } // `spellId` = the spell whose cast produced this buff, when one did. Same purpose as the field on `sc`: a buff WAVE is its own presentation moment (the tendril channel lives there), so without this the wave is attributed to the BODY that cast — and an authored spell effect could not replace the stock tendril for the spell that caused it (owner report 2026-09-01: Dragonflame's casters "are triggering tendrils instead").
  | { type: 'improve'; target: string; amount: number; display?: number; scout?: number; conductor?: number; orchestral?: number; side?: Side } // `orchestral` = Orchestral improves counted (`conductor`, in stats, only in logs before 2026-12-30); an Improve accrual ticked: `amount` = the accrual-field delta (what the replay folds into `summonBonus`); `display` = the magnitude to NARRATE when it differs (Mammoth: amount 1 proc, display +3)
  | { type: 'epicFire'; source: string } // PRESENTATION ONLY (R-FX-EPIC-FIRE-01): an EPIC multiplier on the board (Drakko, Sylus, Uron, Zyff, Elderhorn, Orivax, Echo Warden, Deepdelve) just added fires / scaled a Ruby: `source` = that minion, which plays its On Watcher effect. No RNG, no step, no state.
  | { type: 'overflow'; side: Side; cardId: string; golden?: true; source?: string } // PRESENTATION ONLY (R-SQUATIMUS-WRAITHS-01): a body with no room on `side`'s full board, logged right before what the board's Overflow watchers do about it. `cardId` / `golden` = that body, `source` = the body that summoned it (itself, for a return that did not fit). No RNG, no step, no state.
  | { type: 'echoAgain'; source: string; target: string } // PRESENTATION ONLY (R-SYLUS-ECHO-AGAIN-01): `source` (a Sylus) is about to make `target`'s Echo go off one more time. One event per repeat, logged right before that repeat's own events, so each repeat is its own counted moment. No RNG, no step, no state.
  | { type: 'shout'; source: string; target: string; /** R-ROOMWORKS-02: this fire is `target`'s END OF TURN, not its Shout. Same counted moment, so its consequences get their own beat; only the words and the flourish differ. */ eot?: true; /** PRESENTATION ONLY (R-DRAKKO-BEAT-01): the Drakko that added THIS fire (`drakkoOfFire`). Absent on every other fire. */ drakko?: string; /** PRESENTATION ONLY (R-CHRONOS-DRAW-01): on an `eot` fire, the Chronos that added it (`chronosOfFire`). */ chronos?: string } // a combat Shout RE-FIRE — one per FIRE, so Drakko's repeats are countable at the signal: `source` = the re-triggering unit (Dawnclaw / Ryme / Thunderous Sovereign / Chorus Drake / Embercrest…), `target` = the Shout's owner. Mirrors `rally` (2026-09-01: three Drakko-repeated fires read as one on screen because they were narration).
  | { type: 'rally'; source: string; target: string } // Deathsayer's Rally fires `target`'s Deathrattle
  | { type: 'maxGold'; target: string; side: Side; amount: number } // Soulsman's Avenge raises your max Gold
  // R-COMBAT-GOLD-EVENT-01 (owner 2026-11-20): Gold banked for the side's NEXT turn, logged the moment the fight banks it
  // (every `grantBonusGold`, plus the per-proc Gold the run pays at settle: Fortune x Warden per Ward break, Fortune x
  // Risen per Rise, Rune of Ashen Payroll per Imp). REPORT ONLY: settle keeps computing the authoritative amount from the
  // carry-backs; the sum of a side's events equals what settle banks. `source` = the body it came from, when one did.
  | { type: 'bonusGold'; side: Side; amount: number; source?: string }
  | { type: 'toHand'; cardId: string; side: Side; source?: string;
      /** A MINION recorded as a hand grant that fits the hand joins the side's combat hand pool under this uid
       *  (`handGrantUid`), so a summon-from-hand later this fight can pick it and the replay can grey it
       *  (R-HAND-GRANT-SUMMON-01, owner 2026-10-23). Absent on every other `toHand` (spells, Rubies, visual-only). */
      uid?: string;
      /** The spell whose cast gave it (`castingSpellId`), so that spell's own effect can carry the card to the hand
       *  (R-FX-REINFORCING-ALE-01). Presentation only; absent when no spell was being cast. */
      spellId?: string } // a combat effect adds a card to your hand (Arcane Weaver)
  | { type: 'handBuff'; uid: string; cardId: string; side: Side; attack: number; health: number; source?: string } // a combat effect buffs a card IN YOUR HAND — permanent (R-HAND-02, owner 2026-09-09), carried back via `playerHandBuffs`; the replay grows the hand card live
  | { type: 'hpGrant'; target: string; amount: number } // Sergeant: live HP-grant amount after each Attack-gain improvement
  | { type: 'spellProgress'; target: string; amount: number } // Archmagus Guel: on-board spell tally after a combat cast (live countdown)
  | { type: 'questTrigger'; flag: string; side: Side; from?: string; /** What this fire gave every minion in your Shop (Reinvestment, Remains): the pop-up over the badge. Presentation only. */ shop?: { attack: number; health: number } } // a completed quest / owned rune's COMBAT effect fired — `flag` maps to its badge id so the UI can pulse the node. `from` (presentation only, R-RUNE-SPIKE-FX-01): the board body the rune's effect visibly comes FROM (Hellfire's Demon, Wildfire's dying enemy, the Pitchforks Imp), where its authored hit effect launches
  // QUEST (minion keyword). Both are SILENT RIDERS (`RIDER_TYPES`): they never form or split a beat.
  // `minionQuestProgress`: `target`'s Quest counter is now `progress` (absolute), for the live card text.
  // `minionQuestComplete`: `target`'s Quest just completed (once per body); `reward` is its reward kind. An `evolve`
  // reward follows as an ordinary `ascend`; every other reward is paid at the start of the owner's next Shop.
  | { type: 'minionQuestProgress'; target: string; progress: number }
  | { type: 'minionQuestComplete'; target: string; side: Side; reward: MinionQuestReward['kind'] }
  | { type: 'questComplete'; questId: string; side: Side } // a quest completed MID-COMBAT (its objective crossed): the UI lights its node + its reward activates from this beat (see PendingCombatQuest)
  | { type: 'pummelTrigger'; source: string; side: Side; marker: string } // PUMMEL (X) fired (2026-09-21, `DAMAGE_METER_MARKERS`): the body's lifetime damage meter crossed a multiple of X and PAID OUT. `source` = the body whose meter fired, `marker` = the meter's `do` (`dealtDamageAleMeter` / `dealtDamageGoldNextTurn` / `dealtDamageGrantRandomTribe`). ONE event per PAYOUT, at most the marker's `maxPerCombat` per body per combat (default 1 — Goldvein, Maestro Lux; Han Gover 5, owner 2026-09-24): a hit crossing several multiples emits one per multiple paid, up to the cap; a meter that pays nothing (a set with no Ales) emits nothing. Emitted AFTER the `dmg` that reached X (and after the victim's `onDamaged` reactors, which `applyDamage` runs before the meter — a Target Dummy's `buff` or a Hearth Whisperer's `handBuff` can sit between) and BEFORE the payout's own events (`toHand`), so the replay plays the trigger flash on the hit and the Ale's flight follows. Presentation only — the payout is already carried by `toHand` / `playerBonusGold`.
) & { step?: number; avenge?: true; key?: string; srcCard?: string; wave?: number };
// `wave` (Fel Spikes / multi-pass echo pacing): a stable presentation tag marking which AoE PASS ("wave") an
// event belongs to. Unlike `step` — which deaths bump mid-pass (`killOrReborn` calls `nextStep`) — a wave id
// stays constant across a whole pass, so all of a pass's damage + its synchronous reactor buffs + resulting
// deaths share one id. The replay groups a contiguous same-`wave` run into ONE moment (a simultaneous volley),
// and a change in `wave` id splits the moment (a short pause between passes). Opt-in: only an effect that wraps
// a pass in `ctx.wave(fn)` stamps it, so untagged combat is byte-identical. Pure presentation metadata like
// `step` — never read by resolution, never affects outcomes.
// `key`/`srcCard` (CHOREOGRAPHER PR 23): the registry key of the minion EFFECT that emitted this event
// (`factory:<do>:<on>`) and the card that ran it — stamped by the simulator's dispatch context, exactly like
// `step`/`avenge`. Pure presentation metadata: never read by resolution, so outcomes cannot depend on it.
// This is what makes minion combat triggers (Oona's onSummon, every onAttack/onDeath/avenge) ADDRESSABLE as
// a class instead of identity-less moments the Beat Lab can only display. // `avenge`: this event was emitted by an Avenge handler (payoff for the death count hitting a threshold). Pure presentation metadata (like `step`) — never affects outcomes — so the replay can defer Avenge beats until AFTER the death's summons have deployed.

/** Which family a bounce re-cast belongs to — picks the UI def (`spell-bounce` / `ruby-bounce`). */
export type BounceKind = 'spell' | 'ruby';
/** Presentation-only provenance for a buff that is a cross-target re-cast: `from` = the uid the ORIGINAL cast
 *  landed on (the hop's source), `kind` = spell or Ruby. Optional and additive on the `buff` event. */
/** PRESENTATION-ONLY facts a buff's caller stamps on its `buff` event (resolution never reads them). `rallySpread`: the
 *  buff is the spreading Rally, drawn as the Solar Wave (R-FX-SUNMANE-WAVE-01). */
export interface BuffRider { rallySpread?: true }

export interface BounceProvenance { from: string; kind: BounceKind }

export type CombatOutcome = 'win' | 'lose' | 'draw';

/** One side's complete run-level combat context — the SAME struct for the player and the enemy. Combat is
 *  symmetric: every scaler an effect reads per-side (auras, spell power, tribe tallies, quest/rune mods, tavern
 *  tier, active tribes) lives here, so `simulate()` takes `playerState` + `enemyState` of this one type instead
 *  of the old asymmetric split (player as ~23 positional args, enemy as an `EnemyScalers` bag). The player's is
 *  built from live `RunState`; the enemy's is reconstituted from its board snapshot (a served foe) or left at
 *  defaults (the procedural threat / a synthetic board with no run economy). Build one with `combatSide(...)`.
 *  NOTE: the boards themselves stay separate positional args to `simulate` — this struct is the run-state context
 *  that rides alongside each board, the piece that used to be asymmetric. */
export interface CombatSideState {
  /** The card ids this run may DRAW from — its pinned set's pool.
   *
   *  Every random pick in combat (a Slaughter's spell, a random-minion grant, a magnetic roll) used to filter
   *  the GLOBAL `CARD_INDEX`, so a Set-1 run could be handed a Set-2 card: Badgington's Slaughter produced a
   *  Set-2 spell and Sea Urchin a Mushy (owner report 2026-07-27). Recruit-phase picks already go
   *  through `poolOf(state)`; combat simply never had the set threaded in.
   *
   *  Empty/undefined = UNRESTRICTED, which keeps `EMPTY_SIDE` (the harness, the procedural threat, tests that
   *  only care about minions) behaving exactly as before. */
  poolIds?: readonly string[];
  /** Rune of the Wild Hunt's accrued escalation, carried run-wide. The rune's text says "improve this by 3
   *  PERMANENTLY" but the counter used to start at 0 every combat (owner report 2026-08-01) — this seeds the
   *  fight with what earlier combats grew, and `playerWildHuntGrown` on the result carries it back out. */
  wildHuntGrown?: number;
  /** Set 3 WHISPERS: this side's run-wide per-Whisper improvement (Runebind's "Improve this"), by Whisper id. Seeds a
   *  combat Whisper cast (Whaloo) with the improved value; a combat cast's further improvement carries back through
   *  `ShoutCarry.whisperImprove`. Snapshot-captured, so a served Whaloo casts ITS run's Runebind. */
  whisperImprove?: Record<string, number>;
  /** Spells cast THIS recruit turn (Spirit Worgen / Runescale per-turn scalers). */
  spellsThisTurn: number;
  /** SHOP spells (R-SHOPSPELL-01: the set's Shop-spell pool, Ales included; never a Ruby, Clue/Gift or token) cast
   *  this recruit turn — Cinderchef's Rally reads it. Combat keeps it LIVE: a Shop spell cast mid-fight counts the
   *  moment it resolves (`spellResolved`). Snapshot-captured, so a served Cinderchef reads its OWNER's count. */
  shopSpellsThisTurn?: number;
  /** The FIRST spell cast this recruit turn, by id — Comet Conductor's Rally hands its side a copy. Snapshot-
   *  captured since R-SYMMETRY-01 (2026-10-13), so a served Comet Conductor copies its OWNER's first spell. */
  firstSpellThisTurnId?: string;
  /** Lifetime spells cast this run (Umbral Energy scales Dragons +N per spell; seeds the combat spell tally). */
  spellsCast: number;
  /** Deathrattles triggered this run (Forsaken tally payoffs). */
  deathrattles: number;
  /** Run-wide spell power (Skullblade etc.) folded into this side's spell grants. */
  spellPowerAtk: number;
  spellPowerHp: number;
  /** Undead Lantern aura (Lantern of Souls / Watcher) — applies to ALL of this side's Undead in combat. */
  undeadAtk: number;
  undeadHp: number;
  /** Undead buy-time Attack slice (Deathswarmer / Forsaken Weaver / Karthus) — re-added to from-base Undead. */
  undeadBuyAtk: number;
  /** Imp Aura (Fodder Feeder / Ritualist / Bane) — sizes this side's Imp summons. */
  impAtk: number;
  impHp: number;
  /** CONDUCTOR's run-wide improvement N (owner 2026-10-24), carried in so a Shout RE-FIRED mid-fight grants
   *  +(3+N)/+(3+N) of THIS side's run. A combat re-fire steps it too; the growth carries back at settle. */
  conductorBuff: number;
  /** ORCHESTRAL (R-S6-ORCHESTRAL-01): how many times this side has improved its Orchestral minions. A count, not stats. */
  orchestralImproves: number;
  /** Fodder consumed this turn (Abhorrent Horror's Start-of-Combat payoff). */
  fodderConsumedAtk: number;
  fodderConsumedHp: number;
  /** Run-wide Beast Attack aura (The Old Hunt / Pack Mentality's Attack half). */
  beastBuyAtk: number;
  /** Beasts played this recruit turn (legacy — retained for the ctx accessor + result echo). */
  beastsPlayed: number;
  /** Set 3 Spirits played this turn (Kindled Sprite's Rally). Derived from `tribesPlayed.spirit` — see `combatSide()`. */
  spiritsPlayed: number;
  /** Cards played this recruit turn, counted PER TRIBE (an all-types card counts for every tribe) — the general
   *  channel behind `beastsPlayed` / `spiritsPlayed`, read via `ctx.playedThisTurnFor(side, tribe)` (Bicycle Bob,
   *  2026-09-18). `combatSide()` keeps the two legacy scalars and this map consistent whichever one a caller sets. */
  tribesPlayed: Partial<Record<Tribe, number>>;
  /** The side's run-wide "minions of these types played this game" tallies (`RunState.tribeUnionPlays`, keyed by the
   *  sorted `+`-joined union, e.g. `beast`), frozen at combat start: nothing is played in a fight. War Colt's Rally
   *  reads it via `ctx.playedThisGameFor`. Absent = none. Rides a snapshot, so a served board pays ITS run's count. */
  tribeUnionPlays?: Readonly<Record<string, number>>;
  /** RUN-LEVEL TYPE OVERRIDES (Rune of Drakko, 2026-10-03): card id → extra tribes every copy of that card has this
   *  run. Board bodies arrive with them already stamped (`BoardMinion.addedTribes`); this map gives a body SUMMONED
   *  mid-fight from its card id the same types (`summonMinion`). Absent = no override. */
  cardTribes?: Record<string, Tribe[]>;
  /** Set 2 — lifetime Ruby casts this run. Text-only in combat: the "spell umbrella" cards (Vaultkeeper) print
   *  `spellsCast + rubyCasts`, so an ENEMY body needs its owner's value to read right (owner report 2026-09-10). */
  rubyCasts: number;
  /** Set 3 Spirits — the run's shared Reveler value at capture. Text-only in combat (the Revelers, Luminary). */
  revelerX: number;
  /** Set 2 — cards bought this recruit turn (Frenzied Excavator's Start-of-Combat scaler). Player-authoritative. */
  cardsBoughtThisTurn: number;
  /** Attachment/Magnetic aura (Scrap Herald / Banksly welds) — sizes this side's from-base Magnetics. */
  magneticAtk: number;
  magneticHp: number;
  /** Set 2 — this side's Ruby STRENGTH (the run's `rubyBonus`): the extra Attack/Health on top of a Ruby's
   *  base 1/1, so a combat-cast Ruby (Avenge / Rally / Start-of-Combat "Play a Ruby") applies the same amount
   *  the shop does. Default zero (a Ruby is 1/1). Player-authoritative today. */
  rubyBonus: { attack: number; health: number };
  /** Set 2 — the card ids of the SPELLS in this side's hand at combat start, in hand order (Vault Curator
   *  copies the left-most). Player-only in practice; the enemy side leaves it empty. Read-only in combat —
   *  the sim never mutates the run hand. */
  handSpellIds?: readonly string[];
  /** Dwarven Ales this side cast LAST shop turn (Bucky's Start of Combat scales off it). */
  alesLastTurn?: number;
  /** The side's accumulated escalating-spell bonus (Front to Back) going into this fight, so a combat cast
   *  grants what a hand cast would grant right now. Snapshot fidelity: a served enemy carries its owner's. */
  spellEscalation?: { attack: number; health: number };
  /** The LAST Shop spell this side's owner cast, by card id (Sporebat's stored spell). */
  lastSpellCastId?: string;
  /** Runesnout Archivist: the FIRST Shop spell cast on each turn an Archivist was on the board, in order.
   *  Run-level and snapshot-captured (like `lastSpellCastId`) so a served Archivist replays its own journal
   *  rather than borrowing the player's. */
  rememberedSpellIds?: string[];
  /** Rune of Spellhide: {spellId, uid} pairs re-cast at Start of Combat onto the Beast that was buffed. */
  spellhide?: { spellId: string; uid: string }[];
  /** Rune of Living Growth: the run's accrued Growth improvement, added to every combat Growth cast. */
  growthBonus?: number;
  /** Gold spent in the Shop turn that just ended — Baby Gastrid's Shout re-fired in combat scales off it
   *  (R-REALTIME-03). Snapshot-captured so a served Gastrid pays ITS run's value. */
  goldSpentThisTurn?: number;
  /** Cards played in the Shop turn that just ended: an End of Turn fired in combat repeats off it (Kringle, Striker;
   *  R-ROOMWORKS-02). Snapshot-captured so a served board pays ITS run's value. */
  cardsPlayedThisTurn?: number;
  /** Equipment left unused in the Shop turn that just ended: Shredder's End of Turn fired in combat scales off it. */
  unusedEquipment?: number;
  /** The last Shop spell cast in the turn that just ended — Recaller's Shout re-fired in combat copies it. */
  lastSpellThisTurnId?: string;
  /** Squirl Scout's run-wide snowball (`squirlScoutBuff`) — a combat re-fire improves it and grants the new value. */
  squirlScoutBuff?: number;
  /** The MINIONS in this side's hand at combat start, in hand order, with their live (buffed) stats — Rope
   *  Wrangler's Echo summons one at random, CONSUMING it (`uid` is the run hand card's uid; settle removes
   *  the summoned ones via `CombatResult.playerHandSummoned`). Player-only in practice. */
  handMinions?: readonly { uid: string; cardId: string; attack: number; health: number; keywords: readonly Keyword[]; golden: boolean;
    /** Locked in hand (Disco Dan's tier lock, Brackus's Gold lock, the Hourglass next-turn lock): buffable and
     *  readable, but no summon-from-hand may put it on the board (owner 2026-09-10). */
    locked?: boolean }[];
  /** FREE hand slots at combat start (the run's hand cap minus every card held: minions, spells AND Rubies). A
   *  minion granted to hand mid-fight joins `handMinions` for this fight only while it would fit the real hand at
   *  settle (R-HAND-GRANT-SUMMON-01). Absent (older captures): the cap of 10 minus the minions + spells listed. */
  handRoom?: number;
  /** Set 2 — Elderhorn's chosen mode(s): extra fires for this side's BEAST triggers. `beastHuntExtra` applies
   *  to Rally + Slaughter, `beastRitualExtra` to Echo (Deathrattle). Tribe-scoped by design — unlike the
   *  card-level `triggerMultiplier` (Drakko/Uron), which is board-wide. */
  beastHuntExtra?: number;
  beastRitualExtra?: number;
  /** This side's tavern tier. The player's drives token/spell generation; the enemy's drives loss-damage. */
  tier: number;
  /** This side's active tribes — the generation pool filter. */
  tribes: string[];
  /** Per-card run enchants (Fodder Aura / Eternal Knight), keyed by cardId. Player-authoritative today. */
  cardBuffs: Record<string, { attack: number; health: number }>;
  /** This side's quest/rune COMBAT modifiers (assembled `questCombatMods` output). */
  questMods: QuestCombatMods;
  /** Active, INCOMPLETE quests whose objective is a combat event (kill / summon / attack …). `simulate` tracks
   *  their live tally and, the moment one crosses its threshold MID-COMBAT, activates its reward's ongoing combat
   *  mods (merged into `questMods` so effects like Feeding Line trigger for the rest of the fight — Start-of-Combat
   *  rewards, already past, don't retro-fire) and emits a `questComplete` (+ `toHand` for a card reward) event.
   *  Player-authoritative; the actual completion + grant still settles in the reducer. Omitted when none. */
  pendingQuests?: PendingCombatQuest[];
}

/** A player quest that may complete DURING combat (its objective counts combat events). Threaded into
 *  `simulate` via `CombatSideState.pendingQuests`; see the field doc. */
export interface PendingCombatQuest {
  questId: string;
  /** The combat objective event this quest counts (attack / summonCombat / slaughter / slaughterKeyword). */
  event: QuestObjectiveEvent;
  /** Threshold to complete. */
  count: number;
  /** Tribe filter on the objective, if any (e.g. Feeding Line: kill with BEASTS). */
  tribe?: Tribe;
  /** Progress already accrued before this combat. */
  progress: number;
  /** The reward's ONGOING combat mods to fold into `questMods` on completion (Feeding Line → `{feedingLine:true}`).
   *  Only ongoing-trigger flags do anything mid-fight; Start-of-Combat / non-combat mods are harmless no-ops. */
  mods?: QuestCombatMods;
  /** A card the reward grants — flown to hand (`toHand`) on completion for the live visual. */
  rewardCardId?: string;
}

/** Combat-resolution flags that are genuinely player-only one-fight overrides (runes), not per-side run state. */
/** TAG-TEAM (Versus Duos, owner 2026-10-25): a side's SECOND board and its own run context. It steps in when the
 *  side's first board is wiped (see `CombatConfig.reserve`). */
export interface CombatReserve {
  board: BoardMinion[];
  state: CombatSideState;
}

/** TAG-TEAM result channel: per side, the carry-backs of each team member that fought (index = member: 0 the first
 *  board, 1 the reserve), and the event index at which each reserve stepped in. Present only when `reserve` was set. */
export interface CombatTagTeam {
  members: Partial<Record<Side, CombatCarryBacks[]>>;
  /** Index into `events` of each side's `tagIn` (absent = the reserve never stepped in). */
  tagInAt: Partial<Record<Side, number>>;
}

export interface CombatConfig {
  /** Pre-emptive Assault (attack-first-next): the player's board strikes first this fight. PER SIDE since
   *  R-SYMMETRY-01 (2026-10-13): `enemyAttacksFirst` is the same option for the enemy board. Both set = they cancel
   *  and the normal first-attacker rule decides. (Whether a served snapshot may CARRY it is a separate, run-level
   *  policy — R-PREEMPTIVE-PLAYER-01 keeps it off recorded boards.) */
  playerAttacksFirst?: boolean;
  /** Pre-emptive Assault for the ENEMY side (see `playerAttacksFirst`). */
  enemyAttacksFirst?: boolean;
  /** THE TIE-BREAK SIDE (R-SYMMETRY-01, 2026-10-13). Combat is symmetric; the only thing the two labels decide is
   *  the order of things that happen to both sides at once: which board mints its combat uids first, which side's
   *  Start-of-Combat pass runs first, the order of a board-wide spray, which side's random hand grants draw from
   *  the fight's main RNG stream, and which side "heads" names on the seeded first-attacker coin. Default
   *  `player` — the order every recorded fight was resolved in. The mirror test resolves the swapped fight with
   *  `firstSide: 'enemy'` and requires an identical fight up to the side swap. */
  firstSide?: Side;
  /** TAG-TEAM (Versus Duos, owner 2026-10-25, R-DUOS-TAGTEAM-01): a side's second board. When that side's board is
   *  wiped (and the fight is not over), the reserve steps in against the survivors: its own run context, its own
   *  Start of Combat, its own carry-backs (`CombatResult.tagTeam`). Absent = an ordinary fight, byte-identical. */
  reserve?: Partial<Record<Side, CombatReserve>>;
  /** Rallying Offensive: the player's Rally triggers fire twice this fight. LEGACY (2026-10-07): the live channel is
   *  the per-side `QuestCombatMods.rallyDouble`; this flag is still honoured (OR-ed in) for old callers. */
  playerRallyDouble?: boolean;
  /** TUTORIAL ONLY: force the enemy's FIRST attack to target the player minion with this card id, if one is
   *  alive — so a scripted lesson (e.g. "the enemy kills your T-Rex, watch its Echo fire") lands no matter
   *  where the player placed it. Ignored in every real run; targeting is otherwise random. */
  forceEnemyFirstTargetCard?: string;
  /** AUDIT ONLY (the real-time stats audit, 2026-10-14): called at every resolution-step boundary, and once more
   *  after the last event, with the number of events logged so far and the LIVE boards. Lets a test check that the
   *  replay's fold of the log so far (`computeFrame`) shows exactly the engine's stats at that moment. Read-only:
   *  a probe must never mutate what it is handed. The count is BEFORE the opening cast beats are unshifted (see
   *  `simulate`), so a caller offsets it by `events.length - lastCount`. Never set in a real run. */
  probe?: (eventCount: number, boards: Readonly<Record<Side, readonly Minion[]>>) => void;
}

/** See `CombatResult.enemyScalers`. */
export interface EnemyScalers {
  spellPower: { attack: number; health: number };
  spellsThisTurn: number;
  /** Shop spells the served run cast on its capture turn (Cinderchef's live text on a served board). */
  shopSpellsThisTurn?: number;
  beastsPlayed: number;
  deathrattles: number;
  conductorBuff: number;
  /** Orchestral improves so far (a count). Absent = none, or a fight recorded before 2026-12-30. */
  orchestralImproves?: number;
  spellsCast: number;
  rubyCasts: number;
  spiritsPlayed: number;
  /** Per-tribe cards played on the capture turn (Bicycle Bob's live text on a served board). */
  tribesPlayed: Partial<Record<Tribe, number>>;
  /** The side's run-wide "played this game" tallies (War Colt, Cascades Beasts 2026-11-29). Absent = none. */
  tribeUnionPlays?: Readonly<Record<string, number>>;
  revelerX: number;
  impAura: { attack: number; health: number };
  fodderConsumed: { attack: number; health: number };
  undeadBuyAtk: number;
  cardBuffs: Record<string, { attack: number; health: number }>;
  alesLastTurn: number;
  lastSpellCastId?: string;
  rememberedSpellIds: readonly string[];
  spellEscalation: { attack: number; health: number };
  growthBonus: number;
  /** Set 3 Whispers: the served board's run-wide Whisper improvement (its Tolan / Whaloo print its own Runebind). */
  whisperImprove?: Record<string, number>;
  rubyBonus: { attack: number; health: number };
}

/**
 * ONE side's settle-time carry-backs, side-agnostic — the SAME computation `simulate` runs for the player
 * (spread onto the legacy `player*` fields, field for field: `deathrattles` → `playerDeathrattles`,
 * `handGrants` → `playerHandGrants`, …) and, mirrored, for the enemy (`CombatResult.enemyCarry`). Added
 * 2026-09-15 for eight-seat self-play, where BOTH sides of a pair are live runs and the `enemy` seat must
 * settle with what it earned. The shipped run loop keeps reading the `player*` fields; nothing there moved.
 *
 * NO KEPT ASYMMETRIES (owner ruling 2026-10-13, R-SYMMETRY-01: "both sides are equal in what's captured,
 * represented, buffed etc. they should be 1:1 exact"). Both halves are the same LIVE computation: Pack
 * Mentality grows and ticks on either side, Blood Trail marks either side, an enemy Grim reads its live tally,
 * enemy spell power / Imp Aura / per-card stacks grow mid-fight, and the enemy's grants emit their side-tagged
 * events. The one ordering tie-break (`CombatConfig.firstSide`) is not an asymmetry of rules.
 */
export interface CombatCarryBacks {
  /** Deathrattles this side fired this combat (doubler re-fires included) — `playerDeathrattles`. */
  deathrattles: number;
  /** Rally triggers this side fired, doubler re-fires included — `playerRallies`. */
  rallies?: number;
  /** Shout (Battlecry) fires this side triggered in combat — one per `battlecryTriggered` emit, so Drakko repeats,
   *  Ryme / Dawnclaw / Sovereign re-fires and parting cries each count — `playerShoutFires`. */
  shoutFires?: number;
  /** The "when you trigger N Shouts" rune meters after this fight (`QuestCombatMods.shoutMeters` advanced by the
   *  side's Shout fires, payouts already in `handGrants`) — `playerShoutMeters`. Settle writes the ticks back. */
  shoutMeters?: { sourceId: string; tick: number }[];
  /** Imps this side summoned — `playerImpsSummoned`. */
  impsSummoned?: number;
  /** This side's minions that DIED (raw entity deaths; a Rise re-slot does not count) — `playerDeaths`. */
  deaths: number;
  /** cardIds of this side's minions still alive at combat end — `playerSurvivorCardIds`. */
  survivorCardIds?: string[];
  /** The OTHER side's minions this side put down — the mirror of `enemyDeaths` (for the player) . */
  foeDeaths: number;
  /** Flash: the first / last foe body this side killed — `playerFirstKill` / `playerLastKill`. */
  firstKill?: string;
  lastKill?: string;
  questTally?: CombatResult['playerQuestTally'];
  questEvents?: CombatResult['playerQuestEvents'];
  beastBuyAtkGain?: number;
  beastBuyHpGain?: number;
  /** Pack Mentality's progress toward its next step after this fight (either side; absent without the quest). */
  beastScaleProgress?: number;
  summonBonus: NonNullable<CombatResult['playerSummonBonus']>;
  hpGrantBonus?: CombatResult['playerHpGrantBonus'];
  spellProgress?: CombatResult['playerSpellProgress'];
  damageMeters?: CombatResult['playerDamageMeters'];
  ascendCount?: CombatResult['playerAscendCount'];
  minionQuests?: CombatResult['playerMinionQuests'];
  permaBuffs?: CombatResult['playerPermaBuffs'];
  permaKeywords?: CombatResult['playerPermaKeywords'];
  handGrants?: string[];
  handBuffs?: CombatResult['playerHandBuffs'];
  rubyGrants?: number;
  /** Random-type Rubies (Kobe's Pummel, a combat-cast Ruby Shipment) — the drawn ids, in draw order. */
  rubyGrantIds?: string[];
  nextTurnSpellCopies?: number;
  rubyBonusGain?: { attack: number; health: number };
  rubyMints?: number;
  handSummoned?: readonly string[];
  beastExtraGain?: { hunt: number; ritual: number };
  tavernBuyGain?: { attack: number; health: number };
  tavernBuyGainSources?: Record<string, { attack: number; health: number }>;
  wildHuntGrown?: number;
  spellPower?: { attack: number; health: number };
  cardBuffs?: { cardId: string; attack: number; health: number }[];
  fodderGrants?: number;
  fodderSchedule?: number[];
  deferredBattlecries?: { cardId: string; golden: boolean; uid?: string }[];
  shoutCarry?: ShoutCarry;
  maxGoldGain?: number;
  bonusGold?: number;
  freeRolls?: number;
  guaranteedAttachments?: number;
  spellsCast?: number;
  spellEscalationGain?: { attack: number; health: number };
  discoverCasts?: string[];
  nextShopBuff?: { attack: number; health: number };
  undeadBuyAtkGain?: number;
  slaughterCopy?: string;
  undeadAuraGain?: { attack: number; health: number };
  /** Starform growth earned this fight (Set 3 design pass: Rune of the Heralding Star, Stellar Echoes' graft …), per
   *  source. The Starform is a SHOP token, so it lands when the Shop exists again (the sanctioned Starform deferral):
   *  settle applies it through `buffStarform`, AFTER the deferred Shop-only Shouts (a combat Star Seed's creation). */
  starformGain?: { source: string; attack: number; health: number }[];
  impBuffGain?: { attack: number; health: number };
  hoardGain?: { attack: number; health: number };
  rightmostSlotBuff?: { attack: number; health: number };
  beastialSwarmLevel?: number;
  packcraftLevel?: { attack: number; health: number };
  boardBuffGain?: { attack: number; health: number };
  magneticBuffGain?: { attack: number; health: number };
  fodderBuffGain?: { attack: number; health: number };
  /** ANCIENTS (Warden's Fortune / Genesis): the cardId of each friendly minion whose Ward BROKE this fight, in
   *  order (one entry per break; a Resilient Ward's downgrade is not a break). Only when `ancientTrackWardBreaks`. */
  wardBreaks?: string[];
  /** ANCIENTS (Warden's Genesis): the break window after this fight (`QuestCombatMods.ancientWardCopy`). */
  wardWindow?: string[];
  /** ANCIENTS (Risen's Fortune): friendly Rises this fight (only when `ancientCountRises`). */
  rises?: number;
  /** ANCIENTS (Risen's Time): friendly minions summoned this fight (only when `ancientCountSummons`). */
  summonsMade?: number;
  /** ANCIENTS (Albus's War): the side's lifetime hero-Pummel tally after this fight (only when `ancientPummel`). */
  ancientPummelDealt?: number;
  /** ANCIENTS (Hunch's Death): the spell improvement this fight's Avenges granted (only when `ancientAvengeSpells`). */
  ancientSpellImproved?: { attack: number; health: number };
  /** ANCIENTS (Frank's War): Clearance stacks this fight's Avenges gained (only when `ancientClearanceStacks`). */
  ancientClearanceStacks?: number;
  /** ANCIENTS (Nadja's Death): max-Gold Avenge fires this fight (Rune of Fury's included; only when `ancientMaxGoldAvenge`). */
  ancientMaxGoldFires?: number;
  /** ANCIENTS (Underdweller's War): every true death this fight, both sides, in order (only when `ancientGraves`). */
  ancientGraves?: AncientGrave[];
  /** ANCIENTS (Gorun's Fortune): the running attack count after this fight (only when `ancientAttackGold`). */
  ancientAttackGoldTick?: number;
  /** ANCIENTS (Cindy's War): the run uids of the Engraved bodies the Start-of-Combat gild made Gilded. They stay Gilded. */
  ancientGildKept?: string[];
}

/** ANCIENTS (Underdweller's War): a minion as it died. `own` = it fought on the side that carries this record home (so the
 *  record is the same from either seat: R-SYMMETRY-01). */
export interface AncientGrave { cardId: string; own: boolean; attack: number; health: number; keywords: Keyword[] }

/** One side's hero damage, itemized (`CombatResult.damageBreakdown` / `enemyDamageBreakdown`). */
export interface DamageBreakdown {
  /** The STRIKING side's tavern tier (the opponent's on the player's loss, the player's own on the mirror). */
  oppTier: number;
  /** Each surviving minion's tier on the striking side, in board order (left to right). A token counts 1. */
  survivorTiers: number[];
  /** The same survivors' combat uids, index-aligned with `survivorTiers`, so the presentation can pulse each one's
   *  own tier badge. Absent on results recorded before 2026-09-28. */
  survivorUids?: string[];
}

export interface CombatResult {
  /** This result is the ENEMY seat's mirrored view (`mirrorForEnemySeat`): `initial` AND every event's `side` are
   *  swapped to that seat's perspective. Absent on a canonical result, and on a mirror stored before 2026-10-14
   *  (its event sides unflipped; `ownSeatPerspective` repairs it on read). */
  sidesMirrored?: true;
  events: CombatEvent[];
  result: CombatOutcome;
  /** The ENEMY side's carry-backs, mirrored from the same computation that fills the `player*` fields (see
   *  `CombatCarryBacks`). Optional like every non-core field (hand-built test fixtures). The shipped run loop
   *  ignores it; the balance bot's seat runner settles the `enemy` seat from it. */
  enemyCarry?: CombatCarryBacks;
  /** TAG-TEAM fights only (`CombatConfig.reserve`): each team member's carry-backs and when each reserve stepped in. */
  tagTeam?: CombatTagTeam;
  /** VERSUS DUOS: this is one team member's view (`duosMemberView`): 0 = its board fought first, 1 = it was the reserve.
   *  The `player*` carry-backs are that member's own; the events and the outcome are the team's. */
  duosMember?: number;
  /** VERSUS DUOS: every seat's board as it was locked for this round, by REAL seat (p1..p4; perspective-free, so a
   *  mirror carries it unchanged). The rail's per-seat history and the hand-off presentation read the teammate board
   *  here even when it never stepped in. */
  duosBoards?: Partial<Record<'p1' | 'p2' | 'p3' | 'p4', BoardMinion[]>>;
  /** VERSUS DUOS: which seat of each team fought FIRST this round (team a = p1 / p2, team b = p3 / p4). */
  duosFirst?: { a: 'p1' | 'p2'; b: 'p3' | 'p4' };
  /** The enemy board's run-level scalers at combat start (from its snapshot) — so the UI can render an ENEMY
   *  Grim / Taragosa / Pack Leader / Runescale / Vaultkeeper / Chef Raag / … card at the OPPONENT's value, not
   *  the current player's. Absent for the procedural threat / when nothing scaled. Mirrors the values threaded
   *  into `simulate` on the enemy `CombatSideState` and used per-side by the combat effects.
   *
   *  PARITY PASS (owner report 2026-09-10, an enemy Vaultkeeper printing its base +2/+2): this used to be a
   *  hand-picked FIVE of the side's ~35 fields, so every other run-scoped text input fell back to base on the
   *  foe side. It now carries every run-level value the live-text chain reads. Add a field here, in
   *  `enemyScalersOf` (simulate.ts) and in `Unit.tsx` together. */
  enemyScalers?: EnemyScalers;
  /** Resolve the player loses on defeat (handoff A.3 step 9). 0 otherwise. */
  playerDamage: number;
  /** The itemized contributions behind `playerDamage` — the opponent's tavern tier plus one entry per
   *  surviving enemy minion. Present only on a loss. The defeat animation tallies THESE so the counter it
   *  shows and the hit that lands can never be two different numbers; it used to recompute them from
   *  `nextOpponent()` and the replay frame, which can disagree with what the fight actually used.
   *  Sums to `playerDamage` (before the run loop's round cap). */
  damageBreakdown?: DamageBreakdown;
  /** The itemized contributions behind `enemyDamage`: the mirror of `damageBreakdown` for a WIN (the player's own
   *  tavern tier as `oppTier`, the striking side's term, plus one entry per surviving PLAYER minion, left to right).
   *  Present only on a win. The hero damage formation (owner ask 2026-09-28) shows THESE, so a winning blow no
   *  longer has to rebuild its contributions from the replay frame. Sums to `enemyDamage` (before the round cap). */
  enemyDamageBreakdown?: DamageBreakdown;
  /** The round's loss-damage cap, stamped by the RUN LOOP (not `simulate`, which does not know the round). Absent
   *  when the round is uncapped (round 16 on), and on a result recorded before 2026-09-28. Presentation reads it to
   *  show the "Damage capped" beat; the settle keeps applying `lossDamageCap` itself. */
  damageCap?: number;
  /** The player's loss damage BEFORE the round cap (after a Practice-bot multiplier), stamped by the run loop right
   *  before it caps `playerDamage`. Absent on a win and on results recorded before 2026-09-28. */
  playerDamageUncapped?: number;
  /** Damage the ENEMY side takes on ITS loss — the exact mirror of `playerDamage`, by the same formula.
   *  Unused by a single-player run (the enemy has no Resolve pool); the lobby needs both sides' damage out of
   *  ONE authoritative fight, since resolving it twice with the sides swapped can disagree.
   *
   *  OPTIONAL like every other non-core result field: dozens of tests build partial `CombatResult` fixtures,
   *  and making a lobby-only number required would tax all of them for nothing. Absent = 0. */
  enemyDamage?: number;
  /** VERSUS (owner 2026-10-26, R-VERSUS-HEALTH-01): this seat's Health and Armor once the round settled (Duos: its
   *  TEAM's shared pool), stamped by the authoritative resolver. The run lands its pools on these when the fight
   *  settles, so every client agrees with the server. Absent outside Versus and on a Versus result recorded before
   *  2026-10-26 (the hearts era: nothing to land). */
  versusVitals?: { health: number; armor: number };
  /** Player-side Deathrattles that fired this combat — the run loop accumulates these into the run-wide
   *  "this game" count Grim reads. */
  playerDeathrattles: number;
  /** Player-side minions that DIED this combat — a raw entity-death count (Rise re-slots don't count) feeding the
   *  Undead `friendlyDeath` quest objective. Unlike `playerDeathrattles` this does NOT scale with echo doublers.
   *  Optional for back-compat with hand-built test fixtures (missing → 0). */
  playerDeaths?: number;
  /** Player Rally (on-attack) triggers this combat, incl. doubler re-fires (Law of Teeth / Rallying Offensive /
   *  Infinite Assembly / Spark Permit) — feeds the `rally` quest objective. Optional (missing → 0). */
  playerRallies?: number;
  /** Imps the player summoned this combat (Imp King / Brood Matron / Pit Without End / Contract Rewrite) — feeds
   *  the `summonImp` objective. Optional (missing → 0). */
  playerImpsSummoned?: number;
  /** cardIds of the player minions still ALIVE at combat end — Gravetwin reads this to fire its copied Echo next
   *  shop only when it survived. Absent when nothing survived. */
  playerSurvivorCardIds?: string[];
  /** Enemy-side minions that died this combat — Cassen's Collision banks these toward "kill 5 enemy
   *  minions → get a top-type minion" (the run loop accumulates them). */
  enemyDeaths: number;
  /** Flash: the cardId of the FIRST and LAST enemy minion the player killed this combat. Identity, not a
   *  count — `enemyDeaths` already carries the count, and Flash needs to know WHICH body it was. Absent when
   *  nothing died. Player-perspective like every other `player*` carry-back. */
  playerFirstKill?: string;
  playerLastKill?: string;
  /** Combat-phase quest tallies for this fight — fed to the active quests in settleCombat (+N, tribe-narrowed).
   *  `attack` / `summonCombat` / `slaughter` are the player-side totals; the `*ByTribe` maps break each down by
   *  the acting/summoned minion's tribe (dual-types count for both) so "with Beasts" objectives resolve. The
   *  Echo (Deathrattle) objective reuses `playerDeathrattles`. Absent when nothing tallied. */
  playerQuestTally?: {
    attack: number;
    summonCombat: number;
    slaughter: number;
    /** The Red Trail: Slaughter-KEYWORD triggers (a kill by a minion with an on-kill effect). Tribe-agnostic. */
    slaughterKeyword: number;
    attackByTribe: Partial<Record<Tribe, number>>;
    summonCombatByTribe: Partial<Record<Tribe, number>>;
    slaughterByTribe: Partial<Record<Tribe, number>>;
    /** Σ positive +Attack/+Health granted to a PLAYER minion in combat, per tribe — so the `tribeStats` quest
     *  ("Give Dragons N total stats": Skybound Pact / Taragosa's Inheritance) counts combat buffs, not just recruit. */
    statGainByTribe: Partial<Record<Tribe, number>>;
  };
  /** Pack Mentality: its Attack LEVEL grown this combat (stepAttack × improves). Since 2026-09-28 (R-AURA-03)
   *  settle folds it into the quest's level only — never into run-wide Beast stats. Absent if 0. (The name is
   *  legacy: it once fed the retired run-wide `beastBuyAtk` channel.) */
  playerBeastBuyAtkGain?: number;
  /** Pack Mentality: its Health LEVEL grown this combat (stepHealth × improves) — folded into the quest's level
   *  at settle (R-AURA-03). Absent if 0. */
  playerBeastBuyHpGain?: number;
  /** Pack Mentality: the leftover Beast-summon progress after this combat's live growth — written back onto the
   *  scaling aura so the countdown continues next fight (the magnitude grew live, so settle skips re-growing it). */
  playerBeastScaleProgress?: number;
  /** Step-tagged timeline of combat quest-objective ticks (one per increment) so the UI can LIVE-TICK quest
   *  progress during the replay: an entry with `step` ≤ the replay's current step is already counted. `tribes`
   *  narrows tribe-scoped objectives ("…with Beasts"); deathrattle (Echo) entries carry no tribe. */
  playerQuestEvents?: { step: number; kind: 'attack' | 'summonCombat' | 'slaughter' | 'slaughterKeyword' | 'deathrattle' | 'friendlyDeath' | 'rally' | 'summonImp'; tribes: Tribe[] }[];
  /** Starting rosters, for the UI to render before replaying the log. */
  initial: { player: MinionSnapshot[]; enemy: MinionSnapshot[] };
  /** Everything the DEFERRED odds probe needs to re-run this matchup (perf audit 2026-08-01: the 200 Monte
   *  Carlo sims used to run synchronously inside `faceOmen` — ~10 ms on the End Turn click, 2-3 dropped
   *  frames at 240 Hz, feeding nothing but a display bar). The reducer now stashes the sim inputs here —
   *  plain serializable data, so a mid-combat save/resume can still compute — and the UI runs the probe in
   *  idle time after the combat transition (see `computeCombatOdds` in @game/sim). Same seeds → identical
   *  numbers to the old inline path. */
  oddsInput?: {
    player: BoardMinion[];
    enemy: BoardMinion[];
    playerState: CombatSideState;
    enemyState: CombatSideState;
    config: CombatConfig;
    /** Whose odds these are (R-ODDS-ALL-MODES-01): absent / 'player' = simulate's `player` side; 'enemy' = the seat that
     *  fought as simulate's `enemy` (a Versus p2, Duos team B), so the probe reads every sim from that chair. */
    perspective?: 'player' | 'enemy';
    /** A multiplier the real fight applied to the viewer's LOSS damage before the round cap (Practice bots,
     *  `practiceBotDamageMult`). Absent = 1. */
    lossDamageMult?: number;
  };
  /** Per-instance state to persist on the run board after combat, keyed by the board
   *  card's uid (Kennelmaster's Avenge-improved summon bonus). Only entries that changed. */
  playerSummonBonus?: { sourceUid: string; bonus: number }[];
  /** Sergeant's Deathrattle HP-grant bonus after this combat, keyed by board card uid — the seeded value
   *  plus any improvements from Attack gained in combat. Persisted to the run board so the improvement is
   *  permanent across fights (only minions whose bonus is > 0). */
  playerHpGrantBonus?: { sourceUid: string; bonus: number }[];
  /** Archmagus Guel's on-board spell tally after this combat, per board card uid — the seeded value plus this
   *  combat's spell casts (spells cast WITH him on board count too, matching the recruit half). Persisted to
   *  the run board so his per-instance improvement is permanent. */
  playerSpellProgress?: { sourceUid: string; progress: number }[];
  /** Tara's stat-grant tally this combat, per board card uid — accumulated onto `ascendProgress` and, at the
   *  threshold, transformed to its ascend form in settleCombat. */
  playerAscendCount?: { sourceUid: string; count: number }[];
  /** QUEST (minion keyword): each tracking body's counter after this combat, per board card uid (seeded value plus
   *  this fight's ticks; a body that died reports what it counted before dying, with `died` set, a Rise or Rebirth included). The settle
   *  writes it back and pays. */
  playerMinionQuests?: { sourceUid: string; progress: number; died?: true }[];
  /** The Pummel bodies' (Han Gover, Goldvein) LIFETIME "damage this minion has dealt" tally after this combat,
   *  per board card uid: the seeded run-card value plus this fight's landed hits (a dead body reports too — it
   *  is still on the run board). The settle writes it back whole, so the shop reads `total mod X` and the next
   *  fight seeds from it (carry-over ruling 2026-09-21). */
  playerDamageMeters?: { sourceUid: string; total: number }[];
  /** Permanent stats a minion keeps from this combat, keyed by the recipient's board card uid — applied
   *  to the run board after combat, win or lose. Two sources: Flowing Monk's overflow gift (`engraved:
   *  false` — a one-off gift to a non-EG carrier) and Engraved minions keeping their own combat gains
   *  (`engraved: true` — native EG like Gnasher/Flowing-Monk-recipient, or EG granted at Start of Combat
   *  by Taurus). `engraved` only drives the inspect-panel source label; the stats apply either way. */
  playerPermaBuffs?: { sourceUid: string; attack: number; health: number; engraved: boolean; ruby?: boolean; /** The ledger line the run card should print (Kindled Sprite's own permanent Rally); absent = the legacy Engraved / Flowing Monk label. */ label?: string }[];
  /** ENGRAVED KEYWORDS (owner 2026-10-21, R-ENGRAVE-03): the keywords each Engraved board card's PRIMARY combat body
   *  gained this fight (see `ENGRAVE_KEEPS_KEYWORDS`), in gain order, keyed by the run board card uid. Applied to the
   *  run board after combat, win or lose, dead or alive; a keyword the card already holds is not added twice. */
  playerPermaKeywords?: { sourceUid: string; keywords: Keyword[] }[];
  /** Card ids the player's combat deathrattles grant to the hand after combat (Arcane Weaver). */
  playerHandGrants?: string[];
  /** Balance 9/23: combat Shout fires (see `CombatCarryBacks.shoutFires`) — the cross-phase Shout tally's combat half. */
  playerShoutFires?: number;
  /** Balance 9/23: the Shout-tally rune meters' ticks after this fight (see `CombatCarryBacks.shoutMeters`). */
  playerShoutMeters?: { sourceId: string; tick: number }[];
  /** R-HAND-02: buffs a combat effect gave cards IN THE HAND — applied to the run hand at settle, permanently.
   *  `source` is the combat uid of the granting body (for the inspect label). */
  playerHandBuffs?: { uid: string; attack: number; health: number; source?: string; /** The ledger label, when the gain is not one body's grant: an Engraved hand copy's kept gain carries its original source label (R-GRIFF-ENGRAVED-01, R-ENGRAVE-05). */ label?: string }[];
  /** Set 2 — Rubies to mint into the hand after combat (Rikk / Gemline "Get N Rubies" in combat). Minted with
   *  the run's live `rubyBonus` at settle, so they match a shop-minted Ruby. */
  playerRubyGrants?: number;
  /** RANDOM Rubies gained in combat (owner Ruby batch 2026-09-24: Kobe's "Pummel (15): Get a random Ruby") — the
   *  TYPE of each, drawn in combat with the seeded RNG from `RUBY_TYPE_IDS`, so the replay's `toHand` shows the
   *  real Ruby. Minted at settle with the run's live Ruby strength, exactly like `playerRubyGrants`. */
  playerRubyGrantIds?: string[];
  /** Set 2 — Ruby STRENGTH gained this combat (Veinbreaker "Avenge: buff your Rubies +X/+Y"). Applied to the
   *  run's `rubyBonus` at settle (grows held + future Rubies). */
  playerRubyBonusGain?: { attack: number; health: number };
  /** Set 2 — Rubies a combat-refired "get N Rubies" Shout minted; settle runs the run's real `mintRubies`. */
  playerRubyMints?: number;
  /** Hand-card uids a combat effect SUMMONED out of the hand (Rope Wrangler's Echo) — settle removes them
   *  from the run hand: the minion fought, so it is spent whether it lived or died. */
  playerHandSummoned?: readonly string[];
  /** Set 2 — Demon Horse: a Rally that permanently buffs SHOP minions. A Rally fires in COMBAT, but the tavern
   *  buff is run state, so it can only reach the run through a carry-back like every other combat→run effect
   *  (Ruby strength, spell power, the Undead aura). Applied to `tavernBuyBonus` at settle — the Staff of Guel
   *  channel, per the owner's rule that "give minions in the Shop" means permanent, not just this shop. */
  playerTavernBuyGain?: { attack: number; health: number };
  /** PROVENANCE of `playerTavernBuyGain`, by source name (a rune — "Rune of Reinvestment", "Rune of Remains" —
   *  or the body whose effect raised it). Sums to `playerTavernBuyGain`. The run keeps the per-source ledger
   *  (`tavernBuyBonusSources`) so every shop stat names where it came from (owner ask 2026-09-10). */
  playerTavernBuyGainSources?: Record<string, { attack: number; health: number }>;
  /** Rune of the Wild Hunt: the escalation the player's side ended the fight with — written back to the run
   *  so the next combat's first Beast attack continues from it instead of restarting at the base step. */
  playerWildHuntGrown?: number;
  /** Set 2 — Mushy Echoes that fired this combat: how many next-turn first-spell copies to queue. */
  playerNextTurnSpellCopies?: number;
  /** Rune of the Trophy: the card id of the first friendly minion to Slaughter this combat — a plain copy is
   *  conjured to hand in settleCombat ("get a copy of it next Shop"). Absent when no Slaughter fired. */
  playerSlaughterCopy?: string;
  /** Permanent run-wide spell-power gain from this combat (Skullblade's Deathrattle: +Attack to your
   *  spells). Summed across all firings; applied to the run's `spellBonus` in settleCombat. Absent if 0. */
  playerSpellPower?: { attack: number; health: number };
  /** Permanent run-wide card-type buffs from this combat (Grave Knit's death: all Grave Knits +3/+2).
   *  One entry per (cardId) accrued; applied via the run loop's run-wide card-type buff in settleCombat. */
  playerCardBuffs?: { cardId: string; attack: number; health: number }[];
  /** Fodder to queue into the next tavern from this combat (Burial Imp's Deathrattle). A count of
   *  `fred` tokens; pushed onto `pendingTavern` in settleCombat. Absent if 0. */
  playerFodderGrants?: number;
  /** Fodder scheduled across the next several shops from this combat (Pit Supplier's Avenge): `[i]` = Fodder for
   *  the shop `i` from now. Merged into `fodderSchedule` in settleCombat. Absent if none. */
  playerFodderSchedule?: number[];
  /** Economy Battlecries Ryme re-fired in combat (Soulfeeder's Fodder, Hoarder's Gold, Demonic Anomaly's shop
   *  buff, gain-a-minion) — recorded here (cardId + its golden state) and replayed through the real recruit
   *  factory in settleCombat, where they have full RunState access. Combat-meaningful Battlecries (summon /
   *  buff / discover / grant-keyword / spell-power) run in combat instead and are NOT listed here. */
  playerDeferredBattlecries?: { cardId: string; golden: boolean; uid?: string }[];
  /** Run-state grants from Shouts that resolved LIVE in combat (R-REALTIME-03) — see `ShoutCarry`. */
  playerShoutCarry?: ShoutCarry;
  /** Free shop rerolls banked from this combat (Gryphon's on-damaged). Added to `freeRolls` in settleCombat. */
  playerFreeRolls?: number;
  /** Moe: number of upcoming shops that must contain a guaranteed Magnetic offer. Added to the run's counter. */
  playerGuaranteedAttachments?: number;
  /** Permanent max-Gold increase from this combat (Soulsman's Avenge). Applied to `maxEmbers` in
   *  settleCombat. Absent if 0. */
  playerMaxGoldGain?: number;
  /** Bounty Bot: one-time Gold to add to the next shop (→ bonusEmbersNextTurn in settleCombat). */
  playerBonusGold?: number;
  /** Spells the player cast IN this combat (Taragosa's Growth). Added to the run's `spellsCast` in
   *  settleCombat — so combat casts permanently improve spell-count payoffs (Archmagus Guel). Absent if 0. */
  playerSpellsCast?: number;
  /** Discover spells cast mid-combat (by card id, one entry per cast). Settle re-derives each spell's
   *  Discover spec and queues it, so the player picks in the next shop — the modal can't open in a fight. */
  playerDiscoverCasts?: string[];
  /** Shop-buff spells cast mid-combat: a one-time buff for the NEXT shop (the `nextShopBuff` channel). */
  playerNextShopBuff?: { attack: number; health: number };
  /** Front to Back improved itself during this combat (Quil casting it). Added to the run's
   *  `frontToBackBonus`/`frontToBackBonusH` in settleCombat: the buff the cast handed out was temporary, but
   *  the SPELL keeps what it learned (owner ruling 2026-08-07). Absent if 0. */
  playerSpellEscalationGain?: { attack: number; health: number };
  /** Permanent Undead Attack bonus from this combat (Karthus on-kill). Stacks into `undeadBuyAtk` and is
   *  also applied to existing run-board Undead immediately after combat. Absent if 0. */
  playerUndeadBuyAtkGain?: number;
  /** Elderhorn refired in combat: extra fires for BEAST triggers (`hunt` → Rally/Slaughter, `ritual` → Echo).
   *  Reads live for the REST of this fight too; settle stacks the player half into the run. */
  playerBeastExtraGain?: { hunt: number; ritual: number };
  /** Permanent Undead AURA gained this combat (Watcher casting Lantern of Souls: +Attack/+Health to your
   *  Undead everywhere). Added to `undeadAttackBonus`/`undeadHealthBonus` in settleCombat — the same channel a
   *  shop-cast Lantern uses. Absent if 0/0. */
  playerUndeadAuraGain?: { attack: number; health: number };
  /** Starform growth earned this fight, per source (the `starformGain` carry-back): applied at settle through
   *  `buffStarform` when a Starform stands in the Shop (none = nothing, as in the Shop). */
  playerStarformGain?: { source: string; attack: number; health: number }[];
  /** Permanent Imp buff gained this combat (Imp King Deathrattle, Brood Matron Avenge) — added to
   *  RunState.impBuff so future Imps inherit it. Absent if 0/0. */
  playerImpBuffGain?: { attack: number; health: number };
  /** Cindara's Hoard: the improvement her Whelps GAINED this combat (+2/+2 per Avenge (4) fire). Added to
   *  `RunState.hoardWhelpBuff` at settle, so the next fight's Whelps open at the size the last one left them.
   *  Absent if 0/0 — a fight where the Avenge never reached 4 deaths banks nothing. */
  playerHoardGain?: { attack: number; health: number };
  /** Permanent right-most Shop-slot buff earned this combat (Right Hand Hank's Echo) — added to
   *  RunState.rightmostSlotBuff so the next shop's right-most offer carries it. Absent if 0/0. */
  playerRightmostSlotBuff?: { attack: number; health: number };
  /** Rune of Beastial Swarm — the grown per-death buff amount, if the Avenge(2) improvement fired this combat.
   *  Written to RunState.beastialSwarmLevel so the bigger per-death buff persists. Absent if unchanged. */
  playerBeastialSwarmLevel?: number;
  /** Rune of Packcraft — the grown per-summon grant, if any friendly summon improved it this combat. Written to
   *  RunState.packcraftLevel so the next fight's first summon starts from the bigger number. Absent if unchanged. */
  playerPackcraftLevel?: { attack: number; health: number };
  /** A PERMANENT buff earned in combat for your whole warband, carried back onto the run's board (Rune of
   *  Overflow). Every other carry-back is tribe-scoped — Imps, Beasts, Fodder, Rubies — so "your minions"
   *  needed its own untyped channel; without one, a combat buff simply vanishes at settle and a rune whose
   *  text says "permanently" does nothing. */
  playerBoardBuffGain?: { attack: number; health: number };
  /** Chorus Engine's Rally: the permanent ATTACHMENT enchant earned this combat. Applied at settle exactly like
   *  Scrap Herald — every Magnetic on board/in hand gains it and `magneticBuyAtk/Hp` stacks, so it reaches
   *  welded, held and future Attachments ("wherever they are"). Absent = none. */
  playerMagneticBuffGain?: { attack: number; health: number };
  /** Permanent run-wide Fodder enchant gained this combat (Bane reacting to Ryme's battlecry replays) —
   *  applied via `buffFodderRunWide` so every Fodder (board, hand, future copies) inherits it, mirroring the
   *  recruit-phase Bane. Absent if 0/0. */
  playerFodderBuffGain?: { attack: number; health: number };
  /** ANCIENTS (Warden's Fortune / Genesis): the player's `CombatCarryBacks.wardBreaks`. */
  playerWardBreaks?: string[];
  /** ANCIENTS (Warden's Genesis): the player's `CombatCarryBacks.wardWindow`. */
  playerWardWindow?: string[];
  /** ANCIENTS (Risen's Fortune): the player's `CombatCarryBacks.rises`. */
  playerRises?: number;
  /** ANCIENTS (Risen's Time): the player's `CombatCarryBacks.summonsMade`. */
  playerSummonsMade?: number;
  /** ANCIENTS (Albus's War): the player's `CombatCarryBacks.ancientPummelDealt`. */
  playerAncientPummelDealt?: number;
  /** ANCIENTS (Hunch's Death): the player's `CombatCarryBacks.ancientSpellImproved`. */
  playerAncientSpellImproved?: { attack: number; health: number };
  /** ANCIENTS (Frank's War): the player's `CombatCarryBacks.ancientClearanceStacks`. */
  playerAncientClearanceStacks?: number;
  /** ANCIENTS (Nadja's Death): the player's `CombatCarryBacks.ancientMaxGoldFires`. */
  playerAncientMaxGoldFires?: number;
  /** ANCIENTS (Underdweller's War): the player's `CombatCarryBacks.ancientGraves`. */
  playerAncientGraves?: AncientGrave[];
  /** ANCIENTS (Gorun's Fortune): the player's `CombatCarryBacks.ancientAttackGoldTick`. */
  playerAncientAttackGoldTick?: number;
  /** ANCIENTS (Cindy's War): the player's `CombatCarryBacks.ancientGildKept`. */
  playerAncientGildKept?: string[];
  /** Outcome odds (fractions summing to 1) — estimated by the run loop re-simulating these boards
   *  on many independent seeds. Not produced by `simulate` itself (a single fight); the run loop fills it.
   *  `avgLossDamage` is the mean Resolve lost across the losing sims (round-capped), i.e. how much damage
   *  you'd take on a typical loss of this matchup — 0 when no sim lost. */
  odds?: {
    win: number; draw: number; lose: number; avgLossDamage: number;
    /** The TYPICAL loss's damage as a range (Fight Recap, owner ask 2026-09-24): the 25th to 75th percentile of
     *  the losing sims' round-capped damage, or min to max when fewer than 8 sims lost. Display-only, like the
     *  rest of `odds`. Absent when no sim lost, and on odds recorded before it existed. */
    lossDamageRange?: [number, number];
    /** The mean damage the player DEALS across the winning sims (round-capped, the same cap the real hit uses):
     *  the Fight Recap's "a win here deals ~N" (owner ask 2026-09-25). Display-only. 0 when no sim won; absent on
     *  odds recorded before it existed. */
    avgWinDamage?: number;
  };
}

/**
 * The combat-time API exposed to effect factories. Factories mutate state and
 * push events only through this surface.
 */
/**
 * Run-state grants made by Shouts that resolve LIVE in combat (R-REALTIME-03, owner 2026-09-26: "all shouts
 * should be real time in combat"). The grant happens — and is logged — at the moment the Shout fires; the run
 * fields only exist in the Shop, so settle folds each one in ONCE. Nothing here is ever replayed as a Shout.
 */
/** DUOS-ONLY CARDS (owner design 2026-10-30): one effect between teammates. Sent through the pass channel and
 *  resolved by the RECEIVING run (its own board, pool and RNG), so a gift's random pick is the receiver's to make. */
export type TeamEffect =
  | { kind: 'maxGold'; amount: number }
  | { kind: 'upgradeDiscount'; amount: number }
  /** A card for the teammate's hand: exactly one of `cardId` (that card), `randomSpellTier` (a random Shop Spell of
   *  that tier from the receiver's pool) or `mateTribe` (a random minion of the receiver's most common type, up to
   *  their Shop tier) or `randomMinion` (a random legal minion up to their Shop tier). `count` copies (default 1). */
  | { kind: 'gift'; cardId?: string; randomSpellTier?: number; mateTribe?: boolean; randomMinion?: boolean;
      /** A random Shop Spell up to the receiver's Shop tier, never an Ale (Shoutful Bounty, the Chorus convention). */
      randomSpell?: boolean; count?: number }
  /** Gold for the teammate, now (their current Gold; a Gold gain like any other). */
  | { kind: 'gold'; amount: number }
  /** A Triple Reward for the teammate (their run's own Gild reward path, every modifier it has). `tier`: the tier the
   *  sender's reward was granted at (Teammate Synergy, owner 2026-11-01: the same reward), else the receiver's own.
   *  `synergy`: sent by Teammate Synergy, so it never triggers the receiver's Teammate Synergy back (no ping-pong). */
  | { kind: 'tripleReward'; count: number; tier?: number; synergy?: true }
  /** The sender sold a minion (Hippie Hulk's trigger on the receiver). */
  | { kind: 'sold'; cardId: string; attack: number; health: number }
  /** Broshake (Duos batch A): +attack/+health to the run's LEFT-MOST board minion, permanently (the sender's spell
   *  power already folded in). `cardId` names the source for the buff breakdown. */
  | { kind: 'buffLeftmost'; attack: number; health: number; cardId?: string; /** A Duos rune that sent it (Buddy System), naming the buff when no card did. */ runeId?: string }
  /** PLAYING CATCH (Duos rune, R-DUOS-RUNES-01): the sender's rune gives the TEAM `amount` more free manual passes
   *  each round. The receiver adds it to its own count of the team's allowance. */
  | { kind: 'catch'; amount: number }
  /** SALANDAMAN (owner 2026-11-01, R-DUOS-SALANDAMAN-TEAM-01): `count` copies of the sender's `cardId` (a `cardDeathScaler`
   *  card with `team: true`) DIED on the sender's side. The receiver grows its own run-wide tally for that card type by its
   *  OWN def's per-death amount (never the payload's), exactly as one of its own deaths would. */
  | { kind: 'cardDeath'; cardId: string; count: number }
  /** DUOS BATCH 2 (owner 2026-11-01, R-DUOS-RUNES-04): the sender's rune needs to hear the receiver's Gilds (`gild`:
   *  Gild Pact). The receiver remembers it and from then on tells the sender's run each time (`mateGild`). Carries no
   *  gift. */
  | { kind: 'listen'; what: 'gild' }
  /** The teammate Gilded a minion (sent only while this run listens for it). */
  | { kind: 'mateGild' }
  /** CINDY'S GOLDEN GRATITUDE (owner 2026-11-14, R-DUOS-CINDY-01): the sender (Cindy) armed it. The receiver's NEXT
   *  minion buy sends the sender a Gilded copy of that minion, once. ANCIENTS (R-ANCCINDY-04 / 06, dev only): `gild`
   *  = the bought minion is Gilded too (Genesis); `link` = the two become Linked (Bonds). `update` = only those riders,
   *  for an arm already heard (the Ancient was picked after the press): it never arms a spent or unheard power. */
  | { kind: 'gratitude'; gild?: true; link?: true; update?: true }
  /** CINDY × ANCIENT OF BONDS (R-ANCCINDY-06): the sender's twin of link `id` GAINED these stats, permanently (a Shop
   *  gain, or a combat gain its run kept). The receiver's twin gains them as well, and never sends them back. */
  | { kind: 'linkGain'; id: string; attack: number; health: number }
  /** The sender's twin of link `id` left its run (sold, destroyed, passed, swapped away): the link is over. */
  | { kind: 'linkEnd'; id: string };

export interface ShoutCarry {
  /** DUOS: team effects a combat body produced (`sendTeam`): `self` lands on this side's run at settle, `mate` is
   *  sent to the teammate. A served (recorded) side's carry is never applied, so it sends nothing. The `mate` half is
   *  REAL TIME (R-DUOS-RUNES-02): each one is announced by a `teamSend` event at the moment it happened (its index in
   *  this list), the receiving client is sent it when the replay reaches that beat, and settle is the fallback. */
  teamEffects?: { effect: TeamEffect; self: boolean; mate: boolean }[];
  /** DUOS RUNES (Shoutful Bounty, Echoing Results): the meters after this fight (`QuestCombatMods.duosMeters`), so the
   *  run's ONE counter continues into the next shop: the tick toward the next gift and the gifts paid this turn. */
  duosMeters?: { sourceId: string; tick: number; paid: number }[];
  /** Nimbus: extra casts banked on the next Shop spell (`nextSpellExtraCasts`). */
  nextSpellExtraCasts?: number;
  /** Sugarnova: +A/+H banked on the next Shop spell (`nextSpellBonus`). */
  nextSpellBonus?: { attack: number; health: number };
  /** Living Grimoire: the charge armed (`grimoireMult`, set to the highest armed). */
  grimoireMult?: number;
  /** Squirl Scout: the run-wide snowball's growth this fight (`squirlScoutBuff`). */
  squirlScoutBuff?: number;
  /** Conductor: the run-wide improvement's growth this fight (`conductorBuff`) — permanent (owner 2026-10-24). */
  conductorBuff?: number;
  /** Orchestral: improves counted this fight (`orchestralImproves`), permanent. */
  orchestralImproves?: number;
  /** Contract Butcher / Malphas: permanent "minions in the Shop" buffs, in fire order. */
  runShopBuffs?: { source: string; cardId?: string; attack: number; health: number }[];
  /** Crypt Broker: indices into `handGrants` whose arrived card's Echo fires out of combat at settle. */
  handEchoes?: number[];
  /** Ancient of Death × Braum: indices into `handGrants` whose arrived card is GILDED at settle (a random Gilded minion). */
  handGilds?: number[];
  /** Ancient of Bonds × Flash: indices into `handGrants` whose arrived card is an EXACT copy (these stats, keywords and
   *  Gilded, set as it lands; never re-based on the printed card). */
  handExact?: { idx: number; attack: number; health: number; keywords: Keyword[]; golden: boolean }[];
  /** Gravetwin (R-TARGET-06): a combat re-fire copied a random friendly Echo. Keyed by the body's run card
   *  (`sourceUid`); settle sets that card's `copiedEcho` (the last copy wins, as in the Shop). */
  copiedEchoes?: { uid: string; effects: EffectDef[]; name?: string }[];
  /** Storm Chaser (owner ruling 2026-10-10, "Split (real time)"): one entry per combat cast of a Shop-Ruby spell
   *  (Veinstorm) whose MINION half already resolved live; settle applies the SHOP half once per entry. */
  shopSpellHalves?: string[];
  /** Set 3 WHISPERS (Whaloo, 2026-10-14): the side's per-Whisper improvement as the fight ENDED it (Runebind cast in
   *  combat improves permanently). Settle raises the run's `whisperImprove` to these totals. */
  whisperImprove?: Record<string, number>;
  /** Tamby in combat: indices into `handGrants` whose arrived Whisper keeps a multiplier (a gilded copy). */
  handWhisperMults?: { idx: number; mult: number }[];
  /** Rune of Borrowed Flame (Set 3 Dragon runes): how much the rune's per-copy value grew this fight (permanent). */
  borrowedFlameGain?: number;
  /** Rune of Spell Tempering (Set 3 Dragon runes): Whispers this side cast this fight (settle advances the run's meter). */
  whispersCast?: number;
  /** Rune of Sequencing: the side's sequence after this fight, set only when a combat cast moved it. Settle writes it
   *  back to `RunState.runeSequence` so the ONE sequence continues into the next Shop. */
  runeSequence?: string[];
  /** Wizened Gems: the side's running count after this fight, set only when a combat cast moved it. Settle writes it back
   *  to `RunState.runeWizenedGemsTick`, so the ONE count continues into the next Shop. */
  wizenedGemsTick?: number;
  /** Warm-Up (Set 2 batch, 2026-11-12): the side's lifetime Pummel tally after this fight (settle writes it back). */
  warmUpDealt?: number;
  /** Season 1 Golden Handshake: its improve count after this fight, set only when a combat Gild moved it. */
  season1HandshakeImproves?: number;
}

export interface CombatContext {
  /**
   * The spell currently being cast, if one is — set for the duration of EVERY combat cast and restored after
   * (see `withCastingSpell` in effects/factories.ts: `resolveCombatSpellCast` and the arena's `castRepeat`). MUTABLE on purpose: it is a scope marker, not state. Every event emitted
   * inside that window can stamp it, which is what gives a spell's consequences the spell's identity rather
   * than only its caster's (owner ask 2026-09-01 — Dragonflame must animate as Dragonflame whichever minion
   * cast it, and its authored effect must replace the stock buff tendril for that wave).
   */
  castingSpellId?: string;
  /**
   * The identity probe of the combat cast in flight (`castInCombat` opens one per repetition; the first
   * `withCastingSpell` inside it — or the caller's explicit id — names the spell). MUTABLE scope marker, like
   * `castingSpellId`. Read when the repetition ends to tell `spellResolved` WHICH spell was cast.
   */
  castProbe?: { spellId?: string };
  /**
   * A combat cast repetition finished and its spell is known (Goldilox, owner 2026-09-24: "shop spells cast from
   * anywhere count"). The simulator decides whether it was a Shop-pool spell and pays the spell-identity
   * watchers on the board and in the hand. Optional: a context without it (tests) simply skips them.
   */
  spellResolved?(side: Side, spellId: string): void;
  readonly rng: Rng;
  readonly bus: CombatBus;
  readonly boards: Record<Side, Minion[]>;
  readonly events: CombatEvent[];
  /** Spells cast this turn (recruit) for the PLAYER, frozen at combat start. Prefer `spellsThisTurnFor(side)`
   *  so an ENEMY Runescale Drake scales with the OPPONENT's spells (captured in its board snapshot), not yours. */
  readonly spellsThisTurn: number;
  /** Beasts the PLAYER played this turn (recruit), frozen at combat start. Prefer `beastsPlayedFor(side)` so an
   *  ENEMY Pack Leader scales with the OPPONENT's Beasts-played. */
  readonly beastsPlayedThisTurn: number;
  /** Spirits the PLAYER played this turn (recruit), frozen at combat start. Prefer `spiritsPlayedFor(side)`. */
  readonly spiritsPlayedThisTurn: number;
  /** The PLAYER's live spell power ({attack, health}) — grows in place via `grantSpellPower`. Prefer
   *  `spellPowerFor(side)` for effects on either board; an ENEMY Taragosa/Watcher/Hoardbreaker must scale with
   *  the OPPONENT's captured spell power (`enemySpellPower`), not the current player's. */
  readonly spellPower: { attack: number; health: number };
  /** The enemy side's LIVE spell power ({attack, health}) — seeded from its side state and grown in place by
   *  `grantSpellPower`, exactly like the player's (R-SYMMETRY-01, 2026-10-13; it used to be frozen). 0 for the
   *  procedural threat / legacy boards. Prefer `spellPowerFor(side)`. */
  readonly enemySpellPower: { attack: number; health: number };
  /** Per-side LIVE spell power. Use this in any combat effect that casts a spell / folds spell power, keyed on
   *  the acting minion's `side`. */
  spellPowerFor(side: Side): { attack: number; health: number };
  /** The order the two sides resolve in when something happens to both "at once" (the Start-of-Combat passes, a
   *  board-wide spray): `[firstSide, other]` (`CombatConfig.firstSide`, the player by default). Optional so a
   *  hand-built test context keeps the historical player-first order. */
  readonly sideOrder?: readonly Side[];
  /** Per-side Ruby strength (set 2): the extra Attack/Health a combat-cast Ruby carries on top of its base
   *  1/1 (the run's `rubyBonus`). Player-authoritative today; the enemy side is zero. */
  rubyBonusFor(side: Side): { attack: number; health: number };
  /** Per-side "spells cast this turn" — player's, or the opponent's captured value. */
  /** This side's live tavern tier — used to cap random-minion generation (e.g. Bullseye / Menagerie Mammoth). */
  tierFor(side: Side): number;
  spellsThisTurnFor(side: Side): number;
  /** Per-side SHOP spells cast this turn (R-SHOPSPELL-01), LIVE: the side's recruit-turn count plus every Shop spell
   *  it has cast so far this fight (Cinderchef). Optional so a hand-built test context reads 0. */
  shopSpellsThisTurnFor?(side: Side): number;
  /** The first spell that side cast this recruit turn (Comet Conductor); undefined when none was. */
  firstSpellThisTurnIdFor(side: Side): string | undefined;
  /** How many times an "Improve" step applies for `side` — 2 under Rune of Mastery, else 1. Every combat
   *  factory whose card text says **Improve** multiplies its improvement increment by this. */
  improveRepsFor(side: Side): number;
  /** SHOP→COMBAT CARRY-OVER (owner ruling 2026-08-26): extra fires for a Shout TRIGGERED in combat, consumed
   *  per call — the first Shout gets an unspent War Drum charge (`warDrumExtra`), and each of the next N
   *  Shouts gets one extra fire while `shoutDoubleCharges` last. Optional: contexts without it (recruit
   *  arena, tests) get plain single fires. Implemented in `simulate()`; consumed by `replayCombatBattlecry`. */
  shoutCarryExtras?(side: Side): number;
  /** Rune of the Matriarch reps for this side (2 with the rune, else 1) — the combat mirror of the
   *  recruit engine's `state.runeMatriarch` wrapper. */
  matriarchRepsFor(side: Side): number;
  /** This side's active tribes (the run's generation pool filter), for tier/tribe-scoped random grants. */
  activeTribesFor(side: Side): string[];
  /** Bane's Existence widen for this side, if the quest is armed (owner ruling 2026-08-04). */
  baneDemonWidenFor(side: Side): { attack: number; health: number } | undefined;
  /** Rune of the Mammoth for this side — the Mammoth grant gives Health 1:1 with its Attack. */
  mammothHealthFor(side: Side): boolean;
  /** Rune of the Vaultkeeper for this side — a Vaultkeeper's pulse reaches every other Dragon. Optional so a test
   *  context without it reads "adjacent". */
  vaultkeeperAllFor?(side: Side): boolean;
  /** Does `side` hold the rune behind this boolean `questMods` flag? (The 2026-12-10 "your Xs ..." runes: a factory
   *  asks about its own card's rune.) */
  runeHeldFor?(side: Side, flag: string): boolean;
  /** That rune's pulse for `side` (cosmetic: one `questTrigger` event per fire). */
  runePulse?(side: Side, flag: string): void;
  /** Per-side "Beasts played this turn" — player's, or the opponent's captured value. */
  beastsPlayedFor(side: Side): number;
  /** Set 3 Spirits — Spirits played this turn, per side (Kindled Sprite). An enemy side carries 0 unless its state says otherwise. */
  spiritsPlayedFor(side: Side): number;
  /** Cards of `tribe` played this recruit turn, per side (frozen at combat start; an all-types card counts for
   *  every tribe). The general read behind `beastsPlayedFor` / `spiritsPlayedFor` — Bicycle Bob's Undead count. */
  playedThisTurnFor(side: Side, tribe: Tribe): number;
  /** Minions of ANY of `tribes` this side's run has played THIS GAME (War Colt). Optional so a test context reads 0. */
  playedThisGameFor?(side: Side, tribes: readonly string[]): number;
  /** Run `fn` once the attack now resolving has finished its swing (Bloodmoon's "After a friendly Beast
   *  attacks"). With no attack in progress it runs at once. Optional so a test context runs it at once. */
  afterSwing?(fn: () => void): void;
  /** Per-side cards bought this recruit turn (Frenzied Excavator's Start-of-Combat Ruby scaler). */
  cardsBoughtThisTurnFor(side: Side): number;
  /** Deathrattles triggered this game so far, for `side`: for the PLAYER the run-wide base + this combat's
   *  player Deathrattles; for the ENEMY the opponent's captured tally. Grim scales its buff by this. */
  deathrattleTally(side: Side): number;
  log(event: CombatEvent): void;
  living(side: Side): Minion[];
  /** Like {@link living}, but RETAINS a body already at ≤0 HP whose death is being deferred across a multi-
   *  volley Echo (Fel Spikes) — so a later volley / re-fire re-hits the same accumulating set. Equals
   *  {@link living} outside a deferred-death scope. */
  onBoard(side: Side): Minion[];
  getCard(id: string): CardDef;
  /** Every card definition the run knows about — for effects that pick a random card matching a
   *  property rather than a fixed id (Junkyard Titan → a random Magnetic minion). */
  allCards(): CardDef[];
  /** `allCards()` narrowed to the run's pinned set (see `CombatSideState.poolIds`). EVERY random pick must use
   *  this rather than `allCards()`, or it can hand a Set-1 run a Set-2 card. Falls back to `allCards()` when a
   *  side carries no pool (the harness / procedural threats). */
  poolCards(side: Side): CardDef[];
  /** `ruby`: tag the emitted `buff` event as a Ruby landing (presentation only — see the `buff` event's own
   *  note). Only `applyRubyStats` passes it; every other caller leaves it off and behaves exactly as before. */
  /** `bounce`: stamp the buff as a cross-target re-cast off `bounce.from` (see the `buff` event's note). */
  /** Returns what actually LANDED on `target` (after any `gainMult` doubling) and whether the gain was `kept` (an
   *  Engraved body, native EG or a live Transcendant aura, accrued it into `permaGain`). Most callers ignore it;
   *  `applyRubyStats` reads it so a Ruby's engraved share stays labelled Ruby (R-RUBY-ENGRAVED-01). */
  buff(target: Minion, attack: number, health: number, source: string, ruby?: true, bounce?: BounceProvenance, rider?: BuffRider): { attack: number; health: number; kept: boolean };
  /** `buff`, for a gain that STAYS after the fight (the card says "permanently" or "Engrave"): carried back to the run card
   *  under the name of `source` (R-PERMA-LABEL-01). The only way to make a non-Ruby gain permanent on a body that is not
   *  Engraved: never write `permaGain` by hand, or the run card cannot say who gave it. */
  buffForGood(target: Minion, attack: number, health: number, source: string): void;
  /** Register a tribe buff that persists for the rest of combat: a friend of `tribe` on `side`
   *  summoned *after* this also gains +atk/+hp (Grim's Deathrattle). Current friends are buffed by the caller. */
  addTribeAura(side: Side, tribe: Tribe | 'any', attack: number, health: number, source: string): void;
  /** Summon `card` onto `side`. `nearUid` positions it beside an existing unit.
   *  `grantKeywords` are applied to the minion BEFORE the `summon` event is emitted, so the UI
   *  sees the correct keyword set from the first frame (Broodmother → Taunt on her Whelps).
   *  `golden` summons the token GILDED — doubled base stats + the golden flag (Manasaber's golden
   *  cubs are 0/4) — for summoners whose golden form upgrades the token instead of the count. */
  summon(side: Side, card: CardDef, nearUid?: string, grantKeywords?: Keyword[], golden?: boolean, attackNow?: boolean, copyStats?: { attack: number; health: number; maxHealth: number; divineShield?: boolean; rebornAvailable?: boolean },
    /** Anvilshade: the summoned body's Attack is at least this, and so is every extra copy of the summon
     *  (Ancient of Genesis, Echo Warden): R-GENESIS-INHERIT-01. */
    attackFloor?: number): Minion;
  /** Graft extra combat Deathrattle (`onDeath`) effects onto a minion mid-fight, registering them so they fire on
   *  its death (Grave Body copying your leftmost Echo). The effects fire with the grafted minion as `self`. */
  grantDeathrattle(target: Minion, effects: EffectDef[]): void;
  /** Flush the attack-on-summon queue immediately (Twilight Whelp: each spawned Whelp attacks
   *  before the next one may spawn, so a full board doesn't block the second if the first dies). */
  flushImmediateAttacks?(): void;
  /** Solaris Fang: make an existing minion take an extra attack immediately, out of turn order (the same
   *  attack-on-summon queue, drained by the next flushImmediateAttacks). The minion still attacks in its
   *  normal rotation too — this is a bonus strike. */
  attackNow?(minion: Minion, shieldFirst?: boolean, forcedTarget?: Minion): void;
  /** Count a Deathrattle *triggered without a death* (Sporeling's Battlecry-proc'd rattle) toward the
   *  side's Deathrattle tally — feeds Grim + the run's deathrattlesTriggered carry-back. Player-side only. */
  countDeathrattle?(side: Side): void;
  /** How many EXTRA times `minion`'s Echo fires, from every Echo multiplier that side has — Sylus / Uron
   *  (card-data driven), Elderhorn's Beast Ritual, Funeral Engine's `echoExtraAlways`, Grave Contract's
   *  first-Echo bonus. THE canonical read: `simulate` uses it for real deaths, and the Rally-proc factories
   *  (Echohorn, Deathsayer) now use the same one instead of their own partial views — Echohorn consulted NO
   *  multiplier at all (Sylus contributed exactly zero through it) and Deathsayer hardcoded a `cardId ===
   *  'sylus'` scan that silently dropped Zyff / Funeral Engine / Elderhorn / Grave Contract.
   *  NOTE: this CONSUMES the once-per-combat first-Echo bonus, which is correct — a proc'd Echo is an Echo
   *  firing — so call it once per proc batch, not speculatively. */
  echoExtras?(minion: Minion): number;
  /** PRESENTATION ONLY (R-SYLUS-ECHO-AGAIN-01): which Sylus adds each of those extra fires, see `echoRepeatSources`.
   *  Read it right after `echoExtras`, on the same board. Consumes nothing. */
  echoRepeatSources?(minion: Minion): string[];
  /** Run `fn` as ONE ECHO TRIGGER, through the same chokepoint a real death uses. Every "an Echo fired"
   *  payoff hangs off this — Rune of Aftershocks (+4/+4 to the board), Rune of the Burrow (a free refresh on
   *  a Beast Echo) — so a FORCED trigger (Echohorn Stag / Hawkus / Spots, Rune of the Herald, Rune of
   *  Dawnclaw) pays exactly like a death-fired one. Owner report 2026-08-20: Aftershocks only ever fired on
   *  a real death, because those forced paths called the `onDeath` factories directly and never came
   *  through here. Wrap ONE TRIGGER — never one effect (a body with two Echo effects is still one trigger)
   *  and never one watcher; each extra proc from a multiplier IS its own trigger. `source` is the body whose
   *  Echo it is (Burrow reads its tribe). */
  asEcho?(side: Side, fn: () => void, source?: Minion): void;
  /** Queue a card to be added to that side's hand after combat (player only is persisted). */
  grantToHand(cardId: string, side: Side, sourceUid?: string): void;
  /** The side's hand MINIONS as snapshotted at combat start (player only — a served board has no hand),
   *  minus any already summoned out of it. Read-only; buff one through `buffHand`. */
  handMinionsFor(side: Side): readonly { uid: string; cardId: string; attack: number; health: number; locked?: boolean }[];
  /** The cards STILL IN this side's hand: everything but a card a summon CONSUMED. A card a COPY was summoned from
   *  (Griff, a Spirit summon) is still in the hand, so a hand buff or a hand read reaches it (owner 2026-12-15: "he
   *  should get the buff to the hand version, but not receive the buff on board"). `handMinionsFor` is the narrower
   *  list of cards a summon may still take. */
  handHeldFor(side: Side): readonly { uid: string; cardId: string; attack: number; health: number; locked?: boolean }[];
  /** R-HAND-02 (owner 2026-09-09): buff a card IN THE HAND, mid-fight. PERMANENT — carried back via
   *  `CombatResult.playerHandBuffs` and applied to the run hand at settle like any recruit buff — and logged
   *  as a `handBuff` event so the replay grows the hand card on its beat. Player-only. */
  buffHand(uid: string, attack: number, health: number, side: Side, sourceUid?: string): void;
  /**
   * SET 3 SPIRITS — the HAND-SUMMON mechanic (owner design 2026-09-09): summon an EXACT COPY of a hand card
   * (its stats, keywords and gild at this moment) beside `nearUid`. The card is NOT consumed — it stays in
   * hand, keeps receiving buffs (which never reach the copy), and simply cannot be summoned AGAIN this
   * combat: a later summoner must pick a different card. Returns the copy, or undefined when the card is
   * gone, already summoned, consumed by Rope Wrangler, or a spell. `ward` adds Ward to the copy (Dreaming
   * Deep). The emitted `summon` event carries `fromHandUid`, which is what greys the hand card in the replay.
   */
  summonCopyFromHand(side: Side, uid: string, nearUid?: string, ward?: boolean, statMult?: number): Minion | undefined;
  /** Permanently raise the run-wide spell power by +atk/+hp (Skullblade's Deathrattle). Player-only;
   *  accumulated and carried back via `CombatResult.playerSpellPower`, applied in the run loop. `sourceUid`
   *  (the granting minion) telegraphs it mid-combat as an `sc` narration. */
  /** `rune`: a RUNE raised it (its id), so the effect plays from its badge. */
  grantSpellPower(attack: number, health: number, side: Side, sourceUid?: string, rune?: string): void;
  /** Permanently buff a card type run-wide by +atk/+hp (Grave Knit's combat death). Player-only;
   *  accumulated and carried back via `CombatResult.playerCardBuffs`, applied in the run loop. */
  grantCardBuff(cardId: string, attack: number, health: number, side: Side): void;
  /** The run-wide `cardBuffs` entry for `cardId` on `side` RIGHT NOW: the run's value coming in plus this fight's
   *  `grantCardBuff` gains. Season 1 Grim reads its kill tally through it. Optional so a test context may omit it. */
  cardBuffOf?(cardId: string, side: Side): { attack: number; health: number };
  /** Set 2 — mint `count` Rubies into hand after combat (Rikk / Gemline). Player-only; carried back. */
  grantRubies(count: number, side: Side, sourceUid?: string): void;
  /** Mint `count` RANDOM Rubies (each drawn separately from all six types) into hand after combat. Player-only;
   *  carried back as `playerRubyGrantIds`. */
  grantRandomRubies(count: number, side: Side, sourceUid?: string): void;
  /** Set 2 — raise the run's Ruby strength after combat (Veinbreaker). Player-only; carried back. */
  /** Set 2 — raise the run's RUBY strength (player-only; carried back at settle). `sourceUid` is optional and
   *  presentation-only: with it the sim emits an `sc` narration so the UI can telegraph the gain mid-combat,
   *  exactly as `grantSpellPower` does. Without it the gain still applies, just silently. */
  gainRubyBonus(attack: number, health: number, side: Side, sourceUid?: string): void;
  /** Set 2 — a combat-refired "get N Rubies" Shout: the replay sees each Ruby fly to hand (`toHand`), and
   *  settle mints them through the run's REAL `mintRubies` — rubyBonus baked in, Candle Conduit fired, hand
   *  cap respected. Player-only (enemies have no hand). Carried back via `CombatResult.playerRubyMints`. */
  mintRubies(count: number, side: Side, sourceUid?: string): void;
  /** Rope Wrangler's Echo: draw one not-yet-taken MINION from this side's hand snapshot (uniform via the
   *  combat rng), marking it consumed for this fight AND recording its uid for settle removal. Undefined when
   *  the snapshot has no minion left (a spell-only or empty hand — clean no-op). */
  takeRandomHandMinion(side: Side): { uid: string; cardId: string; attack: number; health: number; keywords: readonly Keyword[]; golden: boolean } | undefined;
  /** Permanently buff every future Shop minion (Demon Horse's Rally) — carried back via `playerTavernBuyGain`. */
  /** `sourceUid` is what lets the gain be TELEGRAPHED mid-combat. Without it the buff applies silently at
   *  settle and the player sees nothing happen (owner report 2026-07-31). */
  gainTavernBuy(attack: number, health: number, side: Side, sourceUid?: string, sourceName?: string): void;
  /** Set 2 — Mushy: queue `count` next-turn first-spell copies (player-only; carried back). */
  queueNextTurnSpellCopy(count: number, side: Side): void;
  /** Set 2 — the card id of the LEFT-MOST spell in that side's hand at combat start, or undefined if none. */
  leftmostHandSpellFor(side: Side): string | undefined;
  /** ALL the spell ids in that side's hand at combat start, in hand order (Menagerie Mammoth casts a random
   *  one). The same snapshot `leftmostHandSpellFor` reads — combat never mutates the run hand. */
  handSpellsFor?(side: Side): readonly string[];
  /** The side's accumulated Front-to-Back escalation going INTO this fight, plus anything earned during it —
   *  so a combat cast grants what a hand cast would grant right now. */
  spellEscalationFor?(side: Side): { attack: number; health: number };
  /** A combat cast of an escalating spell improved it. The STATS it handed out are temporary like any combat
   *  buff, but this improvement is PERMANENT (owner ruling 2026-08-07) and carries back via
   *  `CombatResult.playerSpellEscalationGain`. Player-only; an enemy's cast advances only its own fight. */
  grantSpellEscalation?(attack: number, health: number, side: Side): void;
  /** Queue `count` Fodder into the player's next tavern (Burial Imp's Deathrattle). Player-only;
   *  carried back via `CombatResult.playerFodderGrants`, pushed onto pendingTavern in settleCombat. */
  grantTavernFodder(count: number, side: Side): void;
  /** Queue Fodder across the next several shops (Pit Supplier's Avenge → "2 Fodder to your next 2 shops"):
   *  `counts[i]` = Fodder for the shop `i` from now. Player-only; carried back via `playerFodderSchedule`. */
  scheduleFodder(counts: number[], side: Side): void;
  /** Record an economy Battlecry (Ryme re-firing Soulfeeder / Hoarder / Demonic Anomaly / a gain-minion) to be
   *  replayed through its recruit factory at settle. Player-only; carried back via
   *  `CombatResult.playerDeferredBattlecries`. `golden` is the re-fired minion's golden state (so the factory
   *  doubles correctly). */
  deferBattlecry(cardId: string, golden: boolean, side: Side, sourceUid?: string): void;
  /** "Give your Starform +A/+H" in combat (Set 3 design pass): the Starform is a Shop token, so the gain is banked
   *  per source and carried back (`starformGain`); settle applies it. Both sides accumulate (symmetric carry). */
  gainStarform(attack: number, health: number, side: Side, source: string): void;
  /** SHOUTS IN REAL TIME (R-REALTIME-03, owner 2026-09-26). The run-state grants a Shout makes AT THE MOMENT it
   *  fires in combat, carried back once at settle via `CombatResult.playerShoutCarry` (player-only, like every
   *  carry-back; the enemy half accumulates silently for self-play). Each logs its own live line. */
  grantNextSpellExtraCasts(count: number, side: Side, sourceUid?: string): void;
  grantNextSpellBonus(attack: number, health: number, side: Side, sourceUid?: string): void;
  armGrimoire(mult: number, side: Side): void;
  /** Squirl Scout: raise the side's run-wide scout value by `step` — live for the rest of this fight. */
  grantScoutBuff(step: number, side: Side): void;
  /** The side's CURRENT Squirl Scout value (run value + this fight's growth). */
  scoutBuffFor(side: Side): number;
  /** "Give minions in the Shop +a/+h" (Contract Butcher / Malphas): the permanent run shop channel, applied at
   *  settle through the Shop's own `applyRunShopBuff` (tavern buy bonus + Fodder + Starform, all of it). */
  grantRunShopBuff(attack: number, health: number, side: Side, sourceUid?: string, sourceName?: string, sourceCardId?: string): void;
  /** Storm Chaser's split (owner ruling 2026-10-10, "Split (real time)"): a Shop-Ruby spell (Veinstorm) cast in
   *  combat resolved its minion half live; bank its SHOP half for settle (`ShoutCarry.shopSpellHalves`). */
  deferShopSpellHalf?(spellId: string, side: Side): void;
  /** A card to hand NOW (a live `toHand` + the hand-grant reactors, exactly `grantToHand`) whose ECHO then fires
   *  out of combat on the arrived card at settle (Crypt Broker). */
  grantToHandThenEcho(cardId: string, side: Side, sourceUid?: string): void;
  /** Gravetwin (R-TARGET-06): record a copied Echo on `minion`'s run card, carried back once at settle
   *  (`ShoutCarry.copiedEchoes`). A body with no run card (a token, an enemy snapshot) carries nothing. */
  grantCopiedEcho?(minion: Minion, effects: EffectDef[], name?: string): void;
  /** Golden Handshake (Set 2 batch, 2026-11-12): a combat effect just Gilded `minion` (Auric Runemaster's Shout). */
  onGilded?(minion: Minion): void;
  /** The side's shared Reveler value (max 1, run value) — Limelight's combat half. */
  revelerValueFor(side: Side): number;
  /** Gold spent in the Shop turn that just ended (Baby Gastrid). */
  goldSpentThisTurnFor(side: Side): number;
  cardsPlayedThisTurnFor(side: Side): number;
  unusedEquipmentFor(side: Side): number;
  /** The last Shop spell cast in the turn that just ended (Recaller). */
  lastSpellThisTurnIdFor(side: Side): string | undefined;
  /** Rune of Full Measure held by `side`. */
  fullMeasureFor(side: Side): boolean;
  /** Permanently raise the player's max Gold by `amount` (Soulsman's Avenge). Player-only; carried
   *  back via `CombatResult.playerMaxGoldGain`, applied to maxEmbers in settleCombat. */
  grantMaxGold(amount: number, side: Side): void;
  /** Bounty Bot: grant one-time Gold into the next shop; carried back via `CombatResult.playerBonusGold`. */
  grantBonusGold(amount: number, side: Side, source?: string): void;
  /** ANCIENT TRIGGER PROC (R-FX-ANCIENT-PROC-01): an Ancient-granted effect fired for `side` (Midas × Death's grafted
   *  Echo). Presentation marker only. */
  ancientProc?(side: Side): void;
  /** Bank `count` free shop rerolls for the player from combat (Gryphon). Player-only; carried back via
   *  CombatResult.playerFreeRolls. */
  grantFreeRolls(count: number, side: Side): void;
  /** Moe: bank `count` upcoming shops that each guarantee a Magnetic offer (carried back to the run). */
  grantGuaranteedAttachments(count: number, side: Side): void;
  /** Grant `count` random tavern-tier spells to the player's hand after combat (Sporebat, and a Discover-spell
   *  Battlecry re-fired in combat by Ryme). Player-only. Picks the ACTUAL spell(s) now (the run's tavern tier
   *  is threaded into combat) and routes each through `grantToHand` — so the replay shows the real card flying
   *  (`toHand`) and settle just adds the carried cardId. `sourceUid` is the granting minion. */
  grantRandomSpell(count: number, side: Side, sourceUid?: string): void;
  /** Grant `count` random pool minions of `tribe` to the player's hand after combat — from a Discover-minion
   *  Battlecry re-fired in combat (Ryme → Sea Urchin). Player-only. Picks the actual minion(s) now from the
   *  buyable pool (≤ tavern tier, active tribes, tribe-filtered, excluding `exclude`) and routes each through
   *  `grantToHand`, so the real card animates in. `sourceUid` is the granting minion. */
  grantRandomMinion(count: number, tribe: string | undefined, side: Side, exclude?: string, sourceUid?: string, fixedTier?: number, shoutOnly?: boolean): void;
  /** A minion casts a spell mid-combat (Taragosa's Growth). Tallies the cast (the running per-side count
   *  is reported in the `spellCast` event payload so Guel scales) and, for the player, carries it back via
   *  `CombatResult.playerSpellsCast` to permanently bump the run's `spellsCast`. The spell's actual effect
   *  (the buff/damage) is applied by the caller — this just fires the `spellCast` trigger + counts it. */
  castSpell(side: Side): void;
  /** Rune of the Groveweaver: is the self-buff armed for `side`? */
  groveweaverSelfFor?(side: Side): boolean;
  /** Bucky: Dwarven Ales that side cast LAST shop turn. */
  alesLastTurnFor?(side: Side): number;
  /** Announce that a `doubleChance`-style roll came up, so the UI can float a crit-style "Nx" above the
   *  proccing minion (Karwind). Purely presentational — the extra repetitions are applied by the caller. */
  crit?(sourceUid: string, mult: number): void;
  /** How many times ONE Shop Spell cast by `side` resolves in combat — 1 normally, more when something has
   *  granted extra casts (Runebloom Matriarch). Read by `castInCombat`, the single combat cast path. */
  spellCastRepsFor?(side: Side): number;
  /** QUEST (minion keyword), "cast N Rubies on this" (Little Batty): `rubies` Rubies were just CAST on `target` in this
   *  fight (the one combat Ruby primitive calls it; a bounce hop does not). */
  rubyCastOn?(target: Minion, rubies: number): void;
  /** Queen Morro: this side's LIVE extra combat casts of a SHOP spell (0 = none). Read by `castInCombat` once the
   *  cast's spell is known. Never a Ruby, a Whisper or a Gift (owner 2026-12-11). */
  combatSpellsExtraFor?(side: Side): number;
  /** Grant `side` N extra combat casts of every Shop Spell (Runebloom Matriarch's Start of Combat). */
  grantSpellCastExtra?(side: Side, n: number): void;
  /** The card id of the LAST Shop spell this side's owner cast, if any (Sporebat's stored spell). */
  lastSpellCastFor?(side: Side): string | undefined;
  /** Rune of the Broodmaster — does a Broodwright on this side also buff itself? (mirrors `groveweaverSelfFor`) */
  broodmasterSelfFor?(side: Side): boolean;
  /** Rune of the Flooded Vault — does Water Dragon's Avenge also cast the left-most hand spell? */
  floodedVaultFor?(side: Side): boolean;
  /** Uninvited Guests — do this side's Party Crashers also cast their Rubies on its Beasts? */
  uninvitedGuestsFor?(side: Side): boolean;
  /** Rune of Battle Refraction — extra combat-Ruby repeats this side's living Prismcasters grant. */
  battleRefractionRepsFor?(side: Side): number;
  /** Rune of Engraving Gems: this side's combat Rubies carry back to the run board (see `playRubyOn`). */
  rubiesPermanentFor?(side: Side): boolean;
  /** Rune of Ruptured Rubies: how many times each combat Ruby on this side bounces after landing (0 = none). */
  rubyRuptureBouncesFor?(side: Side): number;
  /** Rune of the Conduit: how many extra bounces each combat Ruby CAST on this side makes (0 = none). */
  rubyConduitBouncesFor?(side: Side): number;
  /** Rune of Living Growth — this side's accrued Growth improvement (added to combat Growth casts). */
  growthBonusFor?(side: Side): number;
  /** Set 3 WHISPERS: this side's LIVE per-Whisper improvement (seeded from `CombatSideState.whisperImprove`, raised by
   *  each combat Runebind), and the raise itself. Absent = no Whisper support (a bare harness). */
  whisperImproveFor?(side: Side, whisperId: string): number;
  /** Rune of Runic Transposition: how many copies `side` holds (0 = none). A Whisper landing on a Dragon adds its
   *  Health x this to its Attack. Absent = no rune support (a bare harness). */
  runicTranspositionFor?(side: Side): number;
  addWhisperImprove?(side: Side, whisperId: string, n: number): number;
  /** Set 3 Dragon runes (Rune of Borrowed Flame, Rune of Spell Tempering): a combat Whisper cast landed on `target` (after its own grant). */
  onWhisperCast?(side: Side, whisperId: string, target: Minion, casterUid: string): void;
  /** Tamby in combat: a Whisper copy to `side`'s hand at multiplier `mult` (a gilded copy keeps its doubling). */
  grantWhisperToHand?(whisperId: string, side: Side, mult: number, sourceUid?: string): void;
  /** Woozy (Set 3, 2026-10-15): `count` RANDOM Whispers to hand (each drawn from every Whisper in the card index, in
   *  index order, on the side's grant stream), at multiplier `mult`. */
  grantRandomWhispers?(count: number, side: Side, mult: number, sourceUid?: string): void;
  /** Rune of Falling Embers' "your Star Crashes give an additional +A/+H" for this side (Set 3 design pass: Star Crash
   *  resolves in combat now, so the bonus folds in there too, as in the Shop). Absent = none. */
  starCrashBonusFor?(side: Side): { attack: number; health: number };
  /** A Star Crash just resolved in combat on `target` (Rune of the Meteor Storm listens: it casts it again on a
   *  different friendly Celestial). Absent = nothing listens. */
  onStarCrashCast?(side: Side, caster: Minion, target: Minion): void;
  /** A combat Ruby cast just landed `per` Rubies worth `attack`/`health` in total on `target` (the Keepsake Gem and
   *  the Gem Star listen). Called by `playRubyOn` only: a bounce hop is not a cast and never reaches it. */
  onRubyCast?(side: Side, caster: Minion, target: Minion, per: number, attack: number, health: number): void;
  /** Runesnout Archivist's journal for this side (see `CombatSideState.rememberedSpellIds`). */
  rememberedSpellsFor?(side: Side): readonly string[];
  /** Mossmemory Colossus — resummon up to `count` of the Beasts that died EARLIEST this combat on `side`,
   *  excluding `excludeUid` (the Colossus itself: the printed rule says "other Beasts"). Returns how many
   *  actually came back — the board cap can refuse some. */
  resummonDeadBeasts?(side: Side, count: number, excludeUid: string): number;
  /** Avenger (Fable): bring back the `count` highest-Attack minions of `side` that died this fight, at full stats, each
   *  attacking at once. Never `by` itself, never the same body twice. */
  returnStrongestDead?(side: Side, count: number, by: Minion): void;
  /** Fire one minion's Rally WITHOUT an attack (Scavvers' Echo) — the shared free-rally primitive, so the
   *  tally bump and quest halves ride along exactly as an attack-path rally would. */
  triggerRally?(m: Minion): void;
  /** A Discover spell was cast mid-combat (Quil / Sporebat / a taught Pup). The modal can't open in a fight,
   *  so the CAST carries back (`playerDiscoverCasts`) and settle queues the real Discover. Player-only. */
  queueDiscoverCast?(spellId: string, side: Side): void;
  /** A shop-buff spell was cast mid-combat: bank a one-time buff for the NEXT shop (the run's `nextShopBuff`
   *  channel, via `playerNextShopBuff`). Player-only. */
  gainNextShopBuff?(attack: number, health: number, side: Side): void;
  /** Abhorrent Horror: total Fodder stats consumed this turn for a given side (attack + health) — the player's
   *  live run state, or a served enemy's captured tally. `scGainFodderStats` reads its OWN side at Start of
   *  Combat (so an enemy Horror gains the ENEMY's consumed stats, not the player's). {0,0} if none. */
  fodderConsumedFor(side: Side): { attack: number; health: number };
  /** Karthus: permanently raise run-wide Undead buy-time attack by `amount` (player only). Carried back
   *  via CombatResult.playerUndeadBuyAtkGain, stacked into undeadBuyAtk and applied to the run board. */
  grantUndeadBuyAtk(amount: number, side: Side): void;
  /** Elderhorn's extra BEAST trigger fires. BOTH sides accumulate (the value reads live for the rest of the
   *  fight — an enemy Elderhorn's Ritual must grow its own later Echoes too); only the player half carries
   *  back via `CombatResult.playerBeastExtraGain`. */
  gainBeastExtra(hunt: number, ritual: number, side: Side, sourceUid?: string): void;
  /** Watcher (casting Lantern of Souls): permanently raise the run-wide Undead aura by +attack/+health
   *  (player only) — the Lantern channel (`undeadAttackBonus`/`undeadHealthBonus`). Live for this fight's
   *  later summons + carried back via CombatResult.playerUndeadAuraGain. */
  grantUndeadAura(attack: number, health: number, side: Side): void;
  /** Imp King / Brood Matron Avenge: permanently raise the run-wide Imp buff by +atk/+hp (player only).
   *  Carried back via CombatResult.playerImpBuffGain → added to RunState.impBuff so future Imps inherit it. */
  /** No `sourceUid`: unlike `gainTavernBuy`, this already emits a `tribeAura` event, which the replay blooms
   *  as the board aura-wash — so the gain is cued without needing a second channel. */
  grantImpBuff(attack: number, health: number, side: Side): void;
  /** Right Hand Hank (Echo) — from combat, grow the run's right-most Shop-slot buff by +atk/+hp (player only).
   *  Carried back via CombatResult.playerRightmostSlotBuff → added to RunState.rightmostSlotBuff (the same
   *  accumulator Market Tormentor grows), which applyShopRefreshed re-lands on the next roll's right-most. */
  grantRightmostSlotBuff(attack: number, health: number, side: Side, sourceUid?: string): void;
  /** Wolvie (Echo) — queue a one-shot buff for the NEXT `tribe` minion `side` summons this combat. Consumed at
   *  the summon chokepoint (front of the queue), so two Wolvies stack as two separate next-summon grants. */
  /** `sourceUid` = the Echo minion that queued it (Wolvie), so the paid summon's buff is attributed to that
   *  body and the replay can stream its tendril from the slot it fell in (2026-09-16). */
  queueNextSummonBuff(side: Side, tribe: Tribe, attack: number, health: number, sourceUid?: string): void;
  /** Rune of the Zoo — how many times Beardsley's summon buff should apply to the CURRENT summon: the running
   *  combat-summon ordinal for `side` when the rune is held (1st summon → 1×, 2nd → 2×, …), else 1. */
  zooReps(side: Side): number;
  /** Chorus Engine — raise the run's ATTACHMENT (Magnetic) enchant from combat. The recruit twin is Scrap
   *  Herald's `battlecryBuffMagnetics`: buff every Magnetic on board + in hand, and stack the aura so future
   *  Attachments inherit it. Only the player carries back (the enemy is regenerated each wave). */
  grantMagneticBuff(attack: number, health: number, side: Side): void;
  /** The side's LIVE Imp Aura this fight (seeded from run state, advanced by in-combat Imp buffs). Chef Raag
   *  reads it to give your minions stats equal to it. */
  impAura(side: Side): { attack: number; health: number };
  /** CONDUCTOR's run-wide improvement for a side: the carried value (`CombatSideState.conductorBuff`). */
  conductorTally(side: Side): number;
  /** ORCHESTRAL (R-S6-ORCHESTRAL-01): the side's improves so far, this fight's included. A count: each card has its own amount. */
  orchestralImproves(side: Side): number;
  /** Count `times` more improves: live for the rest of this fight, carried back PERMANENTLY at settle via
   *  `ShoutCarry.orchestralImproves`. */
  improveOrchestral(times: number, side: Side): void;
  /** DUOS (owner design 2026-10-30): a team effect from a combat body. `self` lands on this side's run at settle,
   *  `mate` goes to the teammate; both ride `ShoutCarry.teamEffects`. Optional: a context without it drops it. */
  sendTeam?(effect: TeamEffect, self: boolean, mate: boolean, side: Side, srcUid?: string): void;
  /** Bane (combat, reacting to Ryme's battlecry replays): permanently enchant the Fodder card type run-wide
   *  by +atk/+hp (player only). Carried back via CombatResult.playerFodderBuffGain → `buffFodderRunWide`. */
  grantFodderBuff(attack: number, health: number, side: Side): void;
  /** Deal damage to a combat minion (used by Start-of-Combat and on-break effects). `source` credits the
   *  damaging minion — pass it so effects keyed on "a friendly Demon dealt damage" (and kill attribution) see
   *  it (e.g. Fel Spikes' Echo attributing each hit to itself). */
  damage(target: Minion, amount: number, poison?: boolean, bypassShield?: boolean, source?: Minion): void;
  /** Deal damage to `target` WITHOUT resolving its death (overkill: a body already at ≤0 still reads it). For a
   *  multi-volley Echo (Fel Spikes, gilded / Sylus / Echohorn) that hits the SAME captured targets each pass and
   *  DEFERS every death to the end via `resolveEchoDeath` — so a token a victim summons on death (Void Panther's
   *  cubs) is created after all the damage, not caught by a later volley, and a low-HP victim reads each volley's
   *  number and procs the per-volley reactors instead of vanishing after the first. */
  damageDeferred(target: Minion, amount: number, source?: Minion): void;
  /** Set 4 (R-WOUND-01): run `fn` (a beat of hits) with every `onDamaged` emit HELD; returns one thunk per held emit,
   *  in hit order, so the caller can release each reaction on its own wave AFTER the hit beat. Nests safely. */
  woundHits(fn: () => void): (() => void)[];
  /** Resolve a death that `damageDeferred` left pending: if `target` is at ≤0 and not yet dead, kill it now
   *  (firing its Deathrattle / Rise). Call after the LAST volley so consequences land once, after the damage. */
  resolveEchoDeath(target: Minion, source?: Minion): void;
  /** Run `fire` inside a multi-fire echo DEFER scope: every `resolveEchoDeath` inside it QUEUES its death, and
   *  the whole set flushes ONCE when the outermost scope closes — so a golden Echohorn's two rally triggers (or
   *  any stacked forced Echo) accumulate onto the same board with NO death resolved between them, exactly like a
   *  death-fired spray. Optional: a context without it (recruit arena, tests) runs `fire` directly, as before. */
  withEchoDefer?<T>(fire: () => T): T;
  /** Bloodbinder: arm Bleed for this fight — MARK up to `targets` random enemies now (Start of Combat), then every
   *  `everyN` attacks made in the combat (either side), deal this minion's Attack to those SAME marked enemies that
   *  are still alive (never re-rolled; ends the moment the bleeder dies). `targets` already folds in golden. */
  armBleed(minion: Minion, everyN: number, targets: number): void;
  /** Run `fn` inside a fresh presentation WAVE: every event emitted during `fn` (its direct damage, the
   *  synchronous reactor buffs those hits fire, and any deaths they resolve) is stamped with one stable `wave`
   *  id, so the replay shows them as a single simultaneous volley and inserts a short pause before the next
   *  wave. Used by multi-pass AoE echoes (Fel Spikes) to pace each pass. Purely presentational — it changes no
   *  resolution order or outcome; nesting is supported (an inner wave shadows the outer for its duration). */
  wave<T>(fn: () => T): T;
  /** Set 2 rune Rough Cut: how many extra Rubies a combat Ruby CAST on a Kobold also casts on a random friendly
   *  non-Kobold on this side (0 = none; one per copy held). */
  roughCutCopiesFor?(side: Side): number;
}

/** SET 2 RUNE BATCH, EPIC TRIBAL (owner 2026-11-12): the printed numbers both phases, the badge and the tests read.
 *  Royal Treasury: "When you buy 5 Dwarves, gain +1 maximum Gold." Feral Return: "Beasts that Rise gain +5/+5."
 *  Hellfire: "deal 1 damage to all enemies". Wildfire: "(3 times per combat.)" Gem Rain:
 *  "cast 2 permanent Rubies on all your minions". Vein Finder rides the generic `refresh` threshold (per 3). */
export const ROYAL_TREASURY_PER = 5;
export const FERAL_RETURN_GAIN = 5;
export const HELLFIRE_DAMAGE = 1;
export const WILDFIRE_PER_COMBAT = 3;
export const GEM_RAIN_RUBIES = 2;

/** R-FX-ANCIENT-ORIGIN-01: where an Ancient's combat grant visibly starts when it is not the hero-power button. */
export type AncientGrantOriginMod = 'trigger' | 'self';
