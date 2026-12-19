/** TRIBE-COLOURED QUEST FX (owner 2026-11-30): the palette comes from the game's own tribe colours, every tribe gets
 *  one, Neutral and All-types keep the gold, and every tribe's light is bright enough to read on the tan board. */
import { describe, expect, it } from 'vitest';
import { Texture } from 'pixi.js';
import { TRIBES, type Tribe } from '@game/core';
import { TRIBE_COLOR_DEFAULTS } from '../tribeColorConfig';
import { paletteForHex, questTribe } from './questPalette';
import { AMBER, GOLD, HOT, QuestScene } from './questFxScene';
import type { QuestFxTextures } from './questFxTextures';

const lum = (c: number): number => (0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255)) / 255;
const E = Texture.EMPTY;
const tex = (): QuestFxTextures => ({ glow: E, star: E, shade: E, drop: E, rim: E, emblem: E, emblemWhite: E, sheen: [E, E, E, E, E, E], shard: [E, E, E, E], shock: [E, E], smoke: [E, E, E], spark: E, flare: E, lens: E, edge: E, markW: 224, markH: 400, glyphH: 332 });

describe('tribe-coloured Quest FX', () => {
  it('Neutral and All-types keep the gold; a dual-tribe minion wears its first tribe; every other tribe has its colour', () => {
    expect(questTribe({ tribe: 'neutral' })).toBeNull();
    expect(questTribe({ tribe: 'demon', universalTribe: true })).toBeNull();
    expect(questTribe({ tribe: 'demon' })).toBe('demon');
    for (const t of TRIBES.filter((x) => x !== 'neutral')) expect(questTribe({ tribe: t as Tribe })).toBe(t);
  });
  it('every tribe colour becomes LIGHT that reads on the tan board (dark hues are lifted, never muddy)', () => {
    for (const t of TRIBES.filter((x) => x !== 'neutral')) {
      const p = paletteForHex(TRIBE_COLOR_DEFAULTS[t]);
      expect(lum(p.hot), t).toBeGreaterThan(0.8);
      expect(lum(p.gold), t).toBeGreaterThan(0.45);
      expect(lum(p.amber), t).toBeGreaterThan(0.3);
    }
  });
  it('setPalette recolours light only: the emblem gold and its sheen keep their tints, and null restores the authored gold', () => {
    const s = new QuestScene(tex(), 'complete', 1);
    const sprites = (c: { children: unknown[] }): { tint: number; texture: Texture }[] => c.children.flatMap((ch) => ('children' in (ch as object) && (ch as { children: unknown[] }).children.length ? sprites(ch as { children: unknown[] }) : [ch as { tint: number; texture: Texture }]));
    const before = sprites(s.over).map((x) => x.tint);
    s.setPalette(null, paletteForHex(TRIBE_COLOR_DEFAULTS.demon));
    const after = sprites(s.over).map((x) => x.tint);
    expect(after.some((c, i) => c !== before[i])).toBe(true);
    expect(after.filter((c) => c === GOLD || c === AMBER).length).toBe(0);
    expect(after.filter((c) => c === HOT).length).toBe(6); // the six sheen frames on the gold metal
    s.setPalette(null, null);
    expect(sprites(s.over).map((x) => x.tint)).toEqual(before);
  });
});
