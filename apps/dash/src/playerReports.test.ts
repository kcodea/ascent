import { describe, expect, it } from 'vitest';
import { PLAYER_REASON_LABEL, logLine, openCount, playerReportCountLabel, playerReportNames, reviewPlayerAction } from './modLogic';
import { actionCall } from './server/moderation';
import type { LogEntry } from './modTypes';

/**
 * PLAYER REPORTS ON THE MODERATION TAB (R-PLAYER-REPORT-01). The pure parts: the count on the tab, the labels, which
 * names a card shows, the action body the page sends and the one RPC the server maps it to.
 */
const ID = '11111111-2222-3333-4444-555555555555';

describe('player reports: the page logic', () => {
  it('the tab count adds open player reports, and still works before the SQL is applied', () => {
    expect(openCount({ reports: 2, names: 1, players: 4 })).toBe(7);
    expect(openCount({ reports: 2, names: 1 })).toBe(3);
    expect(openCount(null)).toBe(0);
  });

  it('labels the four reasons as the game does', () => {
    expect(PLAYER_REASON_LABEL).toEqual({ name: 'Offensive name', behaviour: 'Abusive behaviour', cheating: 'Cheating', other: 'Something else' });
  });

  it('says how many players reported them', () => {
    expect(playerReportCountLabel({ reportedBy: 1, reportedOpen: 1 })).toBe('First report');
    expect(playerReportCountLabel({ reportedBy: 3, reportedOpen: 2 })).toBe('Reported by 3 players (2 open)');
    expect(playerReportCountLabel({ reportedBy: 3, reportedOpen: 1 })).toBe('Reported by 3 players');
  });

  it('shows the name seen and the name when reported only where they differ from the name now', () => {
    const now = { id: ID, name: 'Player', tag: '2222' };
    expect(playerReportNames({ seenName: 'RudeName', profileName: 'RudeName#2222', reported: now })).toEqual(['Seen as: RudeName', 'Name when reported: RudeName#2222']);
    expect(playerReportNames({ seenName: 'Player', profileName: 'Player#2222', reported: now })).toEqual([]);
    expect(playerReportNames({ seenName: null, profileName: null, reported: now })).toEqual([]);
    expect(playerReportNames({ seenName: 'Bo', profileName: 'Bo#1', reported: null })).toEqual(['Seen as: Bo', 'Name when reported: Bo#1']);
  });

  it('the review body, and its line in the log', () => {
    expect(reviewPlayerAction(ID, '  fine  ')).toEqual({ action: 'review-player', reportId: ID, note: 'fine' });
    expect(reviewPlayerAction(ID)).toEqual({ action: 'review-player', reportId: ID });
    expect(logLine({ action: 'review_player_report' } as LogEntry)).toBe('Marked a player report reviewed');
  });
});

describe('player reports: the server allow-list', () => {
  it('review-player maps to the one RPC, with a checked id and note', () => {
    expect(actionCall({ action: 'review-player', reportId: ID, note: 'ok' })).toEqual({ fn: 'moderation_review_player_report', args: { p_report: ID, p_note: 'ok' } });
    expect(actionCall({ action: 'review-player', reportId: 'nope' })).toEqual({ error: 'bad reportId' });
    expect(actionCall({ action: 'review-player', reportId: ID, note: 'x'.repeat(501) })).toEqual({ error: 'bad note' });
  });
});

describe('player reports: the local fixture behaves like the SQL', () => {
  it('lists them, and a review moves the count, the open tally and the log', async () => {
    const { fixtureAction, fixtureQueue, resetModFixture } = await import('./modFixture');
    resetModFixture();
    const q0 = fixtureQueue({});
    expect(q0.counts.players).toBe(3);
    const first = q0.players![0]!;
    expect(first).toMatchObject({ reason: 'name', reportedBy: 2, reportedOpen: 2 });
    expect(fixtureAction(reviewPlayerAction(first.id, 'reset the name'))[0]).toBe(200);
    const q1 = fixtureQueue({});
    expect(q1.counts.players).toBe(2);
    expect(q1.players!.find((p) => p.reported?.id === first.reported?.id)!.reportedOpen).toBe(1);
    expect(fixtureQueue({ reports: 'reviewed' }).players!.map((p) => p.id)).toEqual([first.id]);
    expect(q1.log[0]).toMatchObject({ action: 'review_player_report', kind: 'account', targetId: first.reported!.id, note: 'reset the name' });
    expect(fixtureAction(reviewPlayerAction(ID))[0]).toBe(409);
    resetModFixture();
  });
});
