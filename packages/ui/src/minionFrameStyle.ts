/**
 * MINION FRAME STYLE (owner 2026-12-09, R-MINION-FRAME-STYLE-01: "i want to create a setting in the settings menu that
 * allows players to select the old frame options we had before this new version. the ones on 2.30"; then, asked what
 * Classic brings back: "Old frame, today's art"). A player setting, saved on this device, beside Tier medallions.
 *
 *  - `ring`     the thin metal ring with the glass finish (`frames/minion/`), the default
 *  - `classic`  the heavy oval of 0.2.30 (`frames/minion-classic/`, the 0.2.30 images byte for byte)
 *
 * ONLY THE FRAME CHANGES. The art keeps today's size, framing and mirrored edges in both styles; Classic swaps the
 * frame image, its outline mask and inner shadow, and seats them and the tier medallion where 0.2.30 had them
 * (`.card.compact.stdframe.classicframe` in styles.css). Taunt shields and spell frames are the same in both.
 *
 * `Card.tsx` reads it via `useMinionFrameStyle` and puts `classicframe` on the card.
 */
import { useSyncExternalStore } from 'react';
import { publicArt } from './phoneArt';

export const MINION_FRAME_STYLES = ['ring', 'classic'] as const;
export type MinionFrameStyle = (typeof MINION_FRAME_STYLES)[number];

export const MINION_FRAME_STYLE_LABELS: Record<MinionFrameStyle, string> = {
  ring: 'Thin ring',
  classic: 'Classic',
};

/** The settings preview for a style: one silver and one gilded minion, 16:9. */
export function minionFramePreviewFile(style: MinionFrameStyle): string {
  return `frames/minion-preview/${style}.webp`;
}

const KEY = 'ascent.minionFrameStyle';
const listeners = new Set<() => void>();
let current: MinionFrameStyle | null = null;

export function isMinionFrameStyle(v: unknown): v is MinionFrameStyle {
  return typeof v === 'string' && (MINION_FRAME_STYLES as readonly string[]).includes(v);
}

/** The boot preload warms only the default rings, so Classic warms its common frames (one tribe, both metals, plus the
 *  mask and shadows) the moment it is first read or chosen. Two-tribe frames load on first sight, as they always did. */
const CLASSIC_WARM = ['beast', 'celestial', 'demon', 'dragon', 'dwarf', 'kobold', 'mech', 'neutral', 'spirit', 'undead'];
let warmed = false;
function warm(style: MinionFrameStyle): void {
  if (style !== 'classic' || warmed || typeof Image === 'undefined') return;
  warmed = true;
  const files = ['outline.webp', 'shadow-silver.webp', 'shadow-gilded.webp', ...CLASSIC_WARM.flatMap((t) => [`silver-${t}.webp`, `gilded-${t}.webp`])];
  for (const f of files) { const img = new Image(); img.decoding = 'async'; img.src = publicArt(`frames/minion-classic/${f}`); }
}

export function minionFrameStyle(): MinionFrameStyle {
  if (current === null) {
    try { const v = localStorage.getItem(KEY); current = isMinionFrameStyle(v) ? v : 'ring'; } catch { current = 'ring'; }
    warm(current);
  }
  return current;
}

export function setMinionFrameStyle(v: MinionFrameStyle): void {
  current = v;
  warm(v);
  try { if (v === 'ring') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch { /* lasts this session */ }
  for (const l of listeners) l();
}

const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useMinionFrameStyle = (): MinionFrameStyle => useSyncExternalStore(subscribe, minionFrameStyle, minionFrameStyle);
