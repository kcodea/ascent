import { CARD_INDEX, EQUIPMENT_INDEX, GIFT_IDS, QUEST_INDEX, REVELER_IDS, RUNE_INDEX, WHISPER_IDS, referencedCardIds } from '@game/content';
import { ALE_IDS, SPECIAL_RUBY_IDS, forkBaseId, type CardDef, type QuestReward, type RuneDef } from '@game/core';
import { ancientOfferCardIds, getHero, type AncientId } from '@game/sim';

/** The MANUAL related-card map — Fodder/Imp cards whose references aren't effect params (Feed *consumes* Fodder).
 *  The shop's hover popup and the Compendium's both read it, on top of `referencedCardIds` (every card an effect
 *  names). Lived inside Recruit.tsx until 2026-09-18; moved out so the Compendium could share it without importing
 *  the shop. */
export const CARD_REFERENCES: Record<string, string[]> = {
  alley: ['stray'], shaper: ['stray'], pack: ['pup'], brood: ['impscrap'], combinator: ['cling', 'moneybot', 'betterbot'],
  feed: ['fred'], ritualist: ['fred', 'impscrap'], maw: ['fred'],
  // Imp summoners / buffers — the popup shows the Imp token at its current buffed stats. Cards that touch
  // both Fodder and Imps (Ritualist, Bane, Fodder Feeder) reference both.
  impking: ['impscrap'], fodderfeeder: ['fred', 'impscrap'], bane: ['fred', 'impscrap'],
  // Names its card in the plural form ("2 Staves of Guel") or by half its name ("Flame, Tide and Grove Reveler").
  d2_broodlord: ['staffofguel'], sp3_grandprocession: [...REVELER_IDS],
};

/** Card names that are also rules words (Consume, Pass, Engrave), or that a text never means as a card to read (the Ruby
 *  has its own rule below; The Core is always on your board already). */
const NOT_A_CARD_NAME: ReadonlySet<string> = new Set(['consume', 'pass', 'duo_w_pass', 's6_sp_engrave', 'nexuscore', 'ruby']);

let nameIndex: { re: RegExp; ids: Map<string, string[]> } | null = null;
function names(): { re: RegExp; ids: Map<string, string[]> } {
  if (nameIndex) return nameIndex;
  const ids = new Map<string, string[]>();
  for (const c of Object.values(CARD_INDEX)) {
    if (NOT_A_CARD_NAME.has(c.id) || c.name.length < 3) continue;
    const have = ids.get(c.name);
    if (have) have.push(c.id); else ids.set(c.name, [c.id]);
  }
  // Longest first, so "Imp Wrangler" is never read as "Imp".
  const all = [...ids.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  nameIndex = { re: new RegExp(`(?<![\\w-])(${all.join('|')})(?:s|es)?(?![\\w-])`, 'g'), ids };
  return nameIndex;
}

/** THE CARDS A RULES TEXT NAMES, by their printed names (owner 2027-01-01: every supporting card shows, everywhere). Read
 *  off the words, so a new card, rune or hero power that names a card previews it with no list to keep. A card named only
 *  as an exception ("Except Tune-Up") is not part of what it does. `selfId`: whose text it is, never its own answer, and
 *  which season's copy a shared name means. */
export function namedCardIds(text: string, selfId = ''): string[] {
  const plain = text.replace(/\*\*/g, '').replace(/\([^)]*\bexcept\b[^)]*\)/gi, '');
  const { re, ids } = names();
  const out = new Set<string>();
  for (const m of plain.matchAll(re)) {
    const same = ids.get(m[1]!)!;
    if (same.includes(selfId) || CARD_INDEX[selfId]?.name === m[1]) continue;
    const s1 = selfId.startsWith('s6_');
    out.add(same.find((id) => id.startsWith('s6_') === s1) ?? same[0]!);
  }
  return [...out];
}

