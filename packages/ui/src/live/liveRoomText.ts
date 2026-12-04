/**
 * THE LIVE ROOM's words (player-facing: short plain sentences, no em dash). Pure; read by the Live Games page, the watch
 * screen's rail and its pop-ups, so every surface says a game the same way.
 */
import { ORD, stepText } from '../friends/gameStatus';
import type { LiveGameRow } from './liveRemote';
import { isFinalTwo, statusOfRow, type HotKind, type LiveEvent, type LiveEventKind } from './liveRoom';
import { liveGameStatusOf, liveModeLabel } from './liveTargets';

/** The tag's label for a moment. */
export const EVENT_LABEL: Record<LiveEventKind | 'watched' | 'watching', string> = {
  final2: 'Final 2', knockout: 'Knockout', triple: 'Triple', fight: 'Fight', watched: 'Most watched', watching: 'Watching',
};
/** The tag's icon (`Icon` names). */
export const EVENT_ICON: Record<LiveEventKind | 'watched' | 'watching', string> = {
  final2: 'crown', knockout: 'skull', triple: 'star', fight: 'sword', watched: 'eye', watching: 'eye',
};

/** "3rd of 5", or null with no place. */
export function placeLine(r: LiveGameRow): string | null {
  const p = statusOfRow(r)?.place;
  return p ? `${ORD(p.rank)} of ${p.left}` : null;
}

/** "R4 · Fighting" / "R6 · Shopping" / "Hero Select" (the compact step). */
export function shortStep(r: Pick<LiveGameRow, 'round' | 'phase'>): string {
  if (r.phase === 'hero') return 'Hero Select';
  if (r.phase === 'end') return 'Finished';
  return `R${r.round} · ${r.phase === 'combat' ? 'Fighting' : 'Shopping'}`;
}

/** Health now (null when the listing does not say). */
export const healthOf = (r: LiveGameRow): number | null => liveGameStatusOf(r).health;
export const armorOf = (r: LiveGameRow): number | null => liveGameStatusOf(r).armor;
export const tierOf = (r: LiveGameRow): number | null => liveGameStatusOf(r).tier;

/** The featured banner's line under the names. */
export function featuredLine(r: LiveGameRow): string {
  const s = liveGameStatusOf(r);
  if (isFinalTwo(r)) return `Round ${r.round} · one fight from 1st place`;
  const place = placeLine(r);
  return [stepText(s), place].filter(Boolean).join(' · ');
}

/** The featured banner's kicker after "Featured". */
export function featuredKicker(r: LiveGameRow): string {
  if (isFinalTwo(r)) return 'Featured · Final two';
  if (r.phase === 'combat') return 'Featured · Fighting now';
  return `Featured · ${liveModeLabel(r) ?? 'Ranked'}`;
}

/** The foe of a fight, when the listing names one. */
export const foeOf = (r: LiveGameRow): string | null => (r.phase === 'combat' ? statusOfRow(r)?.foe ?? null : null);
export const foeHeroOf = (r: LiveGameRow): string | null => (r.phase === 'combat' ? statusOfRow(r)?.foeHero ?? null : null);

const hp = (r: LiveGameRow): string => {
  const h = healthOf(r);
  return h == null ? '' : `${h} Health`;
};

/** A Hot right now card's one line. */
export function hotLine(kind: HotKind, r: LiveGameRow, e: LiveEvent | null): string {
  const place = placeLine(r);
  const health = hp(r);
  switch (kind) {
    case 'knockout': return `A player was knocked out. ${e?.left ?? statusOfRow(r)?.place?.left ?? ''} left${health ? `, ${health}` : ''}.`;
    case 'triple': return `Made a triple. Round ${r.round}${place ? `, ${place}` : ''}.`;
    case 'final2': return `Final two. Round ${r.round}${health ? `, ${health}` : ''}.`;
    case 'watched': {
      const t = tierOf(r);
      return `Round ${r.round}${place ? `, ${place}` : ''}.${t ? ` Tier ${t}.` : ''}${health ? ` ${health}.` : ''}`;
    }
    case 'fight': {
      const foe = foeOf(r) ?? e?.foe;
      return `${foe ? `Fighting ${foe}` : 'Fighting now'}${place ? ` for ${place}` : ''}.${health ? ` ${health}.` : ''}`;
    }
  }
}

/** A pop-up's line: "Final 2 in Quillfeather's game". */
export function popupLine(kind: LiveEventKind, name: string): string {
  switch (kind) {
    case 'final2': return `Final 2 in ${name}'s game`;
    case 'knockout': return `Knockout in ${name}'s game`;
    case 'triple': return `${name} made a triple`;
    case 'fight': return `${name} is fighting`;
  }
}
