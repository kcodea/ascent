// @vitest-environment jsdom
/**
 * BLOCK ANY PLAYER (R-PLAYER-BLOCK-01, owner 2026-12-15: "build the block a stranger feature").
 * Pins:
 *  - the pure rules: who can be blocked (another player with an id, never yourself) and the chat lookup;
 *  - the window: it says what a block does and blocks only on the press; a failed block keeps the question and says
 *    so; a guest is told to sign in and nothing is sent; a player already blocked is offered Unblock;
 *  - the openers: nothing on yourself; the host shows the window for whoever was named;
 *  - the host feeds the lobby chat the blocked list, and a blocked sender is silenced there apart from Mute;
 *  - the "report sent" screen offers Block player and opens the window;
 *  - every entry point is wired, and the UI rules hold (no rendered `title`, no bare cursor).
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
import { useFriends } from '../friends/friendsStore';
import type { FriendsList } from '../friends/friendsRemote';
import { lobbyChatSilenced, setLobbyChatBlocked, setLobbyChatMuted, useLobbyChat } from '../lobbyChat/lobbyChatStore';
import { ReportPlayerDialog } from '../report/ReportPlayerDialog';
import { BLOCK_EXPLAIN, BLOCK_FAILED, BLOCK_GUEST, blockedLookup, canBlockPlayer, closeBlockPlayer, openBlockPlayer, useBlockPlayer, type BlockTarget } from './blockPlayer';
import { BlockPlayerDialog, BlockPlayerHost, BlockPlayerLink, PhBlockPlayer } from './BlockPlayerDialog';

const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
const BO: BlockTarget = { userId: 'u-bo', name: 'Bo', source: 'career' };
let ui: Mounted | null = null;
const prev = { account: useGame.getState().account, list: useFriends.getState().list };

const flush = async (): Promise<void> => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const text = (): string => document.body.textContent ?? '';
const button = (label: string): HTMLButtonElement | undefined =>
  Array.from(document.body.querySelectorAll<HTMLButtonElement>('button')).find((b) => (b.textContent ?? '').trim() === label);
const click = (label: string): void => { act(() => { button(label)!.click(); }); };
const listWith = (blocked: string[]): FriendsList =>
  ({ friends: [], incoming: [], outgoing: [], invites: [], blocked: blocked.map((userId) => ({ userId, name: userId })) }) as unknown as FriendsList;

beforeEach(() => {
  useGame.setState({ account: { ...prev.account, userId: 'u-me', anonymous: false } });
  useFriends.setState({ list: null });
  setLobbyChatBlocked({});
});
afterEach(() => {
  ui?.unmount();
  ui = null;
  closeBlockPlayer();
  useGame.setState({ account: prev.account });
  useFriends.setState({ list: prev.list });
  setLobbyChatBlocked({});
});

describe('the rules', () => {
  it('another player with an id can be blocked; never yourself, never nobody', () => {
    expect(canBlockPlayer('u-bo', 'u-me')).toBe(true);
    expect(canBlockPlayer('u-me', 'u-me')).toBe(false);
    expect(canBlockPlayer(null, 'u-me')).toBe(false);
    expect(canBlockPlayer('u-bo', null)).toBe(false);
  });

  it('the chat lookup is lower-cased ids', () => {
    expect(blockedLookup([{ userId: 'U-Bo' }, { userId: 'u-cy' }])).toEqual({ 'u-bo': true, 'u-cy': true });
    expect(blockedLookup(null)).toEqual({});
  });
});

describe('the window', () => {
  it('says what a block does and blocks only on the press', async () => {
    const block = vi.fn(async () => ({ status: 'blocked' }));
    ui = mount(<BlockPlayerDialog target={BO} guest={false} already={false} block={block} onClose={() => {}} />);
    expect(text()).toContain(BLOCK_EXPLAIN);
    expect(block).not.toHaveBeenCalled();
    click('Block');
    await flush();
    expect(block).toHaveBeenCalledWith('u-bo');
    expect(text()).toContain('Bo is blocked.');
    expect(text()).toContain('Blocked list');
  });

  it('a block that fails keeps the question and says so', async () => {
    ui = mount(<BlockPlayerDialog target={BO} guest={false} already={false} block={async () => null} onClose={() => {}} />);
    click('Block');
    await flush();
    expect(text()).toContain(BLOCK_FAILED);
    expect(button('Block')).toBeTruthy();
  });

  it('a guest is told to sign in and nothing is sent', () => {
    const block = vi.fn(async () => ({}));
    ui = mount(<BlockPlayerDialog target={BO} guest already={false} block={block} onClose={() => {}} />);
    expect(text()).toContain(BLOCK_GUEST);
    expect(button('Block')).toBeUndefined();
    expect(block).not.toHaveBeenCalled();
  });

  it('a player already blocked is offered Unblock', async () => {
    const block = vi.fn(async () => ({}));
    const unblock = vi.fn(async () => ({ status: 'unblocked' }));
    ui = mount(<BlockPlayerDialog target={BO} guest={false} already block={block} unblock={unblock} onClose={() => {}} />);
    click('Unblock');
    await flush();
    expect(unblock).toHaveBeenCalledWith('u-bo');
    expect(block).not.toHaveBeenCalled();
    expect(text()).toContain('Bo is no longer blocked.');
  });

  it('Cancel closes without blocking', () => {
    const block = vi.fn(async () => ({}));
    const onClose = vi.fn();
    ui = mount(<BlockPlayerDialog target={BO} guest={false} already={false} block={block} onClose={onClose} />);
    click('Cancel');
    expect(onClose).toHaveBeenCalled();
    expect(block).not.toHaveBeenCalled();
  });
});

describe('the openers and the host', () => {
  it('offers nothing on yourself or on a player with no id', () => {
    ui = mount(<><PhBlockPlayer userId="u-me" name="Me" source="career" /><BlockPlayerLink userId={null} name="?" source="lobby" /></>);
    expect(button('Block player')).toBeUndefined();
  });

  it('the Career button opens the window for that player, and reads Unblock once they are blocked', () => {
    ui = mount(<><PhBlockPlayer userId="u-bo" name="Bo" source="career" /><BlockPlayerHost /></>);
    click('Block player');
    expect(useBlockPlayer.getState().target).toEqual(BO);
    expect(document.body.querySelector('[role="dialog"]')).toBeTruthy();
    act(() => { closeBlockPlayer(); useFriends.setState({ list: listWith(['u-bo']) }); });
    expect(button('Unblock player')).toBeTruthy();
  });

  it('the lobby link opens the window too', () => {
    ui = mount(<BlockPlayerLink userId="u-bo" name="Bo" source="lobby" />);
    click('Block player');
    expect(useBlockPlayer.getState().target).toEqual({ userId: 'u-bo', name: 'Bo', source: 'lobby' });
  });

  it('the host feeds the lobby chat the blocked list', () => {
    ui = mount(<BlockPlayerHost />);
    expect(useLobbyChat.getState().blocked).toEqual({});
    act(() => { useFriends.setState({ list: listWith(['U-Bo']) }); });
    expect(useLobbyChat.getState().blocked).toEqual({ 'u-bo': true });
    act(() => { useFriends.setState({ list: listWith([]) }); });
    expect(useLobbyChat.getState().blocked).toEqual({});
  });
});

describe('lobby chat', () => {
  it('a blocked sender is silenced, apart from Mute, and unmuting never unblocks', () => {
    setLobbyChatBlocked({ 'u-bo': true });
    const s = (): { muted: Readonly<Record<string, true>>; blocked: Readonly<Record<string, true>> } => useLobbyChat.getState();
    expect(lobbyChatSilenced(s(), 'U-BO')).toBe(true);
    expect(lobbyChatSilenced(s(), 'u-cy')).toBe(false);
    setLobbyChatMuted('u-cy', true);
    expect(lobbyChatSilenced(s(), 'u-cy')).toBe(true);
    setLobbyChatMuted('u-cy', false);
    setLobbyChatMuted('u-bo', false);
    expect(lobbyChatSilenced(s(), 'u-cy')).toBe(false);
    expect(lobbyChatSilenced(s(), 'u-bo')).toBe(true);
  });

  it('the same blocked list writes nothing', () => {
    setLobbyChatBlocked({ 'u-bo': true });
    const before = useLobbyChat.getState().blocked;
    setLobbyChatBlocked({ 'u-bo': true });
    expect(useLobbyChat.getState().blocked).toBe(before);
  });

  it('the panel and the store both read the blocked list', () => {
    expect(here('../lobbyChat/LobbyChatPanel.tsx')).toContain('!blocked[low(m.from)]');
    const store = here('../lobbyChat/lobbyChatStore.ts');
    expect(store.match(/lobbyChatSilenced\(s, /g)?.length).toBe(3);
    expect(store).not.toMatch(/s\.muted\[(m|t)\.from/);
  });
});

describe('after a report', () => {
  it('the sent screen offers Block player and opens the window', async () => {
    const onClose = vi.fn();
    ui = mount(<ReportPlayerDialog target={{ userId: 'u-bo', name: 'Bo', source: 'career' }} guest={false} send={async () => 'sent'} onClose={onClose} />);
    click('Offensive name');
    click('Send report');
    await flush();
    click('Block player');
    expect(onClose).toHaveBeenCalled();
    expect(useBlockPlayer.getState().target).toEqual({ userId: 'u-bo', name: 'Bo', source: 'report' });
  });
});

describe('wiring and UI rules', () => {
  it('every entry point is wired and the host is mounted once', () => {
    expect(here('../Game.tsx').match(/<BlockPlayerHost \/>/g)?.length).toBe(1);
    expect(here('../Career.tsx')).toContain('<PhBlockPlayer userId={viewing.userId}');
    expect(here('../partyHome/PartyHome.tsx')).toContain("openBlockPlayer({ userId: m.userId!, name: m.name, source: 'party' })");
    expect(here('../partyHome/versusRoomHome.tsx')).toContain("source: 'versus-room' }); } }] : []),\n          // R-PLAYER-BLOCK-01");
    expect(here('../LobbyPanel.tsx')).toContain('<BlockPlayerLink userId={ownerId}');
  });

  it('renders no title attribute and sets no bare cursor', () => {
    ui = mount(<><BlockPlayerDialog target={BO} guest={false} already={false} onClose={() => {}} /><BlockPlayerLink userId="u-bo" name="Bo" source="lobby" /></>);
    expect(document.body.querySelector('[title]')).toBeNull();
    expect(here('./BlockPlayerDialog.tsx')).not.toMatch(/cursor:/);
  });
});
