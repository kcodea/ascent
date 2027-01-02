// @vitest-environment jsdom
/**
 * VERSUS ROOMS OPEN, the count behind the indicator (owner 2026-10-17: "can we add a way to show if a lobby is up in versus
 * mode so players know to look"; R-VERSUS-OPEN-ROOMS-01), against the real store and shared poller with the network faked:
 *   - offline, Versus not public, or the migration not run: nothing shows;
 *   - no request while a game is on screen (the title hidden) or a Versus match of mine is being played, including
 *     on the 45 s tick; one timer serves every surface.
 * Where it shows is pinned in versusOpenRoomsHome.test.tsx. The viewer's own room is left out by the SQL itself
 * (versusOpenRooms.db.test.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../renderedText.mount';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });
const net = vi.hoisted(() => ({ open: 2, remote: true, versus: true, fail: null as null | string, calls: 0 }));
vi.mock('../remoteBoards', async (importOriginal) => ({ ...(await importOriginal<typeof import('../remoteBoards')>()), remoteEnabled: () => net.remote }));
vi.mock('./versusFlag', async (importOriginal) => ({ ...(await importOriginal<typeof import('./versusFlag')>()), versusEnabled: () => net.versus }));
vi.mock('./versusRemote', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./versusRemote')>();
  return {
    ...orig,
    versusRemote: {
      ...orig.versusRemote,
      openRooms: async () => {
        net.calls++;
        if (net.fail) throw new orig.VersusError(net.fail);
        return { open: net.open, seatOpen: net.open };
      },
    },
  };
});

import { PhTopNav } from '../partyHome/shell/PhTopNav';
import { useGame } from '../store';
import { useVersus } from './versusStore';
import { __versusOpenRooms } from './versusOpenRooms';
import { MENU_POLL_MS, menuPollRunning } from '../menuPoll';

let ui: Mounted | null = null;
const $ = (sel: string): HTMLElement | null => document.querySelector<HTMLElement>(sel);
const poll = async (): Promise<void> => { await act(async () => { await __versusOpenRooms.poll(); }); };

beforeEach(() => {
  Object.assign(net, { open: 2, remote: true, versus: true, fail: null, calls: 0 });
  __versusOpenRooms.resetDeployed();
  useVersus.setState({ match: null });
  useGame.setState({ showTitle: true, savedRun: null, practiceSetupOpen: false });
});
afterEach(() => { ui?.unmount(); ui = null; vi.useRealTimers(); useGame.setState({ titleView: 'menu' }); });

describe('when the indicator stays away', () => {
  it('shows nothing offline, when Versus is not public, or before the migration runs (then stops asking)', async () => {
    ui = mount(<PhTopNav current="career" />);
    await poll();
    expect($('.ph-roomsopen')).not.toBeNull();

    net.remote = false;
    await poll();
    expect($('.ph-roomsopen')).toBeNull();
    net.remote = true;

    net.versus = false;
    await poll();
    expect($('.ph-roomsopen')).toBeNull();
    net.versus = true;

    net.fail = 'not_deployed';
    await poll();
    expect($('.ph-roomsopen')).toBeNull();
    const calls = net.calls;
    net.fail = null;
    await poll();
    expect(net.calls).toBe(calls); // not deployed: no more requests this session
    expect($('.ph-roomsopen')).toBeNull();
  });
});

describe('no polling during a game (R-VERSUS-OPEN-ROOMS-01)', () => {
  it('asks nothing while the title is hidden or a Versus match of mine is live, on the tick or on demand', async () => {
    vi.useFakeTimers();
    ui = mount(<PhTopNav current="career" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(menuPollRunning()).toBe(true);
    const start = net.calls;
    expect(start).toBeGreaterThan(0); // the first surface asked at once

    // A menu is on screen: the shared tick asks once per interval.
    await act(async () => { await vi.advanceTimersByTimeAsync(MENU_POLL_MS); });
    expect(net.calls).toBe(start + 1);

    // A match is on screen (the title hidden): the tick and a direct poll ask nothing, and the badge is gone.
    act(() => { useGame.setState({ showTitle: false }); });
    const inGame = net.calls;
    await act(async () => { await vi.advanceTimersByTimeAsync(MENU_POLL_MS * 3); });
    await poll();
    expect(net.calls).toBe(inGame);
    expect(__versusOpenRooms.get()).toBe(0);

    // Back on the menu, but a Versus match of mine is being played: still nothing.
    act(() => { useGame.setState({ showTitle: true }); useVersus.setState({ match: { phase: 'shop' } as never }); });
    await act(async () => { await vi.advanceTimersByTimeAsync(MENU_POLL_MS); });
    expect(net.calls).toBe(inGame);

    // The match is over: the menu asks again.
    act(() => { useVersus.setState({ match: { phase: 'complete' } as never }); });
    await act(async () => { await vi.advanceTimersByTimeAsync(MENU_POLL_MS); });
    expect(net.calls).toBe(inGame + 1);
  });
});
