/**
 * THE LIVE ROOM's words (player-facing). Pure; read by the Live Games page, the watch screen's rail, its strip and its
 * pop-ups, so every surface says a game the same way.
 *
 * DATA, NOT NARRATION (owner 2026-12-04: "there's a ton of ai noise and fluff text in the spectate menus ... like
 * fighting for first or whatever and 2 of 2"; R-SPECTATE-COPY-01): a game is said in compact values with icons (round,
 * the phase as Shop or Fight, Health, Armor, tier, watchers) and an event tag (Final 2, Knockout, Triple, Fight). No
 * generated sentences, and no place ("2nd of 5") except on the featured banner of a Final 2, as a number ("1st").
 */
import { ORD } from '../friends/gameStatus';
import type { LiveGameRow } from './liveRemote';
import { isFinalTwo, statusOfRow, type HotKind, type LiveEventKind } from './liveRoom';
import { liveGameStatusOf } from './liveTargets';

/** The tag's label for a moment. */
export const EVENT_LABEL: Record<LiveEventKind | 'watched' | 'watching', string> = {
  final2: 'Final 2', knockout: 'Knockout', triple: 'Triple', fight: 'Fight', watched: 'Most watched', watching: 'Watching',
};
/** The tag's icon (`Icon` names). */
export const EVENT_ICON: Record<LiveEventKind | 'watched' | 'watching', string> = {
  final2: 'crown', knockout: 'skull', triple: 'star', fight: 'sword', watched: 'eye', watching: 'eye',
};

/** The phase as a tag word: "Shop" / "Fight". */
export const phaseWord = (r: Pick<LiveGameRow, 'phase'>): string => (r.phase === 'combat' ? 'Fight' : 'Shop');

/** "R4 · Fight" / "R6 · Shop" / "Hero Select" / "Ended" (the compact step). */
export function shortStep(r: Pick<LiveGameRow, 'round' | 'phase'>): string {
  if (r.phase === 'hero') return 'Hero Select';
  if (r.phase === 'end') return 'Ended';
  return `R${r.round} · ${phaseWord(r)}`;
}

/** Health now (null when the listing does not say). */
export const healthOf = (r: LiveGameRow): number | null => liveGameStatusOf(r).health;
export const armorOf = (r: LiveGameRow): number | null => liveGameStatusOf(r).armor;
export const tierOf = (r: LiveGameRow): number | null => liveGameStatusOf(r).tier;

/** The featured banner's event tag: Final 2, else Fight, else none. */
export function featuredTag(r: LiveGameRow): 'final2' | 'fight' | null {
  if (isFinalTwo(r)) return 'final2';
  if (r.phase === 'combat') return 'fight';
  return null;
}

/** The place, as a number ("1st"), only where it matters: a game in its Final 2. Null otherwise. */
export function final2Place(r: LiveGameRow): string | null {
  const p = statusOfRow(r)?.place;
  return p && isFinalTwo(r) ? ORD(p.rank) : null;
}

/** The foe of a fight, when the listing names one. */
export const foeOf = (r: LiveGameRow): string | null => (r.phase === 'combat' ? statusOfRow(r)?.foe ?? null : null);
export const foeHeroOf = (r: LiveGameRow): string | null => (r.phase === 'combat' ? statusOfRow(r)?.foeHero ?? null : null);

/** A moment for a screen reader: "Final 2, Quillfeather" (the eye reads the tag and the name). */
export const momentLabel = (kind: LiveEventKind | HotKind, name: string): string => `${EVENT_LABEL[kind]}, ${name}`;
