/**
 * R-ESCSELECT-SCROLL-01 (owner 2026-10-30: "the select dropdown needs a scroll. it causes the entire settings menu to
 * scroll, not just the menu"). A Settings dropdown list has a capped height and scrolls inside itself; it lives in a layer
 * outside the Settings page, so its wheel can never move the page.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'partyHome/kit/kit.css'), 'utf8');

describe('Settings dropdown scrolling', () => {
  it('the list has a capped height and its own scroll', () => {
    const list = /\n\.phk-selectlist \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(list).toMatch(/max-height: calc\(var\(--lvh, 100vh\) \* 0\.5\)/);
    expect(list).toMatch(/overflow-y: auto;/);
  });
});
