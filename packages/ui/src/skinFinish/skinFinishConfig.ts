/**
 * SKIN FINISH: what a FINISH is. A finish is a named look for a minion skin's art (owner 2026-12-02: "putting holographic
 * sheen over specific minion cosmetics", "something more like a real pokemon holo card", then 2026-12-04: "build the
 * finish studio. my initial goal will be to create a couple of finishes and apply 1 of each minion cosmetic").
 *
 * A look is a flat bag of numbers and named choices. `lookVars` turns one into the `--sf-*` custom properties and
 * `data-sf-*` attributes that skinFinish.css / skinFinishHolo.css read from the card's own `.sf` element, so every card
 * carries its own finish and two cards with different finishes can sit side by side.
 */
import type { CSSProperties } from 'react';

export const SF_HOLO_STYLES = ['pearl', 'gold', 'opal', 'rainbow', 'aurora'] as const;
/** What colour the glitter flecks are (owner 2026-12-05: "select from different colors, rainbow, white, etc"). */
export const SF_GLITTER_COLORS = ['rainbow', 'white', 'gold', 'pink', 'ice', 'aurora'] as const;
export const SF_BLENDS = ['screen', 'color-dodge', 'overlay', 'soft-light', 'hard-light', 'plus-lighter'] as const;
export const SF_AREAS = ['all', 'highlights', 'subject', 'background'] as const;
export const SF_MOTIONS = ['both', 'drift', 'pointer', 'still'] as const;
export const SF_GLOSS_MOTIONS = ['pointer', 'sweep'] as const;
export const SF_SHAPES = ['pixel', 'star'] as const;

export interface FinishLook {
  // THE CARD HOLO: rainbow bars that run with the pointer, glitter flecks, a glare spot
  pk: number;
  pkBlend: (typeof SF_BLENDS)[number];
  /** Where the rainbow and glitter show: all, the bright paint, the subject only, or the background only. */
  pkArea: (typeof SF_AREAS)[number];
  /** How far the rainbow runs across the art as the pointer crosses it. */
  pkTravel: number;
  pkBand: number;
  pkAngle: number;
  pkContrast: number;
  /** 0..1 is how visible the flecks are; past 1 they also get brighter (owner 2026-12-05: "increase the glitter effect
   *  more intensely"). */
  glitter: number;
  glitterColor: (typeof SF_GLITTER_COLORS)[number];
  glitterSize: number;
  glare: number;
  glareBlend: (typeof SF_BLENDS)[number];
  glareSize: number;
  // THE SOFT FOIL WASH (pearl / gold / opal / rainbow bands)
  holo: number;
  holoStyle: (typeof SF_HOLO_STYLES)[number];
  holoBlend: (typeof SF_BLENDS)[number];
  holoArea: (typeof SF_AREAS)[number];
  /** drift = a slow sway on its own; pointer = leans with the pointer over the card; both; still. */
  holoMotion: (typeof SF_MOTIONS)[number];
  holoSpeed: number;
  holoAngle: number;
  holoBand: number;
  /** AURORA only: how far its colours slide through the wisps as the card tilts. */
  holoShift: number;
  // THE GLOSS BAND, and how brightly the art's edges catch it
  gloss: number;
  /** Follows the pointer (there only while hovered), or a timed sweep. */
  glossMotion: (typeof SF_GLOSS_MOTIONS)[number];
  glossBlend: (typeof SF_BLENDS)[number];
  glossCycle: number;
  glossWidth: number;
  edge: number;
  // EMBOSS
  emboss: number;
  embossBlend: (typeof SF_BLENDS)[number];
  // SPARKLES
  sparkle: number;
  sparkleCount: number;
  sparkleShape: (typeof SF_SHAPES)[number];
  sparkleSize: number;
  sparkleSpeed: number;
}
export type LookKey = Extract<keyof FinishLook, string>;

/** The base every finish starts from: the Classic holo (foil on the background, the subject matte). */
export const SF_BASE_LOOK: FinishLook = {
  pk: 0.55, pkBlend: 'color-dodge', pkArea: 'background', pkTravel: 35, pkBand: 1.8, pkAngle: 110, pkContrast: 1.5,
  glitter: 0.8, glitterColor: 'rainbow', glitterSize: 45, glare: 0.55, glareBlend: 'overlay', glareSize: 130,
  holo: 0, holoStyle: 'gold', holoBlend: 'overlay', holoArea: 'all', holoMotion: 'pointer', holoSpeed: 3.5, holoAngle: 139, holoBand: 0.75, holoShift: 40,
  gloss: 0.3, glossMotion: 'pointer', glossBlend: 'overlay', glossCycle: 8, glossWidth: 26, edge: 0.4,
  emboss: 0, embossBlend: 'hard-light',
  sparkle: 0, sparkleCount: 12, sparkleShape: 'star', sparkleSize: 0.75, sparkleSpeed: 2.5,
};

