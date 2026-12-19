/**
 * A one-shot request for the Leaderboard's board, so a door elsewhere (the Ranked tab's Aether Cup panel) can open the
 * Leaderboard straight onto the Cup. The Leaderboard takes it when it opens. Module state, so `store.ts` stays out.
 */
export type LeaderboardBoard = 'solo' | 'duos' | 'cup';
let pending: LeaderboardBoard | null = null;
export function requestLeaderboardBoard(b: LeaderboardBoard): void { pending = b; }
/** The pending request, cleared. */
export function takeLeaderboardBoard(): LeaderboardBoard | null { const b = pending; pending = null; return b; }
