// R-PH-CENTRE-01 (owner 2026-12-08: "center the play etc and all the ui elements so it's not offset by the right"): Play sits at
// the middle of the screen, and the pages and the home's stage sit under it. The layout is CSS, so this reads the sheets: the
// top bar has no spacer column for the docked panel, a page holds the rail's width on both sides, and the home's stage holds the
// panel's and the rail's width on both sides.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const shell = css('./shell.css');
const rail = css('./rail.css');
const home = css('../partyHome.css');

describe('R-PH-CENTRE-01: the menus are centred on the screen', () => {
  it('the top bar is brand | Play | wallet with equal sides, and no spacer column', () => {
    const cols = [...`${shell}\n${rail}`.matchAll(/\.ph-top \{ grid-template-columns: ([^;]+);/g)].map((m) => m[1]);
    expect(cols.length).toBeGreaterThan(0);
    for (const c of cols) expect(c).toBe('minmax(0, 1fr) auto minmax(0, 1fr)');
    // The light behind Play is centred on the bar.
    expect(shell).toContain('.ph-top::before { left: calc(50% - 240 * var(--phu));');
    expect(`${shell}\n${rail}`).not.toMatch(/\.ph-top::before \{ left: calc\(\(100% -/);
  });

  it('a page holds the rail\'s width on both sides', () => {
    expect(rail).toMatch(/\.ph-bookpage \{ padding-right: var\(--ph-rail-w\) !important; padding-left: var\(--ph-rail-w\) !important;/);
  });

  it('the home\'s mode tabs and stage span the window with the panel and the rail held on both sides', () => {
    expect(home).toContain('.ph > :is(.ph-modes, .ph-stage) { grid-column: 1 / -1; margin-inline: calc(var(--fw) + var(--ph-rail-w, 0px)); }');
    expect(`${home}\n${rail}`).not.toMatch(/\.phk-dialog \{ padding-right/);
    // Spanning every column needs explicit rows, or auto-placement drops both below the side panel (hit 2026-12-08).
    expect(home).toContain('.ph > .ph-modes { grid-row: 2; }');
    expect(home).toContain('.ph > .ph-stage { grid-row: 3; }');
  });
});