/** The NAMES a rules text mentions only to say you do NOT get them ("a Gold Pouch instead of a Triple Reward", "It does not
 *  give a Triple Reward"): still previewed, but crossed out (R-REFS-DENIED-01). */
export function deniedCardNames(text: string): string[] {
  const plain = text.replace(/\*\*/g, '');
  return [...plain.matchAll(names().re)].filter((m) => /(?:\binstead of|\b(?:does|do|will) not (?:give|grant|get)) (?:an? |the )?$/i.test(plain.slice(0, m.index))).map((m) => m[1]!);
}

/** Every particular card a rules text talks about: the named ones, Fodder, and the Ruby. */
export function textCardIds(text: string, selfId = ''): string[] {
  const out = namedCardIds(text, selfId);
  if (/\bFodder\b/.test(text) && selfId !== 'fred' && !CARD_INDEX[selfId]?.keywords.includes('FD')) out.push('fred');
  // "Special Ruby" is never the plain one (R-RUBY-SPECIAL-01): it previews one of its own (`pickOnePoolFor`).
  if (!CARD_INDEX[selfId]?.ruby && !SPECIAL_ONLY_RUBY_PREVIEW.has(selfId) && /\bRub(y|ies)\b/i.test(text.replace(/\bSpecial Rub(y|ies)\b/g, ''))) out.push('ruby');
  return out;
}

/** Every card id a card's hover popup should show: the manual map first, then the effect-named cards, then the
 *  derived Ruby rule (a card that talks about Rubies in general previews the Ruby — unless it already names a
 *  particular one; owner 2026-07-25 / 2026-08-31). De-duped, manual order wins, unknown ids dropped. ONE rule for
 *  the shop and the Compendium, so a card previews the same things wherever you hover it. */
/** Cards whose plain "Rubies" only name what becomes Special: they preview a Special Ruby and never the plain one
 *  (owner 2026-11-30 on Lapidary: "this should only show the special ruby not both"). */
export const SPECIAL_ONLY_RUBY_PREVIEW: ReadonlySet<string> = new Set(['k_lapidary']);

export function relatedCardIds(cardId: string, becomes?: string): string[] {
  // FABLE's form is rolled, so only the copy knows it: his own legend, or nothing before the adventure is picked.
  if (cardId === 'pip') return becomes ? [becomes] : [];
  const def = CARD_INDEX[cardId];
  if (!def) return (CARD_REFERENCES[cardId] ?? []).filter((id) => CARD_INDEX[id]);
  let ids = relatedMemo.get(def);
  if (!ids) relatedMemo.set(def, ids = relatedOf(def, CARD_REFERENCES[cardId] ?? CARD_REFERENCES[forkBaseId(cardId)] ?? [])); // a Season 1 fork names what its base names (R-S6-FORK-BASE-01)
  return [...ids];
}
/** Per def: the text is searched once, however many surfaces ask. */
const relatedMemo = new WeakMap<CardDef, string[]>();
function relatedOf(def: CardDef, manual: readonly string[]): string[] {
  const named = [...manual, ...referencedCardIds(def)];
  const branches = (def.chooseOne ?? []).flatMap((o) => [o.text, o.goldenText ?? '']);
  const shown = new Set(named.filter((id) => CARD_INDEX[id]));
  const shownNames = new Set([...shown].map((id) => CARD_INDEX[id]!.name));
  for (const id of textCardIds([def.text, def.goldenText ?? '', ...branches].join(' \n '), def.id)) {
    if (id === 'ruby' && [...shown].some((x) => CARD_INDEX[x]?.ruby)) continue; // it already names a particular Ruby
    if (!shownNames.has(CARD_INDEX[id]!.name)) shown.add(id); // a shared name (a season's copy) is the one its effect names
  }
  return [...shown];
}

