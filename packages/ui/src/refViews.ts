/**
 * THE CARDS A CARD OR RUNE NAMES, AS VIEWS (R-INSPECT-REFS-01, owner 2026-12-23): what the enlarged views (Inspect, RuneInspect)
 * and the rune hover draw beside it. WHICH cards comes from `cardRefs.ts`; this decides the NUMBERS: a card of yours shows
 * what you would get right now (the run's live stats and text), anybody else's shows the printed card.
 */
import { CARD_INDEX, EQUIPMENT_INDEX } from '@game/content';
import type { CardDef, RuneDef } from '@game/core';
import { equipmentText, playedThisTurnFor, type RunState } from '@game/sim';
import { equipmentArtFor } from './art';
import { equipRepeatTribe } from './cardText';
import type { CardView } from './Card';
import { branchCardIds, deniedCardNames, grantedEquipmentIds, pickOnePoolsFor, previewIdsOf, relatedCardIds, relatedPickOneIds, spotRefs, textCardIds } from './cardRefs';
import { playsAsSpell } from './instView';
import type { conjuredView, tokenRefView } from './Recruit';
import { nextSpellIdsForCard } from './nextSpell';
import { useGame } from './store';

/** The Shop screen's view builders, handed over as Recruit.tsx loads (always, in the game). Not imported: a rune card is drawn
 *  by small screens that must not pull the whole Shop in. Until then every preview is the printed card. */
let builders: { conjuredView: typeof conjuredView; tokenRefView: typeof tokenRefView } | null = null;
export function provideRefViewBuilders(b: NonNullable<typeof builders>): void { builders = b; }

function printedView(id: string): CardView {
  const c = CARD_INDEX[id]!;
  return builders?.tokenRefView(id) ?? { name: c.name, cardId: id, tribe: c.tribe, tribe2: c.tribe2, universalTribe: !!c.universalTribe, attack: c.attack, health: c.health, keywords: c.keywords, text: c.text, tier: c.tier, spell: playsAsSpell(c) || c.spell, ruby: c.ruby, target: c.target === 'friendly' ? 'friendly' : undefined, baseAttack: c.attack, baseHealth: c.health };
}
const viewOf = (id: string, run?: RunState): CardView => (run && builders?.conjuredView(id, run)) || printedView(id);

/** The run whose numbers a preview may print: the game on screen (a replay or a watched player included), or none on the menus. */
export function runOnScreen(): RunState | undefined {
  const s = useGame.getState();
  return s.showTitle ? undefined : s.run ?? undefined;
}

/** One member of a pool, drawn per open (presentation only, never the sim's RNG). */
const drawOne = (ids: readonly string[]): string[] => (ids.length ? [ids[Math.floor(Math.random() * ids.length)]!] : []);

/** One of each group `text` talks about, after the cards it names, but never past the last place: a group gets its card. */
function withDraws<T>(ids: readonly T[], pools: string[][], make: (id: string) => T): T[] {
  const drawn = pools.flatMap(drawOne).slice(0, MAX_REFS).map(make);
  return [...ids.slice(0, MAX_REFS - drawn.length), ...drawn];
}

/** The most cards a preview draws beside what was hovered: the enlarged view on a phone has room for three. */
export const MAX_REFS = 3;

/** AN EQUIPMENT AS A CARD: its picture, name, price and rule. Gilded = what a Gilded Equip minion gives. */
export function equipmentView(id: string, gilded = false, run?: RunState): CardView {
  const eq = EQUIPMENT_INDEX[id]!;
  const version = gilded ? 'gilded' : 'plain';
  const tribe = run && equipRepeatTribe(eq.effectId, eq.params);
  const text = equipmentText(eq, version, run && tribe ? { repeatPlays: playedThisTurnFor(run, tribe) } : undefined);
  return {
    name: eq.name, cardId: `equipment:${id}`, artUrl: equipmentArtFor(id), tribe: 'neutral', attack: 0, health: 0, keywords: [],
    text, goldenText: text, golden: gilded && !!(eq.goldenText ?? eq.gildedParams), cost: gilded ? eq.gildedCost ?? eq.baseCost : eq.baseCost, spell: true,
  };
}
/** The Equipment an Equip minion gives, first beside it (owner 2027-01-01). */
export const equipmentViewsFor = (cardId: string, gilded = false, run?: RunState): CardView[] =>
  grantedEquipmentIds(cardId).map((id) => equipmentView(id, gilded, run));

/** What the first cards bring with them (the Equipment of a granted Equip minion, the spell a granted minion casts), while
 *  there is room: nobody should have to look a second card up. */
