// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LAYOUT_VARS } from './layoutConfig';

/**
 * R-ROW-CARD-SIZE-01 (owner 2026-12-18): Shop and warband cards (minions, spells, frames) are drawn 5% smaller than the
 * standard card, in the shop and in combat. The trap: `--ccw`, which every part of a card is sized from, is worked out
 * on :root, so a row that only changes `--ch` changes the row's height and no card. Each row must work both widths out.
 */
const read = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
const css = read('./styles.css');
const touch = read('./touchUi.css');
const WIDTH = '--cw: calc(var(--ch-base) * var(--card-scale, 0.81) * 0.752 * var(--row-card-k)); --ccw: calc(var(--cw) * 0.85);';

describe('the Shop and warband rows\' card size (R-ROW-CARD-SIZE-01)', () => {
  for (const [zone, dial] of [['tavern', '--z-shop-s'], ['warband', '--z-wb-s']] as const) {
    it(`${zone}: the row sizes its own cards at 0.95, and the Layout Lab opens on the same value`, () => {
      const rule = css.split('\n').find((l) => l.startsWith(`.zone[data-zone='${zone}'] { position: relative;`));
      expect(rule).toContain(`--row-card-k: var(${dial}, 0.95);`);
      expect(rule).toContain(WIDTH);
      expect(rule, 'the row keeps its height, so it keeps its seat').not.toMatch(/--ch:/);
      expect(LAYOUT_VARS.find((v) => v.cssVar === dial)?.def).toBe(0.95);
    });
  }

  it('a card lifted out of a row keeps the row\'s size, live and in a replay', () => {
    expect(css).toContain(".dragcard.fromshop, .replay-dragghost .ghostcardwrap.fromshop { --row-card-k: var(--z-shop-s, 0.95); }");
    expect(css).toContain(".dragcard.fromboard, .replay-dragghost .ghostcardwrap.fromboard { --row-card-k: var(--z-wb-s, 0.95); }");
    expect(css).toContain(`:is(.dragcard, .replay-dragghost .ghostcardwrap):is(.fromshop, .fromboard) { ${WIDTH} }`);
    expect(read('./Recruit.tsx')).toContain(' from${drag.source}');
  });

  it('the fixed-size pieces (milestone coins, cost coin) shrink with the card', () => {
    expect(css).toMatch(/\.card\.compact \.badge:not\(\[data-milestone='0'\]\) \{ scale: var\(--row-card-k, 1\); \}/);
    expect(css).toContain(':where(.card.compact .cost) { scale: var(--row-card-k, 1); }');
  });

  it('a phone\'s own row size and coin size carry the same 5%', () => {
    expect(touch).toContain('* 0.752 * 1.06 * var(--row-card-k));');
    expect(touch).toContain('.card .cost { scale: calc(1.3 * var(--row-card-k, 1)); }');
  });
});

describe('R-ROW-CARD-GAP-01: the gap between cards', () => {
  it('is 17 px in both rows, and a fight draws both sides in those same rows', () => {
    const css = read('./styles.css');
    for (const [sel, dial] of [[".zone[data-zone='tavern'] .row", '--z-shop-gap'], ['.row.warband', '--z-wb-gap']] as const) {
      expect(LAYOUT_VARS.find((v) => v.cssVar === dial)?.def).toBe(17);
      expect(css).toContain(`${sel} { --row-gap: calc(var(${dial}, 17px) * var(--scale) / 0.745 * var(--gap-tighten, 1)); gap: var(--row-gap); }`);
    }
    const tsx = read('./Recruit.tsx');
    expect(tsx).toMatch(/data-zone="tavern">\s*<div className="row"[^>]*>\s*\{replay \? \([\s\S]{0,120}visibleFrame\.enemy/);
    expect(tsx).toMatch(/<div className="row warband"[^>]*>\s*\{replay \? \(\s*replay\.visibleFrame\.player/);
  });
});
