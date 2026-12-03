/**
 * R-TITLE-NO-INHERITED-SHADOW-01 (owner report 2026-12-02, leaderboard rows 4 and down): a gradient-painted title's
 * text is transparent, so a text-shadow inherited from the row's name showed through the letters as a dark smear.
 * The badge's text never inherits one. jsdom does not cascade a real stylesheet, so this pins the rule itself.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(fileURLToPath(new URL('../styles.css', import.meta.url)), 'utf8');

describe('a title badge never inherits a text-shadow (R-TITLE-NO-INHERITED-SHADOW-01)', () => {
  it('styles.css clears text-shadow on every badge text', () => {
    expect(css).toMatch(/\.titlebadge \.tb-text \{ text-shadow: none; \}/);
  });
});
