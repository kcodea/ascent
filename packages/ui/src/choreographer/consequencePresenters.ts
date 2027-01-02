/**
 * BEAT CHOREOGRAPHER PR 5 — the consequence presenter registry (blueprint §6.4).
 *
 * A presenter turns ONE emitted consequence into visuals. That is the whole idea: the legacy End-of-Turn
 * loop decided what to animate by re-deriving it — scanning card definitions for factory ids, diffing
 * projected state, and special-casing individual cards. Which is why adding a card that raised spell power
 * through a different factory silently played no cue at all (Void Curator, owner report 2026-07-28).
 *
 * Here the EVENT says what happened, so any card that produces a consequence gets its presentation for free,
 * including cards not written yet.
 *
 * Three hard rules:
 *   1. A presenter NEVER mutates gameplay and never dispatches. It reads an event and draws.
 *   2. Every FX call goes through the injected context, so this module has no DOM/Pixi/GSAP import and can be
 *      tested for coverage without a browser.
 *   3. A consequence with no presenter is a COVERAGE GAP that `presenterCoverage()` reports — not a crash,
 *      and not a silent nothing that looks fine until someone notices a missing cue months later.
 */
import type { ConsequenceEvent, TriggerSourceRef } from '@game/core';
import { runeFxAnchor } from '@game/sim';
import type { CompiledBeat } from './timelineTypes';

