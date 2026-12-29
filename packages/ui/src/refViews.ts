/**
 * THE CARDS A CARD OR RUNE NAMES, AS VIEWS (R-INSPECT-REFS-01, owner 2026-12-23): what the enlarged views (Inspect, RuneInspect)
 * and the rune hover draw beside it. WHICH cards comes from `cardRefs.ts`; this decides the NUMBERS: a card of yours shows
 * what you would get right now (the run's live stats and text), anybody else's shows the printed card.
 */
import { CARD_INDEX } from '@game/content';
import type { RuneDef } from '@game/core';
import type { RunState } from '@game/sim';
import type { CardView } from './Card';
import { pickOnePoolFor, relatedCardIds, relatedPickOneIds } from './cardRefs';
import { playsAsSpell } from './instView';
import type { conjuredView, tokenRefView } from './Recruit';
import { previewIdsOf } from './RuneCard';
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

/** The cards to show beside `view`, one drawn from its pool if it has one. `run` = print that run's live values. */
export function cardRefViews(view: Pick<CardView, 'cardId' | 'buffs' | 'golden' | 'becomes'>, run?: RunState): CardView[] {
  const id = view.cardId;
  if (!id) return [];
  const ruby = view.buffs?.find((b) => b.source === 'Ruby');
  return [...relatedCardIds(id, view.becomes), ...drawOne(relatedPickOneIds(id))].map((ref) => {
    // A Gemheart Golem is sized by the Rubies on the minion that summons it.
    if (ref === 'gemheart-shard' && builders) return builders.tokenRefView(ref, undefined, undefined, undefined, undefined, { attack: ruby?.attack ?? 0, health: ruby?.health ?? 0, golden: view.golden });
    return viewOf(ref, run);
  });
}

/** Views already built for a hover (`Card`'s `refCards`), as the enlarged view shows them: one drawn from the pool. */
export function settleRefPool(refs: readonly CardView[]): CardView[] {
  const pool = refs.filter((c) => c.refPick);
  return [...refs.filter((c) => !c.refPick), ...(pool.length ? [pool[Math.floor(Math.random() * pool.length)]!] : [])];
}

/** The cards a rune grants or names (`previewIdsOf`), then one drawn from its pool (a random Ale). */
export function runeRefViews(rune: Pick<RuneDef, 'reward' | 'previewCards' | 'text'>, run?: RunState): CardView[] {
  const ids = previewIdsOf(rune);
  const pool = drawOne(pickOnePoolFor(rune.text, ids.map((x) => x.id)));
  return [...ids, ...pool.map((id) => ({ id, golden: false }))].filter((x) => CARD_INDEX[x.id]).map(({ id, golden }) => {
    const v = viewOf(id, run);
    if (!golden) return v;
    // Gilding adds the printed stats once more, never the run's bonus (`gildMinion`).
    const def = CARD_INDEX[id]!;
    return { ...v, golden: true, text: def.goldenText ?? v.text, goldenText: def.goldenText, attack: v.attack + def.attack, health: v.health + def.health, baseAttack: def.attack * 2, baseHealth: def.health * 2 };
  });
}
