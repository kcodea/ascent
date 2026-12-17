// @vitest-environment jsdom
/** GUESTS PLAY PRACTICE AND LEARN ONLY (R-GUEST-MODES-01): who is limited, the start doors, START, and the server refusals. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });
const backend = vi.hoisted(() => ({ on: true }));
vi.mock('./remoteBoards', async (orig) => ({ ...(await orig<typeof import('./remoteBoards')>()), remoteEnabled: () => backend.on }));

import PartyHome from './partyHome/PartyHome';
import { guestLimited, guestMayPlay } from './guestModes';
import { createDuosParty, createRoom, joinRoom, useVersus } from './versus/versusStore';
import { versusRemote } from './versus/versusRemote';
import { useGame } from './store';

const GUEST = { userId: 'u-1', email: null, anonymous: true, discriminator: null };
const PLAYER = { userId: 'u-1', email: 'kev@example.com', anonymous: false, discriminator: null };
const st = () => useGame.getState();
let ui: Mounted | null = null;

beforeEach(() => {
  backend.on = true;
  localStorage.clear();
  useGame.setState({ account: GUEST, accountPanelOpen: false, showTitle: true, titleView: 'menu', heroChoices: null, savedRun: null, rankedEntry: null });
  useVersus.setState({ room: null, error: null });
});
afterEach(() => { ui?.unmount(); ui = null; vi.restoreAllMocks(); });

describe('who is limited', () => {
  it('a guest and a signed-out player are; an account, and a build with no backend, are not', () => {
    expect(guestLimited(GUEST)).toBe(true);
    expect(guestLimited({ userId: null, anonymous: true })).toBe(true);
    expect(guestLimited(PLAYER)).toBe(false);
    backend.on = false;
    expect(guestLimited(GUEST)).toBe(false);
  });

  it('an offline account (its session is stored, not renewed) is not a guest; a stored guest session is', () => {
    const offline = { userId: null, anonymous: true };
    localStorage.setItem('sb-x-auth-token', JSON.stringify({ refresh_token: 'r', user: { is_anonymous: true } }));
    expect(guestLimited(offline)).toBe(true);
    localStorage.setItem('sb-x-auth-token', JSON.stringify({ refresh_token: 'r', user: { is_anonymous: false } }));
    expect(guestLimited(offline)).toBe(false);
  });

  it('only Practice and Learn are open', () => {
    expect(['practice', 'learn', 'learnancients'].every(guestMayPlay)).toBe(true);
    expect(['ranked', 'duos', 'unranked', 'versus', 'group', 'vduos', 'gauntlet'].some(guestMayPlay)).toBe(false);
  });
});

describe('the doors', () => {
  it('Ranked and the Gauntlet open the sign-in instead of a hero picker', async () => {
    expect(await st().startLobby()).toBe(false);
    expect(st()).toMatchObject({ accountPanelOpen: true, heroChoices: null, rankedEntry: null, showTitle: true });
    useGame.setState({ accountPanelOpen: false });
    st().startGauntlet(1);
    expect(st()).toMatchObject({ accountPanelOpen: true, heroChoices: null, showTitle: true });
  });

  it('an account starts the Gauntlet, and a guest starts Practice', () => {
    st().confirmPracticeSetup();
    expect(st().heroChoices?.length).toBeGreaterThan(0);
    expect(st().accountPanelOpen).toBe(false);
    useGame.setState({ account: PLAYER, heroChoices: null });
    st().startGauntlet(1);
    expect(st().heroChoices?.length).toBeGreaterThan(0);
  });

  it('Versus: no room, party or player join reaches the server; watching does', async () => {
    const create = vi.spyOn(versusRemote, 'createRoom').mockRejectedValue(new Error('x'));
    const join = vi.spyOn(versusRemote, 'joinRoom').mockRejectedValue(new Error('x'));
    await createRoom('r');
    await createDuosParty('p');
    await joinRoom('id', 'player');
    expect(create).not.toHaveBeenCalled();
    expect(join).not.toHaveBeenCalled();
    expect(st().accountPanelOpen).toBe(true);
    await joinRoom('id', 'spectator');
    expect(join).toHaveBeenCalledTimes(1);
  });
});

describe('START on the home', () => {
  const start = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('button.ph-start')!;
  it('reads Sign in on Ranked for a guest, opens the account panel, and turns back to Start once signed in', () => {
    const ranked = vi.fn();
    ui = mount(<PartyHome onRankedStart={ranked} />);
    expect(start().textContent).toBe('Sign in');
    expect(document.body.textContent).toContain('Sign in to play Ranked');
    act(() => start().click());
    expect(st().accountPanelOpen).toBe(true);
    expect(ranked).not.toHaveBeenCalled();
    act(() => useGame.setState({ account: PLAYER }));
    expect(start().textContent).toBe('Start');
  });
});

describe('the servers', () => {
  it('submit-rating and the game session refuse a guest before anything settles', () => {
    const fn = readFileSync('supabase/functions/submit-rating/index.ts', 'utf8');
    expect(fn.indexOf("user.is_anonymous === true) return json(403")).toBeGreaterThan(0);
    expect(fn.indexOf("user.is_anonymous === true) return json(403")).toBeLessThan(fn.indexOf("admin.rpc('settle_rank'"));
    const rate = readFileSync('workers/versus/src/session.ts', 'utf8').split("case 'rate': {")[1]!;
    expect(rate.indexOf('if (this.guest) return { status: 403')).toBeGreaterThan(0);
    expect(rate.indexOf('if (this.guest) return { status: 403')).toBeLessThan(rate.indexOf('s.rate('));
  });
});
