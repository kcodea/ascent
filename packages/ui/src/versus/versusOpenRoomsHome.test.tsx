// @vitest-environment jsdom
/**
 * VERSUS ROOMS WAITING, on the screens players see (R-VERSUS-OPEN-ROOMS-01, owner 2026-10-17: "can we add a way to show if a
 * lobby is up in versus mode so players know to look"). The badge was drawn only by the old menus, so it vanished when the
 * party home shipped (2026-11-05). Pinned on the real top nav (every menu page) and the real party home.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';

HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
const net = vi.hoisted(() => ({ open: 2 }));
vi.mock('../remoteBoards', async (orig) => ({ ...(await orig<typeof import('../remoteBoards')>()), remoteEnabled: () => true }));
vi.mock('./versusFlag', async (orig) => ({ ...(await orig<typeof import('./versusFlag')>()), versusEnabled: () => true }));
vi.mock('./versusRemote', async (orig) => {
  const o = await orig<typeof import('./versusRemote')>();
  return { ...o, versusRemote: { ...o.versusRemote, openRooms: async () => ({ open: net.open, seatOpen: net.open }) } };
});

const { mount } = await import('../renderedText.mount');
const { default: PartyHome } = await import('../partyHome/PartyHome');
const { PhTopNav } = await import('../partyHome/shell/PhTopNav');
const { useGame } = await import('../store');
const { useVersus } = await import('./versusStore');
const { __versusOpenRooms } = await import('./versusOpenRooms');

let ui: ReturnType<typeof mount> | null = null;
const poll = async (): Promise<void> => { await act(async () => { await __versusOpenRooms.poll(); }); };
beforeEach(() => { net.open = 2; useVersus.setState({ match: null }); useGame.setState({ showTitle: true }); });
afterEach(() => { ui?.unmount(); ui = null; });

describe('Versus rooms waiting show on the new menus', () => {
  it('the top nav: "N open" on Play from any page, and nothing at 0', async () => {
    ui = mount(<PhTopNav current="career" />);
    await poll();
    const play = document.querySelector<HTMLElement>('.ph-top .ph-play')!;
    expect(play.querySelector('.ph-roomsopen')?.textContent).toBe('2 open');
    expect(play.getAttribute('aria-label')).toContain('2 Versus rooms open');
    net.open = 0;
    await poll();
    expect(play.querySelector('.ph-roomsopen')).toBeNull();
  });

  it('the home: the Versus tab, and only that tab, says how many', async () => {
    ui = mount(<PartyHome onRankedStart={() => undefined} />);
    await poll();
    const chips = [...document.querySelectorAll('.ph-modes .ph-roomsopen')];
    expect(chips.map((c) => c.closest('[role="tab"]')?.textContent)).toEqual(['Versus2 open']);
    net.open = 0;
    await poll();
    expect(document.querySelector('.ph-modes .ph-roomsopen')).toBeNull();
  });
});
