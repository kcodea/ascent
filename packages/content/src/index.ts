import { whisperOwnerTiers, type CardDef, type Tier } from '@game/core';
import { ARCHIVED_CARDS } from './cards/archive';
import { CardDefSchema } from './schema';
import { TOKENS } from './cards/set1/tokens';
import { HENCHMEN } from './cards/henchmen';
import { GIFTS } from './cards/gifts';
import { HERO_MINIONS } from './cards/heroMinions';
import { CORE_SHARD_CARDS, CORE_SPELLS } from './nexus';
import { SET3_HAND_SPELLS } from './cards/set3/handSpells';
import { SET3_WHISPERS as RAW_SET3_WHISPERS } from './cards/set3/whispers';
import { SET2_TOKENS } from './cards/set2/tokens';
import { ENEMY } from './cards/set1/enemy';
import { SETS, poolFor, DUOS_CARDS } from './sets';
import { EQUIPMENT_INDEX } from './equipment';
import { DUOS_WHISPERS } from './cards/duos';

export * from './story'; // The Storyteller's adventures
export * from './nexus'; // Nexus's Shards and Awakenings
export * from './sets';
export { forkBaseId as season1ForkBase, SEASON1_FORK_PREFIX } from './cards/set6';
export { HENCHMEN } from './cards/henchmen';
export { HERO_MINIONS } from './cards/heroMinions';
export { GIFTS, GIFT_IDS } from './cards/gifts'; // a card class of its own — member of no set (see gifts.ts)
export { SET3_HAND_SPELLS } from './cards/set3/handSpells';
/** The Duos-only Whispers (CueBee's Pass): granted, never drawn. The Compendium's Duos toggle lists them under Gifts. */
export { DUOS_WHISPERS };
/** Every Whisper, in declaration order: the pool "get a random Whisper" draws from (Jar of Secrets, Woozy), before the
 *  tier gate and the run's set narrow it (`rollableWhisperIds`). A new Whisper joins it by being added to `SET3_WHISPERS`. */
export const WHISPER_IDS: readonly string[] = [...RAW_SET3_WHISPERS, ...DUOS_WHISPERS].filter((c) => c.whisper).map((c) => c.id);
export { REVELER_IDS } from './cards/set3/spirits'; // the Reveler class (Flame / Tide / Grove) other Spirits name // card-minted Gifts (Tower Shield, Clue) — member of no set, not in GIFT_IDS
export { ARCHIVED_CARDS } from './cards/archive'; // resolvable by id, member of no set — see the archive contract

/**
 * Every card that has ever existed, across every set — the union, NOT the playable pool.
 *
 * This stays global on purpose. `CARD_INDEX` is a pure id→def lookup used at ~500 sites (rendering a card,
 * resolving a summoned token, healing a save), and none of those care which set is live: an id resolves to
 * the same card regardless. Only the ~20 sites that *draw* from a pool are set-aware, and they go through
 * `poolFor(setId)` / sim's `poolOf(state)`.
 *
 * Tokens and enemy filler live here and in no set: they are never drawn, only reached through a card that
 * names them, so they can't leak across sets. HENCHMEN follow the same doctrine — reachable only through
 * the HERO that names them (`HeroDef.henchman`), never from a pool.
 */
