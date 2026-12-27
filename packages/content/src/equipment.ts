import type { CardDef, Tribe } from '@game/core';

/**
 * ── EQUIPMENT (owner handoff 2026-08-28) ─────────────────────────────────────────────────────────────────
 *
 * A Shop-phase, second-hero-power-shaped ability GRANTED BY A MINION rather than owned by the hero. A minion
 * with an `equip` effect hands its Equipment to the player when played; the player activates it from the
 * second power slot, paying Gold and spending one of a SHARED per-turn allowance.
 *
 * The two facts that shape everything else:
 *
 *  1. **Equipment is not permanently unlocked.** It is rebuilt from the board at the start of every turn, so
 *     keeping it means keeping an Equip minion alive. Within a turn it survives its source leaving.
 *  2. **It is player state, not minion state.** Selling the source mid-turn does not revoke it, and an
 *     activated combat effect belongs to the player once paid for.
 *
 * WHY THE DEFINITION LIVES IN CONTENT, keyed by id, rather than on the card: several cards may grant the same
 * Equipment (the handoff's duplicate/Gilded precedence rules exist precisely for that), so the Equipment is
 * the shared thing and the card is one SOURCE of it. A card names its Equipment by id in its `equip` effect.
 */

/** How an Equipment asks for its target — the same vocabulary hero powers use, so the UI's aim flow is reused. */
export type EquipmentTargetMode =
  /** Fires on click, no target (the hero-power `untargeted` shape). */
  | 'none'
  /** Arms, then takes one friendly BOARD minion. */
  | 'friendly'
  /** Arms, then takes one MINION standing in the SHOP row (never a spell or a Ruby offer). Cascades, 2026-11-29:
   *  Fine Dining's Napkin. The reducer resolves `targetUid` against `state.shop`, and the effect reads the pick as
   *  `payload.offerUid`. A fire with no aimed offer (a repeat after the meal is gone, a free re-fire) picks its own. */
  | 'shop';

export interface EquipmentDefinition {
  id: string;
  name: string;
  /** Full sentence for the tooltip, written as the player reads it. */
  text: string;
  /** The Gilded source's wording. Absent = a Gilded source grants the plain version. */
  goldenText?: string;
  /** Gold to activate. Cost reductions apply on top; the floor is 0. */
  baseCost: number;
  /** The printed cost while the held Equipment is the GILDED version. Absent = `baseCost` for both. Read through the one
   *  helper `equipmentPrintedCost` (`packages/sim/src/equipment.ts`); reductions apply on top of it. */
  gildedCost?: number;
  /** Own charges each turn while the held Equipment is the GILDED version. Absent = 1, like the plain one. Tool Belt, Grand
   *  Architect and extra copies add on top (`equipmentCapacityOf`). */
  gildedCharges?: number;
  targetMode: EquipmentTargetMode;
  /** A RANDOM second pick (`randomSecond`) may land on the body that granted the Equipment. Default (absent) = the
   *  random pick skips the granter (R-TARGET-03). It has nothing to do with the AIM: since 2026-12-15 an aim may
   *  always land on the granter when it is a viable target (R-EQUIP-AIM-03). Set by the Culling Knife (owner 2026-12-21). */
  mayTargetSelf?: true;
  /** An AIM may never land on a body that granted this Equipment: the one exception to R-EQUIP-AIM-03. Only the Leash sets
   *  it (owner 2026-12-15): every Equip minion played adds a charge, so a Houndmaster that Leashed itself and was replayed
   *  would pay its own charge back without end. Every granting body counts, so two Houndmasters cannot trade either. */
  neverItsGranter?: true;
  /** THE AIM IS TRIBE-GATED (Cascades, owner 2026-11-29: "a friendly Beast", "a friendly Demon"): only a
   *  board minion of this type (All-types, dual-type and added types count, the shared tribe predicate) is a legal
   *  FIRST aim. An aim at anything else is REFUSED before any Gold or charge is spent, and the aim picker does not
   *  light it. Absent = any friendly minion (the older Equipment, whose factories no-op on a wrong aim). One field,
   *  one meaning, read by the one aim rule (`packages/sim/src/equipmentAim.ts`): Treat Bag, Leash and Culling Knife
   *  gate on Beasts, Soul Jar on Demons. */
  targetTribe?: Tribe;
  /** THE AIM EXCLUDES A TYPE (Culling Knife, owner 2026-12-10: "a friendly non-Beast"): a board minion of this type is
   *  never a legal first aim (the shared tribe predicate, so All-types, dual-type and added types count as that type
   *  and are refused). Read by the one aim rule beside `targetTribe`. */
  targetNotTribe?: Tribe;
  /** THE AIM EXCLUDES GILDED MINIONS (Leash, owner 2026-12-15: "can leash target a gilded minion? it should not be able
   *  to"): a Gilded board minion is never a legal first aim. Read by the one aim rule beside `targetTribe`. */
  targetNotGolden?: boolean;
  /** A SECOND AIM (Culling Knife: the Beast to destroy, then the minion that takes its stats). The player picks the
   *  first target (`targetUid`, gated by `targetTribe`), then a second, DIFFERENT friendly board minion of any type
   *  (`targetUid2`). Both ride one `activateEquipment`, so nothing is paid until both are picked and a cancel between
   *  the two picks is a pure no-op. Neither aim may land on the granting body (R-TARGET-03). No Equipment uses it
   *  since the Culling Knife became one aim plus a random heir (owner 2026-11-30); kept as a general capability. */
  secondTarget?: 'friendly';
  /** A RANDOM SECOND BODY (Culling Knife, owner 2026-11-30: "the buff should go to a random friendly minion"): the
   *  player aims the first target only, and the activation then picks one other friendly board minion with the run's
   *  seeded RNG to take the effect's second half (`target2`). The pool is every friendly board minion except the
   *  aimed one and the granting body (R-TARGET-03, unless `mayTargetSelf`). A first aim with an empty pool is not a
   *  legal aim, so nothing lights and nothing is paid. */
  randomSecond?: 'friendly';
  /** With `randomSecond`: the random second body is of this type only (Culling Knife, owner 2026-12-15: "give its stats
   *  to a random Beast"). All-types and added types count. */
  randomSecondTribe?: Tribe;
  /** This Equipment puts a card INTO YOUR HAND (Leash returns a minion there), so it cannot be used with a full
   *  hand: the activation is refused before anything is paid. */
  needsHandRoom?: true;
  /** This Equipment acts on a minion standing in the SHOP (Napkin's random meal), so it cannot be used while the Shop
   *  has none: the activation is refused before anything is paid. */
  needsShopMinion?: true;
  /** Shriek (Season 1): with no End of Turn effect to trigger it cannot be used, so nothing is spent. */
  needsEndOfTurn?: true;
  /** The pill shown over the board while this Equipment is being aimed: what the pick will do, one entry per aim (a
   *  two-aim Equipment has two). Absent = no pill (the older Equipment). */
  aimPrompt?: readonly [string, string?];
  /** The recruit factory that resolves one TRIGGER of this Equipment. */
  effectId: string;
  /** Params for `effectId`. A Gilded source uses `gildedParams` when present. */
  params?: Record<string, number | string>;
  gildedParams?: Record<string, number | string>;
  /**
   * EQUIPMENT SPELL (owner handoff 2026-08-28) — this Equipment CASTS a named Shop spell rather than
   * resolving a bespoke effect. Set it and use `equipmentCastSpell` as the `effectId`.
   *
   * The classification is what matters, and it is deliberately NARROW: an Equipment Spell goes through the
   * real Shop-spell pipeline, so it counts as a Shop spell cast, receives Shop-spell improvements, wakes
   * "after you cast a Shop spell" listeners and can be duplicated by spell multipliers — while never entering
   * the hand, never being offered in the Shop, and never counting as a card PLAYED.
   *
   * The handoff's warning is the reason this is opt-in per Equipment rather than a property of Equipment in
   * general: "Avoid treating every Equipment effect as a spell." Bloodpot is not one.
   */
  spellId?: string;
  /**
   * PRESENTATION for USING it (owner 2026-08-28). Both optional, and both named BY THE EQUIPMENT so a new one
   * brings its own cue without a UI change:
   *  · `useFxId`  — an authored FX def, played from the Equipment BUTTON to the target it was cast on.
   *  · `useSfxId` — an audio clip in `ui/src/audio/`, scheduled on the audio clock beside it.
   */
  useFxId?: string;
  useSfxId?: string;
  /**
   * AIM THE USE DEF AT WHAT THE EFFECT BUFFED (owner ask 2026-09-22, Spiritbinder: "It should target the board
   * minion"). An UNTARGETED Equipment normally plays its def on the slot, because there is nothing to travel to.
   * This flag says: this Equipment's own effect PICKS a board body, so stamp that body on the `use` cue and let
   * the def fly to it - and, when the effect picked none, play NOTHING rather than a beam from the slot to the
   * slot, which reads as a misfire instead of "no target".
   *
   * Opt-in per definition on purpose: Blast Pump and Dueling Rubettas are untargeted too and their authored defs
   * are meant to stay on the button. Only a factory that records its board pick (`equipmentFxBuffed`) can honour
   * this; today that is `equipmentBuffRandomTribeBoardAndHand`.
   */
  useFxTargetsBuffed?: true;
  // `useFxAt` (2026-09-09 → 2026-09-12) is gone: the Equipment is ALWAYS the `source` of its use def and the
  // aimed body its `target`, so a def authored to travel (the owner's Deathfibrillator bolt) needs no per-item
  // flag to start from the button. A def that wants to play ON the target anchors its layers `target`.
  /**
   * CHOOSE ONE on an Equipment (owner ask 2026-08-31: *"we need to build prismpick the way it's stated. when
   * it's used it should open the choose one window"*). Present = using this Equipment opens the same Choose
   * One window a card does, and the branch the player picks supplies the effect instead of `effectId`.
   *
   * The card rule carries over unchanged: **the prompt commits nothing.** No Gold, no allowance, no trigger —
   * the activation is replayed from the top once a branch is picked, exactly as a deferred card play is, so
   * every consequence fires once and cancelling is a pure no-op.
   *
   * Gilding rides `gildedParams` per branch, the Equipment system's own channel — equipment factories ignore
   * the source's golden flag (see `equipmentBuffTarget`), and these branches reuse factories that do read it,
   * so the activation hands them a non-gilded self and lets the params carry it. One channel, not two.
   */
  chooseOne?: readonly EquipmentChoice[];
}

