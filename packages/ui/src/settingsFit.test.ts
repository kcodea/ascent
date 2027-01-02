/**
 * R-SETTINGS-FIT-01 (owner 2026-10-30: "i need the settings menu to be contained within the bounds of my screen without
 * scrolling", "its when i have advanced controls selected, it pushes everythign down"). Settings is split into tabs, one
 * on screen at a time, and the four volumes are always shown, so nothing folds open and pushes the rest down.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, 'partyHome/pages/PhSettings.tsx'), 'utf8');

describe('the Settings page fits the screen', () => {
  it('the sections are tabs, and only the picked tab is drawn', () => {
    for (const [id, tab] of [['game', 'GameTab'], ['audio', 'AudioTab'], ['video', 'VideoTab'], ['cosmetics', 'CosmeticsTab'], ['social', 'SocialTab'], ['keys', 'KeybindsTab'], ['account', 'AccountTab']]) {
      expect(src, id).toMatch(new RegExp(`\\{tab === '${id}' && <${tab}`));
    }
  });
  it('the four volumes are all shown: no fold', () => {
    for (const label of ['Master', 'Game sounds', 'Music', 'Announcer']) expect(src, label).toContain(`<AudioRow label="${label}"`);
    expect(src).not.toMatch(/Advanced Controls(?!" fold)/);
  });
});
