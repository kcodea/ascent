import type { Renderer } from 'pixi.js';
import { LITE_ART } from '../phoneArt';
import { perfMonitor } from '../perfMonitor';
import { listDefs } from './fxDefs';
import { ensureImageTexture, initImageLibrary, isImageId } from './imageLibrary';

/**
 * UPLOAD THE COMMITTED DEFS' PICTURES BEFORE THEIR FIRST PLAY, AND KEEP THEM (R-PERF-FX-IMAGE-HELD-01).
 *
 * `imageLibrary.ts` decodes every committed image at load, but the GPU copy was made inside the first frame that drew
 * it, and `texImage2D` on an `<img>` decodes the PNG a second time. Measured 2026-12-20 on the prod bench build: 11.8 ms
 * for the spell aim's 1024 px orb sheet, in the middle of a drag, on a 4.17 ms frame budget.
 *
 * Uploading early is only half of it: Pixi's GCSystem drops an `<img>` texture's GPU copy after 60 s without a draw, so
 * the same hitch came back on the first aim after every quiet minute. A warmed picture is therefore also HELD
 * (`autoGarbageCollect = false`, as `swordMesh.ts` and `maskMesh.ts` do).
 *
 * Desktop only. A phone keeps decoding each picture on its first use and handing it back when idle (`LITE_ART`: its
 * memory is the tighter limit).
 */

type DefLike = { slot?: string; layers?: ReadonlyArray<{ params?: unknown }> };
export type FxCanvasSlot = 'over' | 'under' | 'above';

/** Every picture the defs that play on `slot` draw, once each. */
export function imageIdsInUse(slot: FxCanvasSlot, defs: ReadonlyArray<DefLike> = listDefs()): string[] {
  const ids = new Set<string>();
  for (const def of defs) {
    if ((def.slot ?? 'over') !== slot) continue;
    for (const layer of def.layers ?? []) {
      for (const v of Object.values((layer.params ?? {}) as Record<string, unknown>)) {
        if (typeof v === 'string' && isImageId(v)) ids.add(v);
      }
    }
  }
  return [...ids];
}

/** One warm-up step per picture: wait for its decode, upload it to this renderer, hold it. Best-effort: a picture that
 *  cannot be decoded or uploaded is left to its first play. */
export function imagePrewarmSteps(renderer: Renderer | null, slot: FxCanvasSlot, lite = LITE_ART): Array<() => Promise<void>> {
  if (!renderer || lite) return [];
  initImageLibrary(); // start every decode now, side by side, so the steps mostly find them done
  return imageIdsInUse(slot).map((id) => async (): Promise<void> => {
    const tex = await ensureImageTexture(id);
    if (!tex) return;
    try {
      perfMonitor.measure('fx:prewarm:image', () => {
        (renderer as unknown as { texture: { initSource(s: unknown): void } }).texture.initSource(tex.source);
      });
      tex.source.autoGarbageCollect = false;
    } catch { /* a context torn down while the picture decoded: the first play uploads it */ }
  });
}