/** One branch of an Equipment's Choose One. Same shape as a card's, minus the card. */
export interface EquipmentChoice {
  /** Printed on the option in the picker, as the player reads it. */
  text: string;
  /** The Gilded wording. Absent = the plain text is shown for a Gilded source too. */
  goldenText?: string;
  /** The recruit factory this branch resolves through. */
  effectId: string;
  params?: Record<string, number | string>;
  gildedParams?: Record<string, number | string>;
}

/**
 * BLOODPOT — the reference Equipment (owner handoff: "Implement only Alchemist Frank as the reference card").
 * Deliberately the simplest shape that still exercises the whole system: a Gold cost, a friendly target, a
 * Gilded upgrade, and a plain stat grant whose result is trivially assertable.
 */
export const BLOODPOT: EquipmentDefinition = {
  id: 'bloodpot',
  name: 'Bloodpot',
  text: 'Give a friendly minion **+3/+3**.',
  goldenText: 'Give a friendly minion **+6/+6**.',
  baseCost: 1,
  targetMode: 'friendly',
  effectId: 'equipmentBuffTarget',
  params: { attack: 3, health: 3 },
  gildedParams: { attack: 6, health: 6 },
  useFxId: 'bloodpot',
  useSfxId: 'bloodpot',
};

/**
 * TITAN HAMMER — the second Equipment (owner 2026-08-28), and the first to prove the SELECTOR: two Equipment
 * held at once is what the swap control, the board-order fallback and last-used restoration exist for.
 *
 * SETS stats rather than adding them, which is why it needs its own factory: a body hammered to 50/50 is
 * 50/50 whatever it was, so a 2/1 and a 40/40 end up identical. Gilding doubles the printed numbers, the
 * gilding baseline.
 */
export const TITAN_HAMMER: EquipmentDefinition = {
  id: 'titan_hammer',
  name: 'Titan Hammer',
  text: "Set a friendly minion's stats to **50/50**.",
  goldenText: "Set a friendly minion's stats to **100/100**.",
  baseCost: 3,
  targetMode: 'friendly',
  effectId: 'equipmentSetStats',
  params: { attack: 50, health: 50 },
  gildedParams: { attack: 100, health: 100 },
  useFxId: 'titan-hammer',
  useSfxId: 'titanhammer',
};

/**
 * BLAST PUMP — Blast Surveyor's Equipment (set-3 Kobold roster, 2026-08-30).
 *
 * An EQUIPMENT SPELL: it casts `rubyblast`, a token Shop spell whose text is exactly this payload ("Cast a Ruby
 * on all of your minions", owner Ruby batch 2026-09-24; it cast the 2-Ruby `rubyexcavation` until then). Naming the spell rather than re-implementing the
 * effect is the whole point of the classification — the Rubies land through the real Shop-spell pipeline, so
 * the activation counts as a Shop spell cast and every cast-watcher sees it.
 *
 * `targetMode: 'none'` because the payload is board-wide; there is nothing to aim at.
 *
 * GILDED casts it TWICE rather than naming a bigger spell — two genuine casts, which is what golden means
 * everywhere else and what makes the printed "2 Rubies" on each minion true (1 + 1) without a second spell existing.
 */
export const BLAST_PUMP: EquipmentDefinition = {
  id: 'blast_pump',
  name: 'Blast Pump',
  // Owner Ruby batch 2026-09-24: "Cast a Ruby on all of your minions." Gilded casts 2 on each. The payload is the
  // token Shop spell `rubyblast` (1 Ruby on every minion), so the activation keeps its Equipment-Spell
  // classification; Gilded casts it twice.
  text: 'Cast a **Ruby** on all of your minions.',
  goldenText: 'Cast **2 Rubies** on all of your minions.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'equipmentCastSpell',
  // BOTH: `spellId` is the CLASSIFICATION (this Equipment is an Equipment Spell — see the field's doc), and
  // `params.spellId` is what the factory reads. They name the same spell and must stay in step; Blast Pump is
  // the first Equipment to use the classification at all, so this is the shape that establishes it.
  spellId: 'rubyblast',
  params: { spellId: 'rubyblast' },
  gildedParams: { spellId: 'rubyblast', count: 2 },
  // Authored by the owner in the FX tuner and published to `fx/defs/blast-pump.json` (2026-08-31), with a
  // clip to match. Named here rather than in the UI so the Equipment carries its own presentation.
  useFxId: 'blast-pump',
  useSfxId: 'blastpump',
};

/**
 * PRISMATIC PICK — Prismpick Artificer's Equipment (set-3 Kobold roster), and the first Equipment to open the
 * CHOOSE ONE window.
 *
 * The two branches are the set's Choose One theme pointed at itself: one hands you another fork to take, the
 * other makes the next fork you take pay both ways. `targetMode: 'none'` — neither branch aims at anything.
 *
 * `effectId` is never fired: the picked branch supplies the effect. It names the second branch's factory so
 * that a build which somehow reached the activation without a pick resolves to something coherent rather than
 * failing the unknown-effect guard.
 *
 * Gilded doubles both branches through `gildedParams` (2 cards / 2 charges), not through the source's golden
 * flag — see the `chooseOne` field's note.
 */
