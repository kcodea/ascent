import type { Rng } from '../rng';
import { ALE_IDS, type BuffRider, type CardDef, type EffectDef, type TeamEffect } from '../types';
import { inRunTribes } from '../tribeGate';
import { defIsTribe } from '../combat/tribe';

/**
 * ── EFFECT ARENA (Step 1 spike — see docs/effect-arena-spec.md) ────────────────────────────────────────
 *
 * ONE implementation per effect, callable from either phase. An effect written against `EffectArena` runs in
 * combat through a `CombatContext`-backed adapter and in the shop through a `RunState`-backed adapter — the
 * same body, so the two phases can never drift apart and no disruptor card ever needs per-effect wiring.
 *
 * This file starts deliberately SMALL: the Step-1 RNG spike migrates exactly one rolling effect
 * (`deathrattleGrantWardRandom`) to prove the load-bearing property — that a migrated effect draws the same
 * random numbers, in the same order, in both phases, so pinned replays, `servedBoards` and the golden tests
 * all survive. Step 2 grows the interface (buff/summon/announce + the defer/no-op probes); nothing here is
 * final vocabulary.
 *
 * RNG contract: `rng()` returns the PHASE'S OWN stream — combat hands over its threaded instance, the shop
 * adapter wraps `state.rngCursor` (create → draw → write back per call; mulberry32's state round-trips
 * exactly, so per-call reconstruction is the same stream as one long-lived instance). An effect must draw
 * the same COUNT in the same ORDER as the implementations it replaces — that is what the spike verifies.
 */

/** The narrow view of a body that both phases' minion types already satisfy structurally —
 *  `Minion` (combat) and `BoardCard` (shop) are passed through UNWRAPPED; adapters cast back internally.
 *  `keywords` is readonly here: bodies never mutate state directly, only through arena verbs. */
export interface ArenaBody {
  uid: string;
  cardId: string;
  attack: number;
  health: number;
  keywords: readonly string[];
  golden?: boolean;
  /** Sergeant's per-instance HP-grant accrual — carried on both phases' bodies already. */
  hpGrantBonus?: number;
  /** Combat carries a separate max; the shop's printed health IS its max. Bodies read `maxHealth ?? health`. */
  maxHealth?: number;
  /** Choose One: which branch this instance became (display + gating). */
  chosenOption?: number;
  /** The per-instance improve tally several cards share (Guel / Spirit Pup / Groveweaver / Kennelmaster). */
  spellProgress?: number;
  /** The per-instance summon-accrual tally (Pack Leader / Mama Bear / the asym buffers). */
  summonBonus?: number;
  /** RALLY FAMILY — attacks this body has WITNESSED in the current dispatch (Crypt Drake's "every 2 ally
   *  attacks", Rouge Rogue's Imp tally). Per-fight in combat; the shop dispatcher scopes it to one End-of-Turn
   *  pass (see `fireRallies`) so a shop rally can never inherit last turn's count. */
  attackSeen?: number;
  /** RALLY FAMILY — Evolving Abomination's per-dispatch doubling counter (combat: `Minion.bredCount`, the
   *  Brood Matron per-fight cap; shop: cleared around each End-of-Turn pass, same rationale as `attackSeen`). */
  bredCount?: number;
  /** RALLY FAMILY — Sunmane Herald's per-instance accrued rally Attack (what this body passes on when it
   *  rallies). The escalation IS this number; it carries with the body in both phases. */
  rallySpreadAtk?: number;
  /** SC FAMILY — combat's live Ward flag (Mirrorhide's copy inherits it). Shop bodies carry the `DS`
   *  keyword instead and leave this undefined; adapters that can't express it simply ignore it. */
  divineShield?: boolean;
  /** SC FAMILY — combat's live Rise flag (spent Rise ≠ the printed `R` keyword). Shop: undefined. */
  rebornAvailable?: boolean;
}

export interface EffectArena {
  readonly phase: 'combat' | 'shop';
  /** The minion whose effect is firing. May be dead in combat (an Echo) — adapters don't filter it out of
   *  `friends()`; effect bodies exclude it by uid where the effect's text says "other". */
  self: ArenaBody;
  /** Living allies in BOARD ORDER (combat: `ctx.living(side)`; shop: `state.board`). Order is load-bearing:
   *  random picks index into this list, and both legacy implementations indexed board-ordered pools. */
  friends(): ArenaBody[];
  /** Whether `t` currently has a Ward. Phase-specific on purpose: combat reads the LIVE `divineShield` flag
   *  (a broken shield can be re-granted mid-fight), the shop reads the `DS` keyword. */
  hasShield(t: ArenaBody): boolean;
  grantShield(t: ArenaBody): void;
  /** Buff a body. The SOURCE label is the adapter's job — combat attributes by uid (the event log's format),
   *  the shop by display name (the inspect-breakdown's format) — so one body serves both ledgers unchanged. */
  buff(t: ArenaBody, attack: number, health: number, rider?: BuffRider): void;
  /** Raise the run's Ruby power (+atk/+hp per future Ruby). Adapters own the ledger: combat routes through
   *  its carry-back channel (`gainRubyBonus`), the shop raises `rubyBonus` AND buffs Rubies already in hand —
   *  each phase's legacy bookkeeping, unchanged. The body passes GOLDEN-MULTIPLIED amounts; adapters add none. */
  grantRubyPower(attack: number, health: number): void;
  /** The Rubies sitting ON a body — each phase's own per-instance ledger (combat: the carried 'Ruby' buff
   *  snapshot plus mid-fight `rubyGain`; shop: the 'Ruby' entry in the buff breakdown). */
  rubyTallyOf(t: ArenaBody): { attack: number; health: number };
  /** Summon ONE token, optionally with a keyword and/or explicit stats. Returns the body (undefined = board
   *  full). Explicit stats: combat folds them into the summon snapshot; the shop labels the above-base share
   *  as a Ruby buff and fires its onRubyPlayed watchers — each phase's legacy bookkeeping. */
  summonToken(tokenId: string, opts?: { attack?: number; health?: number; keyword?: string; keywords?: readonly string[]; golden?: boolean; charge?: boolean; rubyLabel?: boolean;
    /** SC FAMILY (Mirrorhide's copy): a wounded body's separate max. Combat folds it into the summon
     *  snapshot; the shop's printed Health IS its max, so the adapter ignores it. */
    maxHealth?: number;
    /** SC FAMILY: carry the live Ward/Rise FLAGS onto the copy (combat only — the shop reads keywords). */
    divineShield?: boolean; rebornAvailable?: boolean;
    /** Anvilshade: the token's Attack is at least this (it inherits the summoner's Attack when higher). Combat
     *  threads it through the summon itself, so extra copies of the summon (Genesis, Echo Warden) carry it too. */
    attackFloor?: number }): ArenaBody | undefined;
  /** Play `per` Rubies on a body — each phase's own ritual: combat routes through `playRubyOn` (rubyBonus +
   *  Deepdelve multiplier + the target's onRubyPlayed listeners); the shop applies `(1+rubyBonus)×per` as a
   *  'Ruby' buff and fires its watchers. */
  playRubiesOn(t: ArenaBody, per: number, permanent?: boolean): void;
  /** Rise (Reborn). Combat also reads the live `rebornAvailable` flag; the shop reads the keyword. */
  hasReborn(t: ArenaBody): boolean;
  grantReborn(t: ArenaBody): void;
  /** Does `t` belong to `tribe`? Adapters fold in tribe2 + universalTribe, each phase's own way. */
  isTribe(t: ArenaBody, tribe: string): boolean;
  /** Ruby STATS without the onRubyPlayed notification — the bounce primitive. The missing notification is
   *  the load-bearing no-rebounce guard: two adjacent Resonance Idols must not ping a Ruby forever.
   *  `grantKeyword` is the Ruby's keyword rider (a Warding Ruby's Ward): a hop resolves on its destination
   *  exactly as if the Ruby had been cast there, so the rider lands too — under the same Kobold gate as a direct
   *  landing (owner report 2026-09-23: a Warding Ruby bounced off the Idol onto a Kobold must grant it Ward). */
  /** `permanent` (combat): the hop inherits the landing's permanence (owner 2026-10-16). The Shop's Rubies always are. */
  gainRubyStats(t: ArenaBody, attack: number, health: number, grantKeyword?: string, permanent?: boolean): void;
  /** The nearest living neighbours (left, right) of a body. */
  neighboursOf(t: ArenaBody): ArenaBody[];
  /** Raise the run's MAXIMUM Gold. Combat routes through its carry-back channel (and logs the maxGold
   *  event for the replay); the shop raises `maxEmbers` directly. */
  grantMaxGold(amount: number): void;
  /** Bank `amount` Gold for the NEXT turn. Combat routes through the bonus-Gold carry-back (`grantBonusGold`); the
   *  shop adds to `bonusEmbersNextTurn` directly. */
  grantGoldNextTurn(amount: number): void;
  /** Is this body a Celestial? (A card-definition read; adapters own their card index access.) */
  isCelestial(t: ArenaBody): boolean;
  /** Is this body an Imp? */
  isImp(t: ArenaBody): boolean;
  /** Is this body Fodder (the FD keyword on its printed card)? */
  isFodder(t: ArenaBody): boolean;
  /** Raise the RUN-WIDE Imp aura (+atk/+hp on every Imp, present and future). Each adapter runs its whole
   *  legacy ritual: the shop's `buffImpsRunWide` (board + hand + the persistent aura); combat buffs the
   *  living Imps AND carries the aura back via `grantImpBuff` — so the body only states the amounts. */
  grantImpAura(attack: number, health: number): void;
  /** The current Imp aura (combat: the side's live aura; shop: `RunState.impBuff`). */
  impAura(): { attack: number; health: number };
  /** Echoes (Deathrattles) triggered so far — combat: the side's run-wide base + this fight's; shop: the
   *  run tally. Grim scales off this. */
  deathrattleTally(): number;
  /** Register a rest-of-combat tribe aura (friends of `tribe` summoned LATER also gain it). A shop no-op:
   *  there is no rest-of-combat in a shop, and the legacy shop half never registered one. */
  addTribeAura(tribe: string, attack: number, health: number): void;
  /** "Give all your <tribe> +A/+H" (owner rulings 2026-09-28, R-AURA-03). ONE rule, both phases, and NO run-wide
   *  aura. COMBAT: buff `targets` (the body's own membership pass) for the fight AND register a rest-of-combat aura
   *  per `auraTribes`, so later arrivals that fight inherit it; plain combat buffs, so nothing carries back unless
   *  the recipient keeps its combat stats (Engrave). SHOP / End of Turn: a normal permanent Shop buff on each
   *  target (the warband board, the `friends()` convention every "your Beasts" Shop grant uses); no aura. */
  buffAllOfTribe(targets: ArenaBody[], auraTribes: string[], attack: number, health: number): void;
  /** Permanently buff a CARD TYPE run-wide (every copy: board, hand, future). Each adapter runs its whole
   *  legacy ritual — combat: the carry-back channel PLUS live-buffing copies on the board this fight; shop:
   *  `buffCardTypeRunWide` (which already covers board + hand itself — the body must NOT re-loop). */
  grantCardTypeBuff(cardId: string, attack: number, health: number): void;
  /** Permanently raise the Undead ATTACK aura, everywhere (board + hand + future copies). Whole-ritual per
   *  adapter: combat live-buffs the Undead on board AND carries back via `grantUndeadBuyAtk`; the shop runs
   *  `buffUndeadAttackEverywhere`. The body only states the amount. */
  grantUndeadAttackAura(attack: number): void;
  /** The REAL tribes of a body (non-neutral, both slots). */
  tribesOf(t: ArenaBody): string[];
  /** Paragon's all-type flag. */
  isUniversalTribe(t: ArenaBody): boolean;
  /** Rune of Mastery reps — how many times an Improve tick applies (2 under the rune, else 1). */
  improveReps(): number;
  /** CONDUCTOR's run-wide improvement for THIS side (owner 2026-10-24): the shop reads `RunState.conductorBuff`;
   *  combat reads the side's carried value plus this fight's growth. */
  conductorTally(): number;
  /** ORCHESTRAL (R-S6-ORCHESTRAL-01): how many times THIS side has improved its Orchestral minions. A COUNT, not stats: each
   *  card multiplies it by its own improve amount. The shop reads `RunState.orchestralImproves`; combat adds this fight's. */
  orchestralImproves(): number;
  /** Count `times` more improves. The shop writes the run; combat grows the side's live count, logs it for the replay's live
   *  text, and carries it back PERMANENTLY at settle (owner 2026-10-24: "the stats won't be permanently granted, but the
   *  improvement would be"). */
  improveOrchestral(times: number): void;
  /** DUOS (owner design 2026-10-30, R-DUOS-CARDS-01): a team effect. `self` applies it to THIS side's run, `mate` sends
   *  it to the teammate. The shop writes the run at once and queues the teammate's half on the pass channel; combat
   *  carries both halves back to settle (`ShoutCarry.teamEffects`). Outside a Duos run the `mate` half is dropped. */
  sendTeam(effect: TeamEffect, self: boolean, mate: boolean): void;
  /** Rune of the Matriarch reps (2 with the rune, else 1). The shop adapter returns 1 — the legacy shop
   *  halves never applied Matriarch, and that behaviour is preserved until ruled otherwise. */
  matriarchReps(): number;
  /** Announce a spellProgress tick (the live countdown). A combat log event; a shop no-op. */
  logSpellProgress(amount: number): void;
  /** Announce an Improve tick (the improve pop). A combat log event; a shop no-op. */
  logImprove(amount: number): void;
  /** Buff a body PERMANENTLY. A shop buff is permanent by nature (plain `buff`); in combat the gain is also
   *  recorded into the carry-back (`permaGain`) regardless of Engrave — Flowing Monk's gift keeps. */
  buffPermanent(t: ArenaBody, attack: number, health: number): void;
  /** Shop spells cast this turn, for THIS side (combat reads the side's captured value). */
  spellsThisTurn(): number;
  /** SHOP spells (R-SHOPSPELL-01: Shop-pool spells, Ales included; never a Ruby, Clue/Gift or token) cast this turn,
   *  for THIS side. The shop reads the run's tally; combat reads it LIVE (recruit turn + this fight's Shop casts). */
  shopSpellsThisTurn(): number;
  /** Cards of `tribe` PLAYED this recruit turn, for THIS side (combat reads the side's frozen per-tribe map; the
   *  shop counts the live `playedThisTurn` through the shared tribe predicate — an all-types card counts). */
  playedThisTurn(tribe: string): number;
  /** Minions of ANY of `tribes` played THIS GAME, for THIS side (the run tally `tribeUnionPlays`; combat reads the
   *  side's frozen copy). Optional so a hand-built test arena reads 0. War Colt (Cascades Beasts, 2026-11-29). */
  playedThisGame?(tribes: readonly string[]): number;
  /** Grant `count` copies of a NAMED card to hand. Combat rides `grantToHand` (announced + flown in the
   *  replay); the shop conjures (run-buff bake + hand cap). */
  grantNamedCard(cardId: string, count: number): void;
  /** The MINIONS in this side's hand, as arena bodies (spells / Rubies excluded). Combat reads its start-of-fight
   *  snapshot minus anything already summoned out; the shop reads the live hand. */
  handMinions(): ArenaBody[];
  /** Buff one hand card by +attack/+health. R-HAND-02 (owner 2026-09-09): a hand buff is PERMANENT in both
   *  phases — the shop adds it like any recruit buff; combat rides `ctx.buffHand`, which carries it back to the
   *  run hand at settle and logs it so the replay grows the card live. */
  buffHand(t: ArenaBody, attack: number, health: number): void;
  /** Grant `count` random Shop spells. Each phase's legacy pick: combat's `grantRandomSpell` channel resolves
   *  at settle (≤ tavern tier; `exactTier` is not expressible there and keeps its legacy shop-only meaning);
   *  the shop conjures from the pinned pool's spells. */
  grantRandomSpells(count: number, exactTier?: number): void;
  /** Grant `count` random cards matching `pred` from the run's PINNED pool to the player's hand. Each phase's
   *  whole legacy ritual: combat picks one-per-grant off its threaded rng and rides `grantToHand` (the card
   *  flies to hand in the replay); the shop conjures via `conjureToHand` (cursor picks + run-buff bake +
   *  hand cap). `pred` sees the CardDef; write the FULL legacy filter in the body — clauses a phase's pool
   *  already excludes are harmless no-ops there. */
  grantRandomFromPool(pred: (card: CardDef) => boolean, count: number): void;
  /** Raise the run-wide FODDER enchant (the Fodder card type, everywhere). Whole-ritual per adapter. */
  grantFodderAura(attack: number, health: number): void;
  /** Bane's Existence's Demon-widen, as one ritual: the shop buffs every Demon you have (board + hand); combat
   *  permanently buffs the living Demons (the carry-back keeps it — hand copies are unreachable mid-fight and
   *  pick the enchant up as printed run-wide state). No-op when the quest isn't armed. */
  applyBaneDemonWiden(): void;
  /** Remove a body's Echo (onDeath) effects — the no-chain guard for "summon a copy WITHOUT the Echo".
   *  Combat filters the instance's live effects list; a shop copy carries no per-instance effect list, so the
   *  adapter marks the card (`echoStripped`) and the shop's Echo dispatch skips marked bodies. */
  stripEchoes(t: ArenaBody): void;
  /** Stamp Karwind's pulse FX on a body — shop-side bookkeeping (`karwindFlash`); a combat no-op (combat FX
   *  ride the buff events). */
  stampKarwindFlash(t: ArenaBody): void;
  /** A display name for a body (combat: the live minion's; shop: the card def's). */
  nameOf(t: ArenaBody): string;
  /** Narrate a beat into the combat log (`sc` text). A shop no-op — the shop has FX, not narration.
   *  `cast` marks the line as a cast-styled moment (the legacy `cast: true` on scDamage's strike). */
  narrate(text: string, cast?: boolean): void;
  /** The run's active tribes — the generation-pool filter for tier/tribe-scoped random grants. */
  activeTribes(): string[];
  /** Deal `amount` to every living body — combat: BOTH sides; shop: YOUR board (there is no enemy), and a
   *  body taken to 0 dies there too — removed, its own Echo firing (owner ruling 2026-08-04: "Blaster should
   *  still deal dmg to your board if borrowed and played"). */
  damageAll(amount: number): void;
  /** Cast the named tribe-aura spell as a REAL cast — it counts for every per-spell watcher. Whole-ritual per
   *  phase: the shop casts the actual card through its full pipeline (`castSpell` — permanent aura + cast
   *  bookkeeping); combat counts the cast, applies the rest-of-fight tribe aura with spell power folded in,
   *  and narrates (the pre-existing phase asymmetry — shop permanent, combat fight-long — is each half's
   *  legacy behaviour, preserved, not invented here). */
  castTribeAttackSpell(tribe: string, amount: number, spellId: string): void;
  /** Grant an arbitrary keyword (combat also arms the live flags — DS → divineShield, R → rebornAvailable —
   *  and logs the keyword event so the pill appears; the shop appends to the card's keywords).
   *  `silent` suppresses the combat log event, for a grant that is bookkeeping rather than a moment (Sunmane
   *  Herald stamping `RL` on a Beast so the UI reads it as a Rally minion — the legacy body never logged it,
   *  and an extra event would change the replay). */
  grantKeywordTo(t: ArenaBody, kw: string, silent?: boolean): void;
  /** SHOW a keyword grant on a body that ALREADY has the keyword: combat logs the same `keyword` event a real
   *  grant logs (so the giver's trigger and the keyword's arrival both play), and nothing about the body changes;
   *  the shop no-ops. For an effect whose sentence is "give X", which must read as having fired even when X was
   *  already there (R-HECKLER-SHOWN-01, Arena Heckler into a minion that already Taunts). */
  showKeywordGrant(t: ArenaBody, kw: string): void;
  /** Scrap Herald's whole ritual: buff every current Magnetic (combat: living M-keyword bodies; shop: board
   *  + hand) AND stack the run's `magneticBuyAtk/Hp` so future Magnetics carry it (combat carries back —
   *  settle stacks + buffs the run's Magnetics). */
  grantMagneticAura(attack: number, health: number): void;
  /** Elderhorn's extra BEAST trigger fires (`hunt` → Rally/Slaughter, `ritual` → Echo), permanent. In combat
   *  the gain also reads live for the rest of the fight. */
  grantBeastExtra(hunt: number, ritual: number): void;
  /** Permanently raise run-wide spell power (combat: the carry-back channel; shop: `spellBonus`). */
  grantSpellPower(attack: number, health: number): void;
  /** The card's printed `targetTribe` restriction, if any (a card-definition read). */
  targetTribe(): string | undefined;

