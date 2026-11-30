/**
 * The Ricochet's textures, painted ONCE per session on 2D canvases and kept (the house method: `heroBlastTextures`,
 * the Arcana and Frost attacks, the Quest FX). The light (glow, spark, streak, ring) is the Blast's own, shared; the
 * only thing painted here is the FRAGMENT: three small faceted stone chips lit from the top left with a bold dark
 * outline (the Quake hero attack's rock recipe, at chip size). Grayscale, so a sprite tints it. Nothing is drawn per play.
 */
import { CanvasSource, Texture } from 'pixi.js';
import { heroBlastTextures } from '../heroBlast/heroBlastTextures';
import type { HeroBlastTextures } from '../heroBlast/heroBlastScene';

export interface RicochetTextures extends HeroBlastTextures {
  /** Stone chips (grayscale): the travelling fragment and the debris. */
  chips: Texture[];
}
/** The chip canvases' size (px); the chip itself fills about 80 % of it. */
export const CHIP_D = 40;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}
const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

/** A stone chip: an irregular 5 to 6 sided shard, a lit face, a shadow face, a warm rim on the lit edge, a dark outline. */
function paintChip(D: number, seed: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g;
  let s = seed;
  const rnd = (): number => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const n = 5 + (seed % 2);
  const cx = D / 2, cy = D / 2, R = D * 0.38;
  // A shard, not a pebble: one axis longer than the other.
  const sx = 1.12, sy = 0.82;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.7;
    const r = R * (0.62 + rnd() * 0.38);
    return { x: cx + Math.cos(a) * r * sx, y: cy + Math.sin(a) * r * sy };
  });
  const path = (): void => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); };
  path(); g.fillStyle = '#a39a90'; g.fill();
  g.save(); path(); g.clip();
  g.fillStyle = '#efe9e0';
  g.beginPath(); g.moveTo(cx - R * 1.4, cy - R * 1.4); g.lineTo(cx + R * 0.6, cy - R * 1.4); g.lineTo(cx + R * 0.1, cy + R * 0.05); g.lineTo(cx - R * 1.4, cy + R * 0.35); g.closePath(); g.fill();
  g.fillStyle = '#51483f';
  g.beginPath(); g.moveTo(cx + R * 1.4, cy - R * 0.1); g.lineTo(cx + R * 1.4, cy + R * 1.4); g.lineTo(cx - R * 0.5, cy + R * 1.4); g.lineTo(cx + R * 0.1, cy + R * 0.05); g.closePath(); g.fill();
  // A little painted grain.
  for (let i = 0; i < 10; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.22)';
    g.fillRect(cx - R + rnd() * R * 2, cy - R + rnd() * R * 2, 1.5, 1.5);
  }
  g.restore();
  g.save(); path(); g.clip();
  g.strokeStyle = 'rgba(255,246,226,0.85)'; g.lineWidth = D * 0.08;
  g.beginPath(); let first = true;
  for (const p of pts) { if (p.x < cx + R * 0.2 && p.y < cy + R * 0.2) { if (first) { g.moveTo(p.x + 1.2, p.y + 1.2); first = false; } else g.lineTo(p.x + 1.2, p.y + 1.2); } }
  g.stroke();
  g.restore();
  path(); g.lineJoin = 'round'; g.lineWidth = D * 0.08; g.strokeStyle = '#17110c'; g.stroke();
  return k.c;
}

let cached: RicochetTextures | null = null;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the Ricochet then skips Pixi). */
export function ricochetTextures(): RicochetTextures | null {
  if (cached) return cached;
  const light = heroBlastTextures();
  const chips = [5, 17, 29].map((sd) => paintChip(CHIP_D, sd));
  if (!light || chips.some((c) => !c)) return null;
  cached = { ...light, chips: chips.map((c) => tex(c!)) };
  return cached;
}
/** Every texture (the warm-up uploads each once). */
export function ricochetTextureList(t: RicochetTextures): Texture[] {
  return [t.glow, t.spark, t.streak, t.ring, ...t.chips];
}
