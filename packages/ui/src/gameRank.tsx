/** THE RANK TAG (R-GAME-RANK-01): the presentation half of `gameRankData.ts` (where the rank comes from lives there). */
import { rankLabel } from './rank/types';
import { RankCrest } from './rank/RankBar';

/** The rank tag: the medal crest (no plate; the numeral is in the text) and the division's name
 *  ("Platinum III"). */
export function GameRank({ divisionIndex }: { divisionIndex: number }): JSX.Element {
  const full = rankLabel(divisionIndex);
  return (
    <span className="gamerank" aria-label={`Played at ${full}`}>
      <RankCrest divisionIndex={divisionIndex} size="mini" />
      <span className="gamerank-l" aria-hidden="true">{full}</span>
    </span>
  );
}
