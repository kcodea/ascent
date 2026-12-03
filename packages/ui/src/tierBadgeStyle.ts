/**
 * TIER MEDALLION STYLE (owner 2026-12-03, R-TIER-BADGE-STYLE-01: "we are going to create medallion options for players to
 * select from in the settings menu"). A player setting, saved on this device. It picks which art draws a card's tier
 * medallion wherever the medallion shows (the Shop, the hand, Discover, and the Shop warband when Board tier medallions
 * is on). The default is the numbered shield the game shipped with.
 *
 *  - `shield` numbered shields (`frames/tier/`), the default
 *  - `metal`  Metal Numbers: stamped-metal numbered shields, the numbered shield's exact size and seat (`frames/tier-metal/`)
 *  - `orb`    orbs with one glowing pip per tier, winged from Tier 5 (`frames/tier-orb/`)
 *  - `plate`  horizontal plates with one gem per tier (`frames/tier-plate/`)
 *  - `pip`    shields with one glowing pip per tier (`frames/tier-pip/`)
 *
 * Every style has silver and gilded art for Tiers 1 to 7. `Card.tsx` reads it via `useTierBadgeStyle`.
 */
import { useSyncExternalStore } from 'react';
import { tierBadgeFile } from './minionFrame/minionFrame';
import { publicArt } from './phoneArt';

export const TIER_BADGE_STYLES = ['shield', 'metal', 'orb', 'plate', 'pip'] as const;
export type TierBadgeStyle = (typeof TIER_BADGE_STYLES)[number];

export const TIER_BADGE_STYLE_LABELS: Record<TierBadgeStyle, string> = {
  shield: 'Numbered shield',
  metal: 'Metal Numbers',
  orb: 'Orb',
  plate: 'Plate',
  pip: 'Pip shield',
};

/** The settings preview for a style: Tiers 1, 4 and 7, silver over gilded, 16:9. */
export function tierBadgePreviewFile(style: TierBadgeStyle): string {
  return `frames/tier-preview/${style}.webp`;
}

const KEY = 'ascent.tierBadgeStyle';
const listeners = new Set<() => void>();
let current: TierBadgeStyle | null = null;

export function isTierBadgeStyle(v: unknown): v is TierBadgeStyle {
  return typeof v === 'string' && (TIER_BADGE_STYLES as readonly string[]).includes(v);
}

/** The boot preload warms only the default shields (preloadPlan.ts), so a picked style warms its own 14 files once, the
 *  moment it is first read or chosen: the Shop then never fades a medallion in. */
const warmed = new Set<TierBadgeStyle>(['shield']);
function warm(style: TierBadgeStyle): void {
  if (warmed.has(style) || typeof Image === 'undefined') return;
  warmed.add(style);
  for (const golden of [false, true]) for (let t = 1; t <= 7; t++) { const img = new Image(); img.decoding = 'async'; img.src = publicArt(tierBadgeFile(t, golden, style)); }
}

export function tierBadgeStyle(): TierBadgeStyle {
  if (current === null) {
    try { const v = localStorage.getItem(KEY); current = isTierBadgeStyle(v) ? v : 'shield'; } catch { current = 'shield'; }
    warm(current);
  }
  return current;
}

export function setTierBadgeStyle(v: TierBadgeStyle): void {
  current = v;
  warm(v);
  try { if (v === 'shield') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch { /* lasts this session */ }
  for (const l of listeners) l();
}

const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useTierBadgeStyle = (): TierBadgeStyle => useSyncExternalStore(subscribe, tierBadgeStyle, tierBadgeStyle);