export const PRISMATIC_PICK: EquipmentDefinition = {
  id: 'prismatic_pick',
  name: 'Prismatic Pick',
  // Owner Ruby batch 2026-09-24: "Choose One: Discover a Ruby or your next Choose One card gains both effects." The
  // Discover offers 3 of the 5 special Rubies (Warding, Golden, Splintered, Ripple, Dark).
  // Owner rework 2026-10-22: "Choose One: Discover 2 Rubies or your next Choose One card gains both effects." Read
  // literally: TWO separate Ruby Discovers (each offers 3 of the 5 SPECIAL Rubies, never the plain one, owner ruling
  // 2026-10-22: "it's discovering a ruby which means it's of the random ruby types, this should also NOT discover a
  // regular ruby, only the special ones"). Gilded doubles it to 4. The Both branch is unchanged and still expires at
  // the turn boundary like every Choose-Both charge, so "this turn" stays printed (the 2026-09-24 quote omitted it
  // too, and the card has always said it).
  text: 'Choose One: **Discover 2 Special Rubies** or your next **Choose One** card this turn gains **both** effects.',
  goldenText: 'Choose One: **Discover 4 Special Rubies** or your next **2 Choose One** cards this turn gain **both** effects.',
  baseCost: 1,
  targetMode: 'none',
  effectId: 'grantChooseBothCharges',
  params: { count: 1 },
  gildedParams: { count: 2 },
  // The authored def + clip the owner published 2026-08-31. For a Choose One Equipment these fire when the
  // PROMPT OPENS rather than when the activation resolves (owner: "this effect should play WHEN the choose
  // one happens ... on top of the choose one immediately"), which is also the only moment that reads as
  // pressing the Pick — by the time a branch resolves, the player is looking at its result. The def declares
  // `slot: 'above'` so it draws over the Choose One window instead of behind it.
  useFxId: 'prismatic-pick',
  useSfxId: 'prismaticpick',
  chooseOne: [
    {
      // Owner Ruby batch 2026-09-24 (was "Discover a Choose One card"): Discover one of the special Rubies.
      text: '**Discover 2 Special Rubies**.',
      goldenText: '**Discover 4 Special Rubies**.',
      effectId: 'discoverRuby',
      params: { count: 2 }, // owner 2026-10-22: 2 Discovers (was 1)
      gildedParams: { count: 4 },
    },
    {
      // ADDS charges (no `set`): "your NEXT Choose One card", on top of whatever a Dealer already armed.
      text: 'Your next **Choose One** card this turn gains **both** effects.',
      goldenText: 'Your next **2 Choose One** cards this turn gain **both** effects.',
      effectId: 'grantChooseBothCharges',
      params: { count: 1 },
      gildedParams: { count: 2 },
    },
  ],
};

/**
 * DUELING RUBETTA'S — Kaura L'roft's Equipment (set 3).
 *
 * One printed sentence, one factory (`equipmentRubyDuel`): the improve lands FIRST so the two Rubies it then
 * throws are minted at the new strength. That ordering is the card, not an implementation detail.
 *
 * `targetMode: 'none'` — it picks its own recipients (your end Kobolds), so there is nothing to aim.
 *
 * Gilding doubles both halves through `gildedParams`, the Equipment channel.
 */
export const DUELING_RUBETTAS: EquipmentDefinition = {
  id: 'dueling_rubettas',
  name: "Dual Rubetta's", // renamed from "Dueling Rubetta's" (owner 2026-09-11); id + sfx + fx ids kept
  // Owner rework 2026-09-18: the improve is +1/+1 (was +1/+2) and the sentence names BOTH ends explicitly.
  text: 'Improve your **Rubies** by **+1/+1** and cast a **Ruby** on your left-most and right-most **Kobold**.',
  goldenText: 'Improve your **Rubies** by **+2/+2** and cast **2 Rubies** on your left-most and right-most **Kobold**.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'equipmentRubyDuel',
  params: { attack: 1, health: 1, rubies: 1 },
  gildedParams: { attack: 2, health: 2, rubies: 2 },
  // The owner's authored def + clip (2026-09-01). It plays ON the Rubbetta targets, alongside the standard
  // Ruby-application cue rather than instead of it — the Rubies are still Rubies.
  useFxId: 'dueling-rabettas',
  useSfxId: 'duelingrubettas',
};

/**
 * POURMAN'S KEG — Pourman's Equipment (set-3 Dwarf roster, 2026-09-09): cast a RANDOM Dwarven Ale.
 *
 * Not an Equipment SPELL in the `spellId` sense — there is no single named spell to classify it by — but the
 * factory still routes the pick through `castSpell`, the real Shop-spell pipeline, so the Ale counts as a cast,
 * takes Edward Keg-hands' extra trigger, pays the Ale runes and wakes every cast-watcher exactly as a hand-cast
 * Ale does. Every Ale is untargeted, so `targetMode: 'none'`. Gilded casts two (two GENUINE casts).
 */
export const POURMANS_KEG: EquipmentDefinition = {
  id: 'pourmans_keg',
  name: "Pourman's Keg",
  text: 'Cast a random **Dwarven Ale**.',
  goldenText: 'Cast **2 random Dwarven Ales**.',
  baseCost: 1,
  targetMode: 'none',
  effectId: 'equipmentCastRandomAle',
  params: { count: 1 },
  gildedParams: { count: 2 },
};

/**
 * POURMAN'S KEG, SEASON 1 (set 6, owner planner 2026-12-21: "Equip Pourman's Keg (1): get a random Dwarven Ale"). The
 * Season 1 Pourman fork's Keg: the Ale goes to your HAND instead of being cast, so it is a card gained (Gangplank hears
 * it) and Edward Keg-hands' from-hand double applies when you cast it. `grantRandomAle`, the Doubletap Brewer / Brunni
 * grant (the run's Ale pool, seeded). That factory multiplies by the source body's gilding, so `gildedParams` restates
 * the plain count (the Enlistment convention): a Gilded Pourman's Keg gets 2. Wears the Keg's icon (`equipmentArtFor`).
 */
export const S6_POURMANS_KEG: EquipmentDefinition = {
  id: 's6_pourmans_keg',
  name: "Pourman's Keg",
  text: 'Get a random **Dwarven Ale**.',
  goldenText: 'Get **2 random Dwarven Ales**.',
  baseCost: 1,
  targetMode: 'none',
  effectId: 'grantRandomAle',
  params: { count: 1 },
  gildedParams: { count: 1 },
};

/**
 * THYMEPIECE — Thymes's Equipment (set-3 Dwarf roster; reworked by the owner 2026-10-21, was a −1 Gold card
 * discount): cards sell for +1 Gold for the next 8 SECONDS (gilded: the same +1 for 16 seconds).
 *
 * The only Equipment that reads the clock. The window runs on the recruit TURN CLOCK — it pauses whenever the
 * clock pauses (a Discover, a Choose One, an aim, hero select) and replays from the recorded actions — and every
 * sale made while it is open pays +1 on top of every other sell value (`sellValueOf`). An Amplified activation
 * doubles the seconds. See `RunState.sellBonusWindow` for the mechanism.
 */
export const THYMEPIECE: EquipmentDefinition = {
  id: 'thymepiece',
  name: 'Thymepiece',
  text: 'Cards **Sell** for **+1** Gold for the next **8 seconds**.',
  goldenText: 'Cards **Sell** for **+1** Gold for the next **16 seconds**.',
  baseCost: 3,
  targetMode: 'none',
  effectId: 'equipmentSellBonusWindow',
  params: { amount: 1, seconds: 8 },
  gildedParams: { amount: 1, seconds: 16 },
  // The owner's clip (2026-09-09). No authored def yet — the slot plays the clip alone until one is published.
  useSfxId: 'thymepiece',
};

/**
 * COFFIN FLOP — Robinson's Equipment (set-3 Undead roster, 2026-09-09): Discover an Undead minion, at the tavern
 * tier. `battlecryDiscoverMinion` is the Sea Urchin factory — it queues a real Discover from the run's pinned
 * pool, so the offer is exactly what a Shout would show. No target to aim.
 */
export const COFFIN_FLOP: EquipmentDefinition = {
  id: 'coffin_flop',
  name: 'Coffin Flop',
  text: 'Discover an **Undead** minion.',
  goldenText: 'Discover an **Undead** minion, twice.',
  baseCost: 3,
  targetMode: 'none',
  effectId: 'battlecryDiscoverMinion',
  params: { tribe: 'undead' },
  gildedParams: { tribe: 'undead', count: 2 },
};

