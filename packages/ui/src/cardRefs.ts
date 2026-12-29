import { CARD_INDEX, referencedCardIds } from '@game/content';
import { ALE_IDS, SPECIAL_RUBY_IDS, forkBaseId } from '@game/core';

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
};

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
  // "Special Ruby" is never the plain one (R-RUBY-SPECIAL-01): it previews one of its own (`relatedPickOneIds`).
  const mentionsRuby = !!def && !def.ruby && !SPECIAL_ONLY_RUBY_PREVIEW.has(cardId) && /\bRub(y|ies)\b/i.test(`${def.text} ${def.goldenText ?? ''}`.replace(/\bSpecial Rub(y|ies)\b/g, ''));
  // A Season 1 fork names what its base names (R-S6-FORK-BASE-01).
  const named = [...(CARD_REFERENCES[cardId] ?? CARD_REFERENCES[forkBaseId(cardId)] ?? []), ...(def ? referencedCardIds(def) : [])];
  const namesARuby = named.some((id) => CARD_INDEX[id]?.ruby);
  return [...new Set([...named, ...(mentionsRuby && !namesARuby ? ['ruby'] : [])])].filter((id) => CARD_INDEX[id]);
}

/** A POOL the hover popup shows ONE random member of per open (owner ask 2026-09-18): a card that talks about
 *  Dwarven Ales previews one Ale — a different one each time — rather than all five side by side. Only when the
 *  card names no particular Ale itself. */
export function relatedPickOneIds(cardId: string): string[] {
  const def = CARD_INDEX[cardId];
  if (!def) return [];
  const txt = `${def.text} ${def.goldenText ?? ''}`;
  const pool = pickOnePoolFor(txt, relatedCardIds(cardId));
  return def.ruby && pool.some((id) => SPECIAL_RUBY_IDS.includes(id)) ? [] : pool;
}

/** The same rule for any rules text (a card's, a rune's): `shown` are the cards it already previews. */
export function pickOnePoolFor(text: string, shown: readonly string[]): string[] {
  if (/\b(Dwarven )?Ales?\b/.test(text) && !shown.some((id) => ALE_IDS.includes(id))) return [...ALE_IDS].filter((id) => CARD_INDEX[id]);
  if (/\bSpecial Rub(y|ies)\b/.test(text)) return [...SPECIAL_RUBY_IDS].filter((id) => CARD_INDEX[id] && !shown.includes(id));
  return [];
}