/** ONE Choose One option's cards: what THIS branch makes or names, never the other one's. */
export function branchCardIds(def: CardDef, index: number): string[] {
  const o = def.chooseOne?.[index];
  return o ? relatedOf({ ...def, text: o.text, goldenText: o.goldenText, effects: o.effects, chooseOne: undefined, quest: undefined, vanguardGolem: undefined }, []) : [];
}

/** The Equipment an Equip minion gives you (owner 2027-01-01: "you actually don't see the equip card also"). */
export function grantedEquipmentIds(cardId: string): string[] {
  const out = new Set<string>();
  for (const e of CARD_INDEX[cardId]?.effects ?? []) {
    const id = e.do === 'grantEquipment' ? (e.params as { equipmentId?: unknown } | undefined)?.equipmentId : undefined;
    if (typeof id === 'string' && EQUIPMENT_INDEX[id]) out.add(id);
  }
  return [...out];
}

/** Does a card have anything to show beside it? Cheap enough for every card on screen. */
export const hasCardRefs = (cardId: string, becomes?: string): boolean =>
  relatedCardIds(cardId, becomes).length > 0 || relatedPickOneIds(cardId).length > 0 || grantedEquipmentIds(cardId).length > 0;

/** A POOL the hover popup shows ONE random member of per open (owner ask 2026-09-18): a card that talks about
 *  Dwarven Ales previews one Ale — a different one each time — rather than all five side by side. Only when the
 *  card names no particular Ale itself. */
export function relatedPickOneIds(cardId: string): string[] {
  const def = CARD_INDEX[cardId];
  if (!def) return [];
  const pool = pickOnePoolFor(`${def.text} ${def.goldenText ?? ''}`, relatedCardIds(cardId)).filter((id) => id !== cardId);
  return def.ruby && pool.some((id) => SPECIAL_RUBY_IDS.includes(id)) ? [] : pool;
}

/** The same rule for any rules text (a card's, a rune's): `shown` are the cards it already previews. */
export const pickOnePoolFor = (text: string, shown: readonly string[]): string[] => pickOnePoolsFor(text, shown)[0] ?? [];

/** Every group a text talks about ("After you cast a Dwarven Ale, get a random Whisper" is two), one card drawn from each. */
export function pickOnePoolsFor(text: string, shown: readonly string[]): string[][] {
  const pools: string[][] = [];
  const has = (test: (id: string) => boolean): boolean => shown.some(test);
  if (/\b(Dwarven )?Ales?\b/.test(text) && !has((id) => ALE_IDS.includes(id))) pools.push([...ALE_IDS]);
  if (/\bSpecial Rub(y|ies)\b/.test(text)) pools.push(SPECIAL_RUBY_IDS.filter((id) => !shown.includes(id)));
  if (/\bRevelers?\b/.test(text) && !has((id) => REVELER_IDS.includes(id))) pools.push([...REVELER_IDS]);
  // "**Whisper:**" is the keyword on the minion that makes one; only the group ("a random Whisper") draws from it.
  if (/\bWhispers?\b(?!\**:)/.test(text.replace(/\*\*/g, '')) && !has((id) => !!CARD_INDEX[id]?.whisper)) pools.push(WHISPER_IDS.filter((id) => !id.startsWith('duo_'))); // "Pass" is a Duos card
  if (/\bGifts?\b/.test(text) && !has((id) => !!CARD_INDEX[id]?.gift)) pools.push([...GIFT_IDS]);
  return pools.map((ids) => ids.filter((id) => CARD_INDEX[id])).filter((ids) => ids.length > 0);
}

type Granted = { id: string; golden?: boolean };
/** The card ids a reward GRANTS (Pillaging: the Pillager). GILDED grants (Frontline Glory's Gilded Yazzus) are included
 *  and marked, so the preview shows the golden card. */
