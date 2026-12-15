import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ACTION_ERROR, SANCTION_LENGTHS, liftAction, logLine, sanctionAction, sanctionConfirmText, sanctionDaysOf, sanctionLabel } from './modLogic';
import { fixtureAction, fixtureQueue, fixtureSearch, resetModFixture } from './modFixture';
import { actionCall } from './server/moderation';
import type { LogEntry } from './modTypes';

/**
 * MUTE AND SUSPEND ON THE MODERATION TAB (R-MOD-SANCTION-01, owner 2026-12-15: "build the ban and mute tools";
 * lengths "1 day, 7 days, 30 days, permanent"). The pure parts: the four lengths, the label and confirm wording, the
 * action bodies and the one RPC each maps to (an allow-list: two kinds, four lengths), the log sentences, and the
 * demo data behaving like the SQL. The SQL itself is pinned by server/sanctions.db.test.ts.
 */
const ID = '11111111-2222-3333-4444-555555555555';
const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);

describe('mute and suspend: the page logic', () => {
  it('offers exactly 1 day, 7 days, 30 days and permanent', () => {
    expect(SANCTION_LENGTHS.map((l) => [l.label, l.days])).toEqual([['1 day', 1], ['7 days', 7], ['30 days', 30], ['Permanent', null]]);
    expect(sanctionDaysOf('7')).toBe(7);
    expect(sanctionDaysOf('permanent')).toBeNull();
    expect(sanctionDaysOf('365')).toBe(1); // an unknown value is the shortest, never permanent
    expect(sanctionDaysOf(undefined)).toBe(1);
  });

  it('says what is in force, with the date or permanently', () => {
    expect(sanctionLabel('mute', { permanent: false, until: '2026-12-22T12:00:00Z' })).toBe('Muted until 22 Dec 2026');
    expect(sanctionLabel('suspend', { permanent: true, until: null })).toBe('Suspended permanently');
    expect(sanctionLabel('mute', null)).toBeNull();
    expect(sanctionLabel('suspend', undefined)).toBeNull();
  });

  it('the confirm step says what the player loses and that they are told', () => {
    expect(sanctionConfirmText('mute', 'Ann')).toMatch(/^Mute "Ann"\? They can still play\./);
    expect(sanctionConfirmText('mute', 'Ann')).toContain('lobby chat or direct messages, or publish guides');
    expect(sanctionConfirmText('suspend', null)).toMatch(/^Suspend this player\? The account cannot sign in/);
    expect(sanctionConfirmText('suspend', null)).toContain('Rank, items and history are kept');
  });

  it('builds the action bodies', () => {
    expect(sanctionAction('mute', ID, 7, '  spam  ')).toEqual({ action: 'sanction', kind: 'mute', userId: ID, days: 7, note: 'spam' });
    expect(sanctionAction('suspend', ID, null)).toEqual({ action: 'sanction', kind: 'suspend', userId: ID, days: null });
    expect(liftAction('mute', ID)).toEqual({ action: 'lift', kind: 'mute', userId: ID });
  });

  it('writes the log sentences', () => {
    const e = (action: LogEntry['action'], after: LogEntry['after'] = null): LogEntry => ({ id: 1, at: '', actor: 'a', action, kind: 'account', targetId: ID, before: null, after, note: null });
    expect(logLine(e('mute', { permanent: false, until: '2026-12-22T12:00:00Z' }))).toBe('Muted an account until 22 Dec 2026');
    expect(logLine(e('suspend', { permanent: true, until: null }))).toBe('Suspended an account permanently');
    expect(logLine(e('unmute'))).toBe('Lifted a mute');
    expect(logLine(e('unsuspend'))).toBe('Lifted a suspension');
    expect(ACTION_ERROR.bad_length).toBeTruthy();
  });
});