const RAW_ALL_CARDS: CardDef[] = [
  ...Object.values(SETS).flatMap((s) => s.own),
  ...TOKENS,
  ...SET2_TOKENS,
  ...HENCHMEN,
  // GIFTS follow the same doctrine as TOKENS/HENCHMEN: resolvable by id (a rune or hero hands one out),
  // member of NO set — so `poolFor()` can never offer one in a shop or a pool-based Discover.
  ...GIFTS,
  // Card-minted hand spells (Tower Shield, Clue): Gift-class, reachable only through the card that mints them.
  ...SET3_HAND_SPELLS,
  ...ENEMY,
  ...ARCHIVED_CARDS, // resolvable by id (saved runs / replays), member of NO set — never drawable
  // Set 3 WHISPERS (Tome, Runebind; authored for Set 4, moved 2026-10-14): Gift-class spells a card GRANTS, reachable only through that card. Appended
  // last so no earlier position in this list moves.
  ...RAW_SET3_WHISPERS,
  // DUOS-ONLY cards (owner design 2026-10-30): member of no set manifest; `duosPoolFor` adds them to a Duos run's pool.
  ...DUOS_CARDS,
  // DUOS Whispers (CueBee's Pass): granted Gift-class spells, member of no pool (not even the Duos one).
  ...DUOS_WHISPERS,
  ...HERO_MINIONS, // Fable, his legends, the Core: reachable only through their heroes
  ...CORE_SHARD_CARDS,
  ...CORE_SPELLS, // the Shard Weaver's own Shop spells: in no set, offered by her Shop alone
].filter((card, i, arr) => arr.findIndex((c) => c.id === card.id) === i); // a shared card appears once

/**
 * WHISPER TIERS (owner 2026-10-16, R-WHISPER-TIER-01): "whispers should be the tier of the unit they came from". A
 * Whisper's `tier` is DERIVED here from the minion that owns it (its `grantWhisper` marker; the lowest when several do,
 * Tier 1 when none does) and stamped onto a fresh copy of its def, so the number can never drift from the Dragon. The
 * authored `tier` in `cards/set3/whispers.ts` is a placeholder this overwrites. Archived cards own nothing.
 */
const ARCHIVED_IDS = new Set(ARCHIVED_CARDS.map((c) => c.id));
export const WHISPER_TIERS: Readonly<Record<string, number>> = whisperOwnerTiers(RAW_ALL_CARDS.filter((c) => !ARCHIVED_IDS.has(c.id)));
export const ALL_CARDS: CardDef[] = RAW_ALL_CARDS.map((c) => (c.whisper ? { ...c, tier: (WHISPER_TIERS[c.id] ?? 1) as Tier } : c));
/** The Whisper defs as the index holds them (tier stamped). Set 3 Whispers (Tome, Runebind; Set 4 until 2026-10-14):
 *  granted Gift-class spells, member of no set. */
export const SET3_WHISPERS: readonly CardDef[] = ALL_CARDS.filter((c) => c.whisper);

export const CARD_INDEX: Record<string, CardDef> = Object.fromEntries(
  ALL_CARDS.map((card) => [card.id, card]),
);

/**
 * LEGACY CARD IDS — ids that once named a card of their own and now resolve to another card. A saved run, a
 * replay or a recorded opponent board written under the old id must keep resolving, so each old id is bound
 * onto `CARD_INDEX` as a NON-ENUMERABLE alias: `CARD_INDEX[old]` returns the current def, while every
 * `Object.values/keys(CARD_INDEX)` sweep (audits, the Compendium, Doc Bot's registries, the balance tools) still
 * sees each card exactly once. `@game/sim`'s `deserialize` also rewrites a loaded run's `cardId`s to the current
 * id, so id-keyed engine reads (`c.cardId === 'yazzus'`) work on a resumed run too.
 *
 *  - `n3_yazzus` → `yazzus`: the set-3 Yazzus fork (2026-09-09) became THE Yazzus (owner 2026-09-16).
 */
export const LEGACY_CARD_IDS: Readonly<Record<string, string>> = {
  n3_yazzus: 'yazzus',
};
for (const [legacy, current] of Object.entries(LEGACY_CARD_IDS)) {
  if (CARD_INDEX[legacy]) throw new Error(`LEGACY_CARD_IDS: '${legacy}' is still a live card id`);
  if (!CARD_INDEX[current]) throw new Error(`LEGACY_CARD_IDS: '${legacy}' points at unknown card '${current}'`);
  Object.defineProperty(CARD_INDEX, legacy, { value: CARD_INDEX[current], enumerable: false, writable: false, configurable: false });
}
/** The current id for a possibly-legacy card id (identity for every live id). */
export const canonicalCardId = (id: string): string => LEGACY_CARD_IDS[id] ?? id;