/**
 * DEATHFIBRILLATOR — EMS's Equipment (set-3 Undead roster, 2026-09-09): give a target Undead Rise, then destroy
 * it. The body returns through the shop's death sequence (R-RISE-02) with its Echo fired — a paid, aimed
 * "trigger this Echo and keep the body". Aimed at a non-Undead it does nothing (the picker is tribe-blind).
 * Gilded (nothing here can double): 2 charges each turn, and it costs 1 less (owner 2026-12-24, the Loupe precedent).
 */
export const DEATHFIBRILLATOR: EquipmentDefinition = {
  id: 'deathfibrillator',
  name: 'Deathfibrillator',
  text: 'Give a target **Undead** **Rise**, then destroy it.',
  goldenText: 'Give a target **Undead** **Rise**, then destroy it. Can be used **twice** per turn.',
  baseCost: 3,
  gildedCost: 2, // owner 2026-12-24
  gildedCharges: 2, // owner 2026-12-24
  targetMode: 'friendly',
  effectId: 'equipmentRiseThenDestroy',
  params: { tribe: 'undead' },
  // The owner's authored def + clip (re-authored 2026-09-12 as a TRAVEL bolt: it leaves the Equipment button and
  // strikes the aimed body, then detonates there). `source` is the slot, `target` the body — the one shape.
  useFxId: 'deathfibrillator',
  useSfxId: 'deathfibrillator',
};

/**
 * MAGNIFYING GLASS — Inspector Pell's Equipment (set-3 Neutral roster, 2026-09-09): mint two Clues into hand
 * (`cards/set3/handSpells.ts`). Untargeted. The factory multiplies by the SOURCE's gilding, so a gilded Pell
 * mints four with the same params — `gildedParams` restates them only so the entry reads complete.
 */
export const MAGNIFYING_GLASS: EquipmentDefinition = {
  id: 'magnifying_glass',
  name: 'Magnifying Glass',
  text: 'Get **2 Clues**.',
  goldenText: 'Get **4 Clues**.',
  baseCost: 1,
  targetMode: 'none',
  effectId: 'battlecryGetHandSpell',
  params: { cardId: 'clue', count: 2 },
  gildedParams: { cardId: 'clue', count: 2 },
};

/**
 * WHIPLASS-O — Highway Hustler's Equipment (set-3 Neutral roster, 2026-09-09): steal the highest-Tier minion in
 * the Shop into your hand. Untargeted (the pick is a rule, not a choice). `pick: 'highestTier'` is read by the
 * shared `stealTavernMinion`; ties go to the left-most offer. A gilded Hustler steals two (`gildedParams`).
 */
export const WHIPLASSO: EquipmentDefinition = {
  id: 'whiplasso',
  name: 'Whiplass-o',
  text: 'Steal the highest-Tier minion in the Shop.',
  goldenText: 'Steal the **2** highest-Tier minions in the Shop.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'stealTavernMinion',
  params: { pick: 'highestTier', count: 1 },
  gildedParams: { pick: 'highestTier', count: 2 },
};

/**
 * SPIRITBINDER (named 'Spiritbringer' until 2026-09-13; id unchanged) — Bondweaver Shaman's Equipment (set-3
 * Spirit roster, 2026-09-09): a RANDOM Spirit on the board and a random Spirit in hand each get +6/+6. Gilded:
 * +12/+12. Untargeted since 2026-09-14 — the targeted version let the player aim it at a NON-Spirit (the target
 * mode was `friendly`, never tribe-checked; owner bug report), so it now picks its own recipients like Tidebud.
 */
export const SPIRITBRINGER: EquipmentDefinition = {
  id: 'spiritbringer',
  name: 'Spiritbinder',
  text: 'Give a random Spirit on your board and in your hand **+6/+6**.',
  goldenText: 'Give a random Spirit on your board and in your hand **+12/+12**.',
  baseCost: 2,
  targetMode: 'none',
  // The owner's beam (2026-09-22): it leaves the slot and lands on the BOARD Spirit this fire chose. The HAND
  // Spirit keeps the generic hand-buff pop, which is a pure render diff and owes nothing to this channel.
  useFxId: 'spiritbinder',
  useFxTargetsBuffed: true,
  effectId: 'equipmentBuffRandomTribeBoardAndHand',
  params: { tribe: 'spirit', attack: 6, health: 6 },
  gildedParams: { tribe: 'spirit', attack: 12, health: 12 },
};

/**
 * REVELMAKER — Spirit Artificer's Equipment (set-3 Spirit roster, 2026-09-09): a random Reveler to hand;
 * gilded hands out two. The factory multiplies by the SOURCE's gilding, so the params restate the count.
 */
export const REVELMAKER: EquipmentDefinition = {
  id: 'revelmaker',
  name: 'Revelmaker',
  text: 'Get a random **Reveler**.',
  goldenText: 'Get **2** random **Revelers**.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'battlecryGrantRandomReveler',
  params: { count: 1 },
  gildedParams: { count: 1 },
  // Owner-authored 2026-09-22: warm shards and a ring off the Equipment button as the Reveler is handed out.
  useFxId: 'revelmaker',
};

/**
 * COMET — Orrery Artificer's Equipment (set-3 Celestials, 2026-09-11): your next spell casts 2 additional times.
 * The same charge Nimbus banks (`nextSpellExtraCasts`, additive), so it stacks with a Nimbus and is spent by the
 * next real Shop-spell cast. A gilded Artificer's Comet banks 4.
 */
export const COMET: EquipmentDefinition = {
  id: 'comet',
  name: 'Comet',
  text: 'Your next spell cast from hand casts **2** additional times.',
  goldenText: 'Your next spell cast from hand casts **4** additional times.',
  baseCost: 3,
  targetMode: 'none',
  effectId: 'equipmentExtraNextSpellCasts',
  params: { extra: 2 },
  gildedParams: { extra: 4 },
  // Owner-authored 2026-09-22: three shard bursts off the Equipment button with a swoosh. Untargeted, so the
  // `use` cue carries no target and every `source`-anchored burst fires at the slot-button centre.
  useFxId: 'comet',
};

/**
 * STELLAR LENS — Lens Grinder's Equipment (set-3 Celestials, 2026-09-12): "this shop" +10/+10 — the offers standing
 * in the row right now (Apples' vocabulary, owner 2026-07-25), baked per offer, so the Starform keeps it through
 * the next refresh and everything else loses it. Untargeted. A gilded Grinder's Lens gives +20/+20 (`gildedParams`
 * — the factory reads params only: an Equipment activation passes the real source, so a golden-aware factory would
 * double it twice).
 */
export const STELLAR_LENS: EquipmentDefinition = {
  id: 'stellar_lens',
  name: 'Stellar Lens',
  // 2026-09-14 (owner): creates the token first (a no-op with one out), then this shop +7/+7 (was a bare +10/+10).
  // 2026-10-07 (owner): +5/+5, gilded +10/+10.
  text: 'Create a **Starform**, then give **this shop +5/+5**.',
  goldenText: 'Create a **Starform**, then give **this shop +10/+10**.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'equipmentCreateStarformThenBuffThisShop',
  params: { attack: 5, health: 5 },
  gildedParams: { attack: 10, health: 10 },
  // Owner-authored 2026-09-22: a camera-wide star flare as the lens fires. Camera-anchored, so it reads as the
  // shop itself lighting up rather than a spark on the button.
  useFxId: 'stellar-lens',
};

/**
 * STAR DESTROYER — the Starform's own Equipment (owner rule C, 2026-09-13). Granted by the STARFORM OFFER, not by
 * a board minion: it appears the moment a Starform is created and leaves the rail the moment the token is gone
 * (`syncStarDestroyer` in `sim/equipment.ts`; a new token re-grants it). Standard in every other respect — the
 * rail, the selector, its own once-per-turn charge, the shared bonus pool. Gilding does not apply (no source body).
 *
 * Activation is THE SILENT EXIT: the offer leaves the Shop and nothing else happens — no consume, no collapse, no
 * `starformRemoved` (Zenith does NOT re-create), no `starformGained`, not a minion bought, no pull FX. `useFxId` /
 * `useSfxId` deliberately unset (none authored). Icon: ART_PENDING (the button falls back to its glyph).
 */
