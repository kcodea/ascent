// @vitest-environment jsdom
/**
 * TERMS AND PRIVACY NOTICE (R-LEGAL-NOTICE-01, owner 2026-12-14: "Yes, build it").
 * Pins:
 *  - nothing shows, in the notice or in Settings, while the documents are unpublished (version null), which is how
 *    this ships;
 *  - once published: the notice shows on the main menu until I agree, never over a game, a replay or a Versus match;
 *  - I agree is remembered on the device for THAT version; a newer version asks again;
 *  - the window cannot be dismissed any other way; its two links and the two Settings rows open the right pages;
 *  - both addresses are https (the desktop shell refuses anything else);
 *  - UI rules: no rendered `title`, no cursor rule, no viewport units; mounted once in Game.tsx.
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
import { LEGAL, LEGAL_ACCEPTED_KEY, acceptLegal, needsLegalNotice, reloadLegal, useLegal, type LegalDocs } from './legal';
import { TermsNotice, termsNoticeAllowed } from './TermsNotice';
import { LegalRows } from '../partyHome/pages/PhSettings';

const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
const LIVE: LegalDocs = { version: '2027-01-01', termsUrl: 'https://example.test/terms', privacyUrl: 'https://example.test/privacy' };
const OFF: LegalDocs = { ...LIVE, version: null };
let ui: Mounted | null = null;
const prev = { showTitle: useGame.getState().showTitle, replaying: useGame.getState().replaying };
const dialog = (): Element | null => document.body.querySelector('[role=dialog]');
const button = (text: string): HTMLButtonElement =>
  [...document.body.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement;

beforeEach(() => {
  window.localStorage.removeItem(LEGAL_ACCEPTED_KEY);
  reloadLegal();
  useGame.setState({ showTitle: true, replaying: false });
});
afterEach(() => { ui?.unmount(); ui = null; vi.restoreAllMocks(); useGame.setState(prev); });

describe('the rules', () => {
  it('ships switched off, pointing at https pages', () => {
    expect(LEGAL.version).toBeNull();
    for (const u of [LEGAL.termsUrl, LEGAL.privacyUrl]) expect(new URL(u).protocol).toBe('https:');
    expect(LEGAL.termsUrl).not.toBe(LEGAL.privacyUrl);
  });

  it('asks only when published and unanswered for this version', () => {
    expect(needsLegalNotice(OFF, null)).toBe(false);
    expect(needsLegalNotice(LIVE, null)).toBe(true);
    expect(needsLegalNotice(LIVE, '2027-01-01')).toBe(false);
    expect(needsLegalNotice({ ...LIVE, version: '2027-06-01' }, '2027-01-01')).toBe(true);
  });

  it('appears on the main menu only', () => {
    expect(termsNoticeAllowed({ showTitle: true, replaying: false }, false)).toBe(true);
    expect(termsNoticeAllowed({ showTitle: false, replaying: false }, false)).toBe(false);
    expect(termsNoticeAllowed({ showTitle: true, replaying: true }, false)).toBe(false);
    expect(termsNoticeAllowed({ showTitle: true, replaying: false }, true)).toBe(false);
  });

  it('agreeing to unpublished documents records nothing', () => {
    acceptLegal(OFF);
    expect(window.localStorage.getItem(LEGAL_ACCEPTED_KEY)).toBeNull();
    expect(useLegal.getState().accepted).toBeNull();
  });
});

describe('the notice', () => {
  it('renders nothing while unpublished', () => {
    ui = mount(<TermsNotice docs={OFF} />);
    expect(dialog()).toBeNull();
    ui.unmount();
    ui = mount(<TermsNotice />); // as shipped
    expect(dialog()).toBeNull();
  });

  it('shows on the menu, opens each document, and goes away for good on I agree', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    ui = mount(<TermsNotice docs={LIVE} />);
    expect(dialog()).not.toBeNull();
    expect(document.body.textContent).toContain('By playing ASCENT you agree to the Terms of Service and the Privacy Policy.');
    expect(document.body.querySelector('[title]')).toBeNull();
    // The only buttons are the two documents and I agree: no close, no cancel.
    expect([...dialog()!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Read the Terms of Service', 'Read the Privacy Policy', 'I agree']);
    await act(async () => { button('Read the Terms of Service').click(); });
    await act(async () => { button('Read the Privacy Policy').click(); });
    expect(open.mock.calls.map((c) => c[0])).toEqual([LIVE.termsUrl, LIVE.privacyUrl]);
    expect(dialog()).not.toBeNull();
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(dialog()).not.toBeNull();
    await act(async () => { button('I agree').click(); });
    expect(dialog()).toBeNull();
    expect(window.localStorage.getItem(LEGAL_ACCEPTED_KEY)).toBe('2027-01-01');
    // A fresh mount (the next launch) stays quiet; a newer version asks again.
    ui.unmount();
    reloadLegal();
    ui = mount(<TermsNotice docs={LIVE} />);
    expect(dialog()).toBeNull();
    ui.unmount();
    ui = mount(<TermsNotice docs={{ ...LIVE, version: '2027-06-01' }} />);
    expect(dialog()).not.toBeNull();
  });

  it('waits for the menu: nothing over a game or a replay', async () => {
    useGame.setState({ showTitle: false });
    ui = mount(<TermsNotice docs={LIVE} />);
    expect(dialog()).toBeNull();
    await act(async () => { useGame.setState({ showTitle: true, replaying: true }); });
    expect(dialog()).toBeNull();
    await act(async () => { useGame.setState({ replaying: false }); });
    expect(dialog()).not.toBeNull();
  });
});

describe('Settings', () => {
  it('has no rows while unpublished, and two that open the pages once published', async () => {
    ui = mount(<LegalRows docs={OFF} />);
    expect(document.body.querySelector('button')).toBeNull();
    ui.unmount();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    ui = mount(<LegalRows docs={LIVE} />);
    expect(document.body.textContent).toContain('Terms of Service');
    expect(document.body.textContent).toContain('Privacy Policy');
    const btns = [...document.body.querySelectorAll('button')];
    expect(btns).toHaveLength(2);
    for (const b of btns) await act(async () => { b.click(); });
    expect(open.mock.calls.map((c) => c[0])).toEqual([LIVE.termsUrl, LIVE.privacyUrl]);
    expect(document.body.querySelector('[title]')).toBeNull();
  });

  it('sits in the Account tab for everyone, after Support', () => {
    const src = here('../partyHome/pages/PhSettings.tsx');
    const tab = src.slice(src.indexOf('function AccountTab()'));
    expect(tab.indexOf('<LegalRows />')).toBeGreaterThan(tab.indexOf('<SupportRow />'));
    expect(tab.indexOf('<LegalRows />')).toBeLessThan(tab.indexOf('<DeleteAccountRow />'));
  });
});

describe('wiring and UI rules', () => {
  it('is mounted once in Game.tsx', () => {
    expect(here('../Game.tsx').split('<TermsNotice />').length - 1).toBe(1);
  });
  it('the stylesheet sets no cursor and uses no viewport units', () => {
    const css = here('./legal.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/cursor\s*:/);
    expect(css).not.toMatch(/\d(vw|vh)\b/);
  });
});
