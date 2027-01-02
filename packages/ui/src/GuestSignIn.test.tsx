// @vitest-environment jsdom
/**
 * GUESTS SIGN IN TO CHANGE THEIR PORTRAIT (owner ask 2026-09-29: "don't let non-signed in players change the portrait
 * either, they need to sign in for that"). The portrait is changed in the cosmetics window's Avatar tab (2026-11-24): it
 * refuses to draw for a guest even if something opens it, and a signed-in player's pick is saved. The Sign in button itself
 * sits in the top nav and is pinned in partyHome/shell/phSignIn.test.tsx (R-PH-SIGNIN-NAV-01).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });
vi.mock('./remoteBoards', async (orig) => ({ ...(await orig<typeof import('./remoteBoards')>()), remoteEnabled: () => true }));

import { CosmeticsWindow } from './cosmetics/CosmeticsWindow';
import { useGame } from './store';

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });

const guest = (): void => { useGame.setState({ account: { userId: 'u-1', email: null, anonymous: true, discriminator: null } }); };
const signedIn = (): void => { useGame.setState({ account: { userId: 'u-1', email: 'kev@example.com', anonymous: false, discriminator: null } }); };

beforeEach(() => {
  useGame.setState({ showTitle: true, titleView: 'menu', accountPanelOpen: false, avatarPickerOpen: false, playerName: 'Kevin' });
  guest();
});

const $ = (sel: string): HTMLElement | null => document.querySelector<HTMLElement>(sel);
const render = (): void => { ui = mount(<CosmeticsWindow />); };

describe('the portrait lock: guests sign in to change their portrait (owner 2026-09-29)', () => {
  it('a signed-in player changes their portrait as normal', async () => {
    signedIn();
    render();
    act(() => useGame.getState().openAvatarPicker());
    expect($('.cw')).not.toBeNull();
    const before = useGame.getState().playerAvatar;
    // The cosmetics window (2026-11-24; the portrait window before it): a press selects, "Use" saves.
    act(() => [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) => t.textContent!.startsWith('Heroes'))!.click());
    act(() => document.querySelector<HTMLButtonElement>('.avp-tile')!.click());
    await act(async () => { document.querySelector<HTMLButtonElement>('.cw-use')!.click(); await new Promise((r) => setTimeout(r, 0)); });
    expect(useGame.getState().playerAvatar).not.toBe(before);
  });

  it('the picker refuses to render for a guest even if something opens it directly', () => {
    render();
    act(() => useGame.getState().openAvatarPicker());
    expect($('.cw')).toBeNull();
  });
});