function withTheirOwn(first: CardView[], text: string, run?: RunState, self?: string): CardView[] {
  const denied = deniedCardNames(text);
  const out = first.slice(0, MAX_REFS).map((v) => (denied.includes(v.name) ? { ...v, denied: true } : v));
  const room = (id: string): boolean => out.length < MAX_REFS && id !== self && !out.some((v) => v.cardId === id || v.name === CARD_INDEX[id]?.name);
  for (const v of out.slice()) {
    if (v.refPick || v.denied || !CARD_INDEX[v.cardId]) continue;
    for (const e of equipmentViewsFor(v.cardId, v.golden, run)) if (room(e.cardId)) out.push(e);
    for (const id of [...relatedCardIds(v.cardId), ...drawOne(relatedPickOneIds(v.cardId))]) if (room(id)) out.push(viewOf(id, run));
  }
  return out;
}

/** The cards to show beside `view`, one drawn from its pool if it has one. `run` = print that run's live values. */
export function cardRefViews(view: Pick<CardView, 'cardId' | 'buffs' | 'golden' | 'becomes'>, run?: RunState): CardView[] {
  const id = view.cardId;
  if (!id) return [];
  const ruby = view.buffs?.find((b) => b.source === 'Ruby');
  const ids = new Set([...relatedCardIds(id, view.becomes), ...(run ? nextSpellIdsForCard(run, id) : []), ...drawOne(relatedPickOneIds(id))]);
  const own = [...ids].map((ref) => {
    // A Gemheart Golem is sized by the Rubies on the minion that summons it.
    if (ref === 'gemheart-shard' && builders) return builders.tokenRefView(ref, undefined, undefined, undefined, undefined, { attack: ruby?.attack ?? 0, health: ruby?.health ?? 0, golden: view.golden });
    return viewOf(ref, run);
  });
  return withTheirOwn([...equipmentViewsFor(id, view.golden, run), ...own], CARD_INDEX[id]?.text ?? '', run, id);
}

/** One CHOOSE ONE option's cards: a card's own branch, or an Equipment's (by its words). */
export function optionRefViews(option: { def: CardDef; index: number } | { text: string }, run?: RunState): CardView[] {
  const text = 'def' in option ? option.def.chooseOne?.[option.index]?.text ?? '' : option.text;
  const ids = 'def' in option ? branchCardIds(option.def, option.index) : textCardIds(text);
  return withTheirOwn(withDraws(ids, pickOnePoolsFor(text, ids), (id) => id).map((id) => viewOf(id, run)), text, run, 'def' in option ? option.def.id : undefined);
}

/** Views already built for a hover (`Card`'s `refCards`), as the enlarged view shows them: one drawn from the pool. */
export function settleRefPool(refs: readonly CardView[]): CardView[] {
  const pool = refs.filter((c) => c.refPick);
  return [...refs.filter((c) => !c.refPick), ...(pool.length ? [pool[Math.floor(Math.random() * pool.length)]!] : [])];
}

/** A card a rune, quest or power hands over, Gilded if it hands a Gilded one. */
function grantedView({ id, golden }: { id: string; golden?: boolean }, run?: RunState): CardView {
  const v = viewOf(id, run);
  if (!golden) return v;
  // Gilding adds the printed stats once more, never the run's bonus (`gildMinion`).
  const def = CARD_INDEX[id]!;
  return { ...v, golden: true, text: def.goldenText ?? v.text, goldenText: def.goldenText, attack: v.attack + def.attack, health: v.health + def.health, baseAttack: def.attack * 2, baseHealth: def.health * 2 };
}
const namedViews = (ids: { id: string; golden?: boolean }[], text: string, run?: RunState): CardView[] =>
  withTheirOwn(withDraws(ids.filter((x) => CARD_INDEX[x.id]), pickOnePoolsFor(text, ids.map((x) => x.id)), (id) => ({ id })).map((x) => grantedView(x, run)), text, run);

/** The cards a rune grants or names (`previewIdsOf`), then one drawn from its pool (a random Ale). */
export function runeRefViews(rune: Pick<RuneDef, 'reward' | 'previewCards' | 'text'>, run?: RunState): CardView[] {
  return namedViews(previewIdsOf(rune), rune.text, run);
}

/** The cards a HUD spot names (`data-refs`: an owned rune, a hero power, the Equipment slot, ...). */
export function spotRefViews(tokens: string, run?: RunState): CardView[] {
  const { ids, text } = spotRefs(tokens);
  return namedViews(ids, text, run);
}