/** Every FX capability a presenter may use. Implemented by `Recruit.tsx` from its existing helpers. */
export interface PresenterContext {
  /** A stat gain on a card. `from` is the MINION whose beat granted it (a buff-others effect — Kringle paying
   *  the end Dwarves, an Echo buffing its neighbours), so the beat can draw the source→target tendril or the
   *  source card's bound `minionBuffed` def — the visuals the legacy commit-time replay used to draw for an
   *  End-of-Turn buff, and nothing else draws now that the commit replays nothing. Undefined for a rune /
   *  quest / spell / aura source (their ribbons and washes are their own cues). */
  statGain: (uid: string, zone: string, attack: number, health: number, from?: { uid: string; cardId: string }) => void;
  /** A stat gain a HERO POWER paid at End of Turn (Aevor's Tempest paying the end minions) — the generic buff
   *  tendril from the hero-power button to the recipient, one per recipient (owner ask 2026-09-15). A hero
   *  beat has no body to pulse and no rune rail to ribbon from, so without this the gain landed unannounced. */
  /** `label` = the beat source's label: an Ancient's name picks that Ancient's own tendril (R-FX-ANCIENT-TENDRIL-02). */
  heroPowerGain: (uid: string, heroId: string, label?: string) => void;
  /** Does `spellId` have its OWN cast effect (a card-level `spellCast` binding — Growth, Waking Rift)? When it
   *  does, a buff that spell produced for a casting minion draws NO tendril: the spell's effect replaces it
   *  (owner ruling 2026-09-24). Optional: a context without it keeps every tendril. */
  spellHasCastFx?: (spellId: string) => boolean;
  /** A gain a RUNE'S cast produced (`statsChanged.castByRune`) on a board unit, for a spell WITHOUT a single cast
   *  effect: stem it from the rune's node (the spell's per-buff row, else the stock trail). Owner ruling
   *  2026-09-24: "spells cast from runes and cards should use the spell effects … they can stem from the rune".
   *  Optional: a context without it keeps the old (silent) path. */
  runeCastGain?: (runeId: string, spellId: string | undefined, uid: string, index: number, gain: { attack: number; health: number }) => void;
  /** A gain a MINION'S cast of a spell with a per-buff row produced (a Mage-Pup's Dragonflame or Ale at End of Turn):
   *  the row plays exactly as the player's cast plays it (owner 2026-09-24: "all spell animations and sfx should be
   *  wired to play whenever a spell or minion is cast/played from any source"). Returns whether it drew; false keeps
   *  the ordinary path. Optional. */
  castFanOutGain?: (spellId: string, casterUid: string | undefined, uid: string, index: number, gain: { attack: number; health: number }) => boolean;
  /** A gain from a spell that plays on the minion itself whoever cast it (Front to Back, R-FX-FRONT-TO-BACK-01). Returns whether it did;
   *  false keeps the ordinary path. Optional. */
  spellOnTarget?: (spellId: string, uid: string, gain: { attack: number; health: number }, by?: { runeId?: string; uid?: string }) => boolean;
  /** A gain a minion's own SHOUT gave (`statsChanged.shouts`), whatever set the Shout off: its card may present it itself
   *  (Warhorn Captain's horn, R-CAPTAIN-HORN-01). Returns whether it did; false keeps the ordinary path. Optional. */
  shoutGain?: (shouts: readonly { uid: string; cardId: string; fires: number }[], uid: string, gain: { attack: number; health: number }) => boolean;
  /** A gain an OVERFLOW minion gave because a summoned one had no room (`statsChanged.overflows`): its card may present it itself
   *  (Squatimus, R-SQUATIMUS-WRAITHS-01). Returns whether it did; false keeps the ordinary path. Optional. */
  overflowGain?: (overflows: readonly { uid: string; cardId: string; n: number; body: string; to: string; golden?: true; from?: string }[], uid: string, gain: { attack: number; health: number }) => boolean;
  /** The run-wide shop buff rose this beat (Staff of Guel, however it was cast): the shop-wide effect
   *  (`shopBuffAll`, the same cue the Shop and the legacy End of Turn play). Optional. */
  shopBuffAll?: (attack: number, health: number, sourceCardId: string | undefined) => void;
  /** A minion buffed ITSELF this beat — the authored self-buff def (`self-buff-gold`), the richer twin of the
   *  green `statGain` burst. Matches the per-action path so a self-buff looks the same on any beat. */
  selfBuff: (uid: string, beatId: string, gain: { attack: number; health: number }) => void;
  /** …and a gain its own effect delivers (a Grim whose Echo goes off while he stands, R-GRIM-SKULL-01): true = the number is on
   *  its way and nothing else plays. Optional. */
  selfGain?: (uid: string, cardId: string, attack: number, health: number) => boolean;
  /** Part of this gain is what the minion gave ITSELF because another gained Attack (`own`, Tankerchief: R-TANKERCHIEF-FORGE-01). `rest`:
   *  something else gave it more on the same beat, and still plays. True = its own effect has it. Optional. */
  ownGain?: (uid: string, cardId: string, gain: { attack: number; health: number }, rest: boolean) => boolean;
  /** The minion whose Echo this beat repeats, when the beat is one of Sylus's (R-SYLUS-ECHO-AGAIN-01): what the beat gives comes from
   *  THAT minion, in its own effect, not from Sylus. Optional. */
  echoOwner?: (beatId: string) => { uid: string; cardId: string } | undefined;
  /** A volley of Shop damage leaves its source (R-FX-SHOP-STRIKE-01); what it took lands with it. Optional. */
  shopStrike?: (volley: { sourceUid?: string; cardId: string; hits: readonly string[] }, speed: number) => void;
  /** …and hits this minion for `damage`, now: its number. Optional. */
  strikeLand?: (uid: string, damage: number) => void;
  /** Rubies landing on a board minion — the bound gem cascade. */
  rubyLanded: (uid: string, count: number) => void;
  /** Spell power rose: flourish on the source + pop the held spells whose printed values just changed. */
  /** `by`: the card's uid, or the rune's anchor (`runeFxAnchor`). */
  spellPower: (by: string | undefined, attack: number, health: number) => void;
  /** Imp aura washed (Void Curator). */
  impAura: (giverUid?: string, rune?: string) => void;
  /** A beat in which a RUNE raised the Imp Aura gives this minion its gain. True: it was an Imp's, and the grin has it. */
  impRuneGain?: (beatId: string, uid: string, attack: number, health: number) => boolean;
  /** The Undead Aura rose: its sound. The blades are drawn by the buffs it lands as (R-UNDEAD-SOUL-EDGE-01). */
  undeadAura?: (beatId: string) => void;
  /** Ruby strength rose ("Your Rubies gain +X" — Deepvein Tender, Facetwright): float + glow on held Rubies. */
  rubyAura: (sourceUid: string | undefined, attack: number, health: number) => void;
  /** A spell the beat's source CAST (owner ask 2026-09-23) — a rune's or a minion's, never the player's: the
   *  spell's card preview floats above the caster for a moment. `source` is the beat's own trigger source, so
   *  the presenter can find the badge (rune) or the body (minion) it belongs above. */
  spellCast: (cardId: string, source: TriggerSourceRef) => void;
  /** A card arrived in hand. `sourceUid` is the board minion that granted it (Brunni's End-of-Turn Ale),
   *  or undefined when the grant came from a rune/quest/spell rather than a unit. */
  cardGranted: (cardId: string, uid: string, sourceUid?: string) => void;
  /** A minion was summoned to the board. */
  cardSummoned: (cardId: string, uid: string) => void;
  /** An Echo fired on a body still on the board (Ossuary Rite, Deathsayer, Rune of the Reliquary) — the
   *  skull-shatter on that minion, at its beat. */
  echoFired: (uid: string, cardId: string) => void;
  /** A Drakko makes this minion's Shout go off again (R-DRAKKO-BEAT-01): his heartbeat and the ring that closes on it. What the
   *  Shout does follows on the same beat. `speed` > 1 when there are many to play. */
  shoutAgain: (drakkoUid: string, uid: string, speed: number) => void;
  /** A Sylus makes this minion's Echo go off again (R-SYLUS-ECHO-AGAIN-01): his smoke, the ghost and the skull. What the Echo
   *  does follows on the same beat, as the ring closes. `speed` > 1 in a paced repeat tick. */
  echoAgain: (sylusUid: string, uid: string, speed: number, cardId: string) => void;
  /** A card left play — Fodder eaten, a shop offer consumed, a BOARD minion destroyed in the shop
   *  (Graverobber, Funeral on Loan). `cardId` and `rise` let the board case pick the same death visual combat
   *  picks: the Echo skull when the card has an onDeath effect, the authored dissolve when it does not, and
   *  neither when the body is rising (it re-forms rather than dissolving). */
  cardDestroyed: (uid: string, zone: string, cardId?: string, rise?: boolean) => void;
  /** A shop offer grew. */
  shopBuffed: (uid: string, attack: number, health: number) => void;
  /** A HUD resource moved (Gold, max Gold, upgrade cost). */
  resourceChanged: (resource: string, amount: number) => void;
  /** A counter moved — attachments welded onto a Mech, quest progress. */
  counterChanged: (counter: string, amount: number, uid?: string) => void;
  /** A minion transformed into another card. */
  cardTransformed: (uid: string, toCardId: string) => void;
  /** A keyword was gained or lost. */
  /** `from` is the MINION whose beat changed it (Raven's forced Rally giving Execute), with that beat's id, so a
   *  giver's bound "On Execute given" effect can travel from it (R-FX-EXECUTE-GIVEN-01). */
  keywordChanged: (uid: string, keyword: string, gained: boolean, from?: { uid: string; cardId: string; beatId: string }, index?: number, origin?: { kind: string; id: string }) => void;