/**
 * The ACTIVE set's shop-offerable minions.
 *
 * @deprecated for new code — prefer `poolOf(state).buyable` (sim) or `poolFor(setId).buyable`, which honour
 * the set the RUN was pinned to rather than whichever set happens to be enabled right now. Kept because a
 * handful of set-agnostic consumers (the Compendium's "browse everything" mode, balance tooling) legitimately
 * want the live default.
 */
export const BUYABLE_CARDS: CardDef[] = [...poolFor(SETS.set1.id).buyable];

/** Tavern spells — the pool the always-offered right-hand spell slot draws from. Excludes `token` spells
 *  (reward-exclusive, e.g. Feed the Alpha), so quest rewards never roll into the regular shop / spell Discover /
 *  Graverobber's grant. Combat's random-spell grant filters the same way.
 *  @deprecated for new code — see BUYABLE_CARDS. */
export const SPELL_CARDS: CardDef[] = [...poolFor(SETS.set1.id).spells];

/** Effect ids whose params carry a token id (a summoned token that must exist in the pool). */
const TOKEN_REF_EFFECTS = new Set(['deathrattleSummon', 'battlecrySummon', 'avengeBuffImps', 'deathrattleSummonOverflowBuff', 'dealtDamageSummonToken' /* Impossible Todd's Pummel (2026-10-10) */, 'battlecryGrantSummonEcho' /* Runic Beetle's granted Echo names its token (2026-11-29) */]);
/** Effect ids whose params carry a card id (a granted/transformed card that must exist in the pool), by param key.
 *  (The CardDef-level `ascendInto` transform target is checked separately — it's a field, not an effect param.) */
