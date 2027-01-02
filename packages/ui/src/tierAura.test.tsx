// @vitest-environment jsdom
/**
 * THE TIER AURA (owner 2026-12-02, R-TIER-AURA-01): "a faint glow behind the level medallion at level 5, that increases
 * at level six with some faint motes that float up, and is amplified and more prismatic (our ancient rarity colors) at
 * tier 7", modelled on the pack-opening rip glow and its motes. It lives only where the tier shield is drawn (never on a
 * board), behind the shield and behind the shop's ice. STATIC since 2026-12-16 (owner: "Go to static").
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

  it('tier 6: a stronger glow, no motes', () => {
    m = mount(<Card card={view({ tier: 6 })} />);
    expect(q('.tieraura .ta-glow')).toHaveLength(1);
    expect(q('.tieraura .ta-mote')).toHaveLength(0);
    expect(q('.tieraura .ta-prism')).toHaveLength(0);
  });

  it('tier 7: amplified and prismatic, no motes', () => {
    m = mount(<Card card={view({ tier: 7 })} />);
    expect(q('.tieraura .ta-prism')).toHaveLength(1);
    expect(q('.tieraura .ta-mote')).toHaveLength(0);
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

  // Owner 2026-12-16, after the before/after test (18.9% late Shop frames moving, 12.4% static): "Go to static".
  it('a card\'s glow never moves and never takes its own layer (performance north star)', () => {
    const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*\.tieraura[^{}]*)\{([^{}]*)\}/g)].filter(([, sel]) => !sel!.includes('.ta-mote'));
    expect(rules.length).toBeGreaterThan(8);
    for (const [, sel, body] of rules) expect(body, sel!.trim()).not.toMatch(/animation|will-change/);
    expect(css).toMatch(/\.tieraura \.ta-glow, \.tieraura \.ta-boost \{[^}]*opacity:\s*var\(--ta-still\)/);
    // A rule that moves the light is the gems' alone: the Summary gem and the End Combat gem (R-GEM-STATES-01), one rule.
    expect(css).toMatch(/:is\(\.sumgem-aura, \.etb-aura\) :is\(\.ta-glow, \.ta-boost\) \{[^}]*animation:\s*tieraura-breathe/);
    expect(css.match(/animation:\s*tieraura-breathe/g)).toHaveLength(1);
  });

  it('each tier holds the middle of the breath it used to have', () => {
    const still = (sel: string): number => Number(/--ta-still:\s*([\d.]+)/.exec(css.slice(css.indexOf(`${sel} {`)))![1]);
    expect(still('.card.compact .tierbadge.tieraura')).toBe(0.64);
    expect(still('.card.compact .tierbadge.tieraura[data-tier="6"]')).toBe(0.78);
    expect(still('.card.compact .tierbadge.tieraura[data-tier="7"]')).toBe(0.52);
  });

  it('is behind the shield, and behind the shop ice when frozen', () => {
    expect(zOf('.card.compact .tierbadge.tieraura')).toBeLessThan(zOf('.card.compact img.tierbadge.tiershield'));
    expect(zOf('[data-zone="tavern"].frozen .card .tierbadge.tieraura')).toBeLessThan(9);
  });

  it('the boost copy is the glow, added on top', () => {
    expect(css).toMatch(/\.tieraura \.ta-glow, \.tieraura \.ta-boost \{/);
    expect(css).toMatch(/\.tieraura \.ta-boost \{[^}]*mix-blend-mode:\s*plus-lighter/);
  });
});
