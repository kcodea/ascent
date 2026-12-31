/**
 * The single source of truth for the minion mechanic vocabulary: how to detect each mechanic (from effect
 * data + keywords + chooseOne) and its medallion glyph. Consumed by BOTH the medallion resolver (mechIcon.ts)
 * and the Compendium glossary (MinionBook.tsx) so they can never drift. The glossary TEXT of each mechanic is
 * NOT here: it lives in `keywordGlossary.ts` (the one definition the hover pill and the Compendium both read),
 * linked by `KeywordDef.mechanic === Mechanic.id`; `def` below is filled from it at module load.
 */
import { DAMAGE_METER_DOS, isEchoEffect, isEvolveMinion, isQuestMinion, type CardDef, type EffectDef, type Keyword } from '@game/core';
import { KEYWORD_GLOSSARY } from './keywordGlossary';

/** The card fields a predicate needs. A full CardDef satisfies it; the resolver builds one per CardView. */
export interface MechInput {
  keywords: Keyword[];
  effects: EffectDef[];
  chooseOne?: CardDef['chooseOne'];
  quest?: CardDef['quest'];
  text: string;
}

export interface Mechanic {
  id: string;
  term: string;              // player-facing name (glossary)
  glyph: string;             // Icon.tsx name
  def: string;               // one-line glossary rule — READ from keywordGlossary.ts (never authored here)
  detect: (m: MechInput) => boolean;
  termRe?: RegExp;           // how the term appears in text (raw + renamed) — used ONLY to order multi-mechanic cards
  kw?: Keyword;              // set for keyword-based mechanics — used to break ties by keyword order
  order: number;             // final global tiebreak
}

export function toMechInput(c: CardDef): MechInput {
  return { keywords: c.keywords, effects: c.effects, chooseOne: c.chooseOne, quest: c.quest, text: c.text ?? '' };
}

/** Factories whose name alone fixes the keyword they grant (moved verbatim from MinionBook). */
const FIXED_GRANT: Record<string, Keyword> = {
  deathrattleGrantReborn: 'R',
  deathrattleGrantShield: 'DS',
  scGrantShieldTribe: 'DS',
  onShieldBreakGrantShield: 'DS',
};

/** Does this card GRANT keyword `code` (Mumi → Rise, Selfless Sentinel → Ward, …)? Reads fixed-grant
 *  factories + any params.keyword(s), across top-level and Choose-One effects. */
function grantsKeyword(m: MechInput, code: Keyword): boolean {
  const effs = [...m.effects, ...(m.chooseOne?.flatMap((o) => o.effects) ?? [])];
  return effs.some((e) => {
    if (FIXED_GRANT[e.do] === code) return true;
    const p = e.params as { keyword?: string; keywords?: string[] } | undefined;
    return p?.keyword === code || (Array.isArray(p?.keywords) && p.keywords.includes(code));
  });
}

/** A keyword-code predicate — carries the keyword OR grants it (mirrors the glossary). */
export const kwMatch = (code: Keyword) => (m: MechInput): boolean =>
  m.keywords.includes(code) || grantsKeyword(m, code);

const hasOn = (on: EffectDef['on']) => (m: MechInput): boolean => m.effects.some((e) => e.on === on);
const hasDo = (re: RegExp) => (m: MechInput): boolean => m.effects.some((e) => re.test(e.do));

/**
 * WATCHER — effect triggers that fire in REACTION to another minion or one of your actions, rather than on
 * this card's OWN play/death/turn/avenge/consume (those are their own mechanics) or its own economy events
 * (`onBuy`/`onSell`/`startOfTurn`, deliberately left unclassified for now). Enumerated from the full
 * `GameEvent` union in `packages/core/src/types.ts`; keep in sync when a new reactive trigger is added.
 * `onAttack`/`onKill` are NOT here — they're split by keyword below (ally = watch, self = Rally/Slaughter).
 */