export const STAR_DESTROYER: EquipmentDefinition = {
  id: 'star_destroyer',
  name: 'Star Destroyer',
  text: 'Remove your **Starform** from the Shop.',
  baseCost: 0,
  targetMode: 'none',
  effectId: 'equipmentRemoveStarform',
};

/**
 * CALIBRATION WRENCH — Calibration Master's Equipment (set-3 Neutral roster, owner handoff 2026-09-18): "your
 * next Equipment activation is Amplified."
 *
 * Rides the EXISTING Amplified machinery rather than a parallel one: the engine keys Amplified stacks BY
 * EQUIPMENT ID (`PlayerEquipmentState.amplified`, consumed at activation by `consumeAmplified`), but the Wrench
 * does not know which Equipment the player will press next — so it banks a PENDING count on the same state
 * (`calibrationPending`, `armCalibration`) and the reducer's activation reads it exactly where it reads the
 * per-id stack: an activation of any Equipment OTHER THAN THE WRENCH that is not already Amplified by its own
 * stack spends one pending count and triggers twice. The pending count survives the Start-of-Turn rebuild
 * the way Amplified stacks do (it is Amplification, so it carries), and the slot paints the blue charge for
 * every held Equipment it would apply to (`equipmentWillAmplify`). The Wrench can never Amplify itself.
 *
 * Gilded arms TWO (the next two activations) through `gildedParams` — the Equipment channel.
 */
export const CALIBRATION_WRENCH: EquipmentDefinition = {
  id: 'calibration_wrench',
  name: 'Calibration Wrench',
  text: 'Your next **Equipment** activation is **Amplified**.',
  goldenText: 'Your next **2 Equipment** activations are **Amplified**.',
  baseCost: 1,
  targetMode: 'none',
  effectId: 'equipmentCalibrate',
  params: { count: 1 },
  gildedParams: { count: 2 },
};

/**
 * ── RUNE-OWNED EQUIPMENT (owner batch 2026-10-07) ────────────────────────────────────────────────────────
 * The two below are granted by a RUNE, not a minion (`runeEquip` reward): owning the rune holds the Equipment for
 * the rest of the run, re-granted at every Start-of-Turn rebuild (`RunState.runeEquipment`). They obey every other
 * Equipment rule unchanged — one own charge a turn, the shared bonus pool, the cost reductions, Amplified. A rune is
 * never gilded, so neither has a Gilded wording. Icons wired 2026-10-07 (`art/equipment/dragons_egg`, `spell_generator`).
 */

/** DRAGON'S EGG — Rune of the Dragon's Egg: Discover a Dragon at the tavern tier. The Coffin Flop shape: the shared
 *  `battlecryDiscoverMinion` queues a real Discover from the run's pinned pool. */
export const DRAGONS_EGG: EquipmentDefinition = {
  id: 'dragons_egg',
  name: "Dragon's Egg",
  text: 'Discover a **Dragon**.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'battlecryDiscoverMinion',
  params: { tribe: 'dragon' },
};

/** SPELL GENERATOR — Rune of the Wise Armory: raise the run's spell power (`spellBonus`, the Cinderwing / Bubble
 *  Crown channel) by +1/+1, then hand over a random STAT-GRANTING Shop spell (`isStatGrantingSpell`, the one
 *  category every "random spell that gives stats" reads) from the run's spell pool at or below the tavern tier. The
 *  spell lands AFTER the improve, so it arrives already reading the new spell power. */
export const SPELL_GENERATOR: EquipmentDefinition = {
  id: 'spell_generator',
  name: 'Spell Generator',
  text: 'Give your spells **+1/+1** and get a random spell that gives stats.',
  baseCost: 2, // owner 2026-10-07 (PR #1972 review): 3 → 2; the rune itself stays 3 Gold
  targetMode: 'none',
  effectId: 'equipmentSpellPowerAndStatSpell',
  params: { attack: 1, health: 1, count: 1 },
  // The owner's authored def (FX Workbench export 2026-10-07): smoke + two bursts, 600 ms, anchored `target`. An
  // untargeted Equipment plays its def ON the slot (target = the slot), so it blooms on the button when pressed.
  useFxId: 'spell-generator-activate',
};

/** JAR OF SECRETS — Shush's Equipment (Set 3 Dragons, owner 2026-10-14): "Equip: Jar of Secrets (2): Get 3 random
 *  Whispers." The "(2)" is the Gold cost (`baseCost`), the convention every Equip card prints; one use per turn, like
 *  every Equipment. Three seeded draws from the whole Whisper pool (`grantRandomWhispers` over `WHISPER_IDS`), each a
 *  normal Whisper (fades at End of Turn, live value). Gilded (judgement call, flagged): the same three draws, as GILDED
 *  Whispers (double value and improve), the Whisper convention for a Gilded source, carried through `gildedParams`. */
export const JAR_OF_SECRETS: EquipmentDefinition = {
  id: 'jar_of_secrets',
  name: 'Jar of Secrets',
  text: 'Get **3** random **Whispers**.',
  goldenText: 'Get **3** random **Gilded Whispers**.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'grantRandomWhispers',
  params: { count: 3, mult: 1 },
  gildedParams: { count: 3, mult: 2 },
};

/** ROYAL EDICT — Vellum's Equipment (Set 3 Dragons, T7, owner 2026-10-23): "Equip Royal Edict (2): Improve your Shop
 *  spells by +2/+2. Your next 3 spells cast from hand this turn cast an additional time."
 *  · The improve is the run's spell power (`spellBonus`, the Adeptus / Spell Generator channel: "your Shop spells").
 *  · The cast half banks `count` EDICT CHARGES (`RunState.edictCharges`): each of the next `count` spells cast from
 *    hand this turn casts `extra` additional times (ADDED, like Comet / Nimbus, the "additional time" vocabulary), one
 *    charge spent per hand cast, read and spent by exactly the cast sites that read and spend Comet's charge (Shop
 *    spells, Rubies, aimed Clue-class Gifts, Whispers that multicast). Unspent charges expire at the turn boundary.
 *  Gilded: +4/+4 and **2** additional times per charge (the "additional time" gilding rule).
 *  OWNER BALANCE 2026-12-11: "your next shop spell casts twice" (it was the next 3 spells). ONE charge, and only a Shop
 *  spell reads or spends it: a Ruby or a Whisper cast first leaves it banked. The older lines above describe the
 *  channel; the count and the Shop-spell gate are these. */
export const ROYAL_EDICT: EquipmentDefinition = {
  id: 'royal_edict',
  name: 'Royal Edict',
  text: 'Improve your **Shop spells** by **+2/+2**. Your next **Shop spell** this turn casts twice.',
  goldenText: 'Improve your **Shop spells** by **+4/+4**. Your next **Shop spell** this turn casts **3** times.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'equipmentRoyalEdict',
  params: { attack: 2, health: 2, count: 1, extra: 1 },
  gildedParams: { attack: 4, health: 4, count: 1, extra: 2 },
};

/** ROYAL EDICT, SEASON 1 (owner planner 2026-12-21): the Season 1 Vellum fork's Equipment (`s6_d3_vellum`). The same
 *  effect as `ROYAL_EDICT`, cheaper and bigger: "Equip Royal Edict (1): Improve your Shop spells by +3/+3. Your next
 *  Shop spell this turn casts twice." Gilded keeps the shipped gilding rule (double the improve, 2 additional times).
 *  A separate def so the shipped Vellum stays exactly as it is. */
