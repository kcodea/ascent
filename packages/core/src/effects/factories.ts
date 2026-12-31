import type { BounceProvenance, CardDef, CombatContext, EffectDef, EffectFactoryId, Keyword, Minion, Side, Tribe } from '../types';
import { bodyIsTribe, defIsTribe } from '../combat/tribe';
import { ARENA_EFFECTS, improvingGrant, rubyCastGainOf, pickAutoTarget, spellRefusesTarget, runVaultPulse, withWound, woundActive, type ArenaBody, type EffectArena } from './arena';
import { ALE_IDS, rubyOnSelfExtraCasts, alignAllows, aleGrantCount, boardShoutContributors, chronosOfFire, drakkoOfFire, extraTriggerContributors, extraTriggerFires } from '../types';
import { combatTierCeiling, isLegalRandomCard, isLegalRandomMinion } from '../randomPool'; // R-RANDOM-POOL-01
import { isEchoEffect } from './echo'; // R-ECHO-WATCHER-01
import { canBeGilded, gildEnchantGain } from '../gild'; // the one Gild guard (`noGild`)
import { CASCADES_BEAST_EFFECTS } from './cascadesBeasts'; // Cascades Beasts (owner 2026-11-29)
import { SEASON1_NEUTRAL_EFFECTS } from './season1Neutral'; // Season 1 Symphony
import { HERO_MINION_EFFECTS } from './heroMinionEffects'; // Fable's legends, Nexus's Core
import { SEASON1_BEAST_EFFECTS, grimKillBonus } from './season1Beasts'; // Season 1 Beasts (set 6)
import { SEASON1_SPELL_EFFECTS } from './season1Spells'; // Season 1 spells (set 6)
import { CASCADES_DD_EFFECTS, retaliateHitsLanding, withRetaliateHits } from './cascadesDemonsDragons'; // Cascades, Demons + Dragons
import { SEASON1_UNDEAD_EFFECTS, huskHeldOf, huskRemember, deathTallySummon } from './season1Undead'; // Season 1 Undead (2026-12-21)

/** Re-entrancy guard for Hunter's onGainAttack aura (its +Attack grant would re-fire onGainAttack). Keyed by the
 *  minion object + always cleared in `finally`, so it never pollutes a shared card across combats/turns. */
const huntGuard = new WeakSet<object>();

/**
 * An effect primitive. Bound to a `self` minion and invoked when its subscribed
 * `GameEvent` fires. Factories decide their own relevance from the payload
 * (is this about me? my side? the right tribe?) and mutate state only through
 * the `CombatContext`.
 *
 * Cards reference factories by id (data, not code). Adding a card is data-only
 * unless it needs a genuinely new primitive here.
 */
export type EffectFn = (
  ctx: CombatContext,
  self: Minion,
  params: Record<string, unknown>,
  payload: unknown,
) => void;

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
/** Tripled minions fire their buff/damage effects at doubled magnitude. */
const mul = (self: Minion): number => (self.golden ? 2 : 1);

/**
 * R-TARGET-03 — NO CARD TARGETS ITSELF (owner ruling 2026-09-18, global). Every combat effect that CHOOSES a
 * friendly body — a random pick, a minion-cast targeted spell — draws from this pool: the living friends
 * WITHOUT the source. Positional reads ("adjacent", "left-most", "on this") are not choices and keep their own
 * membership. The shop twin is `othersOnBoard` (recruit.ts); the arena twin is `others` (arena.ts).
 */
export function otherFriends(ctx: CombatContext, self: Minion, pred?: (m: Minion) => boolean): Minion[] {
  return ctx.living(self.side).filter((m) => m !== self && (!pred || pred(m)));
}
/** Re-entrancy depth of the "a Dwarf gained Attack" watchers (Kneel / Tankerchief) — see `onTribeGainAttackBuffSelf`.
 *  Module-local like `huntGuard`: combat is synchronous and single-threaded, so a counter is exactly right. */
let gainWatchDepth = 0;
/** Gem Sage's combat latch: true while a Sage is granting its random Ruby, so a Ruby a Sage grants never triggers
 *  a Sage (this one or a copy). The combat twin of `gemSageMinting` in the run's `recruit.ts`. */
let gemSageGranting = false;
/** Candle Conduit's latch: a Ruby gotten because a Conduit cast one never makes a Conduit cast again (R-CONDUIT-01). */
let conduitCasting = false;

/** `onGainCard` is a BUS broadcast, and the bus reaches every subscribed body on BOTH sides. "Your hand" means
 *  the owner's, so a reactor only fires for a card that reached its OWN side's hand — without this an enemy
 *  Gangplank would pay itself every time the player conjured something. */
const gainedByOwnSide = (self: Minion, payload: unknown): boolean =>
  (payload as { side?: Side } | undefined)?.side === self.side;

/** Set 2 — "Play `per` Rubies on your [tribe] minions" in COMBAT: every living friend of `tribe` (or all
 *  friends if `tribe` is empty) gets `per` Ruby buffs, a Ruby being base 1/1 + this side's `rubyBonus`. The gift
 *  is PERMANENT — recorded as `permaGain` for EVERY recipient (not just Engraved ones; owner: Ruby buffs are
 *  always permanent) so it carries back to the run board via `playerPermaBuffs`. Shared by every "play Rubies"
 *  combat trigger (Start-of-Combat / Avenge / Rally). */

/**
 * THE combat spell-cast path. Every minion that "casts a Shop Spell" mid-fight must come through here.
 *
 * Before this existed (owner report 2026-08-07) each caster hand-rolled the same three lines — decide how many
 * times to cast, call `ctx.castSpell`, apply the effect — in eight separate places. That is why "your Shop
 * Spells cast an extra time in combat" had nowhere to hook: there was no single owner of the repetition count.
 * Now there is. `body` is the spell's actual effect, run once per cast.
 *
 * The count is `golden x (1 + the side's granted extras)`. Golden has always meant TWO GENUINE CASTS rather
 * than one doubled cast — so in-combat spell reactions (Guel, Forsaken Weaver, Spirit Pup, the `spellsCast`
 * carry-back) fire per cast, exactly as a hand-played "twice" resolves. Extras stack on top the same way.
 *
 * NOT routed through here: a combat RUBY (see `playRubyOn`). A Ruby is not a Shop Spell, so a "your Shop Spells cast
 * again" grant must not multiply it, and Rune of the Spellstone counts only hand-cast Rubies (R-SPELLSTONE-01), which
 * combat never has.
 */
/**
 * TEMPORAL-WINDOW PROVENANCE (Docbot handoff §5.3) — a PURELY OBSERVATIONAL tap on every per-instance
 * Avenge window read. `avengeCountFor` is the single chokepoint every minion-level avenge factory counts
 * through, so one hook here sees every observation with full instance provenance:
 *
 *   · which source INSTANCE observed (uid + cardId + side — two same-card bodies stay distinct);
 *   · its ENTRY SEQUENCE (`baseline`: the side's death tally when this body's window opened — 0 for a
 *     start-of-fight body, stamped at placeSummon / the Rise return otherwise);
 *   · the OBSERVED EVENT SEQUENCE (`count`: the side's raw death tally at this observation);
 *   · the counter BEFORE/AFTER the window subtraction (`count` raw vs `seen` in-window).
 *
 * Trigger EMISSION is deliberately not duplicated here — it is already provable from the event log (the
 * factory's own buff/summon/improve/... events, stamped `avenge:true`), and an oracle must read emission
 * from the authoritative log rather than trusting a side channel. The observer is undefined outside tests
 * (the docbot temporal-window suite installs it), costs one null-check per observation, and can never
 * change gameplay: it receives values, returns nothing, and nothing here reads it back.
 */
export interface AvengeWindowObservation {
  /** The observing source instance. */
  sourceUid: string;
  sourceCard: string;
  side: Side;
  /** The side's death tally when this instance's observation window opened (its entry sequence). */
  baseline: number;
  /** The side's raw death tally at this observation (the observed event sequence). */
  count: number;
  /** The instance's in-window counter: `count - baseline` — what the factory actually thresholds on. */
  seen: number;
}
let avengeWindowObserver: ((o: AvengeWindowObservation) => void) | undefined;
/** Install (or clear, with no argument) the test-only temporal-window observer. Docbot suite use only. */
export function setAvengeWindowObserver(fn?: (o: AvengeWindowObservation) => void): void {
  avengeWindowObserver = fn;
}

/** A minion's OWN view of the side's Avenge tally — the run total minus its post-Rise baseline (owner ruling
 *  2026-08-08: a risen body's Avenge progress restarts at 0). Every minion-level avenge factory must count
 *  through this rather than reading the payload count raw, or a Rise carries the old progress through. */
export function avengeCountFor(self: Minion, count: number): number {
  const seen = count - (self.avengeBaseline ?? 0);
  avengeWindowObserver?.({
    sourceUid: self.uid, sourceCard: self.cardId, side: self.side,
    baseline: self.avengeBaseline ?? 0, count, seen,
  });
  return seen;
}

export function castInCombat(ctx: CombatContext, self: Minion, body: () => void, spellId?: string): void {
  const base = Math.max(1, ctx.spellCastRepsFor?.(self.side) ?? 1);
  // QUEEN MORRO (owner 2026-12-11: "your shop spells cast an additional time in combat"): her extra casts are for SHOP
  // spells only, so they wait for the cast's identity. A caller that names the spell settles it before the first cast;
  // one that only settles it inside the body (a random pick, a taught spell) settles it on its first cast, and the
  // extra casts follow. A Ruby, a Whisper, a Gift or a reward spell never gets them.
  const morro = Math.max(0, ctx.combatSpellsExtraFor?.(self.side) ?? 0);
  const isShop = (id: string | undefined): boolean => !!id && isShopPoolSpell(ctx.getCard(id), ctx.poolCards(self.side));
  let reps = mul(self) * (base + (morro > 0 && isShop(spellId) ? morro : 0));
  let settled = morro <= 0 || !!spellId;
  for (let i = 0; i < reps; i++) {
    ctx.castSpell(self.side);
    // THE CAST'S IDENTITY (Goldilox, owner 2026-09-24: "shop spells cast from anywhere count … this should work
    // in combat"). The `spellCast` trigger above fires before the body and knows only THAT a spell was cast; a
    // watcher that cares WHICH spell (a Shop-pool spell, not a Ruby, Clue or token) needs the id, which many
    // callers only settle inside the body (a random pick, a taught spell). So each repetition opens a probe:
    // the caller's explicit `spellId`, else the first `withCastingSpell` mark inside the body, names it. A
    // nested cast opens its own probe, so an inner cast never renames the outer one.
    const outer = ctx.castProbe;
    const probe: { spellId?: string } = { spellId };
    ctx.castProbe = probe;
    try { body(); } finally { ctx.castProbe = outer; }
    if (probe.spellId) ctx.spellResolved?.(self.side, probe.spellId);
    if (!settled) {
      settled = true;
      if (isShop(probe.spellId)) reps += mul(self) * morro;
    }
  }
}

/**
 * Is `def` a SHOP SPELL for the purposes of "when you cast a Shop spell" (Goldilox, owner 2026-09-24): a spell
 * drawn from the set's Shop-spell pool — Dwarven Ales included — and never a Ruby, a Gift, or a
 * reward/token spell ("not rubies, clues or generic spells"). Since 2026-12-03 a card-minted Shop spell (`mintedShopSpell`:
 * Tower Shield, Clue) counts too, with no pool membership (R-HANDSPELL-SHOPBUFF-01). `pool` is the side's set pool (`poolOf(state).all`
 * in the shop, `ctx.poolCards(side)` in combat); membership is what separates a Shop spell from a generic one.
 */
export function isShopPoolSpell(def: CardDef | undefined, pool: readonly CardDef[]): boolean {
  if (!def?.spell || def.token || def.gift || def.ruby) return false;
  // A card-minted Shop spell (Tower Shield, Clue) is a Shop spell in rules but never in the pool (R-HANDSPELL-SHOPBUFF-01).
  if (def.mintedShopSpell) return true;
  return pool.some((c) => c.id === def.id);
}

/**
 * Goldilox's growth per Shop-spell cast: the printed +a/+h, ×2 gilded, × `handMult` (the printed "Gains 2x while
 * in hand") when the card is in the HAND. ONE function for the shop factory, the combat board factory, the
 * combat hand dispatch and the live text, so no surface can disagree about the number.
 */
export function shopSpellGrowth(params: Record<string, unknown> | undefined, golden: boolean, inHand: boolean): { attack: number; health: number } {
  const g = golden ? 2 : 1;
  const hm = inHand ? Math.max(1, num(params?.handMult, 1)) : 1;
  return { attack: num(params?.attack, 0) * g * hm, health: num(params?.health, 0) * g * hm };
}

/** Exported for the Rune of Gemstorm handler in simulate.ts — the ONE Ruby-play primitive. Anything that
 *  "plays a Ruby" in combat must come through here: a hand-rolled `ctx.buff` with Ruby-shaped stats misses
 *  the Deepdelve multiplier, the target's `onRubyPlayed` listeners and the `rubyGain` ledger — which is exactly
 *  the bug the Gemstorm rune shipped with (owner report 2026-08-06). It never counts a Shop-spell cast: the
 *  Spellstone counts hand-cast Rubies only (R-SPELLSTONE-01). */
export function playRubyOn(ctx: CombatContext, self: Minion, target: Minion, per: number, permanent = false, extra?: { attack: number; health: number }): void {
  if (per <= 0) return;
  const per0 = per; // the caller's Ruby count, before this landing's multipliers (Rough Cut's extra cast re-applies them)
  // DANNY (Season 1): "Rubies cast on this cast an additional time" (x2 Gilded), read off the TARGET.
  per += per0 * rubyOnSelfExtraCasts(target, ctx.getCard(target.cardId));
  // RUNE OF BATTLE REFRACTION: living Prismcasters repeat Rubies played during combat, exactly as they repeat
  // hand-played Rubies in the shop (`rubyExtraCast`). Folded into `per` at this single chokepoint, so every
  // combat Ruby source (Candle Conduit, Geode Guardian, Distillation) refracts identically — and since the
  // repeats ride the SAME call, there is no recursion to guard.
  per += ctx.battleRefractionRepsFor?.(self.side) ?? 0;
  // QUEEN MORRO repeats SHOP spells only since 2026-12-11 (`castInCombat`); from 2026-10-14 to 2026-12-10 she repeated a
  // Ruby played here too ("counts all spells, rubies"). A Ruby is never a Shop spell, so nothing is folded here.
  const rb = ctx.rubyBonusFor(self.side);
  const mult = rubyMultiplierFor(ctx, self.side); // Deepdelve Paragon
  // `extra` folds a flat per-Ruby bonus into each Ruby (Veinstorm's spell power, owner ruling 2026-08-26), so a
  // combat Veinstorm Ruby is worth exactly what the Shop half lands.
  const a = (1 + rb.attack + (extra?.attack ?? 0)) * per * mult;
  const h = (1 + rb.health + (extra?.health ?? 0)) * per * mult;
  // RUNE OF ENGRAVING GEMS: every Ruby applied in combat carries back to the run board. Forced at this single
  // chokepoint (like Battle Refraction above), so EVERY combat Ruby source becomes permanent together rather
  // than each caller having to opt in — a per-source opt-in is exactly how one would get missed.
  const runeEngraved = !permanent && !!ctx.rubiesPermanentFor?.(self.side);
  const engraved = permanent || runeEngraved;
  // Rune of Engraving Gems bursts on the badge when IT is why this combat Ruby became permanent (not when the
  // Ruby was already permanent for another reason). `ctx.log` of a questTrigger is the factories-side
  // equivalent of `fireTrigger` — same channel, no new context hook (see the runeFloodedVault stamp).
  if (runeEngraved) ctx.log({ type: 'questTrigger', flag: 'runeEngravingGems', side: self.side });
  applyRubyStats(ctx, self, target, a, h, engraved);
  // Set 3 design pass: the Keepsake Gem / the Gem Star hear the CAST (a hop below never reaches this).
  ctx.onRubyCast?.(self.side, self, target, per, a, h);
  // SET 2 RUNE ROUGH CUT: a Ruby CAST on a Kobold also casts one on a random living friendly non-Kobold (per copy held). A
  // real cast (its own `playRubyOn`, so its multipliers, permanence and cast watchers apply), with the caller's Ruby count
  // before this landing's multipliers (`per0`). The extra landing is never on a Kobold (All-types bodies are Kobolds), so
  // it can never re-trigger this: no chain.
  const roughCut = ctx.roughCutCopiesFor?.(self.side) ?? 0;
  if (roughCut > 0 && bodyIsTribe(target, 'kobold', ctx.getCard(target.cardId))) {
    let fired = false;
    for (let k = 0; k < roughCut; k++) {
      const others = ctx.living(self.side).filter((x) => x !== target && !x.dead && !bodyIsTribe(x, 'kobold', ctx.getCard(x.cardId)));
      if (others.length === 0) break;
      if (!fired) { ctx.log({ type: 'questTrigger', flag: 'runeRoughCut', side: self.side }); fired = true; }
      playRubyOn(ctx, self, ctx.rng.pick(others), per0, permanent, extra);
    }
  }
  // RUNE OF RUPTURED RUBIES (owner 2026-09-25): "Your Rubies cast in combat bounce twice." Every combat Ruby, from any
  // source, hops to a random OTHER living friendly minion twice (per copy held) after it lands, carrying its stats
  // only (the R-RUBY-02 hop: `applyRubyStats`, no watchers, so a hop never re-bounces) and inheriting the landing's
  // permanence (the Double Trouble rule). Combat only: this is the combat Ruby primitive; the Shop never reads it.
  const rupture = ctx.rubyRuptureBouncesFor?.(self.side) ?? 0;
  if (rupture > 0) {
    let hopped = false;
    for (let b = 0; b < rupture; b++) {
      const others = ctx.living(self.side).filter((x) => x !== target && !x.dead);
      if (others.length === 0) break;
      if (!hopped) { ctx.log({ type: 'questTrigger', flag: 'runeRupturedRubies', side: self.side }); hopped = true; }
      applyRubyStats(ctx, self, ctx.rng.pick(others), a, h, engraved, { from: target.uid, kind: 'ruby' });
    }
  }
  // RUNE OF THE CONDUIT (owner 2026-10-16: "rune of the conduit should work in combat"): "Your Rubies all bounce an
  // additional time." The Shop half (`fireOnRubyPlayed`) gives every Ruby cast one extra hop per copy; this is the
  // same rule for a Ruby cast in combat, on either side. Same hop shape as Ruptured Rubies above: stats only (no
  // watchers, so a hop never re-bounces), a random OTHER living friendly minion, and the landing's permanence is
  // INHERITED (`engraved`) — so a Boulderdash / Kobe / Blazer "permanent Ruby" that bounces lands a PERMANENT hop
  // that carries back to the Shop board (owner 2026-10-16: "those rubies that bounce should be permanent").
  const conduit = ctx.rubyConduitBouncesFor?.(self.side) ?? 0;
  if (conduit > 0) {
    let hopped = false;
    for (let b = 0; b < conduit; b++) {
      const others = ctx.living(self.side).filter((x) => x !== target && !x.dead);
      if (others.length === 0) break;
      if (!hopped) { ctx.log({ type: 'questTrigger', flag: 'runeConduit', side: self.side }); hopped = true; }
      applyRubyStats(ctx, self, ctx.rng.pick(others), a, h, engraved, { from: target.uid, kind: 'ruby' });
    }
  }
  // CANDLE CONDUIT (owner rework 2026-08-07): every Ruby played on this side bounces to 1 more minion per
  // Conduit (golden 2). The bounce is STATS ONLY (`applyRubyStats`, never the watchers below), which is the
  // same no-rebounce guard Resonance Idol's bounce uses — a bounce can never trigger another bounce.
  for (const m of ctx.living(self.side)) {
    if (m.dead) continue;
    for (const eff of m.effects) {
      if (eff.on !== 'rubyPlayedAnywhere' || eff.do !== 'rubyBounceExtra') continue;
      const bounces = m.golden ? 2 : 1;
      for (let b = 0; b < bounces; b++) {
        const others = ctx.living(self.side).filter((x) => x !== target && !x.dead);
        if (others.length === 0) break;
        // A cross-target hop off the Ruby that landed on `target` — stamped for the UI's `ruby-bounce` ribbon.
        applyRubyStats(ctx, self, ctx.rng.pick(others), a, h, permanent, { from: target.uid, kind: 'ruby' });
      }
    }
  }
  // DOUBLE TROUBLE (set 3): when a Ruby is cast on ANOTHER friendly minion, it casts that many on itself.
  //
  // PER RUBY, not per cast (owner ruling 2026-08-31: "a ruby being cast is 1 ruby, so if 2 rubies are cast,
  // that would be 2 rubies"). `per` is the count this call is applying, so it is the multiplier — a single
  // `playRubyOn` carrying 3 Rubies pays Trouble 3, not 1.
  //
  // "ANOTHER minion" is a real separation (owner ruling, same day): a Ruby landing on Trouble itself
  // never triggers it, and — because the Ruby below goes through `applyRubyStats`, which is STATS ONLY and
  // notifies nobody — a second Trouble cannot see this one's payout either. That is the same guard
  // Candle Conduit's bounce and Resonance Idol rely on, and without it two of these would ping forever.
  //
  // PERMANENCE IS INHERITED (owner note): `engraved` is the flag computed for the triggering Ruby, so a Ruby
  // cast off a permanent one is itself permanent — including when the Rune of Engraving Gems is what made the
  // original permanent, since that decision is already folded into `engraved`.
  for (const m of ctx.living(self.side)) {
    if (m.dead || m === target) continue; // never off a Ruby cast on ITSELF — see "another minion" above
    for (const eff of m.effects) {
      if (eff.on !== 'rubyPlayedAnywhere' || eff.do !== 'rubySelfCastPerOtherRuby') continue;
      const reps = per * num(eff.params?.count, 1) * (m.golden ? 2 : 1);
      if (reps <= 0) continue;
      // Its own Rubies are worth what any Ruby is worth right now — same strength, same Paragon multiplier —
      // so it can never be quietly weaker than the Ruby that triggered it.
      // Stamped as a bounce FROM the body the triggering Ruby landed on: the UI draws the `ruby-bounce` ribbon
      // `target` → Trouble (owner ask 2026-09-15). Presentation only — the stats above are unchanged.
      applyRubyStats(ctx, m, m, (1 + rb.attack) * reps * mult, (1 + rb.health) * reps * mult, engraved, { from: target.uid, kind: 'ruby' });
    }
  }
  // ROSEY (Set 3 Kobold, owner 2026-10-22): "When you cast a Ruby, this gains +2/+1 permanently." Every living friendly
  // Rosey (the target included: "you cast" names no target) gains its live grant once PER RUBY (`per`, the Trouble
  // ruling). PERMANENT (owner confirmed 2026-10-22): `buffPermanent` accrues `permaGain`, carried back at settle like
  // an Engraved gain. A plain buff, never a Ruby, so no Ruby watcher hears it and nothing can loop. Hops (bounces,
  // Rupture, the Conduit) and Trouble's self-Rubies are stats only, never casts, so they pay Rosey nothing.
  for (const m of ctx.living(self.side)) {
    if (m.dead) continue;
    const gain = rubyCastGainOf(ctx.getCard(m.cardId), !!m.golden, m.eotTick);
    if (!gain) continue;
    const ga = gain.attack * per, gh = gain.health * per;
    if (ga > 0 || gh > 0) combatArena(ctx, m).buffPermanent(m, ga, gh);
  }
  // NO Spellstone count here, on purpose (R-SPELLSTONE-01, owner 2026-12-01: "make it hand-cast only, blazer stops
  // counting"). The rune reads "Rubies YOU cast": only a Ruby the player casts from hand is a Shop spell, and nothing
  // in combat is cast from hand, so a combat Ruby (Blazer, Attacking Gems, Gemstorm, any card or rune) never fires
  // `castSpell`. The Shop half is the reducer's hand-cast branch (`countRubyAsShopSpell`). The rune's stat half still
  // reaches every combat Ruby through the side's Ruby strength.
  // Tell the TARGET a Ruby landed on it, so its own `onRubyPlayed` effects fire — the combat half of the recruit
  // `fireOnRubyPlayed`. Without this, a Geode Guardian Echo playing Rubies onto a Resonance Idol did nothing
  // (owner report 2026-07-25): the Idol's bounce existed only as a RECRUIT factory, so mid-combat Rubies had no
  // one listening. Only factories with a combat implementation respond; Ruby Broker's Gold, for instance, is
  // meaningless mid-fight and simply has no combat entry.
  ctx.rubyCastOn?.(target, per); // QUEST (minion keyword): "cast N Rubies on this" (Little Batty), before its own listeners
  for (const effect of target.effects) {
    if (effect.on !== 'onRubyPlayed') continue;
    FACTORIES[effect.do]?.(ctx, target, effect.params ?? {}, { minion: target, side: target.side, rubyAttack: a, rubyHealth: h, rubies: per, rubyPermanent: engraved });
  }
}
/** The stat half of playing a Ruby — no `onRubyPlayed` notification, so a BOUNCE can't re-trigger the bounce.
 *  That guard is load-bearing: two adjacent Resonance Idols would otherwise ping a Ruby between each other
 *  forever. (The recruit factory gets the same property by calling `addBuff` directly.) */
/** Set 2 — Deepdelve Paragon: how much your Rubies are worth on `side` right now. 1 with no Paragon out, 2
 *  with one, 3 if it's Gilded (owner clarification 2026-07-25: "+2/+2 Rubies give +4/+4 in combat" — so the
 *  card DOUBLES, it doesn't add double).
 *
 *  Read live rather than snapshotted at Start of Combat, because a Ruby played MID-FIGHT (Geode Guardian's
 *  Echo, Candle Conduit, Frenzied Excavator) has to be multiplied too — that's the half a Start-of-Combat
 *  pass structurally cannot do, and the reason the card looked broken on a Ruby-in-combat board. */
function rubyMultiplierFor(ctx: CombatContext, side: Side): number {
  let mult = 1;
  let best: string | null = null;
  for (const m of ctx.living(side)) {
    if (!m.effects.some((e) => e.do === 'rubyStatMultiplier')) continue;
    const f = m.golden ? 3 : 2;
    if (f > mult) { mult = f; best = m.uid; }
  }
  if (best) logEpicFire(ctx, [best]); // Deepdelve scaled this Ruby (R-FX-EPIC-FIRE-01)
  return mult;
}

/** The nearest LIVING minion on each side of `self`.
 *
 *  A dead minion is only flagged `dead` — it stays in `ctx.boards[side]` — so indexing `arr[i ± 1]` and then
 *  discarding corpses meant a body that died earlier in the fight BLOCKED adjacency, and the live minion just
 *  past it was never reached. That's what made Ryme fire only one of two flanking Battlecries once the fight
 *  was under way, while Soren destroying it at Start of Combat (no corpses yet) fired both — owner report
 *  2026-07-26.
 *
 *  Corpses are invisible to the player, so "adjacent" has to mean adjacent among the living. `ctx.living()`
 *  already gives that ordering, which is how Karwind's neighbours were written; this makes the older
 *  index-the-raw-board sites agree with it instead of quietly meaning something else.
 */
export function livingNeighbours(ctx: CombatContext, self: Minion): Minion[] {
  const alive = ctx.living(self.side);
  const raw = ctx.boards[self.side];
  const i = raw.indexOf(self);
  if (i < 0) return [];
  // `self` may itself be dead (a Deathrattle), so it won't appear in `alive` — find where it SAT by walking
  // outward from its raw index and taking the first living body on each side.
  const before: Minion[] = [];
  const after: Minion[] = [];
  for (let k = i - 1; k >= 0; k--) if (!raw[k]!.dead && raw[k]!.health > 0) { before.push(raw[k]!); break; }
  for (let k = i + 1; k < raw.length; k++) if (!raw[k]!.dead && raw[k]!.health > 0) { after.push(raw[k]!); break; }
  void alive;
  return [...before, ...after];
}

function applyRubyStats(ctx: CombatContext, self: Minion, target: Minion, a: number, h: number, permanent = false, bounce?: BounceProvenance): void {
  // `true` = tag the log event as a Ruby, for the UI's Ruby-landed cue; `bounce` = a cross-target re-cast's provenance.
  // `landed` is what actually reached the body (a golden Taurus's `gainMult` doubles it) and whether the body KEPT it
  // (Engraved: native EG, Taurus's Start-of-Combat EG, or a live Transcendant aura). Every Ruby ledger below reads
  // `landed`, never the raw `a`/`h`, so the Ruby attribution matches the stats the body really gained.
  const landed = ctx.buff(target, a, h, self.uid, true, bounce);
  const la = landed.attack;
  const lh = landed.health;
  // Remember these as RUBIES, not just stats — Gemheart Carver's Echo scales off "the Rubies on this minion",
  // and a plain `ctx.buff` is indistinguishable from any other combat buff. Combat-local (see `rubyGain`);
  // the recruit-phase equivalent is the `Ruby` entry in `buffs`.
  target.rubyGain = { attack: (target.rubyGain?.attack ?? 0) + la, health: (target.rubyGain?.health ?? 0) + lh };
  // Combat Rubies are TEMPORARY by rule (owner ruling 2026-07-31, off the Gemstorm rune): they persist only
  // on an ENGRAVED minion — whose `ctx.buff` above already accrued the gain into `permaGain` — or when a card
  // explicitly prints "permanently" (Kobe / Boulderdash / Blazer, Rune of Engraving Gems).
  // `permaRuby` is the LABEL for the kept share, so the carry-back split (Ruby vs the rest, `carryBacksFor`)
  // attributes it as a Ruby. R-RUBY-ENGRAVED-01 (owner 2026-11-02: "the buffs that are rubies should be counted as
  // ruby buffs"): an ENGRAVED Ruby carries home as a Ruby. Keyed on `landed.kept`, not the EG keyword, so a Ruby on a
  // Dragon beside Transcendant (an aura Engrave, no keyword) is labelled Ruby too, and a permanent Ruby there is not
  // accrued into `permaGain` a second time.
  // (A kept Ruby needs nothing more here: `ctx.buff` booked it under 'Ruby' in `permaRows`, R-ENGRAVE-05.)
  if (!landed.kept && permanent) {
    // A card that explicitly prints "permanently": accrue BOTH permaGain (so the carry-back filter at settle picks it
    // up — ctx.buff only accrues permaGain for Engraved bodies) AND permaRuby (so the split labels it a Ruby).
    target.permaGain = { attack: (target.permaGain?.attack ?? 0) + la, health: (target.permaGain?.health ?? 0) + lh };
    target.permaRuby = { attack: (target.permaRuby?.attack ?? 0) + la, health: (target.permaRuby?.health ?? 0) + lh };
  }
}
/** Party Crasher (`k_gemstorm`): the card Uninvited Guests widens to Beasts. */
const PARTY_CRASHER_ID = 'k_gemstorm';

function playRubies(ctx: CombatContext, self: Minion, per: number, tribe: string, permanent = false): void {
  if (per <= 0) return;
  for (const m of ctx.living(self.side)) {
    if (tribe && !bodyIsTribe(m, tribe, ctx.getCard(m.cardId))) continue; // R-ALL-TYPES-EVERYWHERE-01
    playRubyOn(ctx, self, m, per, permanent);
  }
}

interface MinionPayload {
  minion: Minion;
  side?: Side;
}

/** Set 4 damage-taken watchers (Apua / Alan): did a FRIENDLY `params.tribe` minion (default Beast) just take a hit,
 *  and can this watcher answer? A dead watcher never does; one at 0 Health answers only mid-wound (R-WOUND-01). */
function friendlyTribeHit(ctx: CombatContext, self: Minion, params: Record<string, unknown>, payload: unknown): boolean {
  if (self.dead || (self.health <= 0 && !woundActive())) return false;
  const p = payload as MinionPayload & { amount?: number };
  if (!p?.minion || p.minion.side !== self.side || (p.amount ?? 1) <= 0) return false;
  const tribe = str(params.tribe) || 'beast';
  return combatArena(ctx, self).isTribe(p.minion, tribe);
}

/** One body takes `damage`, then gains +health and +attack, through `woundAll` (R-WOUND-01: never lethal when `health` is
 *  at least `damage`; the damage-taken watchers answer the hit). Rune of Aggressive (Season 1). */
export function woundThenBuffCombat(ctx: CombatContext, m: Minion, damage: number, attack: number, health: number, source: string): void {
  const arena = combatArena(ctx, m);
  arena.tick(() => arena.woundAll([m], damage, health, attack > 0 ? () => { ctx.buff(m, attack, 0, source); } : undefined));
}

/** Season 1 Grim: the per-death step its `cardDeathScaler` marker adds to the `tally` key (0 when the card has none). */
function killTallyStep(ctx: CombatContext, tally: string, cardId: string): { attack: number; health: number } {
  const eff = ctx.getCard(cardId)?.effects.find((e) => e.on === 'passive' && e.do === 'cardDeathScaler' && e.params?.cardId === tally);
  return eff ? { attack: num(eff.params?.attack, 1), health: num(eff.params?.health, 1) } : { attack: 0, health: 0 };
}

/** Grant a Divine Shield to a living minion (Mechs). Idempotent; logs a `shieldUp`. */
/** The combat-side `EffectArena` adapter (Step 1 spike). Bodies pass through UNWRAPPED — `Minion` satisfies
 *  `ArenaBody` structurally — and the verbs close over the `CombatContext`, so an arena effect emits the same
 *  events (`shieldUp` etc.) as the legacy body it replaced. `rng()` hands over the fight's threaded stream. */
function combatArena(ctx: CombatContext, self: Minion): EffectArena {
  // Bound to a name so a verb can lean on a sibling verb (`gainRubyStats` reuses `isTribe`, the ONE body-level
  // tribe predicate for combat, instead of growing a raw compare the tribe-predicate ratchet forbids).
  const arena: EffectArena = {
    phase: 'combat',
    self,
    friends: () => ctx.living(self.side),
    hasShield: (t) => (t as Minion).divineShield === true,
    grantShield: (t) => grantShield(ctx, t as Minion),
    buff: (t, a, h, rider) => ctx.buff(t as Minion, a, h, self.uid, undefined, undefined, rider),
    buffPermanent: (t, a, h) => {
      const m = t as Minion;
      ctx.buffForGood(m, a, h, self.uid); // booked home under its giver's own name (R-PERMA-LABEL-01)
    },
    grantRubyPower: (a, h) => ctx.gainRubyBonus(a, h, self.side, self.uid),
    rubyTallyOf: (t) => {
      const m = t as Minion;
      const shopRuby = m.buffs?.find((b) => b.source === 'Ruby');
      return { attack: (shopRuby?.attack ?? 0) + (m.rubyGain?.attack ?? 0), health: (shopRuby?.health ?? 0) + (m.rubyGain?.health ?? 0) };
    },
    summonToken: (id, opts) => {
      const kw = opts?.keywords ? ([...opts.keywords] as Keyword[]) : opts?.keyword ? [opts.keyword as Keyword] : undefined;
      const ov = opts?.attack !== undefined && opts.health !== undefined
        ? {
          attack: opts.attack, health: opts.health, maxHealth: opts.maxHealth ?? opts.health,
          // SC FAMILY (Mirrorhide): the live flags ride the snapshot only when the caller states them —
          // every earlier caller leaves them out, so its snapshot shape is unchanged byte-for-byte.
          ...(opts.divineShield !== undefined ? { divineShield: opts.divineShield } : {}),
          ...(opts.rebornAvailable !== undefined ? { rebornAvailable: opts.rebornAvailable } : {}),
        } : undefined;
      // arg6 is the immediate-attack ("charge") queue — the Smith's token swings the moment it lands.
      return ctx.summon(self.side, ctx.getCard(id), self.uid, kw, opts?.golden ?? false, opts?.charge ?? false, ov, opts?.attackFloor);
    },
    grantNamedCard: (cardId, count) => { for (let i = 0; i < count; i++) ctx.grantToHand(cardId, self.side, self.uid); },
    // Hand bodies carry their def's tribes so the arena's `isTribe` (which reads `tribe` / `tribe2` / the
    // all-types flag off the body) answers for them exactly as it does for a board body.
    // `handHeldFor`: every consumer of this list buffs or reads the hand, and a card a copy was summoned from is still
    // in it (R-HAND-COPIED-01, owner 2026-12-15: War Colt reaches a Griff that was already summoned).
    handMinions: () => ctx.handHeldFor(self.side).map((hcard) => {
      const d = ctx.getCard(hcard.cardId);
      return { ...hcard, keywords: [], tribe: d?.tribe, tribe2: d?.tribe2 } as unknown as ArenaBody;
    }),
    buffHand: (t, a, h) => ctx.buffHand(t.uid, a, h, self.side, self.uid),
    grantRandomSpells: (count) => ctx.grantRandomSpell(count, self.side, self.uid),
    playRubiesOn: (t, per, permanent) => playRubyOn(ctx, self, t as Minion, per, permanent === true),
    // The bounce primitive (Resonance Idol): `self` is the body the original Ruby landed on, `t` the hop's
    // destination — stamped so the UI's `ruby-bounce` ribbon travels self → t. The Ruby's keyword rider (a
    // Warding Ruby's Ward) lands with the hop, Kobold-gated like a direct landing (owner report 2026-09-23).
    // No combat Ruby source names a keyworded Ruby today (`playRubyOn` plays the plain Ruby), so the rider is
    // only ever present here when a payload carries one — the adapter honours it so the phases cannot drift.
    gainRubyStats: (t, a, h, kw, permanent) => {
      const m = t as Minion;
      applyRubyStats(ctx, self, m, a, h, permanent === true, { from: self.uid, kind: 'ruby' });
      if (!kw || m.dead || m.keywords.includes(kw as Keyword)) return;
      if (!arena.isTribe(m, 'kobold')) return; // the Kobold gate, through the one body-level predicate (all-types counts)
      if (kw === 'DS') grantShield(ctx, m);
      else { m.keywords.push(kw as Keyword); ctx.log({ type: 'keyword', target: m.uid, keyword: kw as Keyword, source: self.uid }); }
    },
    neighboursOf: (t) => livingNeighbours(ctx, t as Minion),
    grantMaxGold: (amount) => {
      ctx.grantMaxGold(amount, self.side);
      ctx.log({ type: 'maxGold', target: self.uid, side: self.side, amount }); // either side, side-tagged (R-SYMMETRY-01)
    },
    grantGoldNextTurn: (amount) => { ctx.grantBonusGold(amount, self.side, self.uid); },
    isCelestial: (t) => !!ctx.getCard(t.cardId)?.celestial,
    isImp: (t) => !!ctx.getCard(t.cardId)?.imp,
    isFodder: (t) => !!ctx.getCard(t.cardId)?.keywords.includes('FD'),
    impAura: () => ctx.impAura(self.side),
    deathrattleTally: () => ctx.deathrattleTally(self.side),
    addTribeAura: (tribe, a, h) => ctx.addTribeAura(self.side, tribe as Tribe | 'any', a, h, self.uid),
    // R-AURA-03 (owner 2026-09-28): aura FIRST (so the wash reads before the ticks, as the legacy bodies ordered
    // it), then plain combat buffs — no carry-back channel, so only an Engraved recipient keeps them.
    buffAllOfTribe: (targets, auraTribes, a, h) => {
      for (const t of auraTribes) ctx.addTribeAura(self.side, t as Tribe | 'any', a, h, self.uid);
      for (const t of targets) ctx.buff(t as Minion, a, h, self.uid);
    },
    tribesOf: (t) => {
      const m = t as Minion;
      return [m.tribe, m.tribe2].filter((x): x is Tribe => !!x && x !== 'neutral');
    },
    isUniversalTribe: (t) => (t as Minion).universalTribe === true || !!ctx.getCard(t.cardId)?.universalTribe,
    improveReps: () => ctx.improveRepsFor(self.side),
    conductorTally: () => ctx.conductorTally(self.side),
    orchestralImproves: () => ctx.orchestralImproves(self.side),
    improveOrchestral: (times) => {
      ctx.improveOrchestral(times, self.side);
      // Logged on the beat: `orchestral` + `side` is what the replay folds into that side's Orchestral text, so every one's
      // printed grant climbs the moment a combat Shout improves them. `display` narrates the improver's own amount.
      const own = Number(ctx.getCard(self.cardId)?.effects.find((e) => typeof e.params?.improve === 'number')?.params?.improve ?? 1);
      ctx.log({ type: 'improve', target: self.uid, amount: 0, display: own * times, orchestral: times, side: self.side });
    },
    matriarchReps: () => ctx.matriarchRepsFor(self.side),
    sendTeam: (effect, toSelf, toMate) => ctx.sendTeam?.(effect, toSelf, toMate, self.side, self.uid),
    logSpellProgress: (amount) => ctx.log({ type: 'spellProgress', target: self.uid, amount }),
    logImprove: (amount) => ctx.log({ type: 'improve', target: self.uid, amount }),
    spellsThisTurn: () => ctx.spellsThisTurnFor(self.side),
    shopSpellsThisTurn: () => ctx.shopSpellsThisTurnFor?.(self.side) ?? 0,
    playedThisTurn: (tribe) => ctx.playedThisTurnFor(self.side, tribe as Tribe),
    playedThisGame: (tribes) => ctx.playedThisGameFor?.(self.side, tribes) ?? 0,
    grantRandomFromPool: (pred, count) => {
      // Minions must be LEGAL random minions (R-RANDOM-POOL-01: no Tier 7 below a Tier-7 Shop); spells keep their pool.
      const ceiling = combatTierCeiling(ctx.tierFor(self.side));
      const pool = ctx.poolCards(self.side).filter((c) => pred(c) && isLegalRandomCard(c, ceiling));
      if (pool.length === 0) return;
      for (let i = 0; i < count; i++) ctx.grantToHand(ctx.rng.pick(pool).id, self.side, self.uid);
    },
    grantUndeadAttackAura: (a) => {
      for (const m of ctx.living(self.side)) {
        if (m.tribe !== 'undead' && m.tribe2 !== 'undead' && !(!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) continue;
        ctx.buff(m, a, 0, self.uid);
      }
      ctx.grantUndeadBuyAtk(a, self.side);
    },
    grantMagneticAura: (a, h) => {
      for (const m of ctx.living(self.side)) {
        if (m.keywords.includes('M')) ctx.buff(m, a, h, self.uid);
      }
      ctx.grantMagneticBuff(a, h, self.side); // run-permanent half (settle stacks + buffs run board/hand)
    },
    grantBeastExtra: (hunt, ritual) => ctx.gainBeastExtra(hunt, ritual, self.side, self.uid),
    grantCardTypeBuff: (cardId, a, h) => {
      ctx.grantCardBuff(cardId, a, h, self.side); // carry-back: run board / hand / future copies
      for (const m of ctx.living(self.side)) if (m.cardId === cardId) ctx.buff(m, a, h, self.uid);
    },
    grantFodderAura: (a, h) => {
      for (const m of ctx.living(self.side)) if (ctx.getCard(m.cardId)?.keywords.includes('FD')) ctx.buff(m, a, h, self.uid);
      ctx.grantFodderBuff(a, h, self.side);
    },
    applyBaneDemonWiden: () => {
      const dem = ctx.baneDemonWidenFor(self.side);
      if (!dem || (dem.attack === 0 && dem.health === 0)) return;
      for (const m of ctx.living(self.side)) {
        if (m.tribe === 'demon' || m.tribe2 === 'demon' || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) {
          ctx.buffForGood(m, dem.attack, dem.health, self.uid); // booked home under its giver's own name (R-PERMA-LABEL-01)
        }
      }
    },
    stampKarwindFlash: () => {}, // combat FX ride the buff events
    stripEchoes: (t) => { const m = t as Minion; m.effects = m.effects.filter((e) => !isEchoEffect(e)); },
    nameOf: (t) => (t as Minion).name,
    narrate: (text, cast) => ctx.log({ type: 'sc', source: self.uid, text, ...(cast ? { cast: true } : {}) }),
    activeTribes: () => ctx.activeTribesFor(self.side),
    castTribeAttackSpell: (tribe, amount, spellId) => {
      // One cast per repetition, so an extra-cast grant stacks the aura again rather than doubling one grant.
      castInCombat(ctx, { ...self, golden: false } as Minion, () => {
        const sp = ctx.spellPowerFor(self.side);
        const a = amount + sp.attack;
        const h = sp.health;
        ctx.addTribeAura(self.side, tribe as Tribe | 'any', a, h, self.uid);
        // `spellId` stamped (2026-09-24) so Anubis's Echo cast previews Lantern of Souls like every other cast.
        ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts Lantern of Souls (+${a}/+${h} to your ${tribe})`, ...(spellId ? { spellId } : {}) });
      }, spellId || undefined);
    },
    damageAll: (amount) => {
      for (const sideKey of ctx.sideOrder ?? (['player', 'enemy'] as Side[])) {
        for (const m of [...ctx.living(sideKey)]) ctx.damage(m, amount);
      }
    },
    grantImpAura: (a, h) => {
      for (const m of ctx.living(self.side)) if (ctx.getCard(m.cardId)?.imp) ctx.buff(m, a, h, self.uid);
      ctx.grantImpBuff(a, h, self.side); // permanent — carried back to RunState.impBuff
    },
    hasReborn: (t) => (t as Minion).rebornAvailable === true || t.keywords.includes('R'),
    grantKeywordTo: (t, kw, silent) => {
      const mm = t as Minion;
      mm.keywords.push(kw as Keyword);
      if (kw === 'DS') mm.divineShield = true;
      if (kw === 'R') mm.rebornAvailable = true;
      if (!silent) ctx.log({ type: 'keyword', target: mm.uid, keyword: kw as Keyword, source: self.uid });
    },
    showKeywordGrant: (t, kw) => ctx.log({ type: 'keyword', target: (t as Minion).uid, keyword: kw as Keyword, source: self.uid }),
    grantSpellPower: (a, h) => ctx.grantSpellPower(a, h, self.side, self.uid),
    targetTribe: () => ctx.getCard(self.cardId)?.targetTribe,
    grantReborn: (t) => {
      const m = t as Minion;
      m.keywords.push('R');
      m.rebornAvailable = true;
      ctx.log({ type: 'keyword', target: m.uid, keyword: 'R', source: self.uid });
    },
    isTribe: (t, tribe) => {
      const m = t as Minion;
      return m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe);
    },

    // ── RALLY FAMILY verbs (Step 3 item 4) ──────────────────────────────────────────────────────────────
    enemies: () => ctx.living(self.side === 'player' ? 'enemy' : 'player'),
    damage: (t, amount) => ctx.damage(t as Minion, amount),
    stripKeyword: (t, kw) => {
      const m = t as Minion;
      m.keywords = m.keywords.filter((k) => k !== kw);
      if (kw === 'R') m.rebornAvailable = false; // Rise removed → it can't come back this combat
      ctx.log({ type: 'keywordLost', target: m.uid, keyword: kw as Keyword, source: self.uid });
    },
    spellPower: () => ctx.spellPowerFor(self.side),
    // Every combat cast ANNOUNCES itself with the spell's id (the `sc` + `spellId` rule of 2026-09-01, which
    // `castNamedSpellInCombat` always kept) and MARKS its window (`withCastingSpell`), so its buffs carry the
    // spell too. This verb dropped both: Fatecarver / Taragosa / Hoardbreaker's Growth, Watcher / Wick Mortis's
    // Lantern of Souls and Ashen Broodlord's Staff of Guel cast for real but logged no "X casts Y" line and emitted
    // untagged buffs, so neither the combat cast preview (owner 2026-09-23: "why does fate carver not show the
    // growth preview? warflame does") nor a per-spell effect (owner 2026-09-24: Growth's effect plays wherever it
    // is cast from) could see them, and the Combat Log never named the cast. One announcement per cast, after its
    // body, from the CASTER (not the attacker that triggered it).
    castRepeat: (spellId, body) => {
      const def = spellId ? ctx.getCard(spellId) : undefined;
      castInCombat(ctx, self, () => {
        withCastingSpell(ctx, def?.spell ? def.id : undefined, body);
        if (def?.spell) ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${def.name}`, spellId: def.id });
      });
    },
    castNamedSpell: (spellId) => castNamedSpellInCombat(ctx, self, spellId),
    castNamedSpellOn: (spellId, target, fromEcho) => castNamedSpellOnInCombat(ctx, self, spellId, target as Minion, fromEcho),
    cardDef: (id) => ctx.getCard(id),
    gainShopBuff: (a, h, source) => ctx.gainTavernBuy(a, h, self.side, self.uid, source),
    grantUndeadAura: (a, h) => {
      // The Lantern channel's whole combat ritual: the living Undead feel it NOW, and the run-wide aura is
      // carried back at settle (which is what makes it permanent + visible on the shop board).
      for (const m of ctx.living(self.side)) {
        if (m.tribe === 'undead' || m.tribe2 === 'undead' || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) ctx.buff(m, a, h, self.uid);
      }
      ctx.grantUndeadAura(a, h, self.side);
    },
    grantRubies: (count) => ctx.grantRubies(count, self.side, self.uid),
    grantRandomRubies: (count) => ctx.grantRandomRubies(count, self.side, self.uid),
    grantRandomShoutMinion: (count) => ctx.grantRandomMinion(count, undefined, self.side, undefined, self.uid, undefined, true),
    grantRandomTribeMinion: (count, tribe) => ctx.grantRandomMinion(count, tribe, self.side, undefined, self.uid),
    hasEffect: (t, on, doId) => (t as Minion).effects.some((e) => e.on === on && (!doId || e.do === doId)),
    replayShout: (t) => {
      const m = t as Minion;
      // q-interact-combat-shout-multipliers (owner APPROVE 2026-08-27): a combat Shout re-fire folds the
      // Battlecry multipliers (Drakko), exactly like Ryme / Thunderous Sovereign / Chorus Drake — and like
      // the SHOP's shared `replayBattlecry`, which folds `drummerRepeats` INSIDE the shared body. Folding
      // here (the combat verb) mirrors that boundary, so every arena consumer (Embercrest, …) inherits it
      // and cannot drift flat again. One `battlecryTriggered` emit per fire, matching Ryme's convention.
      const reps = drakkoRepeats(ctx, self.side);
      for (let r = 0; r < reps; r++) fireShout(ctx, self, m, r);
    },
    hasEcho: (t, strict) => (t as Minion).effects.some((e) => isEchoEffect(e) && (!strict || e.do.startsWith('deathrattle'))),
    triggerEchoOn: (t, strict) => {
      const target = t as Minion;
      if (!strict) { triggerEcho(ctx, self, target); return; }
      // Deathsayer's narrower reading, preserved verbatim: ONE `rally` cue, then the Echo procs a real death
      // would produce (every Echo multiplier the side has × this minion's gild), `deathrattle*` ids only.
      ctx.log({ type: 'rally', source: self.uid, target: target.uid });
      const fires = 1 + (ctx.echoExtras?.(target) ?? 0);
      const again = ctx.echoRepeatSources?.(target) ?? [];
      const procs = fires * mul(self);
      for (let r = 0; r < procs; r++) {
        logEchoAgain(ctx, again, target.uid, r % fires);
        ctx.countDeathrattle?.(target.side);
        for (const effect of target.effects) {
          if (effect.on !== 'onDeath' || !effect.do.startsWith('deathrattle')) continue;
          FACTORIES[effect.do]?.(ctx, target, effect.params ?? {}, { minion: target, side: target.side });
        }
      }
    },
    graftEffect: (t, effect) => ctx.grantDeathrattle(t as Minion, [effect]), // grafts + registers ANY effect
    improveAttachments: (a, h) => {
      // Combat only ever reaches the UNWELDED Attachments still on the field; the carry-back applies the same
      // grant at settle to every Magnetic on board and in hand and stacks `magneticBuyAtk/Hp`, so welded, held
      // and future Attachments all inherit it.
      for (const m of ctx.living(self.side)) if (m !== self && m.keywords.includes('M')) ctx.buff(m, a, h, self.uid);
      ctx.grantMagneticBuff(a, h, self.side);
    },

    // ── START-OF-COMBAT FAMILY verbs (Step 3 item 4) ────────────────────────────────────────────────────
    armBleed: (every, targets) => ctx.armBleed(self, every, targets),
    grantSpellCastExtra: (extra) => ctx.grantSpellCastExtra?.(self.side, extra),
    fodderConsumed: () => ctx.fodderConsumedFor(self.side),
    alesLastTurn: () => ctx.alesLastTurnFor?.(self.side) ?? 0,
    engraveNeighbours: (text) => {
      // Taurus's legacy ritual, verbatim: BOARD-SLOT adjacency (the raw board, a dead immediate neighbour is
      // skipped, not walked past), the golden `gainMult` doubling, one `sc` line only if anything landed.
      const board = ctx.boards[self.side];
      const i = board.indexOf(self);
      if (i < 0) return;
      const engrave = (m: Minion | undefined): boolean => {
        if (!m || m.dead || m.health <= 0) return false;
        if (!m.keywords.includes('EG')) m.keywords.push('EG'); // mutates the per-combat clone, never a shared CardDef
        if (self.golden) m.gainMult = 2; // golden: this neighbor's combat stat-gains are doubled
        return true;
      };
      const did = [engrave(board[i - 1]), engrave(board[i + 1])];
      if (did.some(Boolean)) {
        ctx.log({ type: 'sc', source: self.uid, text: text || `${self.name} engraves the line` });
      }
    },
    engraveBoard: () => {
      for (const m of ctx.boards[self.side]) {
        if (m.dead || m.health <= 0) continue;
        if (!m.keywords.includes('EG')) m.keywords.push('EG');
      }
      ctx.log({ type: 'sc', source: self.uid, text: `${self.name} engraves the truth` });
    },
    attackNow: (target) => {
      // Arena Heckler: queue THIS body's out-of-turn strike at `target` and drain it at once (Rune of
      // Forthcoming's shape), so the swing is an ordinary attack exchange in the log — Taunt granted, then the
      // hit — rather than something the rotation picks up later. A dead / 0-Attack body never queues.
      if (self.dead || self.health <= 0 || self.attack <= 0) return;
      ctx.attackNow?.(self, false, target as Minion);
      ctx.flushImmediateAttacks?.();
    },
    castLeftmostHandSpellOnAdjacent: (tribe) => {
      // Quil's legacy ritual, verbatim (see the retired body's comment block for the ruling history).
      if (self.dead) return;
      const id = ctx.leftmostHandSpellFor(self.side);
      const def = id ? ctx.getCard(id) : undefined;
      if (!def?.spell) return;
      const board = ctx.living(self.side);
      const i = board.indexOf(self);
      if (i < 0) return;
      const targets = [board[i - 1], board[i + 1]].filter((m): m is Minion =>
        !!m && (m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)));
      if (targets.length === 0 || !combatCastable(def)) return; // pure tavern work never even counts a cast
      let announced = false;
      castInCombat(ctx, self, () => {
        // Resolved PER CAST, not hoisted: an escalating spell improves itself as it resolves.
        const did = resolveCombatSpellCast(ctx, self, def, targets);
        if (did && !announced) { ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${def.name}`, spellId: def.id }); announced = true; }
      });
    },
    echoEffectsOf: (t) => (t as Minion).effects
      .filter(isEchoEffect)
      .map((e) => ({ ...e, ...(e.params ? { params: { ...e.params } } : {}) })),

    // SET 4 SELF-DAMAGE (R-WOUND-01, owner 2026-10-13 ordering): BEAT 1 every hit (`damageDeferred` — dmg events, a
    // Ward pop, no death mid-step), with the `onDamaged` emits HELD by `woundHits`; then each held reaction on its own
    // wave (one tick per fire: Apua, Alan); then each body's Health on its own wave; then `alsoMend`; then the deferred
    // death checks (no-ops: Health >= damage). Everything that may answer a body at 0 Health runs under `withWound`.
    woundAll: (targets, damage, health, alsoMend) => {
      const live = (targets as Minion[]).filter((m) => !m.dead);
      if (live.length === 0) return;
      // ONE wave for the hits AND their held reactions, hits first: the replay's hit-reaction split (#2074,
      // `hitReactionStart` / `reactionTicks`) gives the hits their own beat, then plays each reaction fire as its own
      // tick on the shared 160 ms stride, so every damage reaction in the game paces the same. Then the Health.
      withWound(() => {
        ctx.wave(() => {
          const reactions = ctx.woundHits(() => { for (const m of live) ctx.damageDeferred(m, damage, self); });
          for (const fire of reactions) fire();
        });
      });
      if (health > 0) ctx.wave(() => { for (const m of live) ctx.buff(m, 0, health, self.uid); });
      if (alsoMend) ctx.wave(alsoMend);
      for (const m of live) ctx.resolveEchoDeath(m, self);
    },
    tick: (fn) => { ctx.wave(fn); },

    rng: () => ctx.rng,
  };
  return arena;
}

function grantShield(ctx: CombatContext, m: Minion): void {
  if (m.dead || m.health <= 0 || m.divineShield) return;
  m.divineShield = true;
  if (!m.keywords.includes('DS')) m.keywords.push('DS');
  ctx.log({ type: 'shieldUp', target: m.uid });
}

/** Whether a minion has a Battlecry at all (any `onPlay` effect) — Ryme targets ANY Battlecry neighbour,
 *  including economy ones (Discover, gain-Gold…) which simply no-op in combat (nothing to do there). */
/** `onPlay` effects that are INTERNAL setup, not a printed **Shout** the player can see.
 *
 *  Living Grimoire arms its own charge on play; its text is "the first spell you cast each turn casts twice",
 *  with no Shout keyword. Because the arming rides an `onPlay`, playing it fired `battlecryTriggered` and
 *  procced Karwind (owner report 2026-07-27). A Shout payoff should only see Shouts the card actually has.
 *
 *  Grimoire is currently the only one — a sweep of every `onPlay` card found no other whose text lacks a
 *  printed Shout/Battlecry keyword. Add to this set (don't special-case at a call site) if another appears. */
export const SILENT_ONPLAY: ReadonlySet<string> = new Set(['battlecryArmGrimoire']);

const hasBattlecry = (m: Minion): boolean =>
  m.effects.some((e) => e.on === 'onPlay' && !SILENT_ONPLAY.has(e.do));

/** Drakko the Drummer's doubling for Ryme's re-fired Battlecries (combat mirror of recruit's `bestCopyRepeats`):
 *  count living Drakkos on `side`, golden → +2 else any → +1 (best single copy, NO stacking). Total = 1 + that,
 *  so one Drakko makes each trigger fire twice, a golden Drakko three times. */
export const drakkoRepeats = (ctx: CombatContext, side: Side): number => {
  const n = 1 + extraTriggerFires('battlecry', ctx.living(side), (id) => ctx.getCard(id));
  // Callers loop this count right away, so a count above 1 is the multiplier adding fires (R-FX-EPIC-FIRE-01).
  if (n > 1) logEpicFire(ctx, extraTriggerContributors('battlecry', ctx.living(side), (id) => ctx.getCard(id)));
  return n;
};

/** `{ drakko }` for fire `r` of a `drakkoRepeats` loop when Drakko added it, else nothing (R-DRAKKO-BEAT-01). */
export const drakkoMark = (ctx: CombatContext, side: Side, r: number): { drakko?: string } => {
  const uid = r > 0 ? drakkoOfFire(ctx.living(side), (id) => ctx.getCard(id), r) : null;
  return uid ? { drakko: uid } : {};
};

/** The "epic fired" marker (R-FX-EPIC-FIRE-01): one presentation-only event per contributing epic minion. */
export function logEpicFire(ctx: Pick<CombatContext, 'log'>, uids: readonly string[]): void {
  for (const source of uids) ctx.log({ type: 'epicFire', source });
}

/** The "Echo again" marker (R-SYLUS-ECHO-AGAIN-01): call right before fire `r` of an Echo's run (0 = the Echo itself,
 *  1.. = its extra fires). Logs one presentation-only event when a Sylus adds that fire. */
export function logEchoAgain(ctx: Pick<CombatContext, 'log'>, sources: readonly string[], target: string, r: number): void {
  const source = r > 0 ? sources[r - 1] : undefined;
  if (source !== undefined) ctx.log({ type: 'echoAgain', source, target });
}

/**
 * ONE combat Shout re-fire, the way every re-trigger card does it (Dawnclaw / Ryme, Thunderous Sovereign,
 * Chorus Drake, the arena's `replayShout` for Embercrest & co.): a COUNTED `shout` event, then the Battlecry's
 * combat effect, then the `battlecryTriggered` bus emit (Karwind / Bane / Embermouth proc per fire).
 *
 * The event is the whole point (owner 2026-09-01). These sites used to log an `sc` narration line per fire,
 * and narration is absorbed silently into the swing's wind-up — so a gilded Drakko's three fires of one Shout
 * pulsed once, floated three identical numbers on one pixel, and were tallied under "Start of Combat". Like
 * `rally`, a `shout` is logged INSIDE the repeat loop so the multiplier survives to the signal; the UI's
 * `shoutFired` channel gives each fire its own beat, and the Combat Log / Procs tab name it as a Shout.
 * Callers still own the repeat loop (`drakkoRepeats` × gild), so the count they compute is the count shown, and they
 * say which fire of that loop this is (`r`), so the one Drakko added is marked as Drakko's (R-DRAKKO-BEAT-01).
 */
export function fireShout(ctx: CombatContext, source: Minion, target: Minion, r = 0): void {
  ctx.log({ type: 'shout', source: source.uid, target: target.uid, ...drakkoMark(ctx, source.side, r) });
  replayCombatBattlecry(ctx, target, source.side); // emits `battlecryTriggered` once per fire, extras included
}

/**
 * The Shouts whose TARGET does not exist mid-fight (the Shop row, the Starform token, Orbit, a Consume) and so
 * cannot finish in combat (R-REALTIME-03, owner 2026-09-26). They still FIRE LIVE: `replayCombatBattlecry` logs
 * each one's line at the moment it fires (and every Shout counter / watcher has already seen the fire); only the
 * part that needs the Shop is applied when the Shop exists again: settle replays it ONCE through its recruit
 * factory, acting as the re-fired body's own run card. Everything NOT listed here has a combat factory.
 * `combatShoutsRealtime.test.ts` fails when an onPlay id is in neither place.
 */
export const SHOP_ONLY_SHOUTS: Readonly<Record<string, { why: string; line: string; /** Said instead of `line`, with the amounts the Shop will really get, so the fight can show them (R-SHOP-STIR-02). */ gives?: (m: Minion, params: Record<string, unknown>) => string }>> = {
  armChooseBoth: { why: "Double Dealer arms her 'first Choose One card you play' latch on her own card; Choose One cards are only played in the Shop (and Start of Turn re-arms her anyway)", line: 'arms for the next Choose One' },
  battlecryAllDemonsConsume: { why: 'Consume is a Shop action: each friendly Demon eats a created Fodder PERMANENTLY through the onConsume pipeline and the Fodder tally, which only run in the Shop', line: 'feeds your Demons when the Shop opens' },
  battlecryConsumeShopRandom: { why: 'the meal is a random Shop minion; no Shop stands mid-fight', line: 'eats from the Shop when it opens' },
  battlecryCreateStarformOrBuff: { why: 'the Starform is a Shop token (created in, and fed from, the Shop row)', line: 'feeds the Starform when the Shop opens' },
  battlecryStarformConsumeShop: { why: 'the Starform (a Shop token) eats a Shop minion', line: 'feeds the Starform when the Shop opens' },
  battlecryTargetConsumesShop: { why: 'the meal is a random Shop minion; no Shop stands mid-fight', line: 'feeds a Demon from the Shop when it opens' },
  buffRightmostSlotPermanent: { why: 'enchants a Shop SLOT (and, with Display Case, the left-most slot too), landing on the offer standing there', line: 'enchants the Shop when it opens',
    gives: (m, p) => `+${num(p.attack, 4) * mul(m)}/+${num(p.health, 4) * mul(m)} right-most Shop minion` },
  triggerAdjacentOrbits: { why: "Orbit is a Shop mechanic (TRIGGER_PHASES.orbit = recruit); the neighbours' Orbit text runs on the Shop board", line: "wakes its neighbours' Orbits when the Shop opens" },
};

/**
 * THE End of Turn effects whose target does not exist mid-fight (R-ROOMWORKS-02). Everything else fired in combat
 * resolves LIVE (`COMBAT_END_OF_TURN`, or a shared Shout body in `FACTORIES`). These do NOTHING when fired in combat,
 * and nothing is carried to the next Shop (owner 2026-11-07: "should do nothing and not fire at start of turn").
 * `combatEndOfTurn.test.ts` fails when an End of Turn id is in neither place.
 */
export const SHOP_ONLY_END_OF_TURN: Readonly<Record<string, { why: string }>> = {
  consumeShopRightmost: { why: 'the meal is a Shop minion; Consume stays a Shop action (R-REALTIME-05)' },
  endOfTurnDemonsConsumeShop: { why: 'the meal is a Shop minion; Consume stays a Shop action (R-REALTIME-05)' },
  endOfTurnAdjacentConsumeFodder: { why: 'Consume stays a Shop action (R-REALTIME-05)' },
  endOfTurnFeastConsume: { why: 'Consume stays a Shop action (R-REALTIME-05)' },
  triggerAdjacentOrbits: { why: 'Orbit is a Shop mechanic (TRIGGER_PHASES.orbit = recruit)' },
  endOfTurnTransformLeftTierUp: { why: 'a transform rewrites the neighbour run card, and a fight body cannot become another card mid-fight' },
  endOfTurnMagnetizeMechs: { why: 'a weld is a permanent change to the run card' },
  buffFodderImpsImproving: { why: 'the improvement and its run-wide Fodder / Imp buffs live on the run, not the fight' },
  endOfTurnCopyLeftmostHandCard: { why: 'the fight only knows hand minions and hand spells apart, so it cannot read the left-most card' },
};

/** R-ROOMWORKS-01 in combat: the same two re-entrancy counters as recruit.ts `SHOUT_EOT_CHAIN`. */
const COMBAT_SHOUT_EOT_CHAIN = { shoutEot: 0, eotShouts: 0 };

/** "Every N turns" fired off-cycle pays only on the turn it procs, and never advances the count. `eotTick` is seeded
 *  from the run card AFTER this turn's real End of Turn already counted the turn (the Shop's End of Turn runs before
 *  the fight), so the due test is the natural one, `tick % every === 0`, not the Shop replay's `(tick + 1)`, which
 *  would pay on the off turn (Bellringer Voss, owner 2026-11-07). A body that never counted a turn is never due. */
// SUPERSEDED 2026-12-03 by the owner's ARMED rule (R-VOSS-ARMED-01): every End of Turn cadence minion in a fight fires
// only while ARMED (`eotArmed`, below), never in the fight right after the turn it fired. One rule for all of them.
const eotCadenceDue = (self: Minion, params: Record<string, unknown>): boolean => eotArmed(self.eotTick, num(params.every, 2));

/**
 * BELLRINGER VOSS's ARMED state (owner ruling 2026-12-03, R-VOSS-ARMED-01): "He only copies while armed." The one
 * authoritative reading, derived from the per-instance End of Turn count `eotTick` (carried on the run card, combat
 * bodies, snapshots and replays, so every phase reads the same value). A fresh Voss (0 turns counted) is NOT armed; the
 * End of Turn that counts a turn and leaves him one short of his cadence ARMS him; the next natural End of Turn copies
 * (Chronos repeats included) and DISARMS him; and so on. An off-cycle End of Turn (a combat re-fire, a Shop replay)
 * copies only while armed and never changes the state. Exported so the Shop factory and the UI read the same rule.
 */
export function eotArmed(eotTick: number | undefined, every: number): boolean {
  const e = Math.max(1, Math.round(every));
  return ((eotTick ?? 0) % e) === e - 1;
}

/** The lone-or-both ends of `bodies` (Kringle). */
const endsOf = (bodies: Minion[]): Minion[] => (bodies.length <= 1 ? bodies : [bodies[0]!, bodies[bodies.length - 1]!]);

/**
 * The COMBAT bodies of the End of Turn effects (R-ROOMWORKS-02, owner 2026-11-07: "This trigger should happen in
 * combat in real time"). Run only when an End of Turn is fired mid-fight (`replayCombatEndOfTurn`); a real End of Turn
 * is always the Shop's. Each mirrors its recruit factory. Stats follow the phase (combat-only, Engraved carries).
 */
const COMBAT_END_OF_TURN: Readonly<Record<string, (ctx: CombatContext, self: Minion, params: Record<string, unknown>) => void>> = {
  spellCopyRecent: (ctx, self) => {
    const id = ctx.lastSpellCastFor?.(self.side);
    if (!id || !ctx.getCard(id)) return;
    for (let i = 0; i < mul(self); i++) ctx.grantToHand(id, self.side, self.uid);
  },
  castSpell: (ctx, self, params) => {
    const def = ctx.getCard(str(params.spellId));
    if (!def || def.singleCast) return;
    const times = num(params.times, 0);
    const perGold = num(params.perGold, 0);
    // `castInCombat` already doubles for a gilded caster, so the count here is the plain one.
    const casts = times > 0 ? times : perGold > 0 ? 1 + Math.floor(Math.max(0, ctx.goldSpentThisTurnFor(self.side)) / perGold) : 1;
    for (let i = 0; i < casts; i++) castNamedSpellInCombat(ctx, self, def.id);
  },
  endOfTurnCastSpellOnSelf: (ctx, self, params) => {
    const def = ctx.getCard(str(params.spellId));
    if (!def || def.singleCast) return;
    for (let i = 0; i < num(params.times, 1); i++) castNamedSpellOnInCombat(ctx, self, def.id, self);
  },
  endOfTurnRecastFirstSpell: (ctx, self, params) => {
    const id = ctx.lastSpellCastFor?.(self.side);
    if (!id) return;
    for (let i = 0; i < num(params.count, 1); i++) castNamedSpellInCombat(ctx, self, id);
  },
  endOfTurnGrantTribe: (ctx, self, params) => {
    if (eotCadenceDue(self, params)) ctx.grantRandomMinion(num(params.count, 1) * mul(self), str(params.tribe), self.side, undefined, self.uid);
  },
  endOfTurnGrantRandomTierCard: (ctx, self, params) => {
    const tier = num(params.tier, 1);
    const pool = ctx.poolCards(self.side).filter((c) => c.tier === tier && !c.token);
    if (pool.length === 0) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.grantToHand(ctx.rng.pick(pool).id, self.side, self.uid);
  },
  endOfTurnGrantSpellChoice: (ctx, self, params) => {
    if (!eotCadenceDue(self, params)) return;
    const ids = Array.isArray(params.cards) ? (params.cards as string[]).filter((id) => !!ctx.getCard(id)) : [];
    if (ids.length === 0) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.grantToHand(ctx.rng.pick(ids), self.side, self.uid);
  },
  /** FABLE, until he Evolves. */
  endOfTurnBuff: (ctx, self, params) => ctx.buff(self, num(params.attack) * mul(self), num(params.health) * mul(self), self.uid),
  /** THE CORE: Attack to every minion on its left, Health to every one on its right (BONDS: both, to all). `corePulse` in the Shop. */
  corePulse: (ctx, self) => {
    const core = self.core;
    if (!core) return;
    const row = [...ctx.living(self.side)];
    const at = row.indexOf(self);
    row.forEach((m, i) => {
      if (core.everyMinion) ctx.buff(m, core.pulse, core.pulse, self.uid);
      else if (i !== at) ctx.buff(m, i < at ? core.pulse : 0, i > at ? core.pulse : 0, self.uid);
    });
  },
  endOfTurnGetRandomSpells: (ctx, self, params) => { ctx.grantRandomSpell(num(params.count, 2) * mul(self), self.side, self.uid); },
  endOfTurnGetRubies: (ctx, self, params) => {
    const count = num(params.count, 1) * mul(self);
    const id = str(params.rubyId);
    if (!id) { ctx.mintRubies(count, self.side, self.uid); return; }
    for (let i = 0; i < count; i++) ctx.grantToHand(id, self.side, self.uid);
  },
  endOfTurnCopyCastSpell: (ctx, self, params) => {
    const id = str(params.which) === 'first' ? ctx.firstSpellThisTurnIdFor(self.side) : ctx.lastSpellThisTurnIdFor(self.side);
    if (!id || !ctx.getCard(id) || NO_COPY_SPELL_IDS.has(id)) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.grantToHand(id, self.side, self.uid);
  },
  endOfTurnCopyNeighbour: (ctx, self, params) => {
    // A combat End of Turn (an Echo re-fire, Roomworks) copies only while ARMED, and leaves him armed (R-VOSS-ARMED-01).
    if (!eotCadenceDue(self, params)) return;
    const board = ctx.living(self.side);
    const i = board.indexOf(self);
    if (i < 0) return;
    for (const n of [board[i - 1], ...(self.golden ? [board[i + 1]] : [])]) {
      const d = n ? ctx.getCard(n.cardId) : undefined;
      if (d && !d.spell && !d.ruby) ctx.grantToHand(d.id, self.side, self.uid);
    }
  },
  endOfTurnBonusGold: (ctx, self, params) => { ctx.grantBonusGold(num(params.amount, 1) * mul(self), self.side, self.uid); },
  addTavernFodder: (ctx, self, params) => { ctx.grantTavernFodder(num(params.count, 1) * mul(self), self.side); },
  endOfTurnBuffWeakestDragon: (ctx, self, params) => {
    const arena = combatArena(ctx, self);
    const dragons = ctx.living(self.side).filter((m) => arena.isTribe(m, 'dragon'));
    if (dragons.length < 2) return;
    const strongest = dragons.reduce((a, b) => (b.attack + b.health > a.attack + a.health ? b : a));
    const weakest = dragons.reduce((a, b) => (b.attack + b.health < a.attack + a.health ? b : a));
    if (weakest === strongest) return;
    const pct = (num(params.pct, 20) * mul(self)) / 100;
    ctx.buff(weakest, Math.round(strongest.attack * pct), Math.round(strongest.health * pct), self.uid);
  },
  endOfTurnPlayRuby: (ctx, self, params) => {
    const arena = combatArena(ctx, self);
    const tribe = str(params.tribe);
    const targets = ctx.living(self.side).filter((m) => (!tribe || arena.isTribe(m, tribe)) && !(params.excludeSelf === true && m === self));
    for (let c = 0; c < num(params.count, 1) * mul(self); c++) for (const t of targets) arena.playRubiesOn(t, 1);
  },
  endOfTurnBuffEndsTribePerCard: (ctx, self, params) => {
    const arena = combatArena(ctx, self);
    const tribe = str(params.tribe);
    const a = num(params.attack, 1) * mul(self);
    const h = num(params.health, 0) * mul(self);
    for (let tick = 0; tick < 1 + ctx.cardsPlayedThisTurnFor(self.side); tick++) {
      for (const t of endsOf(ctx.living(self.side).filter((m) => !tribe || arena.isTribe(m, tribe)))) ctx.buff(t, a, h, self.uid);
    }
  },
  endOfTurnBuffAdjacentPerCard: (ctx, self, params) => {
    const a = num(params.attack, 1) * mul(self);
    for (let tick = 0; tick < 1 + ctx.cardsPlayedThisTurnFor(self.side); tick++) {
      for (const t of livingNeighbours(ctx, self)) ctx.buff(t, a, 0, self.uid);
    }
  },
  endOfTurnBuffRandomTribeRepeatPerPlayed: (ctx, self, params) => {
    const arena = combatArena(ctx, self);
    const tribe = str(params.tribe);
    const a = num(params.attack, 0) * mul(self);
    const h = num(params.health, 0) * mul(self);
    for (let tick = 0; tick < 1 + ctx.spiritsPlayedFor(self.side); tick++) {
      const t = pickAutoTarget(ctx.rng, ctx.living(self.side).filter((m) => arena.isTribe(m, tribe)));
      if (t) ctx.buff(t, a, h, self.uid);
    }
  },
  endOfTurnBuffEndsPerUnusedEquipment: (ctx, self, params) => {
    const a = num(params.attack, 4) * mul(self);
    const h = num(params.health, 4) * mul(self);
    for (let wave = 0; wave < ctx.unusedEquipmentFor(self.side); wave++) {
      const board = ctx.living(self.side);
      for (const t of str(params.scope) === 'all' ? board : endsOf(board)) ctx.buff(t, a, h, self.uid);
    }
  },
  endOfTurnBuffSpellsAndImps: (ctx, self, params) => {
    ctx.grantSpellPower(num(params.attack, 1) * mul(self), num(params.health, 1) * mul(self), self.side, self.uid);
    const ia = num(params.impAttack, num(params.attack, 1)) * mul(self);
    const ih = num(params.impHealth, num(params.health, 1)) * mul(self);
    for (const m of ctx.living(self.side)) if (ctx.getCard(m.cardId)?.imp) ctx.buff(m, ia, ih, self.uid);
    ctx.grantImpBuff(ia, ih, self.side);
  },
  endOfTurnTriggerShouts: (ctx, self, params) => {
    if (COMBAT_SHOUT_EOT_CHAIN.eotShouts > 0) return; // R-ROOMWORKS-01: never nested inside another Shrieker / Moira
    const exclude = Array.isArray(params.exclude) ? (params.exclude as unknown[]) : [];
    const shouters = ctx.living(self.side).filter((m) => m !== self && !exclude.includes(m.cardId) && hasBattlecry(m));
    COMBAT_SHOUT_EOT_CHAIN.eotShouts += 1;
    try {
      for (let n = 0; n < mul(self); n++) {
        for (const m of shouters) if (!m.dead && m.health > 0) fireShout(ctx, self, m);
      }
    } finally {
      COMBAT_SHOUT_EOT_CHAIN.eotShouts -= 1;
    }
  },
};

/** The spell an End of Turn cast would resolve, when it has one: a spell with no combat body does nothing in combat. */
function eotCastNeedsShop(ctx: CombatContext, self: Minion, eff: EffectDef): boolean {
  const id = eff.do === 'endOfTurnRecastFirstSpell' ? ctx.lastSpellCastFor?.(self.side)
    : eff.do === 'castSpell' || eff.do === 'endOfTurnCastSpellOnSelf' ? str(eff.params?.spellId) : undefined;
  const def = id ? ctx.getCard(id) : undefined;
  return !!def && !combatCastable(def);
}

/**
 * Fire `target`'s End of Turn NOW, mid-fight (R-ROOMWORKS-02). The one combat End of Turn chokepoint: Chronos repeats
 * here, each effect resolves live through `COMBAT_END_OF_TURN` (or its shared Shout body), and a Shop-only effect
 * (Consume, Lasso, Orbit, ...) is skipped: it does nothing, now or at the next Shop.
 */
export function replayCombatEndOfTurn(ctx: CombatContext, source: Minion, target: Minion): void {
  const repeats = 1 + extraTriggerFires('endOfTurn', ctx.living(target.side), (id) => ctx.getCard(id));
  for (let r = 0; r < repeats; r++) {
    if (target.dead || target.health <= 0) return;
    // A counted `shout` moment, not `sc` narration: narration is absorbed silently, so the fire needs this signal to
    // get its own beat, its link to the target, and a frame commit for what it does.
    // R-CHRONOS-DRAW-01: a repeat a Chronos on its side added names him, so the replay shows him drawing it in.
    const chronos = r > 0 ? chronosOfFire(ctx.living(target.side), (id) => ctx.getCard(id), r) : null;
    ctx.log({ type: 'shout', source: source.uid, target: target.uid, eot: true, ...(chronos ? { chronos } : {}) });
    for (const eff of target.effects) {
      if (eff.on !== 'endOfTurn' || !alignAllows(eff, target.align)) continue;
      if (SHOP_ONLY_END_OF_TURN[eff.do] || eotCastNeedsShop(ctx, target, eff)) continue;
      const live = COMBAT_END_OF_TURN[eff.do];
      if (live) live(ctx, target, eff.params ?? {});
      else FACTORIES[eff.do as EffectFactoryId]?.(ctx, target, eff.params ?? {}, { minion: target, side: target.side });
    }
  }
}

/** The ids with a live combat End of Turn body (the tripwire reads this). */
export const COMBAT_END_OF_TURN_IDS: ReadonlySet<string> = new Set(Object.keys(COMBAT_END_OF_TURN));

/** Spells a spell-copier never copies (Second Draft would loop the copier itself). Recaller is the exception: it copies
 *  Second Draft, and Second Draft can't target Recaller (`targetNotCards`, owner 2026-12-06). The Shop's `NO_COPY_SPELLS`
 *  is this set, so the two phases can never disagree. */
export const NO_COPY_SPELL_IDS: ReadonlySet<string> = new Set(['seconddraft', 's6_seconddraft']); // + the Season 1 fork (core cannot read content's fork map, so it is named)

/**
 * The SHOP-ONLY half of ONE combat Shout fire (R-REALTIME-03): every `onPlay` effect with no combat factory (only
 * `SHOP_ONLY_SHOUTS` may be such) logs its line NOW, and the card is recorded ONCE for settle, which replays its
 * Shop-only effects through their recruit factories as the body's run card. Every combat site that fires a
 * Shout's `onPlay` effects itself (Shared Scripture, War Chorus, Ancestral Roar) calls this after its loop, so a
 * Shop-only Shout is never silently dropped there either.
 */
export function deferShopOnlyShout(ctx: CombatContext, m: Minion): void {
  let shopOnly = false;
  for (const eff of m.effects) {
    if (eff.on !== 'onPlay' || COMBAT_REPLAYABLE_BATTLECRIES.has(eff.do)) continue;
    const only = SHOP_ONLY_SHOUTS[eff.do];
    if (only) ctx.log({ type: 'sc', source: m.uid, text: only.gives?.(m, eff.params ?? {}) ?? `${m.name} ${only.line}`, side: m.side });
    shopOnly = true;
  }
  if (shopOnly) ctx.deferBattlecry(m.cardId, m.golden, m.side, m.sourceUid);
}

/**
 * Re-fire a minion's Shout (its `onPlay` effects) in COMBAT: Ryme, Rally re-fires, an Ancient of Time, Parting
 * Cry, Shared Scripture, Dawnclaw. Magnitude respects the source's own golden.
 *
 * REAL TIME, EVERY SHOUT (R-REALTIME-03, owner 2026-09-26: *"all shouts should be real time in combat, regardless
 * of what they do/are"*). Every onPlay id in content has a combat factory and resolves HERE, at the moment it
 * fires: cards to hand (live `toHand`, hand reactors), hand buffs, Gold / next-turn Gold / free rolls, run flags
 * and run-wide auras through their carry-back channels. The one exception is `SHOP_ONLY_SHOUTS`: a Shout whose
 * target only exists in the Shop logs its line now and is replayed once at settle (`ctx.deferBattlecry`, carrying
 * the body's run-card uid). The old 2026-08-04 deferral classes (hand grants, run flags, auras, missing state)
 * are all gone: each has its channel now.
 */
export function replayCombatBattlecry(ctx: CombatContext, m: Minion, side: Side = m.side): void {
  // Every Shout lives in FACTORIES (arena-backed, or phase-split) and resolves LIVE here; only SHOP_ONLY_SHOUTS
  // defer their Shop part to settle, where it replays through its recruit factory as the body's own run card.
  // SHOP→COMBAT CARRY-OVER (owner ruling 2026-08-26): a Shout triggered in combat consumes the side's carried
  // shop charges — an unspent War Drum charge on the first Shout, a Warm Embers double on each of the next N
  // (see CombatContext.shoutCarryExtras). Guarded on a real onPlay effect so a no-op call (Ryme re-firing a
  // Shout-less neighbour) never eats a charge. Each extra fire repeats the WHOLE Battlecry, Shop-only defers
  // included — the same "n fires" the shop counter would have paid.
  // R-SHOUT-TRIGGER-01 (owner 2026-10-03): EVERY fire is a Shout trigger, the extra ones included. Each fire emits
  // `battlecryTriggered` (Karwind, Bane, Embermouth, the Shout tally + rune meters, Drake Skull / Twin Sun Oath, the
  // Celestial / Spirit Shout runes), and each EXTRA fire logs its own counted `shout` event so it gets its own beat
  // (the caller logged the first). This is the ONE combat Shout chokepoint: callers never emit the notify themselves.
  const hasShout = m.effects.some((e) => e.on === 'onPlay');
  const fires = 1 + (hasShout ? ctx.shoutCarryExtras?.(side) ?? 0 : 0);
  // Orivax's aura is one of those carried extras: credit him when he is on the board (R-FX-EPIC-FIRE-01).
  if (fires > 1) logEpicFire(ctx, boardShoutContributors(ctx.living(side), (id) => ctx.getCard(id)));
  for (let f = 0; f < fires; f++) {
    if (f > 0) ctx.log({ type: 'shout', source: m.uid, target: m.uid });
    for (const eff of m.effects) {
      if (eff.on !== 'onPlay') continue;
      FACTORIES[eff.do as EffectFactoryId]?.(ctx, m, eff.params ?? {}, { minion: m, side: m.side });
    }
    deferShopOnlyShout(ctx, m);
    ctx.bus.emit('battlecryTriggered', { side, minion: m });
  }
}

/** Trigger a minion's Echo (Deathrattle) WITHOUT it dying — the shared body for Echohorn Stag / Hawkus / Spots.
 *  The Echo fires as many times as a real death would (every Echo multiplier the side has — Sylus, Uron,
 *  Funeral Engine…), then `self`'s gild DOUBLES that whole count. Logs a `rally` cue per proc (the "trigger
 *  this Deathrattle" visual). ANY `onDeath` effect counts, not just ids that start with "deathrattle". */
export function triggerEcho(ctx: CombatContext, self: Minion, target: Minion, sourceMul?: number): void {
  // `sourceMul` overrides the source's gild multiplier (an Ancient firing from a minion's Rise is never gilded).
  const fires = 1 + (ctx.echoExtras?.(target) ?? 0);
  const again = ctx.echoRepeatSources?.(target) ?? [];
  const procs = fires * (sourceMul ?? mul(self));
  const runProcs = (): void => {
    for (let r = 0; r < procs; r++) {
      logEchoAgain(ctx, again, target.uid, r % fires);
      ctx.log({ type: 'rally', source: self.uid, target: target.uid });
      // Route through the ECHO-TRIGGER chokepoint (`ctx.asEcho`), so the "an Echo fired" runes — Aftershocks
      // (+4/+4 to the board), Burrow (a free refresh on a Beast Echo) — see a FORCED trigger exactly like a
      // death-fired one. Owner report 2026-08-20: Aftershocks only fired on a real death, because this loop
      // called the `onDeath` factories directly. ONE wrap per proc (a body with two Echo effects is still one
      // trigger; each multiplier proc is its own). Falls back to a bare run when no chokepoint is supplied,
      // so a context without it (tests, the recruit-phase arena) behaves exactly as before.
      const fire = (): void => {
        ctx.countDeathrattle?.(target.side);
        for (const effect of target.effects) {
          if (!isEchoEffect(effect)) continue;
          FACTORIES[effect.do]?.(ctx, target, effect.params ?? {}, { minion: target, side: target.side });
        }
      };
      if (ctx.asEcho) ctx.asEcho(target.side, fire, target);
      else fire();
    }
  };
  // DEFER every death across ALL procs into one flush: a golden Echohorn triggers its Rally twice, and a
  // Fel-Spikes-style board spray must let a ≤0 victim stay on the board taking hits from every volley of both
  // procs and die ONCE after — no resolve between the two rallies (owner ruling 2026-08-21). Mirrors the
  // death-fired path's scope; a context without `withEchoDefer` (recruit arena, tests) runs the procs directly.
  if (ctx.withEchoDefer) ctx.withEchoDefer(runProcs);
  else runProcs();
}

/** Pick a random stat-granting Tavern spell (spellBuffTarget / spellBuffAll) and return its buff with combat
 *  spell power folded in and scaled by `scale` (golden). Returns null if the pool is empty or the picked spell
 *  grants nothing. Used by the combat spell-cast cards (Spell Drummer, Spark Capacitor). */
function randomStatSpellBuff(ctx: CombatContext, scale: number, side: Side): { spellId: string; attack: number; health: number } | null {
  const pool = ctx
    .allCards()
    .filter((c) => c.spell && !c.singleCast && c.effects.some((e) => e.do === 'spellBuffTarget' || e.do === 'spellBuffAll'));
  if (pool.length === 0) return null;
  const spell = ctx.rng.pick(pool);
  const eff = spell.effects.find((e) => e.do === 'spellBuffTarget' || e.do === 'spellBuffAll')!;
  const sp = ctx.spellPowerFor(side); // per-side: an enemy caster folds the OPPONENT's spell power
  const attack = (num(eff.params?.attack, 0) + sp.attack) * scale;
  const health = (num(eff.params?.health, 0) + sp.health) * scale;
  return attack > 0 || health > 0 ? { spellId: spell.id, attack, health } : null;
}

/**
 * Resolve ONE cast of a Shop Spell mid-fight (owner ruling 2026-08-07): everything that has a meaning outside
 * the tavern resolves in combat — stat buffs, spell power, Gold, free rolls, Rubies, card grants, Discovers
 * (queued for after the fight), shop buffs (banked for the next shop). Only PURE tavern work fizzles:
 * Displacement, gilding, steals, transforms, sells; refresh-shaped specials map to a banked free roll,
 * since there is no live shop to re-stock mid-fight.
 *
 * Returns true if the cast did anything. `targets` is the caster's choice for a TARGETED spell (Quil's
 * adjacency, Badgington's chosen Beast); an untargeted spell ignores it and resolves its own shape.
 * Callers run this INSIDE `castInCombat`, once per repetition — escalating spells advance per cast.
 */
export function resolveCombatSpellCast(ctx: CombatContext, self: Minion, def: CardDef, targets?: Minion[]): boolean {
  // EVERY resolved combat cast marks its window with the spell's id (owner 2026-09-24: effects are wired across
  // every phase and source by default), so each buff it produces carries `spellId` whichever caster reached this
  // resolver — Sporebat, Quil, Mage-Pup, Badgington, the Flooded Vault — not only `castNamedSpellInCombat`.
  return withCastingSpell(ctx, def.id, () => resolveCombatSpellCastInner(ctx, self, def, targets));
}

/**
 * Run `fn` with `spellId` as the combat cast mark (`ctx.castingSpellId`), restoring the outer mark after — a
 * spell cast from inside another cast must not erase its parent's identity. `undefined` leaves the mark alone.
 * THE one choke point that stamps a combat cast's consequences with the spell that caused them, so a per-spell
 * effect (Dragonflame's `buffedOn`, Growth's cast FX) binds to the SPELL in every combat path.
 */
export function withCastingSpell<T>(ctx: CombatContext, spellId: string | undefined, fn: () => T): T {
  if (spellId === undefined) return fn();
  // Name the cast in flight (`castInCombat`'s identity probe) if nothing has named it yet.
  if (ctx.castProbe && ctx.castProbe.spellId === undefined) ctx.castProbe.spellId = spellId;
  const outer = ctx.castingSpellId;
  ctx.castingSpellId = spellId;
  try { return fn(); } finally { ctx.castingSpellId = outer; }
}

function resolveCombatSpellCastInner(ctx: CombatContext, self: Minion, def: CardDef, targets?: Minion[]): boolean {
  const side = self.side;
  const sp = ctx.spellPowerFor(side);
  const alive = (): Minion[] => ctx.living(side);
  const chosen = (): Minion[] => (targets && targets.length > 0 ? targets : alive().filter((m) => m !== self).slice(0, 1));

  // A Discover spell's payload is the OFFER, not effects[] — the modal can't open mid-fight, so the CAST is
  // carried back and settle queues the real pick.
  if (def.discoverOnPlay) { ctx.queueDiscoverCast?.(def.id, side); return true; }

  let did = false;
  // Rune of Living Growth: the Growth spell has permanently grown — the accrual rides the side state
  // (snapshot-captured, so a served board's Growth pays ITS run's value, not the player's).
  const growthPlus = def.id === 'growth' || def.id === 's6_growth' ? (ctx.growthBonusFor?.(side) ?? 0) : 0; // + the Season 1 fork (named: core cannot read content's fork map)
  for (const eff of def.effects) {
    if (eff.on !== 'cast') continue;
    const a = num(eff.params?.attack, 0) + growthPlus;
    const h = num(eff.params?.health, 0) + growthPlus;
    switch (eff.do) {
      // ── stat family ──
      case 'spellBuffTarget': {
        for (const t of chosen()) ctx.buff(t, a + sp.attack, h + sp.health, self.uid);
        did = true; break;
      }
      case 'spellBuffAll': {
        for (const t of alive()) ctx.buff(t, a + sp.attack, h + sp.health, self.uid);
        did = true; break;
      }
      // BLOODLETTING (Season 1): the Shop rule (`SEASON1_SPELL_EFFECTS`), every living friendly minion takes the hit,
      // then +a/+h with spell power folded in, through `woundAll` (never lethal).
      case 'spellBuffAllWound': {
        if (alive().length === 0) break;
        SEASON1_SPELL_EFFECTS.spellBuffAllWound(combatArena(ctx, self), { damage: num(eff.params?.damage, 1), attack: a + sp.attack, health: h + sp.health });
        did = true; break;
      }
      // BEEFY (owner report 2026-08-19: "not getting spell power buffs"). The id was simply MISSING here, so a
      // Beefy cast in combat — Sporebat's Echo, Steward / Recaller, Ryme, any hand-spell re-fire — fizzled
      // outright rather than under-paying. Same failure mode, and the same fix, as Reinforcing Ale above.
      // Buffs the chosen target and its LIVING neighbours, mirroring the recruit factory (which finds the
      // target's board index and takes i-1 / i / i+1). `livingNeighbours` walks outward past dead bodies,
      // which is the combat-correct reading of "its neighbours" mid-fight.
      // LANTERN LIGHT — found by the same audit, same failure: "+1/+1 per Tavern Tier" had no case here, so a
      // combat re-fire did nothing. `tierFor` is per-side, so a served enemy scales on ITS tier, not the
      // player's — matching how every other snapshot-backed scaler reads in combat.
      case 'spellBuffByTier': {
        const t = ctx.tierFor(side);
        for (const m of chosen()) ctx.buff(m, t + sp.attack, t + sp.health, self.uid);
        did = true; break;
      }
      // STAR CRASH (Set 3 design pass, 2026-09-27; it had no combat resolution, so a combat cast fizzled). The aimed
      // Celestial +a/+h, then the same on a random living friendly minion, target included (R-TARGET-01), exactly as
      // the Shop factory. Rune of Falling Embers' bonus folds into both landings. The Rune of the Guiding Star is its
      // first combat caster; any other combat re-cast of a Star Crash now resolves too.
      case 'spellBuffTargetAndRandomFriendly': {
        const t = chosen()[0];
        if (!t) break;
        const sc = def.id === 'starcrash' ? (ctx.starCrashBonusFor?.(side) ?? { attack: 0, health: 0 }) : { attack: 0, health: 0 };
        const sa = a + sp.attack + sc.attack, sh = h + sp.health + sc.health;
        ctx.buff(t, sa, sh, self.uid);
        const friends = alive();
        if (friends.length > 0) ctx.buff(ctx.rng.pick(friends), sa, sh, self.uid);
        if (def.id === 'starcrash') ctx.onStarCrashCast?.(side, self, t); // Rune of the Meteor Storm
        did = true; break;
      }
      case 'spellBuffTargetAndNeighbours': {
        const seen = new Set<Minion>();
        for (const t of chosen()) {
          for (const m of [t, ...livingNeighbours(ctx, t)]) {
            if (m.dead || m.health <= 0 || seen.has(m)) continue;
            seen.add(m);
            ctx.buff(m, a + sp.attack, h + sp.health, self.uid);
          }
        }
        did = seen.size > 0; break;
      }
      // Reinforcing Ale (owner report 2026-08-08: Sporebat's Echo cast it and nothing happened — the id was
      // simply missing here, so the cast fizzled). "Your most common type" resolves against this side's
      // LIVING board, both tribes counted, ties to the left-most seen — then the grant rides the same
      // settle-time carry every combat hand-grant uses.
      case 'spellGrantTopTypeMinion': {
        const counts = new Map<string, number>();
        for (const m of alive()) {
          for (const t of [m.tribe, m.tribe2]) if (t && t !== 'neutral') counts.set(t, (counts.get(t) ?? 0) + 1);
        }
        let top: string | undefined; let best = 0;
        for (const [t, n] of counts) if (n > best) { top = t; best = n; }
        if (top) { ctx.grantRandomMinion(1, top as never, side, undefined, self.uid); did = true; }
        break;
      }
      case 'spellBuffRandomFriendlies': {
        const pool = [...alive()];
        for (let i = 0; i < num(eff.params?.count, 2) && pool.length > 0; i++) {
          ctx.buff(pool.splice(ctx.rng.int(pool.length), 1)[0]!, a + sp.attack, h + sp.health, self.uid);
        }
        did = true; break;
      }
      case 'spellBuffLeftmost': {
        const t = alive()[0];
        if (t) { ctx.buff(t, a + sp.attack, h + sp.health, self.uid); did = true; }
        break;
      }
      // Dragonflame — buff `base` + (# friendly `tribe`) random living friendlies (with replacement, so more
      // buffs than bodies simply stacks). The per-buff value is the spell's flat +4/+4 + spell power.
      case 'spellBuffRandomPerTribe': {
        const tribe = str(eff.params?.tribe);
        const count = alive().filter((m) =>
          !tribe || m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)).length;
        const reps = num(eff.params?.base, 1) + count;
        for (let i = 0; i < reps; i++) {
          const pool = alive();
          if (pool.length === 0) break;
          ctx.buff(pool[ctx.rng.int(pool.length)]!, a + sp.attack, h + sp.health, self.uid);
        }
        did = true; break;
      }
      // Flutter — the chosen minion gains +Health (+ spell power); a Dragon also gets Flurry.
      case 'spellBuffHealthGrantFlurryDragon': {
        for (const t of chosen()) {
          ctx.buff(t, sp.attack, num(eff.params?.health, 10) + sp.health, self.uid);
          const isDragon = t.tribe === 'dragon' || t.tribe2 === 'dragon' || (!!t.universalTribe || !!ctx.getCard(t.cardId)?.universalTribe);
          if (isDragon && !t.keywords.includes('W')) t.keywords.push('W');
        }
        did = true; break;
      }
      case 'spellBuffTargetEscalating': {
        // Attack and Health escalate INDEPENDENTLY, each stat's step compounding its own spell power — the
        // same arithmetic the shop half runs. The stats are temporary; the IMPROVEMENT is permanent and
        // carries back (owner ruling 2026-08-07), and is live for the rest of this fight.
        const step = { attack: num(eff.params?.attack, 2), health: num(eff.params?.health, 2) };
        const acc = ctx.spellEscalationFor?.(side) ?? { attack: 0, health: 0 };
        for (const t of chosen()) {
          ctx.buff(t, step.attack + acc.attack + sp.attack, step.health + acc.health + sp.health, self.uid);
        }
        ctx.grantSpellEscalation?.(step.attack + sp.attack, step.health + sp.health, side);
        // Announced so the REPLAY can move the held card's printed value live (owner ask 2026-08-07) — the
        // run state itself only takes the gain at settle, exactly like every other carry-back.
        ctx.log({ type: 'sc', source: self.uid, side, text: `${def.name} improves +${step.attack + sp.attack}/+${step.health + sp.health}` });
        did = true; break;
      }
      // ── economy + power ──
      case 'spellGainSpellPower': ctx.grantSpellPower(a, h, side, self.uid); did = true; break;
      case 'gainEmbers': ctx.grantBonusGold(num(eff.params?.amount, 1), side, self.uid); did = true; break;
      case 'grantFreeRolls': ctx.grantFreeRolls(num(eff.params?.count, 1), side); did = true; break;
      // A refresh-shaped special cannot re-stock a shop that does not exist mid-fight — bank a free roll, so
      // the cast still pays its refresh forward rather than silently vanishing.
      case 'spellRefreshToSpells': case 'spellRefreshToTribe': case 'spellRefreshTierUp':
        ctx.grantFreeRolls(1, side); did = true; break;
      // The Shard Weaver's own spells: there is no Shop in a fight, so the cast is carried home and pays in the next turn's first Shop.
      case 'spellRefreshToShards': case 'spellAddLastShard': ctx.queueDiscoverCast?.(def.id, side); did = true; break;
      case 'spellBuffShop': case 'spellBuffTavern': case 'spellBuffNextShop': {
        const sa = num(eff.params?.attack, 2), sh = num(eff.params?.health, 2);
        ctx.gainNextShopBuff?.(sa, sh, side);
        ctx.log({ type: 'sc', source: self.uid, side, text: `+${sa}/+${sh} next Shop` }); // shown above the caster (R-SHOP-STIR-02)
        did = true; break;
      }
      // ── cards + Rubies ──
      case 'getRubies': ctx.mintRubies(num(eff.params?.count, 1), side, self.uid); did = true; break;
      case 'getRandomRubies': ctx.grantRandomRubies(num(eff.params?.count, 1), side, self.uid); did = true; break;
      case 'rubyStatGain': {
        for (const t of chosen()) playRubyOn(ctx, self, t, 1);
        did = true; break;
      }
      case 'spellGainOfTargetTribe': {
        // TRIBES CHOICE in combat (owner 2026-10-27, Choosey Dragon): "Get a random minion of the targeted minion's type
        // (up to your tavern tier)". The Shop body reads the target's PRINTED tribe and a neutral target yields nothing;
        // combat does the same through the shared combat random-minion grant (`grantRandomMinion`: the run's pool, up to
        // the side's tier), so the card flies to hand mid-fight and settles via `playerHandGrants`.
        const t = chosen()[0];
        const tribe = t?.tribe;
        if (t && tribe && tribe !== 'neutral') { ctx.grantRandomMinion(1, tribe, side, undefined, self.uid); did = true; }
        break;
      }
      case 'spellGainRandomMinion': {
        const tier = num(eff.params?.tier, 1);
        const pool = ctx.poolCards(side).filter((c) => !c.spell && !c.token && c.tier === tier);
        if (pool.length > 0) { ctx.grantToHand(ctx.rng.pick(pool).id, side, self.uid); did = true; }
        break;
      }
      default: break; // pure tavern work — fizzles, by the ruling
    }
  }
  return did;
}

/** The targeted spells `resolveCombatSpellCast` can actually execute — Badgington's random pool. Extend BOTH
 *  when a targeted family lands in the resolver. */
const COMBAT_TARGETED_SPELL_DOS = new Set(['spellBuffTarget', 'spellBuffTargetEscalating', 'rubyStatGain', 'spellBuffTargetAndNeighbours', 'spellBuffByTier']);

/** Every effect id the resolver's switch executes — the PURE half of the resolvability question, so a caller
 *  can decline to cast at all (and never count a cast) when the spell would fizzle. Kept beside the switch:
 *  a family added there without extending this set silently counts fizzling casts again. */
const COMBAT_CASTABLE_SPELL_DOS = new Set([
  'spellBuffTarget', 'spellBuffAll', 'spellBuffRandomFriendlies', 'spellBuffLeftmost', 'spellBuffTargetEscalating',
  'spellGainSpellPower', 'gainEmbers', 'grantFreeRolls', 'spellRefreshToSpells', 'spellRefreshToShards', 'spellAddLastShard', 'spellRefreshToTribe',
  'spellRefreshTierUp', 'spellBuffShop', 'spellBuffTavern', 'spellBuffNextShop', 'getRubies', 'getRandomRubies', 'rubyStatGain',
  'spellGainRandomMinion', 'spellGrantTopTypeMinion', 'spellBuffRandomPerTribe', 'spellBuffHealthGrantFlurryDragon',
  'spellBuffTargetAndNeighbours', 'spellBuffByTier', // Beefy + Lantern Light (2026-08-19)
  'spellGainOfTargetTribe', // Tribes Choice in combat (Choosey Dragon, owner 2026-10-27): a random minion of the target's type
  'spellBuffAllWound', // Bloodletting (Season 1): 1 damage to your minions, then +2/+2 (cross-phase)
]);

/** Would `resolveCombatSpellCast` do anything with this spell? Pure — safe to gate on before castInCombat,
 *  so a pure-tavern spell never even counts as a cast. */
export function combatCastable(def: CardDef): boolean {
  if (!def.spell) return false;
  if (def.discoverOnPlay) return true;
  return def.effects.some((e) => e.on === 'cast' && COMBAT_CASTABLE_SPELL_DOS.has(e.do));
}

/** Shared "this minion casts a NAMED spell mid-combat" path (Flamebeat's Rally, Warflame's on-Dragon-attack).
 *  A real cast via `castInCombat` + `resolveCombatSpellCast` — counts, fires spell watchers, golden = two casts.
 *  A targeted spell picks a seeded random legal other friendly (`pickAutoTarget`, R-TARGET-07); an untargeted one resolves its own targeting. A spell
 *  with no combat implementation (or nothing to aim at) fizzles without counting. */
export function castNamedSpellInCombat(ctx: CombatContext, self: Minion, spellId: string): void {
  const def = spellId ? ctx.getCard(spellId) : undefined;
  if (!def?.spell || self.dead || !combatCastable(def)) return;
  castInCombat(ctx, self, () => {
    // R-TARGET-07 (owner 2026-10-10, "Yes, random too"): a TARGETED spell lands on a random LEGAL other friend (the
    // aim's tribe, never a Gilded body for a `targetNoGolden` spell), one seeded draw; never the caster (R-TARGET-03).
    const arena = combatArena(ctx, self);
    const pick = def.target
      ? pickAutoTarget(ctx.rng, otherFriends(ctx, self, (m) => (!def.targetTribe || arena.isTribe(m, def.targetTribe)) && !spellRefusesTarget(def, m)))
      : undefined;
    if (def.target && !pick) return;
    const targets = pick ? [pick] : undefined;
    // The cast's window is marked with the spell's identity by `resolveCombatSpellCast` itself (via
    // `withCastingSpell`), so the buffs it produces carry `spellId` on every combat cast path, not only this one.
    if (resolveCombatSpellCast(ctx, self, def, targets)) {
      ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${def.name}`, spellId: def.id });
    }
  });
}

/** The TARGETED twin of `castNamedSpellInCombat` (Choosey Dragon, owner 2026-10-27): cast the named spell for real on
 *  a GIVEN friendly body instead of a random legal one. Same pipeline (`castInCombat` + `resolveCombatSpellCast`: it
 *  counts, wakes spell watchers, golden = two casts). A dead or illegal target, or a spell with no combat
 *  implementation, fizzles without counting. */
export function castNamedSpellOnInCombat(ctx: CombatContext, self: Minion, spellId: string, target: Minion, fromEcho = false): void {
  const def = spellId ? ctx.getCard(spellId) : undefined;
  // `fromEcho` (Spark, Cascades): the caster's own Echo casts, so the caster being dead is the normal case.
  if (!def?.spell || (self.dead && !fromEcho) || !combatCastable(def) || !target || target.dead || target.health <= 0) return;
  const arena = combatArena(ctx, self);
  if (def.targetTribe && !arena.isTribe(target, def.targetTribe)) return;
  if (spellRefusesTarget(def, target)) return;
  castInCombat(ctx, self, () => {
    if (target.dead || target.health <= 0) return;
    if (resolveCombatSpellCast(ctx, self, def, [target])) {
      ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${def.name}`, spellId: def.id, target: target.uid });
    }
  });
}

/**
 * ONE COMBAT CAST OF A WHISPER (Set 3, owner 2026-10-14) on `target`, by `caster`, at multiplier `mult` (a gilded copy is
 * worth double). The combat twin of the Shop's Whisper cast (`castSpell` -> `whisperBuffTarget`):
 *
 *  - It is a real spell cast (`castInCombat`: the side's spell tally, `spellCast` watchers, the run's `spellsCast` at
 *    settle), announced by an `sc` stamped with the spell, the target and the side's improvement after it.
 *  - Its stat grant is COMBAT-ONLY (a plain combat buff; R-BUFF-PERM: triggered buffs in combat are combat-only).
 *  - Runebind's "Improve this" is PERMANENT: the side's live improvement rises now (the next cast this fight reads it,
 *    real time) and settle raises the run to it (`ShoutCarry.whisperImprove`).
 *  - Whisp: cast on a DRAGON, every other living friendly Whisp gets the same cast (x its golden), never echoing again.
 *  - Tamby: cast on a Tamby, it hands a copy of the Whisper to hand (x its golden copies), once per fight.
 */
let WHISP_COMBAT_ECHOING = false;
export function castWhisperInCombat(ctx: CombatContext, caster: Minion, target: Minion, def: CardDef, mult: number, text?: string, runeId?: string): void {
  const side = caster.side;
  const m = Math.max(1, mult);
  // The multiplier is the Whisper's own (a gilded copy), never a repeat: cast through an ungilded stand-in.
  const shim = { ...caster, golden: false } as Minion;
  castInCombat(ctx, shim, () => {
    if (target.dead || target.health <= 0) return;
    withCastingSpell(ctx, def.id, () => {
      const eff = def.effects.find((e) => e.do === 'whisperBuffTarget');
      const p = (eff?.params ?? {}) as Record<string, unknown>;
      const imp = ctx.whisperImproveFor?.(side, def.id) ?? 0;
      const h = (num(p.health, 1) + imp) * m;
      // RUNE OF RUNIC TRANSPOSITION (owner 2026-10-21): a Whisper giving a Dragon Health also gives it that much
      // Attack, on top of its own Attack, per copy held, folded into the same (combat) grant. The Shop twin is
      // `runicTranspositionAttack` (sim/recruit.ts).
      const tp = eff && h > 0 && combatArena(ctx, caster).isTribe(target, 'dragon') ? (ctx.runicTranspositionFor?.(side) ?? 0) : 0;
      const a = (num(p.attack, 1) + imp) * m + h * tp;
      if (eff) ctx.buff(target, a, h, caster.uid);
      const step = num(p.improve, 0);
      const total = step > 0 ? ctx.addWhisperImprove?.(side, def.id, step * m) : undefined;
      ctx.log({ type: 'sc', source: caster.uid, side, text: text ?? `${caster.name} casts ${def.name}`, spellId: def.id, target: target.uid, ...(runeId ? { rune: runeId } : {}), ...(total !== undefined ? { whisperImprove: total } : {}) });
      // Set 3 Dragon runes (Rune of Borrowed Flame, Rune of Spell Tempering): every resolved Whisper cast, each repetition its own.
      ctx.onWhisperCast?.(side, def.id, target, caster.uid);
    });
  }, def.id);
  // Tamby: a Whisper cast on THIS hands back a copy, once per fight (its "(Once per turn)", combat half).
  if (!target.dead && !target.whisperCopiedThisCombat) {
    const tamby = target.effects.find((e) => e.do === 'whisperCastOnThisCopy');
    if (tamby) {
      target.whisperCopiedThisCombat = true;
      const n = num(tamby.params?.count, 1) * (target.golden ? 2 : 1);
      for (let i = 0; i < n; i++) ctx.grantWhisperToHand?.(def.id, side, m, target.uid);
    }
  }
  // Whisp: "When you cast a Whisper on a Dragon, also cast it on this." Every OTHER living friendly Whisp, x golden.
  if (WHISP_COMBAT_ECHOING || !combatArena(ctx, caster).isTribe(target, 'dragon')) return;
  const whisps = ctx.living(side).filter((w) => w !== target && w.effects.some((e) => e.do === 'whisperEchoOnDragon'));
  if (whisps.length === 0) return;
  WHISP_COMBAT_ECHOING = true;
  try {
    for (const w of whisps) {
      const eff = w.effects.find((e) => e.do === 'whisperEchoOnDragon');
      const n = num(eff?.params?.count, 1) * (w.golden ? 2 : 1);
      // The echo is Whisp's OWN cast on itself ("also cast it on this"), so a caster's cast count (Whaloo's cap, its
      // live text) only ever counts its own casts.
      for (let i = 0; i < n && !w.dead && w.health > 0; i++) castWhisperInCombat(ctx, w, w, def, m, `${w.name} also casts ${def.name} on itself`);
    }
  } finally { WHISP_COMBAT_ECHOING = false; }
}

/** Scavvers ↔ Echohorn recursion guard — see `deathrattleTriggerAdjacentRally`. */
const SCAVVERS_CHAIN_MAX = 2;
let scavversChainDepth = 0;

/**
 * Combat-time factories. This is a *partial* registry: recruit-time ids
 * (battlecries, buff-on-buy) are implemented in `@game/sim` against the run
 * board, and any effect without a combat factory here is simply inert during
 * `simulate()` (see `registerEffects`).
 */
/**
 * THE "deal N to all minions except friendly <tribe>" SPRAY — one body, two triggers: Fel Spikes' Echo
 * (`deathrattleDamageAllExceptTribe`) and Gasket's Rally (`rallyDamageAllExceptTribe`).
 *
 * Deals `amount` to EVERY minion on BOTH sides EXCEPT `self`'s friendly minions of `exceptTribe`. The exclusion is
 * FRIENDLY-only — an ENEMY Demon is still hit.
 *
 * `passes` sprays fire as SEPARATE triggers (owner 2026-08-18: "deal 4 twice", not "deal 8 once"), so each pass
 * shows independently and procs the demon-damage reactors on its own.
 *
 * CAPTURE the victims from what's on the board when this fire starts — INCLUDING bodies a prior fire already dropped
 * to <=0 (their deaths are deferred by a surrounding echo scope, so `onBoard` still lists them), so the FINAL resolve
 * sees the whole set. A body only takes damage from a volley while it is STILL above 0: once a volley drops it to <=0
 * it stops getting hit (no overkill number, no further spike, no extra reactor proc — owner ruling 2026-08-22: "stop
 * getting hit the instant its hp hits 0"), yet it STAYS on the board via the deferred death so it dies ONCE after the
 * spray and a body that summons tokens on death (Void Panther → two Void Cubs) creates them AFTER all the damage,
 * where no volley can catch them.
 */
function sprayDamageExceptFriendlyTribe(ctx: CombatContext, self: Minion, amount: number, exc: string, passes: number): void {
  if (amount <= 0) return;
  const victims: Minion[] = [];
  for (const sideKey of ctx.sideOrder ?? (['player', 'enemy'] as Side[])) {
    for (const m of ctx.onBoard(sideKey)) {
      if (sideKey === self.side && exc && (m.tribe === exc || m.tribe2 === exc || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe))) continue;
      victims.push(m);
    }
  }
  if (victims.length === 0) return;
  for (let pass = 0; pass < passes; pass++) {
    const last = pass === passes - 1;
    // Each pass is one presentation WAVE (a volley moment). `self` as the source: both users are Demons, so every
    // landed hit registers as a friendly Demon dealing damage, procing the reactors — per volley.
    ctx.wave(() => {
      for (const m of victims) if (!m.dead && m.health > 0) ctx.damageDeferred(m, amount, self); // only ABOVE 0
      // Resolve every death now, on the FINAL volley — after all the damage — so the tokens/consequences land
      // once, after the spray, not between passes. (The cubs are summoned here; there is no wave after them.)
      if (last) for (const m of victims) ctx.resolveEchoDeath(m, self);
    });
  }
}

/** Bratworst Buck's per-fight Ale gift count, per combat body (a fresh fight builds fresh bodies, so it re-arms). */
const ALE_GIFTS_THIS_FIGHT = new WeakMap<Minion, number>();

export const FACTORIES: Partial<Record<EffectFactoryId, EffectFn>> = {
  /**
   * ── "WHEN A CARD IS ADDED TO YOUR HAND", IN COMBAT (owner report 2026-08-29) ───────────────────────────
   *
   * *"gangplank doesnt trigger when cards are added to hand in combat… cards added to hand is an effect in
   * recruit + shop and should trigger effects that track them in all places."*
   *
   * These two had NO combat factory at all, which is why they were silent mid-fight: `registerEffect` skips
   * any effect whose `do` has no entry in this table, so the bus never carried `onGainCard` and no reactor
   * was ever subscribed. The shop's hand uid-diff still paid out at settle, so the stats did arrive — one
   * fight too late to matter.
   *
   * Both delegate to the SHARED arena body, the same one the recruit factories now call, so the two phases
   * run one implementation and cannot drift. `ctx.grantToHand` and `ctx.grantRubies` emit the event.
   */
  onGainCardBuffTribe: (ctx, self, params, payload) => {
    if (!gainedByOwnSide(self, payload)) return;
    // WALK THE PLANK (owner 2026-12-10): this side's Gangplanks buff 3 Dwarves.
    const plank = self.cardId === 'dw_gangplank' && !!ctx.runeHeldFor?.(self.side, 'runeWalkThePlank');
    if (plank) ctx.runePulse?.(self.side, 'runeWalkThePlank');
    ARENA_EFFECTS.onGainCardBuffTribe(combatArena(ctx, self), plank ? { ...params, count: 3 } : params);
  },
  onGainAleBuffSelf: (ctx, self, params, payload) => {
    if (!gainedByOwnSide(self, payload)) return;
    ARENA_EFFECTS.onGainAleBuffSelf(combatArena(ctx, self), params, (payload as { cardId?: string }).cardId);
  },

  /** GEM SAGE in combat (R-RUBY-03, owner report 2026-11-11: "gem sage isnt granting the ruby in real time"): a Ruby
   *  reached this side's hand mid-fight, so each living Sage pays its random Ruby NOW, on that beat (a live
   *  `toHand` from the Sage), instead of at settle. The simulator broadcasts `onGetRuby` once per Ruby from every
   *  combat Ruby grant; settle then mints the fight's Rubies with the run's Sages held, so nothing pays twice. */
  onGetRubyRandomRuby: (ctx, self, params, payload) => {
    if (self.dead || self.health <= 0 || !gainedByOwnSide(self, payload) || gemSageGranting) return;
    gemSageGranting = true;
    try { ctx.grantRandomRubies(num(params.count, 1) * mul(self), self.side, self.uid); } finally { gemSageGranting = false; }
  },

  /** CANDLE CONDUIT in combat (R-CONDUIT-01, real time like Gem Sage above): a Ruby reached this side's hand, so each living Conduit
   *  casts one on a random OTHER living friendly minion (Gilded: on two different ones), through the one combat Ruby primitive. */
  rubyGainedCast: (ctx, self, params, payload) => {
    if (self.dead || self.health <= 0 || !gainedByOwnSide(self, payload) || conduitCasting) return;
    const tribe = str(params.tribe);
    const pool = ctx.living(self.side).filter((m) => m !== self && !m.dead && (!tribe || bodyIsTribe(m, tribe, ctx.getCard(m.cardId))));
    conduitCasting = true;
    try {
      // `targets` other friendly bodies (planner balance 2026-12-01: 2), each cast `mul(self)` Rubies (Gilded: 2 each).
      // Without `targets` (an older def) it is the old shape: one Ruby on `mul(self)` different bodies.
      const targets = params.targets === undefined ? mul(self) : Math.max(0, num(params.targets, 1));
      const per = params.targets === undefined ? 1 : mul(self);
      for (let c = 0; c < targets && pool.length > 0; c++) playRubyOn(ctx, self, pool.splice(ctx.rng.int(pool.length), 1)[0]!, per);
    } finally { conduitCasting = false; }
  },

  /** Deathrattle: summon `count` copies of token `tokenId` beside self. (Echo Warden adds copies
   *  in the summon path itself — see `simulate`'s summonMinion — so it isn't applied here.) */
  // ARENA-MIGRATED (Step 3): one body in arena.ts (fixed / goldenTokens / keyword all live there now).
  deathrattleSummon: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    // MORT (Season 1, R-S6-MORT-01): his count grows with the Morts that died this game. Combat counts a death BEFORE its Echo.
    const key = typeof params.deathTally === 'string' ? params.deathTally : '';
    const tally = key ? ctx.cardBuffOf?.(key, self.side) : undefined;
    const mort = deathTallySummon(params, tally ? { [key]: tally } : undefined);
    ARENA_EFFECTS.deathrattleSummon(combatArena(ctx, self), mort ? { ...params, count: mort.count } : params);
  },


  /** Nanon — Deathrattle: summon `count` tokens; every one that can't fit the full board (a `summonOverflow`)
   *  instead buffs your minions of `tribe` by +atk/+hp EACH. Golden doubles the *buff* (the summon count is
   *  fixed — a full board converts more bodies into a bigger Mech-wide pump). The gift lasts the combat. */
  // ARENA-MIGRATED (Echo family): one body; the shop half is ARENA-BORN (Legion Shepherd's class).
  deathrattleSummonOverflowBuff: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleSummonOverflowBuff(combatArena(ctx, self), params);
  },


  /** Sporebat — Deathrattle: grant N random tavern-tier spells to your hand after combat (golden 2). The
   *  tier-bounded pick happens at settle (where the tavern tier is known); combat just banks the count. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleGrantRandomSpell: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGrantRandomSpell(combatArena(ctx, self), params);
  },

  /** Boy Scout (Set 3 Kobold, owner 2026-10-22) — Shout: bank `count` (x gilded) free Refreshes. In combat (a Shout
   *  replayed mid-fight) through `grantFreeRolls`, the Gryphon carry-back to the next Shop. */
  battlecryGrantFreeRolls: (ctx, self, params) => {
    ctx.grantFreeRolls(num(params.count, 1) * mul(self), self.side);
  },

  /** Frack Attack (Set 3 Kobold, owner 2026-10-22) — "Repeat after 3 friendly attacks": every friendly attack this
   *  combat (each swing, Flurry swings one by one, itself included; owner confirmed 2026-10-22) ticks the per-combat
   *  `attackSeen` meter; every `every`-th casts `count` (x gilded) plain Rubies on itself, combat-only. The meter is
   *  fresh each fight and re-armed by a Rise / Rebirth return (`resetPerCombatLimits`). A dead body counts nothing. */
  friendlyAttacksPlayRubiesSelf: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || self.health <= 0 || !minion || minion.side !== self.side) return;
    self.attackSeen = (self.attackSeen ?? 0) + 1;
    if (self.attackSeen % Math.max(1, num(params.every, 3)) !== 0) return;
    playRubyOn(ctx, self, self, num(params.count, 3) * mul(self));
  },

  /** Charlie (Season 1 Dwarf, owner 2026-12-19): "After 4 minions attack, this attacks." Every swing by ANOTHER minion,
   *  on EITHER side (Flurry swings one by one, bonus strikes too), ticks the per-combat `attackSeen` meter; every
   *  `every`-th queues an out-of-turn strike on the immediate-attack queue (`ctx.attackNow`, Solaris Fang's lane), so it
   *  lands right after the attack that completed the count settles. Its own swings never count (no self-feed). The meter
   *  keeps running through a Rise (a cadence, like Crypt Drake). Gilded: two strikes. Combat only: nothing attacks in the Shop. */
  anyAttacksAttackNow: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || self.health <= 0 || !minion || minion === self) return;
    self.attackSeen = (self.attackSeen ?? 0) + 1;
    if (self.attackSeen % Math.max(1, num(params.every, 4)) !== 0) return;
    for (let i = 0; i < mul(self); i++) ctx.attackNow?.(self, false);
  },

  /** Gryphon — when it takes damage, bank a free shop reroll (carried back). Once PER HIT, capped at
   *  `max` (default 4) banks per combat (the `grantedRefresh` counter), so a Taunt soaking a whole board
   *  tops out at the cap instead of rolling unlimited refreshes. Golden grants 2 per hit. */
  onDamagedGrantRefresh: (ctx, self, params, payload) => {
    if (self.dead || (payload as MinionPayload).minion !== self) return;
    const cap = num(params.max, 4);
    const got = self.grantedRefresh ?? 0;
    if (got >= cap) return;
    self.grantedRefresh = got + 1;
    ctx.grantFreeRolls(num(params.count, 1) * mul(self), self.side);
  },

  // Den Mother (`summonBuffTribeImprove`) is RECRUIT-ONLY (owner ruling 2026-07-08): it improves your Beasts
  // as you PLAY them in the shop, but does NOT fire on combat summons — so there's no combat factory here (the
  // recruit half lives in recruit.ts). An effect with no combat factory is inert in combat (registerEffects).

  /** Kennelmaster (combat half): a friendly `tribe` minion summoned mid-fight gets the summon buff, combat-only.
   *  ARENA-MIGRATED (2026-11-14): one body in arena.ts (`(base + summonBonus x step) x golden`) serves both phases. */
  buffOnSummon: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion === self || minion.side !== self.side || minion.dead) return;
    // GOOD BOY (owner 2026-12-10): this side's Kennelmasters also give Health.
    // `s6_kennel` is the Season 1 fork (core cannot read content's fork map, so it is named).
    const goodBoy = (self.cardId === 'kennel' || self.cardId === 's6_kennel') && !!ctx.runeHeldFor?.(self.side, 'runeGoodBoy');
    ARENA_EFFECTS.buffOnSummon(combatArena(ctx, self), { ...params, arriver: minion, ...(goodBoy ? { alsoHealth: true } : {}) });
  },

  /** Spirit Worgen (combat half): when a friendly minion of one of `tribes` is summoned mid-fight,
   *  gain +X/+X where X = base + spells cast this turn (frozen at combat start). Temporary — combat is
   *  a simulation, so the gain doesn't touch the run board and the Worgen is back to its recruit stats
   *  next shop. (The recruit half of the same effect id buffs permanently when you play a Beast/Dragon.) */
  // ARENA-MIGRATED (Step 3): one body; the SHOP formula won the divergence (owner ruling 2026-08-04, and
  // the printed text agrees: base × (1 + spells)).
  summonBuffSelfTribe: (ctx, self, params, payload) => {
    const { minion, side } = payload as MinionPayload;
    if (self.dead || side !== self.side || minion === self || !minion) return;
    ARENA_EFFECTS.summonBuffSelfTribe(combatArena(ctx, self), { ...params, arriver: minion });
  },

  /** Deathrattle: buff all living friends of `tribe` (+atk/+hp) — Grim / Mushy. Membership (a living,
   *  proc'd-not-dead body buffs ITSELF too) is the arena body's contract, shared with the shop. */
  // ── ARENA-MIGRATED (2026-08-20): one body in arena.ts serves both phases.
  deathrattleBuffTribe: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    // Season 1 Grim (`killTally`): the side's Grim-kill tally, run + this fight. Combat counts a death BEFORE its Echo
    // fires (R-AVWIN-02), so a Grim that DIED has already added its own step: take it back off, so it pays what its
    // text printed (the Shop counts after the Echo, so both phases agree). A forced Echo on a living Grim adds nothing.
    if (typeof params.killTally === 'string' && params.killTally) {
      const run = ctx.cardBuffOf?.(params.killTally, self.side);
      const own = self.dead ? killTallyStep(ctx, params.killTally, self.cardId) : { attack: 0, health: 0 };
      const bonus = grimKillBonus(params, run ? { [params.killTally]: { attack: run.attack - own.attack, health: run.health - own.health } } : undefined);
      ARENA_EFFECTS.deathrattleBuffTribe(combatArena(ctx, self), { ...params, bonusAttack: bonus.attack, bonusHealth: bonus.health });
      return;
    }
    ARENA_EFFECTS.deathrattleBuffTribe(combatArena(ctx, self), params);
  },

  /** Wolvie (owner add 2026-08-12) — Echo: queue a one-shot buff for the NEXT `tribe` minion you summon this
   *  combat (+atk/+hp, golden doubled). The summon chokepoint applies + consumes the front of the queue. */
  deathrattleBuffNextSummon: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ctx.queueNextSummonBuff(self.side, (str(params.tribe) || 'beast') as Tribe,
      num(params.attack, 2) * mul(self), num(params.health, 4) * mul(self), self.uid);
  },

  /** Deathrattle (Grim): give your `tribe` Aura +attack/+health per Echo triggered this game (the run-wide
   *  base + this combat's player Echoes, snapshotted now — Grim's own death is counted, owner 2026-09-24).
   *  Registers a rest-of-combat aura at that magnitude, then buffs the friends already on the board.
   *  Golden doubles the rate. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases (per-side tally via the adapter).
  deathrattleBuffTribeByTally: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleBuffTribeByTally(combatArena(ctx, self), params);
  },

  /** On kill (Gnasher): buff self by +atk/+hp. Pairs with Engraved so the gain is permanent. The onKill
   *  payload carries the killer as `attacker`, so only the minion that scored the kill fires. */
  onKillBuffSelf: (ctx, self, params, payload) => {
    if ((payload as { attacker?: Minion }).attacker !== self) return;
    ctx.buff(self, num(params.attack) * mul(self), num(params.health) * mul(self), self.uid);
  },

  /** On kill (Gnasher): each kill permanently raises run-wide spell power +atk/+hp (golden doubles).
   *  Player carry-back via `CombatResult.playerSpellPower` → applied in settleCombat. Same attacker-guard
   *  as onKillBuffSelf (the onKill payload carries the killer as `attacker`). */
  onKillBuffSpellPower: (ctx, self, params, payload) => {
    if ((payload as { attacker?: Minion }).attacker !== self) return;
    ctx.grantSpellPower(num(params.attack, 1) * mul(self), num(params.health) * mul(self), self.side, self.uid);
  },

  /** Moe — Slaughter (on kill): bank `count` free rerolls for your next shop (golden doubles). Carried back
   *  via CombatResult like the other on-kill economy grants. Attacker-guarded (only Moe's own kills). */
  onKillGrantFreeRolls: (ctx, self, params, payload) => {
    if ((payload as { attacker?: Minion }).attacker !== self) return;
    ctx.grantFreeRolls(num(params.count, 2) * mul(self), self.side);
  },

  /** Moe — Slaughter (on kill): bank `count` free refreshes next turn AND make that many upcoming shops each
   *  guarantee a Magnetic (Attachment) offer. Golden doubles both. Attacker-guarded. */
  onKillGrantAttachmentRefreshes: (ctx, self, params, payload) => {
    if ((payload as { attacker?: Minion }).attacker !== self) return;
    const n = num(params.count, 2) * mul(self);
    ctx.grantFreeRolls(n, self.side);
    ctx.grantGuaranteedAttachments(n, self.side);
  },

  /** Bounty Bot — Slaughter (on kill): grant `gold` one-time Gold into your next shop (golden doubles).
   *  Carried back via `CombatResult.playerBonusGold` → next turn's starting Gold. Attacker-guarded. */
  onKillGrantGold: (ctx, self, params, payload) => {
    if ((payload as { attacker?: Minion }).attacker !== self) return;
    ctx.grantBonusGold(num(params.gold, 2) * mul(self), self.side, self.uid);
  },

  /** Tromboneer (set 3) — Echo: `amount` one-time Gold into the next shop (golden doubles), through the same
   *  `playerBonusGold` carry-back Bounty Bot uses — the bank that sits on top of the 10-Gold cap (owner
   *  2026-09-09: uncapped). Own-death guarded; every Echo multiplier re-fires it like any other Deathrattle. */
  deathrattleGoldNextTurn: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ctx.grantBonusGold(num(params.amount, 3) * mul(self), self.side, self.uid);
  },

  /** Kneel / Tankerchief (set 3) — "when a Dwarf gains Attack, this gains +a/+h", combat half. `ctx.buff` emits
   *  `onGainAttack` for every positive Attack delta, so a Thane Rally that lifts two Dwarves reaches this twice
   *  (owner 2026-09-09: per Dwarf). Friendly, living, NOT self. `gainWatchDepth` is the owner's no-ping-pong
   *  rule: a watcher's own grant (Tankerchief's +1 Attack) is itself a gain, and while any watcher is granting
   *  no watcher listens — so two Tankerchiefs settle instead of alternating forever. */
  onTribeGainAttackBuffSelf: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion === self || minion.side !== self.side || minion.dead) return;
    const tribe = str(params.tribe);
    if (tribe && !combatArena(ctx, self).isTribe(minion, tribe)) return;
    if (gainWatchDepth > 0) return;
    const a = num(params.attack, 0) * mul(self);
    const h = num(params.health, 0) * mul(self);
    if (a <= 0 && h <= 0) return;
    gainWatchDepth += 1;
    try {
      ctx.buff(self, a, h, self.uid);
    } finally {
      gainWatchDepth -= 1;
    }
  },

  /** VAULTKEEPER (combat half, owner 2026-10-10) — when THIS gains Attack (`ctx.buff` emits `onGainAttack` per positive
   *  Attack gain, so a gilded Karwind's two pulses are two gains), give adjacent Dragons +3/+4 (every other Dragon under
   *  Rune of the Vaultkeeper). One pulse per gain; R-VAULT-01's `runVaultPulse` keeps any Vaultkeeper from reacting to
   *  a gain made inside a pulse, so two adjacent Vaultkeepers settle. */
  onGainAttackBuffAdjacentTribe: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // only when THIS gains Attack
    const all = !!ctx.vaultkeeperAllFor?.(self.side);
    runVaultPulse(() => ARENA_EFFECTS.onGainAttackBuffAdjacentTribe(combatArena(ctx, self), { ...params, all }));
  },

  /** Hoardbreaker Drake — Slaughter (on kill): "cast" a board-wide stat spell (Growth) — buff all living
   *  friends by the spell's +atk/+hp PLUS combat spell power. Golden doubles the grant. Attacker-guarded, so
   *  it fires once per kill this minion lands (extra kills re-cast). */
  onKillCastSpell: (ctx, self, params, payload) => {
    if ((payload as { attacker?: Minion }).attacker !== self) return;
    const spell = ctx.getCard(str(params.spellId));
    const eff = spell?.effects.find((e) => e.do === 'spellBuffAll' || e.do === 'spellBuffTarget');
    if (!eff) return;
    const sp = ctx.spellPowerFor(self.side); // per-side: enemy Hoardbreaker scales with the OPPONENT's spell power
    const a = num(eff.params?.attack, 0) + sp.attack;
    const h = num(eff.params?.health, 0) + sp.health;
    if (a <= 0 && h <= 0) return;
    // Golden "casts Growth twice" = TWO genuine casts (mul = 2), not one doubled cast — so it procs in-combat
    // spell reactions (Guel, transforms, spell-count payoffs) twice, matching how a hand-played "twice" resolves.
    castInCombat(ctx, self, () => {
      const targets = eff.do === 'spellBuffAll' ? ctx.living(self.side) : ctx.living(self.side).filter((m) => m !== self);
      for (const t of targets) ctx.buff(t, a, h, self.uid);
    }, spell!.id);
  },

  /** Hoardbreaker Drake (Rally): on its OWN attack, "cast Growth" — the Slaughter twin (onKillCastSpell) on the
   *  attack trigger. Buffs the board by the spell's stats + combat spell power (golden doubles) and counts as a
   *  real cast. Fires once per swing (Windfury → twice). */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyCastSpell: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyCastSpell(combatArena(ctx, self), params);
  },

  /** Set 2 — Cinderchef (Rally): on its OWN attack, gain +atk/+hp (× Shop spells this turn with `perShopSpell`). Golden doubles. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyBuffSelf: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyBuffSelf(combatArena(ctx, self), params);
  },

  /** Set 2 — Flamebeat Drake (Rally): on its OWN attack, cast a NAMED spell (Dragonflame) in combat. A genuine
   *  cast through `castInCombat` + `resolveCombatSpellCast`, so it counts and fires spell watchers; golden = two
   *  casts. Untargeted spells resolve their own random targeting inside the resolver. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyCastNamedSpell: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyCastNamedSpell(combatArena(ctx, self), params);
  },
  /** Choosey Dragon (Set 3, owner 2026-10-27): Rally, cast Tribes Choice on the minion to the right of this. */
  rallyCastNamedSpellOnRight: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyCastNamedSpellOnRight(combatArena(ctx, self), params);
  },

  // ── CASCADES, DEMONS + DRAGONS (owner batch 2026-11-29). Bodies: `cascadesDemonsDragons.ts`. ──
  // The two passive markers are stubs written on three lines: Doc Bot's source scans read an entry up to its own
  // closing `},` line, and a one-line `() => {},` would swallow the entry after it.
  /** Pit Lord: a passive marker `simulate` reads after its swing (`performAttack`), never dispatched. */
  afterAttackDamageAllEnemies: () => {
    // read by simulate, nothing to run here
  },
  /** Flashover (evolved): a passive marker `ctx.buff` reads, never dispatched. */
  tribeHealthGainAlsoAttack: () => {
    // read by simulate, nothing to run here
  },
  /** Subject 1 (Season 1): a passive marker `ctx.buff` reads, never dispatched. */
  adjacentGainsOnly: () => {
    // read by simulate, nothing to run here
  },
  // ── SEASON 1 UNDEAD (owner planner 2026-12-21) ──
  /** Waster (Season 1): a passive marker `ctx.buff` reads, never dispatched. */
  tribeAttackGainAlsoHealth: () => {
    // read by simulate, nothing to run here
  },
  /** Rallying Wraith — Rally: your Undead Aura +2 Attack, the Deathswarmer body. This minion's own attack only. */
  rallyBuffUndeadAttack: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    ARENA_EFFECTS.battlecryBuffUndeadAttack(combatArena(ctx, self), params);
  },
  /** Gulaag — Echo: your Undead Aura +2 Attack (combat: the living Undead now, carried home). Payload-guarded. */
  deathrattleBuffUndeadAttack: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    SEASON1_UNDEAD_EFFECTS.deathrattleBuffUndeadAttack(combatArena(ctx, self), params);
  },
  /** Husk — Avenge (N): get a random `tribe` minion (the side's pool at or below its tier, x2 Gilded). Each one that enters
   *  this fight's hand (it fits) is remembered on THIS body, so its Echo can summon exactly that minion. */
  avengeGrantTribeMinionHeld: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 4));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    for (let i = 0; i < mul(self); i++) {
      const before = new Set(ctx.handHeldFor(self.side).map((h) => h.uid));
      ctx.grantRandomMinion(1, str(params.tribe) || 'undead', self.side, undefined, self.uid);
      const got = ctx.handHeldFor(self.side).find((h) => !before.has(h.uid));
      if (got) huskRemember(self, got.uid);
    }
  },
  /** Husk — Echo: summon each minion its Avenge got this fight, from hand: a copy at the card's hand stats, the card
   *  stays in hand (the Spirit hand-summon path, `summonCopyFromHand`, once per card per fight). Nothing got: nothing. */
  deathrattleSummonHeldFromHand: (ctx, self, _params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    for (const uid of huskHeldOf(self)) ctx.summonCopyFromHand(self.side, uid, self.uid, false);
  },
  // ── FABLE'S LEGENDS (The Storyteller) and THE CORE (Nexus), owner 2026-12-26 ──
  spellCastGainImproving: (ctx, self, params, payload) => {
    if (!self.dead && (payload as { side: Side }).side === self.side) HERO_MINION_EFFECTS.spellCastGainImproving(combatArena(ctx, self), params);
  },
  rallyBuffAll: (ctx, self, params, payload) => {
    if (self.dead || (payload as MinionPayload).minion !== self) return; // Rally: this minion's own attack only
    HERO_MINION_EFFECTS.rallyBuffAll(combatArena(ctx, self), params);
  },
  scGiveStatsToAdjacent: (ctx, self) => {
    if (!self.dead) HERO_MINION_EFFECTS.scGiveStatsToAdjacent(combatArena(ctx, self));
  },
  /** Avenger: the highest-Attack friendly minion that died this combat returns at its full stats and attacks at once.
   *  Gilded brings back two. Never itself, and never the same body twice (a returned one that dies again counts anew). */
  avengeReturnStrongest: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 4));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    ctx.returnStrongestDead?.(self.side, mul(self), self);
  },
  /** Warlord: "When you summon a minion in combat, give it the stats of this minion." Gilded x2. */
  onSummonGiveOwnStats: (ctx, self, _params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion === self || minion.side !== self.side || minion.dead) return;
    ctx.buff(minion, Math.max(0, self.attack) * mul(self), Math.max(0, self.maxHealth) * mul(self), self.uid);
  },
  spellCastRubySelf: (ctx, self, _params, payload) => {
    const { side } = payload as { side: Side };
    if (!self.dead && side === self.side) HERO_MINION_EFFECTS.spellCastRubySelf(combatArena(ctx, self));
  },
  // Passive markers: the attack / death resolvers (simulate.ts) and the run loop (sim/story.ts, sim/core.ts) read them.
  coreResonant: () => {},
  coreFollowsAttacks: () => {},
  /** Black Ice — Avenge (N): gain a Ward (the `shieldUp` path, so the sim's Ward-Taunt sync hears it). Already Warded:
   *  nothing. A Gilded body has the same rule (a Ward cannot stack). */
  avengeGainWard: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 5));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    grantShield(ctx, self);
  },
  /** Black Ice: a passive marker the combat sim reads on every Ward change (`syncWardTaunt`), never dispatched. */
  tauntWhileWarded: () => {
    // read by simulate, nothing to run here
  },
  /** Sparkscale (Rally): cast the named spell (Lantern Light) on this minion. Its own attack (or forced Rally) only. */
  rallyCastNamedSpellOnSelf: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    CASCADES_DD_EFFECTS.rallyCastNamedSpellOnSelf(combatArena(ctx, self), params);
  },
  /** Spark (Echo): cast the named spell (Lantern Light) on a random other friendly `tribe` minion. Its own death only. */
  deathrattleCastNamedSpellOnRandomTribe: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    CASCADES_DD_EFFECTS.deathrattleCastNamedSpellOnRandomTribe(combatArena(ctx, self), params);
  },
  /** Sunscale: a friendly Shout fired, this gains its current (improved) size. Combat-only stats (R-BUFF-PHASE-01). */
  onBattlecryBuffSelfImproving: (ctx, self, params, payload) => {
    if (self.dead || (payload as { side?: Side }).side !== self.side) return;
    CASCADES_DD_EFFECTS.onBattlecryBuffSelfImproving(combatArena(ctx, self), params);
  },
  /** Backdraft (owner rework 2026-11-30): "When a friendly minion takes damage, give it +4/+4 permanently." `onDamaged`
   *  on ANY of this side's minions (Backdraft itself included; an enemy attack or effect or your own self-damage), so a
   *  Ward-absorbed or 0-damage hit, which never reaches the emit, is not damage taken. That minion gains +a/+h
   *  PERMANENTLY (`buffPermanent` carries it home whether or not it is Engraved). The emit runs BEFORE the hit's death
   *  check (R-BACKDRAFT-01, as the old Backdraft did): a minion the hit left at 0 or less is buffed first and dies only
   *  if the hit still beats its Health (an Execute / Venomous kill sticks regardless). A resolved-dead minion gains
   *  nothing. Gilded doubles. The buff is not damage, so it cannot re-trigger. */
  onFriendlyDamagedBuffVictim: (ctx, self, params, payload) => {
    if (self.dead) return;
    const p = payload as MinionPayload & { amount?: number };
    const target = p?.minion;
    if (!target || target.side !== self.side || target.dead || (p.amount ?? 1) <= 0) return;
    // `tribe` (Season 1 Phil, "When a friendly Beast takes damage, give it +3/+3"): only that type's hits count.
    const tribe = str(params.tribe);
    if (tribe && !combatArena(ctx, self).isTribe(target, tribe)) return;
    const a = num(params.attack, 0) * mul(self);
    const h = num(params.health, 0) * mul(self);
    if (!a && !h) return;
    // `permanent: false` (Phil): a plain combat buff, this fight only (R-BUFF-PHASE-01). Default: permanent (Backdraft).
    if (params.permanent === false) ctx.buff(target, a, h, self.uid);
    else combatArena(ctx, self).buffPermanent(target, a, h);
  },
  /** Angie (Season 1 Demon, owner planner 2026-12-21): "When a friendly minion takes damage, give your Imps +3/+4 this
   *  game." `onDamaged` on ANY of this side's minions (Angie included, any source); a Ward-absorbed or 0-damage hit never
   *  reaches the emit. Each landed hit = one run-wide Imp enchant through the shared arena body (both phases). */
  onFriendlyDamagedBuffImps: (ctx, self, params, payload) => {
    if (self.dead) return;
    const p = payload as MinionPayload & { amount?: number };
    if (!p?.minion || p.minion.side !== self.side || (p.amount ?? 1) <= 0) return;
    ARENA_EFFECTS.onFriendlyDamagedBuffImps(combatArena(ctx, self), params);
  },
  /** Isaac (Season 1 Demon, owner planner 2026-12-21): "When this is attacked, summon an Imp with Decoy." A MARKER
   *  (`on: 'passive'`, never on the bus): the attack resolver calls it the moment an enemy swing is aimed at THIS body
   *  (not a Decoy's follow-up, not a swing an older Decoy already took), BEFORE it looks for a Decoy, so the Imp steps
   *  in front of that very swing (R-DECOY-01: if the swing kills it, the attacker then hits Isaac too). Combat only:
   *  nothing attacks in the Shop. Gilded summons two; the second waits for the next swing at this side. `fixed` +
   *  `goldenTokens` (Two-Tusk, owner planner 2026-12-23) keep the count and Gild the summon instead. */
  whenAttackedSummonDecoy: (ctx, self, params) => {
    if (self.dead || self.health <= 0) return;
    const token = ctx.getCard(str(params.tokenId) || 'impscrap');
    if (!token) return;
    const golden = !!params.goldenTokens && self.golden;
    for (let i = 0; i < num(params.count, 1) * (params.fixed ? 1 : mul(self)); i++) ctx.summon(self.side, token, self.uid, ['DY'], golden, false);
  },
  /** VAULT LORD (owner planner 2026-12-23): "When this is attacked, give the enemy's Attack to adjacent minions." A MARKER
   *  (`on: 'passive'`, never on the bus): the attack resolver calls it once a swing is really aimed at THIS body (after a
   *  Decoy has had its say), after the attacker's Rally and before the hit. The Attack read is the attacker's current one.
   *  Combat only: nothing attacks in the Shop. Gilded gives double. */
  whenAttackedGiveAttackAdjacent: (ctx, self, _params, payload) => {
    const attack = Math.max(0, (payload as { attacker?: Minion }).attacker?.attack ?? 0) * mul(self);
    if (self.dead || self.health <= 0 || attack <= 0) return;
    for (const m of livingNeighbours(ctx, self)) ctx.buff(m, attack, 0, self.uid);
  },
  /** Tyrant: a friendly `tribe` minion (the Tyrant too) took a landed hit, so THAT minion deals `amount` to
   *  `targets` distinct random living enemy minions (seeded draws off the fight's stream). The damaged minion is the
   *  dealer, so each landed hit is Demon damage (Leech, Axeman, Rad Rachel, Pummel, Sparky's Quest), and it deals it
   *  even when the hit that woke the Tyrant was lethal to it. One volley per damage instance, per living Tyrant;
   *  Gilded doubles the damage. The spray shape: every hit lands, the hits' reactions flush, then the deaths.
   *  LOOP GUARD (`withRetaliateHits`): a hit dealt by this effect never wakes a Tyrant, on either side. */
  onTribeDamagedRetaliate: (ctx, self, params, payload) => {
    if (retaliateHitsLanding() || !friendlyTribeHit(ctx, self, params, payload)) return;
    const dealer = (payload as MinionPayload).minion;
    const pool = ctx.living(self.side === 'player' ? 'enemy' : 'player');
    const amount = num(params.amount, 3) * mul(self);
    if (pool.length === 0 || amount <= 0) return;
    const targets: Minion[] = [];
    for (let i = 0; i < num(params.targets, 3) && pool.length > 0; i++) targets.push(pool.splice(ctx.rng.int(pool.length), 1)[0]!);
    ctx.wave(() => {
      withRetaliateHits(() => { for (const t of targets) ctx.damageDeferred(t, amount, dealer); });
      for (const t of targets) ctx.resolveEchoDeath(t, dealer);
    });
  },

  /** BACKDRAFT (owner rework 2026-12-10): "When a friendly Demon dies, deal 3 damage to a random enemy." A death
   *  watcher: ANOTHER friendly `tribe` minion dies while this still stands, and this deals `amount` to `targets`
   *  different random living enemy minions (Gilded: twice as many). Backdraft is the dealer, so it is its damage
   *  (Pummel, Leech and kill credit read it). No enemy standing = nothing. Combat only: the Shop has no enemies. */
  onTribeDeathDamageRandomEnemy: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || self.health <= 0) return;
    if (!minion || minion === self || minion.side !== self.side) return;
    const tribe = str(params.tribe);
    if (tribe && !combatArena(ctx, self).isTribe(minion, tribe)) return;
    const amount = num(params.amount, 3);
    const pool = ctx.living(self.side === 'player' ? 'enemy' : 'player');
    if (pool.length === 0 || amount <= 0) return;
    const targets: Minion[] = [];
    for (let i = 0; i < num(params.targets, 1) * mul(self) && pool.length > 0; i++) targets.push(pool.splice(ctx.rng.int(pool.length), 1)[0]!);
    // Its hits are one wave, so the shot is its own beat after the death (the fel spike needs a beat to fly in,
    // R-BACKDRAFT-01); a Gilded pair lands together, then each felled body dies.
    ctx.wave(() => { for (const t of targets) ctx.damageDeferred(t, amount, self); });
    for (const t of targets) ctx.resolveEchoDeath(t, self);
  },

  /** Set 2 — Warflame (combat): whenever a friendly minion of `tribe` attacks, cast a NAMED spell (Dragonflame).
   *  Any qualifying ally's swing fires it (Windfury → per swing); the caster's own swing counts too. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onTribeAttackCastNamedSpell: (ctx, self, params, payload) => {
    if (self.dead) return;
    const { minion } = payload as MinionPayload;
    if (!minion || minion.side !== self.side) return;
    ARENA_EFFECTS.onTribeAttackCastNamedSpell(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Set 2 — Roarcollector (Rally): on its OWN attack, add a random SHOUT minion (one with a real `onPlay`) to
   *  your hand, tier-capped by the run pool — carried back after combat like every combat hand-grant. Golden = 2. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyGrantRandomShoutMinion: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGrantRandomShoutMinion(combatArena(ctx, self), params);
  },

  /** Set 2 — Embercrest (Rally): on its OWN attack, re-trigger the Shouts of your other `tribe` (Dragon) minions.
   *  Routed through the SAME machinery every Shout re-trigger uses (`replayCombatBattlecry` for the effect, then
   *  the `battlecryTriggered` emit so Karwind / Bane / Embermouth watchers proc) — see
   *  `deathrattleReplayAdjacentBattlecry`. Economy-only Shouts defer to settle. Embercrest's own trigger is an
   *  attack, not an `onPlay`, so it can never recurse. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyTriggerTribeShouts: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyTriggerTribeShouts(combatArena(ctx, self), params);
  },

  /** Ancients × the Auctioneer (War): the grafted "Rally: trigger this minion's Shout" (arena body). */
  rallyTriggerOwnShout: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyTriggerOwnShout(combatArena(ctx, self), params);
  },

  /** Spell Drummer — Rally: cast a random stat spell on a random friendly minion (its buff + combat spell power,
   *  golden-scaled). It's a REAL cast — fires in-combat spell reactions (Guel, Forsaken Weaver…) — then adds a
   *  copy of THAT SPELL to your hand (carried back via `playerHandGrants`). */
  rallyCastRandomStatSpell: (ctx, self, _params, payload) => {
    if ((payload as { minion?: Minion }).minion !== self) return;
    const friends = otherFriends(ctx, self); // never itself (R-TARGET-03)
    if (friends.length === 0) return;
    const pick = randomStatSpellBuff(ctx, mul(self), self.side);
    if (!pick) return;
    // `randomStatSpellBuff` already folded the golden multiplier into `pick`, so the cast wrapper must not
    // apply it a second time — pass a non-golden self and let it own only the extra-cast repetitions.
    castInCombat(ctx, { ...self, golden: false } as Minion, () => {
      ctx.buff(ctx.rng.pick(friends), pick.attack, pick.health, self.uid); // the stat spell on a random friend
    }, pick.spellId);
    ctx.grantToHand(pick.spellId, self.side, self.uid); // add a copy of THAT spell to your hand
  },

  /** Spark Capacitor — Avenge (N): cast a random stat spell on your lowest-Health friendly Mech (its buff +
   *  combat spell power, golden-scaled). A real cast — fires in-combat spell reactions + counts. */
  avengeCastRandomStatSpell: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 4));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    const mechs = ctx
      .living(self.side)
      .filter((m) => m.tribe === 'mech' || m.tribe2 === 'mech' || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe));
    if (mechs.length === 0) return;
    const target = mechs.reduce((a, b) => (b.health < a.health ? b : a)); // lowest Health
    const pick = randomStatSpellBuff(ctx, mul(self), self.side);
    if (!pick) return;
    // As above: `pick` already carries the golden scaling.
    castInCombat(ctx, { ...self, golden: false } as Minion, () => {
      ctx.buff(target, pick.attack, pick.health, self.uid);
    }, pick.spellId);
  },

  /** Deathrattle (Blaster): deal `amount` to every living minion on BOTH sides (friendly included).
   *  Snapshots each side's living list first so cascading deaths don't disturb the sweep. */
  // ── SHOUT FAMILY (arena-backed; dispatched by replayCombatBattlecry's FACTORIES-first pass) ──
  battlecrySummon: (ctx, self, params) => {
    ARENA_EFFECTS.battlecrySummon(combatArena(ctx, self), params);
  },
  battlecryBuffTribe: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryBuffTribe(combatArena(ctx, self), params);
  },
  battlecryBuffImps: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryBuffImps(combatArena(ctx, self), params);
  },
  battlecryBuffUndeadAttack: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryBuffUndeadAttack(combatArena(ctx, self), params);
  },
  battlecryBuffTribeOthersAttack: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryBuffTribeOthersAttack(combatArena(ctx, self), params);
  },
  // Unification FIXED the combat trigger count: N separate Rubies, N onRubyPlayed notifications ("play 2
  // Rubies has to mean two" — the shop half's documented design; combat used to fold per into one notify).
  battlecryPlayRubiesAll: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryPlayRubiesAll(combatArena(ctx, self), params);
  },
  battlecryBuffTarget: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryBuffTarget(combatArena(ctx, self), params);
  },
  battlecryGrantKeyword: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryGrantKeyword(combatArena(ctx, self), params);
  },
  /** Runic Beetle's Echo branch in combat (a Shout replay): the shared arena body. No one aims mid-fight, so it grafts
   *  onto a random other legal friend, for this fight only (R-BUFF-PERM). */
  battlecryGrantSummonEcho: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryGrantSummonEcho(combatArena(ctx, self), params);
  },
  battlecryGainKeyword: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryGainKeyword(combatArena(ctx, self), params);
  },
  battlecryBuffSpellPower: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryBuffSpellPower(combatArena(ctx, self), params);
  },
  battlecryGrantSpellPowerRun: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryGrantSpellPowerRun(combatArena(ctx, self), params);
  },
  // ── ECONOMY SHOUTS WITH CARRY-BACK CHANNELS (2026-08-04): these used to defer to settle; each now resolves
  // LIVE through the channel that already carries its result back to the run, so the replay shows the grant on
  // the trigger beat. Shop halves keep their own rituals (hand cap / board overflow / Candle Conduit) — the
  // carry-back reproduces them at settle.
  battlecryGrantMinion: (ctx, self, params) => {
    const id = str(params.cardId);
    if (!id) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.grantToHand(id, self.side, self.uid);
  },
  battlecryGrantRandomSpell: (ctx, self, params) => {
    ctx.grantRandomSpell(num(params.count, 1) * mul(self), self.side, self.uid);
  },
  battlecryGainRandomMinion: (ctx, self, params) => {
    if (params.filter === 'orchestral') { // Chamber's End of Turn fired in combat: the same pool as its Shop half
      const pool = ctx.poolCards(self.side).filter((c) => c.orchestral && isLegalRandomCard(c, combatTierCeiling(ctx.tierFor(self.side))));
      for (let i = 0; i < num(params.count, 1) * mul(self) && pool.length > 0; i++) ctx.grantToHand(ctx.rng.pick(pool).id, self.side, self.uid);
      return;
    }
    // `tier` > 0 pins the pick to that exact tier (Recruiter / the tier-7 finder), else ≤ the tavern tier.
    ctx.grantRandomMinion(num(params.count, 1) * mul(self), str(params.tribe) || undefined, self.side, undefined, self.uid, num(params.tier) || undefined);
  },
  battlecryGetRubies: (ctx, self, params) => {
    ctx.mintRubies(num(params.count, 1) * mul(self), self.side, self.uid);
  },
  /**
   * COMBAT twin of the recruit `grantRandomChooseOne` (Flagrunner's Rally).
   *
   * A Rally fires mid-fight, so the recruit factory alone would mean the card did nothing at the only moment
   * it can trigger — the silent-dispatch shape the `factoryPhase` lane exists to catch, and which it caught
   * here. Same recipe as `grantRandomAle`: only cards actually in this run's pool, so a set without Choose One
   * cards grants nothing rather than reaching outside the set.
   */
  grantRandomChooseOne: (ctx, self, params, payload) => {
    // THE PAYLOAD GUARD IS LOAD-BEARING (owner report 2026-08-31: "when any minion attacks or takes damage, i
    // am getting choose one cards"). `onAttack` is BROADCAST to every friendly minion's effects, so a factory
    // without this guard is an ally-attack watcher (Crypt Drake), not a Rally — Flagrunner paid out on
    // every swing on the board, its own or not. `minion !== self` is the same one-line gate every true Rally
    // in this file carries; the `rallyGuard` Doc Bot lane now enforces it rather than trusting the reading.
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    const ceiling = combatTierCeiling(ctx.tierFor(self.side)); // R-RANDOM-POOL-01
    const pool = ctx.poolCards(self.side).filter((c) => (c.chooseOne?.length ?? 0) > 0 && isLegalRandomCard(c, ceiling));
    if (pool.length === 0) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.grantToHand(ctx.rng.pick(pool).id, self.side, self.uid);
  },
  /** Set 3 — Warband Recruiter (Rally): summon a random Rally minion of the run's pool beside this AND grant a
   *  copy to hand (carried back at settle). × golden. Never itself. Own attack only — the standard Rally gate. */
  rallySummonAndGetRally: (ctx, self, params, payload) => {
    void params;
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    const ceiling = combatTierCeiling(ctx.tierFor(self.side)); // R-RANDOM-POOL-01
    const pool = ctx.poolCards(self.side).filter((c) =>
      isLegalRandomMinion(c, ceiling) && c.keywords.includes('RL') && c.effects.some((e) => e.on === 'onAttack') && c.id !== self.cardId);
    if (pool.length === 0) return;
    for (let i = 0; i < mul(self); i++) {
      const pick = ctx.rng.pick(pool);
      ctx.summon(self.side, pick, self.uid, undefined, false, false);
      ctx.grantToHand(pick.id, self.side, self.uid);
    }
  },
  /** Set 3 Spirits — Kindled Sprite (Rally): +per Attack per Spirit played this turn (frozen at combat start),
   *  PERMANENTLY (owner handoff 2026-09-18): the gain is booked as `permaGain` — the Target Dummy channel — so
   *  `playerPermaBuffs` carries it home to the run card (an Engraved body already accrues it in `ctx.buff`).
   *  Own attack only. */
  rallyGainAttackPerSpiritsPlayed: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    const n = ctx.spiritsPlayedFor(self.side) * num(params.per, 1) * mul(self);
    if (n <= 0) return;
    ctx.buffForGood(self, n, 0, self.uid); // booked home under its giver's own name (R-PERMA-LABEL-01)
  },
  /** GOLDILOX (set 3 Dwarf/Spirit, owner 2026-09-24) — COMBAT board half: "When you cast a Shop Spell, gain
   *  +3/+2." Reached ONLY through `ctx.spellResolved` (the payload carries the resolved `spellId`); the plain
   *  pre-body `spellCast` broadcast carries no identity and is ignored, so one cast pays exactly once. The gain
   *  is PERMANENT (owner: "those stats are permanent"): Kindled's permaGain carry-back, labelled with the card.
   *  The simulator already checked the spell is a Shop-pool spell; the hand half lives in `spellResolved`. */
  shopSpellCastGrowSelf: (ctx, self, params, payload) => {
    const p = payload as { side?: Side; spellId?: string };
    if (self.dead || p.side !== self.side || !p.spellId) return;
    const g = shopSpellGrowth(params, !!self.golden, false);
    if (g.attack <= 0 && g.health <= 0) return;
    ctx.buffForGood(self, g.attack, g.health, self.uid); // booked home under its giver's own name (R-PERMA-LABEL-01)
  },
  /** LIVEWIRE, combat half (R-LIVEWIRE-COMBAT-01, owner 2026-12-31: "picky did not trigger livewire in combat"):
   *  "Whenever you cast a Shop spell, cast a Ruby on this and 2 other random minions." The Shop twin's rule on the living
   *  board: `count` Rubies on this, then on `others` distinct random OTHER living friends (of `tribe`, when it names one).
   *  Reached only through `ctx.spellResolved`, which has already checked the spell is a Shop spell; the bare `spellCast`
   *  bus emit carries no `spellId` and is ignored, so one cast pays once. Plain combat Rubies: they last for the fight. */
  onSpellCastPlayRubiesSelfAndRandomTribe: (ctx, self, params, payload) => {
    const p = payload as { side?: Side; spellId?: string };
    if (self.dead || p.side !== self.side || !p.spellId) return;
    const per = num(params.count, 1) * mul(self);
    if (per <= 0) return;
    const tribe = str(params.tribe);
    const arena = combatArena(ctx, self);
    playRubyOn(ctx, self, self, per);
    const pool = ctx.living(self.side).filter((m) => m !== self && (!tribe || arena.isTribe(m, tribe as Tribe)));
    for (let n = num(params.others, 2); n > 0 && pool.length > 0; n--) {
      playRubyOn(ctx, self, pool.splice(ctx.rng.int(pool.length), 1)[0]!, per);
    }
  },
  /** Set 3 Spirits — Old Timber (Start of Combat): your `tribe` minions +atk/+hp per step — `base` steps (its
   *  printed +3/+2, owner handoff 2026-09-18) plus this body's carried tally (Spirits played since it was played).
   *  Combat-only; the shop twin pays permanently. */
  scBuffTribePerTally: (ctx, self, params) => {
    if (self.dead) return;
    const tribe = str(params.tribe);
    const n = (num(params.base, 0) + (self.spiritTally ?? 0)) * mul(self);
    if (n <= 0) return;
    const a = num(params.attack, 1) * n, h = num(params.health, 1) * n;
    const arena = combatArena(ctx, self);
    // `self.uid`, not `self.name` (2026-09-15): the buff event's `source` is what the combat replay draws the
    // tribe tendril FROM. A NAME is a label source — the replay treats it as bodiless (a hero power, a rune) and
    // draws nothing — so Old Timber's Start of Combat paid its Spirits invisibly. Presentation metadata only;
    // the grant is unchanged.
    for (const m of ctx.living(self.side)) if (arena.isTribe(m, tribe as Tribe)) ctx.buff(m, a, h, self.uid);
  },
  /* ── SET 3 SPIRITS (tranche 2) — the hand-summon cards ──────────────────────────────────────────── */

  /** Tide Caller / Dreaming Deep (Echo): summon a COPY of the highest-Health minion in your hand beside
   *  this (the card stays in hand; `ward` gives the copy Ward — Dreaming Deep). Golden: twice, so two different
   *  cards — a card can be summoned once per combat. */
  deathrattleSummonHighestHealthFromHand: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    for (let i = 0; i < mul(self); i++) {
      const pool = ctx.handMinionsFor(self.side).filter((h) => !h.locked && !ctx.getCard(h.cardId)?.spell);
      if (pool.length === 0) return;
      const top = pool.reduce((a, b) => (b.health > a.health ? b : a));
      ctx.summonCopyFromHand(self.side, top.uid, self.uid, params.ward === true);
    }
  },

  /** Seedling Spirit (Rally): summon a COPY of a random `tribe` minion from your hand beside this. Own attack. */
  rallySummonRandomTribeFromHand: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    const tribe = str(params.tribe) as Tribe;
    for (let i = 0; i < mul(self); i++) {
      const pool = ctx.handMinionsFor(self.side).filter((h) => {
        const d = ctx.getCard(h.cardId);
        return !h.locked && !!d && !d.spell && defIsTribe(d, tribe);
      });
      if (pool.length === 0) return;
      ctx.summonCopyFromHand(self.side, ctx.rng.pick(pool).uid, self.uid, false);
    }
  },

  /** Handbound Titan (Start of Combat): gain the stats of the highest-Health minion in your hand — this combat
   *  only; the hand card is untouched. Golden: twice. */
  scGainStatsOfHighestHealthHand: (ctx, self) => {
    if (self.dead) return;
    const pool = ctx.handHeldFor(self.side).filter((h) => !ctx.getCard(h.cardId)?.spell);
    if (pool.length === 0) return;
    const top = pool.reduce((a, b) => (b.health > a.health ? b : a));
    ctx.buff(self, top.attack * mul(self), top.health * mul(self), self.uid); // uid, not name (2026-09-16)
  },

  /** Flamebanner Marshal (Rally): give `count` random friendly `tribe` minions (not itself) the Attack of the
   *  highest-Attack minion in your hand — combat-only (owner: "all attack only unless engraved"). Golden: twice
   *  as many recipients. Own attack. */
  rallyGiveTribeAttackOfHighestAttackHand: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    const pool = ctx.handHeldFor(self.side).filter((h) => !ctx.getCard(h.cardId)?.spell);
    if (pool.length === 0) return;
    const top = pool.reduce((a, b) => (b.attack > a.attack ? b : a));
    if (top.attack <= 0) return;
    const arena = combatArena(ctx, self);
    let targets = ctx.living(self.side).filter((m) => m !== self && arena.isTribe(m, str(params.tribe) as Tribe));
    for (let i = 0; i < num(params.count, 2) * mul(self) && targets.length > 0; i++) {
      const t = ctx.rng.pick(targets);
      targets = targets.filter((m) => m !== t);
      ctx.buff(t, top.attack, 0, self.uid); // uid, not name — a label source is bodiless to the replay and drew NO tendril (2026-09-16)
    }
  },

  /** Tidebud (Shout), the COMBAT half: a random OTHER friendly `tribe` minion on the board AND a random `tribe`
   *  minion in hand gain +atk/+hp, the moment the Shout fires (R-REALTIME-01, owner 2026-09-26: an Ancient of Time
   *  Start-of-Combat Shout paid the hand at settle). The board half is a normal combat gain; the hand half rides
   *  `buffHand` (permanent, R-HAND-02, the replay grows the hand card live). Golden: twice the stats. */
  battlecryBuffRandomTribeBoardAndHand: (ctx, self, params) => {
    const tribe = str(params.tribe) as Tribe;
    const a = num(params.attack, 0) * mul(self), h = num(params.health, 0) * mul(self);
    if (a === 0 && h === 0) return;
    const arena = combatArena(ctx, self);
    const onBoard = ctx.living(self.side).filter((m) => m !== self && arena.isTribe(m, tribe));
    if (onBoard.length > 0) ctx.buff(ctx.rng.pick(onBoard), a, h, self.uid);
    // The arena's hand bodies carry their def's tribes, so the one tribe predicate answers for them too.
    const inHand = arena.handMinions().filter((c) => !ctx.getCard(c.cardId)?.spell && arena.isTribe(c, tribe));
    if (inHand.length > 0) arena.buffHand(ctx.rng.pick(inHand), a, h);
  },

  // ══ SHOUTS IN REAL TIME (R-REALTIME-03, owner 2026-09-26) ═══════════════════════════════════════════════════
  // *"all shouts should be real time in combat, regardless of what they do/are. theres no point in delaying any
  // of them and they may be important to trigger other combat effects like gangplank's to hand watcher."*
  // Every Shout below USED to have no combat factory, so a combat re-fire (Ryme, Rally re-fires, an Ancient of Time,
  // Parting Cry, Shared Scripture) deferred it to settle and replayed it in the Shop after the fight. Each now
  // resolves at the moment it fires: cards reach hand through `grantToHand` (a live `toHand` + the hand-grant
  // reactors: Gangplank, Kegheart), stats land as combat gains, and run-state grants ride their carry-back
  // channel (logged live, folded in once at settle). What still needs a SHOP is listed in `SHOP_ONLY_SHOUTS`.

  /** Defender (Shout): `count` copies of a hand spell (Tower Shield, Clue), to hand NOW. */
  battlecryGetHandSpell: (ctx, self, params) => {
    const id = str(params.cardId);
    if (!id) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.grantToHand(id, self.side, self.uid);
  },

  /** Revelator (Shout): `count` random Revelers to hand NOW (a Reveler = a card whose Sell is `revelerSell`). */
  battlecryGrantRandomReveler: (ctx, self, params) => {
    const ceiling = combatTierCeiling(ctx.tierFor(self.side)); // R-RANDOM-POOL-01
    const pool = ctx.poolCards(self.side).filter((c) => isLegalRandomMinion(c, ceiling) && c.effects.some((e) => e.on === 'onSell' && e.do === 'revelerSell'));
    if (pool.length === 0) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.grantToHand(ctx.rng.pick(pool).id, self.side, self.uid);
  },

  /** Limelight (Shout): `count` DIFFERENT random other `tribe` minions +atk/+hp PLUS the side's Reveler value,
   *  all x golden: the Shop body's arithmetic, read off the side state's Reveler value. */
  battlecryBuffRandomTribePlusReveler: (ctx, self, params) => {
    const tribe = str(params.tribe) as Tribe;
    const x = ctx.revelerValueFor(self.side);
    const a = (num(params.attack, 0) + x) * mul(self), h = (num(params.health, 0) + x) * mul(self);
    const arena = combatArena(ctx, self);
    const pool = otherFriends(ctx, self, (m) => arena.isTribe(m, tribe));
    for (let i = 0; i < num(params.count, 3) && pool.length > 0; i++) {
      ctx.buff(pool.splice(ctx.rng.int(pool.length), 1)[0]!, a, h, self.uid);
    }
  },

  /** Baby Gastrid (Shout, targeted): a random OTHER friendly of its target tribe gains +Health per Gold spent in
   *  the turn that just ended (Rune of Full Measure: the same as Attack too). A re-fire carries no target, so it
   *  auto-picks exactly like the Shop's un-aimed re-fire (owner report 2026-08-25). */
  battlecryBuffTargetPerGoldSpent: (ctx, self, params) => {
    const tribe = ctx.getCard(self.cardId)?.targetTribe;
    const arena = combatArena(ctx, self);
    const target = pickAutoTarget(ctx.rng, otherFriends(ctx, self, (m) => !tribe || arena.isTribe(m, tribe))); // R-TARGET-07
    if (!target) return;
    const h = num(params.health, 1) * mul(self) * ctx.goldSpentThisTurnFor(self.side);
    const a = ctx.fullMeasureFor(self.side) ? h : 0;
    if (h > 0 || a > 0) ctx.buff(target, a, h, self.uid);
  },

  /** Branch Manager (Shout): if you control ANOTHER `tribe` minion, Discover one (golden: twice). A Discover
   *  resolved mid-fight is a RANDOM pick of its offer (owner ruling 2026-08-08, the Discover-spell rule; the same
   *  reading every combat Discover Shout, Mysterious Joker or Sea Urchin, already has), landing in hand NOW. */
  battlecryDiscoverTribeIfControl: (ctx, self, params) => {
    const tribe = str(params.tribe);
    const arena = combatArena(ctx, self);
    if (otherFriends(ctx, self, (m) => arena.isTribe(m, tribe as Tribe)).length === 0) return;
    ctx.grantRandomMinion(mul(self), tribe || undefined, self.side, self.cardId, self.uid);
  },

  /** Nimbus (Shout): your next Shop spell casts twice (golden: three times), banked the moment it fires. */
  battlecryDoubleNextSpell: (ctx, self) => {
    ctx.grantNextSpellExtraCasts(mul(self), self.side, self.uid);
  },

  /** Sugarnova (Shout): your next Shop spell +A/+H (golden doubles), banked the moment it fires. */
  battlecryBuffNextSpell: (ctx, self, params) => {
    ctx.grantNextSpellBonus(num(params.attack, 2) * mul(self), num(params.health, 2) * mul(self), self.side, self.uid);
  },

  /** Living Grimoire (silent Shout): charge it. Base doubles the turn's first spell, golden triples. */
  battlecryArmGrimoire: (ctx, self) => {
    ctx.armGrimoire(1 + mul(self), self.side);
  },

  /** Squirl Scout (Shout): improve the run-wide scout value by `step` (x golden x Mastery), then give a random
   *  OTHER friendly +N/+N once per Beast you own, the Shop body's order ("improve first"). The value grows live
   *  for the rest of this fight and the growth carries back once. */
  battlecryScoutSpread: (ctx, self, params) => {
    const step = num(params.step, 3) * mul(self) * ctx.improveRepsFor(self.side);
    ctx.grantScoutBuff(step, self.side);
    // The improve, logged on the beat (R-TEXT-11): `scout` + `side` is what the replay folds into that side's
    // Squirl Scout printed grant, so every Squirl Scout's text moves the moment the value grows (either side).
    if (step !== 0) ctx.log({ type: 'improve', target: self.uid, amount: 0, display: step, scout: step, side: self.side });
    const amount = ctx.scoutBuffFor(self.side);
    const arena = combatArena(ctx, self);
    const beasts = ctx.living(self.side).filter((m) => arena.isTribe(m, 'beast')).length;
    const pool = otherFriends(ctx, self);
    if (amount <= 0 || beasts === 0 || pool.length === 0) return;
    for (let i = 0; i < beasts; i++) ctx.buff(ctx.rng.pick(pool), amount, amount, self.uid);
  },

  /** Recaller (Shout): copies of the first / last Shop spell cast in the turn that just ended, to hand NOW. */
  battlecryCopyCastSpell: (ctx, self, params) => {
    const id = str(params.which) === 'first' ? ctx.firstSpellThisTurnIdFor(self.side) : ctx.lastSpellThisTurnIdFor(self.side);
    const def = id ? ctx.getCard(id) : undefined;
    // Second Draft IS copied (owner 2026-12-06): the loop is closed on the other end, Second Draft can't take Recaller.
    if (!def) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.grantToHand(def.id, self.side, self.uid);
  },

  /** Crypt Broker (Shout): a random Echo minion (at or under your tier) to hand NOW (a live `toHand` that wakes the
   *  hand reactors), whose Echo then fires out of combat on the arrived card at settle: the Shop reading of
   *  "trigger it" (a hand card has no body in this fight). Golden: two. */
  getEchoAndTrigger: (ctx, self) => {
    const tier = ctx.tierFor(self.side);
    const pool = ctx.poolCards(self.side).filter((c) => !c.spell && !c.token && c.tier <= tier && c.effects.some(isEchoEffect));
    if (pool.length === 0) return;
    for (let i = 0; i < mul(self); i++) ctx.grantToHandThenEcho(ctx.rng.pick(pool).id, self.side, self.uid);
  },

  /** Contract Butcher / Malphas (Shout): "give minions in the Shop +a/+h", the permanent run shop channel,
   *  granted the moment it fires (live "+a/+h Shop") and applied at settle by the Shop's own `applyRunShopBuff`.
   *  Display Curator's per-trigger improve rides `summonBonus`, which carries back per instance. */
  buffShopPermanent: (ctx, self, params) => {
    const bonus = self.summonBonus ?? 0;
    let a: number; let h: number;
    if (params.alternate) {
      const amt = (num(params.attack, 1) + bonus) * mul(self);
      const toAttack = bonus % 2 === 0;
      a = toAttack ? amt : 0; h = toAttack ? 0 : amt;
    } else {
      a = (num(params.attack, 1) + bonus) * mul(self);
      h = (num(params.health, 1) + bonus) * mul(self);
    }
    ctx.grantRunShopBuff(a, h, self.side, self.uid, self.name, self.cardId);
    const step = num(params.improve, 0);
    if (step > 0) {
      self.summonBonus = bonus + step;
      ctx.log({ type: 'improve', target: self.uid, amount: step }); // R-IMPROVE-LIVE-TEXT-01: live combat text
    }
  },

  /** The Great Attractor's "give THIS shop +a/+h": no Shop stands mid-fight, so, like a shop-buff SPELL cast in
   *  combat (owner ruling 2026-08-07), it is banked on the NEXT shop's offers at the moment it fires. */
  buffThisShop: (ctx, self, params) => {
    const a = num(params.attack, 2) * mul(self), h = num(params.health, 2) * mul(self);
    if (a <= 0 && h <= 0) return;
    ctx.gainNextShopBuff?.(a, h, self.side);
    ctx.log({ type: 'sc', source: self.uid, text: `+${a}/+${h} next Shop`, side: self.side });
  },

  /** Rocket Power (Shout): "this shop +a/+h, repeat for every Shop spell you cast this turn", `1 + n` ticks, each
   *  banked on the next shop (the `buffThisShop` reading above), n = the side's spells cast in the turn just ended. */
  battlecryBuffThisShopPerSpellsThisTurn: (ctx, self, params) => {
    const ticks = 1 + ctx.spellsThisTurnFor(self.side);
    const a = num(params.attack, 3) * mul(self), h = num(params.health, 3) * mul(self);
    if (a <= 0 && h <= 0) return;
    for (let t = 0; t < ticks; t++) ctx.gainNextShopBuff?.(a, h, self.side);
    ctx.log({ type: 'sc', source: self.uid, text: `+${a}/+${h} next Shop${ticks > 1 ? ` (x${ticks})` : ''}`, side: self.side });
  },

  // ── The three TARGETED Shouts that name their target at PLAY (owner ruling 2026-09-26, R-TARGET-06: "yes they
  // should pick a random target"). A combat re-fire has no aim, so each picks a RANDOM legal other friendly off
  // `ctx.rng` (the Baby Gastrid re-fire draw above), resolving on the beat (R-REALTIME-03). Never itself
  // (R-TARGET-03); nothing legal → nothing happens. The Shop halves pick the same pools off the run cursor.

  /** Gravetwin (Shout): copy a random other friendly ECHO minion's Deathrattle onto this body. Grafted LIVE, so it
   *  fires if Gravetwin dies this fight, and the copy is carried back to the run card ONCE (the Shop body's
   *  `copiedEcho`, replacing any earlier copy) so "if Gravetwin survives combat, trigger it at the start of your
   *  next shop" holds for a combat re-fire too. */
  battlecryCopyEcho: (ctx, self) => {
    if (self.dead) return;
    const target = pickAutoTarget(ctx.rng, otherFriends(ctx, self, (m) => (ctx.getCard(m.cardId)?.effects ?? []).some(isEchoEffect))); // R-TARGET-07
    if (!target) return;
    const def = ctx.getCard(target.cardId)!;
    const copy = (): EffectDef[] => def.effects.filter(isEchoEffect).map((e) => ({ ...e, ...(e.params ? { params: { ...e.params } } : {}) }));
    ctx.grantDeathrattle(self, copy());
    ctx.grantCopiedEcho?.(self, copy(), def.name);
    ctx.log({ type: 'sc', source: self.uid, text: `${self.name} copies ${def.name}'s Echo`, side: self.side });
  },

  /** Auric Runemaster (Shout): Gild a random other friendly that is not already Gilded, for THIS fight (the
   *  Ancient of Time combat gild: golden flag + its printed stats again, the run card untouched). A combat gain,
   *  like every other combat Shout's stats (R-REALTIME-04). */
  battlecryGildTarget: (ctx, self) => {
    const target = pickAutoTarget(ctx.rng, otherFriends(ctx, self, (m) => !m.golden && canBeGilded(ctx.getCard(m.cardId)))); // R-TARGET-07
    if (!target) return;
    const def = ctx.getCard(target.cardId);
    target.golden = true;
    ctx.log({ type: 'ascend', target: target.uid, into: target.cardId, gild: true });
    const own = gildEnchantGain(def, ctx.cardBuffOf?.(target.cardId, target.side)); // a Spear Warden's death bonus doubles too
    if (def && (def.attack > 0 || def.health > 0)) ctx.buff(target, def.attack + own.attack, def.health + own.health, self.uid);
    ctx.onGilded?.(target); // Golden Handshake (Set 2 batch): a combat Gild
  },

  /** Graverobber (Shout): destroy a random other friendly (its Echo fires as the death resolves), then get
   *  `gold(self)` random Shop spells of its tier to hand NOW (a live `toHand` that wakes the hand reactors). The
   *  spell first, then the death: the Shop body's order. */
  battlecryDestroyForSpell: (ctx, self) => {
    const target = pickAutoTarget(ctx.rng, otherFriends(ctx, self)); // R-TARGET-07
    if (!target) return;
    const tier = ctx.getCard(target.cardId)?.tier ?? 1;
    const spellTribes = new Set<string>(['neutral', ...ctx.activeTribesFor(self.side)]); // the Shop's `runSpells` filter
    const spells = ctx.poolCards(self.side).filter((c) => c.spell && !c.token && c.tier === tier && spellTribes.has(c.tribe));
    for (let i = 0; i < mul(self) && spells.length > 0; i++) ctx.grantToHand(ctx.rng.pick(spells).id, self.side, self.uid);
    ctx.damage(target, target.health + 999, false, true); // a destroy: bypasses Ward
  },

  /** Hearth Whisperer: whenever THIS takes damage, a random minion in your hand +atk/+hp — permanent (R-HAND-02). */
  onDamagedBuffRandomHand: (ctx, self, params, payload) => {
    if (self.dead || (payload as MinionPayload).minion !== self) return;
    const pool = ctx.handHeldFor(self.side).filter((h) => !ctx.getCard(h.cardId)?.spell);
    if (pool.length === 0) return;
    const pick = ctx.rng.pick(pool);
    ctx.buffHand(pick.uid, num(params.attack, 1) * mul(self), num(params.health, 2) * mul(self), self.side, self.uid);
  },

  grantRandomAle: (ctx, self, params) => {
    // Same recipe as Rune of Last Call: only Ales actually in this run's pool (a set without them grants nothing).
    const ales = ctx.poolCards(self.side).filter((c) => ALE_IDS.includes(c.id));
    if (ales.length === 0) return;
    // Doubletap Brewer's Shop Tier condition reads THIS side's tier (`tierFor`), through the one shared count.
    const n = aleGrantCount(params, ctx.tierFor(self.side), !!self.golden);
    for (let i = 0; i < n; i++) ctx.grantToHand(ctx.rng.pick(ales).id, self.side, self.uid);
  },
  rubyStatGain: (ctx, self, params) => {
    // gainRubyBonus narrates ("+a/+h Ruby Power"), reads live for this fight's later Ruby plays, and carries
    // back — where settle also grows every Ruby still in hand, the shop half's other job.
    const v = improvingGrant(params, self.summonBonus); // + this copy's improve accrual, when the card prints one (Brisbane)
    ctx.gainRubyBonus(v.attack * mul(self), v.health * mul(self), self.side, self.uid);
  },
  battlecryGainGoldNextTurn: (ctx, self, params) => {
    const n = num(params.amount, 1) * mul(self);
    ctx.grantBonusGold(n, self.side, self.uid);
    ctx.log({ type: 'sc', source: self.uid, text: `${self.name}: +${n} Gold next turn`, side: self.side });
  },
  battlecryBonusGoldNextTurn: (ctx, self, params) => {
    const n = num(params.gold, 1) * mul(self);
    ctx.grantBonusGold(n, self.side, self.uid);
    ctx.log({ type: 'sc', source: self.uid, text: `${self.name}: +${n} Gold next turn`, side: self.side });
  },
  battlecryBuffFodder: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryBuffFodder(combatArena(ctx, self), params);
  },
  battlecryBuffMagnetics: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryBuffMagnetics(combatArena(ctx, self), params);
  },
  // CONDUCTOR: registering it HERE is the fix — `replayCombatBattlecry` runs a Shout live only when it finds a
  // combat factory, and treats everything else as economy to defer to settle. Conductor's grant is a board buff
  // (very much combat-meaningful), so being absent meant every in-combat re-fire did nothing (owner 2026-08-26).
  battlecryConductorAdjacent: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryConductorAdjacent(combatArena(ctx, self), params);
    // SYMPHONY (owner 2026-12-10): this side's Conductors trigger twice.
    if (!self.dead && ctx.runeHeldFor?.(self.side, 'runeSymphony')) {
      ctx.runePulse?.(self.side, 'runeSymphony');
      ARENA_EFFECTS.battlecryConductorAdjacent(combatArena(ctx, self), params);
    }
  },
  battlecryBuffAdjacent: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryBuffAdjacent(combatArena(ctx, self), params);
  },
  battlecryGrantBeastHunt: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryGrantBeastHunt(combatArena(ctx, self), params);
  },
  battlecryGrantBeastRitual: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryGrantBeastRitual(combatArena(ctx, self), params);
  },
  getRubies: (ctx, self, params) => {
    ctx.mintRubies(num(params.count, 1) * mul(self), self.side, self.uid);
  },
  /**
   * Storm Chaser / Shardluck's branch in COMBAT (a Shout re-fire): "Cast Veinstorm", SPLIT IN REAL TIME (owner
   * ruling 2026-10-10, "Split (real time)"). Each cast is a real combat cast (`castInCombat`: counted, spell
   * watchers, gilded = two casts). A Shop-Ruby spell (`spellBuffShopByRuby` with `minions`) lands its MINION half
   * NOW: one Ruby on every living friendly minion, worth 1 + Ruby strength + spell power (the same fold the Shop
   * half uses), temporary like every combat Ruby (owner ruling 2026-07-31). Its SHOP half is banked and lands once
   * per cast at settle (`deferShopSpellHalf` → `applyShopSpellHalf`). Any other named spell takes the shared
   * named-spell cast (`castNamedSpellInCombat`).
   */
  battlecryCastNamedSpell: (ctx, self, params) => {
    const def = ctx.getCard(str(params.spellId));
    if (!def?.spell || self.dead) return;
    const casts = Math.max(1, num(params.count, 1));
    const shopRuby = def.effects.some((e) => e.on === 'cast' && e.do === 'spellBuffShopByRuby');
    if (!shopRuby) {
      for (let i = 0; i < casts * mul(self); i++) castNamedSpellInCombat(ctx, self, def.id);
      return;
    }
    const minions = def.effects.some((e) => e.on === 'cast' && e.do === 'spellBuffShopByRuby' && (e.params as { minions?: boolean } | undefined)?.minions === true);
    for (let i = 0; i < casts; i++) {
      castInCombat(ctx, self, () => withCastingSpell(ctx, def.id, () => {
        ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${def.name}`, spellId: def.id });
        if (minions) {
          const sp = ctx.spellPowerFor(self.side);
          for (const f of ctx.living(self.side)) playRubyOn(ctx, self, f, 1, false, { attack: sp.attack, health: sp.health });
        }
        ctx.deferShopSpellHalf?.(def.id, self.side);
      }), def.id);
    }
  },
  /** Ruby Shipment's body in combat (a combat-cast spell, a Shout replay): `count` RANDOM Rubies, each drawn
   *  separately — the random-type twin of `getRubies`, through the combat carry-back. */
  getRandomRubies: (ctx, self, params) => {
    ctx.grantRandomRubies(num(params.count, 1) * mul(self), self.side, self.uid);
  },
  /** Shardluck's Ruby branch in combat (a Shout replay): the shared arena body — each Ruby on a random Kobold. */
  battlecryPlayRubiesRandomTribe: (ctx, self, params) => {
    ARENA_EFFECTS.battlecryPlayRubiesRandomTribe(combatArena(ctx, self), params);
  },
  /** Gemheart Legionnaire in combat: a friendly Golem summoned mid-fight plays PERMANENT Rubies on this body
   *  (carried back at settle through `playRubyOn`'s permanent channel). */
  onSummonCardPlayRubiesSelf: (ctx, self, params, payload) => {
    const { minion, side } = payload as MinionPayload;
    if (self.dead || side !== self.side || minion === self || !minion) return;
    ARENA_EFFECTS.onSummonCardPlayRubiesSelf(combatArena(ctx, self), { ...params, arriver: minion });
  },
  addFodderNextShops: (ctx, self, params) => {
    // Soulfeeder — `count` Fodder into each of the next `shops` shops, through Pit Supplier's schedule
    // channel (settle merges index-for-index into the run's fodderSchedule).
    const count = num(params.count, 1) * mul(self);
    const shops = num(params.shops, 2);
    if (count > 0 && shops > 0) ctx.scheduleFodder(Array.from({ length: shops }, () => count), self.side);
  },
  // ── PHASE-SPLIT BY RULING (Discover in combat = a random pool card, 2026-08-04): the interactive 1-of-3
  //    panel never opens mid-combat, so these combat halves grant randomly; the shop halves stay interactive.
  battlecryDiscoverSpell: (ctx, self) => {
    ctx.grantRandomSpell(mul(self), self.side, self.uid);
  },
  battlecryDiscoverMinion: (ctx, self, params) => {
    ctx.grantRandomMinion(mul(self), str(params.tribe) || undefined, self.side, self.cardId, self.uid);
  },
  // LIVE now (it used to defer + hand-announce): the named spell grants through the real combat channel.
  battlecryGrantSpell: (ctx, self, params) => {
    const id = str(params.spellId);
    if (!id) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.grantToHand(id, self.side, self.uid);
  },

  // ARENA-MIGRATED (Echo family): one body; the shop half is ARENA-BORN by ruling (a borrowed Blaster
  // damages YOUR board).
  deathrattleDamageAll: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleDamageAll(combatArena(ctx, self), params);
  },
  /** Set 2 rune Imp Legion's graft (its OWN Echo only): the arena body, lowest-Health enemy. */
  /** Imp Legion's grafted Echo. DEMON DAMAGE (owner 2026-11-13: "pitchforks and imp legion ... should also count as
   *  demon damage"): the DYING Imp deals each hit (Fel Spikes' Echo credits its dying Demon the same way), so a landed
   *  hit fires the friendly-Demon-damage reactions, the Imp's Pummel and Execute, and its kill is a minion kill
   *  (Wildfire). The one body stays in arena.ts; only the combat `damage` verb gains the source. */
  deathrattleDamageLowestEnemy: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    // The rune's pulse (its badge) and its own beat (R-RUNE-SPIKE-FX-01): the trigger splits the Echo's hits off the
    // death that fired them, so the spike the Imp throws has a beat to fly in before the damage lands. Only when an
    // enemy is there to hit (the arena body is inert otherwise). `from` = the Imp.
    if (ctx.onBoard(self.side === 'player' ? 'enemy' : 'player').some((t) => !t.dead && t.health > 0)) {
      ctx.log({ type: 'questTrigger', flag: 'runeImpLegion', side: self.side, from: self.uid });
    }
    const arena = combatArena(ctx, self);
    ARENA_EFFECTS.deathrattleDamageLowestEnemy({ ...arena, damage: (t, amount) => ctx.damage(t as Minion, amount, false, false, self) }, params);
  },

  /** Deathrattle (Jenkins & Fi): destroy the minion that dealt the killing blow (`killer` on the onDeath
   *  payload). Bypasses Divine Shield — it's a destroy, not a hit. No-op if the killer died too / is absent. */
  deathrattleDestroyKiller: (ctx, self, _params, payload) => {
    const p = payload as MinionPayload & { killer?: Minion };
    if (p.minion !== self) return;
    const killer = p.killer;
    if (killer && !killer.dead && killer.health > 0) ctx.damage(killer, killer.health + 999, false, true);
  },

  /**
   * Capability marker (Gnasher). The re-attack is control flow, resolved by the
   * simulator via the derived `Minion.reAttackOnKill` flag; this handler is a
   * no-op so the card can still declare the effect as data.
   */
  reAttackOnKill: () => {
    /* handled in simulate() */
  },

  // --- Start of Combat (Dragons). Player SC resolves first, left→right (A.3). ---

  /** Deal `amount` to the leftmost / a random / every living enemy. */
  // ARENA-MIGRATED (SC family): one body in arena.ts; enemy-facing, so the shop half no-ops by membership.
  scDamage: (ctx, self, params) => {
    ARENA_EFFECTS.scDamage(combatArena(ctx, self), params);
  },

  /** Bloodbinder: Start of Combat — arm Bleed. Marks `targets` enemies now (golden marks DOUBLE — 1 → 2); every
   *  `every` attacks made this combat (either side), deals this minion's Attack to those same marked enemies. */
  // ARENA-MIGRATED (SC family): one body; the `armBleed` verb is a documented shop no-op (nothing to bleed).
  scArmBleed: (ctx, self, params) => {
    ARENA_EFFECTS.scArmBleed(combatArena(ctx, self), params);
  },

  /** Deal damage equal to self's Attack, as 1-damage hits split across random enemies. */
  scSplitDamage: (ctx, self, params) => {
    const foe: Side = self.side === 'player' ? 'enemy' : 'player';
    if (ctx.living(foe).length === 0) return;
    ctx.log({ type: 'sc', source: self.uid, text: str(params.text) || `${self.name} splits its breath`, cast: true });
    let n = self.attack;
    while (n-- > 0) {
      const targets = ctx.living(foe);
      if (targets.length === 0) break;
      ctx.damage(ctx.rng.pick(targets), 1);
    }
  },

  /** Deal `base` to every enemy, then `perTribe` more to a random enemy per other friendly `tribe`. */
  scAoePerTribe: (ctx, self, params) => {
    const foe: Side = self.side === 'player' ? 'enemy' : 'player';
    if (ctx.living(foe).length === 0) return;
    ctx.log({ type: 'sc', source: self.uid, text: str(params.text) || `${self.name} rains fire`, cast: true });
    const base = num(params.base, 3) * mul(self);
    const per = num(params.perTribe, 3) * mul(self);
    const tribe = str(params.tribe) as Tribe;
    for (const t of ctx.living(foe)) ctx.damage(t, base);
    const others = ctx.living(self.side).filter((m) => m !== self && (m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe))).length;
    for (let i = 0; i < others; i++) {
      const targets = ctx.living(foe);
      if (targets.length === 0) break;
      ctx.damage(ctx.rng.pick(targets), per);
    }
  },

  /** Taurus — Start of Combat: grant Engraved (EG) to BOTH adjacent minions on self's own side, so they
   *  keep whatever stats they gain this fight. A GOLDEN Taurus additionally doubles those neighbors' combat
   *  stat-gains (`gainMult = 2`). Granting EG to the *combat* Minion (not its run board CardDef) is
   *  clone-safe: the keyword lasts only this fight, and `ctx.buff` then accrues that minion's gains into
   *  `permaGain` → carried back by `playerPermaBuffs`. Taurus itself is not engraved. No-op for an absent
   *  neighbor (Taurus leftmost/rightmost). */
  // ARENA-MIGRATED (SC family): one body; the whole engrave ritual lives on the adapter's
  // `engraveNeighbours` verb (Engrave has no shop meaning — every shop gain is already permanent).
  scEngraveNeighbor: (ctx, self, params) => {
    ARENA_EFFECTS.scEngraveNeighbor(combatArena(ctx, self), params);
  },

  /** TRANSCENDENCE (owner add 2026-08-14) — Start of Combat: Engrave the adjacent `tribe` minions (Dragons), then
   *  give ALL of your `tribe` +atk/+hp. Transcendant's Engrave half is NOT here any more (owner respec
   *  2026-08-17): it is a live adjacency aura evaluated inside `ctx.buff`, so this buff is engraved for its
   *  neighbours purely by virtue of Transcendant being alive when it lands. Golden doubles the grant. */
  scBuffTribe: (ctx, self, params) => {
    if (self.dead) return;
    const tribe = (str(params.tribe) || 'dragon') as Tribe;
    const isTribe = (m: Minion | undefined): m is Minion =>
      !!m && !m.dead && m.health > 0 && (m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe));
    const a = num(params.attack, 3) * mul(self);
    const h = num(params.health, 3) * mul(self);
    if (a <= 0 && h <= 0) return;
    ctx.log({ type: 'sc', source: self.uid, text: str(params.text) || `${self.name} engraves the flight (+${a}/+${h})` });
    const skipSelf = !!params.excludeSelf; // Transcendant buffs your OTHER Dragons
    for (const m of ctx.living(self.side)) if (isTribe(m) && !(skipSelf && m.uid === self.uid)) ctx.buff(m, a, h, self.uid);
  },

  /** Start of Combat (Taurus the Truth Bringer): Engrave EVERY friendly minion (self included) — each keeps its
   *  combat stat-gains (carried back via `playerPermaBuffs`). "Triggers first": it runs in a priority SoC pass
   *  before the others, so later Start-of-Combat buffs are engraved too. */
  // ARENA-MIGRATED (SC family): one body; same shop no-op rationale as scEngraveNeighbor.
  scEngraveAll: (ctx, self, params) => {
    ARENA_EFFECTS.scEngraveAll(combatArena(ctx, self), params);
  },

  // --- Undead (combat-time Deathrattle / on-death value) ---

  /** Deathrattle: buff a random living friend (both stats). */
  deathrattleBuffRandom: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const friends = otherFriends(ctx, self); // never itself (R-TARGET-03; a dead self was already absent)
    if (friends.length === 0) return;
    ctx.buff(ctx.rng.pick(friends), num(params.attack) * mul(self), num(params.health) * mul(self), self.uid);
  },

  /** Deathrattle (Sporeling): coin-flip Attack vs Health, then buff EVERY living friend by +amount of it. */
  deathrattleBuffAllRandomStat: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const friends = ctx.living(self.side);
    if (friends.length === 0) return;
    const amt = num(params.amount, 1) * mul(self);
    const useAtk = ctx.rng.pick([true, false]);
    for (const f of friends) ctx.buff(f, useAtk ? amt : 0, useAtk ? 0 : amt, self.uid);
  },

  /**
   * SET 2 DWARVES — "get a Dwarven Ale" from a COMBAT trigger (Slaughter / Rally / Echo).
   *
   * One factory for all three, guarded by which payload shape the event hands it, because the difference between
   * them is *when* they fire, not what they do. The Ale rides `ctx.grantToHand`, the same carry-back channel
   * `rallyGrantSpell` and `deathrattleGrantSpell` already use, so it lands in hand after combat settles.
   *
   * `guard` names the check: `attacker` (Slaughter/on-kill), `rally` (this minion swung), or `self` (its own
   * death). Without the guard these fire on every ally's kill or swing, which is the classic bug in this family.
   */
  // ARENA-MIGRATED (Step 3): one body in arena.ts; the attacker/rally guards stay with dispatch.
  combatGrantAle: (ctx, self, params, payload) => {
    const guard = str(params.guard) || 'self';
    const p = payload as { attacker?: Minion; minion?: Minion } | undefined;
    if (guard === 'attacker' && p?.attacker !== self) return;
    if ((guard === 'rally' || guard === 'self') && p?.minion !== self) return;
    if (self.dead && guard !== 'self') return;
    ARENA_EFFECTS.combatGrantAle(combatArena(ctx, self), params);
  },


  /** Lieutenant Thane — Rally: hand THIS minion's current Attack to `count` other living friendlies. Reads its
   *  Attack live, so a buffed Thane spreads more; golden repeats the whole spread. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyGiveAttackToOthers: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGiveAttackToOthers(combatArena(ctx, self), params);
  },

  /** GRAVUS (Set 3, 2026-10-15) — Echo: give this minion's Attack (at death) to `count` different random OTHER living
   *  friendlies. Thane's Rally body, fired off the death (payload-guarded like every Echo); golden repeats the spread.
   *  A combat buff (R-BUFF-PERM). */
  deathrattleGiveAttackToOthers: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.rallyGiveAttackToOthers(combatArena(ctx, self), params);
  },

  /** GATHERER (Set 3, 2026-10-15) — Rally: get a random `tribe` minion (golden 2), mid-fight. */
  rallyGrantRandomTribeMinion: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    ARENA_EFFECTS.rallyGrantRandomTribeMinion(combatArena(ctx, self), params);
  },

  /** RIFTWALKER (Set 3, owner 2026-10-27) — "Avenge (3): Cast Waking Rift." Every X friendly deaths (the shared avenge
   *  window, `avengeCountFor`: a risen body counts from its rebirth) it casts the NAMED spell for real through the
   *  phase's cast pipeline (`castNamedSpell` -> `castNamedSpellInCombat`), so it counts as a spell cast and wakes
   *  spell watchers; its buffs are combat-only (R-BUFF-PERM). Golden = two genuine casts (inside `castNamedSpell`). */
  avengeCastNamedSpell: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count);
    if (seen <= 0 || seen % x !== 0) return;
    ARENA_EFFECTS.rallyCastNamedSpell(combatArena(ctx, self), params);
  },

  /** WOOZY (Set 3, 2026-10-15) — Avenge (X): every X friendly deaths, get `grant` random Whispers (the whole Whisper
   *  pool, the side's grant stream). Gilded: the same count of GILDED Whispers (Shush's rule). They arrive in hand at
   *  settle and follow every Whisper rule in the next Shop. */
  avengeGrantRandomWhispers: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count);
    if (seen <= 0 || seen % x !== 0) return;
    ctx.grantRandomWhispers?.(num(params.grant, 2), self.side, self.golden ? 2 : 1, self.uid);
  },

  /**
   * The exact-copy Echo — summon an exact copy of itself WITHOUT the Echo, so it can't chain forever. Rune of
   * Living Treasure's graft on the Gemheart Shard (it was Exgalloper's printed Echo until the owner moved that
   * card to the Rebirth keyword on 2026-09-23).
   *
   * "Exact" means its current buffed stats, not the printed card: the copy inherits what this minion had grown
   * to. Stripping `onDeath` is what makes it terminate — a copy that kept its own Echo would summon another on
   * death, and so on until the board cap.
   */
  // ARENA-MIGRATED (Step 3): one body; the copy inherits buffed stats + keywords in BOTH phases (ruling).
  echoSummonCopyNoEcho: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.echoSummonCopyNoEcho(combatArena(ctx, self), params);
  },


  /** Geode Guardian (owner rework 2026-07-31) — Echo: summon `count` Gemheart Golems with Taunt and play
   *  `rubies` Rubies on each. The COUNT is deliberately NOT golden-doubled (a Gilded copy still summons 2 —
   *  owner's explicit call); the Rubies are, via `playRubyOn`'s per-cast stacking. */
  // ── ARENA-MIGRATED (Step 3, Ruby family): one body in arena.ts serves both phases.
  deathrattleSummonGolemsWithRuby: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleSummonGolemsWithRuby(combatArena(ctx, self), params);
  },

  /**
   * Anvilshade Smith — Echo: summon a token that INHERITS this minion's Attack and swings at once.
   *
   * The token's printed Attack is a floor, not the value: it takes the Smith's Attack if that's higher, so
   * buffing the Smith buffs what its death produces. `ctx.attackNow` is the same out-of-turn-order queue the
   * Whelp uses.
   */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases. The combat adapter folds the
  // inherited Attack into the summon override so the event carries the real number from the first frame.
  echoSummonInheritAttackAndCharge: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.echoSummonInheritAttackAndCharge(combatArena(ctx, self), params);
  },

  /** Deathrattle (Arcane Weaver): add a copy of a spell to your hand after combat. Golden grants two. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleGrantSpell: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGrantSpell(combatArena(ctx, self), params);
  },
  /** Rune of Echoing Kobolds' graft (2026-09-25): this body's own Echo gets Rubies (carried back, minted at settle). */
  deathrattleGetRubies: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGetRubies(combatArena(ctx, self), params);
  },
  /** Rune of Stellar Echoes' graft (Set 3 design pass): this body's Echo gives your Starform +a/+h. The Starform is a
   *  Shop token, so combat banks the gain (`gainStarform`) and settle applies it. `fixed`: a rune-granted Echo, so a
   *  Gilded body pays the same. */
  deathrattleBuffStarform: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const g = params.fixed ? 1 : mul(self);
    ctx.gainStarform(num(params.attack, 2) * g, num(params.health, 2) * g, self.side, 'Stellar Echoes');
  },

  // ── Set 3 Undead (owner roster 2026-09-09) ──────────────────────────────────────────────────────────────

  deathrattleBuffRandomTribe: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleBuffRandomTribe(combatArena(ctx, self), params);
  },

  // ── SET 4 BEASTS (owner 2026-10-13, R-WOUND-01): one arena body per card, both phases ──
  /** Whisp (passive marker). Nothing fires on its own: the Shop reads it in `castSpell` (recruit.ts
   *  `whisperEchoOnDragons`) and a COMBAT Whisper cast (Whaloo) reads it in `castWhisperInCombat` below. */
  whisperEchoOnDragon: () => {},
  /** Hum (passive marker): read by the Shop Whisper cast path (`keepWhispersOnHum`, sim/whisper.ts). */
  whisperKeepOnThis: () => {},
  /** Queen Morro (passive marker): read LIVE by the combat cast path (`castInCombat`), for Shop spells only. */
  combatSpellsCastExtra: () => {},
  /** WHALOO (Set 3, owner 2026-10-14): "When a Dragon attacks, cast Runebind on it. (3 times per combat)". Any friendly
   *  Dragon's swing (Whaloo's own included), up to `perCombat` casts per Whaloo per fight (`whisperCastsUsed`). Each is
   *  a real combat cast of the Whisper (`castWhisperInCombat`): counted, Whisp-echoed, Tamby-copied, and Runebind's
   *  improve is permanent. Gilded: the cast Whisper is a GILDED copy (double value and improve); the cap stays. */
  onDragonAttackCastWhisper: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || self.health <= 0 || !minion || minion.side !== self.side) return;
    if (minion.dead || minion.health <= 0) return;
    if (!combatArena(ctx, self).isTribe(minion, 'dragon')) return;
    const cap = Math.max(1, num(params.perCombat, 3));
    if ((self.whisperCastsUsed ?? 0) >= cap) return;
    const def = ctx.getCard(typeof params.cardId === 'string' ? params.cardId : '');
    if (!def?.whisper) return;
    self.whisperCastsUsed = (self.whisperCastsUsed ?? 0) + 1;
    castWhisperInCombat(ctx, self, minion, def, self.golden ? 2 : 1);
  },
  /** Hawg (Shout, a combat re-fire): 1 damage to this, your Beasts +1 Health (never lethal). */
  shoutWoundSelfMendTribe: (ctx, self, params) => {
    if (self.dead) return;
    ARENA_EFFECTS.shoutWoundSelfMendTribe(combatArena(ctx, self), params);
  },
  /** Eatah (Echo): 1 damage to your Beasts and +1 Health to each (never lethal). */
  deathrattleWoundMendTribe: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleWoundMendTribe(combatArena(ctx, self), params);
  },
  /** Apua: a FRIENDLY `tribe` minion took a landed hit (any source: an attack, a splash, a self-damage Beast) → this
   *  gains +a/+h PERMANENTLY. A body at 0 Health answers only inside a non-lethal wound (R-WOUND-01); otherwise a
   *  lethal hit on Apua itself must not resurrect it with its own gain. */
  onTribeDamagedBuffSelf: (ctx, self, params, payload) => {
    if (!friendlyTribeHit(ctx, self, params, payload)) return;
    ARENA_EFFECTS.onTribeDamagedBuffSelf(combatArena(ctx, self), params);
  },
  /** Alan: a friendly `tribe` minion took a landed hit → a random other friendly `tribe` minion +a/+h PERMANENTLY. */
  onTribeDamagedBuffRandomTribe: (ctx, self, params, payload) => {
    if (!friendlyTribeHit(ctx, self, params, payload)) return;
    ARENA_EFFECTS.onTribeDamagedBuffRandomTribe(combatArena(ctx, self), params);
  },

  /** Lodestar (set 3 Celestials) — Echo: a random other friendly `tribe` gains this body's MAX stats (arena body). */
  deathrattleGiveMaxStatsRandomTribe: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGiveMaxStatsRandomTribe(combatArena(ctx, self), params);
  },

  /** Revenant — `onRise` (a friendly body returned). Side-guarded; the riser may be Revenant itself. */
  onRiseBuffSelfWard: (ctx, self, params, payload) => {
    const { side } = payload as MinionPayload;
    if (self.dead || side !== self.side) return;
    ARENA_EFFECTS.onRiseBuffSelfWard(combatArena(ctx, self), params);
  },

  /** Rising Tide — `onRise`: board (a combat gain) + hand (permanent, R-HAND-02). */
  onRiseBuffBoardAndHand: (ctx, self, params, payload) => {
    const { side } = payload as MinionPayload;
    if (self.dead || side !== self.side) return;
    ARENA_EFFECTS.onRiseBuffBoardAndHand(combatArena(ctx, self), params);
  },

  /** Rune of the Endless March graft — `onRise`: fires only for the body that ROSE (the graft rides every friendly
   *  Undead, so a board of five hears one Rise five times and only the riser answers). Summons beside itself. */
  onRiseSelfSummonToken: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (minion !== self || self.dead) return;
    ARENA_EFFECTS.onRiseSelfSummonToken(combatArena(ctx, self), params);
  },

  /** Rune of the Last Tool graft — Echo: "this minion's Equipment costs 0 next turn". Combat cannot write run
   *  state, so the Echo LOGS a `questTrigger` carry-back (`flag: 'runeLastTool'`; the emit stamps `srcCard` = the
   *  dying card, whose own `equip` effect names the Equipment) and `settleCombat` books the free turn from the
   *  event log. A real Echo: own-death guarded, so every Echo multiplier / strip applies as to a printed one. */
  deathrattleEquipmentFreeNextTurn: (ctx, self, _params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    if (!ctx.getCard(self.cardId).effects.some((e) => e.on === 'equip')) return;
    ctx.log({ type: 'questTrigger', flag: 'runeLastTool', side: self.side });
  },

  /** Squatimus — `summonOverflow` (this side's summon found no room): your minions +a/+h, carried back. */
  overflowBuffAllPermanent: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    ARENA_EFFECTS.overflowBuffAllPermanent(combatArena(ctx, self), params);
  },

  /** Ending — `summonOverflow` (this side's summon found no room): the side's Undead Aura +a/+h, carried back. */
  overflowGrowUndeadAura: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    ARENA_EFFECTS.overflowGrowUndeadAura(combatArena(ctx, self), params);
  },

  /** Bicycle Bob — `summonOverflow` (this side's summon found no room): a random OTHER friendly <tribe> gains the
   *  printed buff × (1 + <tribe> played this turn), carried back. One body in arena.ts serves both phases. */
  overflowBuffRandomTribePerPlayed: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    ARENA_EFFECTS.overflowBuffRandomTribePerPlayed(combatArena(ctx, self), params);
  },

  /** Cage Breaker — a combat-triggered Shout has no Shop to Discover from and no aim: it grants a random
   *  minion of the tribe through the usual Discover-in-combat channel (owner 2026-09-09). The DESTROY half is
   *  shop-only — combat has no "destroy a friendly" verb, and a re-fired Shout mid-fight paying a body for a
   *  card would be a different card. */
  battlecryDestroyForDiscover: (ctx, self, params) => {
    ctx.grantRandomMinion(mul(self), str(params.tribe) || undefined, self.side, self.cardId, self.uid);
  },

  /** Soul-Lantern Hierophant — Avenge (N): cast Lantern of Souls. The Rally body (`rallyCastTribeAttack`)
   *  behind the shared avenge window, so every N friendly deaths cast it once (golden: the body casts twice). */
  avengeCastTribeAttack: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count);
    if (seen <= 0 || seen % x !== 0) return;
    ARENA_EFFECTS.rallyCastTribeAttack(combatArena(ctx, self), params);
  },

  /** Echo: buff the `tribe` minions in your hand — R-HAND-02: permanent, carried back, shown live. */
  deathrattleBuffHandTribe: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleBuffHandTribe(combatArena(ctx, self), params);
  },

  /** Deathrattle (Sporeling): give ALL living friends +atk/+hp (golden doubles). On a true death the dying
   *  body is already excluded from living(); when Battlecry-proc'd while alive (below) it buffs itself too. */
  // ── ARENA-MIGRATED (Step 2): one body in arena.ts serves both phases.
  deathrattleBuffAll: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleBuffAll(combatArena(ctx, self), params);
  },

  /** Sporeling — every Battlecry fired on this side (Ryme's combat replay emits `battlecryTriggered`) procs
   *  this minion's OWN Deathrattle effects while it lives, and counts toward the Deathrattle tally (Grim).
   *  Single proc per Battlecry fire (no Sylus multiplication — he amplifies deaths, not echoes). */
  battlecryTriggeredOwnDeathrattle: (ctx, self, _params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || self.health <= 0 || side !== self.side) return;
    ctx.countDeathrattle?.(self.side);
    ctx.log({ type: 'sc', source: self.uid, text: `${self.name}'s Deathrattle triggers` });
    for (const eff of self.effects) {
      if (eff.on !== 'onDeath' || !eff.do.startsWith('deathrattle')) continue;
      FACTORIES[eff.do]?.(ctx, self, eff.params ?? {}, { minion: self, side: self.side });
    }
  },

  /** Deathrattle (Mumi): grant a random living friend of `tribe` (default any) **Rise** — it comes back
   *  once at base Attack / 1 Health when it dies. Skips minions that currently HAVE Rise (printed or
   *  granted); a body whose Rise was already spent is a legal target again (owner ruling 2026-07-03:
   *  spent effects re-arm — the same rule as a resummoned body's Deathrattle). Golden grants it to two friends.
   *  Logs a `keyword` event so the target's card gains the Rise pill in the replay the moment it's granted
   *  (the Rise itself then replays through the normal `reborn` event when it procs). */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleGrantReborn: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGrantReborn(combatArena(ctx, self), params);
  },

  /** Avenge (X) — Arcane Weaver: after every `count` friendly deaths, add a copy of a spell to your hand
   *  after combat (golden grants two per proc). Routed through grantToHand so the replay shows the card
   *  flying to your hand as it triggers. */
  avengeGrantSpell: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 2));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    for (let i = 0; i < mul(self); i++) ctx.grantToHand(str(params.cardId), self.side, self.uid);
  },

  /** Set 2 — Mushy (Echo): queue `count` copies of the FIRST spell you cast next turn (golden 2).
   *  Payload-guarded like every Deathrattle. The copy itself is granted in the RECRUIT phase (a spell id isn't
   *  known until you cast it), so this only banks the count — carried back via `playerNextTurnSpellCopies`. */
  deathrattleQueueNextSpellCopy: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ctx.queueNextTurnSpellCopy(num(params.count, 1) * mul(self), self.side);
  },

  /**
   * QUIL — Start of Combat: cast the left-most spell in your hand on adjacent Beasts. The spell is NOT
   * consumed (owner ruling 2026-08-07), so Quil re-casts it every fight and you steer it by ordering the hand.
   *
   * It resolves through `castInCombat`, so the cast is genuine: it counts, it fires the in-combat spell
   * watchers, and a Runebloom Matriarch multiplies it like any other combat cast.
   *
   * WHICH SPELLS RESOLVE. Only spell effects with a combat implementation do anything here; a spell whose
   * whole job is tavern work (Displacement, gilding a shop minion) fizzles silently, by the owner's ruling.
   * The stat family is covered below. Everything else — Discovers, refreshes, shop buffs, card grants — is
   * NOT yet combat-capable and is the next slice; see `combatCastableSpell` for the honest list.
   */
  // ARENA-MIGRATED (SC family): one body; the whole cast ritual lives on the adapter's
  // `castLeftmostHandSpellOnAdjacent` verb (combat: the legacy castInCombat + combat resolver, verbatim;
  // shop: the resolver's stat family through `noteSpellCast` — pure tavern work fizzles uncounted there too).
  scCastLeftmostHandSpell: (ctx, self, params) => {
    ARENA_EFFECTS.scCastLeftmostHandSpell(combatArena(ctx, self), params);
  },

  /**
   * MAGE-PUP (combat half, owner report 2026-08-07) — a Shout re-trigger (Dawnclaw, Ryme, Funeral on Loan)
   * fires the Pup's taught spell mid-fight. Targeted spells pick a seeded-random living friendly, exactly as
   * the recruit path does when a repeater (not the player) fires the Shout. Routed through `castInCombat`,
   * so it is a genuine cast and a Runebloom Matriarch multiplies it.
   */
  battlecryCastTaughtSpell: (ctx, self) => {
    const def = self.taughtSpellId ? ctx.getCard(self.taughtSpellId) : undefined;
    if (!def?.spell || self.dead || !combatCastable(def)) return;
    castInCombat(ctx, self, () => {
      const friends = otherFriends(ctx, self); // never the Pup itself (R-TARGET-03)
      if (def.target && friends.length === 0) return;
      const targets = def.target ? [pickAutoTarget(ctx.rng, friends)!] : undefined;
      if (resolveCombatSpellCast(ctx, self, def, targets)) {
        ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${def.name}`, spellId: def.id });
      }
    });
  },

  /**
   * SPOREBAT (owner rework 2026-08-07) — Echo: cast the run's LAST-cast Shop spell on a random friendly
   * Beast. The stored spell is run-level (`lastSpellCastFor`, snapshot-captured so a served Sporebat casts
   * its owner's). An untargeted spell simply casts (owner ruling); no spell stored is a clean no-op.
   */
  /**
   * ASHEN HEIR (Demon, T6 5/9) — "Whenever an Imp dies, your next Imp gains its stats. If that Imp dies, it
   * passes all accumulated stats onward."
   *
   * One rule produces the whole snowball: bank a dying friendly Imp's CURRENT stats, and hand the bank to the
   * next Imp that arrives. An inheriting Imp's stats already include everything it inherited, so when it dies
   * the bank simply refills with the larger number — the "passes all accumulated stats onward" clause needs no
   * separate accounting. The bank lives on the Heir (`impBank`), so two Heirs each keep one and both pay out.
   */
  impInheritOnDeath: (ctx, self, _params, payload) => {
    const dead = (payload as MinionPayload).minion;
    if (!dead || dead === self || dead.side !== self.side || self.dead) return;
    if (!ctx.getCard(dead.cardId)?.imp) return;
    // Its CURRENT stats — a 1/1 Imp that grew to 6/6 hands on 6/6. `maxHealth` rather than live Health so a
    // chipped Imp still passes on what it was, not what the last hit left it at.
    const attack = Math.max(0, dead.attack);
    const health = Math.max(0, dead.maxHealth);
    if (attack <= 0 && health <= 0) return;
    // PAY A LIVING IMP FIRST (owner ruling 2026-08-07). The stats go to another Imp that is already on the
    // board, and only bank for a future arrival when there is no Imp left to receive them. The first version
    // banked unconditionally and paid solely on the next SUMMON, which meant the ordinary case — several Imps
    // alive, one dies — did visibly nothing at all, and the card read as broken.
    const heir = ctx.living(self.side).find((m) => m !== dead && m !== self && !!ctx.getCard(m.cardId)?.imp);
    if (heir) { ctx.buff(heir, attack, health, self.uid); return; } // uid, not name — so the Heir's demon tendril streams to the paid Imp (2026-09-16)
    const bank = (self.impBank ??= { attack: 0, health: 0 });
    bank.attack += attack;
    bank.health += health;
  },

  /** ASHEN HEIR, the fallback half — when an Imp died with no Imp left to take its stats, the bank waits here
   *  and the next Imp to ARRIVE inherits it, emptying it. Deaths that happened while a living Imp was available
   *  never reach the bank at all (see `impInheritOnDeath`), so this only fires for a wiped-out Imp board. */
  /** REFLECTOR (combat half, owner ruling 2026-08-26): a Ruby played ON THIS mid-fight (Bloodbinder family)
   *  also lands on a random friendly. "(Once per turn)" reads as once per combat here — flagged on the
   *  instance, which a fresh fight resets by construction. */
  onRubyPlayedSpreadRandom: (ctx, self, params, payload) => {
    const p = payload as { rubyAttack?: number; rubyHealth?: number };
    const flagged = self as Minion & { reflectorSpread?: boolean };
    if (flagged.reflectorSpread) return;
    const a = num(p.rubyAttack, 0);
    const h = num(p.rubyHealth, 0);
    if (a <= 0 && h <= 0) return;
    const others = ctx.living(self.side).filter((m) => m !== self);
    if (others.length === 0) return;
    for (let r = 0; r < num(params.count, 1) * mul(self); r++) {
      const t = others[ctx.rng.int(others.length)]!;
      // Stamped as a Ruby bounce self → t for the UI's `ruby-bounce` ribbon (presentation only; the stat call
      // is otherwise untouched — it deliberately stays a plain buff, not `applyRubyStats`).
      ctx.buff(t, a, h, self.name, undefined, { from: self.uid, kind: 'ruby' });
    }
    flagged.reflectorSpread = true;
  },

  // ── CASCADES, Dwarves + Kobolds (owner roster 2026-11-29) ──
  /** GEM GAMBLER's Shout re-fired in a fight: one die on the combat rng, that many Rubies (Gilded: twice as many)
   *  through the combat hand channel every "get N Rubies" Shout uses (minted for real at settle). */
  battlecryRollRubies: (ctx, self, params) => {
    const roll = 1 + ctx.rng.int(Math.max(1, num(params.sides, 6)));
    ctx.mintRubies(roll * mul(self), self.side, self.uid);
  },
  /** GEM BASTION, combat half: a Ruby cast on it while its Ward is down gives the Ward back. One body for both phases. */
  rubyPlayedRegainWard: (ctx, self) => {
    if (self.dead || self.health <= 0) return;
    ARENA_EFFECTS.rubyPlayedRegainWard(combatArena(ctx, self));
  },
  /** HOT HANDS's passive marker. Rubies are cast from hand in the Shop only, so there is nothing to do in a fight. */
  handRubyCastAllTribe: () => {},

  /** FURLBOGGEN (rune-only token, owner design 2026-11-23), combat half: `playRubyOn` tells the Ruby's target, with how many
   *  Rubies the cast was. One body for both phases: `ARENA_EFFECTS.onRubyPlayedRubyEachType`. */
  onRubyPlayedRubyEachType: (ctx, self, params, payload) => {
    if (self.dead || self.health <= 0) return;
    ARENA_EFFECTS.onRubyPlayedRubyEachType(combatArena(ctx, self), { ...params, rubies: (payload as { rubies?: number }).rubies });
  },

  impInheritOnSummon: (ctx, self, _params, payload) => {
    const born = (payload as MinionPayload).minion;
    if (!born || born === self || born.side !== self.side || self.dead) return;
    if (!ctx.getCard(born.cardId)?.imp) return;
    const bank = self.impBank;
    if (!bank || (bank.attack <= 0 && bank.health <= 0)) return;
    self.impBank = { attack: 0, health: 0 };
    ctx.buff(born, bank.attack, bank.health, self.uid); // uid, not name (2026-09-16)
  },

  /**
   * RUNESNOUT ARCHIVIST (Beast, T6 6/9) — "Remember the first Shop spell you cast each turn. Echo: cast every
   * remembered spell on random friendly Beasts."
   *
   * The journal is run-level (`rememberedSpellsFor`, snapshot-captured so a served Archivist replays its own),
   * and this is `deathrattleCastLastSpell` widened from one spell to the whole list: each remembered spell is
   * cast in the order it was learned, each picking its own random friendly Beast.
   */
  echoCastRememberedSpells: (ctx, self, _params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const ids = ctx.rememberedSpellsFor?.(self.side) ?? [];
    if (ids.length === 0) return;
    const beastPool = (): Minion[] => otherFriends(ctx, self, (m) => // never itself (R-TARGET-03)
      m.tribe === 'beast' || m.tribe2 === 'beast' || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe));
    for (const id of ids) {
      const def = ctx.getCard(id);
      if (!def?.spell || !combatCastable(def)) continue;
      // Same fizzle gate as Sporebat: an aimed spell with no living Beast left isn't a cast at all, so the
      // watchers must not see one. Checked per spell, since earlier casts in this loop can kill the pool.
      if (def.target && beastPool().length === 0) continue;
      castInCombat(ctx, self, () => {
        const beasts = beastPool();
        const targets = def.target ? (beasts.length > 0 ? [pickAutoTarget(ctx.rng, beasts)!] : []) : undefined;
        if (def.target && (!targets || targets.length === 0)) return;
        if (resolveCombatSpellCast(ctx, self, def, targets)) {
          ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${def.name}`, spellId: def.id });
        }
      });
    }
  },

  /**
   * MOSSMEMORY COLOSSUS (Beast, T6 5/10) — "Echo: resummon the first 3 other Beasts that died this combat."
   * Earliest-first off the sim's death-ordered Beast graveyard; the printed bodies come back (the Rise
   * precedent), never the grown corpses. Golden brings back six.
   */
  echoResummonDeadBeasts: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const count = (typeof params.count === 'number' ? params.count : 3) * (self.golden ? 2 : 1);
    ctx.resummonDeadBeasts?.(self.side, count, self.uid);
  },

  deathrattleCastLastSpell: (ctx, self, _params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const id = ctx.lastSpellCastFor?.(self.side);
    const def = id ? ctx.getCard(id) : undefined;
    if (!def?.spell || !combatCastable(def)) return;
    // An aimed spell with no living Beast to aim at fizzles BEFORE the cast counts — same reason as the
    // castability gate: a cast that resolves onto nothing is not a cast the watchers should see.
    const beastPool = (): Minion[] => otherFriends(ctx, self, (m) => // never itself (R-TARGET-03)
      m.tribe === 'beast' || m.tribe2 === 'beast' || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe));
    if (def.target && beastPool().length === 0) return;
    castInCombat(ctx, self, () => {
      const beasts = beastPool();
      const targets = def.target ? (beasts.length > 0 ? [pickAutoTarget(ctx.rng, beasts)!] : []) : undefined;
      if (def.target && (!targets || targets.length === 0)) return; // the last Beast died mid-repetition
      if (resolveCombatSpellCast(ctx, self, def, targets)) {
        ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${def.name}`, spellId: def.id });
      }
    });
  },

  /**
   * BADGINGTON (owner rework 2026-08-07) — Rally: cast a RANDOM targeted spell on another friendly Beast,
   * then get a copy of that spell. The pool is the targeted spells the combat resolver can actually execute
   * (`COMBAT_TARGETED_SPELL_DOS`) drawn from the run's pinned set — never a spell that would fizzle. It can't
   * target itself (owner ruling). Golden = two casts (castInCombat), each granting its copy.
   */
  rallyCastRandomTargetedSpell: (ctx, self, _params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const beasts = ctx.living(self.side).filter((m) => m !== self &&
      (m.tribe === 'beast' || m.tribe2 === 'beast' || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)));
    if (beasts.length === 0) return;
    const pool = ctx.poolCards(self.side).filter((c) =>
      c.spell && !c.token && !!c.target && c.effects.some((e) => e.on === 'cast' && COMBAT_TARGETED_SPELL_DOS.has(e.do)));
    if (pool.length === 0) return;
    castInCombat(ctx, self, () => {
      const spell = ctx.rng.pick(pool);
      const target = pickAutoTarget(ctx.rng, beasts)!; // R-TARGET-07
      if (resolveCombatSpellCast(ctx, self, spell, [target])) {
        ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${spell.name}`, spellId: spell.id });
        ctx.grantToHand(spell.id, self.side, self.uid); // …and a copy of THAT spell
      }
    });
  },

  /**
   * SCAVVERS (owner rework 2026-08-07) — Echo: trigger an adjacent Rally. Picks a seeded-random adjacent
   * minion that HAS a Rally and fires it through the shared free-rally primitive, so the tally and quest
   * halves ride along. Golden triggers twice (both neighbours when both qualify — the second pick excludes
   * the first, so a gilded Scavvers between two Rally bodies fires each once).
   */
  deathrattleTriggerAdjacentRally: (ctx, self, _params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    // DEPTH CAP (same shape as the Orbit cap): Echohorn's Rally fires the leftmost ECHO, which can be this
    // very Scavvers — whose Echo fires a RALLY, which can be that very Echohorn. Without a cap the pair
    // recurse forever (found by the bot fleet, as a stack overflow). Two rounds keeps the toy; try/finally
    // keeps the counter clean across sims.
    if (scavversChainDepth >= SCAVVERS_CHAIN_MAX) return;
    scavversChainDepth++;
    try {
    const board = ctx.living(self.side);
    const i = board.indexOf(self);
    const hasRally = (m: Minion | undefined): m is Minion =>
      !!m && !m.dead && m.keywords.includes('RL') && m.effects.some((e) => e.on === 'onAttack');
    let pool = [board[i - 1], board[i + 1]].filter(hasRally);
    for (let n = 0; n < mul(self) && pool.length > 0; n++) {
      const pick = pool.length === 1 ? pool[0]! : ctx.rng.pick(pool);
      ctx.triggerRally?.(pick);
      pool = pool.filter((m) => m !== pick);
    }
    } finally { scavversChainDepth--; }
  },

  /**
   * MENAGERIE MAMMOTH (owner rework 2026-08-07) — Avenge (N): cast a RANDOM spell from your hand, through
   * the combat resolver. Kept, not consumed, like Quil's cast; a targeted spell picks a random friendly; a
   * hand with no combat-castable spell is a clean no-op (the pick pool is pre-filtered, so it never counts
   * a fizzling cast). Golden casts twice per proc (castInCombat).
   */
  avengeCastRandomHandSpell: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const every = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % every !== 0) return;
    const pool = (ctx.handSpellsFor?.(self.side) ?? [])
      .map((id) => ctx.getCard(id))
      .filter((d): d is CardDef => !!d?.spell && combatCastable(d));
    if (pool.length === 0) return;
    castInCombat(ctx, self, () => {
      const def = ctx.rng.pick(pool);
      const friends = otherFriends(ctx, self); // never itself (R-TARGET-03)
      const targets = def.target ? (friends.length > 0 ? [pickAutoTarget(ctx.rng, friends)!] : []) : undefined;
      if (def.target && (!targets || targets.length === 0)) return;
      if (resolveCombatSpellCast(ctx, self, def, targets)) {
        ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${def.name}`, spellId: def.id });
      }
    });
  },

  /** Set 2 — Vault Curator: Avenge (X) copies the LEFT-MOST spell in your hand into your hand again (golden 2).
   *  Reads the hand snapshot taken at combat start (`ctx.leftmostHandSpellFor`), so it copies what you actually
   *  held going in; an empty or spell-less hand is a clean no-op — no random grant. */
  avengeCopyLeftmostHandSpell: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const every = Math.max(1, num(params.count, 4));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % every !== 0) return;
    const id = ctx.leftmostHandSpellFor(self.side);
    if (!id) return;
    for (let i = 0; i < mul(self); i++) ctx.grantToHand(id, self.side, self.uid);
    // RUNE OF THE FLOODED VAULT: the same proc ALSO CASTS that left-most spell, without consuming it — combat
    // never touches the hand, so "unconsumed" is the natural behaviour; the rune's work is the free cast.
    // Sporebat's conventions: castability gate, and a targeted spell picks a seeded-random living friendly.
    if (ctx.floodedVaultFor?.(self.side)) {
      const def = ctx.getCard(id);
      if (def?.spell && combatCastable(def)) {
        // Pulse the rune's badge. Emitted through `ctx.log` rather than through a new context hook: a
        // `questTrigger` IS a `CombatEvent`, so this needs no widening of the effect context — and it lands
        // on the same channel every other rune trigger uses, so the badge treats it identically.
        ctx.log({ type: 'questTrigger', flag: 'runeFloodedVault', side: self.side });
        castInCombat(ctx, self, () => {
          const pool = otherFriends(ctx, self); // never itself (R-TARGET-03)
          const targets = def.target ? (pool.length > 0 ? [pickAutoTarget(ctx.rng, pool)!] : []) : undefined;
          if (def.target && (!targets || targets.length === 0)) return;
          if (resolveCombatSpellCast(ctx, self, def, targets)) {
            // The RUNE is the caster (owner ruling 2026-09-24): `rune` lets the spell's effect stem from its node.
            ctx.log({ type: 'sc', source: self.uid, text: `${self.name} casts ${def.name}`, spellId: def.id, rune: 'rune_flooded_vault', side: self.side });
          }
        });
      }
    }
  },

  /** Set 2 — Ashen Broodlord: Avenge (X) improves your SPELLS by +atk/+hp (spell power), carried back to the
   *  run. Routes through `grantSpellPower` with `self.uid`, so it emits the `+A/+H Spell Power` narration the
   *  combat replay already rides — the flourish and the hand-spell cue both fire on the proc rather than at
   *  settle. Player-side only, enforced inside `grantSpellPower`. */
  avengeBuffSpellPower: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const every = Math.max(1, num(params.count, 4));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % every !== 0) return;
    ctx.grantSpellPower(num(params.attack, 1) * mul(self), num(params.health, 1) * mul(self), self.side, self.uid);
  },

  /** Avenge (X) — Professor Greg: after every `count` friendly deaths, get a random tavern-tier spell (golden
   *  grants two). Like Arcane Weaver's grant but the spell is RANDOM (via ctx.grantRandomSpell, resolved at
   *  settle where the tavern tier is known) rather than a fixed id. */
  avengeGrantRandomSpell: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    ctx.grantRandomSpell(mul(self), self.side, self.uid); // 1 random spell per proc (golden 2)
  },

  /** Avenge (X) — Steadfast Champion: after every `count` friendly deaths, summon a `cardId` minion
   *  (Spear Warden) that ATTACKS IMMEDIATELY, out of turn order (the Whelp attack-on-summon queue —
   *  it strikes once the current attack's death cascade settles). GOLDEN summons a GOLDEN copy (count
   *  stays 1) rather than two. The summon registers the card's real effects, so a summoned Spear
   *  Warden's own Echo keeps feeding the run-wide Spear Warden enchant ("the aura") as usual. */
  avengeSummonAttack: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    const card = ctx.getCard(str(params.cardId));
    if (!card) return;
    ctx.summon(self.side, card, self.uid, undefined, self.golden, true);
  },

  /** Dunkey (owner add 2026-08-12) — Avenge (X): summon a `cardId` minion (golden summons a GILDED one). Like
   *  `avengeSummonAttack`, but the summon does NOT strike immediately — it just joins the board. */
  avengeSummon: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 4));
    const seen = avengeCountFor(self, count);
    if (seen <= 0 || seen % x !== 0) return;
    const card = ctx.getCard(str(params.cardId));
    if (!card) return;
    ctx.summon(self.side, card, self.uid, undefined, self.golden, false);
  },

  /** GROBBUS (owner add 2026-08-14) — Avenge (X): every X friendly deaths, get a random `tribe` minion (golden
   *  gets two). Routes through `ctx.grantRandomMinion`, which picks from the run's BUYABLE pool (≤ tavern tier,
   *  active tribes) at settle and animates a real `toHand` — the same channel Sea Urchin's re-fired Discover
   *  uses, so it respects the hand cap and the pinned set. Player-only by that helper's own guard. */
  avengeGrantRandomTribeMinion: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3)); // the Avenge threshold
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    ctx.grantRandomMinion(num(params.grant, 1) * mul(self), str(params.tribe) || 'demon', self.side, undefined, self.uid);
  },

  /** Endless Overseer (owner rework 2026-08-12) — Avenge (X): every X friendly deaths, summon `summon` Imp(s)
   *  with Taunt and Ward (the shared `impscrap` token; keywords stamped at summon). Golden summons 2. */
  avengeSummonImps: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 4)); // the Avenge threshold
    const seen = avengeCountFor(self, count);
    if (seen <= 0 || seen % x !== 0) return;
    const imp = ctx.getCard('impscrap');
    if (!imp) return;
    for (let i = 0; i < num(params.summon, 1) * mul(self); i++) {
      ctx.summon(self.side, imp, self.uid, ['T', 'DS'], false, false);
    }
  },

  /** Right Hand Hank (owner add 2026-08-12) — Echo: give the right-most Shop minion +atk/+hp PERMANENTLY.
   *  A combat death feeds the recruit-phase shop-slot accumulator (`RunState.rightmostSlotBuff`, the same total
   *  Market Tormentor grows) through the `grantRightmostSlotBuff` carry-back — player-side only, since the enemy
   *  has no shop. Golden doubles. */
  deathrattleBuffRightmostSlot: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ctx.grantRightmostSlotBuff?.(num(params.attack, 6) * mul(self), num(params.health, 3) * mul(self), self.side, self.uid);
  },

  /** Deathrattle (Skullblade): permanently raise the run-wide spell power by +atk/+hp (golden doubles).
   *  Carried back via `CombatResult.playerSpellPower` (player-side only — `grantSpellPower` guards it),
   *  then applied to the run's spell bonus in settleCombat. Each Skullblade death stacks another +atk/+hp. */
  deathrattleBuffSpellPower: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ctx.grantSpellPower(num(params.attack, 1) * mul(self), num(params.health) * mul(self), self.side, self.uid);
  },

  /** Deathrattle (Eternal Knight): permanently buff a card type run-wide by +atk/+hp (golden doubles).
   *  Carried back via `CombatResult.playerCardBuffs` (player-side only), then applied run-wide in
   *  settleCombat (board / hand / future copies). Each death stacks; `cardId` defaults to self's.
   *  Also immediately buffs any surviving copies of that card on the board right now so the aura is
   *  real-time: 2× Eternal Knights alive → one dies → the survivor gains +3/+2 immediately. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleBuffCardTypeRunWide: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleBuffCardTypeRunWide(combatArena(ctx, self), params);
  },

  /** Deathrattle (Burial Imp): queue `count` Fodder (golden doubles) into your next tavern. Player-side
   *  carry-back via `CombatResult.playerFodderGrants` → pushed onto pendingTavern in settleCombat. */
  deathrattleAddFodder: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ctx.grantTavernFodder(num(params.count, 1) * mul(self), self.side);
  },

  /** Deathrattle (Burial Imp): permanently buff your Fodder +atk/+hp (golden ×2) — the living Fodder now + the
   *  run-wide Fodder buff (carried back), like Sword and Bored's on-kill but fired on death. */
  deathrattleBuffFodder: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const a = num(params.attack, 1) * mul(self);
    const h = num(params.health, 1) * mul(self);
    for (const m of ctx.living(self.side)) {
      if (ctx.getCard(m.cardId)?.keywords.includes('FD')) ctx.buff(m, a, h, self.uid);
    }
    ctx.grantFodderBuff(a, h, self.side);
  },

  /** Deathrattle (Chef Raag): give every living friendly minion +A/+H equal to your live Imp Aura this fight
   *  (golden doubles). Fires on death. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases (the +1/+1 floor lives there).
  deathrattleBuffAllByImpAura: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleBuffAllByImpAura(combatArena(ctx, self), params);
  },

  /** Rally (The Godfodder): on each of its own attacks, permanently buff your Fodder +atk/+hp (golden ×2) —
   *  the living Fodder now + the run-wide Fodder buff (carried back). */
  rallyBuffFodder: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // only on this minion's own attack
    const a = num(params.attack, 2) * mul(self);
    const h = num(params.health, 2) * mul(self);
    for (const m of ctx.living(self.side)) {
      if (ctx.getCard(m.cardId)?.keywords.includes('FD')) ctx.buff(m, a, h, self.uid);
    }
    ctx.grantFodderBuff(a, h, self.side);
  },

  /** Bloodbinder — Rally (on its own attack): give your Fodder half this minion's Attack, as Attack on odd turns
   *  and Health on even turns (`bloodbinderMode`, alternated each turn on the run board). Buffs living Fodder now
   *  + the run-wide Fodder buff (carried back). Floors the half; no-op below 2 Attack. */
  rallyBuffFodderHalf: (ctx, self, _params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // only on this minion's own attack
    const half = Math.floor(self.attack / 2);
    if (half <= 0) return;
    const hp = self.bloodbinderMode === 'hp';
    const a = hp ? 0 : half;
    const h = hp ? half : 0;
    for (const m of ctx.living(self.side)) {
      if (ctx.getCard(m.cardId)?.keywords.includes('FD')) ctx.buff(m, a, h, self.uid);
    }
    ctx.grantFodderBuff(a, h, self.side);
  },

  /** Pit Supplier — Avenge (N): every N friendly deaths this combat, add `fodder` Fodder to each of your next
   *  `shops` shops (golden doubles the per-shop count). `shops:1` (default) uses the single-shop carry-back;
   *  `shops>1` schedules Fodder across that many upcoming shops. */
  avengeAddFodder: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    const perShop = num(params.fodder, 1) * mul(self);
    const shops = Math.max(1, num(params.shops, 1));
    if (shops > 1) ctx.scheduleFodder(Array(shops).fill(perShop), self.side);
    else ctx.grantTavernFodder(perShop, self.side);
  },

  /** Spell Appraiser — Avenge (N): every N friendly deaths this combat, permanently raise run-wide spell power
   *  by +atk/+hp (so stat spells give that much more — "your Tavern spells have +Attack this run"). Golden
   *  doubles. Carried back via `CombatResult.playerSpellPower`, like the other spell-power sources. */
  avengeGrantSpellPower: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 4));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    ctx.grantSpellPower(num(params.attack, 1) * mul(self), num(params.health, 0) * mul(self), self.side, self.uid);
  },

  /** Deathrattle (Junkyard Titan): add a random Magnetic minion to your hand after combat. Sibling of
   *  Arcane Weaver's grant, but the card is chosen at random (via ctx.rng) from the Magnetic-keyword
   *  minion pool (tokens/spells excluded) rather than a fixed id. Each pick is independent, so a golden's
   *  two grants can differ. Emits the same `toHand` event so the replay flies it to the hand; golden → 2.
   *  (Today the pool is Cling Drone / Money Bot / Heckbinder.) */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleGrantMagnetic: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGrantMagnetic(combatArena(ctx, self), params);
  },

  /** Rally — when *this* minion attacks, buff friendly minions (+atk/+hp). With no extra params it buffs
   *  every other living friend; `tribe` restricts to that tribe (dual-types count) and `count` caps how many
   *  are hit (a random pick when there are more eligible) — Supporter: 2 friendly Dragons. */
  /** Set 2 — Packstrider (Rally): on its own attack, buff ITSELF by `attack`/`health` for every friendly
   *  `tribe` minion you control (including itself). Golden doubles the per-Beast rate. Scales with the board,
   *  so it rewards going wide. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyBuffSelfPerTribe: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyBuffSelfPerTribe(combatArena(ctx, self), params);
  },

  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyBuff: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyBuff(combatArena(ctx, self), params);
  },

  /** Rally (Chimerus): when THIS minion attacks, give up to 2 friendly Dragons +Health equal to its own Health.
   *  A random pick when more than 2 Dragons are eligible. Golden runs the whole hand-out TWICE (re-picks each
   *  round, so with ≥4 Dragons it can spread to more of them; with exactly 2 they get it twice). */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyGiveHealthToDragons: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGiveHealthToDragons(combatArena(ctx, self), params);
  },

  /** Rally (Perfect Core): when THIS minion attacks, add a random spell to your hand after combat (golden → 2). */
  /** Set 2 — Chorus Drake (Rally): raise the run's SHOP-SPELL power. Spell power is the channel that makes
   *  every future Shop spell bigger, and it carries back out of combat on its own — so "your Shop Spells gain
   *  +1 Health" needs no new plumbing, just the existing grant. Rubies don't read spell power, which is why
   *  the card says Shop Spells. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyGrantSpellPower: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGrantSpellPower(combatArena(ctx, self), params);
  },

  /** Set 2 — Embermouth Whelp: every Shout you trigger grows THIS body (× golden). Permanent-by-nature — it's
   *  a recruit-phase buff on the card itself, so it simply persists like any other stat gain. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  onBattlecryBuffSelf: (ctx, self, params, payload) => {
    if (self.dead || (payload as { side: Side }).side !== self.side) return;
    ARENA_EFFECTS.onBattlecryBuffSelf(combatArena(ctx, self), params);
  },

  /** Firebird (owner batch 2026-10-07): every friendly Shout fire in combat (real time, per fire — R-REALTIME-01)
   *  casts Dragonflame through `castNamedSpellInCombat`. A dead Firebird casts nothing; an enemy Shout is not yours. */
  onBattlecryCastNamedSpell: (ctx, self, params, payload) => {
    if (self.dead || (payload as { side: Side }).side !== self.side) return;
    ARENA_EFFECTS.onBattlecryCastNamedSpell(combatArena(ctx, self), params);
  },

  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyGrantSpell: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGrantSpell(combatArena(ctx, self), params);
  },

  /** Grave Body (Start of Combat / on-summon): copy your LEFTMOST living friendly Echo — graft its Deathrattle
   *  (onDeath) effects onto this minion, so they fire when it dies. Skips self; no-op if no friend has an Echo. */
  // ARENA-MIGRATED (SC family): one body in arena.ts; the dead guard stays with dispatch. A SHOP graft
  // rides `grantedEffects` and is permanent (the family's shop-permanence rule).
  copyLeftmostEcho: (ctx, self, params) => {
    if (self.dead || self.health <= 0) return;
    ARENA_EFFECTS.copyLeftmostEcho(combatArena(ctx, self), params);
  },

  /** Rally (Chorus Engine): when THIS minion attacks, buff your living Magnetic ("Attachment") minions +atk/+hp
   *  (welded attachments have merged away, so this hits unwelded ones on the board). Golden doubles. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyBuffAttachments: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyBuffAttachments(combatArena(ctx, self), params);
  },

  /** Slaughter (Chorus Engine): when THIS minion kills, add a random Magnetic ("Attachment") minion to your hand
   *  after combat (golden → 2). Attacker-guarded (fires on the kill even if it then dies). */
  onKillGrantMagnetic: (ctx, self, _params, payload) => {
    if ((payload as { attacker?: Minion }).attacker !== self) return;
    const ceiling = combatTierCeiling(ctx.tierFor(self.side)); // R-RANDOM-POOL-01
    const pool = ctx.poolCards(self.side).filter((c) => isLegalRandomMinion(c, ceiling) && c.keywords.includes('M'));
    if (pool.length === 0) return;
    for (let i = 0; i < mul(self); i++) ctx.grantToHand(ctx.rng.pick(pool).id, self.side, self.uid);
  },

  /** Start of Combat (Run Maw): Consume your weakest OTHER friendly minion (destroy it — no Deathrattle, no
   *  Avenge, like a sacrifice), then every friendly Demon gains 25% of its Attack + Health (floored). Golden
   *  buffs at 50%. */
  scConsumeWeakestBuffDemons: (ctx, self, params) => {
    const friends = ctx.living(self.side).filter((m) => m !== self);
    if (friends.length === 0) return;
    const weakest = friends.reduce((a, b) => (b.attack + b.health < a.attack + a.health ? b : a));
    const pct = num(params.pct, 25) * mul(self);
    const ga = Math.floor((weakest.attack * pct) / 100);
    const gh = Math.floor((weakest.health * pct) / 100);
    weakest.dead = true; // consumed — destroyed without firing its Deathrattle / Avenge
    weakest.health = 0;
    ctx.log({ type: 'death', target: weakest.uid, side: self.side });
    for (const m of ctx.living(self.side)) {
      if (m.tribe === 'demon' || m.tribe2 === 'demon' || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) ctx.buff(m, ga, gh, self.uid);
    }
  },

  /** Speed Demon — Start of Combat: give every OTHER friendly minion `pct`% of THIS minion's OWN stats
   *  (golden doubles the %, so 50% → 100%). Rounded down; a pure aura, nothing is consumed. */
  // ARENA-MIGRATED (SC family): one body in arena.ts serves both phases.
  scBuffAlliesPctSelf: (ctx, self, params) => {
    ARENA_EFFECTS.scBuffAlliesPctSelf(combatArena(ctx, self), params);
  },

  /** Set 2 — Start of Combat: "Play N Rubies on your [tribe] minions." Each eligible living friend gets `count`
   *  Ruby buffs; a Ruby = base 1/1 + this side's `rubyBonus`. PERMANENT via `permaGain` so the gift carries back
   *  to the run board (owner: Ruby buffs are always permanent, in shop or combat). `count` = Rubies per minion
   *  (× golden); optional `tribe` filters recipients (e.g. `'kobold'`; omit = all your minions). */
  scPlayRubies: (ctx, self, params) => {
    playRubies(ctx, self, num(params.count, 1) * mul(self), str(params.tribe));
  },

  /** Set 2 — Avenge (X): after every `count` friendly deaths in combat, play `rubies` Rubies on your [tribe]
   *  minions (Party Crasher). `count` = the Avenge threshold; `rubies` = Rubies per minion (× golden). The Rubies
   *  are TEMPORARY like every combat Ruby (owner ruling 2026-07-31) unless the card passes `permanent: true`
   *  (Party Crasher, owner 2026-10-13), which rides `playRubyOn`'s carry-back channel to the run board. */
  avengePlayRubies: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 2));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    const per = num(params.rubies, 1) * mul(self);
    // UNINVITED GUESTS (Set 2 Epic rune, owner 2026-11-23): "Party Crashers also cast their Rubies on your Beasts." The
    // recipients widen to the side's Kobolds AND Beasts, each living friend once (a Kobold Beast is not hit twice).
    if (self.cardId === PARTY_CRASHER_ID && ctx.uninvitedGuestsFor?.(self.side)) {
      if (per <= 0) return;
      const own = str(params.tribe) || 'kobold';
      const is = (m: Minion, t: string): boolean => bodyIsTribe(m, t, ctx.getCard(m.cardId)); // R-ALL-TYPES-EVERYWHERE-01
      const hit = ctx.living(self.side).filter((m) => is(m, own) || is(m, 'beast'));
      // The rune's pulse, before its Rubies, only when it really widened the cast (a Beast the card alone would miss).
      if (hit.some((m) => !is(m, own))) ctx.log({ type: 'questTrigger', flag: 'runeUninvitedGuests', side: self.side });
      for (const m of hit) playRubyOn(ctx, self, m, per, params.permanent === true);
      return;
    }
    playRubies(ctx, self, per, str(params.tribe), params.permanent === true);
  },

  /** Set 2 — Rally (Tunnelcharger Rikk): when THIS minion attacks, get `count` Rubies (× golden). Minted into
   *  hand after combat with the run's live rubyBonus. Fires on its own attack (Flurry → per hit). */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyGetRubies: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGetRubies(combatArena(ctx, self), params);
  },
  /** Ancient of War × Tradesman's graft (2026-10-02) — Rally: gain N Gold next turn (the bonus-Gold carry-back). The
   *  player's fire also logs a `questTrigger` (`ancientRallyGold`), which the replay's live text and settle count. */
  rallyGoldNextTurn: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGoldNextTurn(combatArena(ctx, self), params);
    ctx.log({ type: 'questTrigger', flag: 'ancientRallyGold', side: self.side });
  },
  /** Rune of Aggressive Golems' graft (2026-09-25) — Rally: the minion to the right gains this minion's Attack. */
  rallyGiveAttackToRight: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGiveAttackToRight(combatArena(ctx, self), params);
  },

  /** Set 2 — Crownvein Vanguard (half 1): Rally — when THIS attacks, buff your Rubies +atk/+hp (× golden),
   *  carried back to `rubyBonus`. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyRubyStatGain: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyRubyStatGain(combatArena(ctx, self), params);
  },

  /** Set 2 — Crownvein Vanguard (half 2): Rally — when THIS attacks, play `rubies` Rubies each on the first
   *  `targets` living friends of `tribe` (permanent carry-back). Golden drops the tribe filter (any friend) and
   *  doubles the target count. */
  rallyPlayRubiesTargets: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    const tribe = self.golden ? '' : str(params.tribe);
    const targets = num(params.targets, 2) * mul(self);
    const per = num(params.rubies, 1);
    const pool = ctx.living(self.side).filter((m) => !tribe || bodyIsTribe(m, tribe, ctx.getCard(m.cardId))); // R-ALL-TYPES-EVERYWHERE-01
    for (let i = 0; i < targets && i < pool.length; i++) playRubyOn(ctx, self, pool[i]!, per);
  },

  /** Set 2 — Mineral Master (owner 2026-07-28): when YOU trigger a Rally — any friendly Rally, not just its own
   *  swing — play `rubies` Rubies on your `tribe` minions.
   *
   *  `on: 'onAttack'` is broadcast to every friendly minion's effects, so the gate is the ATTACKER's RL keyword:
   *  without it this would pay out on every ally swing, which is an ally-attack watcher (Crypt Drake), not a
   *  Rally watcher. Same distinction the sim draws when it computes `rallyExtra`. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onRallyPlayRubiesTribe: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion.side !== self.side) return; // any ally's attack
    ARENA_EFFECTS.onRallyPlayRubiesTribe(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Paragon (owner 2026-07-28) — the all-type minion. Whenever you trigger a Rally, give **a minion of every
   *  type** +atk/+hp, permanently.
   *
   *  The owner's two worked examples pin the shape exactly:
   *    • 2 Dragons + 1 Beast + Paragon → one Dragon, the Beast, and Paragon.
   *    • 3 Dragons + Paragon          → one Dragon and Paragon.
   *  So it is NOT "one per active tribe in the run" (that would pay Paragon repeatedly for the tribes nothing
   *  else represents) and NOT "everyone". It is: one random member of each tribe actually REPRESENTED on your
   *  board by a real tribe member, plus every all-type body — which is Paragon itself, since an all-type minion
   *  IS a minion of every type. `universalTribe` cards are excluded from the per-tribe pick so they can't
   *  crowd out the real member, then added unconditionally.
   *
   *  Permanent via `permaGain`, the Flowing Monk channel, so the gifts ride `playerPermaBuffs` home. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onRallyBuffOnePerTribe: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion.side !== self.side) return; // any ally's attack
    ARENA_EFFECTS.onRallyBuffOnePerTribe(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Set 2 — Avenge (X) (Veinbreaker): after every `count` friendly deaths, buff your Rubies +atk/+hp (× golden)
   *  — raises the run's Ruby strength (carried back at settle, grows held + future Rubies). */
  avengeRubyStatGain: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    ctx.gainRubyBonus(num(params.attack, 1) * mul(self), num(params.health, 1) * mul(self), self.side, self.uid);
  },

  /** Set 2 — Gemline Martyr (half 1): Avenge (X) — get `rubies` Rubies (carried back to hand). */
  avengeGetRubies: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 2));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    ctx.grantRubies(num(params.rubies, 1) * mul(self), self.side, self.uid);
  },

  /** Set 2 — Gemline Martyr (half 2): Avenge (X) — play `rubies` Rubies on your LEFT-MOST living minion
   *  (permanent carry-back). */
  avengePlayRubiesLeftmost: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 2));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    const target = ctx.living(self.side)[0]; // left-most living friend
    if (target) playRubyOn(ctx, self, target, num(params.rubies, 1) * mul(self));
  },

  /** Set 2 — Gemheart Carver (Echo): on death, summon `tokenId` with stats equal to the Rubies on THIS minion
   *  (its `Ruby` buff; golden doubles those stats). No Rubies on it → no summon. */
  // ── ARENA-MIGRATED (Step 3, Ruby family): one body in arena.ts serves both phases.
  deathrattleSummonRubyStats: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleSummonRubyStats(combatArena(ctx, self), params);
  },

  /** Set 3 — Kurse: Avenge (`count`) — Carver's Golem on the avenge window. Every time the side's tally (read
   *  through `avengeCountFor`, so a risen body restarts) hits a multiple of `count`, run the SAME arena body
   *  Carver's Echo runs: a 1/1 `tokenId` plus this minion's Rubies (shop Ruby buff + mid-combat `rubyGain`),
   *  golden = ONE Golem at double stats (Carver's convention, owner ruling 2026-08-04). Lands beside Kurse via
   *  `ctx.summon` — a full board emits `summonOverflow` like any other summon. */
  avengeSummonRubyStats: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    ARENA_EFFECTS.deathrattleSummonRubyStats(combatArena(ctx, self), params);
  },

  /** Set 2 — Deepdelve Paragon. A MARKER, not a trigger: it is never dispatched.
   *
   *  The card does exactly one thing (owner spec 2026-07-25): Rubies APPLIED DURING COMBAT are worth double
   *  (triple Gilded). It does not touch Rubies already on the board, and it has no Start-of-Combat step — an
   *  earlier version topped up existing Ruby buffs, which was wrong on both counts.
   *
   *  The work happens in `playRubyOn`, which multiplies as each Ruby lands; `rubyMultiplierFor` finds the
   *  Paragon by scanning for this effect id. Declaring it here keeps the card data-driven — the alternative
   *  was hardcoding a card id inside core. */
  rubyStatMultiplier: () => {},
  /** Spear Warden's passive marker — never dispatched; `noteCardDeath` (simulate.ts) reads it at the death site. */
  cardDeathScaler: () => {},
  dealtDamageAleMeter: () => {}, // Han Gover: a passive marker — the damage site (`noteDamageDealt`) does the work
  dealtDamageGetRandomSpell: () => {}, // Tauntbreaker (2026-10-03): the same meter, a random-Shop-Spell body — `noteDamageDealt` pays it
  dealtDamageSummonToken: () => {}, // Impossible Todd (2026-10-10): the same meter, a summon-an-Imp body - `noteDamageDealt` pays it
  dealtDamageGetRandomRuby: () => {}, // Kobe (2026-09-24): the same meter, a random-Ruby body — `noteDamageDealt` pays it
  dealtDamageGrantRandomTribe: () => {}, // Maestro Lux (2026-09-24): the same meter, a random-Celestial body — `noteDamageDealt` pays it
  rubyCastGainSelfImproving: () => {}, // Rosey (2026-10-22): a passive marker - `playRubyOn` scans living friendlies for it, inside the Ruby it reacts to
  dealtDamageGoldNextTurn: () => {}, // Goldvein (2026-09-19): the same meter, a Gold-next-turn body — `noteDamageDealt` pays it

  /** Set 2 — Alchemist Brisbane (Echo half): on death, buff your Rubies +atk/+hp (× golden), carried back. */
  // ── ARENA-MIGRATED (Step 3, Ruby family): one body in arena.ts serves both phases.
  deathrattleRubyStatGain: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleRubyStatGain(combatArena(ctx, self), params);
  },

  /** Set 2 — Resonance Idol, the COMBAT half: a Ruby played on this bounces the same stats to BOTH adjacent
   *  minions (golden: twice each). Mirrors the recruit factory of the same name, so the card reads the same in
   *  the shop and mid-fight — it previously existed only in recruit, which is why a combat Ruby (Geode Guardian's
   *  Echo, Frenzied Excavator, Candle Conduit) never bounced (owner report 2026-07-25).
   *
   *  Bounces via `applyRubyStats`, NOT `playRubyOn`, so the bounced Ruby does not itself count as "a Ruby played
   *  on" the neighbour — two adjacent Idols would otherwise bounce forever. Same reasoning as the recruit half. */
  // ARENA-MIGRATED (Step 3, Ruby family). This unification FIXED drift: the 2026-07-27 random-N rework had
  // only ever landed in the shop half, so combat still bounced to neighbours while the shop went random.
  rubyPlayedBounce: (ctx, self, params, payload) => {
    const { rubyAttack, rubyHealth, rubyKeyword, rubyPermanent } = payload as { rubyAttack?: number; rubyHealth?: number; rubyKeyword?: string; rubyPermanent?: boolean };
    ARENA_EFFECTS.rubyPlayedBounce(combatArena(ctx, self), { ...params, rubyAttack, rubyHealth, rubyKeyword, rubyPermanent });
  },

  /** Set 2 — Geode Guardian (Echo): on death, play `rubies` Rubies on EACH adjacent minion (permanent carry-back). */
  deathrattlePlayRubiesAdjacent: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const per = num(params.rubies, 1) * mul(self);
    for (const adj of livingNeighbours(ctx, self)) playRubyOn(ctx, self, adj, per);
  },

  /** Set 2 — Kobebes (Echo): on death, play `count` Rubies on EACH friendly minion of `tribe`. Guarded
   *  against the board-wide onDeath broadcast (fires only on this body's death); golden doubles the count. */
  deathrattlePlayRubiesTribe: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    playRubies(ctx, self, num(params.count, 3) * mul(self), str(params.tribe));
  },

  /** Set 2 — Frenzied Excavator: Start of Combat, play `rubies` Rubies on your [tribe] minions for every
   *  `every` cards bought this turn (× golden). Reads the run's per-turn buy count threaded into combat. */
  scPlayRubiesPerBuy: (ctx, self, params) => {
    const every = Math.max(1, num(params.every, 4));
    const steps = Math.floor(ctx.cardsBoughtThisTurnFor(self.side) / every);
    playRubies(ctx, self, steps * num(params.rubies, 1) * mul(self), str(params.tribe));
  },

  /** Herald of the Apocalypse — Rally: each time THIS minion attacks, add a copy of itself to your hand after
   *  combat (golden 2 per attack). Player-only (grantToHand no-ops for a served enemy); fires per hit (Flurry ×2). */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyGrantSelfCopy: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGrantSelfCopy(combatArena(ctx, self), params);
  },
  /** Roarcollector (owner 2026-12-10): Rally, get a Help Wanted (golden 2). One body in arena.ts. */
  rallyGrantNamedCard: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGrantNamedCard(combatArena(ctx, self), params);
  },

  /** Mechanical Jouster — Rally: when THIS minion attacks, add a random Magnetic Mech to your hand after
   *  combat (golden 2 per attack). Mirrors Junkyard Titan's grant pool, filtered to Mech magnetics; fires on
   *  this minion's own attack (Windfury → per hit). */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyGrantMagnetic: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyGrantMagnetic(combatArena(ctx, self), params);
  },

  /** Rally — Badgington: when THIS minion attacks, get a random tavern-tier spell (golden 2 per attack).
   *  Fires on its own attack (Flurry → per hit); the spell is picked at settle via ctx.grantRandomSpell. */
  rallyGrantRandomSpell: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // only on this minion's own attack
    ctx.grantRandomSpell(num(params.count, 1) * mul(self), self.side, self.uid);
  },

  /** Set 3 Celestials — Neptus (Rally): get a copy of the FIRST Shop spell you cast this turn, on EVERY attack
   *  (owner rework 2026-09-18 dropped "once per combat" from the sentence, and the per-instance latch with it —
   *  a Flurry's second hit or a Rallying Offensive re-fire pays again). Nothing cast this turn → nothing to copy.
   *  Golden: 2 copies. The grant rides `ctx.grantToHand`, so the card really flies into hand mid-fight (and a
   *  served enemy's copy no-ops, as every hand grant does). */
  rallyGrantFirstSpellCopy: (ctx, self, _params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    const id = ctx.firstSpellThisTurnIdFor(self.side);
    if (!id) return;
    for (let i = 0; i < mul(self); i++) ctx.grantToHand(id, self.side, self.uid);
  },

  /** Raptor — when ANOTHER friendly minion of `tribe` attacks, buff it (+atk/+hp) before its hit lands
   *  (onAttack is broadcast pre-damage). Excludes self — a support body, not a self-ramp. Golden doubles. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onFriendlyAttackBuffTribe: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion === self || minion.side !== self.side) return;
    ARENA_EFFECTS.onFriendlyAttackBuffTribe(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Portsmith: the payload guard for `onFriendlyAttackPlayRubies`. Its own attack counts (it is a Kobold). */
  onFriendlyAttackPlayRubies: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion.side !== self.side) return;
    ARENA_EFFECTS.onFriendlyAttackPlayRubies(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Crypt Drake — every `every` ally attacks this combat (itself included), buff every living friend
   *  +step/+step, and every `improveEvery` attacks the grant improves by +step/+step PERMANENTLY for this
   *  copy (the accrual rides `summonBonus` — seeded from the run board, carried back at settle, live-text
   *  via the 'improve' event). Per-combat attack counter on `self.attackSeen`. Golden doubles both. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onAllyAttackBuffAll: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion.side !== self.side) return; // any ally's attack (self included)
    ARENA_EFFECTS.onAllyAttackBuffAll(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Taragosa — when any ally attacks, "cast Growth": buff every living friend +atk/+hp (golden casts it
   *  twice). Explosive on a wide board. Growth is a REAL spell, so each cast inherits the run's spell power
   *  (`ctx.spellPower`, passed in from the run loop) on top of the base — exactly like a shop-cast Growth. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onAllyAttackCastGrowth: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion.side !== self.side) return; // any ally's attack
    ARENA_EFFECTS.onAllyAttackCastGrowth(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Runebloom Matriarch / Runekeg (combat half — owner audit 2026-08-02): a spell cast MID-FIGHT
   *  (Fatecarver's Growth, Taragosa, Ashen Broodlord's Staff) buffs `count` random living `tribe` members,
   *  exactly like the shop half. This half was missing entirely, so combat casts silently skipped her.
   *  `excludeSelf` (Runekeg): "other Dwarves". Rune of the Matriarch doubles via `matriarchRepsFor`,
   *  mirroring the recruit engine's wrapper. Golden doubles the magnitude. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  onSpellCastBuffRandomTribe: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    ARENA_EFFECTS.onSpellCastBuffRandomTribe(combatArena(ctx, self), params);
  },

  /** Fatecarver, branch A (combat half — owner audit 2026-08-02): each spell cast mid-fight buffs one living
   *  minion of each type, deterministically in board order — the same walk as the recruit half, so seating
   *  steers who benefits in combat too. Gated on the Choose One pick like the Growth branch. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts. The Choose One gate stays with dispatch.
  onSpellCastBuffOnePerTribe: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    if (num(params.option, -1) >= 0 && self.chosenOption !== num(params.option, -1)) return;
    ARENA_EFFECTS.onSpellCastBuffOnePerTribe(combatArena(ctx, self), params);
  },

  /** Archmagus Guel (combat half) — when a friendly spell is cast mid-fight (Taragosa's Growth), give
   *  `count` other random friendly minions +atk/+hp, scaling +1/+1 per 4 spells cast so far (the running
   *  per-side tally rides in the `spellCast` payload; the triggering cast is already counted, matching the
   *  recruit half). Golden doubles. The grant is a normal combat buff (temporary) — the PERMANENT
   *  improvement comes from the cast being carried back to the run's `spellsCast` (see `ctx.castSpell`). */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases (Guel).
  spellCastBuffOthers: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    ARENA_EFFECTS.spellCastBuffOthers(combatArena(ctx, self), params);
  },


  /** Spirit Pup (combat half) — a spell cast in combat counts toward its transform, exactly like the shop
   *  (owner ruling 2026-07-12: "spells cast in combat count"). Ticks THIS instance's on-board `spellProgress`
   *  and emits the live `spellProgress` event so the "N to go" countdown updates on the card. The actual form
   *  swap happens at settle (the reducer transforms the run card once the carried-back tally reaches `at`) —
   *  no mid-combat identity change, matching that the recruit half only swaps in the shop. */
  spellCastTransform: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    void params;
    self.spellProgress = (self.spellProgress ?? 0) + 1;
    ctx.log({ type: 'spellProgress', target: self.uid, amount: self.spellProgress });
  },

  /** Runescale Drake (combat half) — a spell cast in combat counts toward its on-board tally exactly like the
   *  shop (owner ruling: "spells cast in combat count"). Ticks THIS instance's `spellProgress` and emits the
   *  live event so the countdown climbs; the permanent carry-back to the run card happens at settle. The
   *  Dragon buff itself fires once at Start of Combat (frozen at the seeded tally), so this only grows future
   *  combats' grant. Identical body to `spellCastTransform`, named for its own card so intent stays clear. */
  /** Set 2 — Groveweaver / Thunderous Sovereign, COMBAT half (owner ask 2026-07-31): a spell cast IN combat
   *  (Taragosa's Growth; never a combat Ruby, R-SPELLSTONE-01) advances the Improve PERMANENTLY. The
   *  accrual rides `summonBonus`, which `playerSummonBonus` already carries back to the run card, so the
   *  printed value climbs for good — exactly like a recruit-phase cast. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  onSpellCastImproveSummon: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    ARENA_EFFECTS.onSpellCastImproveSummon(combatArena(ctx, self), params);
  },

  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  spellCastImproveSelf: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    ARENA_EFFECTS.spellCastImproveSelf(combatArena(ctx, self), params);
  },


  /** Hunter — when THIS minion's Attack rises (onGainAttack), give every living friend +`health` Health.
   *  Health-only, so it never re-triggers onGainAttack (no loop). Golden doubles. */
  onGainAttackBuffAll: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // only when self gains Attack
    const h = num(params.health, 2) * mul(self);
    for (const m of ctx.living(self.side)) ctx.buff(m, 0, h, self.uid);
  },

  /** Hunter — when THIS gains Attack, give your minions +M/+M (M = base + its accrued `summonBonus`, ×golden),
   *  then improve the accrual by `base` for good (carried across combats via the per-uid summonBonus carry-back,
   *  like Kennelmaster). A scaling board-wide aura. Live grant via cardText's hunterText. */
  // ARENA-MIGRATED (Step 3): one body; the SHOP formula won the divergence (owner ruling 2026-08-04) —
  // combat's stepped x(1 + floor(fires/every)) is retired. The re-entrancy guard stays here.
  onGainAttackBuffImproving: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // only when self gains Attack
    if (huntGuard.has(self)) return;
    huntGuard.add(self);
    try {
      ARENA_EFFECTS.onGainAttackBuffImproving(combatArena(ctx, self), params);
    } finally {
      huntGuard.delete(self);
    }
  },


  /** Deathsayer's Rally — when *this* attacks, fire your leftmost living minion's Deathrattle *first*
   *  (before the hit lands; `onAttack` is emitted before damage). Logs a `rally` event (source =
   *  Deathsayer, target = that minion) so the UI pauses + shows whose Deathrattle goes off, then runs
   *  that minion's onDeath effects once — it stays alive (only true `deathrattle*` effects count, not
   *  friend-death watchers like Brood Matron). Any buffs/summons it produces resolve before the attack. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyProcDeathrattle: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyProcDeathrattle(combatArena(ctx, self), params);
  },

  /** Rot Weaver: each time another friend dies, buff a random living friend. */
  onFriendDeathBuffRandom: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion === self || minion.side !== self.side) return;
    const friends = otherFriends(ctx, self); // never itself (R-TARGET-03)
    if (friends.length === 0) return;
    ctx.buff(ctx.rng.pick(friends), num(params.attack) * mul(self), num(params.health) * mul(self), self.uid);
  },

  /** Flowing Monk: when a summon on this minion's side can't fit the full board (a `summonOverflow`),
   *  Engrave `count` random living friends +atk/+hp (golden doubles) — PERMANENT via `permaGain`, so the
   *  gifts carry back to the run board. The magnitude improves by another +atk/+hp for every `improveEvery`
   *  overflows this Monk has seen (its running tally rides in `summonBonus`, the generic per-instance
   *  accrual carried across combats — the recruit half shares it). */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases (Flowing Monk).
  overflowBuffRandom: (ctx, self, params, payload) => {
    if (self.dead || (payload as { side?: Side }).side !== self.side) return;
    ARENA_EFFECTS.overflowBuffRandom(combatArena(ctx, self), params);
  },


  /** Avenge (X): after every `count` friendly deaths in combat, buff self (+atk/+hp). */
  avengeBuff: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    ctx.buff(self, num(params.attack, 1) * mul(self), num(params.health, 1) * mul(self), self.uid);
  },

  /** Avenge (X) — Kennelmaster: after every `count` friendly deaths, permanently improve this
   *  minion's summon buff by +1/+1 (its `summonBonus`, carried back to the run board afterwards).
   *  Affects every Beast it summons for the rest of the fight, and every future fight. Logs an
   *  `improve` event so the UI can pulse it. */
  avengeImproveSummon: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    const avengeInc = ctx.improveRepsFor(self.side); // Rune of Mastery: the Improve applies twice
    self.summonBonus += avengeInc;
    ctx.log({ type: 'improve', target: self.uid, amount: avengeInc });
  },

  /** Avenge (Soulsman): every X friendly deaths, permanently raise your max Gold by 1 (golden +2).
   *  Player-side carry-back via `CombatResult.playerMaxGoldGain` → applied to maxEmbers in settleCombat.
   *  Logs a `maxGold` event (player only — enemies have no economy, so it'd be a phantom proc) so the UI
   *  can pulse Soulsman + float the gain when it triggers. */
  avengeMaxGold: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 4));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    const gain = mul(self);
    ctx.grantMaxGold(gain, self.side);
    ctx.log({ type: 'maxGold', target: self.uid, side: self.side, amount: gain });
  },

  /** Avenge (Bone Taxer): every `count` friendly deaths, grant `amount` one-time Gold into your next shop
   *  (golden doubles). Player-side carry-back via `CombatResult.playerBonusGold`. */
  avengeBonusGold: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 4));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    ctx.grantBonusGold(num(params.amount, 2) * mul(self), self.side, self.uid);
  },

  /** Deathrattle (Bone Taxer): permanently raise your max Gold by `amount` (golden doubles). Player-side
   *  carry-back via `CombatResult.playerMaxGoldGain` → applied to maxEmbers in settleCombat. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts. The own-death guard (Bone Taxer once paid on EVERY
  // friendly death) stays in the wrapper, where dispatch concerns live.
  deathrattleMaxGold: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleMaxGold(combatArena(ctx, self), params);
  },

  /** Avenge (X) — Stuntdrake: after every `count` friendly deaths, hand `targets` other living friends a
   *  copy of THIS minion's current Attack (+atk only). A golden's bigger Attack flows through automatically;
   *  the threshold + target count are unchanged. Recipients are a random pick when more than `targets` live. */
  avengeGiveAttack: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    const amount = self.attack;
    if (amount <= 0) return;
    const targets = num(params.targets, 2);
    // Golden procs twice — each proc independently picks `targets` random friends (can overlap).
    for (let t = 0; t < mul(self); t++) {
      const pickable = ctx.living(self.side).filter((m) => m !== self);
      for (let i = 0; i < targets && pickable.length > 0; i++) {
        const m = ctx.rng.pick(pickable);
        pickable.splice(pickable.indexOf(m), 1);
        ctx.buff(m, amount, 0, self.uid);
      }
    }
  },

  /** Deathrattle (Ghastweaver): fill the board with random cards from `pool`. */
  deathrattleFillTribe: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const pool = Array.isArray(params.pool) ? (params.pool as string[]) : [];
    if (pool.length === 0) return;
    let guard = 0;
    while (ctx.living(self.side).length < 7 && guard++ < 7) {
      ctx.summon(self.side, ctx.getCard(ctx.rng.pick(pool)), self.uid);
    }
  },

  /**
   * Runebloom Matriarch — Start of Combat: your Shop Spells cast `extra` additional times for the rest of the
   * fight. Golden doubles the extra. Every combat cast routes through `castInCombat`, so this reaches all of
   * them at once (Growth, Lantern, the Rally/Slaughter casters, the random stat spells) rather than a list
   * someone has to remember to extend.
   *
   * Start of Combat, not an aura, so the grant is LOCKED IN: killing the Matriarch mid-fight does not retract
   * casts already promised, which is the same contract every other Start-of-Combat mode installs. It also
   * keeps the count a plain number rather than a per-cast board scan.
   */
  // ARENA-MIGRATED (SC family): one body (incl. the Rune of the Matriarch +1, via `matriarchReps`); the
  // grant is a combat-cast channel, so the shop verb no-ops rather than double-arming the fight to come.
  scGrantSpellCastExtra: (ctx, self, params) => {
    ARENA_EFFECTS.scGrantSpellCastExtra(combatArena(ctx, self), params);
  },

  // --- Mechs (Divine Shield walls + shield-break payoffs) ---

  /** Start of Combat: give every friendly minion of `tribe` a Divine Shield (a reusable shield-wall
   *  primitive — currently unused after Omega Bulwark's removal, kept for a future Mech wall card). */
  scGrantShieldTribe: (ctx, self, params) => {
    const tribe = (str(params.tribe) || 'mech') as Tribe;
    const friends = ctx.living(self.side).filter((m) => m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe));
    if (friends.length === 0) return;
    ctx.log({ type: 'sc', source: self.uid, text: str(params.text) || `${self.name} raises the shieldwall` });
    for (const m of friends) grantShield(ctx, m);
  },

  /** Twilight Sentinel (Celestial) — Start of Combat: THIS minion gains a keyword. The align-gated halves
   *  live in the card data, so a Dawn seat takes Flurry, a Dusk seat Ward, and an Eclipsed one takes both.
   *  Arms the live flags the way every other in-combat keyword grant does, and logs so the pill appears. */
  // ARENA-MIGRATED (SC family): one body; `grantKeywordTo` arms the live flags + logs the pill, as before.
  scGainKeyword: (ctx, self, params) => {
    ARENA_EFFECTS.scGainKeyword(combatArena(ctx, self), params);
  },

  /** Gravewarden — Start of Combat: give a friendly (optionally `tribe`) minion, other than self, Rise. Golden
   *  grants it to two. Mirrors the Deathrattle grant but fires at combat start; skips minions that already
   *  have — or have already spent — Rise. */
  // ARENA-MIGRATED (SC family): one body in arena.ts serves both phases.
  scGrantReborn: (ctx, self, params) => {
    ARENA_EFFECTS.scGrantReborn(combatArena(ctx, self), params);
  },

  /** Selfless Sentinel — Deathrattle: give a random other friend a Divine Shield (golden: TWO friends). */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleGrantShield: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGrantShield(combatArena(ctx, self), params);
  },

  /** Shield Capacitor — when a friendly Shield breaks, give another friend a Shield. */
  onShieldBreakGrantShield: (ctx, self, _params, payload) => {
    const { minion, side } = payload as MinionPayload;
    if (self.dead || side !== self.side) return;
    const pool = ctx.living(self.side).filter((m) => m !== self && m !== minion && !m.divineShield);
    if (pool.length === 0) return;
    grantShield(ctx, ctx.rng.pick(pool));
  },

  /** Arclight Reactor — when a friendly Mech's Shield breaks, deal `amount` to a random enemy. */
  onShieldBreakDamage: (ctx, self, params, payload) => {
    const { minion, side } = payload as MinionPayload;
    if (self.dead || side !== self.side || (minion.tribe !== 'mech' && minion.tribe2 !== 'mech' && !(!!minion.universalTribe || !!ctx.getCard(minion.cardId)?.universalTribe))) return;
    const foe: Side = self.side === 'player' ? 'enemy' : 'player';
    const targets = ctx.living(foe);
    if (targets.length === 0) return;
    ctx.damage(ctx.rng.pick(targets), num(params.amount, 3) * mul(self));
  },

  /** Foamguard (set 3 Dwarf, owner 2026-10-21) — "The first time this loses Ward each combat, gain +10/+10 and Ward."
   *  `onLoseDivineShield` is the real break (a hit popped the Ward); only THIS body's own break counts. Once per
   *  body through `wardRegainFired` on the instance; a Rise / Rebirth return clears it in `killOrReborn`, so each
   *  returned body can fire it once more (owner 2026-10-21, R-DWARF-1021-02), and a fresh Minion per fight re-arms it. The stats are a combat gain (R-BUFF-PERM); gilded
   *  doubles them. The Ward comes back through `grantShield`, so the replay shows a `shieldUp` beat after the buff. */
  onLoseWardOnceBuffSelfRegain: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self || self.wardRegainFired) return;
    self.wardRegainFired = true;
    ctx.buff(self, num(params.attack, 10) * mul(self), num(params.health, 10) * mul(self), self.uid);
    grantShield(ctx, self);
  },

  /** Junkyard Titan — when any friendly Shield breaks, give your minions +atk/+hp. */
  onShieldBreakBuffAll: (ctx, self, params, payload) => {
    const { side } = payload as MinionPayload;
    if (self.dead || side !== self.side) return;
    const attack = num(params.attack, 1) * mul(self);
    const health = num(params.health, 1) * mul(self);
    for (const m of ctx.living(self.side)) ctx.buff(m, attack, health, self.uid);
  },

  // --- Demons (combat-resolved: the Sovereign destroys) ---

  /** Abyssal Sovereign — Start of Combat: destroy the enemy with the highest Attack. */
  scDestroyHighestAttack: (ctx, self, params) => {
    const foe: Side = self.side === 'player' ? 'enemy' : 'player';
    const targets = ctx.living(foe);
    if (targets.length === 0) return;
    const victim = targets.reduce((a, b) => (b.attack > a.attack ? b : a));
    ctx.log({ type: 'sc', source: self.uid, text: str(params.text) || `${self.name} drags down the mightiest`, cast: true });
    ctx.damage(victim, victim.health, false, true); // destroy: ignores Divine Shield
  },

  /** Arena Heckler — Start of Combat: give the enemy's RIGHTMOST minion Taunt (golden: the two rightmost), so
   *  your side must chew through it first. No-op vs an empty enemy board; skips a minion that already Taunts. */
  // ARENA-MIGRATED (SC family): one body (the OPPOSITE-index pick, owner change 2026-07-21, lives there);
  // enemy-facing, so the shop half no-ops by membership before it can taunt a friendly.
  scGrantEnemyTaunt: (ctx, self, params) => {
    ARENA_EFFECTS.scGrantEnemyTaunt(combatArena(ctx, self), params);
  },

  /** Mirrorhide Rhino — Start of Combat: summon a copy of THIS minion's current body (stats + granted
   *  keywords). Golden summons two. Combat-summoned copies don't re-fire Start of Combat, so it never chains. */
  /** Celestial — Daybreak Acolyte: Start of Combat, THIS minion gains stats. Written as two align-gated
   *  halves on the card (Dawn +attack / Dusk +health); an Eclipsed body runs both. × golden. */
  // ARENA-MIGRATED (SC family): one body in arena.ts serves both phases.
  scBuffSelf: (ctx, self, params) => {
    ARENA_EFFECTS.scBuffSelf(combatArena(ctx, self), params);
  },

  /** Celestial — Equinox Duelist (Dawn Rally): buff every friendly CELESTIAL (flagged card, not a tribe).
   *  Includes self — the Duelist is a Celestial too. × golden. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyBuffCelestials: (ctx, self, params) => {
    ARENA_EFFECTS.rallyBuffCelestials(combatArena(ctx, self), params);
  },

  /** Celestial — Equinox Duelist (Dusk Echo): the Echo twin of `rallyBuffCelestials` — the dying Duelist
   *  buffs the OTHER Celestials it leaves behind. × golden. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleBuffCelestials: (ctx, self, params) => {
    ARENA_EFFECTS.deathrattleBuffCelestials(combatArena(ctx, self), params);
  },

  // ARENA-MIGRATED (SC family): one body in arena.ts (the current-body copy incl. live flags rides the
  // summonToken snapshot; a shop copy expresses Ward/Rise through its copied keywords instead).
  scSummonCopy: (ctx, self, params) => {
    ARENA_EFFECTS.scSummonCopy(combatArena(ctx, self), params);
  },

  /** Runescale Drake — Start of Combat: give your `tribe` +atk/+hp, improved by `perSpell` for each spell you
   *  cast this turn (frozen at combat start via `ctx.spellsThisTurn`). Golden doubles the whole grant. A one-time
   *  buff to the living tribe (not a persisting aura). */
  scTribeBuffPerSpell: (ctx, self, params) => {
    const tribe = (str(params.tribe) || 'dragon') as Tribe;
    const per = num(params.perSpell, 1);
    const spells = ctx.spellsThisTurnFor(self.side); // per-side: enemy Runescale uses the OPPONENT's spells this turn
    const a = (num(params.attack, 2) + per * spells) * mul(self);
    const h = (num(params.health, 2) + per * spells) * mul(self);
    if (a <= 0 && h <= 0) return;
    ctx.log({ type: 'sc', source: self.uid, text: str(params.text) || `${self.name} channels the runes` });
    for (const m of ctx.living(self.side)) {
      if (m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) ctx.buff(m, a, h, self.uid);
    }
  },

  /** Runescale Drake — Start of Combat: give your `tribe` (Dragons) +M/+M where M = base + the spells cast
   *  while THIS instance has been on the board (`self.spellProgress`, seeded from the run card; non-retroactive,
   *  NOT this-turn-only). Golden doubles the grant. A one-time buff to the living tribe, not a persisting aura. */
  scTribeBuffPerProgress: (ctx, self, params) => {
    const tribe = (str(params.tribe) || 'dragon') as Tribe;
    const prog = self.spellProgress ?? 0;
    const a = (num(params.attack, 1) + prog) * mul(self);
    const h = (num(params.health, 1) + prog) * mul(self);
    if (a <= 0 && h <= 0) return;
    ctx.log({ type: 'sc', source: self.uid, text: str(params.text) || `${self.name} channels the runes` });
    for (const m of ctx.living(self.side)) {
      if (m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) ctx.buff(m, a, h, self.uid);
    }
  },

  /** Runescale Drake (reworked 2026-07-21) — Start of Combat: give your `tribe` (Dragons) a PER-SPELL rate for
   *  every spell cast THIS TURN (`ctx.spellsThisTurnFor`, per-side). The per-spell rate is `attack`/`health`
   *  base, improved by `step` for every `every` spells cast while THIS instance has been on the board
   *  (`self.spellProgress`, ticked by `spellCastImproveSelf`). Grant = rate × spells-this-turn. Golden doubles
   *  the whole grant. No spells this turn → no grant (the multiplier is 0). */
  // ARENA-MIGRATED (SC family): one body in arena.ts serves both phases (spellsThisTurn is per-side there).
  scTribeBuffPerSpellImproving: (ctx, self, params) => {
    ARENA_EFFECTS.scTribeBuffPerSpellImproving(combatArena(ctx, self), params);
  },

  /** Pack Leader — Start of Combat: buff your `tribe` (Beasts) +atk/+hp, improved by `perPlayed` for each of
   *  that tribe you PLAYED this recruit turn (`ctx.beastsPlayedThisTurn`, threaded from the run). Golden
   *  doubles the whole grant. Sibling of scTribeBuffPerSpell, keyed on the play counter instead of spells. */
  scTribeBuffPerPlayed: (ctx, self, params) => {
    const tribe = (str(params.tribe) || 'beast') as Tribe;
    const per = num(params.perPlayed, 1);
    const played = ctx.beastsPlayedFor(self.side); // per-side: enemy Pack Leader uses the OPPONENT's Beasts played
    const a = (num(params.attack, 1) + per * played) * mul(self);
    const h = (num(params.health, 2) + per * played) * mul(self);
    if (a <= 0 && h <= 0) return;
    ctx.log({ type: 'sc', source: self.uid, text: str(params.text) || `${self.name} rallies the pack` });
    for (const m of ctx.living(self.side)) {
      if (m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) ctx.buff(m, a, h, self.uid);
    }
  },

  /** Pack Leader — Start of Combat: buff your `tribe` (Beasts) by +M/+M where M = base + its permanently
   *  accrued bonus, then improve that accrual by `step` for good. The accrual rides `summonBonus` (carried
   *  back like Kennelmaster's), so the grant climbs every combat. Golden doubles the applied grant. */
  /**
   * BUCKY (owner 2026-08-07) — Start of Combat: give your `tribe` +A/+H FOR EVERY Dwarven Ale cast last shop
   * turn. Zero Ales is a clean no-op rather than a 0/0 sweep, so the log stays quiet on a turn you didn't brew.
   */
  // ARENA-MIGRATED (SC family): one body in arena.ts; the dead guard stays with dispatch.
  scTribeBuffPerAle: (ctx, self, params) => {
    if (self.dead) return;
    ARENA_EFFECTS.scTribeBuffPerAle(combatArena(ctx, self), params);
  },

  /** DRUNKEN OAF (owner add 2026-08-14) — Start of Combat: give A `tribe` minion +atk/+hp, and repeat that grant
   *  once more for every Ale cast this turn. So the reps are `1 + ales`, not `ales` — the base grant lands on a
   *  dry turn too, which is what "Give a Dwarf +2/+2. Repeat for…" prints.
   *
   *  Each rep re-rolls its target (owner ruling 2026-08-14), so a long brew sprays the line rather than spiking
   *  one body — the pick is a fresh `ctx.rng` draw per rep off the seeded combat RNG, and self is eligible.
   *  `alesLastTurnFor` is the shop phase that JUST ENDED, i.e. "this turn" from the player's chair (the same
   *  read Bucky uses; its name is historical). Golden doubles the per-rep grant, not the rep count. */
  // ARENA-MIGRATED (SC family): one body in arena.ts; the dead guard stays with dispatch.
  scBuffRandomTribePerAle: (ctx, self, params) => {
    if (self.dead) return;
    ARENA_EFFECTS.scBuffRandomTribePerAle(combatArena(ctx, self), params);
  },

  // ARENA-MIGRATED (SC family): one body; `summonBonus` is the same permanent per-instance channel in both
  // phases, so an End-of-Turn fire improves the grant exactly once, like a combat fire.
  scTribeBuffImproving: (ctx, self, params) => {
    ARENA_EFFECTS.scTribeBuffImproving(combatArena(ctx, self), params);
  },

  // ─── New content batch factories ────────────────────────────────────────────

  /** Trickster — Deathrattle: give a random friendly minion this minion's current maxHealth.
   *  Golden picks a target twice (independently). */
  // ── ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleGiveHealth: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGiveHealth(combatArena(ctx, self), params);
  },

  /** Abhorrent Horror — Start of Combat: gain +Attack/+Health equal to all Fodder consumed this turn (read from
   *  the CombatContext, per SIDE — the player's live run state or a served enemy's captured tally). Golden
   *  doubles everything. An enemy Horror now gains the ENEMY's consumed stats (0 if its board ate none). */
  // ARENA-MIGRATED (SC family): one body; `fodderConsumed` reads each phase's own tally of the same turn.
  scGainFodderStats: (ctx, self, params) => {
    ARENA_EFFECTS.scGainFodderStats(combatArena(ctx, self), params);
  },

  /** Thundering Abomination (Engraved) — when a friendly minion is summoned in combat, buff self
   *  +atk/+hp. The Engraved keyword carries the gains back to the run board after combat. */
  onSummonSelfBuff: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    ctx.buff(self, num(params.attack, 3) * mul(self), num(params.health, 3) * mul(self), self.uid);
  },

  /** Thundering Abomination — when a summon on this side OVERFLOWS (board already full), buff all
   *  living friendly minions of `tribe` by +atk/+hp. With `engrave`, the grant is PERMANENT (recorded as
   *  `permaGain` on each recipient so it carries back to the run board, like Flowing Monk's gift). */
  onSummonOverflowBuffTribe: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    const tribe = str(params.tribe) as Tribe | '';
    const a = num(params.attack, 2) * mul(self);
    const h = num(params.health, 2) * mul(self);
    const engrave = params.engrave === true;
    for (const m of ctx.living(self.side)) {
      if (tribe && m.tribe !== tribe && m.tribe2 !== tribe && !(!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) continue;
      if (engrave) ctx.buffForGood(m, a, h, self.uid); // carried back under this card's own name (R-PERMA-LABEL-01)
      else ctx.buff(m, a, h, self.uid);
    }
  },

  /** Sergeant — Deathrattle: give all living friendly minions +Health equal to `params.health` × golden,
   *  plus any `hpGrantBonus` accumulated by the Sergeant gaining Attack during this combat. */
  // ── ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleBuffAllHealth: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleBuffAllHealth(combatArena(ctx, self), params);
  },

  /** Sergeant — when THIS minion's Attack rises in combat (onGainAttack), improve the Deathrattle's
   *  HP grant by +`improve` (golden +`improve`×2). Stored in `self.hpGrantBonus`; also emits a
   *  `hpGrant` event so the UI can show the live HP grant total in the combat card text. */
  onGainAttackImproveHpGrant: (ctx, self, params, payload) => {
    if (self.dead || (payload as MinionPayload).minion !== self) return;
    self.hpGrantBonus = (self.hpGrantBonus ?? 0) + num(params.improve, 2) * mul(self) * ctx.improveRepsFor(self.side); // ×2 under Mastery
    ctx.log({ type: 'hpGrant', target: self.uid, amount: self.hpGrantBonus });
  },

  /** Forsaken Weaver (combat half) — when a spell is cast on this side (e.g. Taragosa's Growth), give all
   *  living friendly Undead (+ universalTribe minions) +`attack` Attack this fight AND carry the bonus back
   *  permanently (like Karthus / its own recruit half) — `grantUndeadBuyAtk` stacks it into `undeadBuyAtk`
   *  and applies it to the run-board Undead at settle, so an in-combat cast procs it permanently. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  spellCastBuffUndeadAttack: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side };
    if (self.dead || side !== self.side) return;
    ARENA_EFFECTS.spellCastBuffUndeadAttack(combatArena(ctx, self), params);
  },

  /** Pillager — Deathrattle: add a specific card (e.g. Gold Pouch) to the player's hand after combat.
   *  Golden grants `count`×2 copies. Carried back via CombatResult.playerHandGrants. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleGrantCardToHand: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    if (params.ancientMidasEcho) ctx.ancientProc?.(self.side); // MIDAS × DEATH's grafted Echo fires (R-FX-ANCIENT-PROC-01)
    ARENA_EFFECTS.deathrattleGrantCardToHand(combatArena(ctx, self), params);
  },

  /** Target Dummy — each time it takes damage (once per hit, regardless of amount), gain +`attack` Attack,
   *  PERMANENTLY: the gain is recorded as `permaGain` so the wall keeps the Attack across the run (the dummy
   *  isn't Engraved, so record it directly like Flowing Monk). Golden gains double per hit. */
  onDamagedGainAttack: (ctx, self, params, payload) => {
    if (self.dead || (payload as MinionPayload).minion !== self) return;
    const a = num(params.attack, 1) * mul(self);
    if (a <= 0) return;
    ctx.buffForGood(self, a, 0, self.uid); // booked home under its giver's own name (R-PERMA-LABEL-01)
  },

  /** Set 3 — Yeti (owner handoff 2026-09-19): the FIRST time THIS minion takes damage each combat, deal the SAME
   *  amount to `count` DISTINCT random living enemies (fewer when fewer stand; one enemy → just that one). Each
   *  hit goes through `ctx.damage`, the normal path — a Ward pops, Immune shrugs it, on-damaged watchers wake,
   *  a kill resolves at once with the standing Echo-before-Rise order, and Yeti is the credited source. The latch
   *  is `reflectFired` on the instance (like Gryphon's cap); a Risen / Reborn Yeti re-arms (R-RETURN-RESET-01). Fires even
   *  on the hit that kills it (the guard is `dead`, not Health — the body is still resolving). Golden doubles
   *  nothing: the owner's text has no gilded rider. Reads `payload.amount` (added to `onDamaged` for it). */
  onDamagedReflectRandomEnemies: (ctx, self, params, payload) => {
    const { minion, amount } = payload as MinionPayload & { amount?: number };
    if (self.dead || minion !== self || self.reflectFired) return;
    const dmg = amount ?? 0;
    if (dmg <= 0) return;
    self.reflectFired = true;
    const foe: Side = self.side === 'player' ? 'enemy' : 'player';
    const pool = ctx.living(foe);
    if (pool.length === 0) return;
    const targets: Minion[] = [];
    // `goldenCount` (Shelly Shields, Season 1): a Gilded body throws to that many instead. Absent on Yeti (no gilded rider).
    const count = self.golden && params.goldenCount !== undefined ? num(params.goldenCount, 2) : num(params.count, 2);
    for (let i = 0; i < count && pool.length > 0; i++) targets.push(pool.splice(ctx.rng.int(pool.length), 1)[0]!);
    ctx.log({ type: 'sc', source: self.uid, text: `${self.name} throws the hit back`, cast: true });
    for (const t of targets) ctx.damage(t, dmg, false, false, self);
  },

  /** Set 2 — Faultline Scrapper: when THIS minion takes damage, give your Rubies +atk/+hp (× golden) — raises
   *  the run's Ruby strength (carried back at settle). */
  damagedGainRubyBonus: (ctx, self, params, payload) => {
    if (self.dead || (payload as MinionPayload).minion !== self) return;
    ctx.gainRubyBonus(num(params.attack, 1) * mul(self), num(params.health, 0) * mul(self), self.side, self.uid);
  },

  /** Set 2 — Candleback Bulwark: when THIS minion takes damage, get `count` Rubies (× golden), capped `cap`
   *  times per fight (a fresh combat Minion each fight, so `rubyRecvTick` resets between combats). */
  damagedGetRubies: (ctx, self, params, payload) => {
    if (self.dead || (payload as MinionPayload).minion !== self) return;
    const cap = Math.max(1, num(params.cap, 2));
    if ((self.rubyRecvTick ?? 0) >= cap) return;
    self.rubyRecvTick = (self.rubyRecvTick ?? 0) + 1;
    ctx.grantRubies(num(params.count, 1) * mul(self), self.side, self.uid);
  },

  /** Commander Impala — when this kills an enemy, give your Fodder + Imps +atk/+hp PERMANENTLY (golden ×2).
   *  Buffs the living Fodder/Imps now and raises BOTH run-wide buffs (carried back), exactly like Bane's
   *  combat half. The onKill payload carries the killer as `attacker`. */
  onKillBuffFodderImps: (ctx, self, params, payload) => {
    const { attacker } = payload as { attacker?: Minion };
    // No `self.dead` bail: a Slaughter fires even when the killer dies in the same clash (owner ruling
    // 2026-07-17) — the buff still lands on the LIVING friends it empowers.
    if (self !== attacker) return;
    const a = num(params.attack, 2) * mul(self);
    const h = num(params.health, 2) * mul(self);
    for (const m of ctx.living(self.side)) {
      const def = ctx.getCard(m.cardId);
      if (def?.keywords.includes('FD') || def?.imp) ctx.buff(m, a, h, self.uid);
    }
    ctx.grantImpBuff(a, h, self.side);
    ctx.grantFodderBuff(a, h, self.side);
  },

  /** Slaughter — Badgington: when this kills an enemy minion, get a random tavern-tier spell (golden 2 per
   *  kill). The onKill payload carries the killer as `attacker`, so only the minion that scored the kill fires;
   *  the spell is picked at settle via ctx.grantRandomSpell. Fires on the kill even if this minion then dies. */
  onKillGrantRandomSpell: (ctx, self, params, payload) => {
    if ((payload as { attacker?: Minion }).attacker !== self) return;
    ctx.grantRandomSpell(num(params.count, 1) * mul(self), self.side, self.uid);
  },

  /** Slaughter — Sword and Bored: when this kills an enemy minion, buff your Fodder +atk/+hp PERMANENTLY
   *  (golden ×2). Buffs the living Fodder now + raises the run-wide Fodder buff (carried back) — Fodder only,
   *  no Imps (unlike Commander Impala). Fires on the kill even if this fragile body then dies. */
  onKillBuffFodder: (ctx, self, params, payload) => {
    if ((payload as { attacker?: Minion }).attacker !== self) return;
    // A golden gives a flat override (`goldenAttack`/`goldenHealth`) when set — Sword and Bored's golden is +1/+1,
    // NOT the ×2 (+2/+0) a plain double would give; otherwise golden doubles the base.
    const a = self.golden && params.goldenAttack !== undefined ? num(params.goldenAttack) : num(params.attack, 1) * mul(self);
    const h = self.golden && params.goldenHealth !== undefined ? num(params.goldenHealth) : num(params.health, 1) * mul(self);
    for (const m of ctx.living(self.side)) {
      if (ctx.getCard(m.cardId)?.keywords.includes('FD')) ctx.buff(m, a, h, self.uid);
    }
    ctx.grantFodderBuff(a, h, self.side);
  },

  /** Karthus — when this kills an enemy, give your Undead +`attack` permanently (golden ×2) AND improve
   *  the grant by +`attack` for every later Slaughter — permanent for THIS copy (the accrual rides
   *  `summonBonus`: seeded from the run board, carried back at settle, live-text via the 'improve' event).
   *  Buffs all living friendly Undead immediately, then carries back via `grantUndeadBuyAtk` so
   *  existing run-board Undead and future buys also benefit. */
  onKillBuffUndeadAttack: (ctx, self, params, payload) => {
    const { attacker } = payload as { attacker: Minion; victim: Minion };
    // No `self.dead` bail: a Slaughter fires even when the killer dies in the same clash (owner ruling
    // 2026-07-17) — the +Attack still lands on the LIVING Undead it empowers.
    if (self !== attacker) return;
    const step = num(params.attack, 3) * mul(self);
    const amount = step + self.summonBonus; // base + the accrued permanent improvement
    for (const m of ctx.living(self.side)) {
      if (m.tribe !== 'undead' && m.tribe2 !== 'undead' && !(!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) continue;
      ctx.buff(m, amount, 0, self.uid);
    }
    ctx.grantUndeadBuyAtk(amount, self.side);
    const slayInc = step * ctx.improveRepsFor(self.side); // Rune of Mastery: the Improve applies twice
    self.summonBonus += slayInc; // "and improve this" — the next Slaughter grants more (carried back)
    ctx.log({ type: 'improve', target: self.uid, amount: slayInc }); // → live combat text climbs
  },

  /** Tauntbreaker — on-attack: strip the listed keywords (Taunt / Rise) off the enemy it hits, so the target
   *  loses Taunt (stops forcing targeting) and Rise (won't return after it dies). Fires per swing before the
   *  damage exchange resolves, so removing Rise means a lethal hit this same swing keeps it dead. Flurry hits
   *  two enemies → each is disarmed in turn. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onAttackStripKeywords: (ctx, self, params, payload) => {
    const { minion, target } = payload as { minion: Minion; target?: Minion };
    if (minion !== self || self.dead || !target || target.dead) return;
    ARENA_EFFECTS.onAttackStripKeywords(combatArena(ctx, self), { ...params, target });
  },

  /** Thundeer (Tier 7) — whenever a friendly minion of `tribe` ATTACKS, this gains +N/+N, where N starts at
   *  `attack` and IMPROVES by `step` after every proc (the accrual rides `summonBonus`, the standard
   *  per-instance improve channel, so a triple sums the two highest accruals). Thundeer carries `'EG'`
   *  (Engraved), which is what makes the gain permanent across the run — this factory only does the growth.
   *  Golden doubles both the grant and the improve step. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onAllyTribeAttackBuffSelf: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion.side !== self.side) return; // any ally's attack
    ARENA_EFFECTS.onAllyTribeAttackBuffSelf(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Anubis (Tier 7) — Deathrattle: grant Rise to EVERY other living friendly minion that doesn't already
   *  have it. `deathrattleGrantReborn` picks ONE candidate per rep; this is the board-wide version. */
  // ARENA-BORN (Echo family): this had NO combat half at all — a combat-fired trigger now grants via the
  // settle-time hand channel, with the replay's toHand flight.
  deathrattleGainRandomMinion: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGainRandomMinion(combatArena(ctx, self), params);
  },

  // ARENA-MIGRATED (Echo family): one body; the shop half now EXISTS (it was combat-only).
  deathrattleGrantRebornAll: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGrantRebornAll(combatArena(ctx, self), params);
  },


  /** Anubis (Tier 7) — Deathrattle: cast Lantern of Souls (your `tribe` get +Attack everywhere, permanently).
   *  The Deathrattle mirror of Watcher's `rallyCastTribeAttack`: same spell-power folding, same permanent
   *  grant channel, same "counts as a real spell cast". Golden casts it twice. */
  // ARENA-MIGRATED (Echo family): one body; the shop half is ARENA-BORN (it really casts the spell).
  deathrattleCastTribeAttack: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleCastTribeAttack(combatArena(ctx, self), params);
  },


  // ── DUOS-ONLY CARDS (owner design 2026-10-30, R-DUOS-CARDS-01): the combat halves of the team primitives (an Echo,
  // a combat Shout re-fire, a combat cast). One arena body each; the combat adapter carries both halves to settle. ──
  teamGainMaxGold: (ctx, self, params, payload) => {
    const m = (payload as Partial<MinionPayload> | undefined)?.minion;
    if (m && m !== self) return;
    ARENA_EFFECTS.teamGainMaxGold(combatArena(ctx, self), params);
  },
  teamUpgradeDiscount: (ctx, self, params, payload) => {
    const m = (payload as Partial<MinionPayload> | undefined)?.minion;
    if (m && m !== self) return;
    ARENA_EFFECTS.teamUpgradeDiscount(combatArena(ctx, self), params);
  },
  giftTeammate: (ctx, self, params, payload) => {
    // Own trigger only (Toot Toot's Rally, Antsy's Echo): another body's swing or death is not this one's.
    const minion = (payload as Partial<MinionPayload> | undefined)?.minion;
    if (minion && minion !== self) return;
    ARENA_EFFECTS.giftTeammate(combatArena(ctx, self), params);
  },
  giftTeammateGold: (ctx, self, params, payload) => {
    const m = (payload as Partial<MinionPayload> | undefined)?.minion;
    if (m && m !== self) return;
    ARENA_EFFECTS.giftTeammateGold(combatArena(ctx, self), params);
  },
  giftTeammateTripleReward: (ctx, self, params, payload) => {
    const m = (payload as Partial<MinionPayload> | undefined)?.minion;
    if (m && m !== self) return;
    ARENA_EFFECTS.giftTeammateTripleReward(combatArena(ctx, self), params);
  },
  /** ALEUS (R-ALEUS-01), combat half: an Ale cast mid-fight on this side gives minions in the Shop the same permanent buff (carried back).
   *  Called by `spellResolved` (simulate.ts) with the cast Ale's id; the bare `spellCast` emit carries none and is ignored. */
  aleCastBuffShop: (ctx, self, params, payload) => {
    const { side, spellId } = (payload ?? {}) as { side?: Side; spellId?: string };
    if (self.dead || side !== self.side || !spellId || !ALE_IDS.includes(spellId)) return;
    ARENA_EFFECTS.rallyBuffShopPermanent(combatArena(ctx, self), params);
  },
  /** BRATWORST BUCK (Duos batch A), combat half: an Ale cast mid-fight on this side gives the teammate a copy. Called
   *  by `spellResolved` (simulate.ts) with the cast Ale's id; the bare `spellCast` emit carries none and is ignored.
   *  The combat budget is `perTurn` per body per FIGHT (the Shop's turn count is not carried into combat). */
  aleCastGiftTeammate: (ctx, self, params, payload) => {
    const { side, spellId } = (payload ?? {}) as { side?: Side; spellId?: string };
    if (self.dead || side !== self.side || !spellId || !ALE_IDS.includes(spellId)) return;
    const used = ALE_GIFTS_THIS_FIGHT.get(self) ?? 0;
    if (used >= num(params.perTurn, 2)) return;
    ALE_GIFTS_THIS_FIGHT.set(self, used + 1);
    ARENA_EFFECTS.giftTeammate(combatArena(ctx, self), { count: 1 }, spellId);
  },
  /** Matchmaker re-fired in COMBAT (R-DUOS-CARDS-05): no Discover and no pass mid-fight (the Discover-in-combat ruling,
   *  2026-08-04: a random pick), so the teammate gets a random minion of THEIR most common type, sent in real time (R-DUOS-RUNES-02) and landed by
   *  their run (`giftTeammate` with `mateTribe`). Gilded: two. */
  discoverMateTribePass: (ctx, self, _params, payload) => {
    const m = (payload as Partial<MinionPayload> | undefined)?.minion;
    if (m && m !== self) return;
    ARENA_EFFECTS.giftTeammate(combatArena(ctx, self), { mateTribe: true, count: 1 });
  },

  /** Buff every living friendly Imp (the 1/1 Imp token) +atk/+hp, AND raise the run-wide Imp buff so the
   *  gain is PERMANENT (future Imps inherit it). Shared by Imp King (Deathrattle) and Brood Matron (Avenge).
   *  Golden doubles the per-proc amount. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  deathrattleBuffImps: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleBuffImps(combatArena(ctx, self), params);
  },


  /** Brood Matron — Avenge (X): every X friendly deaths, summon `summon` `tokenId` Imp(s) (default none), THEN
   *  buff your Imps +atk/+hp (permanent, carried back) — summon first so the new Imp takes the buff too (owner
   *  rework 2026-11-20). Golden doubles both the summon count and the stat gain.
   *
   *  `max` (owner 2026-11-22, R-BROOD-01: "max of 3 summons per round") caps the Imps ONE BODY summons per combat
   *  (gilded: twice as many). Only the summon is capped: the buff below still pays on every Avenge. The count rides
   *  `bredCount`, the per-body combat counter, so it is fresh each fight and after a Rise / Rebirth return
   *  (`resetPerCombatLimits`, R-RETURN-RESET-01). It counts each Imp this Avenge summons, landed or lost to a full
   *  board (an overflowed summon is still a summon), which keeps it a pure function of the Avenge count: the combat
   *  card's "(N Imps left this combat)" reads the same arithmetic (`avengeSummonCapText`). 0 / absent = no cap. */
  avengeBuffImps: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const every = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % every !== 0) return;
    const token = str(params.tokenId) ? ctx.getCard(str(params.tokenId)) : undefined;
    if (token) {
      let n = num(params.summon, 0) * mul(self);
      const cap = num(params.max, 0) * mul(self);
      if (cap > 0) {
        n = Math.min(n, Math.max(0, cap - (self.bredCount ?? 0)));
        self.bredCount = (self.bredCount ?? 0) + n;
      }
      for (let i = 0; i < n; i++) ctx.summon(self.side, token, self.uid);
    }
    const a = num(params.attack, 3) * mul(self);
    const h = num(params.health, 2) * mul(self);
    for (const m of ctx.living(self.side)) if (ctx.getCard(m.cardId)?.imp) ctx.buff(m, a, h, self.uid);
    ctx.grantImpBuff(a, h, self.side); // permanent — carried back to RunState.impBuff
  },

  /** Ryme — Deathrattle: re-fire an adjacent minion's Battlecry in combat. Considers living neighbours that
   *  HAVE a Battlecry (random pick if both qualify); golden re-fires BOTH. Each trigger: (1) narrates via an
   *  `sc` event (so the replay shows Ryme proccing), (2) runs the Battlecry's combat-meaningful effect
   *  (economy battlecries no-op), and (3) emits `battlecryTriggered` so reactive cards (Karwind/Bane) proc —
   *  once per trigger. Drakko the Drummer doubles each trigger. Sylus / Deathsayer re-run this whole
   *  Deathrattle (they re-invoke by factory id), so their multiplication composes for free. */
  deathrattleReplayAdjacentBattlecry: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    let neighbors = livingNeighbours(ctx, self).filter(hasBattlecry);
    if (neighbors.length === 0) return;
    // Ryme (no param): triggers BOTH neighbours, golden each TWICE — consumes no RNG on the base card (a
    // seeded-replay-visible property, so its combat goldens were baked with it).
    // `one: true` (Dawnclaw from 2026-08-11 and again from 2026-11-06): triggers ONE adjacent (a seeded pick), and
    // GOLDEN widens that to BOTH neighbours once each — NOT the same neighbour twice. The `one` branch does consume an
    // RNG roll; the no-param path is untouched.
    const one = !!params.one;
    let repeats = drakkoRepeats(ctx, self.side); // Drakko doubles each trigger
    // Owner card notes 2026-11-29 (every set): Dawnclaw is on the no-param branch (both neighbours, Gilded twice each), so no
    // live card passes `one` today; the branch stays for recorded games.
    if (one) {
      if (!self.golden && neighbors.length > 1) neighbors = [ctx.rng.pick(neighbors)];
    } else {
      repeats *= self.golden ? 2 : 1;
    }
    for (const n of neighbors) {
      for (let r = 0; r < repeats; r++) fireShout(ctx, self, n, r); // one counted `shout` per fire — see `fireShout`
    }
  },

  /** Roomworks in combat (R-ROOMWORKS-02): the Shout resolves on the beat. No one aims mid-fight, so it picks a RANDOM
   *  other friendly minion with an End of Turn effect (R-TARGET-07), once, and a gilded body fires that minion twice.
   *  R-ROOMWORKS-01's guard holds here as in the Shop: no Roomworks fires inside a Roomworks or a Shrieker. */
  battlecryReplayTargetEndOfTurn: (ctx, self) => {
    if (COMBAT_SHOUT_EOT_CHAIN.shoutEot > 0 || COMBAT_SHOUT_EOT_CHAIN.eotShouts > 0) return;
    const target = pickAutoTarget(ctx.rng, otherFriends(ctx, self, (m) => m.effects.some((e) => e.on === 'endOfTurn')));
    if (!target) return;
    COMBAT_SHOUT_EOT_CHAIN.shoutEot += 1;
    try {
      for (let n = 0; n < mul(self); n++) replayCombatEndOfTurn(ctx, self, target);
    } finally {
      COMBAT_SHOUT_EOT_CHAIN.shoutEot -= 1;
    }
  },

  /** Set 2 — Thunderous Sovereign (Start of Combat): trigger your `tribe` minions' Shouts.
   *
   *  Mirrors Ryme's trigger convention exactly, and all three parts matter: `drakkoRepeats` so Drakko doubles
   *  each trigger in combat as it does in the shop, a counted `shout` event so the replay can show EACH fire,
   *  and the `battlecryTriggered` bus emit per fire so KARWIND and Bane proc — Karwind is a Dragon in this very tribe,
   *  so a missing emit would silently break the tribe's own headline combo.
   *  Every Shout resolves live through `replayCombatBattlecry` (R-REALTIME-03); only SHOP_ONLY_SHOUTS defer their Shop part. */
  scTriggerTribeShouts: (ctx, self, params) => {
    const tribe = str(params.tribe);
    const repeats = drakkoRepeats(ctx, self.side) * mul(self);
    for (const m of ctx.living(self.side)) {
      if (!hasBattlecry(m)) continue;
      if (tribe && !(m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe))) continue;
      for (let r = 0; r < repeats; r++) fireShout(ctx, self, m, r);
    }
  },

  /** Set 2 — Chorus Drake (Rally): trigger your LEFT-MOST `tribe` minion's Shout when this attacks.
   *  Left-most = board order, which is deterministic and consumes no RNG. Same trigger convention as
   *  `scTriggerTribeShouts` above.
   *
   *  The "other" exclusion was dropped with the text (owner 2026-07-25). In practice that's inert — the Drake
   *  has no Shout of its own, and the search already skips anything without one — but it matters if the Drake
   *  is ever GIVEN a Shout, and the code should say what the card says. No recursion risk either way:
   *  `replayCombatBattlecry` fires `onPlay` effects, and this is an `onAttack` one.
   *
   *  Note the search still skips Dragons with no Shout rather than stopping at the left-most Dragon and doing
   *  nothing — otherwise a Shout-less Dragon parked on the left would blank the card. */
  rallyTriggerLeftmostTribeShout: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    const tribe = str(params.tribe);
    const target = ctx.living(self.side).find(
      (m) => hasBattlecry(m)
        && (!tribe || m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)),
    );
    if (!target) return;
    const repeats = drakkoRepeats(ctx, self.side) * mul(self);
    for (let r = 0; r < repeats; r++) fireShout(ctx, self, target, r);
  },

  /** Karwind (combat half) — when a Battlecry is triggered on this side (Ryme re-firing an adjacent
   *  Battlecry), buff your minions of `tribe` +atk/+hp. Golden doubles. Mirrors the recruit factory. */
  onBattlecryBuffTribe: (ctx, self, params, payload) => {
    if (self.dead || (payload as { side: Side }).side !== self.side) return;
    const tribe = str(params.tribe);
    const a = num(params.attack, 1);
    const h = num(params.health, 1);
    // `doubleChance` (Karwind 2026-08-07, owner revision): a percent roll that DOUBLES THE BUFF — +3/+3
    // becomes +6/+6 — rather than firing the grant an extra time. Drawn off the combat RNG, so a replayed
    // fight crits on exactly the same triggers. `ctx.crit` announces it for the UI float.
    const chance = num(params.doubleChance, 0);
    const crit = chance > 0 && ctx.rng.int(100) < chance;
    if (crit) ctx.crit?.(self.uid, 2);
    const ca = a * (crit ? 2 : 1);
    const ch = h * (crit ? 2 : 1);
    // Golden "+2/+2 twice" = the buff applied twice (mul = 2), not one doubled grant — two visible buff pulses.
    for (let i = 0; i < mul(self); i++) {
      for (const m of ctx.living(self.side)) {
        if (tribe && tribe !== 'any' && m.tribe !== tribe && m.tribe2 !== tribe && !(!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) continue;
        ctx.buff(m, ca, ch, self.uid);
      }
    }
  },

  /** Bane (combat half) — on a triggered Battlecry, buff your living Fodder + Imps +atk/+hp, and raise BOTH
   *  the run-wide Imp buff AND the run-wide Fodder enchant (permanent — carried back) so future Fodder/Imps
   *  inherit it, exactly like the recruit-phase Bane. Golden doubles. */
  // ARENA-MIGRATED (Step 3): one body; the Bane's Existence widen now fires in combat too (owner ruling).
  onBattlecryBuffFodder: (ctx, self, params, payload) => {
    if (self.dead || (payload as { side: Side }).side !== self.side) return;
    ARENA_EFFECTS.onBattlecryBuffFodder(combatArena(ctx, self), params);
  },

  // ─── 2026-07-06 content batch: Beast "wherever they are" combat auras ──────────

  /** Thunderous (archive; Kennelmaster's until its 2026-11-14 rework) — Start of Combat: give your Beasts +N/+N (N = base + its Avenge-grown `summonBonus`) as a
   *  rest-of-combat aura. The current Beasts are buffed now; any Beast summoned LATER this fight inherits it too
   *  (`addTribeAura`, applied in summonMinion). Self is a Beast, so it's included. Golden falls out of the triple
   *  combine (checkTriples folds the doubled magnitude into `summonBonus`), so — like buffOnSummon — no `mul`. */
  // ARENA-MIGRATED (SC family): one body in arena.ts (per-stat Avenge accrual, golden-doubles-the-whole-grant
  // — see 2026-08-04's report there). The rest-of-combat aura half is a shop no-op by design (`addTribeAura`).
  scBeastAura: (ctx, self, params) => {
    ARENA_EFFECTS.scBeastAura(combatArena(ctx, self), params);
  },

  /** Solaris Fang — Rally: when this attacks, give your Beasts +atk/+hp as a rest-of-combat aura (current
   *  Beasts buffed now; Beasts summoned later inherit it). Attack-only for Solaris (+5/+0). Self is a Beast,
   *  so it snowballs its own Attack each swing. Golden doubles the grant. */
  rallyTribeAura: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // only on this minion's own attack
    const tribe = (str(params.tribe) || 'beast') as Tribe | 'any';
    const a = num(params.attack, 1) * mul(self);
    const h = num(params.health, 0) * mul(self);
    if (a === 0 && h === 0) return;
    ctx.addTribeAura(self.side, tribe, a, h, self.uid);
    for (const m of ctx.living(self.side)) {
      if (tribe === 'any' || m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)) ctx.buff(m, a, h, self.uid);
    }
  },

  /** Trophy Stalker — Rally: like `rallyTribeAura`, but the grant GROWS by `step` each of its own attacks. The
   *  accrued growth rides in `summonBonus` (the Kennelmaster per-instance field — snapshotted + carried back, so
   *  it keeps climbing across combats). Grant = (base + summonBonus) × golden; then bump summonBonus by `step`.
   *  Beasts on board buffed now + those summoned later inherit it (`addTribeAura`). */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyTribeAuraGrowing: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyTribeAuraGrowing(combatArena(ctx, self), params);
  },

  /** Bloodbinder — Rally (on its own attack): give another friendly Demon Attack equal to THIS minion's current
   *  Attack (a golden Bloodbinder has double Attack, so it hands out double). Random pick among the other Demons. */
  rallyGiveDemonAttack: (ctx, self, _params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // only on this minion's own attack
    const pool = ctx.living(self.side).filter((m) => m !== self && (m.tribe === 'demon' || m.tribe2 === 'demon' || (!!m.universalTribe || !!ctx.getCard(m.cardId)?.universalTribe)));
    if (pool.length === 0) return;
    ctx.buff(ctx.rng.pick(pool), self.attack, 0, self.uid);
  },

  /** Philippe — Rally: on its OWN attack, also deal its current Attack to a RANDOM living enemy (golden: +2
   *  more) — a random-target "cleave." Pure splash via ctx.damage, so the struck enemy never retaliates:
   *  Philippe only takes damage from the minion it actually attacked. Fires per hit (Flurry → twice). */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyDamageRandomEnemy: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyDamageRandomEnemy(combatArena(ctx, self), params);
  },


  /** Set 2 — Sunmane Herald (Rally): on its own attack, give your OTHER `tribe` minions +Attack and graft this
   *  rally onto them, so every Beast it touches becomes another Herald.
   *
   *  **The escalation is EMERGENT, not a rule** (owner spec 2026-07-25). A Beast's rally grants whatever rally
   *  Attack it has ACCUMULATED (`rallySpreadAtk`) plus its own printed base — so as the buff spreads, later
   *  carriers hand out more than earlier ones purely because they were handed more. Nothing doubles anything;
   *  the doubling players see is the sum compounding.
   *
   *  It never buffs the ATTACKER, which is load-bearing rather than incidental: Sunmane therefore never
   *  accumulates and keeps granting its printed +3 forever, while the Beasts it feeds grow. Both owner examples
   *  fall out of exactly this:
   *   - Sunmane with Flurry + Lancel attacking 4× grants +3 four times, so the others gain +12 total — and the
   *     NEXT Beast to attack grants +12, not +24. (An earlier reading that doubled per attack got this wrong.)
   *   - With each Beast attacking once, the grants run 3, 3, 6, 12, 24 — the repeated 3 being the second
   *     carrier passing on the 3 it received.
   *
   *  Only the printed card carries a base (`params.attack`); the graft is written with `attack: 0` so a converted
   *  Beast passes on exactly what it was given and no more.
   *
   *  Accumulation is per-INSTANCE, which is what gives the owner's two edge rules for free: a body that dies
   *  loses its stacks (a Rise/resummon re-enters with none), and a Beast summoned mid-fight starts empty, then
   *  takes the full current grant the next time a carrier attacks and can carry the chain onward.
   *
   *  The effect is grafted only once per body (a second copy would double-fire the same attack); the ACCUMULATED
   *  total keeps climbing regardless, and that total is the carrier of the escalation. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallySpreadTribeBuff: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallySpreadTribeBuff(combatArena(ctx, self), params);
  },

  /** Set 2 — Denkeeper Oona (Start of Combat, passive-reading): register a SUMMON-ONLY `tribe` aura — minions
   *  you summon later in the fight enter with +atk/+hp. Unlike `scBeastAura` it deliberately does NOT buff the
   *  minions already on board: the card reads "Beasts you SUMMON in combat have +5/+5", i.e. it pays the token
   *  flood, not the existing line. Golden doubles the grant. */
  scSummonOnlyTribeAura: (ctx, self, params) => {
    const tribe = (str(params.tribe) || 'beast') as Tribe | 'any';
    const a = num(params.attack, 1) * mul(self);
    const h = num(params.health, 1) * mul(self);
    if (a <= 0 && h <= 0) return;
    ctx.log({ type: 'sc', source: self.uid, text: `${self.name} watches the den` });
    ctx.addTribeAura(self.side, tribe, a, h, self.uid); // future summons only — no pass over `ctx.living`
  },

  /** Set 2 — Echohorn Stag (Rally): on its own attack, trigger your LEFT-MOST friendly Echo (Deathrattle) —
   *  it stays alive, exactly like Deathsayer's `rallyProcDeathrattle`. Differs only in the pick: strictly
   *  board-order left-most (deterministic, no RNG) rather than "the first that has one" including itself.
   *  Golden triggers it twice. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyProcLeftmostEcho: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyProcLeftmostEcho(combatArena(ctx, self), params);
  },

  /** Set 2 — Hawkus (T5 Beast): whenever a Rally is triggered — i.e. any friendly minion with the Rally keyword
   *  attacks — trigger your LEFT-MOST friendly Echo (it stays alive), reusing the Echohorn Stag machinery. The
   *  attacker having `RL` is what makes it a Rally (an ordinary swing is not), the same guard Mineral Master uses.
   *  Golden triggers the Echo twice per Rally. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onRallyProcLeftmostEcho: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion.side !== self.side) return; // any ally's attack
    ARENA_EFFECTS.onRallyProcLeftmostEcho(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Set 2 — Spots (T6 Beast, Start of Combat): trigger your `count` (2) LEFT-MOST friendly Echoes, board order.
   *  Each stays alive. Golden doubles each trigger (via `triggerEcho`'s `mul(self)`). */
  // ARENA-MIGRATED (SC family): one body; a SHOP fire routes through the recruit Echo ritual, so it pays
  // `lastEchoFires` and the Echo quest tallies like every other shop-fired Echo (owner ruling 2026-08-20).
  scTriggerLeftmostEchoes: (ctx, self, params) => {
    if (self.dead) return;
    ARENA_EFFECTS.scTriggerLeftmostEchoes(combatArena(ctx, self), params);
  },

  /** Set 2 — Imp Wrangler (Start of Combat) / Errand Fiend (Rally): summon `count` Imps. `keyword` optionally
   *  grants them one on arrival (unused here, but the Captain's Ward path below shares the token). */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases. The own-swing Rally guard stays here.
  summonImps: (ctx, self, params, payload) => {
    const p = payload as MinionPayload;
    if (p.minion && p.minion !== self) return;
    ARENA_EFFECTS.summonImps(combatArena(ctx, self), params);
  },

  /** Errand Fiend (owner rework 2026-08-04) — Rally: summon an Imp AND enchant your Imps +1/+1 run-wide
   *  (the Imp aura channel — live board Imps buff now, the gain carries back; golden doubles both). Flurry
   *  doubles the Rally itself, so the gilded ceiling is 2 Imps + a +2/+2 enchant per attack round. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallySummonImpBuffImps: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallySummonImpBuffImps(combatArena(ctx, self), params);
  },

  /** Rope Wrangler (owner add 2026-08-04) — Echo: summon a random MINION from your hand, with the stats it
   *  held (buffs + golden intact). The card is CONSUMED — it fought, so settle removes it from the hand
   *  whether it lived or died. A spell-only or empty hand is a clean no-op; golden summons 2. */
  deathrattleSummonRandomHandMinion: (ctx, self, _params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    for (let i = 0; i < mul(self); i++) {
      const pick = ctx.takeRandomHandMinion(self.side);
      if (!pick) return;
      const def = ctx.getCard(pick.cardId);
      if (!def) continue;
      ctx.summon(self.side, def, self.uid, [...pick.keywords], pick.golden, false,
        { attack: pick.attack, health: pick.health, maxHealth: pick.health });
    }
  },

  /** Set 2 — Legion Shepherd (owner rework 2026-07-27): Echo — summon `count` Imps; every one that can't fit
   *  gives your Imps +atk/+hp EVERYWHERE, permanently.
   *
   *  "Everywhere" is the load-bearing word, and it's why this can't just reuse `deathrattleSummonOverflowBuff`:
   *  that one buffs the living bodies and stops at the end of the fight. This goes through `ctx.grantImpBuff`,
   *  the Imp Aura channel — which advances the aura (so Imps summoned LATER this combat inherit it) and rides
   *  the `playerImpBuffGain` carry-back into run state (so Imps in the shop and on the board get it too, and
   *  keep it). The living Imps already on the field are buffed directly, since the aura only reaches new bodies. */
  // ARENA-MIGRATED (Echo family): one body; the shop half is ARENA-BORN. `grantImpAura` buffs every
  // imp-flagged body rather than only impscrap literals — a deliberate widening ("your Imps" means Imps).
  deathrattleImpsOverflowGrant: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleImpsOverflowGrant(combatArena(ctx, self), params);
  },

  /** Set 2 — Endless Overseer (owner rework 2026-07-27): Start of Combat, graft an Echo onto your RIGHT-most
   *  minion so its death summons `count` Imps with Ward.
   *
   *  Right-most rather than a pick, so the player chooses the recipient by placement — the natural home is
   *  whatever body you were happy to lose last. Grafted through `ctx.grantDeathrattle`, the same channel Grave
   *  Body uses, which registers the effect so it fires with the RECIPIENT as `self` (its golden state, not the
   *  Overseer's, would scale it — hence the count is baked into the grafted params here, already multiplied). */
  scGrantRightmostEcho: (ctx, self, params) => {
    const board = ctx.living(self.side);
    const target = board[board.length - 1];
    if (!target) return;
    ctx.grantDeathrattle(target, [
      { on: 'onDeath', do: 'summonImps', params: { count: num(params.count, 2) * mul(self), keyword: 'DS' } },
    ]);
  },

  /** Set 2 — Riot Caller (Rally): your `count` LEFT-most Imps attack immediately, out of turn order. Board
   *  order, so no RNG; skips itself in case Riot Caller is ever an Imp via Anomaly Reactor. */
  rallyImpsAttackNow: (ctx, self, params, payload) => {
    const p = payload as MinionPayload;
    if (self.dead || (p.minion && p.minion !== self)) return;
    const imps = ctx.boards[self.side].filter((m) => !m.dead && m.health > 0 && m !== self && m.cardId === 'impscrap');
    for (const imp of imps.slice(0, num(params.count, 1) * mul(self))) ctx.attackNow?.(imp, false);
  },


  /** Set 2 — Broodwright: whenever you summon an Imp, give it +atk/+hp. Its Avenge half improves that grant
   *  permanently via `summonBonus`, the standard per-instance accrual. */
  onSummonImpBuff: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (!minion || minion.side !== self.side || minion.cardId !== 'impscrap' || minion.dead) return;
    const bonus = self.summonBonus ?? 0;
    const a = (num(params.attack, 2) + bonus) * mul(self);
    const h = (num(params.health, 2) + bonus) * mul(self);
    ctx.buff(minion, a, h, self.uid);
    // Rune of the Broodmaster: the same grant also lands on the Broodwright. Reuses the numbers just paid out
    // rather than recomputing them, so the two can never drift — the Groveweaver rune's shape exactly.
    if (ctx.broodmasterSelfFor?.(self.side) && !self.dead) ctx.buff(self, a, h, self.uid);
  },

  /** Set 2 — Endless Overseer: your first `count` IMPS that die each combat summon an Imp (owner change
   *  2026-07-25, replacing a version that grafted an Echo onto every living Imp).
   *
   *  Hooked on `avenge` — the per-friendly-death signal — reading the VICTIM from the payload so it fires only
   *  for Imps. Its own `count` budget lives per-instance (`attackSeen`), so it resets each fight, which is what
   *  "each combat" means, and the cap is what stops the chain: a replacement Imp dying can itself pay out, but
   *  only while the budget lasts.
   *
   *  Better than the graft it replaces on two counts: it catches Imps summoned MID-combat (a graft can only
   *  reach bodies that already exist), and the budget is explicit rather than relying on "don't grant to the
   *  ones you just made" to avoid recursion. */
  onImpDeathSummonImp: (ctx, self, params, payload) => {
    const { side, victim } = payload as { side: Side; count: number; victim?: Minion };
    if (self.dead || side !== self.side) return;
    if (!victim || victim.cardId !== 'impscrap') return;
    // `imps`, NOT `count`: by convention an avenge factory's `params.count` is the every-N THRESHOLD (see
    // `avengeShieldAttack`), and this card has no threshold — it pays out on EVERY Imp death until its budget is
    // spent, which is what "your first 3 Imps that die" says. Reusing `count` here would read as "every 3rd".
    const budget = num(params.imps, 3) * mul(self);
    if ((self.attackSeen ?? 0) >= budget) return;
    self.attackSeen = (self.attackSeen ?? 0) + 1;
    const imp = ctx.getCard('impscrap');
    if (imp) ctx.summon(self.side, imp, self.uid);
  },

  /** Set 2 — Malphas "Legion": when an Imp attacks, summon a COPY of it if there's room. Copies the attacker's
   *  card, so a buffed Imp still yields a base-stat body — a copy of the card, not of the creature, matching how
   *  every other "summon a copy" in the game reads. */
  onImpAttackSummonCopy: (ctx, self, params, payload) => {
    // Gated on the Choose One pick — see the note on Malphas's Feast half. A persistent option can't live in
    // `chooseOne[].effects`, which fire once at pick time, so both halves are printed and branch-checked.
    if (num(params.option, -1) >= 0 && self.chosenOption !== num(params.option, -1)) return;
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion.side !== self.side || minion.cardId !== 'impscrap') return;
    const imp = ctx.getCard('impscrap');
    if (!imp) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.summon(self.side, imp, minion.uid);
  },

  /** Set 2 — Broodwright's Avenge half: every X friendly deaths, improve this minion's own summon-grant by
   *  `step` (`summonBonus`, the standard per-instance accrual, so it carries back to the run and shows in the
   *  inspect breakdown). Pairs with `onSummonImpBuff`, which reads the same field. */
  avengeImproveSummonBuff: (ctx, self, params, payload) => {
    const { side } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    self.summonBonus = (self.summonBonus ?? 0) + num(params.step, 1) * mul(self);
    ctx.log({ type: 'improve', target: self.uid, amount: num(params.step, 1) * mul(self) }); // live combat text (owner audit 2026-08-02)
  },

  /** Set 2 — Legion Shepherd (Start of Combat): fill your warband with Imps, then give your Imps +atk/+hp for
   *  EACH one summoned. The grant scales with how much room you left, so a wide board pays little and a lone
   *  Shepherd pays a lot — the tension is the card. */
  scFillWithImpsAndBuff: (ctx, self, params) => {
    const imp = ctx.getCard('impscrap');
    if (!imp) return;
    ctx.log({ type: 'sc', source: self.uid, text: `${self.name} calls the legion` });
    let made = 0;
    // `ctx.summon` returns the body; a full board makes it a no-op, so compare the living count to detect that
    // rather than assuming success.
    for (let i = 0; i < 7; i++) {
      const before = ctx.living(self.side).length;
      ctx.summon(self.side, imp, self.uid);
      if (ctx.living(self.side).length === before) break; // no room left
      made++;
    }
    if (made === 0) return;
    const a = num(params.attack, 1) * mul(self) * made;
    const h = num(params.health, 1) * mul(self) * made;
    for (const m of ctx.living(self.side)) if (m.cardId === 'impscrap') ctx.buff(m, a, h, self.uid);
  },

  /** Set 2 — Rouge Rogue: whenever an Imp attacks, give your Imps +atk/+hp for the rest of the combat,
   *  improving by `improve` every `improveEvery` Imp attacks. The escalation rides `summonBonus` (per-instance,
   *  so it resets each fight — "this combat"), and the attack tally rides `attackSeen`. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onImpAttackBuffImps: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion.side !== self.side) return;
    ARENA_EFFECTS.onImpAttackBuffImps(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Set 2 — Gravelight Acolyte (Echo): on death, summon `count` random minions of an exact `tier` (golden
   *  doubles). Sibling of `deathrattleSummonRandomTribe`, keyed on tier instead of tribe; tokens and spells are
   *  excluded so it can only roll a real shop minion. */
  deathrattleSummonRandomTier: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const tier = num(params.tier, 1);
    const pool = ctx.poolCards(self.side).filter((c) => !c.token && !c.spell && c.tier === tier);
    if (pool.length === 0) return;
    for (let i = 0; i < num(params.count, 1) * mul(self); i++) ctx.summon(self.side, ctx.rng.pick(pool), self.uid);
  },



  /** Set 2 — Demon Horse (Rally): permanently buff every minion in the SHOP.
   *
   *  Lives in COMBAT because a Rally is an attack trigger, but the tavern buff is run state — so it goes
   *  through `gainTavernBuy`, the same carry-back shape Ruby strength and the Undead aura use. Writing this
   *  as a recruit factory (my first attempt) would have made the card do nothing at all: a combat Rally never
   *  reaches the recruit table.
   *
   *  Permanent rather than this-shop-only, per the owner's standing rule that "give minions in the Shop" means
   *  a Staff-of-Guel-style buff that survives a reroll (ruling 2026-07-25). */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyBuffShopPermanent: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyBuffShopPermanent(combatArena(ctx, self), params);
  },

  /** Set 2 — Malphas (Echo half): when THIS minion dies, permanently buff every minion in the Shop. The Shout
   *  half is the recruit `buffShopPermanent`; this is its combat twin, carried back through `gainTavernBuy`
   *  exactly like Demon Horse's Rally — a recruit factory would never fire on a combat death. Golden doubles. */
  deathrattleBuffShopPermanent: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (minion !== self) return; // own Echo only — the bus broadcasts every death
    ctx.gainTavernBuy(num(params.attack, 2) * mul(self), num(params.health, 2) * mul(self), self.side, self.uid);
  },

  /** Ashen Broodlord (owner rework 2026-07-31) — Rally: CAST A STAFF OF GUEL. A real spell cast, so it
   *  follows the Taragosa pattern exactly: the run's spell power folds into the grant (`spellPowerFor`, so an
   *  enemy Broodlord scales with the OPPONENT's), and `ctx.castSpell` fires the cast so per-spell payoffs
   *  (Guel, Groveweaver, Runebloom) all see it. Golden casts it TWICE rather than doubling one cast — that is
   *  what "Gilded casts 2" means, and it matters: two casts fire two spellCast triggers.
   *
   *  The buff itself is the Staff's: a PERMANENT run-wide tavern-buy enchant, carried out of combat through
   *  `gainTavernBuy` (→ `playerTavernBuyGain` → `tavernBuyBonus`). `sourceUid` telegraphs it mid-fight as the
   *  "+N/+N Shop" narration. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyCastShopBuffSpell: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyCastShopBuffSpell(combatArena(ctx, self), params);
  },

  /** Set 2 — Traveling Skald: whenever ANOTHER friendly minion of `tribe` attacks, give IT +atk/+hp. The
   *  payload's attacker is the target; the Skald's OWN swing never buffs itself (owner ruling 2026-08-01 —
   *  the printed text says "another"). Golden doubles. */
  /** Set 2 — Impossible Todd / Leech / Axeman: react whenever a FRIENDLY Demon deals combat damage
   *  (attack, retaliation, or incidental; a Ward-absorbed 0-damage hit never fires the event). Gains `attack`/
   *  `health` on self, and optionally grants your Imps `impAttack`/`impHealth` as an aura: every living Imp now,
   *  plus run-wide via `grantImpBuff` (carries back to RunState.impBuff — "this game"). The emit already guaranteed the dealer is a Demon; we just
   *  confirm it's on our side. `self` MAY be the dealer (a Demon reacting to its own damage counts). */
  onFriendlyDemonDamageBuffSelf: (ctx, self, params, payload) => {
    if (self.dead) return;
    const { minion } = payload as MinionPayload;
    if (!minion || minion.side !== self.side) return;
    const a = num(params.attack, 0) * mul(self);
    const h = num(params.health, 0) * mul(self);
    if (a || h) {
      ctx.buffForGood(self, a, h, self.uid); // booked home under its giver's own name (R-PERMA-LABEL-01)
    }
    const ia = num(params.impAttack, 0) * mul(self);
    const ih = num(params.impHealth, 0) * mul(self);
    if (ia || ih) {
      // "Give your Imps +2/+1 this game" is an AURA (owner bug 2026-09-30: "they receive the buff everywhere"):
      // the Imps ALREADY on the field get it right now, in real time, and `grantImpBuff` raises the side's live
      // Imp Aura (later summons inherit it) and carries it back to RunState.impBuff (board / hand / future Imps).
      // The same pair Brood Matron / Commander Impala use. A living Imp is buffed once here; the aura only
      // reaches NEW bodies, so it is never paid twice.
      for (const m of ctx.living(self.side)) if (ctx.getCard(m.cardId)?.imp) ctx.buff(m, ia, ih, self.uid);
      ctx.grantImpBuff(ia, ih, self.side);
    }
  },

  /** Set 2 — "When a Demon deals damage, give your <tribe> minions +a/+h" (Ruinous Lord: your Demons, `tribe: 'demon'`;
   *  omitted = every friendly minion, the shape Rad Rachel shares). The SAME trigger as Impossible Todd
   *  (`friendlyDemonDealtDamage`: a LANDED hit by a friendly Demon, attack, retaliation or incidental, its own hits
   *  included; a Ward-absorbed 0-damage hit never fires). Pays every LIVING friendly minion (of `tribe` when given),
   *  the source included. Gilded doubles via `mul`.
   *
   *  PERMANENCE (owner ruling 2026-10-11, R-BUFF-PHASE-01): "it is combat only if triggered in combat, if a minion
   *  is engraved, they obviously carry it back, and if the effect is triggered in recruit phase, it would be
   *  permanent." This combat half is a plain `ctx.buff`: no permaGain, so it ends with the fight except on an
   *  Engraved body (the standing carry-back). The Shop half (recruit.ts) is a permanent `addBuff`.
   *
   *  One trigger = one run of `buff` events, which the replay collapses into one buff-wave moment, so a long Demon
   *  fight shows one wave per landed hit (every minion's gain together), never one beat per minion. */
  onFriendlyDemonDamageBuffTribe: (ctx, self, params, payload) => {
    if (self.dead) return;
    const { minion } = payload as MinionPayload;
    if (!minion || minion.side !== self.side) return;
    const a = num(params.attack, 0) * mul(self);
    const h = num(params.health, 0) * mul(self);
    if (!a && !h) return;
    const tribe = str(params.tribe);
    const arena = combatArena(ctx, self);
    for (const m of ctx.living(self.side)) if (!tribe || arena.isTribe(m, tribe as Tribe)) ctx.buff(m, a, h, self.uid);
  },

  /** Set 2 — Kobe (Start of Combat): play `count` PERMANENT Rubies on this minion AND each living adjacent
   *  same-`tribe` neighbour. Threads `permanent: true` through `playRubyOn`, so the gain carries back to the
   *  run board (see `applyRubyStats`); golden doubles `count`. */
  // ARENA-MIGRATED (SC family): one body in arena.ts; the dead guard stays with dispatch.
  scPlayRubiesSelfAndAdjacentTribe: (ctx, self, params) => {
    if (self.dead) return;
    ARENA_EFFECTS.scPlayRubiesSelfAndAdjacentTribe(combatArena(ctx, self), params);
  },

  /** Set 2 — Kobe (owner rework 2026-09-18): when THIS minion takes damage, play `count` PERMANENT Rubies on
   *  it and each living adjacent same-`tribe` neighbour — the very same arena body its Start of Combat used, so
   *  the permanence + carry-back path is unchanged; only the trigger moved. Fires once per landed hit (a
   *  Ward-absorbed 0-damage hit never reaches `onDamaged`). Golden doubles `count`. */
  onDamagedPlayRubiesSelfAndAdjacentTribe: (ctx, self, params, payload) => {
    if (self.dead || (payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.scPlayRubiesSelfAndAdjacentTribe(combatArena(ctx, self), params);
  },

  /** THEO (Season 1 Kobold/Beast, owner planner 2026-12-21): "When a friendly minion takes damage, cast a permanent Ruby
   *  on it and this." Backdraft's trigger (`onDamaged` on ANY of this side's minions, Theo included, before the hit's
   *  death check; a Ward-absorbed hit never reaches the emit), with Kobe's permanent Ruby as the body: `count` (x2
   *  Gilded) PERMANENT Rubies on the damaged minion, then the same on Theo. Theo hit itself takes both. A Ruby is not
   *  damage, so it cannot re-trigger. */
  onFriendlyDamagedRubyVictimAndSelf: (ctx, self, params, payload) => {
    if (self.dead) return;
    const p = payload as MinionPayload & { amount?: number };
    const target = p?.minion;
    if (!target || target.side !== self.side || target.dead || (p.amount ?? 1) <= 0) return;
    const per = num(params.count, 1) * mul(self);
    playRubyOn(ctx, self, target, per, true);
    playRubyOn(ctx, self, self, per, true);
  },

  /** HARRY (Season 1 Kobold, owner planner 2026-12-21): "Echo: cast a Ruby on a friendly minion." Shardluck's arena body
   *  (`count` x2 Gilded Rubies, each on a random OTHER living friendly minion, `tribe` narrows it), payload-guarded like
   *  every Echo. Plain combat Rubies (temporary, the rule for every unprinted combat Ruby). */
  deathrattlePlayRubiesRandomFriendly: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.battlecryPlayRubiesRandomTribe(combatArena(ctx, self), params);
  },

  /** SOULMINER (Season 1, owner planner 2026-12-21), combat half: a Shout replayed in a fight casts its `count` (x2
   *  Gilded) Rubies on a RANDOM other friendly minion (R-TARGET-07; never itself, R-TARGET-03). The Ruby-buff steal is the Shop's: a fight body keeps no per-source Ruby ledger to move. */
  battlecryRubiesTargetStealAdjacent: (ctx, self, params) => {
    if (self.dead) return;
    const target = pickAutoTarget(ctx.rng, otherFriends(ctx, self));
    if (target) playRubyOn(ctx, self, target, num(params.count, 2) * mul(self));
  },

  /** Set 2 — Boulderdash (Rally): each time THIS minion attacks, play `count` PERMANENT Rubies on itself.
   *  Fires on its own attack (Flurry → per hit); golden doubles `count`. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyPlayRubiesSelf: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyPlayRubiesSelf(combatArena(ctx, self), params);
  },

  /** Set 2 — Blazer (Rally): each time THIS minion attacks, play `count` PERMANENT Rubies on EVERY friendly
   *  minion. Fires on its own attack (Flurry → per hit); golden doubles `count`. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyPlayRubiesAll: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyPlayRubiesAll(combatArena(ctx, self), params);
  },

  /** Set 2 — Fel Spikes (Echo): deal `amount` to EVERY minion on BOTH sides EXCEPT friendly minions of
   *  `exceptTribe` (Demons). The exclusion is FRIENDLY-only — an ENEMY Demon is still hit — which is why this
   *  can't route through the tribe-agnostic `deathrattleDamageAll`.
   *
   *  Golden fires the whole spray `mul(self)` times as SEPARATE triggers (owner 2026-08-18: "deal 4 twice", not
   *  "deal 8 once") — so each pass shows independently and procs the demon-damage reactors on its own, exactly
   *  like an Echo multiplier (Sylus) firing the Deathrattle again. */
  deathrattleDamageAllExceptTribe: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    sprayDamageExceptFriendlyTribe(ctx, self, num(params.amount, 1), str(params.exceptTribe), mul(self));
  },

  /** Set 2 — Gasket (Rally, owner add 2026-10-10): each time THIS minion attacks, deal `amount` to EVERY minion on
   *  BOTH sides EXCEPT friendly minions of `exceptTribe` (Demons). Gasket is a Demon, so it spares itself.
   *
   *  The SAME spray Fel Spikes' Echo fires (`sprayDamageExceptFriendlyTribe`), so every rule it carries holds here
   *  too: each pass is its own presentation wave (Gilded "deals 2 damage twice" = two passes, each its own tick, per
   *  the repeat rule), a pass hits every victim at once, a body at 0 stops taking hits, and the deaths resolve once
   *  after the final pass. Gasket is the damage source, so every landed hit counts toward its Pummel and fires the
   *  "when a friendly Demon deals damage" reactors (Leech, Axeman, Impossible Todd), per hit. A Ward absorbs the first
   *  pass and pops. Fires on a forced Rally too (R-RALLY-FORCED-01): the dispatcher hands `{ minion: self }`. */
  rallyDamageAllExceptTribe: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack (or forced Rally) only
    sprayDamageExceptFriendlyTribe(ctx, self, num(params.amount, 2), str(params.exceptTribe), mul(self));
  },

  /** Raven (owner batch 2026-09-24) — Rally: give a random other friendly `tribe` minion `keyword` (Execute).
   *  One body in arena.ts; this minion's own attack only. */
  rallyGrantKeywordRandomTribe: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    ARENA_EFFECTS.rallyGrantKeywordRandomTribe(combatArena(ctx, self), params);
  },

  /** Tort (owner batch 2026-09-24) — Avenge (X): give a random other friendly `tribe` minion `keyword` (Execute).
   *  Avenge is a combat trigger, so this has no Shop twin (like every other Avenge card). */
  avengeGrantKeywordRandomTribe: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 4));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    ARENA_EFFECTS.rallyGrantKeywordRandomTribe(combatArena(ctx, self), params);
  },

  /** Beev (owner batch 2026-09-24) — whenever a friendly `tribe` minion attacks (itself included), buff it and
   *  this. One body in arena.ts. */
  onTribeAttackBuffAttackerAndSelf: (ctx, self, params, payload) => {
    if (self.dead) return;
    const { minion } = payload as MinionPayload;
    if (!minion || minion.dead || minion.side !== self.side) return;
    ARENA_EFFECTS.onTribeAttackBuffAttackerAndSelf(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Flo Rida (owner batch 2026-09-24) — a friendly `tribe` minion summoned mid-fight buffs your whole tribe.
   *  One body in arena.ts (the Shop half fires on plays + Shop summons). */
  onSummonBuffTribeAll: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion === self || minion.side !== self.side || minion.dead) return;
    ARENA_EFFECTS.onSummonBuffTribeAll(combatArena(ctx, self), { ...params, arriver: minion });
  },

  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  onTribeAttackBuffAttacker: (ctx, self, params, payload) => {
    if (self.dead) return;
    const { minion } = payload as MinionPayload;
    if (!minion || minion.dead || minion.side !== self.side || minion === self) return;
    ARENA_EFFECTS.onTribeAttackBuffAttacker(combatArena(ctx, self), { ...params, attacker: minion });
  },

  /** Set 2 — Scalechanter (combat half): a spell cast mid-fight gives the whole side +atk. Mirrors the recruit
   *  factory so the card behaves the same whichever phase the cast happens in. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts serves both phases.
  spellCastBuffAll: (ctx, self, params, payload) => {
    // SIDE GUARD (owner bug report 2026-08-07): every sibling spell-cast watcher checks the caster's side;
    // this one didn't, so an ENEMY Earthbreaker was buffing its board off YOUR casts.
    const { side, spellId } = payload as { side: Side; spellId?: string };
    if (self.dead || side !== self.side) return;
    // `aleOnly` (Champion Inu, owner 2026-10-21): only a Dwarven Ale cast. The bare `spellCast` bus emit carries no
    // spell id, so it never wakes an Ale watcher; `spellResolved` in simulate calls this with the id it cast.
    if (params.aleOnly === true && !(spellId && ALE_IDS.includes(spellId))) return;
    ARENA_EFFECTS.spellCastBuffAll(combatArena(ctx, self), params);
    // EARTHQUAKING (owner 2026-12-10): this side's Earthbreakers trigger twice.
    // `s6_d2_scalechanter` is the Season 1 fork of Earthbreaker (core cannot read content's fork map, so it is named).
    if ((self.cardId === 'd2_scalechanter' || self.cardId === 's6_d2_scalechanter') && !self.dead && ctx.runeHeldFor?.(self.side, 'runeEarthquaking')) {
      ctx.runePulse?.(self.side, 'runeEarthquaking');
      ARENA_EFFECTS.spellCastBuffAll(combatArena(ctx, self), params);
    }
  },

  /** Karwind (owner rework 2026-07-25): whenever a Shout triggers, give your `tribe` +atk/+hp — except this
   *  minion's two NEIGHBOURS, who get the bigger `adjAttack`/`adjHealth` INSTEAD of (not on top of) the base
   *  grant. A neighbour that isn't of the tribe gets nothing: the owner chose "instead", not "any tribe".
   *
   *  Neighbours are read off `ctx.living(self.side)` by index, which is board order — deterministic, no RNG. */
  // ARENA-MIGRATED (Step 3): one body; golden = 2x magnitude in BOTH phases (owner ruling 2026-08-04).
  onBattlecryBuffTribeAdjacentMore: (ctx, self, params, payload) => {
    if (self.dead || (payload as { side: Side }).side !== self.side) return;
    ARENA_EFFECTS.onBattlecryBuffTribeAdjacentMore(combatArena(ctx, self), params);
  },

  /** Set 2 — Denkeeper Oona (owner rework 2026-07-25): a Beast you summon in combat gets +atk/+hp and THEN
   *  has its stats doubled. Order matters and is the printed order — the flat grant is included in what gets
   *  doubled, so +1/+1 on a 3/3 yields 8/8, not 7/7.
   *
   *  The flat grant grows with Oona's Avenge accrual (`summonBonus`), which is what "Improve this" means here.
   *  Doubling is applied as a buff of the minion's CURRENT stats rather than a set, so it stacks correctly with
   *  anything else that has already touched the body. */
  onSummonTribeBuffThenDouble: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion === self || minion.side !== self.side || minion.dead) return;
    const tribe = (str(params.tribe) || 'beast') as Tribe;
    if (!(minion.tribe === tribe || minion.tribe2 === tribe || (!!minion.universalTribe || !!ctx.getCard(minion.cardId)?.universalTribe))) return;
    const step = self.summonBonus ?? 0;
    const a = (num(params.attack, 1) + step * num(params.stepAttack, 1)) * mul(self);
    const h = (num(params.health, 1) + step * num(params.stepHealth, 1)) * mul(self);
    if (a > 0 || h > 0) ctx.buff(minion, a, h, self.uid);
    // …then MULTIPLY what it now has. One extra copy of its own stats per `mul` — so plain doubles and gilded
    // TRIPLES (owner 2026-07-27). Buffing by a multiple of the current stats rather than setting them keeps it
    // stacking correctly with anything else that has already touched the body. `attackOnly` (King Oona, owner
    // 2026-08-12) multiplies the Attack alone — the Health is left as-is.
    const mAtk = minion.attack * mul(self);
    const mHp = params.attackOnly ? 0 : minion.health * mul(self);
    if (mAtk > 0 || mHp > 0) ctx.buff(minion, mAtk, mHp, self.uid);
  },

  /** Set 2 — Menagerie Mammoth (owner rework 2026-07-27): every Beast you summon in combat gets +N Attack, and
   *  the grant IMPROVES PERMANENTLY — each payout raises this instance's `summonBonus`, which rides home on the
   *  `playerSummonBonus` carry-back, so the bigger grant is still there next round.
   *
   *  Attack-only by design: the Beast go-wide line already has plenty of health-stacking, and an escalating
   *  Attack grant is what makes a wide board actually close a fight. */
  onSummonTribeBuffImproveSelf: (ctx, self, params, payload) => {
    // Owner rebalance 2026-08-02: asymmetric now — base +attack/+health, improving by +stepAttack/+stepHealth
    // per summon (golden doubles both, so the improve reads +4/+2 gilded). `summonBonus` counts PROCS (the
    // same shape Oona's `onSummonTribeBuffThenDouble` uses), still carried back keyed to this body's sourceUid.
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion === self || minion.side !== self.side || minion.dead) return;
    const tribe = (str(params.tribe) || 'beast') as Tribe;
    if (!(minion.tribe === tribe || minion.tribe2 === tribe || (!!minion.universalTribe || !!ctx.getCard(minion.cardId)?.universalTribe))) return;
    const procs = self.summonBonus ?? 0;
    const a = (num(params.attack, 3) + procs * num(params.stepAttack, 3)) * mul(self);
    // Rune of the Mammoth (owner 2026-08-02): the Attack-only grant becomes 1:1 symmetric — +3/+3, +6/+6, …
    const h = ctx.mammothHealthFor(self.side)
      ? a
      : (num(params.health, 0) + procs * num(params.stepHealth, 0)) * mul(self);
    ctx.buff(minion, a, h, self.uid);
    // Rune of Mastery: an Improve improves an additional time — same rule Kennelmaster's Avenge follows.
    const inc = ctx.improveRepsFor(self.side);
    self.summonBonus = procs + inc; // permanent — carried back keyed to this body's sourceUid
    // Live combat text (owner audit 2026-08-02): without this log the replay never folded the climb and the
    // printed grant froze mid-fight. `amount` = procs (what the replay adds); `display` = the step it reads as.
    ctx.log({ type: 'improve', target: self.uid, amount: inc, display: num(params.stepAttack, 3) * mul(self) * inc });
  },

  /** Set 2 — Groveweaver (combat half): a `tribe` minion summoned DURING the fight gets the same asymmetric
   *  grant the recruit half hands out, sized by this instance's accrued `summonBonus`.
   *
   *  This half was missing entirely (owner report 2026-07-25): the factory existed only in the recruit table,
   *  so Groveweaver paid for shop summons and silently did nothing for the Echo/Rise tokens that make up most
   *  of a summon board's bodies. */
  // ARENA-MIGRATED (Step 3): one body in arena.ts; the arriver rides params.
  summonBuffTribeAsym: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion === self || minion.side !== self.side || minion.dead) return;
    ARENA_EFFECTS.summonBuffTribeAsym(combatArena(ctx, self), { ...params, arriver: minion });
    // Rune of the Groveweaver (combat half, owner 2026-08-07): the grant ALSO lands on the granter — a
    // Groveweaver grows as it buffs. Mirrors the recruit half exactly: the arena body's own arithmetic
    // (base + this instance's summonBonus, x golden), behind the same tribe gate, so a skipped arriver
    // pays nobody.
    if (!ctx.groveweaverSelfFor?.(self.side)) return;
    const tribe = str(params.tribe);
    if (tribe && minion.tribe !== tribe && minion.tribe2 !== tribe && !(!!minion.universalTribe || !!ctx.getCard(minion.cardId)?.universalTribe)) return;
    const g = mul(self);
    const bonus = self.summonBonus ?? 0;
    const a = (num(params.attack, 2) + bonus) * g;
    const h = (num(params.health, 4) + bonus) * g;
    if (a > 0 || h > 0) ctx.buff(self, a, h, self.uid);
  },

  /** Beardsley (owner add 2026-08-12) — when you summon a `tribe` minion IN COMBAT, give it +atk/+hp flat
   *  (golden doubles). Combat-only by construction: there is no recruit twin, so a shop-phase summon never
   *  fires it (unlike Groveweaver's `summonBuffTribeAsym`, which is wired in both phases). */
  onSummonTribeBuffFlat: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion === self || minion.side !== self.side || minion.dead) return;
    const tribe = str(params.tribe);
    if (tribe && minion.tribe !== tribe && minion.tribe2 !== tribe && !(!!minion.universalTribe || !!ctx.getCard(minion.cardId)?.universalTribe)) return;
    // Rune of the Zoo scales the grant by the running combat-summon ordinal (1× on the 1st summon, 2× on the
    // 2nd, …). Off the rune it returns 1. Stacks across Beardsleys (each fires) and composes with golden (`mul`).
    const zoo = ctx.zooReps?.(self.side) ?? 1;
    const g = mul(self) * zoo;
    // Escalating variant (Beardsley 2026-08-18): +`improve` per stat every `every` tribe summons this combat,
    // tracked on a per-instance counter. Absent `improve` → the plain flat grant, unchanged.
    const improve = num(params.improve, 0);
    const every = Math.max(1, num(params.every, 1));
    // An every-1 improve reads the count RAW (no floor): an in-place gild halves it (GOLD_SCALED_ACCRUAL_CARDS, Flo Rida /
    // Beardsley), and the x2 read must land on exactly the value already earned, a half-count included.
    const step = improve > 0 ? (every <= 1 ? (self.summonBonus ?? 0) : Math.floor((self.summonBonus ?? 0) / every)) : 0;
    // `improve` is the Attack step; `improveHealth` the Health step when the two differ (Beardsley +2/+1, 2026-11-18).
    const improveHealth = num(params.improveHealth, improve);
    const a = (num(params.attack, 6) + improve * step) * g;
    const h = (num(params.health, 6) + improveHealth * step) * g;
    // R-RUNE-COMBAT-FLASH-01: the Zoo's extra triggers are the rune firing, so its badge pulses (a marker event only).
    if (zoo > 1 && (a > 0 || h > 0)) ctx.log({ type: 'questTrigger', flag: 'runeZoo', side: self.side });
    if (a > 0 || h > 0) ctx.buff(minion, a, h, self.uid);
    if (improve > 0) {
      self.summonBonus = (self.summonBonus ?? 0) + 1; // count this Beast toward the next step
      // R-IMPROVE-LIVE-TEXT-01: logged on the beat, so the replay folds the count into this body and its printed grant
      // climbs mid-fight on either side (it used to stay at the pre-fight value until the fight settled).
      ctx.log({ type: 'improve', target: self.uid, amount: 1, display: improve * mul(self) });
    }
  },

  /** Set 2 — Lastlight (Echo): give `count` friendly minions Ward (golden doubles).
   *
   *  Prefers minions that DON'T already have a shield — handing Ward to a shielded body is a wasted grant, and
   *  on a wide board the random pick would do that often. Falls back to the full living set only if everyone is
   *  already shielded (where it's a no-op anyway). Picks are DISTINCT: `count` is a number of minions, not a
   *  number of rolls, so the same body can't soak both. */
  // ── ARENA-MIGRATED (Step 1 spike): the body lives ONCE in arena.ts; this wrapper only guards the
  //    dispatch payload and hands over the combat adapter. The legacy body is deleted, not deprecated.
  deathrattleGrantWardRandom: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    ARENA_EFFECTS.deathrattleGrantWardRandom(combatArena(ctx, self), params);
  },


  /** Set 2 — Menagerie Mammoth (Echo): summon `count` RANDOM minions of `tribe`, drawn from the run's set pool
   *  (golden doubles the count). Seeded via the combat RNG so replays stay faithful. Tokens are excluded — a
   *  random summon should give you real bodies, not another card's summon-fodder. `excludeSelf` drops this
   *  card's own id from the pool ("3 random OTHER Beasts" — a Mammoth never summons more Mammoths). */
  deathrattleSummonRandomTribe: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const tribe = str(params.tribe);
    // Owner fix 2026-08-18: cap at the summoner's current tier — a low-tier Menagerie Mammoth must not roll a
    // Tier-6 Beast.
    const maxTier = ctx.tierFor(self.side);
    const pool = ctx.poolCards(self.side).filter( // R-RANDOM-POOL-01: the shared legal-minion gate
      (c) => isLegalRandomMinion(c, maxTier) && (!params.excludeSelf || c.id !== self.cardId)
        && (!tribe || defIsTribe(c, tribe as Tribe)), // R-ALL-TYPES-EVERYWHERE-01
    );
    if (pool.length === 0) return;
    for (let i = 0; i < num(params.count, 2) * mul(self); i++) {
      ctx.summon(self.side, ctx.rng.pick(pool), self.uid);
    }
  },

  /** Bullseye (owner add 2026-08-12) — Echo: summon `count` random `tribe` minion(s) from the run's set pool
   *  and SET each one's stats to `stat`/`stat`. Golden doubles the STATLINE, not the count (a gilded Bullseye
   *  summons one 14/14). Tokens/spells excluded, like `deathrattleSummonRandomTribe`. */
  deathrattleSummonRandomTribeSetStats: (ctx, self, params, payload) => {
    if ((payload as MinionPayload).minion !== self) return;
    const tribe = str(params.tribe);
    // Owner fix 2026-08-18: cap at the summoner's current tier (Bullseye must not roll a Tier-6 body).
    const maxTier = ctx.tierFor(self.side);
    const pool = ctx.poolCards(self.side).filter( // R-RANDOM-POOL-01: the shared legal-minion gate
      (c) => isLegalRandomMinion(c, maxTier) && (!tribe || defIsTribe(c, tribe as Tribe)), // R-ALL-TYPES-EVERYWHERE-01
    );
    if (pool.length === 0) return;
    const s = num(params.stat, 7) * mul(self);
    for (let i = 0; i < num(params.count, 1); i++) {
      ctx.summon(self.side, ctx.rng.pick(pool), self.uid, undefined, false, false,
        { attack: s, health: s, maxHealth: s });
    }
  },

  /** Solaris Fang — Avenge (X): every X friendly deaths, gain a Divine Shield (Ward) and attack immediately,
   *  out of turn order (`ctx.attackNow` → the immediate-attack queue). Golden gains the shield + a second
   *  immediate strike. */
  avengeShieldAttack: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 2));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    // Gain a Ward and attack immediately. Golden strikes twice AND gains a fresh Ward before each strike (so
    // both go in shielded) — the Ward is paired with the strike in the immediate-attack queue.
    for (let i = 0; i < mul(self); i++) ctx.attackNow?.(self, true);
  },

  /** Watcher — Rally: cast Lantern of Souls (give your Undead +amount/+0 for the rest of the run — the
   *  permanent Undead aura). A REAL spell cast: `ctx.castSpell` fires the `spellCast` trigger (Spirit Pup's
   *  transform counter, Archmagus Guel, a friendly Forsaken Weaver) and carries the cast back; the grant
   *  scales with the run's spell power into BOTH stats (+3/+0 base, +5/+2 with +2/+2 spell power) like a
   *  shop-cast Lantern and rides home via `grantUndeadAura`. Golden casts it twice. Only Undead is wired
   *  (mirrors the recruit `spellGrantTribeAttack`). Fires on this minion's own attack. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyCastTribeAttack: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyCastTribeAttack(combatArena(ctx, self), params);
  },

  // ───────────────────────────────────────────────────────────────────────────────────────────────────────
  // RUNE-ONLY MINION BATCH (2026-08-20) — the combat halves. Their cards are all `token: true` (forge-only).
  // ───────────────────────────────────────────────────────────────────────────────────────────────────────

  /** ECHO MIMIC — "Whenever another friendly minion dies, gain its Echo THIS COMBAT."
   *
   *  Grave Body's graft (`ctx.grantDeathrattle`) on a death watcher instead of a Start of Combat: the dying
   *  friend's `onDeath` effects are DEEP-copied onto the Mimic and registered, so they fire on the Mimic's own
   *  death, once, later. It subscribes to the same `onDeath` bus event a Deathrattle does and simply guards the
   *  other way round (`minion !== self`) — the friend-death watcher shape (R-ECHO-WATCHER-01).
   *
   *  Copying can't chain: every Deathrattle factory guards `payload.minion === self`, so a grafted Echo lies
   *  dormant on the Mimic instead of re-firing on the NEXT friendly death — and a second Mimic's own effect
   *  isn't an `onDeath`-of-self, so mirroring two Mimics into each other is inert rather than recursive.
   *  A body already carrying a grafted copy of THIS card's Echoes takes another (two deaths, two Echoes) —
   *  that stacking is the card. Golden grafts each Echo twice. */
  /** HUNTSMAN (rune-only token, owner design 2026-11-23), combat half: the `onDeath` broadcast carries every death on
   *  either side (Rise and Rebirth deaths included). A dead or dying Huntsman (0 Health, its own death still queued in the
   *  same clash) gains nothing, and never off its own death. One body for both phases: `ARENA_EFFECTS.onAnyDeathGainSelf`. */
  onAnyDeathGainSelf: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || self.health <= 0 || !minion || minion === self) return;
    ARENA_EFFECTS.onAnyDeathGainSelf(combatArena(ctx, self), params);
  },

  onFriendDeathGainEcho: (ctx, self, _params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || self.health <= 0) return;
    if (!minion || minion === self || minion.side !== self.side) return;
    const echoes = minion.effects.filter(isEchoEffect);
    if (echoes.length === 0) return;
    for (let r = 0; r < mul(self); r++) {
      ctx.grantDeathrattle(self, echoes.map((e) => ({ ...e, ...(e.params ? { params: { ...e.params } } : {}) })));
    }
    ctx.log({ type: 'sc', source: self.uid, text: `${self.name} echoes ${minion.name}` });
  },

  /** MUSTER GENERAL — "Avenge (3): summon a 1/1 Trooper that ATTACKS IMMEDIATELY, then improve future Troopers
   *  by +1/+1 permanently."
   *
   *  `avengeSummonAttack` + `avengeImproveSummon` fused, because the two halves have to share ONE body: the
   *  improvement must land on the Trooper this trigger summons only AFTER it has been sized, and splitting them
   *  into two effects would leave their order to the effects-array — an implicit dependency that reads fine and
   *  breaks silently when someone reorders the list.
   *
   *  The accrual rides `summonBonus`, the standard per-instance channel, so it CARRIES BACK to the run board
   *  after the fight — which is what "permanently" means here — and shows in the inspect breakdown. The token
   *  strikes out of turn order through the attack-on-summon queue (`ctx.summon`'s `attackNow`), the same one
   *  Steadfast Champion's Spear Warden and the Whelps use. Golden summons a GOLDEN Trooper and improves twice. */
  avengeSummonAttackImproving: (ctx, self, params, payload) => {
    const { side, count } = payload as { side: Side; count: number };
    if (self.dead || side !== self.side) return;
    const x = Math.max(1, num(params.count, 3));
    const seen = avengeCountFor(self, count); // a risen body counts from its rebirth
    if (seen <= 0 || seen % x !== 0) return;
    const card = ctx.getCard(str(params.cardId));
    if (!card) return;
    const token = ctx.summon(self.side, card, self.uid, undefined, self.golden, true);
    // The accrued improvement, applied to the body that just landed. `ctx.buff` (not a stat write) so the
    // gain animates and every "when a minion gains Attack" watcher sees it, like any other summon buff.
    const bonus = self.summonBonus ?? 0;
    if (token && bonus > 0) ctx.buff(token, bonus, bonus, self.uid);
    const step = num(params.step, 1) * mul(self);
    self.summonBonus = bonus + step;
    ctx.log({ type: 'improve', target: self.uid, amount: step });
  },

  /** EVOLVING ABOMINATION — "Rally: double this minion's stats. Can trigger twice per combat."
   *
   *  The cap is PER COMBAT and per instance: it rides `bredCount`, a combat-only `Minion` field (Brood Matron's
   *  per-fight breeding cap), so it resets naturally with each fresh combat body and needs no carry-back or
   *  snapshot wiring. The doubling itself is a `ctx.buff` of the CURRENT stats — so it compounds with anything
   *  that buffed the body first, and the second trigger doubles the already-doubled line (1/1 → 2/2 → 4/4).
   *  GOLDEN raises the cap rather than the multiplier: doubling twice as hard isn't a thing, so a gilded
   *  Abomination doubles FOUR times instead of two. */
  // ARENA-MIGRATED (Rally family): one body in arena.ts; the payload guard stays with dispatch.
  rallyDoubleSelf: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return; // Rally: this minion's own attack only
    ARENA_EFFECTS.rallyDoubleSelf(combatArena(ctx, self), params);
  },

  // ── CASCADES BEASTS (owner 2026-11-29): one body each in `cascadesBeasts.ts`; the payload guards stay here ──
  /** Cluck: ANOTHER friendly Beast summoned mid-fight grows this, permanently (carried back). */
  onSummonTribeGainSelf: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion === self || minion.side !== self.side || minion.dead) return;
    CASCADES_BEAST_EFFECTS.onSummonTribeGainSelf(combatArena(ctx, self), { ...params, arriver: minion });
  },
  /** War Colt (Rally, own attack): the minion to the right gains +A/+H per Beast played this game. */
  rallyBuffRightPerTribePlayedGame: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    CASCADES_BEAST_EFFECTS.rallyBuffRightPerTribePlayedGame(combatArena(ctx, self), params);
  },
  /** War Colt since 2026-12-11 (Rally, own attack): a Beast in hand gains +A/+H per Beast played this turn. */
  rallyBuffHandTribePerTribePlayedTurn: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    CASCADES_BEAST_EFFECTS.rallyBuffHandTribePerTribePlayedTurn(combatArena(ctx, self), params);
  },
  /** Kong (Rally, own attack): your right-most Beast gains +A/+H. */
  rallyBuffRightmostTribe: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || minion !== self) return;
    CASCADES_BEAST_EFFECTS.rallyBuffRightmostTribe(combatArena(ctx, self), params);
  },
  /** Bloodmoon: AFTER a friendly Beast attacks. The grant waits for the swing to resolve (`afterSwing`), and is
   *  dropped if the Alpha died in it. A dead attacker still attacked. */
  afterTribeAttackBuffTribe: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion.side !== self.side) return;
    const pay = (): void => {
      if (self.dead || self.health <= 0) return;
      CASCADES_BEAST_EFFECTS.afterTribeAttackBuffTribe(combatArena(ctx, self), { ...params, attacker: minion });
    };
    if (ctx.afterSwing) ctx.afterSwing(pay); else pay();
  },
  /** Griff's passive marker, never dispatched: combat's death site (`handSummonOnDeath`, simulate.ts) scans the HAND
   *  for it. Declared here so the card stays data-driven and a Griff on the board resolves to a no-op. */
  handSummonOnTribeDeath: () => {},

  /** Wick's passive marker, never dispatched: the copy is made before the fight (`core/combat/wick.ts`). */
  copyLeftAtCombat: () => {},
  /** N-Gin 1 (Season 1): Start of Combat, gain the stats of adjacent minions, combat-only. */
  scGainAdjacentStats: (ctx, self) => {
    if (self.dead) return;
    SEASON1_NEUTRAL_EFFECTS.scGainAdjacentStats(combatArena(ctx, self));
  },

  /** Symphony (Season 1), a combat Shout replay: the stats are combat-only, the improvement stays with the run. */
  shoutBuffDifferentTypes: (ctx, self, params) => {
    // No dead check: a Shout that triggers as Symphony dies still pays, like Conductor's.
    SEASON1_NEUTRAL_EFFECTS.shoutBuffDifferentTypes(combatArena(ctx, self), params);
  },

  // ── SEASON 1 BEASTS (owner planner 2026-12-21, set 6): combat halves of `SEASON1_BEAST_EFFECTS` ──
  /** Spinetail (a combat Shout replay): 1 damage to your minions, then +1/+1 each (never lethal), combat-only. */
  shoutWoundBuffAll: (ctx, self, params) => {
    if (self.dead) return;
    SEASON1_BEAST_EFFECTS.shoutWoundBuffAll(combatArena(ctx, self), params);
  },
  /** Bloodmoon (Season 1): AFTER a friendly Beast attacks (`afterSwing`, Bloodmoon's own timing), 1 damage to your
   *  minions and +4/+4 each, combat-only. Dropped if Bloodmoon died in the swing. */
  afterTribeAttackWoundBuffAll: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || !minion || minion.side !== self.side) return;
    const pay = (): void => {
      if (self.dead || self.health <= 0) return;
      SEASON1_BEAST_EFFECTS.afterTribeAttackWoundBuffAll(combatArena(ctx, self), { ...params, attacker: minion });
    };
    if (ctx.afterSwing) ctx.afterSwing(pay); else pay();
  },
  /** Xavier: a friendly `tribe` minion took a landed hit (Apua's gate, R-WOUND-01 aware) -> all friendly and summoned
   *  `tribe` minions +a/+h for this fight. */
  onTribeDamagedBuffAllTribe: (ctx, self, params, payload) => {
    if (!friendlyTribeHit(ctx, self, params, payload)) return;
    SEASON1_BEAST_EFFECTS.onTribeDamagedBuffAllTribe(combatArena(ctx, self), params);
  },
  /** Glowhorn: a friendly `tribe` minion attacks (this one included) -> all friendly and summoned `tribe` minions +a/+h
   *  for this fight, at once (before the swing lands). */
  onTribeAttackBuffAllTribe: (ctx, self, params, payload) => {
    const { minion } = payload as MinionPayload;
    if (self.dead || self.health <= 0 || !minion || minion.side !== self.side) return;
    SEASON1_BEAST_EFFECTS.onTribeAttackBuffAllTribe(combatArena(ctx, self), { ...params, attacker: minion });
  },
};

/**
 * DERIVED, no longer hand-kept (2026-08-04): a Shout resolves live in combat exactly when `FACTORIES` has an
 * entry for it — the same lookup `replayCombatBattlecry` dispatches on — so this set can never drift from the
 * dispatcher again. Consumed by settle (skip live-resolved effects when replaying a deferred card's economy
 * half) and by tests.
 */
export const COMBAT_REPLAYABLE_BATTLECRIES: ReadonlySet<string> = new Set(Object.keys(FACTORIES));
