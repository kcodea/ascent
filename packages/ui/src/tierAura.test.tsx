// @vitest-environment jsdom
/**
 * THE TIER AURA (owner 2026-12-02, R-TIER-AURA-01): "a faint glow behind the level medallion at level 5, that increases
 * at level six with some faint motes that float up, and is amplified and more prismatic (our ancient rarity colors) at
 * tier 7", modelled on the pack-opening rip glow and its motes. It lives only where the tier shield is drawn (never on a
 * board), behind the shield and behind the shop's ice, and animates transform / opacity only.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mount, type Mounted } from './renderedText.mount';
import { Card, type CardView } from './Card';

const view = (over: Partial<CardView> = {}): CardView => ({
  name: 'Test', cardId: 'ce3_seer', tribe: 'neutral', attack: 2, health: 2, keywords: [], text: '', tier: 3, baseAttack: 2, baseHealth: 2, ...over,
} as CardView);

let m: Mounted | null = null;
afterEach(() => { m?.unmount(); m = null; });
const q = (sel: string): Element[] => [...m!.container.querySelectorAll(sel)];

describe('the tier aura', () => {
  it('tiers 1 to 4 have none', () => {
    for (const tier of [1, 2, 3, 4]) {
      m = mount(<Card card={view({ tier })} />);
      expect(q('.tieraura'), `tier ${tier}`).toHaveLength(0);
      m.unmount(); m = null;
    }
  });

  it('tier 5: a faint glow and no motes', () => {
    m = mount(<Card card={view({ tier: 5 })} />);
    const aura = q('.tieraura');
    expect(aura).toHaveLength(1);
    expect(aura[0]!.getAttribute('data-tier')).toBe('5');
    expect(aura[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(q('.tieraura .ta-glow')).toHaveLength(1);
    expect(q('.tieraura .ta-mote')).toHaveLength(0);
    expect(q('.tieraura .ta-prism')).toHaveLength(0);
  });

  it('tier 6: a stronger glow with motes rising', () => {
    m = mount(<Card card={view({ tier: 6 })} />);
    expect(q('.tieraura .ta-glow')).toHaveLength(1);
    expect(q('.tieraura .ta-mote').length).toBeGreaterThanOrEqual(4);
    expect(q('.tieraura .ta-prism')).toHaveLength(0);
  });

  it('tier 7: amplified, prismatic, more motes than tier 6', () => {
    m = mount(<Card card={view({ tier: 6 })} />);
    const six = q('.tieraura .ta-mote').length;
    m.unmount();
    m = mount(<Card card={view({ tier: 7 })} />);
    expect(q('.tieraura .ta-prism')).toHaveLength(1);
    expect(q('.tieraura .ta-mote').length).toBeGreaterThan(six);
  });

  // owner 2026-12-02: "lets amplify the glow effects by 100% on tiers 5 6 7". A second copy of the glow ADDS its light
  // (mix-blend-mode: plus-lighter), which doubles the glow even where its opacity is already at 1.
  it('every aura tier doubles its glow with an additive second copy', () => {
    for (const tier of [5, 6, 7]) {
      m = mount(<Card card={view({ tier })} />);
      expect(q('.tieraura .ta-boost'), `tier ${tier}`).toHaveLength(1);
      m.unmount(); m = null;
    }
  });

  // owner 2026-12-02: "i want the motes from t6 to be constantly streaming". Every mote starts mid-flight (a delay of
  // zero or less), and their starts are spread through the cycle so one is always rising.
  it('the motes stream from the moment the card appears, with no gap in the cycle', () => {
    for (const tier of [6, 7]) {
      m = mount(<Card card={view({ tier })} />);
      const motes = q('.tieraura .ta-mote') as HTMLElement[];
      expect(motes.length, `tier ${tier}`).toBeGreaterThanOrEqual(8);
      const phases = motes.map((el) => {
        const d = parseFloat(el.style.getPropertyValue('--d')), t = parseFloat(el.style.getPropertyValue('--t'));
        expect(d, `tier ${tier} delay`).toBeLessThanOrEqual(0);
        return ((-d / t) % 1 + 1) % 1;
      }).sort((a, b) => a - b);
      // the largest gap between consecutive phases (wrapping) is under a quarter of the cycle
      const gaps = phases.map((p, i) => (i + 1 < phases.length ? phases[i + 1]! : phases[0]! + 1) - p);
      expect(Math.max(...gaps), `tier ${tier}`).toBeLessThan(0.25);
      m.unmount(); m = null;
    }
  });

  // owner 2026-12-02: "can we have the motes also billow out to the left and right of the shield and then travel
  // upwards?" Each mote has a side (-1 left, +1 right) and an outward reach; both sides are used.
  it('the motes billow out to both sides before they rise', () => {
    m = mount(<Card card={view({ tier: 6 })} />);
    const motes = q('.tieraura .ta-mote:not(.up)') as HTMLElement[];
    const sides = motes.map((el) => Number(el.style.getPropertyValue('--s')));
    for (const s of sides) expect([-1, 1]).toContain(s);
    expect(sides.filter((s) => s < 0).length).toBeGreaterThan(motes.length / 3);
    expect(sides.filter((s) => s > 0).length).toBeGreaterThan(motes.length / 3);
    for (const el of motes) expect(parseFloat(el.style.getPropertyValue('--o'))).toBeGreaterThan(0);
  });

  // owner 2026-12-02: "now include motes that stream from the top like before". A second stream (`.up`) rises straight
  // from the top of the shield alongside the side billow, its starts spread through its own cycle.
  it('a second stream rises from the top of the shield', () => {
    for (const tier of [6, 7]) {
      m = mount(<Card card={view({ tier })} />);
      const up = q('.tieraura .ta-mote.up') as HTMLElement[];
      expect(up.length, `tier ${tier}`).toBeGreaterThanOrEqual(5);
      for (const el of up) expect(parseFloat(el.style.getPropertyValue('--d'))).toBeLessThanOrEqual(0);
      expect(q('.tieraura .ta-mote:not(.up)').length, `tier ${tier} billow`).toBeGreaterThanOrEqual(8);
      m.unmount(); m = null;
    }
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles.css'), 'utf8');
    expect(css).toMatch(/\.tieraura \.ta-mote\.up \{[^}]*animation:\s*tieraura-rise-up /);
  });

  it('the rise keyframes push sideways by the mote\'s side and reach', () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles.css'), 'utf8');
    const rise = /@keyframes tieraura-rise \{([\s\S]*?\})\s*\}/.exec(css)![1]!;
    expect(rise).toContain('var(--s)');
    expect(rise).toContain('var(--o)');
  });

  it('never on a board', () => {
    m = mount(<Card card={view({ tier: 7 })} onBoard />);
    expect(q('.tieraura')).toHaveLength(0);
  });

  it('sits after the shield, so anything anchored on the first .tierbadge still finds the shield', () => {
    m = mount(<Card card={view({ tier: 7 })} />);
    expect(m.container.querySelector('.tierbadge')!.className).toContain('tiershield');
  });
});

describe('the tier aura stylesheet', () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles.css'), 'utf8');
  const zOf = (sel: string): number => {
    const at = css.indexOf(`${sel} {`);
    expect(at, sel).toBeGreaterThan(-1);
    return Number(/z-index:\s*(\d+)/.exec(css.slice(at, css.indexOf('}', at)))![1]);
  };

  it('animates transform and opacity only (performance north star)', () => {
    const frames = [...css.matchAll(/@keyframes (tieraura-[\w-]+) \{([\s\S]*?\})\s*\}/g)];
    expect(frames.length).toBeGreaterThanOrEqual(3);
    for (const [, name, body] of frames) {
      const props = [...body!.matchAll(/([\w-]+)\s*:/g)].map((p) => p[1]);
      for (const p of props) expect(['transform', 'opacity', 'translate', 'rotate', 'scale'], `${name}: ${p}`).toContain(p);
    }
  });

  it('is behind the shield, and behind the shop ice when frozen', () => {
    expect(zOf('.card.compact .tierbadge.tieraura')).toBeLessThan(zOf('.card.compact img.tierbadge.tiershield'));
    expect(zOf('[data-zone="tavern"].frozen .card .tierbadge.tieraura')).toBeLessThan(9);
  });

  it('the boost copy is the glow, added on top', () => {
    expect(css).toMatch(/\.tieraura \.ta-glow, \.tieraura \.ta-boost \{/);
    expect(css).toMatch(/\.tieraura \.ta-boost \{[^}]*mix-blend-mode:\s*plus-lighter/);
  });

  it('stops moving for reduced motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^}]*\.tieraura[^{]*\{[^}]*animation:\s*none/);
  });
});
