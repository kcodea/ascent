// @vitest-environment jsdom
/**
 * THE HALL OF CHAMPIONS, HIDDEN (owner 2026-10-16: "can you hide the hall of champions for now?"). With the shipped
 * `HALL_VISIBLE = false` (hallFlag.ts): no Hall section in the menus, and every way of asking for the Hall lands on
 * the player Leaderboard instead. The screen itself is untouched (ladderPages.test still renders it directly).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./remoteBoards', async (importOriginal) => ({ ...(await importOriginal<typeof import('./remoteBoards')>()), remoteEnabled: () => false }));

import { HALL_VISIBLE } from './hallFlag';
import { useGame } from './store';

const CLOSED = { showRankings: false, showLeaderboard: false, showRecentGames: false, showCareer: false, careerOf: null } as const;
afterEach(() => { useGame.setState(CLOSED); });

describe('the Hall of Champions is hidden', () => {
  it('ships hidden', () => { expect(HALL_VISIBLE).toBe(false); });

  it('has no section in the menus', () => {
    const nav = readFileSync(join(__dirname, 'partyHome/shell/PhTopNav.tsx'), 'utf8');
    expect(nav).toContain('Leaderboard');
    expect(nav).not.toContain('Hall of Champions');
  });

  it('a request for the Hall (goTo or openLeaderboard) opens the Leaderboard instead', () => {
    useGame.setState(CLOSED);
    useGame.getState().goTo('hall');
    expect(useGame.getState().showLeaderboard).toBe(false);
    expect(useGame.getState().showRankings).toBe(true);
    useGame.setState(CLOSED);
    useGame.getState().openLeaderboard();
    expect(useGame.getState().showLeaderboard).toBe(false);
    expect(useGame.getState().showRankings).toBe(true);
  });
});
