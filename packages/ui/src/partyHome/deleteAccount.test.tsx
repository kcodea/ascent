// @vitest-environment jsdom
/**
 * DELETE MY ACCOUNT IN SETTINGS (R-ACCOUNT-DELETE-01, owner 2026-12-13: "Use recommendations").
 * Pins:
 *  - the pure rules: what must be typed (the name, or DELETE with no name), how forgiving the match is, the days left,
 *    and how a server answer is read (a refusal or junk is `unavailable`, never `none`);
 *  - the row is ABSENT when the server side is missing or unreachable, and for a session with no account;
 *  - the confirm button stays disabled until the phrase is typed; confirming asks the server and the row then shows
 *    the pending state with "Keep my account"; keeping it cancels and the row goes back;
 *  - a request that fails keeps the window open and says so;
 *  - the Account tab mounts the row; UI rules: no rendered `title`, no bare cursor.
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
import {
  DELETE_CONFIRM_WORD, confirmMatches, confirmPhrase, daysLeft, parseDeletionState, type AccountDeletionApi, type AccountDeletionState,
} from '../accountDeletion';
import { DeleteAccountRow, pendingNote } from './DeleteAccount';

const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
const DUE = '2026-12-27T12:00:00.000Z';
let ui: Mounted | null = null;
const prev = { playerName: useGame.getState().playerName, account: useGame.getState().account };

/** An in-memory server. `fail` makes `request` answer unavailable. */
function fakeApi(start: AccountDeletionState, fail = false): AccountDeletionApi & { calls: string[] } {
  let cur = start;
  const calls: string[] = [];
  return {
    calls,
    status: async () => { calls.push('status'); return cur; },
    request: async () => { calls.push('request'); if (fail) return { status: 'unavailable' }; cur = { status: 'pending', purgeAfter: DUE }; return cur; },
    cancel: async () => { calls.push('cancel'); cur = { status: 'none' }; return cur; },
  };
}
const flush = async (): Promise<void> => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const text = (): string => document.body.textContent ?? '';
const button = (label: string): HTMLButtonElement | undefined =>
  Array.from(document.body.querySelectorAll<HTMLButtonElement>('button')).find((b) => (b.textContent ?? '').trim() === label);
const type = (v: string): void => {
  const el = document.body.querySelector<HTMLInputElement>('.phk-fieldinput')!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => { setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
};
const click = (label: string): void => { act(() => { button(label)!.click(); }); };

beforeEach(() => {
  act(() => { useGame.setState({ playerName: 'IronFox87', account: { userId: 'u1', email: 'a@example.test', anonymous: false, discriminator: '4821' } }); });
});
afterEach(() => { ui?.unmount(); ui = null; act(() => { useGame.setState(prev); }); });

describe('the rules', () => {
  it('the phrase is the name, or DELETE with no name; case and outer spaces are forgiven', () => {
    expect(confirmPhrase('IronFox87')).toBe('IronFox87');
    expect(confirmPhrase('  ')).toBe(DELETE_CONFIRM_WORD);
    expect(confirmMatches(' ironfox87 ', 'IronFox87')).toBe(true);
    expect(confirmMatches('IronFox8', 'IronFox87')).toBe(false);
    expect(confirmMatches('delete', '')).toBe(true);
    expect(confirmMatches('', '')).toBe(false);
  });

  it('days left never goes below zero, and the note says the date', () => {
    const now = Date.parse('2026-12-13T12:00:00.000Z');
    expect(daysLeft(DUE, now)).toBe(14);
    expect(daysLeft(DUE, Date.parse('2026-12-27T00:00:00.000Z'))).toBe(1);
    expect(daysLeft(DUE, Date.parse('2027-01-05T00:00:00.000Z'))).toBe(0);
    expect(pendingNote(DUE, now)).toMatch(/in 14 days/);
    expect(pendingNote(DUE, now)).toMatch(/2026/);
  });

  it('a refusal or junk from the server is unavailable, never "nothing pending"', () => {
    expect(parseDeletionState({ status: 'none' })).toEqual({ status: 'none' });
    expect(parseDeletionState({ status: 'pending', purgeAfter: DUE })).toEqual({ status: 'pending', purgeAfter: DUE });
    expect(parseDeletionState({ status: 'refused' })).toEqual({ status: 'unavailable' });
    expect(parseDeletionState({ status: 'pending', purgeAfter: 'soon' })).toEqual({ status: 'unavailable' });
    expect(parseDeletionState(null)).toEqual({ status: 'unavailable' });
  });
});

describe('the Settings row', () => {
  it('is absent when the server side is missing or unreachable, and with no account', async () => {
    for (const s of [{ status: 'absent' }, { status: 'unavailable' }] as AccountDeletionState[]) {
      ui = mount(<DeleteAccountRow api={fakeApi(s)} />);
      await flush();
      expect(text()).not.toMatch(/Delete/);
      ui.unmount(); ui = null;
    }
    act(() => { useGame.setState({ account: { userId: null, email: null, anonymous: true, discriminator: null } }); });
    const api = fakeApi({ status: 'none' });
    ui = mount(<DeleteAccountRow api={api} />);
    await flush();
    expect(text()).not.toMatch(/Delete/);
    expect(api.calls).toEqual([]);
  });

  it('asks only after the phrase is typed, then shows the pending state; Keep my account cancels', async () => {
    const api = fakeApi({ status: 'none' });
    ui = mount(<DeleteAccountRow api={api} />);
    await flush();
    click('Delete');
    expect(text()).toMatch(/Type IronFox87 to confirm/);
    expect(button('Delete my account')!.disabled).toBe(true);
    click('Delete my account');
    expect(api.calls).toEqual(['status']);

    type('ironfox87');
    expect(button('Delete my account')!.disabled).toBe(false);
    click('Delete my account');
    await flush();
    expect(api.calls).toEqual(['status', 'request']);
    expect(text()).toMatch(/Account deletion pending/);
    expect(text()).not.toMatch(/Type IronFox87/);

    click('Keep my account');
    await flush();
    expect(api.calls).toEqual(['status', 'request', 'cancel']);
    expect(text()).not.toMatch(/pending/);
    expect(button('Delete')).toBeTruthy();
  });

  it('a pending deletion is shown on arrival, for a guest too', async () => {
    act(() => { useGame.setState({ account: { userId: 'g1', email: null, anonymous: true, discriminator: null } }); });
    ui = mount(<DeleteAccountRow api={fakeApi({ status: 'pending', purgeAfter: DUE })} />);
    await flush();
    expect(text()).toMatch(/Account deletion pending/);
    expect(button('Keep my account')).toBeTruthy();
  });

  it('a request that fails keeps the window open and says so', async () => {
    ui = mount(<DeleteAccountRow api={fakeApi({ status: 'none' }, true)} />);
    await flush();
    click('Delete');
    type('IronFox87');
    click('Delete my account');
    await flush();
    expect(text()).toMatch(/did not go through/);
    expect(text()).toMatch(/Type IronFox87 to confirm/);
    expect(text()).not.toMatch(/pending/);
  });
});

describe('wiring and UI rules', () => {
  it('the Account tab mounts the row', () => {
    expect(here('./pages/PhSettings.tsx')).toMatch(/<DeleteAccountRow \/>/);
  });
  it('no native tooltip (no rendered title attribute) and no bare cursor', async () => {
    ui = mount(<DeleteAccountRow api={fakeApi({ status: 'none' })} />);
    await flush();
    click('Delete');
    expect(document.body.querySelector('[title]')).toBeNull();
    expect(here('./DeleteAccount.tsx')).not.toMatch(/cursor:\s*pointer/);
  });
});
