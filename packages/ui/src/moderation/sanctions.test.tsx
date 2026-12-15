// @vitest-environment jsdom
/**
 * MUTE AND SUSPEND, the player's side (R-MOD-SANCTION-01, owner 2026-12-15: "build the ban and mute tools"; told
 * "That it happened, until when, and how to appeal").
 * Pins:
 *  - the pure rules: a token's mute, the server's suspension answer, the date, and the sentences (the date, the
 *    support address, never a reason);
 *  - the store: a token sets and clears the mute; a mute that ran out is no longer said;
 *  - the notice: shown once on the main menu, never over a game, gone after Close;
 *  - a suspended sign-in is worded, the lobby chat and messages say muted, and the sign-in code asks the server why
 *    an account was signed out;
 *  - the UI rules (no rendered `title`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mount, type Mounted } from '../renderedText.mount';

vi.mock('../remoteBoards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../remoteBoards')>()),
  remoteEnabled: () => false,
  claimHandle: async () => null,
}));

import { useGame } from '../store';
import { friendlyAuthError } from '../remoteBoards';
import { SUPPORT_EMAIL } from '../support';
import { LOBBY_CHAT_ERROR_TEXT } from '../lobbyChat/lobbyChatStore';
import { DM_ERROR_TEXT } from '../friends/dm/dmStore';
import { guideErrorMessage, isKnownRefusal } from '../guides/guideMessages';
import {
  SUSPENDED_SIGN_IN_TEXT, dismissSuspendedNotice, mutedNotice, mutedText, mutedUntilOf, sanctionDate, setMutedFromToken, setSuspendedNotice,
  suspendedText, suspensionOf, useSanctions,
} from './sanctions';
import { SuspendedNotice } from './SuspendedNotice';

const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);
let ui: Mounted | null = null;
const prev = { showTitle: useGame.getState().showTitle, replaying: useGame.getState().replaying };
const text = (): string => document.body.textContent ?? '';

beforeEach(() => { useSanctions.setState({ mutedUntil: null, suspended: null }); });
afterEach(() => {
  ui?.unmount();
  ui = null;
  useSanctions.setState({ mutedUntil: null, suspended: null });
  useGame.setState(prev);
  vi.useRealTimers();
});

describe('the rules', () => {
  it('a token is muted only while muted_until is in the future', () => {
    expect(mutedUntilOf({ muted_until: '2026-12-22T12:00:00Z' }, NOW)).toBe('2026-12-22T12:00:00Z');
    expect(mutedUntilOf({ muted_until: '2026-12-15T11:00:00Z' }, NOW)).toBeNull();
    expect(mutedUntilOf({ muted_until: 'x' }, NOW)).toBeNull();
    expect(mutedUntilOf({}, NOW)).toBeNull();
    expect(mutedUntilOf(null, NOW)).toBeNull();
  });

  it('the suspension answer is read strictly', () => {
    expect(suspensionOf({ suspended: true, permanent: false, until: '2026-12-22T12:00:00Z' })).toEqual({ permanent: false, until: '2026-12-22T12:00:00Z' });
    expect(suspensionOf({ suspended: true, permanent: true, until: null })).toEqual({ permanent: true, until: null });
    expect(suspensionOf({ suspended: false })).toBeNull();
    expect(suspensionOf(null)).toBeNull();
    expect(suspensionOf('suspended')).toBeNull();
  });

  it('the sentences give the date and the support address, and a permanent one gives no date', () => {
    expect(sanctionDate('2026-12-22T12:00:00Z')).toBe('22 December 2026');
    expect(sanctionDate('2999-01-01T00:00:00Z')).toBeNull();
    expect(mutedText('2026-12-22T12:00:00Z')).toBe(`You are muted until 22 December 2026. Questions: ${SUPPORT_EMAIL}`);
    expect(mutedText('2999-01-01T00:00:00Z')).toBe(`You are muted. Questions: ${SUPPORT_EMAIL}`);
    expect(suspendedText({ permanent: false, until: '2026-12-22T12:00:00Z' })).toBe(`This account is suspended until 22 December 2026. You are playing as a guest. Questions: ${SUPPORT_EMAIL}`);
    expect(suspendedText({ permanent: true, until: null })).toBe(`This account is suspended. You are playing as a guest. Questions: ${SUPPORT_EMAIL}`);
  });
});

describe('the store', () => {
  it('a token sets and clears the mute, and a mute that ran out is no longer said', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    setMutedFromToken({ muted_until: '2026-12-15T13:00:00Z' });
    expect(mutedNotice()).toContain('You are muted until 15 December 2026.');
    vi.setSystemTime(NOW + 2 * 3_600_000);
    expect(mutedNotice()).toBeNull();
    setMutedFromToken({ provider: 'email' });
    expect(useSanctions.getState().mutedUntil).toBeNull();
  });

  it('a not-suspended answer never clears a notice already shown', () => {
    setSuspendedNotice({ permanent: true, until: null });
    setSuspendedNotice(null);
    expect(useSanctions.getState().suspended).toEqual({ permanent: true, until: null });
  });
});

describe('the suspended notice', () => {
  it('shows on the main menu, never over a game, and is gone after Close', () => {
    useGame.setState({ showTitle: false, replaying: false });
    act(() => { setSuspendedNotice({ permanent: false, until: '2026-12-22T12:00:00Z' }); });
    ui = mount(<SuspendedNotice />);
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    act(() => { useGame.setState({ showTitle: true }); });
    expect(text()).toContain('This account is suspended until 22 December 2026.');
    expect(text()).toContain(SUPPORT_EMAIL);
    expect(document.body.querySelector('[title]')).toBeNull();
    act(() => { Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Close')!.click(); });
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(useSanctions.getState().suspended).toBeNull();
  });

  it('shows nothing for an account in good standing', () => {
    useGame.setState({ showTitle: true, replaying: false });
    ui = mount(<SuspendedNotice />);
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    dismissSuspendedNotice();
  });
});

describe('everywhere a sanction is said', () => {
  it('a suspended sign-in, a muted chat message, a muted direct message and a muted publish each have a sentence', () => {
    expect(friendlyAuthError('User is banned')).toBe(SUSPENDED_SIGN_IN_TEXT);
    expect(SUSPENDED_SIGN_IN_TEXT).toContain(SUPPORT_EMAIL);
    expect(LOBBY_CHAT_ERROR_TEXT.muted).toBe('You are muted.');
    expect(DM_ERROR_TEXT.muted).toBe('Not sent. You are muted.');
    expect(guideErrorMessage('muted', undefined, { action: 'publish' })).toContain('You are muted');
    expect(isKnownRefusal('publish', 'muted')).toBe(true);
  });

  it('the sign-in code asks the server why an account was signed out, and the notice is mounted once', () => {
    const rb = here('../remoteBoards.ts');
    expect(rb).toContain("c.rpc('suspension_notice', { p_token: token })");
    expect(rb).toContain('if (hadAccount) void checkSuspension(c, hadAccount);');
    expect(rb).toContain('if (!session && lastAccountToken && !signingOut) void checkSuspension(c, lastAccountToken);');
    expect(rb).toContain("if (/banned/i.test(res.error.message ?? '')) return { ok: false, error: SUSPENDED_SIGN_IN_TEXT };");
    expect(here('../Game.tsx').match(/<SuspendedNotice \/>/g)?.length).toBe(1);
    expect(here('../lobbyChat/LobbyChatPanel.tsx')).toContain('mutedText ?? LOBBY_CHAT_GUEST_TEXT');
  });
});
