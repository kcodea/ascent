import { memo, useRef } from 'react';
import type { HelpfulRefreshState } from '@game/sim';
import { minionQuestPlural } from './cardText';

type Shown = NonNullable<HelpfulRefreshState['shown']>;
const BONUS: Record<NonNullable<Shown['bonus']>, string> = { stats: 'Bigger minions', ward: 'Ward for all', rise: 'Rise for all', gilded: 'A Gilded minion', cheap: '1 Gold off' };

/** What a helpful Refresh did, in a few words (Season 1 rune Smart Refreshes). */
export function helpfulRefreshText(s: Shown): string {
  switch (s.kind) {
    case 'triple': return 'A triple for you';
    case 'mirror': return 'Copies of your board';
    case 'kin': return s.tribe ? `All ${minionQuestPlural(s.tribe)}` : 'All one type';
    case 'shelf': return 'All from the next Tier';
    case 'shout': return 'All Shout minions';
    case 'blessed': return s.bonus ? BONUS[s.bonus] : 'A bonus';
  }
}

/**
 * The words over the Shop when a helpful Refresh lands: a one-shot that fades in, holds and goes (opacity and transform only).
 * `shown.n` keys it, so the same words play again, and the count it mounted with never plays (a restored run, a screen change).
 */
export const HelpfulRefreshLabel = memo(function HelpfulRefreshLabel({ state }: { state: HelpfulRefreshState | undefined }) {
  const seen = useRef(state?.shown?.n ?? 0);
  const s = state?.shown;
  if (!s || s.n <= seen.current || state!.misses > 0) return null;
  return <div key={s.n} className="helpfulrefresh" role="status">{helpfulRefreshText(s)}</div>;
});
