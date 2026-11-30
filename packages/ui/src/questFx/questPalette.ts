import type { CardDef, Tribe } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { hexToNum } from '../heroAttack/easing';
import { getTribeColorConfig } from '../tribeColorConfig';

/**
 * TRIBE-COLOURED QUEST FX (owner 2026-11-30: "can you also make the animation assets colored based on their tribe?").
 *
 * The scenes are authored in one warm palette (white-hot core, gold, amber, blaze, a deep amber, a cool accent). For a
 * minion of a tribe, each of those is replaced by the same ROLE in the tribe's hue: the game's own tribe colour
 * (`tribeColorConfig.ts`, the `--t-<tribe>` tokens every card uses), never a new palette. Because the scenes draw LIGHT
 * on a tan board, each role is built from the hue at a fixed lightness and at least a set saturation, so a dark tribe
 * colour (Demon's violet, Mech's indigo, Undead's teal) becomes a bright saturated light, not a muddy dark one. A hue
 * with no colour in it (Dragon's white) gets light in shades of white with a faint cool cast.
 *
 * Neutral and All-types keep the authored gold (null palette). A dual-tribe minion uses its first tribe.
 * The emblem's gold metal, its sheen and the shards (pieces of the emblem) are never recoloured: only light is.
 */
export interface QuestPalette { hot: number; gold: number; amber: number; blaze: number; deep: number; cool: number; dust: number }

const hsl = (h: number, s: number, l: number): number => {
  const k = (n: number): number => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
};
const lum = (c: number): number => (0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255)) / 255;
function toHsl(c: number): [number, number, number] {
  const r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

/** The light palette for a tribe colour (`#rrggbb`). */
export function paletteForHex(hex: string): QuestPalette {
  const [h0, s0] = toHsl(hexToNum(hex));
  // A hue with no colour (Dragon's white): light in whites with a faint cool cast.
  const grey = s0 < 0.12;
  const h = grey ? 225 : h0, s = grey ? 0.35 : Math.max(s0, 0.65);
  // Each role at its lightness, raised until it is at least as LUMINOUS as the role needs (blue and violet hues are
  // dark for their lightness: Mech's indigo at the same lightness as Dwarf's gold reads half as bright).
  const role = (sat: number, l0: number, minLum: number): number => {
    let l = l0, c = hsl(h, sat, l);
    while (lum(c) < minLum && l < 0.95) { l += 0.02; c = hsl(h, sat, l); }
    return c;
  };
  return {
    hot: role(grey ? 0.4 : s, 0.93, 0.82),
    gold: role(s, grey ? 0.9 : 0.7, 0.52),
    amber: role(s, grey ? 0.84 : 0.6, 0.38),
    blaze: role(s, grey ? 0.76 : 0.52, 0.3),
    deep: role(s, grey ? 0.6 : 0.4, 0.16),
    cool: hsl(h, grey ? 0.25 : s * 0.6, 0.9),
    dust: hsl(h, grey ? 0.2 : Math.min(0.5, s), 0.88),
  };
}

/** The tribe whose colour a card's Quest FX wear: null = the authored gold (Neutral, All-types, unknown). */
export function questTribe(card: Pick<CardDef, 'tribe' | 'universalTribe'> | undefined): Tribe | null {
  if (!card || card.universalTribe || card.tribe === 'neutral') return null;
  return card.tribe; // a dual-tribe minion: its first tribe
}

/** The palette for a card id (null = gold). */
export function questPaletteOf(cardId: string | undefined): QuestPalette | null {
  const t = questTribe(cardId ? CARD_INDEX[cardId] : undefined);
  if (!t) return null;
  const hex = getTribeColorConfig()[t];
  return hex ? paletteForHex(hex) : null;
}
