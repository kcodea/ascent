// @vitest-environment jsdom
/**
 * THE MINION FRAME STYLE SETTING (owner 2026-12-09, R-MINION-FRAME-STYLE-01): the thin ring (default) or the Classic
 * oval of 0.2.30. Classic changes the frame only; the art is today's in both.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';
import { Card, type CardView } from './Card';
import { MINION_FRAME_STYLES, minionFramePreviewFile, minionFrameStyle, setMinionFrameStyle } from './minionFrameStyle';
import { splitPublicArt } from './preloadPlan';

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(HERE, '../../../apps/web/public');
const css = readFileSync(join(HERE, 'styles.css'), 'utf8');

const view = (over: Partial<CardView> = {}): CardView => ({
  name: 'Test', cardId: 'kennel', tribe: 'beast', attack: 1, health: 5, keywords: [], text: '', tier: 2, baseAttack: 1, baseHealth: 5, ...over,
} as CardView);

let m: Mounted | null = null;
afterEach(() => { m?.unmount(); m = null; setMinionFrameStyle('ring'); });
const card = (): Element => m!.container.querySelector('.card')!;
const frame = (): string => m!.container.querySelector('img.cframe-img')!.getAttribute('src')!;

describe('the minion frame style setting', () => {
  it('defaults to the thin ring and switches every minion live, saved on this device', () => {
    localStorage.removeItem('ascent.minionFrameStyle');
    expect(minionFrameStyle()).toBe('ring');
    m = mount(<Card card={view()} />);
    expect(frame()).toContain('frames/minion/silver-beast.webp');
    expect(card().classList.contains('classicframe')).toBe(false);
    act(() => { setMinionFrameStyle('classic'); });
    expect(frame()).toContain('frames/minion-classic/silver-beast.webp');
    expect(card().classList.contains('classicframe')).toBe(true);
    expect(localStorage.getItem('ascent.minionFrameStyle')).toBe('classic');
    act(() => { setMinionFrameStyle('ring'); });
    expect(frame()).toContain('frames/minion/silver-beast.webp');
    expect(card().classList.contains('classicframe')).toBe(false);
    expect(localStorage.getItem('ascent.minionFrameStyle')).toBeNull();
  });

  it('a Gilded minion wears the gold Classic oval', () => {
    setMinionFrameStyle('classic');
    m = mount(<Card card={view({ golden: true })} />);
    expect(frame()).toContain('frames/minion-classic/gilded-beast.webp');
  });

  it('Classic changes the frame only: the art, its mirrored edges and its window are the ring\'s', () => {
    m = mount(<Card card={view()} />);
    const art = (): string => m!.container.querySelector('.art')!.innerHTML;
    const ring = art();
    act(() => { setMinionFrameStyle('classic'); });
    expect(art()).toBe(ring);
    // the Classic block re-seats the frame and the tier medallion and never touches an art knob
    const block = css.slice(css.indexOf('/* CLASSIC MINION FRAME'), css.indexOf('/* The oval stays neutral GOLD'));
    expect(block).toContain('.card.compact.stdframe.classicframe { --frameY: 0.03; --tier: 0.8672; }');
    expect(block.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/--fill|--artZoom|--artBoost|--artY|\.art\b/);
  });

  it('Classic seats the frame, its glow, tint and inner shadow on the 0.2.30 box, with its own mask and shadows', () => {
    for (const part of ['cglow', 'cframe-tint', 'cframe-img', 'cinner']) {
      const rule = new RegExp(`\\.card\\.compact\\.stdframe\\.classicframe \\.${part} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
      expect(rule, part).toContain('width: calc(var(--ccw) * 1.6931 * var(--sh));');
      expect(rule, part).toContain('left: calc(var(--ccw) * (0.5 - 0.8465 * var(--sh)));');
      expect(rule, part).toContain('top: calc(var(--ccw) * (0.5 - 1.1191 * var(--sh) + var(--dy) + var(--frameY)));');
    }
    expect(css).toContain(".card.compact.stdframe.classicframe .cglow-rim { -webkit-mask-image: var(--pa-minion-classic-outline-mask, url('/frames/minion-classic/outline.webp?mask'))");
    expect(css).toContain(".card.compact.stdframe.classicframe .cinner {");
    expect(css).toContain("background-image: var(--pa-minion-classic-shadow-silver, url('/frames/minion-classic/shadow-silver.webp'));");
    expect(css).toContain(".card.compact.stdframe.classicframe.golden .cinner { background-image: var(--pa-minion-classic-shadow-gilded, url('/frames/minion-classic/shadow-gilded.webp')); }");
  });

  it('Taunt shields are the same in both styles', () => {
    setMinionFrameStyle('classic');
    m = mount(<Card card={view({ keywords: ['T'] })} />);
    expect(card().classList.contains('classicframe')).toBe(false);
    expect(m.container.innerHTML).not.toContain('minion-classic');
  });

  it('every ring frame has a Classic frame of the same name, and each style has its settings preview', () => {
    const names = (dir: string): string[] => readdirSync(join(PUBLIC, 'frames', dir)).filter((f) => f.endsWith('.webp')).sort();
    expect(names('minion-classic')).toEqual(names('minion'));
    expect(names('minion-classic').length).toBeGreaterThan(90);
    for (const st of MINION_FRAME_STYLES) expect(existsSync(join(PUBLIC, minionFramePreviewFile(st))), st).toBe(true);
  });

  it('the Classic frames are only preloaded for a player who picked Classic', () => {
    const list = ['frames/minion/silver-beast.webp', 'frames/minion-classic/silver-beast.webp'];
    const all = (): string[] => { const s = splitPublicArt(list); return [...s.chrome, ...s.rest]; };
    expect(all().some((u) => u.includes('minion-classic'))).toBe(false);
    setMinionFrameStyle('classic');
    expect(all().some((u) => u.includes('minion-classic'))).toBe(true);
  });

  it('both settings menus carry the picker', () => {
    for (const f of ['EscMenu.tsx', 'partyHome/pages/PhSettings.tsx']) {
      const src = readFileSync(join(HERE, f), 'utf8');
      expect(src, f).toContain('setMinionFrameStyle(st)');
      expect(src, f).toContain('Minion frames');
    }
  });
});