/** Each named choice's options, and each number's range (the Studio's sliders and the save's validation share these). */
export const SF_CHOICES: Readonly<Partial<Record<LookKey, readonly string[]>>> = {
  pkBlend: SF_BLENDS, pkArea: SF_AREAS, glitterColor: SF_GLITTER_COLORS, glareBlend: SF_BLENDS, holoStyle: SF_HOLO_STYLES, holoBlend: SF_BLENDS, holoArea: SF_AREAS,
  holoMotion: SF_MOTIONS, glossMotion: SF_GLOSS_MOTIONS, glossBlend: SF_BLENDS, embossBlend: SF_BLENDS, sparkleShape: SF_SHAPES,
};
export const SF_RANGES: Readonly<Partial<Record<LookKey, readonly [min: number, max: number, step: number]>>> = {
  pk: [0, 1, 0.01], pkTravel: [0, 60, 1], pkBand: [0.3, 4, 0.05], pkAngle: [0, 180, 1], pkContrast: [0.6, 3, 0.05],
  glitter: [0, 3, 0.01], glitterSize: [12, 120, 1], glare: [0, 1, 0.01], glareSize: [30, 260, 2],
  holo: [0, 1, 0.01], holoSpeed: [1.5, 20, 0.5], holoAngle: [0, 180, 1], holoBand: [0.4, 3, 0.05], holoShift: [0, 60, 1],
  gloss: [0, 1, 0.01], glossCycle: [1.5, 14, 0.5], glossWidth: [8, 120, 1], edge: [0, 1, 0.01],
  emboss: [0, 1, 0.01],
  sparkle: [0, 1, 0.01], sparkleCount: [0, 12, 1], sparkleSize: [0.3, 3, 0.05], sparkleSpeed: [0.6, 8, 0.1],
};

/** How many sparkles a card mounts (the count knob shows the first N). */
export const SF_SPARK_MAX = 12;

/** A stored look laid over the base: an older file missing a newer knob, or a bad value, falls back to the base's. */
export function completeLook(partial: Partial<FinishLook> | null | undefined): FinishLook {
  const out: Record<string, unknown> = { ...SF_BASE_LOOK };
  if (!partial || typeof partial !== 'object') return out as unknown as FinishLook;
  for (const key of Object.keys(SF_BASE_LOOK) as LookKey[]) {
    const v = (partial as Record<string, unknown>)[key];
    const choices = SF_CHOICES[key], range = SF_RANGES[key];
    if (choices) { if (typeof v === 'string' && choices.includes(v)) out[key] = v; }
    else if (range && typeof v === 'number' && Number.isFinite(v)) out[key] = Math.min(range[1], Math.max(range[0], v));
  }
  return out as unknown as FinishLook;
}

export interface LookAttrs { style: CSSProperties; data: Record<string, string> }

/** A look as the custom properties and data attributes its card's `.sf` element carries. */
export function lookVars(l: FinishLook): LookAttrs {
  // a finish at zero is not drawn at all (no layer, no animation)
  const off: string[] = [];
  if (l.pk <= 0) off.push('pk');
  if (l.glitter <= 0) off.push('glit');
  if (l.glare <= 0) off.push('glare');
  if (l.holo <= 0) off.push('holo');
  if (l.gloss <= 0) off.push('gloss');
  if (l.edge <= 0) off.push('edge');
  if (l.emboss <= 0) off.push('emboss');
  if (l.sparkle <= 0 || l.sparkleCount <= 0) off.push('spark');
  const style = {
    '--sf-pk-a': l.pk, '--sf-pk-blend': l.pkBlend, '--sf-pk-travel': l.pkTravel, '--sf-pk-band': l.pkBand,
    '--sf-pk-angle': `${l.pkAngle}deg`, '--sf-pk-contrast': l.pkContrast,
    '--sf-glit-a': Math.min(1, l.glitter), '--sf-glit-boost': Math.max(1, l.glitter), '--sf-glit-size': `${l.glitterSize}%`,
    '--sf-glare-a': l.glare, '--sf-glare-blend': l.glareBlend, '--sf-glare-size': l.glareSize,
    '--sf-holo-a': l.holo, '--sf-holo-blend': l.holoBlend, '--sf-holo-speed': `${l.holoSpeed}s`, '--sf-holo-angle': `${l.holoAngle}deg`, '--sf-holo-band': l.holoBand, '--sf-holo-shift': l.holoShift,
    '--sf-gloss-a': l.gloss, '--sf-gloss-blend': l.glossBlend, '--sf-gloss-cycle': `${l.glossCycle}s`, '--sf-gloss-w': `${l.glossWidth}%`,
    '--sf-edge-a': l.edge, '--sf-emboss-a': l.emboss, '--sf-emboss-blend': l.embossBlend,
    '--sf-spark-a': l.sparkle, '--sf-spark-n': l.sparkleCount, '--sf-spark-size': l.sparkleSize, '--sf-spark-speed': l.sparkleSpeed,
  } as CSSProperties;
  return {
    style,
    data: {
      'data-sf-holo': l.holoStyle, 'data-sf-area': l.holoArea, 'data-sf-motion': l.holoMotion, 'data-sf-shape': l.sparkleShape,
      'data-sf-pk-area': l.pkArea, 'data-sf-glit': l.glitterColor, 'data-sf-gloss': l.glossMotion, 'data-sf-off': off.join(' '),
    },
  };
}