export const ROYAL_EDICT_S6: EquipmentDefinition = {
  ...ROYAL_EDICT,
  id: 's6_royal_edict',
  text: 'Improve your **Shop spells** by **+3/+3**. Your next **Shop spell** this turn casts twice.',
  goldenText: 'Improve your **Shop spells** by **+6/+6**. Your next **Shop spell** this turn casts **3** times.',
  baseCost: 1,
  params: { attack: 3, health: 3, count: 1, extra: 1 },
  gildedParams: { attack: 6, health: 6, count: 1, extra: 2 },
};

/** GOLD GIFTER — the Gold Gifts Duos rune (owner design 2026-10-30, R-DUOS-RUNES-01): "Equip Gold Gifter (1): Give your
 *  teammate 3 gold." The "(1)" is the Gold cost (the Equip convention); one use per turn like every Equipment. The Gold
 *  rides the team channel (`giftTeammateGold`, landed by the teammate's run, a Gold gain like any other). Never gilded
 *  (a rune grants it). An Amplified use triggers twice: 6 Gold. */
export const GOLD_GIFTER: EquipmentDefinition = {
  id: 'gold_gifter',
  name: 'Gold Gifter',
  text: 'Give your teammate **3 Gold**.',
  baseCost: 1,
  targetMode: 'none',
  effectId: 'giftTeammateGold',
  params: { amount: 3 },
};

/**
 * -- CASCADES, DWARVES + KOBOLDS (owner roster 2026-11-29) ---------------------------------------------------
 * Three untargeted Equipment. An activation passes the real source body, and the two grant factories below multiply by
 * that body's own gilding, so `gildedParams` restates the plain count (the Magnifying Glass / Revelmaker convention).
 */

/** ENLISTMENT: Recruiter's Equipment. Discover a Dwarf at or below your Shop Tier (owner planner 2026-12-23; it was a random
 *  Dwarf). The Call of the Wild shape. Gilded: two Discovers. */
export const ENLISTMENT: EquipmentDefinition = {
  id: 'enlistment',
  name: 'Enlistment',
  text: '**Discover** a **Dwarf**.',
  goldenText: '**Discover 2 Dwarves**.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'battlecryDiscoverMinion',
  params: { tribe: 'dwarf' },
  gildedParams: { tribe: 'dwarf', count: 2 },
};

/** CHISEL: Jeweler's Equipment. Four plain Rubies at the run's live Ruby strength (`getRubies`). Gilded: eight. */
export const CHISEL: EquipmentDefinition = {
  id: 'chisel',
  name: 'Chisel',
  text: 'Get **4 Rubies**.',
  goldenText: 'Get **8 Rubies**.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'getRubies',
  params: { count: 4 },
  gildedParams: { count: 4 },
};

/** LOUPE: Lapidary's Equipment. Every PLAIN Ruby in your hand becomes a Special Ruby, each drawn separately on the run
 *  cursor, keeping the strength it had. Gilded (a "become" cannot double): the same, then `bonus` more Special Rubies, and it
 *  costs 1 instead of 2 and has 2 charges each turn (owner 2026-12-17). */
export const LOUPE: EquipmentDefinition = {
  id: 'loupe',
  name: 'Loupe',
  text: 'The **Rubies** in your hand become **Special Rubies**.',
  goldenText: 'The **Rubies** in your hand become **Special Rubies**. Get a **Special Ruby**. Can be used **twice** per turn.',
  baseCost: 2,
  gildedCost: 1, // owner 2026-12-17
  gildedCharges: 2, // owner 2026-12-17: "give gilded loupe 2 charges too"
  targetMode: 'none',
  effectId: 'equipmentRubiesBecomeSpecial',
  params: { bonus: 0 },
  gildedParams: { bonus: 1 },
};

/**
 * ── CASCADES, BEASTS (owner design 2026-11-29) ───────────────────────────────────────────────────────────
 * Four Equipment for the Cascades Beasts (`cards/set5/beasts.ts`, `SET5_BEASTS`). None has an authored use def or
 * clip yet, so each plays the generic Equipment cue. The three aimed ones are the first to gate their aim by type
 * (`targetTribe`); the Culling Knife is the first with a random second body (`randomSecond`).
 */

/** TREAT BAG — Fetch's Equipment: "Give a friendly Beast +4/+3. Repeat for every Beast you played this turn." One
 *  grant, then one more per Beast played this turn (separate buff instances, the "give. Repeat for every" shape; the
 *  count is `playedThisTurnFor`, the one counting function). Fetch may feed itself? No: R-TARGET-03 holds (never the
 *  granting body). Gilded doubles the grant; the repeat count is the same. */
export const TREAT_BAG: EquipmentDefinition = {
  id: 'treat_bag',
  name: 'Treat Bag',
  text: 'Give a friendly **Beast** **+4/+3**. Repeat for every **Beast** you played this turn.',
  goldenText: 'Give a friendly **Beast** **+8/+6**. Repeat for every **Beast** you played this turn.',
  baseCost: 1,
  targetMode: 'friendly',
  targetTribe: 'beast',
  aimPrompt: ['Select a Beast to buff'],
  effectId: 'equipmentBuffTribeTargetPerPlayed',
  params: { tribe: 'beast', attack: 4, health: 3 },
  gildedParams: { tribe: 'beast', attack: 8, health: 6 },
};

/** LEASH — Houndmaster's Equipment: "Return a friendly Beast to your hand. It gains +3/+3." The body goes back whole
 *  (buffs, Gilding, keywords, the Second Draft rule) and takes the buff as a hand card, so replaying it fires its
 *  Shout again and counts as a Beast played. Refused with a full hand. Gilded doubles the buff. */
export const LEASH: EquipmentDefinition = {
  id: 'leash',
  name: 'Leash',
  text: 'Return another friendly non-Gilded **Beast** to your hand. It gains **+3/+3**.',
  goldenText: 'Return another friendly non-Gilded **Beast** to your hand. It gains **+6/+6**.',
  baseCost: 1, // owner balance 2026-12-15 (was 3 since 2026-12-11, 2 before)
  targetMode: 'friendly',
  targetTribe: 'beast',
  targetNotGolden: true, // owner 2026-12-15
  neverItsGranter: true, // owner 2026-12-15: "Leash can't pick its own minion"
  needsHandRoom: true,
  aimPrompt: ['Select another non-Gilded Beast to return to your hand'],
  effectId: 'equipmentReturnToHandBuff',
  params: { tribe: 'beast', attack: 3, health: 3 },
  gildedParams: { tribe: 'beast', attack: 6, health: 6 },
};

/** CULLING KNIFE — Umbra's Equipment: "Destroy a friendly non-Beast and give its stats to a random Beast."
 *  OWNER BALANCE 2026-12-15: the heir is a RANDOM friendly Beast (`randomSecond` + `randomSecondTribe`), one seeded pick
 *  per activation. The pick is never the granting Umbra (R-TARGET-03: a random pick never lands on its source), so it
 *  needs ANOTHER Beast on your board; with none the aim is not legal and nothing is paid. The notes below are the history.
 *  Was (2026-12-10): "Destroy a friendly non-Beast. Give its stats to Umbra."
 *  OWNER REWORK 2026-12-10 ("choose a friendly non-beast. give its stats to a pack elder"; it was: destroy a Beast, a
 *  random other minion takes the stats). ONE aim: a friendly minion that is NOT a Beast (`targetNotTribe`; an All-types
 *  minion is a Beast, so it is never a legal aim). The heir is the granting Umbra (`heir: 'source'`); when that
 *  body is gone (a fire outside the slot) it is the left-most other Umbra on your board, and with none nothing
 *  fires. The heir takes the aim's CURRENT Attack and Health, then the aim dies a real Shop death (the
 *  Deathfibrillator path: its Echo fires, death watchers hear it, a Rise or Rebirth body returns). Gilded gives
 *  double the stats (`mult`). */