const REACTIVE_ON = new Set<EffectDef['on']>([
  // combat reactions to another unit / an external buff
  'orbit',                     // a card was played adjacent to this minion (Celestial)
  'orbitFired',                // any Orbit on your board resolved (board-wide Celestial watcher)
  'onSummon',                  // another minion was summoned (Mama Bear, Thundering Abomination)
  'onGainAttack',              // this minion's Attack rose from an external buff (Hunter, Sergeant)
  'onDamaged',                 // this minion took a hit (Gryphon, Target Dummy)
  'friendlyDemonDealtDamage',  // a friendly Demon dealt combat damage (Impossible Todd / Leech / Axeman)
  'onLoseDivineShield',        // this minion's Ward was broken by an incoming hit (no live users yet)
  'battlecryTriggered',        // another minion's Battlecry resolved (Karwind)
  'minionSold',                // another minion was sold (Voicekeeper)
  'onConsume',                 // a minion was consumed (Enigma) — watches the consume, not a Consume keyword
  'spellCastOnThis',           // a targeted spell resolved on this minion (Mirrorwing, Runefire)
  // recruit-phase reactions to your actions
  'spellCast',                 // you cast any spell (Runescale Drake, Spirit Worgen)
  'goldSpent',                 // you spent Gold — per threshold (Acid, Banksly, Koron)
  'cardsBought',               // you bought a card — per threshold (Korok, Banksly)
  'cardsPlayed',               // you played a card — per threshold (Mountainbond)
  'onGainCard',                // a card was added to your hand (Gangplank)
  'onRubyPlayed',              // a Ruby was played on this minion (Ruby Broker, Resonance Idol)
  'rubyPlayedAnywhere',        // a Ruby was played on any friendly minion (Candle Conduit — passive marker)
  'onGetRuby',                 // you gained a Ruby (Candle Conduit)
  'rubyCast',                  // a Ruby was cast — per threshold (Gemgorge Fiend)
  'shopRefreshed',             // you rolled the tavern (Hellrider)
  'spellBought',               // you purchased a Shop Spell (Moonhowl Mentor)
]);

/**
 * WATCHERS BY EFFECT (owner picks 2026-12-31, R-MEDAL-WATCHER-02): effects that react to somebody else (or to being
 * attacked) but whose `on` cannot say so: a `passive` marker the engine reads, or a bus shared with something else.
 * A new effect of this kind is added here in the same PR.
 */
const REACTIVE_DO = new Set<EffectDef['do']>([
  'whenAttackedSummonDecoy',        // Isaac, Two-Tusk
  'whenAttackedGiveAttackAdjacent', // Vault Lord
  'handSummonOnTribeDeath',         // Griff
  'handRubyCastAllTribe',           // Hot Hands
  'tribeHealthGainAlsoAttack',      // Flashover
  'tribeAttackGainAlsoHealth',      // Waster
  'onBuyGrantSpellSameTier',        // Ninefold Broker
  'onTribeDeathDamageRandomEnemy',  // Backdraft: rides `onDeath`, but answers ANOTHER Demon's death
]);

/** An `onDeath` effect that answers somebody ELSE's death (Echo Mimic, Huntsman, Backdraft): a watch, never an Echo. */
const isOwnEcho = (e: EffectDef): boolean => isEchoEffect(e) && !REACTIVE_DO.has(e.do);

/** A Watcher REACTS: a reactive trigger, OR an ally-attack (`onAttack` without the self-attack keyword `RL`)
 *  / ally-kill (`onKill` without the self-kill keyword `SL`). A card's OWN Rally/Slaughter is not a watch. */
function isWatcher(m: MechInput): boolean {
  const kw = new Set(m.keywords);
  return m.effects.some((e) => {
    if (e.on && REACTIVE_ON.has(e.on)) return true;
    if (REACTIVE_DO.has(e.do)) return true;
    if (e.on === 'onDeath' && !isOwnEcho(e)) return true;  // watches a DEATH that is not its own
    if (e.on === 'onAttack' && !kw.has('RL')) return true; // watches an ALLY attack (self-attack = Rally)
    if (e.on === 'onKill' && !kw.has('SL')) return true;   // watches an ALLY kill (self-kill = Slaughter)
    return false;
  });
}

/**
 * The registry. `order` is only consulted for the rare card whose several own-mechanics have no text term;
 * lower wins. Triggers are ordered ahead of passive keywords. Watcher is appended in Task 2.
 */
