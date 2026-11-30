/**
 * RICOCHET FX: plays the bounce (`ricochetFxScene.ts`) for every Ricochet in a combat beat. The keyword is re-usable,
 * so this file knows nothing about Pit Lord: any attacker whose swing carries Ricochet hits (`choreo/channels/
 * ricochetHits.ts`) gets the same effect, in its own tribe's light.
 *
 * WHEN: `useCombatReplay` calls `launchRicochets` as the IMPACT beat is shown (the main hit's contact), for the splash
 * moment that follows; the clock holds that moment for `ricochetLeadMs`, so each fragment lands, then its number pops.
 *
 * PERF (the north star): scenes are POOLED and built at boot (`warmRicochetFx`), so a play creates no sprite and
 * uploads no texture. Rects are read ONCE, at launch. Everything rides `pixiFx.addUpdater` at the fight's speed, so a
 * stepped clock gives every frame (the capture rig) and a Skip / End Combat ends it at once (`clearRicochetFx`).
 *
 * SOUND: one smack per landing (`sfx.hit`, the existing strike family: a random `smack` variant). PRESENTATION ONLY.
 */
import { CARD_INDEX } from '@game/content';
import { isPhone } from '../deviceClass';
import { pixiFx } from '../pixiFx';
import { sfx } from '../sfx';
import { questPaletteOf } from '../questFx/questPalette';
import type { RicochetGroup } from '../choreo/channels/ricochetHits';
import { RICOCHET_FX, ricochetLandAt } from './ricochetFxConfig';
import { GOLD_PALETTE, RicochetScene, type Box, type RicochetPalette } from './ricochetFxScene';
import { ricochetTextureList, ricochetTextures } from './ricochetFxTextures';

/** A unit's on-screen box (centre and size, viewport px), or null when it is not measurable. */
export type RectOfUid = (uid: string) => { cx: number; cy: number; w: number; h: number } | null;

/** The light for an attacker's card: its tribe's (Demon violet for Pit Lord), else the authored gold. */
export function ricochetPaletteOf(cardId: string | null | undefined): RicochetPalette {
  const p = cardId && CARD_INDEX[cardId] ? questPaletteOf(cardId) : null;
  return p ? { hot: p.hot, gold: p.gold, amber: p.amber, deep: p.deep, dust: p.dust } : GOLD_PALETTE;
}

const pool: RicochetScene[] = [];
let sceneSeed = 1;
function acquire(): RicochetScene | null {
  const free = pool.pop();
  if (free) return free;
  const tex = ricochetTextures();
  return tex ? new RicochetScene(tex, sceneSeed++) : null;
}
function release(scene: RicochetScene): void {
  scene.reset();
  if (pool.length < 3) pool.push(scene); else scene.destroy();
}
/** How many scenes wait in the pool (tests). */
export const ricochetScenesPooled = (): number => pool.length;

const live = new Set<() => void>();
const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const toBox = (r: { cx: number; cy: number; w: number; h: number }): Box => ({ x: r.cx, y: r.cy, w: r.w, h: r.h });

/**
 * Throw every Ricochet in `groups` (one scene each). `speed` is the fight's live combat speed. Returns how many it
 * launched (a group whose struck target or every bounce target is off screen is skipped: nothing to draw from or to).
 */
export function launchRicochets(groups: readonly RicochetGroup[], rectOf: RectOfUid, speed = 1): number {
  let n = 0;
  for (const g of groups) {
    const o = g.origin ? rectOf(g.origin) : null;
    const targets: Box[] = [];
    for (const uid of g.targets) { const r = rectOf(uid); if (r) targets.push(toBox(r)); }
    if (!o || targets.length === 0) continue;
    if (playRicochet({ origin: toBox(o), targets, palette: ricochetPaletteOf(g.cardId), damaged: g.damaged }, speed)) n++;
  }
  return n;
}

/** Play one bounce. `damaged[k]` false = a Ward took that landing (the Ward's own pop plays; no smack). */
export function playRicochet(p: { origin: Box; targets: Box[]; palette: RicochetPalette; damaged?: boolean[] }, speed = 1): boolean {
  const scene = acquire();
  if (!scene) return false;
  scene.play({ origin: p.origin, targets: p.targets, palette: p.palette, lite: isPhone(), quiet: prefersReducedMotion() });
  const unOver = pixiFx.mountLayer(scene.over);
  const unUnder = pixiFx.mountLayer(scene.under, 'under');
  const spd = speed > 0 ? speed : 1;
  const rang = p.targets.map(() => false);
  let t = 0, done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall);
    stop();
    unOver(); unUnder();
    release(scene);
    live.delete(finish);
  };
  const stop = pixiFx.addUpdater((dtMs) => {
    if (done) return;
    t += dtMs * spd;
    for (let k = 0; k < rang.length; k++) {
      if (!rang[k] && t >= ricochetLandAt(k)) { rang[k] = true; if (RICOCHET_FX.landSound && p.damaged?.[k] !== false) sfx.hit(); }
    }
    if (!scene.update(dtMs * spd)) finish();
  });
  // A hidden tab stops the frame clock: the wall clock guarantees the end either way.
  const wall = setTimeout(finish, scene.length / spd + 600);
  live.add(finish);
  return true;
}

/** End every bounce now (a seek, a Skip, End Combat, an unmount). */
export function clearRicochetFx(): void {
  for (const end of [...live]) end();
  live.clear();
}
/** How many bounces are still playing (tests, the capture tool). */
export function ricochetFxLive(): number {
  return live.size;
}

/** WARM-UP, once at boot (`Game.tsx`): paint the textures, build one scene, upload every texture to each FX canvas. */
let warmed = false;
export function warmRicochetFx(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const tex = ricochetTextures();
  if (!tex) return;
  const first = acquire();
  if (first) pool.push(first);
  const all = ricochetTextureList(tex);
  pixiFx.onRendererReady((renderer) => {
    const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } }).texture;
    if (!system?.initSource) return;
    let i = 0;
    const step = (): void => {
      if (i >= all.length) return;
      try { system.initSource!(all[i]!.source); } catch { /* a lost context: the first draw uploads it */ }
      i += 1;
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
  });
  void pixiFx.ensureUnderSlot();
  // End Combat / Return to Shop: nothing from the fight may stay on screen (R-COMBAT-HARDSTOP-01).
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearRicochetFx); });
}

// DEV / perf bench: the capture rig reads how many bounces are playing, and can fire one on whatever is on screen.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __ricochetLive?: () => number }).__ricochetLive = ricochetFxLive;
}