describe('mute and suspend: the server allow-list', () => {
  it('maps a sanction and a lift to their one RPC each', () => {
    expect(actionCall({ action: 'sanction', kind: 'mute', userId: ID, days: 7, note: 'spam' }))
      .toEqual({ fn: 'moderation_sanction', args: { p_user: ID, p_kind: 'mute', p_days: 7, p_note: 'spam' } });
    expect(actionCall({ action: 'sanction', kind: 'suspend', userId: ID, days: null }))
      .toEqual({ fn: 'moderation_sanction', args: { p_user: ID, p_kind: 'suspend', p_days: null, p_note: null } });
    expect(actionCall({ action: 'lift', kind: 'suspend', userId: ID })).toEqual({ fn: 'moderation_lift', args: { p_user: ID, p_kind: 'suspend', p_note: null } });
  });

  it('refuses any other kind, length or id', () => {
    expect(actionCall({ action: 'sanction', kind: 'ban', userId: ID, days: 7 })).toEqual({ error: 'bad kind' });
    expect(actionCall({ action: 'sanction', kind: 'mute', userId: 'nope', days: 7 })).toEqual({ error: 'bad userId' });
    for (const days of [0, 2, 365, -1, '7', undefined, 1.5]) expect(actionCall({ action: 'sanction', kind: 'mute', userId: ID, days }), String(days)).toEqual({ error: 'bad days' });
    expect(actionCall({ action: 'lift', kind: 'ban', userId: ID })).toEqual({ error: 'bad kind' });
    expect(actionCall({ action: 'lift', kind: 'mute', userId: 'nope' })).toEqual({ error: 'bad userId' });
  });
});

describe('mute and suspend: the demo data behaves like the SQL', () => {
  beforeEach(() => { resetModFixture(); });

  it('a sanction shows on every card for that player and in search, is logged, and can be lifted', () => {
    const target = fixtureQueue({}, NOW).players![0]!.reported!;
    expect(fixtureAction(sanctionAction('mute', target.id, 7, 'slurs'), 'mike@example.com', NOW)[0]).toBe(200);
    const q = fixtureQueue({}, NOW);
    const cards = q.players!.filter((p) => p.reported?.id === target.id);
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) expect(c.reported!.muted).toEqual({ permanent: false, until: '2026-12-22T12:00:00.000Z' });
    expect(q.log[0]).toMatchObject({ action: 'mute', targetId: target.id, note: 'slurs', actor: 'mike@example.com' });
    expect(fixtureSearch(target.id, NOW).accounts[0]!.muted).toEqual({ permanent: false, until: '2026-12-22T12:00:00.000Z' });

    expect(fixtureAction(sanctionAction('suspend', target.id, null), 'mike@example.com', NOW)[0]).toBe(200);
    expect(fixtureQueue({}, NOW).players!.find((p) => p.reported?.id === target.id)!.reported!.suspended).toEqual({ permanent: true, until: null });

    expect(fixtureAction(liftAction('mute', target.id), 'mike@example.com', NOW)[0]).toBe(200);
    const after = fixtureQueue({}, NOW);
    expect(after.players!.find((p) => p.reported?.id === target.id)!.reported!.muted).toBeNull();
    expect(after.players!.find((p) => p.reported?.id === target.id)!.reported!.suspended).toEqual({ permanent: true, until: null });
    expect(after.log[0]!.action).toBe('unmute');
  });

  it('lifting nothing, or acting on nobody, is refused', () => {
    const target = fixtureQueue({}, NOW).players![0]!.reported!;
    expect(fixtureAction(liftAction('mute', target.id), 'a', NOW)).toEqual([409, { error: 'not_found' }]);
    expect(fixtureAction(sanctionAction('mute', ID, 1), 'a', NOW)).toEqual([409, { error: 'not_found' }]);
  });
});

describe('mute and suspend: the page', () => {
  const page = readFileSync(fileURLToPath(new URL('./moderation.ts', import.meta.url)), 'utf8');
  it('every reported-player card and every account search result carries the controls', () => {
    expect(page).toContain('${sanctionRow(key, r.sender)}');
    expect(page).toContain('${sanctionRow(key, r.reported)}');
    expect(page).toContain("${account ? sanctionRow(key, account) : ''}");
  });
  it('a sanction is never applied in one click: it goes through the confirm step with a length', () => {
    expect(page).toContain("case 'confirm-sanction':");
    expect(page.match(/sanctionAction\(/g)?.length).toBe(1);
    expect(page).toMatch(/data-act="ask-sanction"/);
  });
});