const CARD_REF_EFFECTS: Record<string, string> = {
  giftTeammate: 'cardId', // DUOS: a named gift must exist (its other shapes are a random pick: optional below)
  spellCastTransform: 'into',
  rallyGrantNamedCard: 'cardId', // Roarcollector gets a Help Wanted (2026-12-10)
  whenAttackedSummonDecoy: 'tokenId', // Season 1 Isaac + Two-Tusk: the Decoy each summons when attacked
  deathrattleGrantCardToHand: 'cardId',
  avengeGrantSpell: 'cardId',
  avengeSummon: 'cardId', // Dunkey summons an Armadiyo
  deathrattleBuffCardTypeRunWide: 'cardId',
  onShopRefreshAddToShop: 'cardId', // Indy adds a Golden Monkey to the Shop (2026-10-13)
  // Minions that CAST a named spell — surface that spell on hover so its live (spell-power-aware) value is
  // readable there instead of restated on the minion. Taragosa/Watcher cast a fixed spell with no `spellId`
  // in their factory, so they carry a reference-only `spellId` param purely for this map (the factory ignores it).
  castSpell: 'spellId',
  onKillCastSpell: 'spellId',
  rallyCastSpell: 'spellId',
  rallyCastNamedSpell: 'spellId',              // Flamebeat Drake -> Dragonflame
  rallyCastNamedSpellOnRight: 'spellId',       // Choosey Dragon -> Tribes Choice (set 3, 2026-10-27)
  rallyCastNamedSpellOnSelf: 'spellId',        // Sparkscale -> Lantern Light (Cascades, 2026-11-29)
  deathrattleCastNamedSpellOnRandomTribe: 'spellId', // Spark -> Lantern Light (Cascades, 2026-11-29)
  battlecryCastNamedSpell: 'spellId',          // Facetbound Martyr -> Veinstorm
  onBattlecryCastNamedSpell: 'spellId',       // Firebird -> Dragonflame (2026-10-07)
  onTribeAttackCastNamedSpell: 'spellId',      // Warflame -> Dragonflame
  endOfTurnCastSpellEscalating: 'spellId',
  endOfTurnCastSpellOnSelf: 'spellId',        // Arnold -> Beefy
  onAllyAttackCastGrowth: 'spellId',
  rallyCastTribeAttack: 'spellId',
  avengeCastTribeAttack: 'spellId', // Soul-Lantern Hierophant (set 3)
  avengeCastNamedSpell: 'spellId',  // Riftwalker -> Waking Rift (set 3, 2026-10-27)
  battlecryGrantSpell: 'spellId',
  spellGrantSpell: 'spellId',                   // Accretion -> Star Crash (the cast-safe grant, set 3 Celestials)
  onSpellCastOnThisRecastNamed: 'spellId',       // Crash Course -> Star Crash (the named spell it re-casts)
  startOfTurnGetSpellImproveRubies: 'spellId',  // Gemline Martyr -> Veinstorm
  orbitCastSpell: 'spellId',                    // Worldseed Gardener -> Sprout / Growth
  // Added 2026-08-03 after an audit found six factories that NAME a card in their params but were absent
  // here, so the card they promise never appeared on hover. Commander Warpath ("get a Brood Whelp") was the
  // reported case; the sweep in `refPreview.test.ts` found the rest and now guards against a seventh.
  battlecryGrantMinion: 'cardId',              // Commander Warpath -> Brood Whelp, Scrap Herald -> Money Bot
  avengeSummonAttack: 'cardId',                // Moonlit Scavenger -> Ninja Pal, Steadfast -> Knit
  avengeSummonAttackImproving: 'cardId',       // Muster General -> Trooper
  deathrattleGrantSpell: 'cardId',             // Big Huggies -> Staff of Guel
  deathrattleSummonRubyStats: 'tokenId',       // Gemheart -> Gemheart Shard
  avengeSummonRubyStats: 'tokenId',            // Kurse -> Gemheart Shard (set 3; the same Golem on Avenge)
  echoSummonInheritAttackAndCharge: 'token',   // Anvilshade Smith -> Dwarf Soldier (param is `token`, not `tokenId`)
  battlecryGetHandSpell: 'cardId',             // Defender -> Tower Shield; Magnifying Glass -> Clue (set-3 hand spells)
  grantWhisper: 'cardId',                      // Set 4: Galas -> Tome; Tolan -> Runebind (the granted Whisper previews on hover)
  onDragonAttackCastWhisper: 'cardId',         // Set 3: Whaloo -> Runebind (the Whisper it casts previews on hover)
  endOfTurnGetRubies: 'rubyId',                // Wardstone Jeweler -> Warding Ruby
  getRubies: 'rubyId',                         // Facetbound Martyr -> Warding Ruby (Shout half of the same mint)
  onSummonCardPlayRubiesSelf: 'cardId',        // Gemheart Legionnaire -> Gemheart Golem (Ruby batch 2026-09-24)
};

/**
 * Factories whose reference param is OPTIONAL — absent means a documented default, not a mistake.
 *
 * The check below stays STRICT for everything else on purpose: a missing `cardId` on `deathrattleGrantSpell`
 * once granted the empty string and crashed the hand-grant preview (owner report 2026-07-25), and catching
 * that is the whole reason the map exists. Only a factory that genuinely defaults belongs here.
 *
 *  · `getRubies` — no `rubyId` mints the PLAIN Ruby, which is what almost every caller wants (Chipwick).
 *    Naming one (Facetbound Martyr's Warding Ruby) is the exception, and naming a MISSING one still throws.
 */
const CARD_REF_OPTIONAL = new Set<string>(['getRubies', 'giftTeammate']);



/**
 * Effects that name a card **in their code** rather than in their params — the token id is a string literal
 * inside the factory, so there is no param for `CARD_REF_EFFECTS` to read and the hover preview had no way to
 * find it. A SECOND class from the same defect family, and invisible to the param-map sweep that caught the
 * first (owner report 2026-08-04: Imp Wrangler's "summon an Imp" showed no Imp on hover).
 *
 * Declared rather than parsed out of the factory source: the map is the contract, and `refPreview.test.ts`
 * checks it against the literals actually present in the factory bodies, so adding a hardcoded summon without
 * listing it here fails the build.
 */
