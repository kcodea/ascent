import { type Container, type Renderer, RenderTexture } from 'pixi.js';

/** WARM-UP: draw `box` once into a tiny texture on this canvas, so the graphics card finishes its shaders and uploads at boot, not in
 *  the first play (linking alone left about 55 ms for the first real draw). `show` sets up a frame, `hide` clears it. */
export function warmDraw(renderer: Renderer, box: Container, show: () => void, hide: () => void): void {
  const rt = RenderTexture.create({ width: 16, height: 16 });
  try { show(); renderer.render({ container: box, target: rt, clear: true }); } catch { /* a lost context: the first play does it */ }
  hide();
  rt.destroy(true);
}