export const CULLING_KNIFE: EquipmentDefinition = {
  id: 'culling_knife',
  name: 'Culling Knife',
  text: 'Destroy a friendly non-**Beast** and give its stats to a random **Beast**.',
  goldenText: 'Destroy a friendly non-**Beast** and give **double** its stats to a random **Beast**.',
  baseCost: 3,
  targetMode: 'friendly',
  targetNotTribe: 'beast',
  randomSecond: 'friendly',
  randomSecondTribe: 'beast',
  // The granting Umbra may be the random Beast (owner 2026-12-21: "Umbra can take them"), so the Knife always has
  // an heir while Umbra stands.
  mayTargetSelf: true,
  aimPrompt: ['Select a non-Beast to destroy'],
  effectId: 'equipmentDestroyGiveStats',
  params: { notTribe: 'beast', mult: 1 },
  gildedParams: { notTribe: 'beast', mult: 2 },
};

/** CALL OF THE WILD — Beastmaster's Equipment: "Discover a Beast." The Coffin Flop shape (the shared
 *  `battlecryDiscoverMinion`), at or below your Shop tier like any Discover (owner balance 2026-12-10; it was pinned
 *  to exactly Tier 6). Gilded Discovers twice. */
export const CALL_OF_THE_WILD: EquipmentDefinition = {
  id: 'call_of_the_wild',
  name: 'Call of the Wild',
  text: '**Discover** a **Beast**.',
  goldenText: '**Discover 2 Beasts**.',
  baseCost: 2, // owner balance 2026-12-10 (was 3; planner balance 2026-12-01 before that, was 1)
  targetMode: 'none',
  effectId: 'battlecryDiscoverMinion',
  params: { tribe: 'beast' },
  gildedParams: { tribe: 'beast', count: 2 },
};

/**
 * ── CASCADES, DEMONS + DRAGONS (owner batch 2026-11-29) ──────────────────────────────────────────
 * Four Equipment for the new Cascades Equip minions. None has an authored use effect or clip yet.
 */

/** NAPKIN — Fine Dining's Equipment: "a friendly Demon Consumes a random minion in the Shop."
 *  OWNER BALANCE 2026-12-11 ("target a demon, it consumes a random minion in the shop"; it was: aim at a Shop minion
 *  (`targetMode: 'shop'`, which stays a general capability with no user), a random friendly Demon eats it). Aimed at a
 *  friendly DEMON (`targetTribe`), Fine Dining included (it is a Demon, often your only one; R-EQUIP-AIM-03). The
 *  meal is one seeded pick among the minions standing in the Shop (Soul Jar's body with `random: 1`). With no minion
 *  in the Shop it cannot be used, so nothing is spent (`needsShopMinion`). Gilded: the eater gains double the meal's
 *  stats (`times`, the Demon tribe's Gilded rider). */
export const NAPKIN: EquipmentDefinition = {
  id: 'napkin',
  name: 'Napkin',
  text: 'A friendly **Demon Consumes** a random minion in the Shop.',
  goldenText: 'A friendly **Demon Consumes** a random minion in the Shop and gains **double** its stats.',
  baseCost: 1,
  targetMode: 'friendly',
  targetTribe: 'demon',
  needsShopMinion: true,
  aimPrompt: ['Select a Demon to feed'],
  effectId: 'equipmentTargetConsumesShopAll',
  params: { times: 1, random: 1 },
  gildedParams: { times: 2, random: 1 },
};

/** SUMMONS — Soul Broker's Equipment: get a random Demon from the run's buyable pool, at or below the Shop tier (the
 *  shared `battlecryGainRandomMinion`, Haven Drake's factory). That factory multiplies by the SOURCE's gilding, so a
 *  Gilded Broker gets two with the same params (the Magnifying Glass shape). */
export const SUMMONS: EquipmentDefinition = {
  id: 'summons',
  name: 'Summons',
  text: 'Get a random **Demon**.',
  goldenText: 'Get **2** random **Demons**.',
  baseCost: 1, // owner planner 2026-12-23 (was 2)
  targetMode: 'none',
  effectId: 'battlecryGainRandomMinion',
  params: { tribe: 'demon', count: 1 },
  gildedParams: { tribe: 'demon', count: 1 },
};

/** SOUL JAR — Jargus's Equipment: "a friendly Demon Consumes every minion in the Shop." Aimed at a friendly DEMON
 *  (`targetTribe`), who eats every minion standing in the Shop when it fires, left to right (a minion that enters the
 *  row during the feast is not eaten). The Warden may be the eater (R-EQUIP-AIM-03: it is a Demon, and it is often
 *  your only one). Gilded: the eater gains double their stats. */
export const SOUL_JAR: EquipmentDefinition = {
  id: 'soul_jar',
  name: 'Soul Jar',
  text: 'A friendly **Demon Consumes** every minion in the Shop.',
  goldenText: 'A friendly **Demon Consumes** every minion in the Shop and gains **double** their stats.',
  baseCost: 4, // owner balance 2026-12-10 (was 3)
  targetMode: 'friendly',
  targetTribe: 'demon',
  effectId: 'equipmentTargetConsumesShopAll',
  params: { times: 1 },
  gildedParams: { times: 2 },
};

/** TEXTBOOK — Keeper Crumb's Equipment: "Discover a Shop spell." (Owner balance 2026-12-11; it was "Hoard": a Shop
 *  spell of EXACTLY your Shop tier. The id stays `hoard`: saved runs store ids.) The offer is this run's Shop spells
 *  at or below your Shop tier (`upTo`), like any Discover. Gilded: two Discovers. */
export const HOARD: EquipmentDefinition = {
  id: 'hoard',
  name: 'Textbook',
  text: '**Discover** a Shop spell.',
  goldenText: '**Discover** a Shop spell, twice.',
  baseCost: 1, // owner balance 2026-12-15 (was 2)
  targetMode: 'none',
  effectId: 'equipmentDiscoverShopSpellOfTier',
  params: { count: 1, upTo: 1 },
  gildedParams: { count: 2, upTo: 1 },
};

/** RECOLLECTION — Recaller's Equipment (owner balance 2026-12-11; Recaller was a Shout): "Get a copy of the last Shop
 *  spell you cast this turn. (Except Tune-Up)". Recaller's own copy body (`battlecryCopyCastSpell`, "last" = last THIS
 *  turn), on the Equipment channel: with no Shop spell cast yet this turn a use gets nothing. `except` names the one
 *  spell it never copies: Tune-Up refreshes this Equipment's charge, so copying it would never end. That factory
 *  multiplies by the SOURCE's gilding, so a Gilded Recaller gets two with the same params (the Summons shape).
 *  The Recollection RUNE is a different thing with the same name (End of Turn, the FIRST Shop spell). */
export const RECOLLECTION: EquipmentDefinition = {
  id: 'recollection',
  name: 'Recollection',
  text: 'Get a copy of the last **Shop spell** you cast this turn. (Except Tune-Up)',
  goldenText: 'Get **2** copies of the last **Shop spell** you cast this turn. (Except Tune-Up)',
  baseCost: 1,
  targetMode: 'none',
  effectId: 'battlecryCopyCastSpell',
  params: { which: 'last', count: 1, except: 'sp_tuneup' },
  gildedParams: { which: 'last', count: 1, except: 'sp_tuneup' },
};

/** CONTRACT — Mercenary's Equipment (Cascades, 2026-11-29): Discover a minion of a type you do not control, at the
 *  Shop tier. The Wayfinder Discover (`battlecryDiscoverMinion` with `tribe: 'uncontrolled'`): a spread across every
 *  run type absent from your board; with every type on your board it offers the All-types minions instead. Gilded:
 *  twice (the Coffin Flop convention). */
export const CONTRACT: EquipmentDefinition = {
  id: 'contract',
  name: 'Contract',
  text: 'Discover a minion of a type you do not control.',
  goldenText: 'Discover a minion of a type you do not control, twice.',
  baseCost: 2,
  targetMode: 'none',
  effectId: 'battlecryDiscoverMinion',
  params: { tribe: 'uncontrolled' },
  gildedParams: { tribe: 'uncontrolled', count: 2 },
};