const IMPLICIT_REF_EFFECTS: Record<string, readonly string[]> = {
  summonImps: ['impscrap'],                      // Imp Wrangler
  avengeSummonImps: ['impscrap'],                // Endless Overseer (Avenge summon, rework 2026-08-12)
  rallySummonImpBuffImps: ['impscrap'],          // Errand Fiend (Rally rework 2026-08-04)
  deathrattleImpsOverflowGrant: ['impscrap'],    // Legion Shepherd
  onImpDeathSummonImp: ['impscrap'],
  onImpAttackSummonCopy: ['impscrap'],           // Malphas, Lord of Want
  scFillWithImpsAndBuff: ['impscrap'],
  deathrattleSummonGolemsWithRuby: ['gemheart-shard'], // Geode Guardian
  onFriendlyDamagedBuffImps: ['impscrap'],       // Angie
  spellDecoyNextCombat: ['trainingdummy'],       // Decoy Sigil
};

/** Every card id a card names in its effects — the tokens it summons (`tokenId`), the cards it grants /
 *  transforms into (`spellCastTransform`, `avengeGrantSpell`, `deathrattleGrantCardToHand`, …), and its
 *  `ascendInto` target. Powers the UI's hover-preview of referenced cards so any card that mentions another card
 *  in its text ("add a Waking Rift", "summon 2 Whelps") surfaces it — reusing the exact ref-param map the
 *  validator checks, so the two never drift. Excludes the card itself. */
export function referencedCardIds(card: CardDef): string[] {
  const ids = new Set<string>();
  if (card.ascendInto) ids.add(card.ascendInto);
  // QUEST (minion keyword): the card its reward names (the granted card, the form it evolves into).
  if (card.quest?.reward.kind === 'card') ids.add(card.quest.reward.cardId);
  if (card.quest?.reward.kind === 'evolve') ids.add(card.quest.reward.into);
  if (card.quest?.reward.kind === 'tripleReward') ids.add('discoverspell'); // Triple Seeker
  // The Golem Porkbelly sends in ahead of its attack: a flag the simulator reads, so no effect names it.
  if (card.vanguardGolem) ids.add('gemheart-shard');
  const effects = [...card.effects, ...(card.chooseOne?.flatMap((o) => o.effects) ?? [])];
  for (const effect of effects) {
    const params = (effect.params ?? {}) as Record<string, unknown>;
    if (TOKEN_REF_EFFECTS.has(effect.do) && typeof params.tokenId === 'string') ids.add(params.tokenId);
    const cardKey = CARD_REF_EFFECTS[effect.do];
    if (cardKey && typeof params[cardKey] === 'string') ids.add(params[cardKey] as string);
    for (const id of IMPLICIT_REF_EFFECTS[effect.do] ?? []) ids.add(id);
    // An EQUIP minion names its Equipment, and the Equipment names the card (owner ask 2026-09-09: hovering
    // Inspector Pell must show a Clue, at its live value). Follow the reference one hop — the Equipment's own
    // effect, plus each Choose One branch — through the same param map, so a new mint/grant Equipment is
    // previewable the moment its effect id is in `CARD_REF_EFFECTS`.
    if (effect.do === 'grantEquipment' && typeof params.equipmentId === 'string') {
      const eq = EQUIPMENT_INDEX[params.equipmentId];
      const legs = eq ? [{ effectId: eq.effectId, params: eq.params }, ...(eq.chooseOne ?? [])] : [];
      for (const leg of legs) {
        const key = CARD_REF_EFFECTS[leg.effectId];
        const ref = key ? (leg.params as Record<string, unknown> | undefined)?.[key] : undefined;
        if (typeof ref === 'string') ids.add(ref);
      }
    }
  }
  ids.delete(card.id);
  return [...ids];
}