  // ── RALLY FAMILY (Step 3 item 4) ──────────────────────────────────────────────────────────────────────
  //
  // The Rally family is the first migrated family with ENEMY-FACING members, and the shop has no enemies.
  // Rather than special-casing "am I in a shop?" inside a body, membership answers it: `enemies()` returns
  // [] in the shop, so `if (targets.length === 0) return` — a guard those bodies already had for an emptied
  // enemy board — makes them inert there by construction. No body reads `arena.phase`.
  /** Living opponents in board order. COMBAT: the other side. SHOP: `[]` — there is genuinely no one to
   *  hit, which is what makes every enemy-facing Rally a graceful no-op at End of Turn. */
  enemies(): ArenaBody[];
  /** Deal `amount` to a body (splash — no retaliation). Only ever reachable through `enemies()`, so the
   *  shop adapter's implementation is unreachable-by-construction and no-ops. */
  damage(t: ArenaBody, amount: number): void;
  /** Remove a keyword from a body (Tauntbreaker). Combat also disarms the live flag (Rise removed → it
   *  cannot come back this fight) and logs `keywordLost` so the pill drops. */
  stripKeyword(t: ArenaBody, kw: string): void;
  /** The side's SHOP-SPELL power (combat: the side's captured value; shop: `spellAttackBonus`/`Health`). */
  spellPower(): { attack: number; health: number };
  /** THE cast chokepoint: run `body` once per genuine cast, counting each one. Combat routes through
   *  `castInCombat` (golden = two real casts × the side's granted extras); the shop counts the named spell
   *  through `noteSpellCast` so every per-spell watcher sees it, golden twice. `spellId` names the spell
   *  being cast where one exists (Growth, Staff of Guel, Lantern of Souls) — the shop needs it to count. */
  castRepeat(spellId: string | undefined, body: () => void): void;
  /** Cast a NAMED spell for real, resolving its own effect (Dragonflame). Combat: `castNamedSpellInCombat`;
   *  shop: the actual card through the shop's cast pipeline. Golden casts twice in both. */
  castNamedSpell(spellId: string): void;
  /** Cast a NAMED TARGETED spell for real ON `target` (Choosey Dragon, owner 2026-10-27). Combat:
   *  `castNamedSpellOnInCombat`; shop: the shop's cast pipeline with that target. Golden casts twice in both. A target
   *  the spell cannot legally take (its `targetTribe`, a Gilded body for `targetNoGolden`) is a quiet no-op.
   *  `fromEcho` (Spark, Cascades): the caster's own Echo is casting, so a caster that is dead in combat still
   *  casts. Without it a dead combat caster casts nothing (a Rally from a body that already fell). */
  castNamedSpellOn(spellId: string, target: ArenaBody, fromEcho?: boolean): void;
  /** A card definition by id (combat: `ctx.getCard`; shop: `CARD_INDEX`). Read-only. */
  cardDef(id: string): CardDef | undefined;
  /** Permanently buff everything you BUY (the Staff of Guel channel). Combat carries it back through
   *  `gainTavernBuy`; the shop raises `tavernBuyBonus` directly. */
  gainShopBuff(attack: number, health: number, source?: string): void;
  /** The permanent run-wide UNDEAD aura (the Lantern of Souls channel — Attack and Health). Combat rides
   *  `grantUndeadAura` (carried back); the shop raises `undeadAttackBonus`/`undeadHealthBonus`. */
  grantUndeadAura(attack: number, health: number): void;
  /** Get `count` Rubies in hand (combat: the grant channel, minted at settle with the run's live Ruby
   *  power; shop: `mintRubies` right now — the same line, same bonus). */
  grantRubies(count: number): void;
  /** Get `count` RANDOM Rubies (each drawn separately from all six types, `RUBY_TYPE_IDS`) — combat: the
   *  carry-back channel (`grantRandomRubies`); shop: `mintRandomRubies` on the run cursor. */
  grantRandomRubies(count: number): void;
  /** Get `count` random SHOUT minions (a real `onPlay`) from the run's pinned pool, tier-capped. */
  grantRandomShoutMinion(count: number): void;
  /** Get `count` random `tribe` minions (every body that counts as the tribe: duals and All-types) from the run's
   *  pinned pool, tier-capped. Combat: `grantRandomMinion` (mid-fight `toHand`); shop: `conjureToHand` now. */
  grantRandomTribeMinion(count: number, tribe: string): void;
  /** Does this body carry an effect on `on` (optionally with a specific `do`)? Combat reads the LIVE
   *  per-instance effect list (grafts included), the shop reads the printed def plus its grants. */
  hasEffect(t: ArenaBody, on: string, doId?: string): boolean;
  /** Re-fire a body's Shout, whole-ritual per phase: combat replays the combat-meaningful halves and emits
   *  `battlecryTriggered` (so Karwind / Bane / Embermouth proc); the shop runs `replayBattlecry`, which
   *  already counts the Shout and procs the same watchers. */
  replayShout(t: ArenaBody): void;
  /** Does this body have an Echo? `strict` keeps Deathsayer's narrower reading (only `deathrattle*` ids —
   *  a friend-death watcher is not an Echo), the wider reading counts ANY own-death `onDeath` effect (`isEchoEffect`, never a friend-death watcher — R-ECHO-WATCHER-01). */
  hasEcho(t: ArenaBody, strict?: boolean): boolean;
  /** Fire a body's Echo WITHOUT it dying, whole-ritual per phase: combat runs `triggerEcho` (every Echo
   *  multiplier the side has, × this minion's gild, each proc through the echo chokepoint, logging the
   *  `rally` cue); the shop runs its own Echo dispatch (which applies Sylus/Uron and the tally itself),
   *  once per gild. `strict` narrows to `deathrattle*` effects (Deathsayer). */
  triggerEchoOn(t: ArenaBody, strict?: boolean): void;
  /** Graft an effect onto a body for the rest of its life (Sunmane Herald's spreading Rally). Combat
   *  registers it on the live instance; the shop appends to the card's per-instance `grantedEffects`, which
   *  the recruit dispatchers read alongside the printed def. */
  graftEffect(t: ArenaBody, effect: EffectDef): void;
  /** Chorus Engine's "improve your Attachments", whole-ritual per phase: combat buffs the living unwelded
   *  Magnetics and stacks the run channel (welded/held copies inherit at settle); the shop buffs every
   *  Magnetic on board and in hand and stacks the same channel. */
  improveAttachments(attack: number, health: number): void;

  // ── START-OF-COMBAT FAMILY (Step 3 item 4) ────────────────────────────────────────────────────────────
  //
  // The second family with cross-phase dispatch (Rune of Combat Prowess replays these at End of Turn). The
  // Rally rules carry over: enemy-facing bodies no-op by MEMBERSHIP (`enemies()` is empty in the shop), and
  // the verbs below that only mean anything mid-fight are documented shop no-ops — the same class as
  // `addTribeAura` ("no rest-of-combat in a shop").
  /** Bloodbinder's Bleed: mark `targets` enemies now; every `every` attacks they take this body's Attack.
   *  A COMBAT mark on enemies that don't exist in a shop — the shop adapter no-ops (nothing to bleed). */
  armBleed(every: number, targets: number): void;
  /** Runebloom Matriarch's channel: your Shop Spells cast `extra` more times IN COMBAT. Pure combat-cast
   *  bookkeeping — a shop End of Turn has no combat casts to multiply, and the real Start of Combat fires
   *  moments later with the full grant, so the shop adapter no-ops rather than double-arming it. */
  grantSpellCastExtra(extra: number): void;
  /** Fodder consumed THIS TURN by this side (Abhorrent Horror's absorb). Combat reads the captured per-side
   *  tally; the shop reads the live run tally — the same number, moments apart. */
  fodderConsumed(): { attack: number; health: number };
  /** Dwarven Ales cast last shop turn ("this turn" from the player's chair — Bucky / Drunken Oaf). */
  alesLastTurn(): number;
  /** Taurus: Engrave the two adjacent bodies (whole-ritual per phase — combat marks `EG` + the golden
   *  `gainMult`, exactly the legacy board-slot reading). A shop no-op: Engrave means "keep your combat
   *  gains", and every shop gain is already permanent — there is nothing to keep. */
  engraveNeighbours(text?: string): void;
  /** Taurus the Truth Bringer: Engrave EVERY friendly body. Same shop no-op rationale as above. */
  engraveBoard(): void;
  /** Arena Heckler: THIS body takes an immediate, out-of-turn strike at `target` (combat: the `attackNow` lane
   *  with a forced target, drained at once so the swing lands inside this beat). A shop no-op — there is no
   *  one to hit, the same class as `armBleed`. */
  attackNow(target: ArenaBody): void;
  /** Quil: cast the LEFTMOST Shop Spell in hand on the adjacent `tribe` minions — a REAL cast (counted,
   *  watcher-visible), whole-ritual per phase. Combat runs the legacy castInCombat + combat resolver; the
   *  shop mirrors the resolver's STAT family (buffs + spell power) through `noteSpellCast`, and lets pure
   *  tavern work fizzle without counting, exactly as the combat ruling has it. */
  castLeftmostHandSpellOnAdjacent(tribe: string): void;
  /** A body's Echo (onDeath) effects, param-cloned — the Grave Body copy source. Combat reads the live
   *  instance list; the shop reads the printed def plus its grants. */
  echoEffectsOf(t: ArenaBody): EffectDef[];

  /** SET 4 SELF-DAMAGE (owner 2026-10-13, R-WOUND-01): deal `damage` to every body in `targets`, then give each
   *  +`health` Health, never lethally (every caller passes `health >= damage`). THE ORDER IS THE PRESENTATION (owner
   *  2026-10-13: "the hits should go out first on its own beat, then the buffs following the hits should roll out
   *  after"): BEAT 1 is every hit at once (each Health visibly drops); then each hit's damage-taken reactions (Apua,
   *  Alan), one tick per fire; then each body's +Health, one tick each; then `alsoMend` (Hawg's Health for the other
   *  Beasts) on its own tick. A Ward absorbs a combat hit (the Health still lands). Combat: `woundHits` defers the
   *  `onDamaged` emits past the hit beat, `damageDeferred` holds every death until the Health has landed. Shop: the
   *  Health loss + a HIT FX record, the Shop's damage watchers per hit, then permanent Health buffs. */
  woundAll(targets: ArenaBody[], damage: number, health: number, alsoMend?: () => void): void;
  /** One presentation TICK around a whole effect (a Gilded repeat is a second tick): combat stamps what `fn` logs that
   *  is not already in a narrower wave with one wave id; the Shop tags its untagged buff-FX records with a fresh wave.
   *  Presentation only: it changes no resolution order. */
  tick(fn: () => void): void;

  /** The phase's own random stream. See the RNG contract above. */
  rng(): Rng;
}

/**
 * R-WOUND-01 — while a NON-LETHAL self-damage step (`woundAll`) is resolving, the damaged body may sit at 0
 * Health for the instant between the hit and its Health; its own damage-taken watchers must still answer that hit
 * (owner: "a 1-Health Beast takes the damage (firing damage-taken triggers like Apua/Alan) and ends net neutral").
 * Combat watchers that would normally ignore a body at 0 read this to tell "mid-wound" from "about to die".
 * Module-scoped and synchronous, always unwound in `finally`.
 */
let woundDepth = 0;
export function withWound<T>(run: () => T): T {
  woundDepth += 1;
  try { return run(); } finally { woundDepth -= 1; }
}
/** True while a non-lethal self-damage step resolves (see `withWound`). */
export const woundActive = (): boolean => woundDepth > 0;

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
/** Tripled bodies fire their buff/damage effects at doubled magnitude (the `mul` of the legacy registries). */
const gold = (arena: EffectArena): number => (arena.self.golden ? 2 : 1);
/** Ceiling for Sunmane Herald's doubling rally. The escalation is deliberately unbounded as a DESIGN, but the
 *  arithmetic is not: ~50 rallies in one fight would reach Infinity and turn every downstream stat into NaN.
 *  Set far past any reachable board strength so it never binds in play. (Moved here with the body.) */
const RALLY_SPREAD_CAP = 1_000_000_000;
/**
 * R-TARGET-03 — NO CARD TARGETS ITSELF (owner ruling 2026-09-18, global). Every arena body that CHOOSES a
 * friendly (a random pick) draws from this pool: the friends WITHOUT the source. Positional reads ("adjacent",
 * "left-most", "on this", "your minions") are not choices and keep their own membership. Phase twins:
 * `otherFriends` (combat factories) and `othersOnBoard` (recruit).
 */
const others = (arena: EffectArena, pred?: (m: ArenaBody) => boolean): ArenaBody[] =>
  arena.friends().filter((m) => m.uid !== arena.self.uid && (!pred || pred(m)));

/**
 * R-TARGET-07 — THE UN-AIMED TARGET PICK (owner bug 2026-10-10, extending R-TARGET-06). When a TARGETED effect fires
 * without the player choosing (a Shrieker / Myra / Dawnclaw / Drakko / rune / End of Turn / combat re-fire, a
 * Roomworks auto-trigger, a stranded aim), it picks a RANDOM body from its legal `pool`: ONE draw off the phase's
 * seeded stream (`rng.int`, the exact draw `rng.pick` makes), so a replay picks the same body and each separate
 * trigger re-rolls. Never "the highest-Attack", "the left-most" or "the first". The ONE helper every phase's
 * auto-pick goes through: the arena bodies (`arena.rng()`), the combat factories (`ctx.rng`) and the Shop's
 * `refireTarget` (the run cursor). An empty pool draws nothing and returns undefined (the effect does nothing).
 */
/** The Shard Weaver's Core: it can be sold and destroyed, but never returned to hand or turned into another minion (R-CORE-STAYS-01). */
const CORE_ID = 'nexuscore';
/** Every aimed effect that sends its target home or turns it into another minion. */
const TAKES_TARGET_AWAY: ReadonlySet<string> = new Set([
  'spellReturnToHand', 'spellTransformTierUp',
]);
export const takesTargetAway = (def: Pick<CardDef, 'effects'>): boolean => def.effects.some((e) => TAKES_TARGET_AWAY.has(e.do));

/** The ONE per-card aim refusal every cast path shares: a Gilded body for a `targetNoGolden` spell, a card the
 *  spell names in `targetNotCards` (Second Draft never takes Recaller), or, for a `targetNotOpenQuest` spell (Again!), a
 *  Quest minion whose Quest is still in progress (armed for this body, Reward not yet paid). Tribe / tier caps stay with their own checks. */
export function spellRefusesTarget(def: Pick<CardDef, 'targetNoGolden' | 'targetNotCards' | 'targetNotOpenQuest' | 'effects'>, t: { golden?: boolean; cardId: string; uid?: string; minionQuestOwner?: string; minionQuestDone?: boolean }): boolean {
  if (def.targetNotOpenQuest && t.minionQuestOwner !== undefined && t.minionQuestOwner === t.uid && !t.minionQuestDone) return true;
  if (t.cardId === CORE_ID && takesTargetAway(def)) return true;
  return (!!def.targetNoGolden && !!t.golden) || (!!def.targetNotCards && def.targetNotCards.includes(t.cardId));
}

export function pickAutoTarget<T>(rng: Rng, pool: readonly T[]): T | undefined {
  if (pool.length === 0) return undefined;
  return pool[rng.int(pool.length)];
}

/**
 * R-VAULT-01 — VAULTKEEPER'S LOOP GUARD (owner 2026-10-10: "one pulse per gain event, with no re-entrant cascades").
 * A Vaultkeeper's pulse is itself an Attack gain on its neighbours, so two adjacent Vaultkeepers would feed each other
 * forever. The rule, in both phases: while ANY Vaultkeeper pulse is resolving, no Vaultkeeper reacts to a gain. Each
 * gain made outside a pulse fires exactly one pulse per Vaultkeeper that gained. Module-scoped (both adapters import
 * this one module), always unwound in `finally`, and synchronous, so it can never leak between actions or fights.
 */
let vaultPulseDepth = 0;
/** Run one Vaultkeeper pulse under the guard. Returns false (and runs nothing) when a pulse is already resolving. */
export function runVaultPulse(run: () => void): boolean {
  if (vaultPulseDepth > 0) return false;
  vaultPulseDepth += 1;
  try { run(); } finally { vaultPulseDepth -= 1; }
  return true;
}
/** True while a Vaultkeeper pulse is resolving (the shop hook skips its bookkeeping early on it). */
export const vaultPulseActive = (): boolean => vaultPulseDepth > 0;

/**
 * The shared effect bodies. Keyed by the same `do` ids as the legacy registries, so the wrappers in
 * `FACTORIES` / `RECRUIT_FACTORIES` are one-liners and the ratchet test (Step 2) can diff coverage.
 */
/** Furlboggen's latch: a Ruby landing while one is casting its fan never triggers a Furlboggen (owner ruling 2026-11-23). */
let furlboggenCasting = false;

/** R-ONE-PER-TRIBE-RANDOM-01 (owner 2026-12-16): "a minion of each type" is a RANDOM one, never the left-most. Every
 *  each-type picker (`oneOfEachType` here, `onePerTribeTargets` / `bannerRecipientsOf` in recruit, `unitedFrontRecipients`
 *  in combat) claims its type slots in THIS order: a seeded shuffle off the phase's own stream, so a replay picks the
 *  same bodies. A pool of one has nothing to choose and draws nothing. */