  // ── PR 6: beat-level sequences. These were the last legacy-only visuals. Each is now derived from the
  // EVENT rather than from a hardcoded list of card/effect ids, which is why they cover more than legacy did.
  /**
   * A gold ribbon from a rune/quest rail node to the unit its reward hit. Legacy hardcoded exactly two
   * effects (`triggerLeftmostShout`, `triggerLeftmostEcho`) and re-derived their target by re-running the
   * reducer's pick in the UI; every other recurring reward drew nothing. Driven by the emitted target, ANY
   * rune/quest reward that lands on a unit now draws its ribbon — and it points at the unit gameplay
   * actually chose, not one the UI guessed at.
   */
  questTendril: (sourceKind: 'rune' | 'quest', sourceId: string, targetUid: string, index: number) => void;
  /** The tavern rush when a shop offer is buffed (Maw / Ritualist's Fodder pump). */
  tavernGust: (shopUid: string, cardId: string | undefined) => void;
  /** Attachments bolted onto a Mech this beat. */
  weldPulse: (hostUid: string, count: number) => void;
  /**
   * A Fodder token was consumed — the ghost-crumble choreography, flying the meal into its eater. Carries the
   * full meal because a destroy event alone cannot express it (see `FodderEatenConsequence`).
   */
  /** `offerUid`: a SHOP minion's meal names the eaten offer, so the eat launches from the slot it sat in. */
  fodderEaten: (meal: { eaterUid: string; fodderId: string; offerUid?: string; attack: number; health: number; gainAttack: number; gainHealth: number }) => void;
}

