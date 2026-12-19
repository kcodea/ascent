// @vitest-environment jsdom
/**
 * R-PH-RAIL-01 / R-PH-RAIL-02 (owner 2026-12-04, Concept C "Command Rail"): desktop menus carry a slim rail on the right
 * (MODE, FRIENDS, CHAT, ALERTS, SETTINGS). Its drawer opens to the rail's left, one at a time; the lit button again,
 * Escape, or a press outside closes it; switching buttons swaps the content in place. On the home the side panel IS the
 * drawer, docked open on the mode. The old bottom-left Settings + Friends box is gone on desktop.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// The online service counts as connected, so a guest reaches the Sign in state (the test build has no keys).
vi.mock('../../remoteBoards', async (orig) => ({ ...(await orig<typeof import('../../remoteBoards')>()), remoteEnabled: () => true }));
import { act } from 'react';
import { mount, type Mounted } from '../../renderedText.mount';
import { useGame } from '../../store';
import { sampleChats, sampleFriends, sampleRequests } from '../sample';
import { setPartyDemo } from '../partyHomeFlag';
import { PhRail } from './PhRail';
import { PhTopNav } from './PhTopNav';
import { closeRail, homeDocked, pressRail, railShown, setHomeDock, setPhInvite, usePhShell } from './shellStore';

let ui: Mounted | null = null;
const signIn = (on: boolean): void => {
  act(() => { useGame.setState((s) => ({ account: { ...s.account, userId: on ? 'u1' : null, email: on ? 'a@b.c' : null, anonymous: !on } })); });
};
beforeEach(() => {
  document.documentElement.removeAttribute('data-ph-compact');
  act(() => { setPartyDemo(false); setHomeDock(null); usePhShell.setState({ rail: null }); });
  signIn(false);
});
afterEach(() => { ui?.unmount(); ui = null; act(() => { setPartyDemo(false); setHomeDock(null); closeRail(); setPhInvite(null); }); });

const q = (sel: string): HTMLElement | null => document.querySelector<HTMLElement>(sel);
const press = (id: string): void => { act(() => { q(`.phr-btn.b-${id}`)!.click(); }); };
const key = (k: string): void => { act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); };

describe('R-PH-RAIL-01: the rail and its overlay drawer (shell pages)', () => {
  it('lists Friends, Chat, Alerts and Settings; Mode only where the home docks a mode panel', () => {
    ui = mount(<PhRail />);
    const ids = [...document.querySelectorAll('.phr-btn')].map((b) => [...b.classList].find((c) => c.startsWith('b-')));
    expect(ids).toEqual(['b-friends', 'b-chat', 'b-alerts', 'b-settings']);
    expect(document.documentElement.hasAttribute('data-ph-rail')).toBe(true);
    act(() => { setHomeDock({ mode: true }); });
    expect(q('.phr-btn.b-mode')).not.toBeNull();
  });

  it('opens, swaps in place, and closes on the lit button again', () => {
    ui = mount(<PhRail />);
    expect(q('.phr-drawer')).toBeNull();
    press('friends');
    expect(usePhShell.getState().rail).toBe('friends');
    expect(q('.phr-drawer .phr-friends')).not.toBeNull();
    expect(q('.phr-btn.b-friends')!.getAttribute('aria-pressed')).toBe('true');
    press('chat');
    expect(usePhShell.getState().rail).toBe('chat');
    expect(document.querySelectorAll('.phr-drawer')).toHaveLength(1);
    expect(q('.phr-drawer .phr-chat')).not.toBeNull();
    expect(q('.phr-btn.b-friends')!.getAttribute('aria-pressed')).toBe('false');
    press('chat');
    expect(usePhShell.getState().rail).toBeNull();
    expect(q('.phr-drawer.phr-out')).not.toBeNull(); // the exit slide plays before it unmounts
  });

  it('Escape closes it', () => {
    ui = mount(<PhRail />);
    press('alerts');
    key('Escape');
    expect(usePhShell.getState().rail).toBeNull();
  });

  it('a press outside (the dim) closes it', () => {
    ui = mount(<PhRail />);
    press('friends');
    act(() => { q('.phr-dim')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); });
    expect(usePhShell.getState().rail).toBeNull();
  });

  it('a guest sees the Sign in empty state and no badges', () => {
    ui = mount(<PhRail />);
    expect(document.querySelectorAll('.phr-badge')).toHaveLength(0);
    press('friends');
    expect(q('.phr-drawer')!.textContent).toContain('Sign in to add friends');
    press('chat');
    expect(q('.phr-drawer')!.textContent).toContain('Sign in to chat');
    press('alerts');
    expect(q('.phr-drawer')!.textContent).toContain('Sign in for alerts');
  });

  it('badges count friends on, unread messages, and requests + invites waiting', () => {
    act(() => { setPartyDemo(true); });
    ui = mount(<PhRail />);
    const on = sampleFriends().filter((f) => f.status !== 'offline').length;
    const unread = sampleChats().reduce((a, c) => a + c.unread, 0);
    expect(q('.phr-badge.b-online')!.textContent).toBe(String(on));
    expect(q('.phr-badge.b-unread')!.textContent).toBe(String(unread));
    expect(q('.phr-badge.b-alert')!.textContent).toBe(String(sampleRequests().length));
    expect(q('.phr-btn.b-friends')!.getAttribute('aria-label')).toBe(`Friends, ${on} online`);
  });
});

describe('R-PH-RAIL-01: docked on the home', () => {
  it('shows the mode drawer by default; Friends swaps it; the lit button or Escape goes back to the mode', () => {
    act(() => { setHomeDock({ mode: true }); });
    expect(railShown(usePhShell.getState())).toBe('mode');
    ui = mount(<PhRail />);
    expect(q('.phr-btn.b-mode')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('.phr-drawer')).toBeNull(); // the home's own side panel is the drawer: no overlay
    press('friends');
    expect(railShown(usePhShell.getState())).toBe('friends');
    expect(q('.phr-drawer')).toBeNull();
    press('friends');
    expect(railShown(usePhShell.getState())).toBe('mode');
    press('alerts');
    key('Escape');
    expect(railShown(usePhShell.getState())).toBe('mode');
    act(() => { pressRail('mode'); });
    expect(railShown(usePhShell.getState())).toBe('mode'); // the mode never closes: the stage never reflows
  });

  it('a home with no mode panel docks on Friends', () => {
    act(() => { setHomeDock({ mode: false }); });
    expect(railShown(usePhShell.getState())).toBe('friends');
  });

  it('R-PH-RAIL-04: MODE shows only while the home\'s panel is on screen: a page, the Compendium or the Pack Shop over it drops it', () => {
    const home = { phone: false, pageOpen: false, bookOpen: false, shopOpen: false };
    expect(homeDocked(home)).toBe(true);
    expect(homeDocked({ ...home, pageOpen: true })).toBe(false);
    expect(homeDocked({ ...home, bookOpen: true })).toBe(false); // the Compendium is a flag, not a page
    expect(homeDocked({ ...home, shopOpen: true })).toBe(false);
    expect(homeDocked({ ...home, phone: true })).toBe(false);
    act(() => { setHomeDock({ mode: true }); });
    ui = mount(<PhRail />);
    expect(q('.phr-btn.b-mode')).not.toBeNull();
    act(() => { setHomeDock(null); });
    expect(q('.phr-btn.b-mode')).toBeNull();
  });

  it('leaving the home drops a swapped drawer, so the page starts closed', () => {
    act(() => { setHomeDock({ mode: true }); pressRail('friends'); setHomeDock(null); });
    expect(usePhShell.getState().rail).toBeNull();
  });
});

describe('R-PH-RAIL-01: the bottom-left box', () => {
  it('desktop: no Settings or Friends icon buttons in the top nav dock', () => {
    ui = mount(<PhTopNav current="home" />);
    expect(q('.ph-friendsbtn')).toBeNull();
    expect(document.querySelectorAll('.ph-dock .ph-iconbtn:not(.ph-scenebtn)')).toHaveLength(0);
  });

  it('phone (compact): the box stays as it was', () => {
    document.documentElement.setAttribute('data-ph-compact', '');
    ui = mount(<PhTopNav current="home" />);
    expect(q('.ph-friendsbtn')).not.toBeNull();
    document.documentElement.removeAttribute('data-ph-compact');
  });
});

describe('R-PH-RAIL-02: the Friends tab flows (owner 2026-12-04, round 2)', () => {
  const invite = (party: number): void => {
    act(() => { setPhInvite({ can: true, reason: null, members: [], modeLabel: 'Ranked Duos', send: null, slots: 2, pick: () => {},
      party: party ? [{ id: 'sample-1', name: 'Mike' }] : [] }); });
  };
  it('alone: no party box; one quiet Invite on the self card; search pinned under the tabs, above the list', () => {
    act(() => { setPartyDemo(true); });
    invite(0);
    ui = mount(<PhRail />);
    press('friends');
    expect(q('.phr-drawer .phr-party')).toBeNull();
    expect(q('.phr-drawer .phr-me .phr-meinvite')).not.toBeNull();
    const add = q('.phr-drawer .phr-add')!;
    expect(add.previousElementSibling?.classList.contains('phr-tabs')).toBe(true);
    expect(add.nextElementSibling?.classList.contains('phr-scroll')).toBe(true);
    expect(q('.phr-drawer .phr-scroll')!.firstElementChild?.classList.contains('phr-me')).toBe(true);
  });
  it('in a party: the party sits right under the self card, above the groups; no extra Invite', () => {
    act(() => { setPartyDemo(true); });
    invite(1);
    ui = mount(<PhRail />);
    press('friends');
    const party = q('.phr-drawer .phr-party')!;
    expect(party.previousElementSibling?.classList.contains('phr-me')).toBe(true);
    expect(q('.phr-drawer .phr-meinvite')).toBeNull();
    expect(party.textContent).toContain('Ranked Duos');
  });
});