/** CULLING KNIFE, SEASON 1 (owner planner 2026-12-21): the Season 1 Umbra fork's Equipment (`s6_b2_packelder`). "Destroy
 *  a friendly non-Beast and give its stats to your left-most Beast." The same aim (a non-Beast) and the same real Shop
 *  death as `CULLING_KNIFE`; the heir is no longer a seeded random Beast but the LEFT-MOST friendly Beast on the board
 *  (`heir: 'leftmost'`), the granting Umbra included when it is the left-most. No random pick, so no `randomSecond`.
 *  Gilded gives double the stats. A separate def so the shipped Umbra stays exactly as it is. */
export const CULLING_KNIFE_S6: EquipmentDefinition = {
  id: 's6_culling_knife',
  name: 'Culling Knife',
  text: 'Destroy a friendly non-**Beast** and give its stats to your left-most **Beast**.',
  goldenText: 'Destroy a friendly non-**Beast** and give **double** its stats to your left-most **Beast**.',
  baseCost: 2, // owner planner 2026-12-23 (was 3)
  targetMode: 'friendly',
  targetNotTribe: 'beast',
  aimPrompt: ['Select a non-Beast to destroy'],
  effectId: 'equipmentDestroyGiveStats',
  params: { notTribe: 'beast', mult: 1, heir: 'leftmost', heirTribe: 'beast' },
  gildedParams: { notTribe: 'beast', mult: 2, heir: 'leftmost', heirTribe: 'beast' },
};

/** POOP, Pupu's Equipment (Season 1 Beast, owner planner 2026-12-21): "Give a friendly Beast Taunt and Rise next
 *  combat." Aimed at a friendly Beast (`targetTribe`; Pupu itself is a legal aim, R-EQUIP-AIM-03). Both keywords are
 *  banked for the NEXT combat only, Last Stand's channel (`pendingCombatKeywords`). A keyword cannot double, so Gilded
 *  Pupu's Poop has 2 charges each turn instead (the Gilded Loupe precedent). */
export const POOP: EquipmentDefinition = {
  id: 's6_poop',
  name: 'Poop',
  text: 'Give a friendly **Beast** **Taunt** and **Rise** next combat.',
  goldenText: 'Give a friendly **Beast** **Taunt** and **Rise** next combat. Can be used **twice** per turn.',
  baseCost: 1,
  gildedCharges: 2,
  targetMode: 'friendly',
  targetTribe: 'beast',
  aimPrompt: ['Select a Beast to give Taunt and Rise'],
  effectId: 'equipmentGrantKeywordsNextCombat',
  params: { tribe: 'beast', keywords: 'T,R', label: 'Poop' },
  gildedParams: { tribe: 'beast', keywords: 'T,R', label: 'Poop' },
};

/** DISPERSE, Everything's Equipment (Season 1 rune reward, owner planner 2026-12-22): "Give a friendly minion this minion's
 *  stats." The aimed minion gains the granting body's CURRENT Attack and Health; the granter keeps its own ("it just
 *  grants stats to another minion"). The granter is a legal aim like any other (R-EQUIP-AIM-03). If it was sold this turn,
 *  its printed stats are given (`card`). Gilded: double. */
export const DISPERSE: EquipmentDefinition = {
  id: 's6_disperse',
  name: 'Disperse',
  text: "Give a friendly minion this minion's stats.",
  goldenText: "Give a friendly minion **double** this minion's stats.",
  baseCost: 3,
  targetMode: 'friendly',
  aimPrompt: ['Select a minion to give stats to'],
  effectId: 'equipmentGiveOwnStats',
  params: { mult: 1, card: 's6_n_everything' },
  gildedParams: { mult: 2, card: 's6_n_everything' },
};

/** SHRIEK, Elder Shrieker's Equipment (Season 1 rune reward, owner planner 2026-12-22): "Trigger your End of Turn
 *  effects." Djinni's power: every board minion's, then the rune and quest ones. With none to trigger it cannot be used
 *  (`needsEndOfTurn`), so no Gold is lost. Gilded: twice. */
export const SHRIEK: EquipmentDefinition = {
  id: 's6_shriek',
  name: 'Shriek',
  text: 'Trigger your **End of Turn** effects.',
  goldenText: 'Trigger your **End of Turn** effects **twice**.',
  baseCost: 3,
  targetMode: 'none',
  needsEndOfTurn: true,
  effectId: 'equipmentTriggerEndOfTurns',
  params: { times: 1 },
  gildedParams: { times: 2 },
};

/** SEASON 1 UNDEAD (owner planner 2026-12-21): the Robinson and EMS forks' Equipment, one Gold cheaper ("Equip Coffin Flop
 *  (2)", "Equip Deathfibrillator (2)"). The same effects; separate defs so the shipped cards stay exactly as they are. Each
 *  wears its base Equipment's icon (`equipmentArtFor`) and keeps its clip. */
export const COFFIN_FLOP_S6: EquipmentDefinition = { ...COFFIN_FLOP, id: 's6_coffin_flop', text: '**Discover** an **Undead** minion.', goldenText: '**Discover** an **Undead** minion, twice.', baseCost: 2 };
export const DEATHFIBRILLATOR_S6: EquipmentDefinition = { ...DEATHFIBRILLATOR, id: 's6_deathfibrillator', baseCost: 2, gildedCost: 1 };

/** SHARDCUTTER (Nexus x Ancient of Fortune, 2026-12-26): held for the run, granted by the Ancient. Discovers since 2026-12-27 (owner). */
export const SHARDCUTTER: EquipmentDefinition = {
  id: 'shardcutter',
  name: 'Shardcutter',
  text: '**Discover** a **Shard** for the Core.',
  baseCost: 1,
  targetMode: 'none',
  effectId: 'coreDiscoverShard',
  params: { count: 1 },
};

export const EQUIPMENT: readonly EquipmentDefinition[] = [BLOODPOT, TITAN_HAMMER, BLAST_PUMP, PRISMATIC_PICK, DUELING_RUBETTAS, POURMANS_KEG, THYMEPIECE, COFFIN_FLOP, DEATHFIBRILLATOR, MAGNIFYING_GLASS, WHIPLASSO, SPIRITBRINGER, REVELMAKER, COMET, STELLAR_LENS, STAR_DESTROYER, CALIBRATION_WRENCH, DRAGONS_EGG, SPELL_GENERATOR, JAR_OF_SECRETS, ROYAL_EDICT, GOLD_GIFTER,
  ENLISTMENT, CHISEL, LOUPE, // Cascades, Dwarves + Kobolds (2026-11-29)
  TREAT_BAG, LEASH, CULLING_KNIFE, CALL_OF_THE_WILD, // Cascades Beasts (owner 2026-11-29)
  NAPKIN, SUMMONS, SOUL_JAR, HOARD, // Cascades: Demons + Dragons (2026-11-29)
  CONTRACT, // Cascades, Neutrals (2026-11-29)
  RECOLLECTION, // Recaller, every set (owner balance 2026-12-11)
  S6_POURMANS_KEG, // Season 1 (set 6, dev only): the Pourman fork's Keg
  ROYAL_EDICT_S6, // Season 1 Vellum (owner planner 2026-12-21)
  CULLING_KNIFE_S6, POOP, // Season 1 Beasts: Umbra fork's Knife, Pupu (owner planner 2026-12-21)
  DISPERSE, SHRIEK, // Season 1 rune rewards: Everything, Elder Shrieker (owner planner 2026-12-22)
  SHARDCUTTER, // Nexus
  COFFIN_FLOP_S6, DEATHFIBRILLATOR_S6, // Season 1 Robinson / EMS (owner planner 2026-12-21)
];

export const EQUIPMENT_INDEX: Readonly<Record<string, EquipmentDefinition>> =
  Object.fromEntries(EQUIPMENT.map((e) => [e.id, e]));

/** The Equipment a card grants, or undefined. Resolved from the card's `equip` effect, so a card never has to
 *  restate the id anywhere else and the two can never disagree. */
export function equipmentOf(def: CardDef | undefined): EquipmentDefinition | undefined {
  const eff = def?.effects.find((e) => e.on === 'equip');
  const id = eff?.params?.equipmentId;
  return typeof id === 'string' ? EQUIPMENT_INDEX[id] : undefined;
}
