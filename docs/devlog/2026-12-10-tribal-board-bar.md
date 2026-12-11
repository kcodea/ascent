# 2026-12-10: the tribal board bar for balance stats

Owner asked how the balance stats recognise a Demon or Dragon board. Answer: the run's saved `dominantTribe` was the
biggest tribe on the final board with no minimum, ties broken by board position, and all-types minions counted for
nothing. Owner approved moving it to the build tag bar.

- `tribalBoardTribe` in `packages/ui/src/runHistory.ts` (R-STATS-TRIBE-01). First built on the build tag bar (3 minions and
  55%); the owner then ruled "majority of board by tribe" with a split counting as a menagerie. So: a tribe needs more
  than half of the board; all-types minions count toward any tribe with a real member there; a board with no majority
  is saved as `menagerie`; an empty board is null.
- Builder calls, not confirmed: a mostly neutral board is also a menagerie; there is no 3 minion minimum, so a 2 of 3
  board is tribal.
- The dashboard keeps rows that are not in the tribe roster, so `menagerie` shows as its own row with no icon. The
  Career's parser drops any label that is not a tribe, so menagerie games show no tribe there.
- The dashboard's Tribes view and the Career group by the saved value, so nothing else changed. 
- **Old rows are not relabelled.** The label is stamped by the client when a run ends, and the database has no card data
  to recompute it. The Tribes view mixes both labels until old games age out of the window; filter by patch to compare
  like with like.
- The other tribe table ("tribes in run", the lobby's tribe roll) is unchanged.
