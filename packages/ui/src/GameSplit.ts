import type { ReactNode } from 'react';
import type { GameBand } from './GameCard';

/** One row of a list of finished games (Recent Games, the Career's Match History and Practice tabs). */
export interface GameListItem {
  key: string;
  place: number | null;
  /** The band, when the placement's own split does not fit (a Duos team placement). Absent = `bandOf(place)`. */
  band?: GameBand;
  /** The hero portrait in its recorded frame. */
  portrait: ReactNode;
  title: string;
  sub?: string;
  /** "Oct 16, 12:39 PM". */
  when?: string;
  /** The rating change the game settled (ranked only); nothing when null or 0. */
  delta?: number | null;
  /** The division the game was played at (0 = Bronze I ... 23 = Ascendant IV; R-GAME-RANK-01). Null / absent = an
   *  unranked game or one recorded before the rank was stored: the row shows no rank. */
  rank?: number | null;
  /** The whole row, for assistive tech. */
  label: string;
}