/** What a presenter is handed: the consequence, the beat that caused it, and the FX surface. */
export interface PresenterArgs {
  consequence: ConsequenceEvent;
  beat: CompiledBeat;
  ctx: PresenterContext;
  /** Position within this beat's deliveries — lets a ribbon alternate its arc so a wave doesn't overlap. */
  index?: number;
}

export type ConsequencePresenter = (args: PresenterArgs) => void;

/**
 * The registry. Keyed by consequence type so coverage is a property of the TYPE SYSTEM plus the test below,
 * rather than something a human has to remember when adding a consequence.
 */
export const CONSEQUENCE_PRESENTERS: Record<ConsequenceEvent['type'], ConsequencePresenter> = {
  statsChanged: ({ consequence, beat, ctx, index = 0 }) => {
    if (consequence.type !== 'statsChanged' || !consequence.target.uid) return;
    let c = consequence;
    if (c.struck) { // damage, not a gain (R-FX-SHOP-STRIKE-01): only what is left over once the hit is taken out was given to it
      ctx.strikeLand?.(consequence.target.uid, c.struck);
      c = { ...c, health: c.health + c.struck };
      if (c.attack <= 0 && c.health <= 0) return;
    }
    if (!c.target.uid) return;
    // Before anything the beat's source plays: what a minion gave itself never came from that source.
    if (c.own && c.target.zone === 'board' && c.target.cardId) {
      const rest = c.attack > c.own.attack || c.health > c.own.health;
      if (ctx.ownGain?.(c.target.uid, c.target.cardId, { attack: c.attack, health: c.health }, rest) && !rest) return;
    }
    // A CAST of a spell with its own effect, by a card OR A RUNE (owner rulings 2026-09-24): the effect plays on the
    // cast's beat (`spellResolved`) and replaces every ribbon for the gains it produced, the rail's included.
    if (c.spellId && ctx.spellHasCastFx?.(c.spellId)) return;
    if (c.spellId && c.target.zone === 'board' && ctx.spellOnTarget?.(c.spellId, c.target.uid, { attack: c.attack, health: c.health }, { runeId: c.castByRune, uid: c.castByUid })) return;
    // Ahead of the rune's and the hero power's ribbons: a Shout one of them set off is still that minion's Shout.
    if (c.shouts && c.target.zone === 'board' && ctx.shoutGain?.(c.shouts, c.target.uid, { attack: c.attack, health: c.health })) return;
    if (c.overflows && c.target.zone === 'board' && ctx.overflowGain?.(c.overflows, c.target.uid, { attack: c.attack, health: c.health })) return;
    if (c.target.zone === 'board' && ctx.impRuneGain?.(beat.id, c.target.uid, c.attack, c.health)) return;
    // A RUNE'S cast of any other spell (Rune of Recurrence re-casting an Ale): the gain lands under the spell's own
    // child beat, with no body to ribbon from, so it stems from the rune's node instead of drawing nothing.
    if (c.castByRune && c.target.zone === 'board' && ctx.runeCastGain) {
      ctx.runeCastGain(c.castByRune, c.spellId, c.target.uid, index, { attack: c.attack, health: c.health });
      return;
    }
    // A MINION'S cast of a spell with a per-buff row (Dragonflame's column, an Ale's volley from the caster).
    if (c.spellId && c.target.zone === 'board' && ctx.castFanOutGain?.(c.spellId, c.castByUid, c.target.uid, index, { attack: c.attack, health: c.health })) return;
    // A rune/quest reward that lands on a unit draws its ribbon from the rail to that unit.
    if ((beat.source.kind === 'rune' || beat.source.kind === 'quest') && c.target.zone === 'board') {
      ctx.questTendril(beat.source.kind, beat.source.id, c.target.uid, index);
    }
    // The channel says WHICH visual language this gain speaks — the same +2/+2 reads differently as a ruby,
    // a spell-power tick or an ordinary buff. Ruby/aura channels are delivered by their own consequences,
    // so only the ordinary channel draws the generic burst here.
    if (c.channel && c.channel !== 'ordinary') return;
    // A SELF-buff — the minion that triggered this beat is the one gaining stats — gets the authored self-buff
    // def (the beat twin of the per-action `minionSelfBuffed` path). Everything else (a buff FROM another minion,
    // an aura, a rune/quest reward whose ribbon already drew above) keeps the generic green burst.
    const giver = ctx.echoOwner?.(beat.id) ?? (beat.source.kind === 'minion' && beat.source.uid ? { uid: beat.source.uid, cardId: beat.source.id } : undefined);
    if (giver && giver.uid === c.target.uid) {
      if (ctx.selfGain?.(c.target.uid, giver.cardId, c.attack, c.health)) return;
      ctx.selfBuff(c.target.uid, beat.id, { attack: c.attack, health: c.health });
      return;
    }
    // A HERO POWER paying a board minion (Tempest): the tendril from the power button, one per recipient.
    if (beat.source.kind === 'hero' && c.target.zone === 'board') {
      ctx.heroPowerGain(c.target.uid, beat.source.id, beat.source.label);
      return;
    }
    // (A CARD'S CAST of a spell with its own effect, a Mage-Pup's Growth at End of Turn, returned above: the
    // spell's effect REPLACES the caster's tendril, owner ruling 2026-09-24: "the growth and waking rift effects
    // should replace the tendril for a card that carried those effects, like fatecarver as an example". The stat
    // change itself still lands through the projection; only the ribbon is dropped.)
    ctx.statGain(c.target.uid, c.target.zone, c.attack, c.health, giver);
  },
  rubyPlayed: ({ consequence: c, beat, ctx, index = 0 }) => {
    if (c.type !== 'rubyPlayed' || !c.target.uid) return;
    // The Lapidary's Rubies are a rune reward landing on a unit — ribbon AND cascade.
    if (beat.source.kind === 'rune' || beat.source.kind === 'quest') {
      ctx.questTendril(beat.source.kind, beat.source.id, c.target.uid, index);
    }
    ctx.rubyLanded(c.target.uid, c.count);
  },
  auraChanged: ({ consequence: c, beat, ctx }) => {
    if (c.type !== 'auraChanged') return;
    // Driven by the emitted aura NAME, not by matching a factory id — the fix for the Void Curator gap.
    if (c.aura === 'spellPower') ctx.spellPower(beat.source.uid ?? (beat.source.kind === 'rune' && beat.source.id ? runeFxAnchor(beat.source.id) : undefined), c.attack ?? c.amount, c.health ?? 0);
    else if (c.aura === 'impAura') ctx.impAura(beat.source.uid, c.rune);
    else if (c.aura === 'undeadAura') ctx.undeadAura?.(beat.id);
    else if (c.aura === 'ruby') ctx.rubyAura(beat.source.uid, c.attack ?? c.amount, c.health ?? 0);
    else if (c.aura === 'shopBuff') ctx.shopBuffAll?.(c.attack ?? c.amount, c.health ?? 0, c.sourceCardId);
  },
  cardGranted: ({ consequence: c, beat, ctx }) => {
    if (c.type !== 'cardGranted') return;
    // Thread the GRANTING unit (a minion beat's source) so a Dwarf's End-of-Turn Ale can burst from it;
    // rune/quest/spell grants have no unit source and pass undefined.
    ctx.cardGranted(c.cardId, c.target.uid ?? c.id, beat.source.kind === 'minion' ? beat.source.uid : undefined);
  },
  cardSummoned: ({ consequence: c, ctx }) => {
    if (c.type !== 'cardSummoned') return;
    ctx.cardSummoned(c.cardId, c.target.uid ?? c.id);
  },
  echoFired: ({ consequence: c, ctx }) => {
    if (c.type !== 'echoFired' || !c.target.uid) return;
    ctx.echoFired(c.target.uid, c.cardId);
  },
  shopStrike: ({ consequence: c, beat, ctx }) => {
    if (c.type !== 'shopStrike') return;
    ctx.shopStrike?.({ ...(c.sourceUid ? { sourceUid: c.sourceUid } : {}), cardId: c.cardId ?? '', hits: c.hits }, 1 / (beat.pace?.scale ?? 1));
  },
  shoutAgain: ({ consequence: c, beat, ctx }) => {
    if (c.type !== 'shoutAgain' || !c.target.uid) return;
    ctx.shoutAgain(c.drakkoUid, c.target.uid, 1 / (beat.pace?.scale ?? 1));
  },
  echoAgain: ({ consequence: c, beat, ctx }) => {
    if (c.type !== 'echoAgain' || !c.target.uid || !beat.source.uid) return;
    ctx.echoAgain(beat.source.uid, c.target.uid, 1 / (beat.pace?.scale ?? 1), c.cardId);
  },
  cardDestroyed: ({ consequence: c, ctx }) => {
    if (c.type !== 'cardDestroyed') return;
    if (c.struck && c.target.uid) ctx.strikeLand?.(c.target.uid, c.struck);
    // Just the departure. The crumble rides its own `fodderEaten` consequence, which carries the meal.
    ctx.cardDestroyed(c.target.uid ?? '', c.target.zone, c.target.cardId, c.rise);
  },
  fodderEaten: ({ consequence: c, ctx }) => {
    if (c.type !== 'fodderEaten') return;
    ctx.fodderEaten({
      eaterUid: c.eaterUid, fodderId: c.fodderId, ...(c.offerUid ? { offerUid: c.offerUid } : {}),
      attack: c.attack, health: c.health, gainAttack: c.gainAttack, gainHealth: c.gainHealth,
    });
  },
  cardTransformed: ({ consequence: c, ctx }) => {
    if (c.type !== 'cardTransformed' || !c.target.uid) return;
    ctx.cardTransformed(c.target.uid, c.toCardId);
  },
  keywordChanged: ({ consequence: c, beat, ctx, index = 0 }) => {
    if (c.type !== 'keywordChanged' || !c.target.uid) return;
    ctx.keywordChanged(c.target.uid, c.keyword, c.gained,
      beat.source.kind === 'minion' && beat.source.uid ? { uid: beat.source.uid, cardId: beat.source.id, beatId: beat.id } : undefined, index,
      beat.source.kind === 'minion' ? undefined : { kind: beat.source.kind, id: beat.source.id });
  },
  shopChanged: ({ consequence: c, ctx }) => {
    if (c.type !== 'shopChanged' || !c.target.uid) return;
    if (c.change === 'consumed' || c.change === 'destroyed') { ctx.cardDestroyed(c.target.uid, 'shop'); return; }
    // A Shop Madness refill is an ARRIVAL, not a buff: the projection (`shopRefills`) puts the card in its slot on
    // this delivery, and the row's own entrance plays it in. No climb, no gust.
    if (c.change === 'refilled') return;
    ctx.shopBuffed(c.target.uid, c.attack ?? 0, c.health ?? 0);
    ctx.tavernGust(c.target.uid, c.target.cardId); // the shop-wide rush that accompanies the climb
  },
  resourceChanged: ({ consequence: c, ctx }) => {
    if (c.type !== 'resourceChanged') return;
    ctx.resourceChanged(c.resource, c.amount);
  },
  counterChanged: ({ consequence: c, beat, ctx }) => {
    if (c.type !== 'counterChanged') return;
    // A counter change carries no target of its own today, so it attributes to the beat's source — which is
    // correct for welds (the Mech being bolted onto is the source) and honest for quest counters.
    ctx.counterChanged(c.counter, c.amount, beat.source.uid);
    if (c.counter === 'attachments' && beat.source.uid) ctx.weldPulse(beat.source.uid, c.amount);
  },
  // A spell a RUNE or MINION cast (the only emitter of this consequence — `castSpell` under a cast actor): the
  // cast preview above the beat's source (owner ask 2026-09-23). The spell's own consequences (its buffs, its
  // steals) are their own events with their own presenters.
  spellResolved: ({ consequence: c, beat, ctx }) => {
    if (c.type !== 'spellResolved') return;
    ctx.spellCast(c.cardId, beat.source);
  },
};

/** Run the presenter for one consequence. Unknown types are reported by coverage, never thrown. */
export function presentConsequence(args: PresenterArgs): void {
  CONSEQUENCE_PRESENTERS[args.consequence.type]?.(args);
}

/**
 * Which consequence types have a presenter — the FX column of the six-stage coverage matrix (§15.1). A type
 * present in the union but absent here means an emitted gameplay result with NOTHING on screen, which is
 * exactly the failure this project exists to make impossible to ship unnoticed.
 */
export function presenterCoverage(types: readonly string[]): { type: string; covered: boolean }[] {
  return types.map((type) => ({ type, covered: Boolean((CONSEQUENCE_PRESENTERS as Record<string, unknown>)[type]) }));
}