export function randomClaimOrder<T>(rng: Rng, pool: readonly T[]): T[] {
  const out = [...pool];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** "A minion of each type" out of `pool`, picked at random (Fatecarver, Furlboggen, Paragon, Standard Bearer; the recruit
 *  twin is `onePerTribeTargets`) and returned in board order, so the grants still land left to right: an All-types body always takes its OWN slot, a dual-tribe body fills both of its slots, and a
 *  body whose types are all taken (or that has none) is skipped. */
export function oneOfEachType(arena: EffectArena, pool: readonly ArenaBody[]): ArenaBody[] {
  const out = new Set<ArenaBody>();
  const seen = new Set<string>();
  for (const f of randomClaimOrder(arena.rng(), pool)) {
    if (arena.isUniversalTribe(f)) { out.add(f); continue; }
    const tribes = arena.tribesOf(f);
    if (tribes.length === 0 || tribes.every((t) => seen.has(t))) continue;
    for (const t of tribes) seen.add(t);
    out.add(f);
  }
  return pool.filter((f) => out.has(f));
}

/** ORCHESTRAL (R-S6-ORCHESTRAL-01): "Improve your Orchestral minions" counts one improve for the side (Gilded two, x Rune of
 *  Mastery). It says nothing about HOW MUCH: every Orchestral minion grows by its OWN `improve` (`orchestralBonus`), so Phil
 *  Harmonic sold raises Conductor by +2/+2, and Conductor played raises Phil Harmonic by +1/+1. No `improve` = nothing. */
export function improveOrchestral(arena: EffectArena, params: Record<string, unknown>): void {
  if (typeof params.improve === 'number' && params.improve > 0) arena.improveOrchestral((arena.self.golden ? 2 : 1) * arena.improveReps());
}

/** What the improves so far add to THIS card's printed amount, before Gilded doubles the whole. `conductorTally` is stats: the
 *  older sets' Conductor, and Orchestral games recorded before 2026-12-30, which keep what they had. */
export const orchestralBonus = (arena: EffectArena, params: Record<string, unknown>): number =>
  arena.conductorTally() + (typeof params.improve === 'number' ? params.improve : 0) * arena.orchestralImproves();

export const ARENA_EFFECTS = {
  /** Lastlight — Echo: give `count` friendly minions Ward (golden doubles). Distinct targets, drawn one
   *  `rng.int` per grant from a shrinking board-ordered pool — the EXACT draw pattern of both legacy halves
   *  (combat's `rng.pick` + splice and recruit's `rng.int` + splice are the same sequence). */
  deathrattleGrantWardRandom(arena: EffectArena, params: Record<string, unknown>): void {
    const count = typeof params.count === 'number' ? params.count : 2;
    const pool = arena.friends().filter((m) => m.uid !== arena.self.uid && !arena.hasShield(m));
    let n = count * (arena.self.golden ? 2 : 1);
    const rng = arena.rng();
    while (n > 0 && pool.length > 0) {
      const target = pool.splice(rng.int(pool.length), 1)[0]!;
      arena.grantShield(target);
      n--;
    }
  },

  /** Deathrattle: buff ALL friends +atk/+hp (golden doubles). `friends()` already encodes each phase's own
   *  membership rule (combat: the living — a dead self is naturally absent; shop: the whole board, self
   *  included), so the body states the sentence once and the adapters keep their legacy semantics exactly. */
  deathrattleBuffAll(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 1) * g;
    const h = (typeof params.health === 'number' ? params.health : 1) * g;
    for (const f of arena.friends()) arena.buff(f, a, h);
  },

  /** Sergeant — Echo: your minions gain +Health (golden doubles), plus this instance's accrued
   *  `hpGrantBonus`. The shop half's `hp <= 0` guard is kept — unreachable in content (base 2), harmless. */
  deathrattleBuffAllHealth(arena: EffectArena, params: Record<string, unknown>): void {
    const hp = (typeof params.health === 'number' ? params.health : 2) * (arena.self.golden ? 2 : 1)
      + (arena.self.hpGrantBonus ?? 0);
    if (hp <= 0) return;
    for (const f of arena.friends()) arena.buff(f, 0, hp);
  },

  /** Trickster — Echo: give `count` random OTHER friends this minion's Health (golden doubles the grants).
   *  RANDOM IN BOTH PHASES (owner ruling 2026-08-04) — the shop half used to pick the highest-Attack carry,
   *  a workaround from before the cursor RNG existed; "random = random in both shop and in combat". Targets
   *  may repeat across grants (the legacy combat behaviour: the pool is re-drawn per grant, not spliced). */
  deathrattleGiveHealth(arena: EffectArena, params: Record<string, unknown>): void {
    const hp = arena.self.maxHealth ?? arena.self.health;
    if (hp <= 0) return;
    const count = (typeof params.count === 'number' ? params.count : 1) * (arena.self.golden ? 2 : 1);
    const rng = arena.rng();
    // `distinct` (Season 1 Livapool, 2026-12-21: "give this minion's maximum Health to 2 friendly minions"): the grants
    // go to DIFFERENT friends, drawn without replacement; fewer friends than grants = every friend once.
    const distinct = params.distinct === true;
    const left = distinct ? arena.friends().filter((m) => m.uid !== arena.self.uid) : [];
    for (let i = 0; i < count; i++) {
      const pool = distinct ? left : arena.friends().filter((m) => m.uid !== arena.self.uid);
      if (pool.length === 0) break;
      const k = rng.int(pool.length);
      arena.buff(pool[k]!, 0, hp);
      if (distinct) pool.splice(k, 1);
    }
  },

  /** Faultline Scrapper / Alchemist Brisbane — Echo: your Rubies gain +atk/+hp (golden doubles). Folds this
   *  copy's improve accrual when the card prints one (`improvingGrant`; Brisbane, 2026-10-13). */
  deathrattleRubyStatGain(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const v = improvingGrant(params, arena.self.summonBonus, 1);
    arena.grantRubyPower(v.attack * g, v.health * g);
  },

  /** Gemheart Carver — Echo: summon a Shard at 1/1 PLUS the Rubies on this minion. GOLDEN = ONE Shard at
   *  double stats (owner ruling 2026-08-04) — the shop half used to summon two at base instead; retired. */
  deathrattleSummonRubyStats(arena: EffectArena, params: Record<string, unknown>): void {
    // `goldenGolems` (Gem Carver, owner 2026-11-06: "summon 1, gilded summons 2"): Gilded adds BODIES instead of doubling
    // the Golem, so each one is the plain 1/1 plus this minion's Rubies.
    const goldenGolems = arena.self.golden ? num(params.goldenGolems, 0) : 0;
    const g = arena.self.golden && goldenGolems === 0 ? 2 : 1;
    const t = arena.rubyTallyOf(arena.self);
    const id = typeof params.tokenId === 'string' && params.tokenId ? params.tokenId : 'gemheart-shard';
    // `golems` (Gemheart Carver, owner Ruby batch 2026-09-24: "Summon 2 Gemheart Golems with this minion's Rubies"):
    // EACH Golem carries the full tally — the Rubies are copied, not split. `keyword` (Geode Guardian, same batch:
    // "... with this minion's Rubies and Taunt") rides every Golem. Gilded is the Carver convention for each one:
    // a 2/2 body with double the Rubies. Board full = the rest are lost, like any summon.
    // NOT `count`: Kurse's Avenge rides this body with `count` = its Avenge threshold (3).
    const count = goldenGolems > 0 ? goldenGolems : Math.max(1, num(params.golems, 1));
    const keyword = typeof params.keyword === 'string' && params.keyword ? params.keyword : undefined;
    // `charge` (Kurse, owner 2026-09-24: "It attacks immediately."): the Golem swings the moment it lands via the
    // immediate-attack lane (combat `attackNow`; meaningless in a shop, where the adapter ignores it). Carver
    // leaves it off — its Golem waits its turn.
    for (let i = 0; i < count; i++) {
      const made = arena.summonToken(id, { attack: (1 + t.attack) * g, health: (1 + t.health) * g, rubyLabel: true, charge: params.charge === true, ...(keyword ? { keyword } : {}) });
      if (!made) break;
    }
  },

  /** Geode Guardian — Echo: summon `count` Golems (default 2, NOT golden-scaled — owner: a Gilded copy still
   *  summons two) with Taunt, and play `rubies × golden` Rubies on each as it lands. */
  deathrattleSummonGolemsWithRuby(arena: EffectArena, params: Record<string, unknown>): void {
    const per = (typeof params.rubies === 'number' ? params.rubies : 1) * (arena.self.golden ? 2 : 1);
    const count = typeof params.count === 'number' ? params.count : 2;
    for (let i = 0; i < count; i++) {
      const golem = arena.summonToken('gemheart-shard', { keyword: 'T' });
      if (!golem) break; // board full
      arena.playRubiesOn(golem, per);
    }
  },

  /** Mumi — Echo: give a friendly minion (of `tribe`, if set) RISE; golden grants twice. RANDOM in both
   *  phases (standing owner ruling 2026-08-04, from Trickster: the shop's highest-Attack pick was a
   *  pre-cursor-RNG workaround and is retired across the class). */
  deathrattleGrantReborn(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = typeof params.tribe === 'string' ? params.tribe : '';
    const rng = arena.rng();
    for (let i = 0; i < (arena.self.golden ? 2 : 1); i++) {
      const pool = arena.friends().filter((m) =>
        m.uid !== arena.self.uid && !arena.hasReborn(m) && (!tribe || arena.isTribe(m, tribe)));
      if (pool.length === 0) return;
      arena.grantReborn(pool[rng.int(pool.length)]!);
    }
  },

  /** Echo: give a friendly minion WARD; golden grants twice (the shop half used to grant once AND pick the
   *  carry — both retired under the same standing ruling; golden parity follows the combat reading). */
  deathrattleGrantShield(arena: EffectArena, _params: Record<string, unknown>): void {
    const rng = arena.rng();
    for (let i = 0; i < (arena.self.golden ? 2 : 1); i++) {
      const pool = arena.friends().filter((m) => m.uid !== arena.self.uid && !arena.hasShield(m));
      if (pool.length === 0) return;
      arena.grantShield(pool[rng.int(pool.length)]!);
    }
  },

  /** Resonance Idol — a Ruby played on this bounces the same stats onward (golden: `goldenReps` per target).
   *  `random: N` (the 2026-07-27 rework — position no longer gates the payoff) bounces to N DISTINCT random
   *  friends; without it, to the two neighbours. `hops: N` / `goldenHops: N` (Reflektion, owner 2026-11-25) bounces N
   *  times, each to a random OTHER friend picked afresh. The bounce uses `gainRubyStats` (no watcher notification) so
   *  a bounce can never re-trigger a bounce.
   *
   *  UNIFICATION FIXED REAL DRIFT: the rework only ever landed in the shop half — combat ignored `random` and
   *  kept bouncing to neighbours, so the same card behaved differently by phase. One body now implements the
   *  reworked design everywhere. The Ruby amounts arrive via params (`rubyAttack`/`rubyHealth`, merged from
   *  the dispatch payload by the wrappers). The keyword rider (`rubyKeyword`, a Warding
   *  Ruby's Ward) is IGNORED since 2026-12-02: a bounce is not a cast (R-RUBY-01), it carries the stats only. */
  rubyPlayedBounce(arena: EffectArena, params: Record<string, unknown>): void {
    const a = typeof params.rubyAttack === 'number' ? params.rubyAttack : 0;
    const h = typeof params.rubyHealth === 'number' ? params.rubyHealth : 0;
    // A bounce is NOT a cast (owner 2026-12-02, R-RUBY-01): it carries the Ruby's stats only, never a
    // special Ruby's effect (the Warding Ruby's Ward used to ride along).
    const perm = params.rubyPermanent === true;
    if (a <= 0 && h <= 0) return;
    const hops = arena.self.golden ? num(params.goldenHops, num(params.hops, 0)) : num(params.hops, 0);
    if (hops > 0) {
      const rng = arena.rng();
      for (let i = 0; i < hops; i++) {
        const pool = arena.friends().filter((m) => m.uid !== arena.self.uid);
        if (pool.length === 0) return;
        arena.gainRubyStats(pool[rng.int(pool.length)]!, a, h, undefined, perm);
      }
      return;
    }
    const reps = arena.self.golden ? (typeof params.goldenReps === 'number' ? params.goldenReps : 2) : 1;
    const randomN = typeof params.random === 'number' ? params.random : 0;
    if (randomN > 0) {
      const rng = arena.rng();
      const pool = arena.friends().filter((m) => m.uid !== arena.self.uid);
      for (let i = 0; i < randomN && pool.length > 0; i++) {
        const t = pool.splice(rng.int(pool.length), 1)[0]!;
        for (let r = 0; r < reps; r++) arena.gainRubyStats(t, a, h, undefined, perm);
      }
      return;
    }
    for (const adj of arena.neighboursOf(arena.self)) {
      for (let r = 0; r < reps; r++) arena.gainRubyStats(adj, a, h, undefined, perm);
    }
  },

  /** Bone Taxer — Echo: raise your maximum Gold by `amount` (golden doubles). */
  deathrattleMaxGold(arena: EffectArena, params: Record<string, unknown>): void {
    arena.grantMaxGold((typeof params.amount === 'number' ? params.amount : 1) * (arena.self.golden ? 2 : 1));
  },

  /** Equinox Duelist — Echo: buff your OTHER Celestials +atk/+hp (golden doubles). */
  deathrattleBuffCelestials(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 0) * g;
    const h = (typeof params.health === 'number' ? params.health : 0) * g;
    if (a <= 0 && h <= 0) return;
    for (const f of arena.friends()) {
      if (f.uid !== arena.self.uid && arena.isCelestial(f)) arena.buff(f, a, h);
    }
  },

  /** Imp Overseer — Echo: your Imps gain +atk/+hp, run-wide and permanent (golden doubles). The adapters own
   *  the two rituals entirely; the body is the sentence. */
  deathrattleBuffImps(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    arena.grantImpAura(
      (typeof params.attack === 'number' ? params.attack : 2) * g,
      (typeof params.health === 'number' ? params.health : 3) * g,
    );
  },

  // ── DUOS-ONLY CARDS (owner design 2026-10-30, R-DUOS-CARDS-01): the team primitives. Each body states the effect;
  // the adapter owns where it lands (the shop: the run now + the pass channel; combat: the carry, landed at settle). ──

  /** Richmond: "Give your team +1 max Gold." You AND your teammate. Gilded doubles. */
  teamGainMaxGold(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const amount = (typeof params.amount === 'number' ? params.amount : 1) * g;
    if (amount > 0) arena.sendTeam({ kind: 'maxGold', amount }, true, true);
  },

  /** Spencer: "Reduce the cost of upgrading your team's Shops by 1." You AND your teammate. Gilded doubles.
   *  `mateOnly` (Upgrade Assist, Duos batch 2: "Your teammate's next Shop upgrade costs 3 less"): the teammate only. */
  teamUpgradeDiscount(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const amount = (typeof params.amount === 'number' ? params.amount : 1) * g;
    if (amount > 0) arena.sendTeam({ kind: 'upgradeDiscount', amount }, params.mateOnly !== true, true);
  },

  /** Give your TEAMMATE a card (Share the Wealth's Gold Pouch, Antsy's random Tier 1 Shop Spell, Toot Toot's minion
   *  of their most common type). The receiver resolves the pick on its own run. Gilded doubles the count; a spell is
   *  never Gilded. `cardId` may be passed in by the caller (a "copy of the spell you cast" trigger). */
  giftTeammate(arena: EffectArena, params: Record<string, unknown>, cardId?: string): void {
    const g = arena.self.golden ? 2 : 1;
    const count = (typeof params.count === 'number' ? params.count : 1) * g;
    const id = cardId ?? (typeof params.cardId === 'string' ? params.cardId : undefined);
    const tier = typeof params.randomSpellTier === 'number' ? params.randomSpellTier : undefined;
    const mateTribe = params.mateTribe === true;
    const randomMinion = params.randomMinion === true;
    if (!id && tier == null && !mateTribe && !randomMinion) return;
    const what = id ? { cardId: id } : tier != null ? { randomSpellTier: tier } : mateTribe ? { mateTribe: true } : { randomMinion: true };
    arena.sendTeam({ kind: 'gift', ...what, count }, false, true);
  },

  /** Give your TEAMMATE `amount` Gold (Gilded doubles). */
  giftTeammateGold(arena: EffectArena, params: Record<string, unknown>): void {
    const amount = (typeof params.amount === 'number' ? params.amount : 1) * (arena.self.golden ? 2 : 1);
    if (amount > 0) arena.sendTeam({ kind: 'gold', amount }, false, true);
  },

  /** Give your TEAMMATE a Triple Reward (`count`, Gilded doubles). */
  giftTeammateTripleReward(arena: EffectArena, params: Record<string, unknown>): void {
    const count = (typeof params.count === 'number' ? params.count : 1) * (arena.self.golden ? 2 : 1);
    if (count > 0) arena.sendTeam({ kind: 'tripleReward', count }, false, true);
  },

  /** Herald of the Divide — whenever a Battlecry fires on your side, THIS body grows (golden doubles). */
  onBattlecryBuffSelf(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    arena.buff(arena.self,
      (typeof params.attack === 'number' ? params.attack : 1) * g,
      (typeof params.health === 'number' ? params.health : 1) * g);
  },

  /** Chef Raag — Echo: buff your whole board by the run's Imp aura, FLOORED at +1/+1 (owner 2026-07-21: with
   *  no aura built up it still pays a baseline). Golden doubles. */
  deathrattleBuffAllByImpAura(arena: EffectArena, _params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const imp = arena.impAura();
    const a = Math.max(1, imp.attack) * g;
    const h = Math.max(1, imp.health) * g;
    for (const f of arena.friends()) arena.buff(f, a, h);
  },

  /** LEGACY (Grim 2026-09-24 → 2026-09-28): give all your `tribe` +A/+H for every Echo triggered this
   *  game (golden doubles). The rate is `attack`/`health` (or the legacy symmetric `per`); the tally is the
   *  run-wide `deathrattlesTriggered` (plus this fight's Echoes in combat). No live card uses it any more. */
  deathrattleBuffTribeByTally(arena: EffectArena, params: Record<string, unknown>): void {
    // RETIRED from live content 2026-09-28 (Grim is now a flat `deathrattleBuffTribe` +8/+8); kept so a recorded
    // game referencing the id still resolves. Routes through `buffAllOfTribe` like every Beast grant (R-AURA-03).
    const tribe = typeof params.tribe === 'string' && params.tribe ? params.tribe : 'any';
    const per = typeof params.per === 'number' ? params.per : 1;
    const n = arena.deathrattleTally() * (arena.self.golden ? 2 : 1);
    const a = n * (typeof params.attack === 'number' ? params.attack : per);
    const h = n * (typeof params.health === 'number' ? params.health : per);
    if (a <= 0 && h <= 0) return;
    arena.buffAllOfTribe(arena.friends().filter((f) => tribe === 'any' || arena.isTribe(f, tribe)), [tribe], a, h);
  },

  /** Grim / Armadiyo — Echo: "Give all your <tribe> +A/+H" (golden doubles), via `buffAllOfTribe` (R-AURA-03): in
   *  combat every living friend of `tribe` plus later arrivals that fight, no carry-back except through Engrave;
   *  in the Shop a permanent buff on the warband's `tribe` members. `tribes` (plural) buffs SEVERAL tribes in one pass — Mushy's "Beasts & Dragons" —
   *  as one aura per tribe, with each dual-type body buffed ONCE.
   *
   *  MEMBERSHIP is `friends()`, which INCLUDES a still-living self: a Grim whose Echo is proc'd WITHOUT dying
   *  (Spots, Echohorn, Rune of the Herald — or the same procs replayed at End of Turn under Rune of Combat
   *  Prowess / Lasting Cadence) is a living Beast and gains its own buff, in BOTH phases (owner report
   *  2026-08-20: the hand-written shop half excluded `self`, so a shop-proc'd Grim buffed everyone but
   *  itself). A Grim that actually DIED is already out of `friends()` in either phase — combat filters the
   *  dead, and every shop death path removes the body from the board before its rattle fires. */
  // ── ARENA-MIGRATED (2026-08-20): one body in arena.ts serves both phases.
  deathrattleBuffTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const g = gold(arena);
    // `spellPower: true` (Grim, owner 2026-11-29: "Improves with Spell Power"): the side's Shop-spell power is added to
    // the BASE grant, per stat, read live when the Echo fires (`arena.spellPower()`, the fold every cast-a-spell minion
    // uses: Taragosa, Watcher, Ashen Broodlord). Gilded doubles the whole grant, so (base + spell power) x 2.
    const sp = params.spellPower === true ? arena.spellPower() : { attack: 0, health: 0 };
    // `bonusAttack` / `bonusHealth` (Season 1 Grim's kill tally, `grimKillBonus`): an improvement the phase WRAPPER read
    // off its own run state, added to the base like spell power. Absent = 0, so every other caller is unchanged.
    const a = (num(params.attack) + sp.attack + num(params.bonusAttack)) * g;
    const h = (num(params.health) + sp.health + num(params.bonusHealth)) * g;
    const many = Array.isArray(params.tribes) ? (params.tribes as string[]) : null;
    if (many) {
      const hit = new Set<ArenaBody>();
      for (const t of many) {
        for (const f of arena.friends()) {
          if (arena.isTribe(f, t) && !hit.has(f)) hit.add(f);
        }
      }
      arena.buffAllOfTribe([...hit], many, a, h);
      return;
    }
    const tribe = str(params.tribe) || 'any';
    arena.buffAllOfTribe(arena.friends().filter((f) => tribe === 'any' || arena.isTribe(f, tribe)), [tribe], a, h);
  },


  /** Echo: permanently buff every copy of a card type, run-wide (golden doubles). `cardId` defaults to
   *  the dying minion's own type. */
  deathrattleBuffCardTypeRunWide(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const cardId = typeof params.cardId === 'string' && params.cardId ? params.cardId : arena.self.cardId;
    arena.grantCardTypeBuff(cardId,
      (typeof params.attack === 'number' ? params.attack : 1) * g,
      (typeof params.health === 'number' ? params.health : 1) * g);
  },

  /** Errand Fiend / Imp Wrangler — summon `count` Imps (golden doubles), each optionally keyworded and
   *  buffed as it lands. GOLDEN DOUBLES THE PER-IMP BUFF TOO — Errand Fiend's goldenText prints "+2/+4",
   *  which the combat half honoured and the shop half silently didn't (drift fixed by unification). */
  summonImps(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const kw = typeof params.keyword === 'string' && params.keyword ? params.keyword : undefined;
    const a = (typeof params.attack === 'number' ? params.attack : 0) * g;
    const h = (typeof params.health === 'number' ? params.health : 0) * g;
    const count = (typeof params.count === 'number' ? params.count : 1) * g;
    for (let i = 0; i < count; i++) {
      const made = arena.summonToken('impscrap', kw ? { keyword: kw } : undefined);
      if (!made) break; // board full
      if (a > 0 || h > 0) arena.buff(made, a, h);
    }
  },

  /** Whenever you cast a Shop spell: your minions gain +atk/+hp (golden doubles). */
  spellCastBuffAll(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 1) * g;
    const h = (typeof params.health === 'number' ? params.health : 0) * g;
    if (a === 0 && h === 0) return;
    // Optional `tribe` filter (Earthbreaker: Dragons only) — omitted → buffs the whole side, as before.
    const tribe = typeof params.tribe === 'string' ? params.tribe : '';
    for (const f of arena.friends()) if (!tribe || arena.isTribe(f, tribe)) arena.buff(f, a, h);
  },

  /** Deathswarmer's spell-cast twin: your Undead gain +Attack EVERYWHERE, permanently (golden doubles). */
  spellCastBuffUndeadAttack(arena: EffectArena, params: Record<string, unknown>): void {
    arena.grantUndeadAttackAura((typeof params.attack === 'number' ? params.attack : 2) * (arena.self.golden ? 2 : 1));
  },

  /** Runekeg — whenever you cast a Shop spell: give `count` random OTHER minions of `tribe` +atk/+hp (golden
   *  doubles). Never the source: R-TARGET-03 made the old `excludeSelf` opt-in the rule (the param is now
   *  implied). Runebloom Matriarch used to share this and repeat under Rune of the Matriarch; its 2026-08-07
   *  rework moved it to `scGrantSpellCastExtra`, which now carries that rune. */
  onSpellCastBuffRandomTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const tribe = typeof params.tribe === 'string' ? params.tribe : '';
    // `improveEvery` (Petah, owner 2026-12-10): the grant grows by `stepAttack`/`stepHealth` for every `improveEvery`
    // Shop spells cast while THIS instance was on the board (`spellProgress`, ticked by `spellCastImproveSelf`).
    const every = typeof params.improveEvery === 'number' ? params.improveEvery : 0;
    const steps = every > 0 ? Math.floor(Math.max(0, arena.self.spellProgress ?? 0) / every) : 0;
    const a = ((typeof params.attack === 'number' ? params.attack : 3) + steps * num(params.stepAttack, 0)) * g;
    const h = ((typeof params.health === 'number' ? params.health : 3) + steps * num(params.stepHealth, 0)) * g;
    if (a <= 0 && h <= 0) return;
    const rng = arena.rng();
    {
      const pool = others(arena, (m) => !tribe || arena.isTribe(m, tribe));
      if (pool.length === 0) return;
      const want = Math.min(typeof params.count === 'number' ? params.count : 3, pool.length);
      for (let i = 0; i < want; i++) arena.buff(pool.splice(rng.int(pool.length), 1)[0]!, a, h);
    }
  },

  /** Fatecarver — each Shop spell buffs ONE random minion of each type (`oneOfEachType`). A Paragon takes its own slot, not every tribe's. Golden doubles. */
  onSpellCastBuffOnePerTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    // `spellPower: true` (Season 1 Fatecarver: "Improves with Spell Power"): Grim's rule, the side's spell power added to
    // the base per stat, read live at the cast, then Gilded doubles the total.
    const sp = params.spellPower === true ? arena.spellPower() : { attack: 0, health: 0 };
    const a = ((typeof params.attack === 'number' ? params.attack : 2) + sp.attack) * g;
    const h = ((typeof params.health === 'number' ? params.health : 2) + sp.health) * g;
    if (a <= 0 && h <= 0) return;
    for (const f of oneOfEachType(arena, arena.friends())) arena.buff(f, a, h);
  },

  /** Furlboggen (owner design 2026-11-23) — "When a Ruby is cast on this, cast a Ruby on another minion of each type."
   *  Once PER RUBY cast on it (`params.rubies`, the Trouble ruling: 2 Rubies are 2), it casts `count` Rubies (golden x2),
   *  each a separate real Ruby, on one random OTHER friend of each type (Fatecarver's selection, re-rolled per Ruby; itself never
   *  picked, so another Kobold can take the Kobold slot). OWNER RULING 2026-11-23: Rubies cast by a Furlboggen never
   *  trigger any Furlboggen. Held as a latch for the whole fan (a Ruby some OTHER effect casts in answer to one of
   *  these Rubies does not trigger one either), which is what bounds every Ruby chain through it. */
  /** GEM BASTION (Cascades, owner 2026-11-29): "When this loses Ward, it gains Ward again the next time a Ruby is
   *  cast on it." The card is printed with Ward, so a Bastion with no Ward has lost it: a Ruby CAST on it (every landing
   *  site tells its target; a bounce hop is not a cast) gives the Ward back. With its Ward up, nothing happens. Each
   *  adapter owns its Ward: combat's live flag (a `shieldUp` beat), the Shop's `DS` keyword. */
  rubyPlayedRegainWard(arena: EffectArena): void {
    if (!arena.hasShield(arena.self)) arena.grantShield(arena.self);
  },

  onRubyPlayedRubyEachType(arena: EffectArena, params: Record<string, unknown>): void {
    if (furlboggenCasting) return;
    const per = num(params.count, 1) * gold(arena);
    furlboggenCasting = true;
    try {
      for (let r = 0; r < num(params.rubies, 1); r++) {
        const self = arena.self.uid;
        for (const f of oneOfEachType(arena, arena.friends().filter((m) => m.uid !== self))) {
          for (let k = 0; k < per; k++) arena.playRubiesOn(f, 1);
        }
      }
    } finally { furlboggenCasting = false; }
  },

  /** Huntsman (owner design 2026-11-23) — "When any minion dies, gain +6/+6 permanently. Gains double in the Shop." The
   *  wrappers gate on a LIVING Huntsman that is not the dead body; the gain is `buffPermanent` (a Shop buff is permanent,
   *  a combat one carries home). `shopTimes` multiplies it in the Shop phase, End of Turn included. Golden doubles. */
  onAnyDeathGainSelf(arena: EffectArena, params: Record<string, unknown>): void {
    const m = gold(arena) * (arena.phase === 'shop' ? num(params.shopTimes, 1) : 1);
    arena.buffPermanent(arena.self, num(params.attack, 6) * m, num(params.health, 6) * m);
  },

  /** The asym on-summon buffer: when a friend of `tribe` is played/summoned beside this, buff THE ARRIVER by
   *  (base + this instance's `summonBonus`) × golden. The arriver rides `params.arriver` (merged by the
   *  wrappers from the dispatch payload). */
  /** Kennelmaster (owner rework 2026-11-14) — "When you summon a Beast, give it +N Attack. Avenge (4): Improve this
   *  by +1 Attack." ONE formula for both phases: `(base + summonBonus x step) x golden` per stat, where `summonBonus`
   *  counts the Avenge improves (`avengeImproveSummon`, x Rune of Mastery) and is permanent per instance. Golden
   *  doubles the base AND the step, never the earned accrual (GOLD_SCALED_ACCRUAL_CARDS halves the count at gild /
   *  triple, R-GILD-SUM-01), so a card using this body must be listed there. Shop: a permanent buff (the shop
   *  arena's `buff`); combat: a combat-only buff. Never buffs itself. The arriver rides `params.arriver`. */
  buffOnSummon(arena: EffectArena, params: Record<string, unknown>): void {
    const arriver = params.arriver as ArenaBody | undefined;
    if (!arriver || arriver.uid === arena.self.uid) return;
    const tribe = str(params.tribe);
    if (tribe && tribe !== 'any' && !arena.isTribe(arriver, tribe)) return;
    const g = gold(arena);
    const bonus = arena.self.summonBonus ?? 0;
    const a = (num(params.attack) + bonus * num(params.stepAttack, 1)) * g;
    // `alsoHealth` (Good Boy, owner 2026-12-10: "Your Kennelmasters also give Health"): Health equal to the Attack.
    const h = params.alsoHealth === true ? a : (num(params.health) + bonus * num(params.stepHealth, 1)) * g;
    if (a <= 0 && h <= 0) return;
    arena.buff(arriver, a, h);
  },

  summonBuffTribeAsym(arena: EffectArena, params: Record<string, unknown>): void {
    const arriver = params.arriver as ArenaBody | undefined;
    if (!arriver || arriver.uid === arena.self.uid) return;
    const tribe = typeof params.tribe === 'string' ? params.tribe : '';
    if (tribe && !arena.isTribe(arriver, tribe)) return;
    const g = arena.self.golden ? 2 : 1;
    const bonus = arena.self.summonBonus ?? 0;
    const a = ((typeof params.attack === 'number' ? params.attack : 2) + bonus) * g;
    const h = ((typeof params.health === 'number' ? params.health : 4) + bonus) * g;
    if (a <= 0 && h <= 0) return;
    arena.buff(arriver, a, h);
  },

  /** Spirit Pup's improve tick: each Shop spell advances this instance's `spellProgress` (× Rune of Mastery). */
  spellCastImproveSelf(arena: EffectArena, _params: Record<string, unknown>): void {
    arena.self.spellProgress = (arena.self.spellProgress ?? 0) + arena.improveReps();
    arena.logSpellProgress(arena.self.spellProgress);
  },

  /** Archmagus Guel — each Shop spell: give `count` random OTHER friends +atk/+hp, improving +1/+1 per 4
   *  spells cast while THIS instance is on the board (tick first, × Rune of Mastery; golden doubles the
   *  grant). Distinct targets per cast. */
  spellCastBuffOthers(arena: EffectArena, params: Record<string, unknown>): void {
    arena.self.spellProgress = (arena.self.spellProgress ?? 0) + arena.improveReps();
    arena.logSpellProgress(arena.self.spellProgress);
    const g = arena.self.golden ? 2 : 1;
    const step = Math.floor(arena.self.spellProgress / 4);
    const a = ((typeof params.attack === 'number' ? params.attack : 1) + step) * g;
    const h = ((typeof params.health === 'number' ? params.health : 1) + step) * g;
    const pool = arena.friends().filter((m) => m.uid !== arena.self.uid);
    const rng = arena.rng();
    const want = typeof params.count === 'number' ? params.count : 2;
    for (let i = 0; i < want && pool.length > 0; i++) {
      arena.buff(pool.splice(rng.int(pool.length), 1)[0]!, a, h);
    }
  },

  /** Thunderous Sovereign's improve half: each Shop spell accrues `step` into this instance's `summonBonus`
   *  (× Rune of Mastery), which its Start-of-Combat grant spends. */
  onSpellCastImproveSummon(arena: EffectArena, params: Record<string, unknown>): void {
    const amount = (typeof params.step === 'number' ? params.step : 1) * arena.improveReps();
    arena.self.summonBonus = (arena.self.summonBonus ?? 0) + amount;
    arena.logImprove(amount);
  },

  /** Spirit Worgen — when a Beast/Dragon is played beside it, gain base × (1 + spells this turn) × golden.
   *  THE SHOP FORMULA IS THE CARD (owner ruling 2026-08-04 + the printed text: "+3/+3, improves by +3/+3 per
   *  Shop spell" IS base×(1+spells)); the combat half's additive (base + spells) is retired. The arriver
   *  rides `params.arriver`; the body only checks its tribes. */
  summonBuffSelfTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const arriver = params.arriver as ArenaBody | undefined;
    if (!arriver || arriver.uid === arena.self.uid) return;
    const tribes = Array.isArray(params.tribes) ? (params.tribes as string[]) : [];
    if (!tribes.some((t) => arena.isTribe(arriver, t))) return;
    const spells = arena.spellsThisTurn() * arena.improveReps();
    const g = arena.self.golden ? 2 : 1;
    arena.buff(arena.self,
      (typeof params.attack === 'number' ? params.attack : 3) * g * (1 + spells),
      (typeof params.health === 'number' ? params.health : 3) * g * (1 + spells));
  },

  /** Hunter — when THIS minion's Attack rises: buff your OTHER minions by (base + accrual) × golden, then
   *  grow the accrual by base (× Rune of Mastery). THE SHOP FORMULA IS THE CARD (owner ruling 2026-08-04);
   *  combat's stepped ×(1 + floor(fires/every)) is retired, and `every` with it. Re-entrancy guards (our own
   *  +Attack grant must not re-fire this) stay in the wrappers. */
  onGainAttackBuffImproving(arena: EffectArena, params: Record<string, unknown>): void {
    const base = typeof params.attack === 'number' ? params.attack : 1;
    const m = (base + (arena.self.summonBonus ?? 0)) * (arena.self.golden ? 2 : 1);
    if (m > 0) {
      for (const f of arena.friends()) if (f.uid !== arena.self.uid) arena.buff(f, m, m);
    }
    const tick = base * arena.improveReps();
    arena.self.summonBonus = (arena.self.summonBonus ?? 0) + tick;
    arena.logImprove(tick); // the live-text countdown ticks mid-fight
  },

  /** Echo: summon `count` copies of a token (golden doubles the count UNLESS `fixed`; `goldenTokens` gilds
   *  the tokens instead — Manasaber's cubs; optional `keyword` rides the summon snapshot). UNIFIED TO THE
   *  COMBAT READING (owner confirm 2026-08-04): the shop half was missing `fixed`/`goldenTokens`, so a golden
   *  Imp King's shop Echo summoned 4 plain tokens where the card means 2. */
  deathrattleSummon(arena: EffectArena, params: Record<string, unknown>): void {
    const id = typeof params.tokenId === 'string' ? params.tokenId : '';
    if (!id) return;
    const total = (typeof params.count === 'number' ? params.count : 1)
      * (params.fixed ? 1 : arena.self.golden ? 2 : 1);
    // `goldenTokens: 'always'` (the Echo a GILDED Runic Beetle grafts, 2026-11-29): the token is gilded whatever the
    // carrier is, because the gild belongs to the Beetle that granted the Echo, not to the body that carries it.
    const golden = params.goldenTokens === 'always' || (!!params.goldenTokens && arena.self.golden === true);
    const kw = typeof params.keyword === 'string' && params.keyword ? params.keyword : undefined;
    for (let i = 0; i < total; i++) arena.summonToken(id, { keyword: kw, golden });
  },

  /** Echo: get a random Attachment (Magnetic minion) — golden grants two. */
  deathrattleGrantMagnetic(arena: EffectArena, _params: Record<string, unknown>): void {
    arena.grantRandomFromPool((c) => c.keywords.includes('M') && !c.token && !c.spell, arena.self.golden ? 2 : 1);
  },

  /** Get `count` random Dwarven Ales (golden doubles). A set without the Ales grants nothing rather than
   *  injecting unreachable cards. The attacker/rally guards stay with dispatch in the combat wrapper. */
  combatGrantAle(arena: EffectArena, params: Record<string, unknown>): void {
    arena.grantRandomFromPool(
      (c) => ALE_IDS.includes(c.id),
      (typeof params.count === 'number' ? params.count : 1) * (arena.self.golden ? 2 : 1));
  },

  /** Echo: give the `tribe` minions in your hand +a/+h (golden doubles). The first hand-buffing effect; its
   *  whole point is to exercise the R-HAND-02 channel in both phases. */
  deathrattleBuffHandTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = String(params.tribe ?? '');
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 0) * g;
    const h = (typeof params.health === 'number' ? params.health : 0) * g;
    if (a === 0 && h === 0) return;
    for (const card of arena.handMinions()) {
      if (tribe && !arena.isTribe(card, tribe)) continue; // the shared predicate — an all-types body counts
      arena.buffHand(card, a, h);
    }
  },

  // ── Set 3 Undead (owner roster 2026-09-09) ──────────────────────────────────────────────────────────────

  /** Noggin — Echo: a RANDOM friendly minion of `tribe` +a/+h (golden doubles). Seeded off the phase's own rng. */
  deathrattleBuffRandomTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = String(params.tribe ?? '');
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 2) * g;
    const h = (typeof params.health === 'number' ? params.health : 2) * g;
    const kw = typeof params.keyword === 'string' ? params.keyword : '';
    // `excludeSameCard` (Wolvie, owner 2026-12-06: "different beast so it cannot give another wolvie rise"): a body of
    // this same card (plain or Gilded) is never a target, so Wolvies cannot chain Rise into each other.
    const sameCardOut = params.excludeSameCard === true;
    const pool = arena.friends().filter((f) => f.uid !== arena.self.uid && (!sameCardOut || f.cardId !== arena.self.cardId) && (!tribe || arena.isTribe(f, tribe)));
    if (pool.length === 0) return;
    if (!kw) {
      arena.buff(pool[arena.rng().int(pool.length)]!, a, h);
      return;
    }
    // KEYWORD RIDER (Wolvie, owner batch 2026-09-24: "Echo: Give a Beast +2/+4 and Rise"): the stats AND the
    // keyword land on the same random other friend. Golden doubles the stats and, by the house keyword-grant
    // convention, picks 2 DIFFERENT bodies. A body that already has the keyword (for Rise: `hasReborn`, which
    // folds a spent combat Rise) is picked only when no body lacks it, so the keyword is never wasted while a
    // fresh target exists; the stats still land either way. `goldenTargets` overrides the gilded body count
    // (Wolvie, owner ruling 2026-09-24: "give 1 beast +4/+8" — one Beast, doubled stats).
    const count = arena.self.golden && typeof params.goldenTargets === 'number' ? Math.max(1, params.goldenTargets) : g;
    const has = (f: ArenaBody): boolean => (kw === 'R' ? arena.hasReborn(f) : f.keywords.includes(kw));
    const rng = arena.rng();
    const picked = new Set<string>();
    for (let i = 0; i < count; i++) {
      const left = pool.filter((f) => !picked.has(f.uid));
      if (left.length === 0) return;
      const fresh = left.filter((f) => !has(f));
      const from = fresh.length > 0 ? fresh : left;
      const t = from[rng.int(from.length)]!;
      picked.add(t.uid);
      // A keyword-only rider (Wolvie since 2026-10-07: "give a friendly Beast Rise", 0/0) skips the buff, so the log
      // and the beat carry no empty +0/+0.
      if (a > 0 || h > 0) arena.buff(t, a, h);
      if (!has(t)) {
        if (kw === 'R') arena.grantReborn(t);
        else arena.grantKeywordTo(t, kw);
      }
    }
  },

  /** Lodestar (set 3 Celestials, 2026-09-12) — Echo: a RANDOM friendly minion of `tribe` gains this body's MAX
   *  stats — its current Attack and its undamaged max Health (`maxHealth ?? health`: combat carries the separate
   *  max, the shop's printed Health IS its max). Owner: a 10/10 damaged to 10/5 then buffed +5/+5 hands over 15/15.
   *  No golden multiplier: a gilded body's doubled stats ARE its stats. Seeded off the phase's own rng. */
  deathrattleGiveMaxStatsRandomTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = String(params.tribe ?? '');
    const a = Math.max(0, arena.self.attack);
    const h = Math.max(0, arena.self.maxHealth ?? arena.self.health);
    if (a === 0 && h === 0) return;
    const pool = arena.friends().filter((f) => f.uid !== arena.self.uid && (!tribe || arena.isTribe(f, tribe)));
    if (pool.length === 0) return;
    arena.buff(pool[arena.rng().int(pool.length)]!, a, h);
  },

  /** Revenant — after a friendly minion Rises: this gains Ward (if it has none) and +a/+h, stacking per Rise.
   *  In the shop the gain is permanent by construction (owner 2026-09-09: "both the stats and the ward"). */
  onRiseBuffSelfWard(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 7) * g;
    const h = (typeof params.health === 'number' ? params.health : 7) * g;
    if (!arena.hasShield(arena.self)) arena.grantShield(arena.self);
    arena.buff(arena.self, a, h);
  },

  /** Rising Tide — when a friendly minion Rises: your minions ON BOARD and IN HAND +a/+h. The hand half rides
   *  `buffHand`, so in combat it is permanent (R-HAND-02) while the board half is a normal combat gain; in the
   *  shop both halves are permanent (owner 2026-09-09). */
  onRiseBuffBoardAndHand(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 4) * g;
    const h = (typeof params.health === 'number' ? params.health : 5) * g;
    for (const f of arena.friends()) arena.buff(f, a, h);
    for (const c of arena.handMinions()) arena.buffHand(c, a, h);
  },

  /** Rune of the Endless March (set 3 batch 2) — a GRAFT on every friendly Undead: when THIS body Rises, summon
   *  `count` copies of `tokenId` (a 1/1 Skeleton) beside it. The caller has already checked the riser is `self`;
   *  the arena's `summonToken` places it next to the riser in both phases (board full → nothing, as any summon). */
  onRiseSelfSummonToken(arena: EffectArena, params: Record<string, unknown>): void {
    const id = typeof params.tokenId === 'string' ? params.tokenId : '';
    if (!id) return;
    const count = typeof params.count === 'number' ? params.count : 1;
    for (let i = 0; i < count; i++) arena.summonToken(id);
  },

  /** Squatimus — a summon that does not fit: your minions +a/+h PERMANENTLY. `buffPermanent` is the arena's
   *  carry-back verb (combat records it as an Engrave-style gain; a shop buff is permanent already). */
  overflowBuffAllPermanent(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 2) * g;
    const h = (typeof params.health === 'number' ? params.health : 2) * g;
    // `pick: 'highestHealth'` (Season 1 Loxley: "give your 2 highest-health minions +10/+10 permanently"): only the `pickCount`
    // (default 1) friendly minions with the most Health right now, both chosen before either gains (itself included; a tie:
    // the left-most of the tied). Fewer minions than that: each gets it once.
    if (str(params.pick) === 'highestHealth') {
      const n = typeof params.pickCount === 'number' ? params.pickCount : 1;
      const tallest = [...arena.friends()].sort((x, y) => y.health - x.health).slice(0, n);
      for (const f of tallest) arena.buffPermanent(f, a, h);
      return;
    }
    for (const f of arena.friends()) arena.buffPermanent(f, a, h);
  },

  /** Ending (Set 3 Undead T7, owner 2026-10-23): "When you Overflow a minion, give your Undead Aura +4 Health." A summon
   *  that does not fit raises the run-wide Undead Aura through `grantUndeadAura`, Lantern of Souls' channel: the shop
   *  raises the run figure the board already reads; combat buffs the living Undead now and carries the gain home, so
   *  the Aura is permanent from either phase. Not a spell: no spell power. Gilded doubles. */
  overflowGrowUndeadAura(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const a = num(params.attack, 0) * g;
    const h = num(params.health, 4) * g;
    if (a > 0 || h > 0) arena.grantUndeadAura(a, h);
  },

  /** Bicycle Bob (Set 3 Undead, 2026-09-18) — a summon that does not fit: give ONE random OTHER friendly `tribe`
   *  minion +a/+h, where a/h are the printed base × (1 + `tribe` minions PLAYED this turn) × golden — "improves for
   *  every Undead played this turn". PERMANENT in both phases (R-BOB-PERMANENT-01): what it
   *  gives in combat goes home under its own name. Never Ben itself (R-TARGET-03: `others`). Ben counts himself when he was played
   *  this turn — `playedThisTurn` is the reducer's stamp, and a played Ben is an Undead played. No per-instance
   *  accrual: the whole scale is the turn's tally, so a gilded Ben needs no merge step. */
  overflowBuffRandomTribePerPlayed(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe);
    if (!tribe) return;
    const played = Number(arena.playedThisTurn(tribe)) || 0;
    const g = arena.self.golden ? 2 : 1;
    const a = num(params.attack, 1) * (1 + played) * g;
    const h = num(params.health, 1) * (1 + played) * g;
    const pool = others(arena, (m) => arena.isTribe(m, tribe)); // a fresh array, never the live board; never itself
    if (pool.length === 0) return;
    arena.buffPermanent(pool[arena.rng().int(pool.length)]!, a, h);
  },

  /** Big Huggies — Echo: put a named spell in hand (golden grants two). */
  deathrattleGrantSpell(arena: EffectArena, params: Record<string, unknown>): void {
    const id = typeof params.cardId === 'string' ? params.cardId : '';
    if (!id) return;
    // `count` (default 1) since the owner's 2026-10-10 "Echo: Get 2 Picnics."; golden doubles it.
    arena.grantNamedCard(id, (typeof params.count === 'number' ? params.count : 1) * (arena.self.golden ? 2 : 1));
  },

  /** Echo: put `count` copies of a named card in hand (golden doubles). */
  deathrattleGrantCardToHand(arena: EffectArena, params: Record<string, unknown>): void {
    const id = typeof params.cardId === 'string' ? params.cardId : '';
    if (!id) return;
    // `fixed` (Midas × Ancient of Death's graft): a hero-granted Echo, so a Gilded body does not double it.
    arena.grantNamedCard(id, (typeof params.count === 'number' ? params.count : 1) * (arena.self.golden && !params.fixed ? 2 : 1));
  },

  /** Echo: get `count` random Shop spells (golden doubles). `exactTier` pins the tier where the phase can
   *  express it (the shop); combat's settle-time channel keeps its legacy ≤-tavern-tier pick. */
  deathrattleGrantRandomSpell(arena: EffectArena, params: Record<string, unknown>): void {
    arena.grantRandomSpells(
      (typeof params.count === 'number' ? params.count : 1) * (arena.self.golden ? 2 : 1),
      typeof params.exactTier === 'number' ? params.exactTier : undefined);
  },

  /** Anvilshade Smith — Echo: summon `count` tokens that INHERIT this body's Attack when higher than their
   *  printed floor (buffing the Smith buffs what its death produces), swinging immediately in combat (the
   *  charge is meaningless in a shop and the adapter ignores it there). Golden doubles the count. */
  echoSummonInheritAttackAndCharge(arena: EffectArena, params: Record<string, unknown>): void {
    const id = typeof params.token === 'string' ? params.token : '';
    if (!id) return;
    const count = (typeof params.count === 'number' ? params.count : 1) * (arena.self.golden ? 2 : 1);
    // The Attack rides the summon as a FLOOR (`attackFloor`), not a post-hoc write on the returned body, so every
    // extra copy of this summon (Ancient of Genesis, Echo Warden) inherits it too (R-GENESIS-INHERIT-01).
    for (let i = 0; i < count; i++) {
      const made = arena.summonToken(id, { charge: true, attackFloor: arena.self.attack });
      if (!made) break; // board full
    }
  },

  /** Flowing Monk — when a summon can't fit the full board: PERMANENTLY buff `count` random friends by
   *  base × (1 + floor(overflows/improveEvery)) × golden, plus the triple's flat top-up. Then the overflow
   *  itself accrues (× Rune of Mastery) and announces, so the live text climbs. Distinct targets. */
  overflowBuffRandom(arena: EffectArena, params: Record<string, unknown>): void {
    const every = Math.max(1, typeof params.improveEvery === 'number' ? params.improveEvery : 5);
    const step = Math.floor((arena.self.summonBonus ?? 0) / every);
    const flat = (arena.self as { overflowBonus?: number }).overflowBonus ?? 0;
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 2) * (1 + step) * g + flat;
    const h = (typeof params.health === 'number' ? params.health : 2) * (1 + step) * g + flat;
    // `others` returns a fresh filtered array (never the live board — splicing the phase's own array would
    // remove minions from the actual board, Monk's old regression), and never the Monk itself (R-TARGET-03).
    const pool = others(arena);
    const rng = arena.rng();
    for (let i = 0; i < (typeof params.count === 'number' ? params.count : 2) && pool.length > 0; i++) {
      arena.buffPermanent(pool.splice(rng.int(pool.length), 1)[0]!, a, h);
    }
    const tick = arena.improveReps();
    arena.self.summonBonus = (arena.self.summonBonus ?? 0) + tick;
    arena.logImprove(tick);
  },

  /** Ex-Galloper — Echo: summon a copy of itself WITHOUT the Echo re-triggering. THE COPY INHERITS the body
   *  it was — buffed stats and keywords — in BOTH phases (owner ruling 2026-08-04; the shop used to summon a
   *  plain base card). Golden doubles the count, AND the copies of a gilded body are themselves Gilded
   *  (q-copy-gilded-badge, owner REVISE 2026-08-27: "exact copies without the echo, so they would be gilded
   *  too" — matching `scSummonCopy` / Mirrorhide's convention). */
  echoSummonCopyNoEcho(arena: EffectArena, params: Record<string, unknown>): void {
    const count = (typeof params.count === 'number' ? params.count : 1) * (arena.self.golden ? 2 : 1);
    const hp = Math.max(1, arena.self.maxHealth ?? arena.self.health);
    for (let i = 0; i < count; i++) {
      const made = arena.summonToken(arena.self.cardId, {
        attack: arena.self.attack, health: hp, keywords: [...arena.self.keywords], golden: arena.self.golden,
      });
      if (!made) break; // board full
      arena.stripEchoes(made); // the copy must not summon another on ITS death, and so on to the board cap
    }
  },

  /** Bane — whenever a Battlecry fires on your side: enchant your Imps (+ Fodder when `fodder`) run-wide,
   *  and apply Bane's Existence's Demon-widen — IN COMBAT TOO (owner ruling 2026-08-04; it was shop-only). */
  onBattlecryBuffFodder(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 1) * g;
    const h = (typeof params.health === 'number' ? params.health : 1) * g;
    if (params.fodder) arena.grantFodderAura(a, h);
    arena.grantImpAura(a, h);
    arena.applyBaneDemonWiden();
    // Flash Bane itself (+ any Fodder it enchanted) so the proc is visible even with no Imp out — the enchant
    // is run-wide, to the card TYPE. A shop FX stamp; combat's adapter no-ops (its FX ride the buff events).
    arena.stampKarwindFlash(arena.self);
    if (params.fodder) for (const f of arena.friends()) if (arena.isFodder(f)) arena.stampKarwindFlash(f);
  },

  /** Karwind — each Shout: your `tribe` gains +a/+h, except this minion's two NEIGHBOURS, who take the bigger
   *  adjacent grant INSTEAD. GOLDEN = 2× MAGNITUDE in both phases (owner ruling 2026-08-04; the shop used to
   *  pulse twice at base — equal totals, but one convention now). Karwind is its own tribe and never its own
   *  neighbour, so it takes the base grant. */
  onBattlecryBuffTribeAdjacentMore(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const tribe = typeof params.tribe === 'string' ? params.tribe : '';
    const a = (typeof params.attack === 'number' ? params.attack : 2) * g;
    const h = (typeof params.health === 'number' ? params.health : 2) * g;
    const adjA = (typeof params.adjAttack === 'number' ? params.adjAttack : 4) * g;
    const adjH = (typeof params.adjHealth === 'number' ? params.adjHealth : 4) * g;
    const friends = arena.friends();
    const i = friends.findIndex((f) => f.uid === arena.self.uid);
    const neighbours = new Set((i < 0 ? [] : [friends[i - 1], friends[i + 1]]).filter(Boolean).map((f) => f!.uid));
    for (const f of friends) {
      if (tribe && tribe !== 'any' && !arena.isTribe(f, tribe)) continue;
      const adj = neighbours.has(f.uid);
      arena.buff(f, adj ? adjA : a, adj ? adjH : h);
      arena.stampKarwindFlash(f);
    }
  },

  /** Echo: give ALL your minions (of `tribe`, if set) RISE. First body born from the ECHO FAMILY SWEEP — it
   *  was combat-only, so a shop-fired trigger (Funeral on Loan et al.) silently did nothing. Now it works in
   *  both phases with no ruling needed: the sentence is phase-blind. */
  deathrattleGrantRebornAll(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = typeof params.tribe === 'string' ? params.tribe : '';
    for (const f of arena.friends()) {
      if (f.uid === arena.self.uid || arena.hasReborn(f)) continue;
      if (tribe && !arena.isTribe(f, tribe)) continue;
      arena.grantReborn(f);
      arena.narrate(`${arena.nameOf(arena.self)} grants ${arena.nameOf(f)} Rise`);
    }
  },

  /** Rune of the Summit's grant (and kin): get `count` random minions of EXACTLY `tier` from your active
   *  tribes + neutral. Was shop-only; a combat-fired grant now lands via the replay's toHand flight. */
  deathrattleGainRandomMinion(arena: EffectArena, params: Record<string, unknown>): void {
    const tier = typeof params.tier === 'number' ? params.tier : 5;
    const tribes = arena.activeTribes();
    arena.grantRandomFromPool(
      (c) => {
        const d = c as { tier?: number; tribe?: string; tribe2?: string };
        return d.tier === tier && inRunTribes(d, tribes);
      },
      (typeof params.count === 'number' ? params.count : 1) * (arena.self.golden ? 2 : 1));
  },

  /** Legion Shepherd — Echo: summon `count` Imps (count FIXED — golden scales the grant, not the bodies);
   *  every Imp that can't fit instead improves your Imps EVERYWHERE, permanently, by +a/+h per overflow.
   *  ARENA-BORN shop half (owner report 2026-08-04: a borrowed Shepherd summoned nothing and never overflowed
   *  — it had no shop half at all). */
  deathrattleImpsOverflowGrant(arena: EffectArena, params: Record<string, unknown>): void {
    const total = typeof params.count === 'number' ? params.count : 4;
    let overflowed = 0;
    for (let i = 0; i < total; i++) {
      // Count landings by BOARD SIZE, not the summon's return — combat's summon can defer a body onto the
      // immediate-attack queue and return nothing for a summon that WILL land (the legacy half counted
      // `living()` length for exactly this reason; caught by the full-board overflow test).
      const before = arena.friends().length;
      arena.summonToken('impscrap');
      if (arena.friends().length === before) overflowed++; // didn't land → it overflowed
    }
    if (overflowed === 0) return;
    const g = arena.self.golden ? 2 : 1;
    arena.grantImpAura(
      (typeof params.attack === 'number' ? params.attack : 2) * g * overflowed,
      (typeof params.health === 'number' ? params.health : 2) * g * overflowed);
  },

  /** Blaster — Echo: deal `amount` to EVERY minion (golden doubles). In the shop that means your own board —
   *  a borrowed Blaster is a live grenade, by ruling. */
  deathrattleDamageAll(arena: EffectArena, params: Record<string, unknown>): void {
    arena.damageAll((typeof params.amount === 'number' ? params.amount : 3) * (arena.self.golden ? 2 : 1));
  },

  /** Set 2 rune Imp Legion's graft — Echo: deal `amount` to the LOWEST-Health living enemy, `hits` times (one per rune
   *  copy), re-reading the lowest before each hit. Ties go to the left-most. `fixed`: a Gilded Imp is not doubled (the
   *  Echo is the rune's, not the card's). ENEMY-FACING: `enemies()` is empty in the Shop, so it is inert there. */
  deathrattleDamageLowestEnemy(arena: EffectArena, params: Record<string, unknown>): void {
    const amount = num(params.amount, 3) * (params.fixed ? 1 : arena.self.golden ? 2 : 1);
    const hits = Math.max(1, num(params.hits, 1));
    for (let i = 0; i < hits; i++) {
      const foes = arena.enemies().filter((t) => t.health > 0);
      if (foes.length === 0) return;
      const target = foes.reduce((lo, t) => (t.health < lo.health ? t : lo));
      arena.damage(target, amount);
    }
  },

  /** Nanon — Echo: summon `count` tokens (count FIXED); every one that can't fit instead buffs your `tribe`
   *  minions +a/+h EACH (golden doubles the buff). ARENA-BORN shop half — same class as Legion Shepherd. */
  deathrattleSummonOverflowBuff(arena: EffectArena, params: Record<string, unknown>): void {
    const id = typeof params.tokenId === 'string' ? params.tokenId : '';
    if (!id) return;
    const total = typeof params.count === 'number' ? params.count : 6;
    let overflowed = 0;
    for (let i = 0; i < total; i++) {
      const before = arena.friends().length;
      arena.summonToken(id);
      if (arena.friends().length === before) overflowed++; // didn't land → it overflowed
    }
    if (overflowed === 0) return;
    const tribe = typeof params.tribe === 'string' ? params.tribe : '';
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 2) * g * overflowed;
    const h = (typeof params.health === 'number' ? params.health : 2) * g * overflowed;
    for (const f of arena.friends()) {
      if (!tribe || arena.isTribe(f, tribe)) arena.buff(f, a, h);
    }
  },

  /** Soulsman's kin — Echo: cast Lantern of Souls (golden casts twice). ARENA-BORN shop half: a shop-fired
   *  trigger now really casts the spell — the permanent Undead aura lands, and Guel / Spirit Pup / the rune
   *  meters all see a cast, because it IS one. */
  deathrattleCastTribeAttack(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = typeof params.tribe === 'string' && params.tribe ? params.tribe : 'undead';
    const amount = typeof params.amount === 'number' ? params.amount : 3;
    for (let i = 0; i < (arena.self.golden ? 2 : 1); i++) {
      arena.castTribeAttackSpell(tribe, amount, 'lanternofsouls');
    }
  },

  // ────────────────────────────────── THE SHOUT FAMILY ──────────────────────────────────
  // Every body added here + registered in FACTORIES shrinks replayCombatBattlecry's legacy switch, which now
  // dispatches FACTORIES-FIRST. When the switch is empty it dies, and COMBAT_REPLAYABLE_BATTLECRIES with it.

  /** Shout: summon `count` copies of a token (golden doubles — Alleycat 1 → 2, Shaper 2 → 4). */
  battlecrySummon(arena: EffectArena, params: Record<string, unknown>): void {
    const id = typeof params.tokenId === 'string' ? params.tokenId : '';
    if (!id) return;
    const count = (typeof params.count === 'number' ? params.count : 1) * (arena.self.golden ? 2 : 1);
    for (let i = 0; i < count; i++) arena.summonToken(id);
  },

  /** Shout: your `tribe` minions gain +atk/+hp (golden doubles; `includeSelf: false` for "other"). */
  battlecryBuffTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = typeof params.tribe === 'string' ? params.tribe : '';
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 0) * g;
    const h = (typeof params.health === 'number' ? params.health : 0) * g;
    const includeSelf = params.includeSelf !== false;
    for (const f of arena.friends()) {
      if (!arena.isTribe(f, tribe)) continue;
      if (!includeSelf && f.uid === arena.self.uid) continue;
      arena.buff(f, a, h);
    }
  },

  /** Imp Overseer's Shout: your Imps gain +atk/+hp, run-wide and permanent (golden doubles). */
  battlecryBuffImps(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    arena.grantImpAura(
      (typeof params.attack === 'number' ? params.attack : 2) * g,
      (typeof params.health === 'number' ? params.health : 2) * g);
  },

  /** Deathswarmer's Shout: your Undead gain +Attack EVERYWHERE, permanently (golden doubles). */
  battlecryBuffUndeadAttack(arena: EffectArena, params: Record<string, unknown>): void {
    arena.grantUndeadAttackAura((typeof params.amount === 'number' ? params.amount : 1) * (arena.self.golden ? 2 : 1));
  },

  /** Warhorn Captain's Shout: your OTHER `tribe` minions gain +Attack (golden doubles). */
  battlecryBuffTribeOthersAttack(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = typeof params.tribe === 'string' ? params.tribe : '';
    const a = (typeof params.attack === 'number' ? params.attack : 1) * (arena.self.golden ? 2 : 1);
    const h = (typeof params.health === 'number' ? params.health : 0) * (arena.self.golden ? 2 : 1); // Warhorn Captain, owner 2026-11-06
    if (a <= 0 && h <= 0) return;
    for (const f of arena.friends()) {
      if (f.uid === arena.self.uid) continue;
      if (tribe && !arena.isTribe(f, tribe)) continue;
      arena.buff(f, a, h);
    }
  },

  /** Frenzied Excavator's Shout: play `rubies` Rubies on ALL your minions (golden doubles). N SEPARATE
   *  Rubies, not one of N× magnitude — "play 2 Rubies has to mean two" (the shop half's documented design:
   *  a gilded Excavator pays a Ruby Broker twice and bounces an Idol twice). Unification FIXES the combat
   *  half to that per-Ruby trigger count — it used to fold `per` into one notification. */
  battlecryPlayRubiesAll(arena: EffectArena, params: Record<string, unknown>): void {
    const per = (typeof params.rubies === 'number' ? params.rubies : 1) * (arena.self.golden ? 2 : 1);
    if (per <= 0) return;
    // `tribe` (Shardluck, owner 2026-10-23): only that tribe's friends (dual-tribe / All-types count), self included.
    const tribe = str(params.tribe);
    for (const f of arena.friends()) {
      if (tribe && !arena.isTribe(f, tribe)) continue;
      for (let r = 0; r < per; r++) arena.playRubiesOn(f, 1);
    }
  },

  /** VAULTKEEPER (owner 2026-10-10): "When this gains Attack, give adjacent Dragons +3/+4." The body only — the
   *  trigger ("THIS gained Attack") and the R-VAULT-01 guard live with each phase's dispatch. `all` (Rune of the
   *  Vaultkeeper: "Your Vaultkeepers buff all Dragons") widens the reach to every OTHER friendly `tribe` body; never
   *  itself either way. Golden doubles the grant. */
  onGainAttackBuffAdjacentTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = String(params.tribe ?? '');
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 3) * g;
    const h = (typeof params.health === 'number' ? params.health : 4) * g;
    if (a <= 0 && h <= 0) return;
    const ok = (f: ArenaBody): boolean => f.uid !== arena.self.uid && (!tribe || arena.isTribe(f, tribe));
    const targets = params.all ? others(arena, ok) : arena.neighboursOf(arena.self).filter(ok);
    for (const t of targets) arena.buff(t, a, h);
  },

  /** Targeted stat Shout (Brood Whelp / Baby Gastrid's kin): buff the chosen friend — or, unchosen (a
   *  Myra / Dawnclaw / Shrieker re-fire, or combat), a RANDOM OTHER friend honouring `targetTribe` (R-TARGET-07).
   *  NEVER itself (R-TARGET-03, owner 2026-09-18 — the old self fallback is gone: no eligible other → no grant).
   *  The chosen target rides `params.target`, merged by the shop wrapper. */
  battlecryBuffTarget(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    // `perPlayedTribe` (Humphry, R-HUMPHRY-01): ONE lump buff = the +2/+2 BASELINE plus +2/+2 for every OTHER Dragon
    // played this turn (owner 2026-10-10: "humphry should buff +2/+2 baseline, not 0/0 baseline"), so it is never +0/+0.
    // A real play from hand (the Shop wrapper passes the player's chosen `target`) has already recorded its own play in
    // the tally, so that one entry is itself, not an "other". A re-fire (Shrieker, a Shout repeater, any combat fire) is
    // not a play: every Dragon played this turn is an other. Combat reads the side's frozen per-tribe map.
    const per = typeof params.perPlayedTribe === 'string'
      ? 1 + Math.max(0, arena.playedThisTurn(params.perPlayedTribe) - (params.target !== undefined ? 1 : 0))
      : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 0) * g * per;
    const h = (typeof params.health === 'number' ? params.health : 0) * g * per;
    if (a <= 0 && h <= 0) return;
    let target = params.target as ArenaBody | undefined;
    if (!target) {
      const restrict = arena.targetTribe();
      const ok = (f: ArenaBody): boolean => !restrict || arena.isTribe(f, restrict);
      // R-TARGET-07: a RANDOM legal Dragon/friend per trigger, never the highest-Attack one every time.
      target = pickAutoTarget(arena.rng(), others(arena, ok)); // never itself (R-TARGET-03)
      if (!target) return;
    }
    arena.buff(target, a, h);
  },

  /** Targeted keyword Shout (Toxin Tender / Plaguebringer): grant keyword(s) to the chosen friend — or
   *  auto-pick a RANDOM friend that still LACKS one (never wasting it), honouring `targetTribe` (R-TARGET-07).
   *  Unification FIXED drift: combat's auto-pick ignored both the lacks-check and the tribe restriction. */
  battlecryGrantKeyword(arena: EffectArena, params: Record<string, unknown>): void {
    const kws = Array.isArray(params.keywords) ? (params.keywords as string[]) : [];
    if (kws.length === 0) return;
    let target = params.target as ArenaBody | undefined;
    if (!target) {
      const restrict = arena.targetTribe();
      const lacks = (f: ArenaBody): boolean => kws.some((k) => !f.keywords.includes(k));
      const ok = (f: ArenaBody): boolean => lacks(f) && (!restrict || arena.isTribe(f, restrict));
      // R-TARGET-07: a RANDOM friend that still lacks one, never the highest-Attack one every time.
      target = pickAutoTarget(arena.rng(), others(arena, ok)); // never itself (R-TARGET-03 — the old self fallback is gone)
      if (!target) return;
    }
    for (const k of kws) {
      if (!target.keywords.includes(k)) arena.grantKeywordTo(target, k);
    }
  },

  /** Runic Beetle (owner card notes 2026-11-29, every set): "give a friendly Beast Echo: summon a T-Rex Baby with Taunt."
   *  Grafts a `deathrattleSummon` Echo (`tokenId` x `count`, with `keyword`) onto the chosen friend through
   *  `graftEffect`, the channel Grave Body and Sunmane use: permanent in the Shop (`grantedEffects`, so it fights with
   *  the body and shows the Echo badge), for the fight in combat (R-BUFF-PERM). A real Echo in both phases, so every
   *  Echo multiplier and strip applies. Unchosen (a Dawnclaw / Shrieker re-fire, or combat) it takes a RANDOM other
   *  friend honouring `targetTribe` (R-TARGET-07), never itself (R-TARGET-03).
   *
   *  The grafted Echo is `fixed`: one summon whatever the carrier is. A GILDED granter grafts the Gilded form instead
   *  (`goldenTokens: 'always'`, T-Rex's own Gilded line: "summon a Gilded T-Rex Baby"). Each grant is its own graft, so
   *  two Beetles on one body are two Echoes. */
  battlecryGrantSummonEcho(arena: EffectArena, params: Record<string, unknown>): void {
    const tokenId = typeof params.tokenId === 'string' ? params.tokenId : '';
    if (!tokenId) return;
    let target = params.target as ArenaBody | undefined;
    if (!target) {
      const restrict = arena.targetTribe();
      const ok = (f: ArenaBody): boolean => !restrict || arena.isTribe(f, restrict);
      target = pickAutoTarget(arena.rng(), others(arena, ok));
      if (!target) return;
    }
    const kw = typeof params.keyword === 'string' ? params.keyword : '';
    arena.graftEffect(target, {
      on: 'onDeath',
      do: 'deathrattleSummon',
      params: {
        tokenId,
        count: typeof params.count === 'number' ? params.count : 1,
        fixed: true,
        ...(kw ? { keyword: kw } : {}),
        ...(arena.self.golden ? { goldenTokens: 'always' } : {}),
      },
    });
  },

  /** Oathshield Orin's Shout: THIS minion gains a keyword (golden re-grants the same one — no stronger). */
  battlecryGainKeyword(arena: EffectArena, params: Record<string, unknown>): void {
    const kw = typeof params.keyword === 'string' ? params.keyword : '';
    if (kw && !arena.self.keywords.includes(kw)) arena.grantKeywordTo(arena.self, kw);
  },

  /** Cinderwing Matron's Shout: permanently raise run-wide spell power (golden doubles). */
  battlecryBuffSpellPower(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    arena.grantSpellPower(
      (typeof params.attack === 'number' ? params.attack : 0) * g,
      (typeof params.health === 'number' ? params.health : 0) * g);
  },

  /** Foam Reader's kin — Shout: permanently raise the run's spell power (golden doubles). The run-channel
   *  twin of `battlecryBuffSpellPower`; kept as its own id because content names them separately. */
  battlecryGrantSpellPowerRun(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    arena.grantSpellPower(
      (typeof params.attack === 'number' ? params.attack : 0) * g,
      (typeof params.health === 'number' ? params.health : 0) * g);
  },

  /** The Godfodder (option A) — Shout: your Fodder gain +atk/+hp run-wide, permanently (golden doubles) —
   *  the same whole-ritual Fodder enchant Bane stacks (`grantFodderAura`). */
  battlecryBuffFodder(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    arena.grantFodderAura(
      (typeof params.attack === 'number' ? params.attack : 1) * g,
      (typeof params.health === 'number' ? params.health : 1) * g);
  },

  /** Scrap Herald — Shout: your Magnetics ("Attachments") gain +atk/+hp WHEREVER they are, permanently
   *  (golden doubles) — the Magnetic sibling of the Undead attack aura, with a Health half. */
  /** Splitboon Adept (Choose One): give the two adjacent bodies +atk/+hp — golden doubles. Shout family, so a
   *  combat re-fire (Ryme / Myra) buffs its neighbours in the fight, exactly as Conductor's does. */
  battlecryBuffAdjacent(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    const a = (typeof params.attack === 'number' ? params.attack : 0) * g;
    const h = (typeof params.health === 'number' ? params.health : 0) * g;
    if (a <= 0 && h <= 0) return;
    for (const adj of arena.neighboursOf(arena.self)) arena.buff(adj, a, h);
  },

  /** SUPERSEDED IN PART 2026-12-05 (R-CONDUCTOR-PER-PLAYED-01): the Shout only GRANTS +(base + N) (× 2 Gilded); N grows by
   *  `step` for every Conductor PLAYED from hand (the Shop play path), no longer on each Shout trigger. The history:
   *  Conductor — Shout: give the two ADJACENT minions +(base + N) and then improve EVERY Conductor by `step`
   *  (owner 2026-10-24: "every played conductor should buff every other conductor's buff" + "it improves by
   *  +3/+3 each trigger of the shout"). N is the RUN-WIDE `conductorBuff`, so the improvement reaches every
   *  Conductor wherever it is — Shop, hand, board, a Discover, one found later. EVERY trigger of the Shout steps
   *  it: the play, a shop re-fire (Moira, Ryme, Dawnclaw, a hero power), a combat re-fire (Parting Cry, Rune of
   *  Shared Scripture). Grant first, then improve: the triggers pay +3/+3, +6/+6, +9/+9, ... In combat the
   *  adjacent grant is a plain (combat-only) buff but the step is permanent — it carries back at settle (owner
   *  2026-10-24). Gilded doubles the applied grant AND the step (owner 2026-12-02: "Gilded conductor isn't improving the
   *  improve text ... should be 4/4"); Rune of Mastery multiplies the step.
   *  `summonBonus` is the LEGACY per-copy accrual of the 2026-09-23 design (no longer written): a copy that
   *  accrued one before this change, or an old recorded board, keeps paying it on top. */
  battlecryConductorAdjacent(arena: EffectArena, params: Record<string, unknown>): void {
    const n = orchestralBonus(arena, params) + (arena.self.summonBonus ?? 0);
    const g = gold(arena);
    const a = ((typeof params.attack === 'number' ? params.attack : 3) + n) * g;
    const h = ((typeof params.health === 'number' ? params.health : 3) + n) * g;
    for (const adj of arena.neighboursOf(arena.self)) arena.buff(adj, a, h);
    improveOrchestral(arena, params); // Season 1's Conductor (`improve`): every trigger improves (R-S6-ORCHESTRAL-01)
    // The base card has no `improve`: no step here any more (owner balance 2026-12-05, R-CONDUCTOR-PER-PLAYED-01): the improvement grows when a
    // Conductor is PLAYED (`conductorOnPlayed` in the Shop's play path), never on a Shout trigger, so a re-fire
    // (Moira, Ryme, Dawnclaw, a hero power, a combat re-fire) pays the current grant and leaves it as it is.
  },

  battlecryBuffMagnetics(arena: EffectArena, params: Record<string, unknown>): void {
    const g = arena.self.golden ? 2 : 1;
    arena.grantMagneticAura(
      (typeof params.attack === 'number' ? params.attack : 2) * g,
      (typeof params.health === 'number' ? params.health : 2) * g);
  },

  /** Elderhorn "Hunt" — Shout: your Beast Rallies/Slaughters trigger `extra` more times, permanently
   *  (golden doubles). */
  battlecryGrantBeastHunt(arena: EffectArena, params: Record<string, unknown>): void {
    arena.grantBeastExtra((typeof params.extra === 'number' ? params.extra : 1) * (arena.self.golden ? 2 : 1), 0);
  },

  /** Elderhorn "Ritual" — Shout: your Beast Echoes trigger `extra` more times, permanently (golden doubles). */
  battlecryGrantBeastRitual(arena: EffectArena, params: Record<string, unknown>): void {
    arena.grantBeastExtra(0, (typeof params.extra === 'number' ? params.extra : 1) * (arena.self.golden ? 2 : 1));
  },

  // ── RALLY FAMILY (Step 3 item 4) ───────────────────────────────────────────────────────────────────────
  //
  // Rally is an `onAttack` trigger, so COMBAT owns the dispatch: the wrapper in `FACTORIES` keeps the payload
  // guard that decides WHOSE attack this is (`minion !== self` for an own-swing Rally, `minion.side` for an
  // ally-attack watcher) and hands the body the attacker as `params.attacker`. The shop's dispatcher
  // (`fireRallies`) supplies the same shape at End of Turn under Rune of Lasting Cadence.
  //
  // PERMANENCE. Every buff below is a PLAIN `arena.buff` unless the printed card says otherwise, which means:
  // temporary in combat (the legacy behaviour, unchanged — this side is a pure refactor) and permanent in the
  // shop, because a shop buff is permanent by definition. Where a card promises permanence regardless of phase
  // — Paragon's "permanently", Boulderdash/Blazer's permanent Rubies, every run-channel grant (Ruby power,
  // spell power, Undead aura, shop enchant, Imp aura, Attachment enchant) — the body says so explicitly, via
  // `buffPermanent`, the `permanent` flag on `playRubiesOn`, or the run channel itself.
  //
  // ENEMY-FACING RALLIES no-op in the shop by MEMBERSHIP, not by a phase check: `enemies()` is empty there and
  // `params.target` is absent, so `rallyDamageRandomEnemy` and `onAttackStripKeywords` fall out of their own
  // "nothing to hit" guard before they draw RNG or touch state.

  /** Rally — when THIS minion attacks, buff friendly minions (+atk/+hp). No extra params = every other living
   *  friend; `tribe` restricts (dual-types count) and `count` caps how many are hit, a random pick when more
   *  are eligible (Supporter: 2 friendly Dragons). Golden doubles the magnitude. `self: true` counts the Rallying minion
   *  too ("give your minions"); `fixed: true` = a hero-granted Rally, so a Gilded body gives the same (the rune-graft
   *  rule; Nadja × Ancient of War's graft, 2026-10-06). Both default off, so every printed card is unchanged. */
  rallyBuff(arena: EffectArena, params: Record<string, unknown>): void {
    const g = params.fixed ? 1 : gold(arena);
    const attack = num(params.attack, 1) * g;
    const health = num(params.health, 1) * g;
    const tribe = str(params.tribe);
    const withSelf = params.self === true;
    let friends = arena.friends().filter((m) => (withSelf || m.uid !== arena.self.uid) && (!tribe || arena.isTribe(m, tribe)));
    const cap = num(params.count, 0); // 0 = all eligible friends
    if (cap > 0 && friends.length > cap) {
      const pickable = [...friends];
      const rng = arena.rng();
      friends = [];
      for (let i = 0; i < cap && pickable.length > 0; i++) {
        const m = rng.pick(pickable);
        pickable.splice(pickable.indexOf(m), 1);
        friends.push(m);
      }
    }
    for (const m of friends) arena.buff(m, attack, health);
  },

  /** Chimerus — Rally: give up to 2 friendly Dragons +Health equal to its own Health. MAX Health, not the
   *  damaged current value (owner ruling 2026-08-08). `excludeId` drops minions of that card id ("different",
   *  R-TARGET-02, owner 2026-11-25: a Chimerus never feeds a Chimerus). Golden runs the whole hand-out TWICE (re-picking each
   *  round). In the shop a card's printed Health IS its max, so `maxHealth ?? health` reads correctly in both. */
  rallyGiveHealthToDragons(arena: EffectArena, params: Record<string, unknown> = {}): void {
    const exclude = str(params.excludeId);
    // `tribe` (Season 1 Corporal Krane: "2 different friendly minions"): the type the targets must be; '' = any minion.
    // Absent = Dragon (Chimerus).
    const named = params.tribe;
    const tribe = named === undefined ? 'dragon' : str(named);
    const amt = arena.self.maxHealth ?? arena.self.health;
    if (amt <= 0) return;
    const rng = arena.rng();
    for (let round = 0; round < gold(arena); round++) {
      const pickable = arena.friends().filter((m) => m.uid !== arena.self.uid && (!exclude || m.cardId !== exclude) && (!tribe || arena.isTribe(m, tribe)));
      for (let i = 0; i < 2 && pickable.length > 0; i++) {
        const m = rng.pick(pickable);
        pickable.splice(pickable.indexOf(m), 1);
        arena.buff(m, 0, amt);
      }
    }
  },

  /** Badgington / Perfect Core's weld — Rally: get a random Shop spell (golden 2). */
  rallyGrantSpell(arena: EffectArena, _params?: Record<string, unknown>): void {
    arena.grantRandomFromPool((c) => !!c.spell && !c.token, gold(arena));
  },

  /** Mechanical Jouster — Rally: get a random Magnetic MECH (golden 2 per rally). */
  rallyGrantMagnetic(arena: EffectArena, params: Record<string, unknown>): void {
    arena.grantRandomFromPool(
      (c) => c.keywords.includes('M') && defIsTribe(c, 'mech') && !c.token && !c.spell, // R-ALL-TYPES-EVERYWHERE-01
      num(params.count, 1) * gold(arena),
    );
  },

  /** Paragon — whenever you TRIGGER A RALLY, give a minion of every type +atk/+hp, PERMANENTLY.
   *
   *  One RANDOM member of each tribe on your board (`oneOfEachType`, R-ONE-PER-TRIBE-RANDOM-01), plus every
   *  all-type body (an all-type minion IS a minion of every type, so Paragon always pays itself). The gate is
   *  the ATTACKER's `RL` keyword — an ordinary ally swing is not a Rally.
   *
   *  `buffPermanent` states the permanence the card prints: in combat it accrues `permaGain` (the Flowing Monk
   *  channel) so the gifts ride home; in the shop a buff is already permanent.
   *
   *  `permanent: false` (Standard Bearer, owner 2026-09-01) makes the gift last the FIGHT only — the same
   *  recipients, the same fan-out, just an ordinary `buff` that never accrues `permaGain`. A param rather
   *  than a second factory because permanence is the ONLY thing the two cards disagree about, and splitting
   *  them would have left two copies of the pick-one-per-tribe rule to keep in step. Defaults to permanent,
   *  so Paragon and every existing author keep the behaviour they printed. */
  onRallyBuffOnePerTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    if (!attacker || !attacker.keywords.includes('RL')) return;
    // SELF-ONLY (Standard Bearer): its text prints "**Rally:**", meaning ITS OWN rally — not Paragon's
    // board-wide watch on every ally's Rally. But this effect is a `RALLY_WATCHER_EFFECT`, so the shared
    // dispatch INVOKES it for every Rally attacker (combat's `refireRallyWatchers`, and the shop adapter which
    // — unlike the self-rally adapters — carries no `payload.minion !== self` guard). Gate it to no-op unless
    // the attacker IS this body. Paragon omits the flag and stays the watcher its text promises. A param, not a
    // second factory, for the same reason `permanent` is one — the two cards disagree about only this. (owner
    // report 2026-09-03: Standard Bearer was buffing whenever ANY Rally minion attacked.)
    if (params.selfOnly === true && attacker.uid !== arena.self.uid) return;
    // `fixed` (a hero grant, Brackus × Ancient of Bonds, ancient pass 1): the printed +a/+h, never doubled by a Gilded body.
    const g = params.fixed === true ? 1 : gold(arena);
    // IMPROVE (Paragon, owner 2026-12-14: "...+3/+3 permanently and improve this"): the grant is
    // (base + this copy's accrual) x golden, and every Rally adds `improve` to the accrual. It rides the per-instance
    // `summonBonus` like Trophy Stalker's, so it persists in the Shop and carries home from a fight. Absent on
    // Standard Bearer and the Brackus grant, which stay flat.
    const improveStep = num(params.improve, 0);
    const accrued = improveStep > 0 ? (arena.self.summonBonus ?? 0) : 0;
    const a = (num(params.attack, 3) + accrued) * g;
    const h = (num(params.health, 3) + accrued) * g;
    // NOT `others(arena)`: Paragon is itself "a minion of every type" and the owner's worked example (2 Dragons + a
    // Beast + Paragon → one Dragon, the Beast, Paragon) has it collecting its own payout — a positional/identity
    // membership, not a chosen target, so R-TARGET-03 leaves it alone. Flagged in the 2026-09-18 handoff.
    const recipients = oneOfEachType(arena, arena.friends());
    const permanent = params.permanent !== false;
    for (const r of recipients) {
      if (permanent) arena.buffPermanent(r, a, h);
      else arena.buff(r, a, h);
    }
    if (improveStep > 0) {
      const inc = improveStep * arena.improveReps(); // Rune of Mastery: the Improve applies twice
      arena.self.summonBonus = accrued + inc;
      arena.logImprove(inc);
    }
  },

  /** Taragosa / Fatecarver — when any ally attacks, CAST GROWTH: buff every living friend. A real cast
   *  (`castRepeat`), so it inherits the run's spell power and every per-spell watcher sees it; golden casts
   *  twice. `option` gates the Choose One branch (absent = ungated, so Taragosa is unaffected). */
  onAllyAttackCastGrowth(arena: EffectArena, params: Record<string, unknown>): void {
    if (num(params.option, -1) >= 0 && arena.self.chosenOption !== num(params.option, -1)) return;
    const sp = arena.spellPower();
    const a = num(params.attack, 3) + sp.attack;
    const h = num(params.health, 4) + sp.health;
    arena.castRepeat(str(params.spellId) || undefined, () => {
      for (const m of arena.friends()) arena.buff(m, a, h);
    });
  },

  /** Embercrest — Rally: re-trigger the Shouts of your other `tribe` minions. Routed through the shared
   *  Shout-replay ritual (`replayShout`), which in combat also emits `battlecryTriggered` so Karwind / Bane /
   *  Embermouth proc, and in the shop counts the Shout for the quest tallies. Golden re-triggers each twice. */
  rallyTriggerTribeShouts(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe);
    const reps = gold(arena);
    for (const m of arena.friends()) {
      if (m.uid === arena.self.uid) continue;
      if (tribe && !arena.isTribe(m, tribe)) continue;
      if (!arena.hasEffect(m, 'onPlay')) continue;
      // No `narrate` here: in combat `replayShout` logs a counted `shout` event per fire (the Combat Log names
      // it from that), and the shop's narrate is a no-op — a narration line on top would double the log.
      for (let r = 0; r < reps; r++) arena.replayShout(m);
    }
  },

  /** Ancients × the Auctioneer (War, owner 2026-09-26) — a grafted "Rally: trigger this minion's Shout". The shared
   *  Shout-replay ritual (`replayShout`: combat folds Drakko and emits `battlecryTriggered`; the shop runs
   *  `replayBattlecry`). ONE fire per Rally: the graft is the hero's, not the card's, so a gild doubles the Shout's own
   *  magnitude (as any gilded Shout does) rather than the trigger count. */
  rallyTriggerOwnShout(arena: EffectArena, _params?: Record<string, unknown>): void {
    if (!arena.hasEffect(arena.self, 'onPlay')) return;
    arena.replayShout(arena.self);
  },

  /** Trophy Stalker — Rally: give all your `tribe` +N/+N (`buffAllOfTribe`, R-AURA-03), where N GROWS by `step`
   *  each rally. The accrual rides `summonBonus` (per-instance, carried back), so the printed live text climbs. */
  rallyTribeAuraGrowing(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe) || 'beast';
    const g = gold(arena);
    const bonus = arena.self.summonBonus ?? 0;
    const a = (num(params.attack, 3) + bonus) * g;
    const h = (num(params.health, 3) + bonus) * g;
    if (a > 0 || h > 0) {
      arena.buffAllOfTribe(arena.friends().filter((m) => tribe === 'any' || arena.isTribe(m, tribe)), [tribe], a, h);
    }
    const inc = num(params.step, 1) * arena.improveReps(); // Rune of Mastery: the Improve applies twice
    arena.self.summonBonus = bonus + inc;
    arena.logImprove(inc);
  },

  /** Errand Fiend — Rally: summon an Imp AND enchant your Imps run-wide (golden doubles both). `attack` / `health`
   *  split the enchant when the two stats differ (Season 1 Jorge, 2026-12-21: "+1/+2"); absent, both read `amount`. */
  rallySummonImpBuffImps(arena: EffectArena, params: Record<string, unknown>): void {
    const g = gold(arena);
    for (let i = 0; i < g; i++) arena.summonToken('impscrap');
    const n = num(params.amount, 1);
    arena.grantImpAura(num(params.attack, n) * g, num(params.health, n) * g);
  },

  /** Angie (Season 1 Demon, owner planner 2026-12-21): "When a friendly minion takes damage, give your Imps +3/+4 this
   *  game." One landed hit on any friendly body (itself included) = one run-wide Imp enchant (`grantImpAura`: the living
   *  Imps now, every later Imp, carried home from combat). Gilded doubles. The wrappers own the "friendly, landed" guard. */
  onFriendlyDamagedBuffImps(arena: EffectArena, params: Record<string, unknown>): void {
    const g = gold(arena);
    const a = num(params.attack, 0) * g;
    const h = num(params.health, 0) * g;
    if (a || h) arena.grantImpAura(a, h);
  },

  /** Sunmane Herald — Rally: give your OTHER `tribe` minions +Attack and GRAFT this rally onto them, so every
   *  Beast it touches becomes another Herald.
   *
   *  The escalation is EMERGENT (owner spec 2026-07-25): a carrier grants whatever it has ACCUMULATED
   *  (`rallySpreadAtk`) plus its own printed base, so later carriers hand out more purely because they were
   *  handed more. It never buffs the ATTACKER, which is what keeps Sunmane itself granting its printed +3
   *  forever. Only the printed card carries a base; the graft is written `attack: 0`. Accumulation is
   *  per-instance, so a body that dies loses its stacks and a fresh arrival starts empty. */
  //
  // RUNE OF THE SUNPONY (owner 2026-10-07) drives this SAME body with the rune as the source: `fixed: true` grants
  // exactly `params.attack` (no Gilded doubling, no accrual read off the attacking Beast, which is not the source)
  // and `includeSelf: true` ("all of your Beasts": the attacking Beast is one of them, since the rune has no body).
  // The graft it hands out is the identical Sunmane spread-Rally, so the two never stack a second graft on a body.
  rallySpreadTribeBuff(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe) || 'beast';
    const fixed = params.fixed === true;
    const value = fixed ? num(params.attack, 0) : num(params.attack, 0) * gold(arena) + (arena.self.rallySpreadAtk ?? 0);
    if (value <= 0) return;
    // `combatOnly` rides the graft too (owner ruling 2026-08-20): a carrier's spread-Rally is as shop-inert
    // as the printed Sunmane one — the loop this scopes out must not re-enter through a grafted copy. Written as
    // `{ tribe, attack: 0 }` so the rune's `fixed` / `includeSelf` never leak into a carrier's Rally.
    const graft: EffectDef = { on: 'onAttack', do: 'rallySpreadTribeBuff', params: { tribe, attack: 0 }, combatOnly: true };
    const includeSelf = params.includeSelf === true;
    for (const m of arena.friends()) {
      if ((!includeSelf && m.uid === arena.self.uid) || !arena.isTribe(m, tribe)) continue; // never the attacker — see above (the rune excepted)
      // R-FX-SUNMANE-WAVE-01: marks this buff's event as the spreading Rally, so the presentation draws the Solar Wave
      // for it (resolution never reads the mark; the Shop never runs this body: `combatOnly`).
      arena.buff(m, value, 0, arena.phase === 'combat' ? { rallySpread: true } : undefined);
      // Clamped: the growth is exponential in a long fight and would otherwise reach Infinity and poison
      // every downstream stat as NaN. The ceiling is far past any reachable board strength.
      m.rallySpreadAtk = Math.min((m.rallySpreadAtk ?? 0) + value, RALLY_SPREAD_CAP);
      if (!arena.hasEffect(m, 'onAttack', 'rallySpreadTribeBuff')) {
        if (!m.keywords.includes('RL')) arena.grantKeywordTo(m, 'RL', true); // so the UI reads it as a Rally minion
        arena.graftEffect(m, graft);
      }
    }
  },

  /** Crownvein Vanguard — Rally: improve your Rubies (× golden), through the permanent Ruby-power channel. */
  rallyRubyStatGain(arena: EffectArena, params: Record<string, unknown>): void {
    const g = gold(arena);
    const v = improvingGrant(params, arena.self.summonBonus, 1); // + this copy's improve accrual, when the card prints one
    arena.grantRubyPower(v.attack * g, v.health * g);
  },

  /** Echohorn Stag — Rally: trigger your LEFT-MOST OTHER friendly Echo (it stays alive). ANY Echo effect (`isEchoEffect`: an own-death `onDeath`, never a friend-death watcher)
   *  is an Echo, not just ids that start with "deathrattle" (owner report 2026-07-31). Golden triggers twice —
   *  folded into the shared `triggerEchoOn` ritual with every other Echo multiplier the side has. */
  rallyProcLeftmostEcho(arena: EffectArena, _params?: Record<string, unknown>): void {
    const target = arena.friends().find((m) => m.uid !== arena.self.uid && arena.hasEcho(m));
    if (target) arena.triggerEchoOn(target);
  },

  /** Hawkus — whenever a RALLY is triggered (an ally with `RL` attacks), trigger your left-most other Echo. */
  onRallyProcLeftmostEcho(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    if (!attacker || !attacker.keywords.includes('RL')) return; // an ally swing is not a Rally
    const target = arena.friends().find((m) => m.uid !== arena.self.uid && arena.hasEcho(m));
    if (target) arena.triggerEchoOn(target);
  },

  /** Deathsayer — Rally: fire your LEFT-MOST living Echo (itself included — the legacy reading). NARROWER than
   *  the Stag: only true `deathrattle*` effects count, not friend-death watchers like Brood Matron. The proc
   *  count (Sylus / Uron / Elderhorn / Grave Contract, × this minion's gild) lives in `triggerEchoOn`. */
  rallyProcDeathrattle(arena: EffectArena, params?: Record<string, unknown>): void {
    // `shoutOnly` (Season 1 Deathsayer: "Rally: trigger your left-most Shout"): the Echo half is dropped.
    const target = params?.shoutOnly === true ? undefined : arena.friends().find((m) => arena.hasEcho(m, true));
    if (target) arena.triggerEchoOn(target, true);
    // Owner rework 2026-09-18: "...and Shout" — the LEFT-MOST living body with a Shout (`onPlay`) re-fires it too,
    // through the shared Shout-replay ritual (Embercrest's path: combat folds the Battlecry multipliers and emits
    // `battlecryTriggered`; the shop counts it for the quest tallies). Gild repeats the re-fire, matching the
    // Echo half's `mul(self)`. Deathsayer has no Shout of its own, so "itself included" is moot here.
    const shouter = arena.friends().find((m) => arena.hasEffect(m, 'onPlay'));
    if (shouter) for (let r = 0; r < gold(arena); r++) arena.replayShout(shouter);
  },

  /** Boulderdash — Rally: play `count` PERMANENT Rubies on itself (× golden). */
  rallyPlayRubiesSelf(arena: EffectArena, params: Record<string, unknown>): void {
    arena.playRubiesOn(arena.self, num(params.count, 1) * gold(arena), params.permanent === true);
  },

  /** Shardluck (owner Ruby batch 2026-09-24) — "Play 3 Rubies on your Kobolds": `count` (x golden) PLAIN Rubies,
   *  EACH on a random OTHER friendly `tribe` minion, drawn per Ruby so a spread is real. A random pick is a CHOICE,
   *  so the source is never in the pool (R-TARGET-03: no fallback to self — alone, nothing lands). `isTribe`
   *  counts dual tribes and All-types bodies. */
  battlecryPlayRubiesRandomTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const named = params.tribe;
    const tribe = typeof named === 'string' ? named : '';
    const total = num(params.count, 1) * gold(arena);
    const rng = arena.rng();
    for (let i = 0; i < total; i++) {
      const pool = arena.friends().filter((m) => m.uid !== arena.self.uid && (!tribe || arena.isTribe(m, tribe)));
      if (pool.length === 0) return;
      arena.playRubiesOn(pool[rng.int(pool.length)]!, 1);
    }
  },

  /** Gemheart Legionnaire (owner Ruby batch 2026-09-24) — "When you summon a Gemheart Golem, this casts 5
   *  permanent Rubies on itself." Any source, any phase: the watcher hears every friendly `onSummon` and checks
   *  the arriver's card id. PERMANENT, so a combat Golem's Rubies carry back to the run card. Golden doubles. */
  onSummonCardPlayRubiesSelf(arena: EffectArena, params: Record<string, unknown>): void {
    const arriver = params.arriver as ArenaBody | undefined;
    const cardId = typeof params.cardId === 'string' && params.cardId ? params.cardId : 'gemheart-shard';
    if (!arriver || arriver.uid === arena.self.uid || arriver.cardId !== cardId) return;
    arena.playRubiesOn(arena.self, num(params.count, 5) * gold(arena), true);
  },

  /** Blazer — Rally: play `count` PERMANENT Rubies on EVERY friendly minion (× golden). */
  rallyPlayRubiesAll(arena: EffectArena, params: Record<string, unknown>): void {
    const per = num(params.count, 1) * gold(arena);
    const permanent = params.permanent === true;
    for (const m of arena.friends()) arena.playRubiesOn(m, per, permanent);
  },

  /** Chorus Drake — Rally: permanently raise the run's SHOP-SPELL power (golden doubles). */
  rallyGrantSpellPower(arena: EffectArena, params: Record<string, unknown>): void {
    const g = gold(arena);
    arena.grantSpellPower(num(params.attack, 0) * g, num(params.health, 1) * g);
  },

  /** Herald of the Apocalypse — Rally: get a copy of itself (golden 2). */
  rallyGrantSelfCopy(arena: EffectArena, _params?: Record<string, unknown>): void {
    arena.grantNamedCard(arena.self.cardId, gold(arena));
  },

  /** Roarcollector (owner 2026-12-10) — Rally: get the named card (`cardId`: Help Wanted), golden 2. */
  rallyGrantNamedCard(arena: EffectArena, params: Record<string, unknown>): void {
    const id = str(params.cardId);
    if (id) arena.grantNamedCard(id, num(params.count, 1) * gold(arena));
  },

  /** Roarcollector's old Rally — get a random SHOUT minion, tier-capped by the run pool (golden 2). */
  rallyGrantRandomShoutMinion(arena: EffectArena, _params?: Record<string, unknown>): void {
    arena.grantRandomShoutMinion(gold(arena));
  },

  /** Gatherer (Set 3, 2026-10-15) — Rally: get `count` random `tribe` minions (golden doubles). */
  rallyGrantRandomTribeMinion(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe);
    if (!tribe) return;
    arena.grantRandomTribeMinion(num(params.count, 1) * gold(arena), tribe);
  },

  /** Lieutenant Thane — Rally: hand THIS minion's current Attack to `count` random other friendlies. Distinct
   *  picks per repetition, re-rolled for the golden second pass. `excludeId` drops minions of that card id
   *  from the pool, so a pair of Thanes can't pump each other into a runaway loop (owner 2026-08-11). */
  rallyGiveAttackToOthers(arena: EffectArena, params: Record<string, unknown>): void {
    const amount = arena.self.attack;
    if (amount <= 0) return;
    const rng = arena.rng();
    const exclude = str(params.excludeId);
    for (let r = 0; r < gold(arena); r++) {
      const pool = arena.friends().filter((m) => m.uid !== arena.self.uid && (!exclude || m.cardId !== exclude));
      for (let n = 0; n < num(params.count, 3) && pool.length > 0; n++) {
        arena.buff(pool.splice(rng.int(pool.length), 1)[0]!, amount, 0);
      }
    }
  },

  /** Rune of Aggressive Golems' graft (owner 2026-09-25) — Rally: the minion to the RIGHT of this one (the next
   *  living ally in board order) gains this minion's CURRENT Attack. Nothing to the right = nothing happens. A
   *  rune-granted ability, so it fires once whatever the body's gilding. */
  /** Ancient of War × Tradesman's graft (owner 2026-10-02) — Rally: gain `gold` Gold next turn. `fixed` = a hero-granted
   *  Rally: a Gilded body gives the same Gold (the rune-graft rule); without it, golden doubles. */
  rallyGoldNextTurn(arena: EffectArena, params: Record<string, unknown>): void {
    const g = typeof params.gold === 'number' ? params.gold : 1;
    const n = g * (params.fixed ? 1 : gold(arena));
    if (n > 0) arena.grantGoldNextTurn(n);
  },

  rallyGiveAttackToRight(arena: EffectArena, _params?: Record<string, unknown>): void {
    const amount = arena.self.attack;
    if (amount <= 0) return;
    const line = arena.friends();
    const i = line.findIndex((m) => m.uid === arena.self.uid);
    const right = i >= 0 ? line[i + 1] : undefined;
    if (right) arena.buff(right, amount, 0);
  },

  /** Rune of Echoing Kobolds' graft (owner 2026-09-25) — Echo: get `count` Rubies, minted at the run's live Ruby
   *  line (combat: at settle, via the Ruby carry-back). `fixed` = a rune-granted Echo: a Gilded body does NOT
   *  double it (the rune gives every Kobold the same single Ruby). */
  deathrattleGetRubies(arena: EffectArena, params: Record<string, unknown>): void {
    const n = num(params.count, 1) * (params.fixed ? 1 : gold(arena));
    if (n > 0) arena.grantRubies(n);
  },

  /** Tunneller Rik — Rally: get `count` Rubies (× golden), minted at the run's live Ruby power. `random`
   *  (owner balance 2026-10-10: "Get 2 random Rubies") draws each Ruby's type from all six, through the phase's
   *  random-Ruby mint (shop: the run cursor; combat: the Ruby carry-back). */
  rallyGetRubies(arena: EffectArena, params: Record<string, unknown>): void {
    const n = num(params.count, 1) * gold(arena);
    if (params.random === true) arena.grantRandomRubies(n);
    else arena.grantRubies(n);
  },

  /** Evolving Abomination — Rally: double this minion's stats, `max` times per dispatch. GOLDEN raises the CAP
   *  rather than the multiplier (doubling twice as hard isn't a thing). Health doubles off CURRENT health: a
   *  wounded body doubles what it has left, which is what the board in front of you reads as. */
  rallyDoubleSelf(arena: EffectArena, params: Record<string, unknown>): void {
    const cap = Math.max(1, num(params.max, 2)) * gold(arena);
    if ((arena.self.bredCount ?? 0) >= cap) return;
    arena.self.bredCount = (arena.self.bredCount ?? 0) + 1;
    if (arena.self.attack <= 0 && arena.self.health <= 0) return;
    arena.buff(arena.self, arena.self.attack, arena.self.health);
  },

  /** Philippe — Rally: also deal its current Attack to a RANDOM living enemy (golden +2 more). Pure splash, so
   *  the struck body never retaliates. ENEMY-FACING: `enemies()` is empty in the shop, so this returns before
   *  it draws — no crash, no half-application, and no RNG-cursor drift at End of Turn. */
  rallyDamageRandomEnemy(arena: EffectArena, params: Record<string, unknown>): void {
    const targets = arena.enemies();
    if (targets.length === 0) return;
    // `pick: 'highestHealth'` (Season 1 Gallows: "also deal this minion's damage to the highest-health enemy"): the living
    // enemy with the most Health takes its Attack (a tie: the left-most of the tied). No draw. `goldenCount`: a Gilded body
    // hits that many DIFFERENT enemies, tallest first.
    if (str(params.pick) === 'highestHealth') {
      const left = [...targets];
      const n = arena.self.golden ? Math.max(1, num(params.goldenCount, 1)) : 1;
      for (let i = 0; i < n && left.length > 0; i++) {
        const top = left.reduce((best, m) => (m.health > best.health ? m : best), left[0]!);
        left.splice(left.indexOf(top), 1);
        arena.damage(top, arena.self.attack);
      }
      return;
    }
    const bonus = arena.self.golden ? num(params.goldenBonus, 2) : 0;
    arena.damage(arena.rng().pick(targets), arena.self.attack + bonus);
  },

  /** Watcher — Rally: cast Lantern of Souls (the permanent run-wide UNDEAD aura). A real cast, so per-spell
   *  payoffs see it; the grant folds the run's spell power into BOTH stats. Only Undead is wired, mirroring
   *  the recruit `spellGrantTribeAttack`. `grantUndeadAura` is the whole ritual per phase — combat buffs the
   *  living Undead and carries the aura home, the shop raises the run channel the board already reads. */
  rallyCastTribeAttack(arena: EffectArena, params: Record<string, unknown>): void {
    const undead = str(params.tribe) === 'undead';
    const sp = arena.spellPower();
    const a = num(params.amount, 3) + sp.attack;
    const h = sp.health;
    // The cast itself is unconditional (the legacy body's shape, preserved): a Watcher pointed at an unwired
    // tribe still CASTS — it just grants nothing. Only Undead has a run channel today.
    arena.castRepeat(str(params.spellId) || 'lanternofsouls', () => {
      if (undead && (a > 0 || h > 0)) arena.grantUndeadAura(a, h);
    });
  },

  /** Hoardbreaker Drake — Rally: "cast Growth" by NAME, reading the spell's own printed stats so the card and
   *  the spell can never drift. Buffs the board by those stats + spell power; golden = two genuine casts. */
  rallyCastSpell(arena: EffectArena, params: Record<string, unknown>): void {
    const spell = arena.cardDef(str(params.spellId));
    const eff = spell?.effects.find((e) => e.do === 'spellBuffAll' || e.do === 'spellBuffTarget');
    if (!eff) return;
    const sp = arena.spellPower();
    const a = num(eff.params?.attack, 0) + sp.attack;
    const h = num(eff.params?.health, 0) + sp.health;
    if (a <= 0 && h <= 0) return;
    arena.castRepeat(spell?.id, () => {
      const targets = eff.do === 'spellBuffAll'
        ? arena.friends()
        : arena.friends().filter((m) => m.uid !== arena.self.uid);
      for (const t of targets) arena.buff(t, a, h);
    });
  },

  /** Ashen Broodlord — Rally: CAST A STAFF OF GUEL. The buff is the Staff's: a PERMANENT run-wide tavern-buy
   *  enchant (`gainShopBuff`), scaled by spell power. Golden casts it TWICE rather than doubling one cast. */
  rallyCastShopBuffSpell(arena: EffectArena, params: Record<string, unknown>): void {
    const sp = arena.spellPower();
    const a = num(params.attack, 2) + sp.attack;
    const h = num(params.health, 2) + sp.health;
    arena.castRepeat(str(params.spellId) || 'staffofguel', () => arena.gainShopBuff(a, h, 'Staff of Guel')); // attributed to the SPELL it casts
  },

  /** Flamebeat Drake — Rally: cast a NAMED spell (Dragonflame) for real; golden = two casts. Untargeted spells
   *  resolve their own random targeting inside the phase's cast resolver. */
  rallyCastNamedSpell(arena: EffectArena, params: Record<string, unknown>): void {
    arena.castNamedSpell(str(params.spellId));
  },

  /** Choosey Dragon (Set 3, owner 2026-10-27): "Rally: Cast Tribe's Choice on the minion to the right of this." The
   *  NAMED spell is cast for real on this body's right-hand neighbour (the next friendly body in board order: in combat
   *  the next LIVING one). No right neighbour (the right-most slot), nothing is cast. Golden = two casts (inside
   *  `castNamedSpellOn`). */
  rallyCastNamedSpellOnRight(arena: EffectArena, params: Record<string, unknown>): void {
    const friends = arena.friends();
    const i = friends.findIndex((m) => m.uid === arena.self.uid);
    const right = i < 0 ? undefined : friends[i + 1];
    if (!right) return;
    arena.castNamedSpellOn(str(params.spellId), right);
  },

  /** Firebird (owner batch 2026-10-07) — "When you trigger a Shout, cast Dragonflame": every friendly Shout FIRE
   *  casts the NAMED spell for real through the phase's cast pipeline (`castNamedSpell`: the shop's `castSpell`,
   *  combat's `castNamedSpellInCombat`), so it counts as a spell cast and wakes spell watchers; golden = two casts
   *  (inside `castNamedSpell`). The side/alive guard is the dispatcher's. */
  onBattlecryCastNamedSpell(arena: EffectArena, params: Record<string, unknown>): void {
    arena.castNamedSpell(str(params.spellId));
  },

  /** Demon Horse — Rally: PERMANENTLY buff every minion in the Shop (the Staff-of-Guel channel, per the owner's
   *  standing rule that "give minions in the Shop" survives a reroll — ruling 2026-07-25). */
  rallyBuffShopPermanent(arena: EffectArena, params: Record<string, unknown>): void {
    const g = gold(arena);
    arena.gainShopBuff(num(params.attack, 2) * g, num(params.health, 2) * g);
  },

  /** Packstrider — Rally: buff ITSELF by `attack`/`health` for every friendly `tribe` minion (itself included). */
  rallyBuffSelfPerTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe);
    const count = arena.friends().filter((m) => !tribe || arena.isTribe(m, tribe)).length;
    if (count <= 0) return;
    const g = gold(arena);
    arena.buff(arena.self, num(params.attack, 1) * g * count, num(params.health, 1) * g * count);
  },

  /** Rally: gain +atk/+hp (golden doubles). `perShopSpell` (Cinderchef, owner 2026-11-15): the gain is for EACH Shop
   *  spell cast this turn, so with none cast it gains nothing. The count is `shopSpellsThisTurn()`, live in combat, so a
   *  Shop spell cast mid-fight raises the very next Rally (R-CINDERCHEF-01). */
  rallyBuffSelf(arena: EffectArena, params: Record<string, unknown>): void {
    const g = gold(arena);
    // `repeatPerShopSpell` (Cinderchef, planner balance 2026-12-01): the REPEAT form (R-REPEAT-01). It gains once, then
    // once more per Shop spell cast this turn, each its own grant so every repeat lands as its own tick.
    if (params.repeatPerShopSpell === true) {
      const reps = 1 + Math.max(0, arena.shopSpellsThisTurn());
      for (let r = 0; r < reps; r++) arena.buff(arena.self, num(params.attack, 1) * g, num(params.health, 1) * g);
      return;
    }
    const n = params.perShopSpell === true ? arena.shopSpellsThisTurn() : 1;
    if (n <= 0) return;
    // `permanent` (War Thane, owner 2026-12-15: "Rally: Gain +4/+4 permanently"): the gain is kept after the fight.
    if (params.permanent === true) { arena.buffPermanent(arena.self, num(params.attack, 1) * g * n, num(params.health, 1) * g * n); return; }
    arena.buff(arena.self, num(params.attack, 1) * g * n, num(params.health, 1) * g * n);
  },

  /** Equinox Duelist (Dawn Rally) — buff every friendly CELESTIAL (a flagged card, not a tribe). Includes
   *  self: the Duelist is a Celestial too. Note this one has NO own-attack guard in either registry — the
   *  alignment gate is the whole condition, exactly as the legacy body had it. */
  rallyBuffCelestials(arena: EffectArena, params: Record<string, unknown>): void {
    const g = gold(arena);
    const a = num(params.attack, 0) * g;
    const h = num(params.health, 0) * g;
    for (const m of arena.friends()) if (arena.isCelestial(m)) arena.buff(m, a, h);
  },

  /** Chorus Engine — Rally: IMPROVE your Attachments (×2 under Rune of Mastery), permanently and wherever they
   *  are (owner 2026-07-29). `improveAttachments` is the whole ritual per phase — combat reaches the unwelded
   *  Magnetics on the field and stacks the run channel for the welded/held ones; the shop reaches board + hand
   *  directly and stacks the same channel for future copies. */
  rallyBuffAttachments(arena: EffectArena, params: Record<string, unknown>): void {
    const reps = arena.improveReps();
    const g = gold(arena);
    arena.improveAttachments(num(params.attack, 2) * g * reps, num(params.health, 2) * g * reps);
  },

  /** Warflame — whenever a friendly `tribe` minion attacks, cast a NAMED spell (Dragonflame). */
  onTribeAttackCastNamedSpell(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    if (!attacker) return;
    const tribe = str(params.tribe);
    if (tribe && !arena.isTribe(attacker, tribe)) return;
    arena.castNamedSpell(str(params.spellId));
  },

  /** Raven (Rally) / Tort (Avenge) — "give another Beast Execute" (owner batch 2026-09-24): grant `keyword` to a
   *  RANDOM other friendly `tribe` minion that still LACKS it (the Toxin Tender / Gravewarden rule: never wasted
   *  on a body that already has it, never itself). Golden grants it to 2 different bodies. Seeded RNG in both
   *  phases; no legal target is a quiet no-op. */
  rallyGrantKeywordRandomTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const kw = str(params.keyword);
    if (!kw) return;
    const tribe = str(params.tribe);
    const rng = arena.rng();
    for (let i = 0; i < gold(arena); i++) {
      const pool = others(arena, (m) => !m.keywords.includes(kw) && (!tribe || arena.isTribe(m, tribe)));
      if (pool.length === 0) return;
      arena.grantKeywordTo(rng.pick(pool), kw);
    }
  },

  /** Beev (owner batch 2026-09-24) — "When a Beast attacks, give it and this +2/+2": whenever a friendly `tribe`
   *  minion attacks (this one included), buff THE ATTACKER and THIS body (golden doubles). When Beev is the
   *  attacker, "it" and "this" are one body, so it gains the grant once. */
  onTribeAttackBuffAttackerAndSelf(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    if (!attacker || !arena.isTribe(attacker, str(params.tribe))) return;
    const g = gold(arena);
    const a = num(params.attack, 2) * g;
    const h = num(params.health, 2) * g;
    arena.buff(attacker, a, h);
    if (attacker.uid !== arena.self.uid) arena.buff(arena.self, a, h);
  },

  /** Flo Rida (owner batch 2026-09-24) — "When you summon a Beast, give your Beasts +4/+4": another friendly
   *  `tribe` minion arriving (played in the Shop or summoned in combat) buffs every friendly `tribe` minion,
   *  this one and the arriver included (golden doubles). Its own arrival does not trigger it. */
  onSummonBuffTribeAll(arena: EffectArena, params: Record<string, unknown>): void {
    const arriver = params.arriver as ArenaBody | undefined;
    const tribe = str(params.tribe);
    if (!arriver || arriver.uid === arena.self.uid || (tribe && !arena.isTribe(arriver, tribe))) return;
    const g = gold(arena);
    const a = num(params.attack, 4) * g;
    const h = num(params.health, 4) * g;
    // `buffAll` (Season 1 Gipsie: "Whenever you summon an Undead, give your minions +3/+4"): `tribe` gates the ARRIVER
    // only, and every friendly minion is buffed.
    const all = params.buffAll === true;
    let hitArriver = false;
    for (const f of arena.friends()) {
      if (!all && tribe && !arena.isTribe(f, tribe)) continue;
      if (f.uid === arriver.uid) hitArriver = true;
      arena.buff(f, a, h);
    }
    if (!hitArriver) arena.buff(arriver, a, h); // a Shop play can fire before the body is seated
  },

  /** Whenever ANOTHER friendly `tribe` minion attacks, buff THE ATTACKER (+atk/+hp, golden doubles). */
  onTribeAttackBuffAttacker(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    if (!attacker || attacker.uid === arena.self.uid) return;
    if (!arena.isTribe(attacker, str(params.tribe))) return;
    const g = gold(arena);
    arena.buff(attacker, num(params.attack, 2) * g, num(params.health, 1) * g);
  },

  /** Mineral Master — when YOU trigger a Rally (any friendly `RL` body attacks), play `rubies` Rubies on your
   *  `tribe` minions. The attacker's `RL` keyword is the gate: without it this would pay out on every ally
   *  swing, which is an ally-attack watcher, not a Rally watcher. */
  onRallyPlayRubiesTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    if (!attacker || !attacker.keywords.includes('RL')) return;
    const tribe = str(params.tribe);
    const per = num(params.rubies, 2) * gold(arena);
    for (const m of arena.friends()) if (!tribe || arena.isTribe(m, tribe)) arena.playRubiesOn(m, per);
  },

  /** Rouge Rogue — whenever an IMP attacks, give your Imps +N/+N, improving by `improve` every `improveEvery`
   *  Imp attacks. The escalation rides `summonBonus`, the attack tally rides `attackSeen`. */
  onImpAttackBuffImps(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    if (!attacker || attacker.cardId !== 'impscrap') return;
    arena.self.attackSeen = (arena.self.attackSeen ?? 0) + 1;
    const every = Math.max(1, num(params.improveEvery, 3));
    const a = (num(params.attack, 3) + (arena.self.summonBonus ?? 0)) * gold(arena);
    for (const m of arena.friends()) if (m.cardId === 'impscrap') arena.buff(m, a, a);
    if (arena.self.attackSeen % every === 0) {
      const inc = num(params.improve, 1);
      arena.self.summonBonus = (arena.self.summonBonus ?? 0) + inc;
      arena.logImprove(inc);
    }
  },

  /** Raptor — when ANOTHER friendly minion of `tribe` attacks, buff it. Excludes self: a support body, not a
   *  self-ramp. `tribe: 'any'` (or absent) means every ally. */
  onFriendlyAttackBuffTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    if (!attacker || attacker.uid === arena.self.uid) return;
    const tribe = str(params.tribe) || 'any';
    if (tribe !== 'any' && !arena.isTribe(attacker, tribe)) return;
    const g = gold(arena);
    arena.buff(attacker, num(params.attack, 1) * g, num(params.health, 1) * g);
  },

  /** Portsmith (owner 2026-11-06) — when a friendly minion of `tribe` attacks, its own swing included, cast `count`
   *  PERMANENT Rubies on the attacker (× golden). Each is a real Ruby at its current value. */
  onFriendlyAttackPlayRubies(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    if (!attacker) return;
    const tribe = str(params.tribe);
    if (tribe && !arena.isTribe(attacker, tribe)) return;
    arena.playRubiesOn(attacker, num(params.count, 1) * gold(arena), true);
  },

  /** Tauntbreaker — on attack, strip the listed keywords off the enemy it HITS, so the target loses Taunt
   *  (stops forcing targeting) and Rise (won't return after it dies). ENEMY-FACING: the defender rides
   *  `params.target`, which only a real attack has — in the shop there is nobody being hit, so this returns
   *  immediately rather than half-applying to a friendly. */
  onAttackStripKeywords(arena: EffectArena, params: Record<string, unknown>): void {
    const target = params.target as ArenaBody | undefined;
    if (!target) return;
    const kws = Array.isArray(params.keywords) ? (params.keywords as string[]) : [];
    for (const kw of kws) if (target.keywords.includes(kw)) arena.stripKeyword(target, kw);
  },

  /** Thundeer — whenever a friendly `tribe` minion ATTACKS, this gains +N/+N, N improving by `step` after every
   *  proc (the accrual rides `summonBonus`). Thundeer carries Engraved, which is what makes the gain permanent
   *  across the run; this body only does the growth. */
  onAllyTribeAttackBuffSelf(arena: EffectArena, params: Record<string, unknown>): void {
    const attacker = params.attacker as ArenaBody | undefined;
    if (!attacker) return;
    const tribe = str(params.tribe);
    if (tribe && tribe !== 'any' && !arena.isTribe(attacker, tribe)) return;
    const g = gold(arena);
    const base = num(params.attack, 10) * g;
    const step = num(params.step, base) * g;
    const mag = base + (arena.self.summonBonus ?? 0);
    arena.buff(arena.self, mag, mag);
    arena.self.summonBonus = (arena.self.summonBonus ?? 0) + step;
    arena.logImprove(step);
  },

  /** Crypt Drake — every `every` ally attacks (itself included), buff every living friend +step/+step; every
   *  `improveEvery` attacks the grant improves PERMANENTLY for this copy (`summonBonus`, carried back). The
   *  per-dispatch attack counter rides `attackSeen`. Golden doubles both. */
  onAllyAttackBuffAll(arena: EffectArena, params: Record<string, unknown>): void {
    arena.self.attackSeen = (arena.self.attackSeen ?? 0) + 1;
    const every = Math.max(1, num(params.every, 2));
    const improveEvery = Math.max(1, num(params.improveEvery, 4));
    const step = num(params.step, 2) * gold(arena);
    if (arena.self.attackSeen % every === 0) {
      const mag = step + (arena.self.summonBonus ?? 0);
      for (const m of arena.friends()) arena.buff(m, mag, mag);
    }
    if (arena.self.attackSeen % improveEvery === 0) {
      const inc = step * arena.improveReps(); // Rune of Mastery: the Improve step applies twice
      arena.self.summonBonus = (arena.self.summonBonus ?? 0) + inc;
      arena.logImprove(inc);
    }
  },

  // ── START-OF-COMBAT FAMILY (Step 3 item 4) ─────────────────────────────────────────────────────────────
  //
  // Migrated for Rune of Combat Prowess ("your Start of Combat effects also trigger at End of Turn") — the
  // second cross-phase dispatcher, built on the Rally family's motion. The standing rules, restated:
  //
  // PERMANENCE. A plain `arena.buff` is temporary in combat (each body's legacy behaviour, unchanged) and
  // permanent in the shop, because a shop buff is permanent by definition. Run-channel grants (Rubies with
  // `permanent`, the per-instance `summonBonus`/`spellProgress` accruals) keep writing their channel ONCE
  // per fire, whichever phase fired them.
  //
  // ENEMY-FACING bodies (scDamage, scGrantEnemyTaunt) no-op in the shop by MEMBERSHIP: `enemies()` is empty
  // there, so their own "nothing to hit" guard returns before any narration, state touch or RNG draw — the
  // Rally family's `rallyDamageRandomEnemy` rule, applied unchanged.
  //
  // COMBAT-ONLY verbs (armBleed, grantSpellCastExtra, engrave*) are documented shop no-ops on the adapter —
  // the `addTribeAura` class: the sentence has no shop meaning, so the fire changes nothing and the empty
  // beat is discarded by the dispatcher's `discardIfEmpty`.

  /** Deal `amount` to the leftmost / a random / every living enemy. ENEMY-FACING: returns on the empty
   *  shop `enemies()` before it narrates or draws — no RNG-cursor drift at End of Turn. */
  scDamage(arena: EffectArena, params: Record<string, unknown>): void {
    const targets = arena.enemies();
    if (targets.length === 0) return;
    arena.narrate(str(params.text) || `${arena.nameOf(arena.self)} strikes`, true);
    const amount = num(params.amount, 1) * gold(arena);
    const mode = str(params.target) || 'leftmost';
    if (mode === 'all') {
      for (const t of targets) arena.damage(t, amount);
    } else if (mode === 'random') {
      arena.damage(arena.rng().pick(targets), amount);
    } else {
      arena.damage(targets[0]!, amount);
    }
  },

  /** Bloodbinder — arm Bleed on `targets` enemies (golden doubles the marks). A combat mark; the shop
   *  adapter's verb no-ops (there is nobody to bleed, and no attacks will tick it). */
  scArmBleed(arena: EffectArena, params: Record<string, unknown>): void {
    arena.armBleed(num(params.every, 4), num(params.targets, 1) * gold(arena));
  },

  /** Taurus — Engrave BOTH adjacent bodies (golden also doubles their combat stat-gains). Whole-ritual
   *  verb: the shop no-ops (all shop gains are already permanent — nothing to keep). */
  scEngraveNeighbor(arena: EffectArena, params: Record<string, unknown>): void {
    arena.engraveNeighbours(str(params.text) || undefined);
  },

  /** Taurus the Truth Bringer — Engrave EVERY friendly body ("triggers first" is the dispatcher's job,
   *  not this body's). Same shop no-op rationale as the neighbour version. */
  scEngraveAll(arena: EffectArena, _params: Record<string, unknown>): void {
    arena.engraveBoard();
  },

  /** Quil — cast your LEFTMOST hand Shop Spell on the adjacent Beasts, as a REAL counted cast. */
  scCastLeftmostHandSpell(arena: EffectArena, _params: Record<string, unknown>): void {
    arena.castLeftmostHandSpellOnAdjacent('beast');
  },

  /** Speed Demon — give every OTHER friendly minion `pct`% of THIS body's own stats (golden doubles the
   *  %), floored. A pure grant, phase-blind. */
  scBuffAlliesPctSelf(arena: EffectArena, params: Record<string, unknown>): void {
    const pct = num(params.pct, 50) * gold(arena);
    const ga = Math.floor((arena.self.attack * pct) / 100);
    const gh = Math.floor((arena.self.health * pct) / 100);
    if (ga <= 0 && gh <= 0) return;
    for (const m of arena.friends()) if (m.uid !== arena.self.uid) arena.buff(m, ga, gh);
  },

  /** Kobe — play `count` PERMANENT Rubies on itself and each adjacent same-`tribe` neighbour (× golden).
   *  `adjacent: false` (Frack Attack, owner 2026-10-22: "Start of Combat: Cast 3 Rubies on this") stops at itself. */
  scPlayRubiesSelfAndAdjacentTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const per = num(params.count, 1) * gold(arena);
    const permanent = params.permanent === true;
    const tribe = str(params.tribe);
    arena.playRubiesOn(arena.self, per, permanent);
    if (params.adjacent === false) return;
    for (const adj of arena.neighboursOf(arena.self)) {
      if (tribe && !arena.isTribe(adj, tribe)) continue;
      arena.playRubiesOn(adj, per, permanent);
    }
  },

  /** Runebloom Matriarch — your Shop Spells cast `extra` more times in combat (golden doubles; Rune of the
   *  Matriarch adds one more). The grant is a COMBAT-cast channel: the shop verb no-ops (the real Start of
   *  Combat re-fires with the full grant moments later — arming it at End of Turn too would double it). */
  scGrantSpellCastExtra(arena: EffectArena, params: Record<string, unknown>): void {
    const runeExtra = arena.self.cardId === 'b2_runebloom' && arena.matriarchReps() > 1 ? 1 : 0;
    const extra = num(params.extra, 1) * gold(arena) + runeExtra;
    if (extra <= 0) return;
    arena.grantSpellCastExtra(extra);
    arena.narrate(`${arena.nameOf(arena.self)}: your Shop Spells cast ${extra} extra time${extra === 1 ? '' : 's'}`);
  },

  /** Twilight Sentinel — THIS body gains a keyword (the align-gated halves live on the card). Re-granting
   *  a keyword it already has is a no-op, so an End-of-Turn replay after the real Start of Combat (or a
   *  second End of Turn) never stacks pills. */
  /**
   * ── "WHEN A CARD IS ADDED TO YOUR HAND" — the CROSS-PHASE bodies ────────────────────────────────────────
   *
   * Owner rule (2026-08-29): *"cards added to hand is an effect in recruit + shop and should trigger effects
   * that track them in all places."* A card can reach your hand mid-COMBAT too — every `ctx.grantToHand` and
   * every Ruby a combat effect mints — and until now none of those fired these reactors during the fight.
   * The stats still arrived at settle, on the recruit board, so the bug read as "Gangplank didn't trigger":
   * the payout came too late to affect the fight it was earned in.
   *
   * They live HERE, in the arena, rather than being reimplemented on the combat side, because a hand-written
   * combat twin is exactly how the shop and combat halves of an effect drift apart. Each phase supplies its
   * own DISPATCHER (the shop's hand uid-diff in `reduce`, combat's `grantToHand` chokepoint); the body below
   * is the single thing they both run.
   *
   * `gained` is the arriving card — the payload that makes Kegheart's Ale filter possible. It is a third
   * argument rather than a `params` key because it is per-FIRING data, not authored content.
   */

  /** Gangplank — a card reached hand: give ONE RANDOM friendly minion of `tribe` +attack/+health.
   *  Random, not left-most (owner report 2026-08-20) — one `rng.int` over the board-ordered pool, the same
   *  draw the recruit half made, so a replayed run picks the same body. */
  onGainCardBuffTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe);
    const pool = others(arena, (c) => !tribe || arena.isTribe(c, tribe)); // never Gangplank itself (R-TARGET-03)
    if (pool.length === 0) return;
    const rng = arena.rng();
    const g = gold(arena);
    // `count` (Walk the Plank, owner 2026-12-10: "Your Gangplanks buff 3 friendly Dwarves"): that many DIFFERENT bodies,
    // fewer when fewer are out. One draw at count 1, exactly as before, so an old replay picks the same body.
    const want = Math.min(Math.max(1, num(params.count, 1)), pool.length);
    for (let i = 0; i < want; i++) arena.buff(pool.splice(rng.int(pool.length), 1)[0]!, num(params.attack, 1) * g, num(params.health, 2) * g);
  },

  /** Kegheart Dwarf — "Whenever you get a Dwarven Ale, gain +3/+3" (golden +6/+6). Filters on the ARRIVING
   *  card being one of the five Ales, so every source pays it without knowing Kegheart exists. */
  onGainAleBuffSelf(arena: EffectArena, params: Record<string, unknown>, gained?: string): void {
    if (!gained || !ALE_IDS.includes(gained)) return;
    const g = gold(arena);
    arena.buff(arena.self, num(params.attack, 3) * g, num(params.health, 3) * g);
  },

  scGainKeyword(arena: EffectArena, params: Record<string, unknown>): void {
    const kw = str(params.keyword);
    if (!kw || arena.self.keywords.includes(kw)) return;
    arena.grantKeywordTo(arena.self, kw);
  },

  /** Gravewarden — give a friendly (optionally `tribe`) minion other than self Rise; golden grants two.
   *  Skips bodies that already have — or in combat have already spent — Rise (`hasReborn` folds both). */
  scGrantReborn(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe);
    const rng = arena.rng();
    for (let i = 0; i < gold(arena); i++) {
      const candidates = arena.friends().filter((m) =>
        m.uid !== arena.self.uid && !arena.hasReborn(m) && (!tribe || arena.isTribe(m, tribe)));
      if (candidates.length === 0) return;
      arena.grantReborn(rng.pick(candidates));
    }
  },

  /** Arena Heckler — Taunt the enemy OPPOSITE this body (golden: an adjacent one too). ENEMY-FACING:
   *  the empty shop `enemies()` returns before narration — nothing friendly is ever taunted. */
  scGrantEnemyTaunt(arena: EffectArena, params: Record<string, unknown>): void {
    const targets = arena.enemies();
    if (targets.length === 0) return;
    const own = arena.friends();
    const idx = Math.min(Math.max(own.findIndex((m) => m.uid === arena.self.uid), 0), targets.length - 1);
    const opposite = targets[idx]!;
    const picks = [opposite];
    if (arena.self.golden) {
      const neighbour = targets[idx + 1] ?? targets[idx - 1];
      if (neighbour) picks.push(neighbour);
    }
    arena.narrate(str(params.text) || `${arena.nameOf(arena.self)} works the crowd`);
    for (const victim of picks) {
      // Already Taunted: nothing to change, but the grant is still SHOWN (owner 2026-11-19: "can we have this
      // effect happen regardless of whether the unit has taunt or not?", R-HECKLER-SHOWN-01). Without the event the
      // Heckler's Start of Combat left nothing in the log to play on, and it read as not having fired.
      if (victim.keywords.includes('T')) arena.showKeywordGrant(victim, 'T');
      else arena.grantKeywordTo(victim, 'T');
    }
    // Owner rework 2026-09-18: "...and attack it immediately" — `attack: true` sends THIS body at the OPPOSITE
    // minion right now (a golden Heckler still strikes the opposite one, never the neighbour it also Taunted).
    if (params.attack === true) arena.attackNow(opposite);
  },

  /** Daybreak Acolyte — THIS body gains stats (the align-gated halves live on the card; × golden). */
  scBuffSelf(arena: EffectArena, params: Record<string, unknown>): void {
    arena.buff(arena.self, num(params.attack, 0) * gold(arena), num(params.health, 0) * gold(arena));
  },

  /** Mirrorhide Rhino — summon a copy of THIS body's CURRENT self (stats, keywords, gild, live flags);
   *  golden summons two. A combat-summoned copy never re-fires Start of Combat; a shop copy is off the
   *  beat-list snapshot for the same reason — no chain either way. */
  scSummonCopy(arena: EffectArena, _params: Record<string, unknown>): void {
    for (let i = 0; i < gold(arena); i++) {
      arena.summonToken(arena.self.cardId, {
        attack: arena.self.attack, health: arena.self.health, maxHealth: arena.self.maxHealth,
        keywords: [...arena.self.keywords], golden: arena.self.golden,
        divineShield: arena.self.divineShield, rebornAvailable: arena.self.rebornAvailable,
      });
    }
  },

  /** Runescale Drake (2026-07-21 rework) — your `tribe` gains (base + improve) × spells-this-turn, the
   *  per-spell rate improving by `step` per `every` spells cast while this instance is out. FLOORED at one
   *  spell so a dry turn still pays the base rate. Golden doubles the whole grant. */
  scTribeBuffPerSpellImproving(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe) || 'dragon';
    const step = num(params.step, 1);
    const every = Math.max(1, num(params.every, 4));
    const improve = step * Math.floor((arena.self.spellProgress ?? 0) / every);
    const spells = Math.max(1, arena.spellsThisTurn());
    const g = gold(arena);
    const a = (num(params.attack, 2) + improve) * spells * g;
    const h = (num(params.health, 2) + improve) * spells * g;
    if (a <= 0 && h <= 0) return;
    arena.narrate(str(params.text) || `${arena.nameOf(arena.self)} channels the runes`);
    for (const m of arena.friends()) if (arena.isTribe(m, tribe)) arena.buff(m, a, h);
  },

  /** Bucky — give your `tribe` +A/+H PER Dwarven Ale cast last shop turn. Zero Ales is a clean no-op. */
  scTribeBuffPerAle(arena: EffectArena, params: Record<string, unknown>): void {
    const ales = arena.alesLastTurn();
    if (ales <= 0) return;
    const tribe = str(params.tribe) || 'dwarf';
    const g = gold(arena);
    const a = num(params.attack, 5) * ales * g;
    const h = num(params.health, 5) * ales * g;
    if (a <= 0 && h <= 0) return;
    arena.narrate(`${arena.nameOf(arena.self)} pours for ${ales} Ale${ales === 1 ? '' : 's'} (+${a}/+${h})`);
    for (const m of arena.friends()) if (arena.isTribe(m, tribe)) arena.buff(m, a, h);
  },

  /** Drunken Oaf — give A `tribe` minion +atk/+hp, repeated once more per Ale (reps = 1 + ales; the base
   *  grant lands on a dry turn too). Each rep re-rolls its target; never the Oaf itself (R-TARGET-03). Golden
   *  doubles the per-rep grant, never the rep count. */
  scBuffRandomTribePerAle(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe) || 'dwarf';
    const targets = others(arena, (m) => arena.isTribe(m, tribe));
    if (targets.length === 0) return;
    const ales = arena.alesLastTurn();
    const reps = 1 + ales;
    const g = gold(arena);
    const a = num(params.attack, 2) * g;
    const h = num(params.health, 2) * g;
    if (a <= 0 && h <= 0) return;
    arena.narrate(str(params.text) || `${arena.nameOf(arena.self)} buys ${reps} round${reps === 1 ? '' : 's'} (+${a}/+${h})`);
    const rng = arena.rng();
    for (let n = 0; n < reps; n++) arena.buff(rng.pick(targets), a, h);
  },

  /** Pack Leader — buff your `tribe` +M/+M (M = base + the permanently accrued `summonBonus`), then improve
   *  the accrual by `step` FOR GOOD — a run channel, so an End-of-Turn fire advances it exactly once, like
   *  a combat fire does. Golden doubles the applied grant, not the accrual. */
  scTribeBuffImproving(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe) || 'beast';
    const base = num(params.attack, 2);
    const step = num(params.step, 2);
    const mag = (base + (arena.self.summonBonus ?? 0)) * gold(arena);
    if (mag > 0) {
      arena.narrate(`${arena.nameOf(arena.self)} leads the pack`);
      for (const m of arena.friends()) if (arena.isTribe(m, tribe)) arena.buff(m, mag, mag);
    }
    arena.self.summonBonus = (arena.self.summonBonus ?? 0) + step;
  },

  /** Abhorrent Horror — gain the Fodder stats consumed this turn (× golden). Reads the same tally in both
   *  phases (combat's captured copy vs the live run field — the same number, moments apart). */
  scGainFodderStats(arena: EffectArena, _params: Record<string, unknown>): void {
    const fc = arena.fodderConsumed();
    const g = gold(arena);
    const atk = fc.attack * g;
    const hp = fc.health * g;
    if (atk > 0 || hp > 0) {
      arena.narrate(`${arena.nameOf(arena.self)} absorbs the consumed essence`);
      arena.buff(arena.self, atk, hp);
    }
  },

  /** Thunderous Sovereign (Kennelmaster's until its 2026-11-14 rework) — "Give all your <tribe> +N": `buffAllOfTribe` (R-AURA-03) — in combat the
   *  living `tribe` now plus later arrivals that fight; at an End-of-Turn replay a permanent Shop buff. The Avenge accrual
   *  (`summonBonus`) applies per stat via `stepAttack`/`stepHealth`; golden doubles the whole grant. */
  scBeastAura(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe) || 'beast';
    const g = gold(arena);
    const bonus = arena.self.summonBonus ?? 0;
    const a = (num(params.attack, 1) + bonus * num(params.stepAttack, 1)) * g;
    const h = (num(params.health, 1) + bonus * num(params.stepHealth, 1)) * g;
    if (a <= 0 && h <= 0) return;
    arena.narrate(str(params.text) || `${arena.nameOf(arena.self)} rallies the pack`);
    arena.buffAllOfTribe(arena.friends().filter((m) => tribe === 'any' || arena.isTribe(m, tribe)), [tribe], a, h);
  },

  /** Spots — trigger your `count` LEFT-MOST other friendly Echoes (they stay alive). Routed through the
   *  shared Echo ritual, so a SHOP fire pays the recruit Echo tallies (`lastEchoFires`, Aftershocks-class
   *  payoffs) exactly as every other shop-fired Echo does — the owner's quest-tally ruling (2026-08-20). */
  scTriggerLeftmostEchoes(arena: EffectArena, params: Record<string, unknown>): void {
    const targets = arena.friends()
      .filter((m) => m.uid !== arena.self.uid && arena.hasEcho(m))
      .slice(0, num(params.count, 2));
    for (const t of targets) arena.triggerEchoOn(t);
  },

  /** Grave Body — copy your LEFTMOST other friendly Echo: graft its onDeath effects onto THIS body. In the
   *  shop the graft rides `grantedEffects` and is therefore PERMANENT (the Rally-family shop-permanence
   *  rule; a combat graft lasts the fight — each phase's own legacy lifetime). */
  copyLeftmostEcho(arena: EffectArena, _params: Record<string, unknown>): void {
    const lead = arena.friends().find((m) => m.uid !== arena.self.uid && arena.hasEcho(m));
    if (!lead) return;
    for (const e of arena.echoEffectsOf(lead)) arena.graftEffect(arena.self, e);
  },

  // ── SET 4 BEASTS: SELF-DAMAGE (owner 2026-10-13, R-WOUND-01) ────────────────────────────────────────────
  // "Set 4 Beast theme = self damage in BOTH recruit and combat." Every hit here is non-lethal by construction:
  // the Health grant is applied to the body the hit landed on, inside the same `woundAll` step. Gilded repeats
  // the whole effect (a second TICK, its own beat), so the damage-taken watchers answer twice.

  /** Hawg — "Shout: Deal 1 damage to this and give your Beasts +1 Health." Hawg is one of "your Beasts", so its own
   *  +Health heals the hit it just took (net neutral on itself); every OTHER friendly `tribe` minion gains +Health. */
  shoutWoundSelfMendTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe) || 'beast';
    const dmg = num(params.damage, 1);
    const hp = num(params.health, 1);
    for (let k = 0; k < gold(arena); k++) {
      arena.tick(() => {
        // Never lethal: the body heals at least what it took, even if something stripped its tribe.
        arena.woundAll([arena.self], dmg, Math.max(dmg, arena.isTribe(arena.self, tribe) ? hp : 0), () => {
          for (const f of arena.friends()) {
            if (f.uid === arena.self.uid || !arena.isTribe(f, tribe)) continue;
            arena.buff(f, 0, hp);
          }
        });
      });
    }
  },

  /** Eatah — "Echo: Deal 1 damage to your Beasts and give them +1 Health." Every friendly `tribe` minion (in the Shop a
   *  borrowed / forced Echo on a living Eatah includes itself) takes the hit, then the Health, never lethally. */
  deathrattleWoundMendTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe) || 'beast';
    const dmg = num(params.damage, 1);
    const hp = Math.max(dmg, num(params.health, 1));
    for (let k = 0; k < gold(arena); k++) {
      arena.tick(() => arena.woundAll(arena.friends().filter((f) => arena.isTribe(f, tribe)), dmg, hp));
    }
  },

  /** Apua — "When your Beasts take damage, this gains +1/+1 permanently." The wrappers gate on the payload (a
   *  friendly `tribe` minion took a landed hit); the body is the permanent gain (combat records the carry-back). */
  onTribeDamagedBuffSelf(arena: EffectArena, params: Record<string, unknown>): void {
    arena.buffPermanent(arena.self, num(params.attack, 1) * gold(arena), num(params.health, 1) * gold(arena));
  },

  /** Alan — "When a friendly Beast takes damage, give a friendly Beast +1/+2 permanently." A random OTHER friendly
   *  `tribe` minion (R-TARGET-03: never itself), one seeded draw per hit. No other Beast: nothing. */
  onTribeDamagedBuffRandomTribe(arena: EffectArena, params: Record<string, unknown>): void {
    const tribe = str(params.tribe) || 'beast';
    const pick = pickAutoTarget(arena.rng(), others(arena, (m) => arena.isTribe(m, tribe)));
    if (pick) arena.buffPermanent(pick, num(params.attack, 1) * gold(arena), num(params.health, 2) * gold(arena));
  },
} as const;

