import { useMemo } from 'react';
import type { BoardMinion } from '@game/core';
import type { RunCosmeticSnapshot } from '@game/progression';
import { Card, type CardView } from './Card';
import { storedCardView } from './storedBoardView';
import { MinionSkins, minionSkinMap } from './skins/skins';
import { artFor } from './art';
import { useArtHeld } from './useArtHeld';
import { formatStat, statFit } from './formatStat';

const BOARD_SLOTS = 7;

/**
 * A STORED board as 7 fixed slots holding the real `Card` (the Career match banner's final team, and the Match
 * details scoreboard's board: one renderer for every stored board). `skins` is whatever the CALLER decided this
 * board may wear (the owner's own recorded skins, or an opponent's through the "Show opponent skins" toggle);
 * null = default art. Needs a `container-type: inline-size` ancestor: the tile width is measured against it.
 *
 * `compact` pins the cards to the compact arched tile whatever the global card-text setting says (Match details,
 * 2026-09-28: a full-text card's drawer hangs below its tile, and inside a scrolling panel that unreserved overflow
 * is what made the panel scroll and jitter). The views are memoised per board, so a parent re-render never hands
 * the memoised `Card` a fresh object.
 */
export function StoredTeam({ minions, skins, label = 'Final team', compact, views: given, noReveal }: {
  minions: readonly BoardMinion[]; skins: RunCosmeticSnapshot | null; label?: string; compact?: boolean;
  /** No hover reveal on these cards (Card's `noReveal`). */
  noReveal?: boolean;
  /** Ready-made views to show instead (Versus match stats: the fight's live snapshot views, inspectable with their
   *  buffs). Memoise them; `minions` is ignored when given. */
  views?: readonly CardView[];
}) {
  const built = useMemo(() => minions.slice(0, BOARD_SLOTS).map(storedCardView), [minions]);
  const all = useMemo(() => (given ? given.slice(0, BOARD_SLOTS) : built), [given, built]);
  // The board appears whole: its cards mount once every picture on it is here (useArtHeld.ts).
  const held = useArtHeld(boardArtUrls(all, skins));
  const views = held ? [] : all;
  const fit = useMemo(() => boardStatFit(all), [all]);
  return (
    <MinionSkins snapshot={skins}>
      <div className="cv2-team" aria-label={label} data-fit={fit}>
        {Array.from({ length: BOARD_SLOTS }, (_, i) => {
          const v = views[i];
          return v
            ? <div className="cv2-tile" key={i}><Card card={v} suppressPop forceCompact={compact} noReveal={noReveal} onBoard /></div>
            : <div className="cv2-tile empty" key={i} aria-hidden="true" />;
        })}
      </div>
    </MinionSkins>
  );
}

/** The pictures a stored board shows, in the skins it wears. */
export function boardArtUrls(views: readonly Pick<CardView, 'cardId'>[], skins: RunCosmeticSnapshot | null): string[] {
  const worn = minionSkinMap(skins);
  return views.flatMap((v) => { const u = v.cardId ? worn.get(v.cardId) ?? artFor(v.cardId) : undefined; return u ? [u] : []; });
}

/**
 * ONE number size per board (owner 2026-10-21: "make those uniform size. the discrepancy looks sloppy"). A badge's
 * own shrink-to-fit bucket (`statFit`) steps a 4+ glyph number down, so a board holding 1160 next to 14 printed two
 * number sizes side by side. A stored board is static, so it takes the bucket of its LONGEST printed number and every
 * badge on it uses that one size (`.cv2-team[data-fit]` in styles.css). Undefined = every number fits at full size.
 */
export function boardStatFit(views: readonly Pick<CardView, 'attack' | 'health'>[]): ReturnType<typeof statFit> {
  let longest = '';
  for (const v of views) {
    for (const n of [v.attack, v.health]) {
      const t = formatStat(n);
      if (t.length > longest.length) longest = t;
    }
  }
  return statFit(longest);
}