const REGISTRY: Omit<Mechanic, 'def'>[] = [
  // — Triggers (fire on the card's own play/death/turn/kill/etc.) —
  { id: 'shout', term: 'Shout', glyph: 'battlecry', detect: hasOn('onPlay'), termRe: /battlecr(?:y|ies)|shouts?/i, order: 10 },
  { id: 'echo', term: 'Echo', glyph: 'echo', detect: (m) => m.effects.some(isOwnEcho), termRe: /deathrattles?|echoe?s?/i, order: 11 },
  // Start of Combat (SC keyword) — AND Start of Turn effects (`on: 'startOfTurn'`), which the owner wants to
  // share the same lightning-bolt medallion (owner ask 2026-09-23). Both resolve to this gem; the keyword panel
  // still labels each card by its own text ("Start of Combat" vs "Start of Turn"), since the term match is
  // text-based and only "start of combat" is a glossary term.
  { id: 'startCombat', term: 'Start of Combat', glyph: 'fist', detect: (m) => kwMatch('SC')(m) || hasOn('startOfCombat')(m) || hasOn('startOfTurn')(m) || hasDo(/^copyLeftAtCombat$/)(m), kw: 'SC', termRe: /start of combat/i, order: 12 },
  { id: 'endTurn', term: 'End of Turn', glyph: 'sc', detect: hasOn('endOfTurn'), termRe: /end of turn/i, order: 13 },
  { id: 'avenge', term: 'Avenge (N)', glyph: 'skull', detect: hasOn('avenge'), termRe: /\bavenge\b/i, order: 14 },
  // PUMMEL (owner keyword 2026-09-21): the damage-dealt threshold trigger (Han Gover, Goldvein) — a passive
  // `DAMAGE_METER_MARKERS` body, detected off core's registry so a third meter card joins without touching this.
  { id: 'pummel', term: 'Pummel (X)', glyph: 'fist', detect: (m) => m.effects.some((e) => e.on === 'passive' && DAMAGE_METER_DOS.includes(e.do)), termRe: /\bpummels?\b/i, order: 20 },
  { id: 'rally', term: 'Rally', glyph: 'sword', detect: kwMatch('RL'), kw: 'RL', termRe: /\brally\b|\brallies\b/i, order: 15 },
  { id: 'slaughter', term: 'Slaughter', glyph: 'slaughter', detect: kwMatch('SL'), kw: 'SL', termRe: /\bslaughters?\b/i, order: 16 },
  { id: 'bleed', term: 'Bleed', glyph: 'poison', detect: hasDo(/^scArmBleed$/), termRe: /\bbleed\b/i, order: 17 },
  // OVERFLOW (owner keyword 2026-09-19): its own trigger family now, so `summonOverflow` left the Watcher set.
  { id: 'overflow', term: 'Overflow', glyph: 'overflow', detect: hasOn('summonOverflow'), termRe: /\boverflows?\b/i, order: 19 },
  { id: 'chooseOne', term: 'Choose One', glyph: 'choose1', detect: (m) => !!m.chooseOne, termRe: /choose one/i, order: 18 },
  // QUEST (owner 2026-12-31, "do we have a quest medallion?", then picked the scroll and quill, R-MEDAL-QUEST-01). A Quest
  // minion only: an Evolve minion rides the same `quest` field and is not one (R-EVOLVE-NOT-QUEST-01).
  { id: 'quest', term: 'Quest', glyph: 'star', detect: isQuestMinion, termRe: /\bquest\b/i, order: 23 },
  // EVOLVE shows the same scroll and quill (owner 2026-12-31: "change the medallion from the chart to the quill and paper
  // scroll for evolve"). Its own mechanic, so the two stay apart everywhere else (R-EVOLVE-NOT-QUEST-01).
  { id: 'evolve', term: 'Evolve', glyph: 'up', detect: isEvolveMinion, termRe: /\bevolves?\b/i, order: 24 },
  // — Combat keywords —
  { id: 'taunt', term: 'Taunt', glyph: 'taunt', detect: kwMatch('T'), kw: 'T', termRe: /\btaunt\b/i, order: 30 },
  { id: 'ward', term: 'Ward', glyph: 'shield', detect: kwMatch('DS'), kw: 'DS', termRe: /divine shields?|\bwards?\b/i, order: 31 },
  { id: 'execute', term: 'Execute', glyph: 'execute', detect: kwMatch('V'), kw: 'V', termRe: /venomous|\bexecutes?\b/i, order: 32 },
  { id: 'flurry', term: 'Flurry', glyph: 'windfury', detect: kwMatch('W'), kw: 'W', termRe: /windfury|flurr(?:y|ies)/i, order: 33 },
  { id: 'crit', term: 'Critical Strike', glyph: 'target', detect: kwMatch('CR'), kw: 'CR', termRe: /critical strike/i, order: 34 },
  { id: 'rise', term: 'Rise', glyph: 'rise', detect: kwMatch('R'), kw: 'R', termRe: /reborn|\brises?\b/i, order: 35 },
  // REBIRTH (owner 2026-09-16): a new keyword, not the Rise rename. Now has its own glyph (medallion PNG rework).
  { id: 'rebirth', term: 'Rebirth', glyph: 'rebirth', detect: kwMatch('RB'), kw: 'RB', termRe: /\brebirth\b/i, order: 36 },
  { id: 'cleave', term: 'Cleave', glyph: 'cleave', detect: kwMatch('C'), kw: 'C', termRe: /\bcleaves?\b/i, order: 36 },
  { id: 'immune', term: 'Immune', glyph: 'immune', detect: kwMatch('IMM'), kw: 'IMM', termRe: /\bimmune\b/i, order: 37 },
  { id: 'stealth', term: 'Stealth', glyph: 'stealth', detect: kwMatch('ST'), kw: 'ST', termRe: /\bstealth\b/i, order: 38 },
  { id: 'spend', term: 'Spend', glyph: 'spend', detect: hasOn('goldSpent'), termRe: /spend .*gold|gold spent/i, order: 20 },
  // Sell ("When you sell this:", e.g. River Drake) and Equip (Equipment minions) get their own medallions
  // (owner ask 2026-09-23). Both are effect-trigger families, not badge keywords. Glyphs are SVG fallbacks —
  // the authored PNGs (sell.webp / equip.webp) are what render.
  // termRe must match the "**Sell:**" lead too (not only the old "When you sell this:" phrasing): it orders
  // multi-mechanic cards, so a miss let a later term win the gem — Traveling Salesman / Salvatore showed
  // Discover and Hoardwhelp End of Turn instead of Sell (owner 2026-09-25, R-MEDAL-01).
  { id: 'sell', term: 'Sell', glyph: 'spend', detect: hasOn('onSell'), termRe: /when you sell|\bsell:/i, order: 21 },
  { id: 'equip', term: 'Equip', glyph: 'magnetic', detect: hasOn('equip'), termRe: /\bequip\b/i, order: 22 },
  // — Build & shop —
  { id: 'attachment', term: 'Attachment', glyph: 'magnetic', detect: kwMatch('M'), kw: 'M', termRe: /magneti[cz]e?[sd]?|attachments?|\battaches?\b|\battach\b/i, order: 40 },
  { id: 'consume', term: 'Consume', glyph: 'consume', detect: kwMatch('CN'), kw: 'CN', termRe: /\bconsumes?\b/i, order: 41 },
  { id: 'fodder', term: 'Fodder', glyph: 'fodder', detect: kwMatch('FD'), kw: 'FD', termRe: /\bfodder\b/i, order: 42 },
  { id: 'engraved', term: 'Engraved', glyph: 'engrave', detect: kwMatch('EG'), kw: 'EG', termRe: /engraved?/i, order: 43 },
  { id: 'discover', term: 'Discover', glyph: 'star', detect: hasDo(/discover/i), termRe: /\bdiscover\b/i, order: 44 },
  // — Watcher (reacts to OTHER minions / your actions; no clean text term, so it sorts last via order) —
  { id: 'watcher', term: 'Watcher', glyph: 'eye', detect: isWatcher, order: 50 },
];

/** The glossary definition of a mechanic — `keywordGlossary.ts` is the one place the wording lives. */
function glossaryDefOf(mechanicId: string): string {
  const entry = KEYWORD_GLOSSARY.find((d) => d.mechanic === mechanicId);
  if (!entry) throw new Error(`mechanics.ts: no keywordGlossary entry links mechanic '${mechanicId}'`);
  return entry.def;
}

export const MECHANICS: Mechanic[] = REGISTRY.map((m) => ({ ...m, def: glossaryDefOf(m.id) }));
