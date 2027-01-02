import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// R-AIM-HOVER-01 (owner 2026-11-13): while a card effect waits for its target, the minions show no hover, the same
// as under a targeted spell drag.
const css = readFileSync(join(__dirname, 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const recruit = readFileSync(join(__dirname, 'Recruit.tsx'), 'utf8');

describe('no card hover while a card effect is aimed', () => {
  it('the warband and Shop minions take no pointer while the aim is open', () => {
    expect(css).toMatch(/body\.aimpick \.zone\[data-zone='warband'\] \.card,\s*body\.aimpick \.zone\[data-zone='tavern'\] \.card \{ pointer-events: none; \}/);
  });
  it('the flag is on exactly for the life of the aim, set by the effect that owns the aim listeners', () => {
    const start = recruit.indexOf("window.addEventListener('pointerdown', pick);");
    const body = recruit.slice(start, recruit.indexOf('}, [pendingTarget, timeUp, dispatch, inCombat, run.board, captureCoalesce, viewing]);', start));
    expect(body).toContain("document.body.classList.add('aimpick');");
    expect(body).toContain("document.body.classList.remove('aimpick');");
    expect(recruit.split("classList.add('aimpick')").length).toBe(2); // nowhere else turns it on
  });
  it('the aim does not need the cards to take the pointer: it picks from cached rects on window listeners', () => {
    expect(recruit).toContain("const boardRects = createAimRectCache('[data-zone=\"warband\"] .row .card[data-uid]');");
    expect(recruit).toContain("window.addEventListener('pointerdown', pick);");
  });
  it('nothing keys on the hand, and no rule under the flag reaches a whole subtree', () => {
    const rules = css.match(/[^{}]*\.aimpick[^{}]*\{/g) ?? [];
    expect(rules).toHaveLength(1);
    expect(rules[0]).not.toMatch(/\*|hand/);
  });
});

// R-AIM-PREVIEW-01 (owner 2027-01-01): under a hero power or Equipment aim the hover preview is the one card, never its
// supporting cards or keyword boxes, and the pointer is drawn over it.
describe('the hover preview while a hero power or Equipment is aimed', () => {
  const card = readFileSync(join(__dirname, 'Card.tsx'), 'utf8');
  it('hides everything but the hovered card, and keeps it so after the click', () => {
    const hidden = css.match(/body\.aimpower \.cardref \.kwdefs,[^{}]*\{ display: none; \}/)?.[0] ?? '';
    for (const at of ['body.aimpower .cardref', '.cardref.solo']) expect(hidden).toContain(`${at} .kwdefs`);
    expect(hidden).toContain('body.aimpower .cardref-inner > .card ~ .card');
    expect(hidden).toContain('.cardref.solo .cardref-inner > .card ~ .card');
    expect(hidden).toContain('body.aimpower .cardref.refsonly');
    expect(card).toContain("setRefSolo(document.body.classList.contains('aimpower'));");
  });
  it('the flag lives exactly as long as the aim', () => {
    const start = recruit.indexOf('const disarm = ()');
    const body = recruit.slice(start, recruit.indexOf('}, [heroArmed, equipArmed, equipFirstUid', start));
    expect(body).toContain("document.body.classList.add('aimpower');");
    expect(body).toContain("document.body.classList.remove('aimpower');");
    expect(recruit.split("classList.add('aimpower')").length).toBe(2);
  });
  it('the gold pointer is drawn over the preview', () => {
    const hard = readFileSync(join(__dirname, 'hardAim/hardAim.css'), 'utf8');
    const z = (s: string, re: RegExp): number => Number(s.match(re)?.[1]);
    expect(z(hard, /\.hardaim\[data-look='hero'\] \{ z-index: (\d+)/)).toBeGreaterThan(z(css, /\.cardref \{\s*position: fixed; z-index: (\d+)/));
  });
});