/** Validate every card against the schema + cross-reference every token/card id an effect names; throws on
 *  the first problem. Keeps a typo'd summon/grant target from surfacing at runtime instead of in `npm test`. */
export function validateCards(cards: CardDef[] = ALL_CARDS): void {
  const seen = new Set<string>();
  const has = (id: string | undefined): boolean => !!id && cards.some((c) => c.id === id);
  for (const card of cards) {
    CardDefSchema.parse(card);
    if (seen.has(card.id)) throw new Error(`Duplicate card id: ${card.id}`);
    seen.add(card.id);
    // A CardDef-level ascend target (Tara → Taragosa) must resolve.
    if (card.ascendInto && !has(card.ascendInto)) {
      throw new Error(`${card.id}: ascendInto references missing card "${card.ascendInto}"`);
    }
    // A minion Quest's reward card (the granted card, the form it evolves into) must resolve too.
    const questRef = card.quest?.reward.kind === 'card' ? card.quest.reward.cardId : card.quest?.reward.kind === 'evolve' ? card.quest.reward.into : undefined;
    if (questRef && !has(questRef)) throw new Error(`${card.id}: quest reward references missing card "${questRef}"`);
    for (const effect of card.effects) {
      const params = (effect.params ?? {}) as Record<string, unknown>;
      if (TOKEN_REF_EFFECTS.has(effect.do)) {
        const tokenId = params.tokenId as string | undefined;
        if (!has(tokenId)) throw new Error(`${card.id}: ${effect.do} references missing token "${tokenId}"`);
      }
      const cardKey = CARD_REF_EFFECTS[effect.do];
      if (cardKey) {
        const refId = params[cardKey] as string | undefined;
        // An OPTIONAL reference may be absent (see CARD_REF_OPTIONAL) — but naming a card that does not
        // exist is still a hard error, which is the case the map is really guarding.
        const optionalAndAbsent = refId === undefined && CARD_REF_OPTIONAL.has(effect.do);
        if (!optionalAndAbsent && !has(refId)) throw new Error(`${card.id}: ${effect.do} references missing card "${refId}"`);
      }
    }
  }
}

export { CardDefSchema, QuestDefSchema, RuneDefSchema, EffectFactoryIdSchema } from './schema'; // EffectFactoryIdSchema: the balance census / identity read the factory-id surface (B0, 2026-09-15)
export { QUEST_DEFS, QUEST_INDEX, validateQuests } from './quests';
export { EQUIPMENT, EQUIPMENT_INDEX, BLOODPOT, TITAN_HAMMER, STAR_DESTROYER, CALIBRATION_WRENCH, DRAGONS_EGG, SPELL_GENERATOR, equipmentOf, type EquipmentDefinition, type EquipmentTargetMode } from './equipment';
export { RUNES, EPIC_RUNES, ARCHIVED_RUNES, RUNE_INDEX, RUNE_DUP_SWEETENER, RUNE_DUP_UNIQUE, runeStacks, validateRunes, bareRuneLabel } from './runes';
export { cardRevisions, contentRevision, cardRevision, revisionOf } from './revisions';
export * from './gauntlet';
export { runeSynergies, type SynergyTag } from './runeSynergy';
export { badgeIdForCombatFlag, badgeIdsForCombatFlag } from './questFlags';
export { NEUTRAL } from './cards/set1/neutral';
export { BEASTS } from './cards/set1/beasts';
export { DRAGONS } from './cards/set1/dragons';
export { UNDEAD } from './cards/set1/undead';
export { MECHS } from './cards/set1/mechs';
export { DEMONS } from './cards/set1/demons';
export { TOKENS } from './cards/set1/tokens';
export { SPELLS } from './cards/set1/spells';
export { ENEMY } from './cards/set1/enemy';
export { presentationSurface, recurringEotOwner, combatFlagOwner, surfaceKeyForRune, surfaceKeyForQuest, type SurfaceEntry } from './presentationSurface';