/**
 * "…and improve this" for a grant whose size is `attack` / `health` (Alchemist Brisbane, owner 2026-10-13: "Your
 * Rubies gain +2/+2. Spend 30 Gold to improve this"). The card prints its step as `improveAttack` /
 * `improveHealth`, and each improvement THIS COPY has earned is one count on its per-instance accrual
 * (`summonBonus`: carried into combat, back at settle, kept through a gild). Returned UN-gilded; the caller applies
 * its own golden multiplier once, so base and steps each double exactly once. A card with no `improve*` params
 * gets its printed base back, whatever its accrual holds for another mechanic.
 */
export function improvingGrant(params: Record<string, unknown>, accrued: number | undefined, fallback = 0): { attack: number; health: number } {
  const n = (v: unknown, d: number): number => (typeof v === 'number' ? v : d);
  const steps = Math.max(0, accrued ?? 0);
  return {
    attack: n(params.attack, fallback) + n(params.improveAttack, 0) * steps,
    health: n(params.health, fallback) + n(params.improveHealth, 0) * steps,
  };
}

/** ROSEY (Set 3 Kobold, owner 2026-10-22): "When you cast a Ruby, this gains +2/+1 permanently. Improves every 3
 *  Refreshes." The ONE reading of what one Ruby cast pays this copy right now, shared by the Shop chokepoint
 *  (`fireOnRubyPlayed`), the combat chokepoint (`playRubyOn`) and the live text: the printed +attack/+health x LEVEL,
 *  LEVEL = 1 + floor(refreshes / every) (each step adds the base again, the Aspect convention), x2 gilded. `refreshes`
 *  is the copy's own Refresh meter (`eotTick`, ticked by its `shopRefreshTallySelf`). Null for any other card. */
export function rubyCastGainOf(
  def: { effects?: readonly { on?: string; do: string; params?: Record<string, unknown> }[] } | undefined,
  golden: boolean,
  refreshes: number | undefined,
): { attack: number; health: number; level: number } | null {
  const eff = def?.effects?.find((e) => e.do === 'rubyCastGainSelfImproving');
  if (!eff) return null;
  const meter = def?.effects?.find((e) => e.do === 'shopRefreshTallySelf');
  const every = Math.max(1, num(meter?.params?.every, 3));
  const level = 1 + Math.floor(Math.max(0, refreshes ?? 0) / every);
  const g = golden ? 2 : 1;
  return { attack: num(eff.params?.attack, 2) * level * g, health: num(eff.params?.health, 1) * level * g, level };
}