export function rewardCardIds(r: QuestReward): Granted[] {
  switch (r.kind) {
    case 'grant': return [
      ...(r.cards ?? []).map((id) => ({ id })),
      ...(('grantGolden' in r ? r.grantGolden : undefined) ?? []).map((id) => ({ id, golden: true })),
    ];
    case 'recurringGrant': return r.cards.map((id) => ({ id }));
    case 'multi': return r.rewards.flatMap(rewardCardIds);
    default: return [];
  }
}

/** Reward grants first, then `previewCards` (text-referenced cards the reward doesn't grant, owner rule 2026-08-01), then
 *  any card the text names that neither lists. ONE preview per card (owner report 2026-10-23, Lantern Keeper: "this doesnt
 *  need both previews"), deduped by id + gilding; the grant wins. */
export function previewIdsOf(rune: Pick<RuneDef, 'reward' | 'previewCards'> & { text?: string }): Granted[] {
  const out: Granted[] = [];
  for (const x of rewardCardIds(rune.reward)) if (!out.some((y) => y.id === x.id && !!y.golden === !!x.golden)) out.push(x);
  // By NAME: a season's copy and its base are one card to a player.
  for (const id of [...(rune.previewCards ?? []), ...namedCardIds(rune.text ?? '')]) if (!out.some((x) => x.id === id || CARD_INDEX[x.id]?.name === CARD_INDEX[id]?.name)) out.push({ id });
  return out;
}

/** The cards a hero's power names, makes or starts you with. */
export function heroPowerCardIds(heroId: string): string[] {
  return textCardIds(getHero(heroId)?.power.text ?? '');
}

/**
 * WHAT A HUD SPOT NAMES (`data-refs`, read by `NamedCardsLayer`): `rune:<id>`, `quest:<id>`, `hero:<id>` (its power),
 * `ancient:<hero id>:<ancient id>`, `equip:<id>`, `card:<id>` (the card itself), space separated. `text` is what a pool
 * (a random Ale) is drawn from.
 */
export function spotRefs(tokens: string): { ids: Granted[]; text: string } {
  const ids: Granted[] = [], text: string[] = [];
  const add = (...xs: Granted[]): void => { for (const x of xs) if (CARD_INDEX[x.id] && !ids.some((y) => y.id === x.id && !!y.golden === !!x.golden)) ids.push(x); };
  for (const token of tokens.split(' ')) {
    const [kind, id = '', extra = ''] = token.split(':');
    if (kind === 'rune' && RUNE_INDEX[id]) { add(...previewIdsOf(RUNE_INDEX[id]!)); text.push(RUNE_INDEX[id]!.text); }
    else if (kind === 'quest' && QUEST_INDEX[id]) add(...rewardCardIds(QUEST_INDEX[id]!.reward));
    else if (kind === 'hero' && id) { add(...heroPowerCardIds(id).map((c) => ({ id: c }))); text.push(getHero(id)?.power.text ?? ''); }
    else if (kind === 'ancient') add(...ancientOfferCardIds(id, extra as AncientId).map((c) => ({ id: c })));
    else if (kind === 'equip' && EQUIPMENT_INDEX[id]) { add(...equipmentCardIds(id).map((c) => ({ id: c }))); text.push(EQUIPMENT_INDEX[id]!.text); }
    else if (kind === 'card') add({ id });
  }
  return { ids, text: text.join(' ') };
}

/** The cards an Equipment mints, casts or names. */
export function equipmentCardIds(equipmentId: string): string[] {
  const eq = EQUIPMENT_INDEX[equipmentId];
  if (!eq) return [];
  const giver = Object.values(CARD_INDEX).find((c) => grantedEquipmentIds(c.id).includes(equipmentId));
  return [...new Set([...(giver ? referencedCardIds({ ...giver, effects: giver.effects.filter((e) => e.do === 'grantEquipment'), chooseOne: undefined, quest: undefined }) : []), ...textCardIds(`${eq.text} ${eq.goldenText ?? ''}`, giver?.id)])].filter((id) => CARD_INDEX[id]);
}
