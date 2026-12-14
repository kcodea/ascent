// @vitest-environment jsdom
/**
 * SUPPORT CONTACT IN SETTINGS (owner 2026-12-14: an email address players can see).
 * Pins: the row shows the address, its button copies exactly that address, and the Account tab mounts it for
 * everyone (it sits outside the signed-in branch).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mount, type Mounted } from '../renderedText.mount';

vi.mock('../remoteBoards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../remoteBoards')>()),
  remoteEnabled: () => false,
  claimHandle: async () => null,
}));

import { SUPPORT_EMAIL } from '../support';
import { SupportRow } from './pages/PhSettings';

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; vi.unstubAllGlobals(); });

describe('support contact row', () => {
  it('is a plain email address', () => {
    expect(SUPPORT_EMAIL).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/);
  });

  it('shows the address and copies exactly it', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    ui = mount(<SupportRow />);
    expect(document.body.textContent).toContain(SUPPORT_EMAIL);
    const btn = document.body.querySelector('button') as HTMLButtonElement;
    expect(btn.getAttribute('aria-label')).toBe(`Copy ${SUPPORT_EMAIL}`);
    await act(async () => { btn.click(); });
    expect(writeText).toHaveBeenCalledWith(SUPPORT_EMAIL);
    expect(btn.textContent).toBe('Copied');
    expect(document.body.querySelector('[title]')).toBeNull();
  });

  it('is mounted in the Account tab outside the signed-in branch', () => {
    const src = readFileSync(resolve(__dirname, 'pages/PhSettings.tsx'), 'utf8');
    const tab = src.slice(src.indexOf('function AccountTab()'));
    expect(tab.indexOf('<SupportRow />')).toBeGreaterThan(tab.indexOf(')}'));
    expect(tab.indexOf('<SupportRow />')).toBeLessThan(tab.indexOf('<DeleteAccountRow />'));
  });
});
