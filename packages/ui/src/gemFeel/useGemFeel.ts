/**
 * THE TACTILE GEM, WIRED TO A BUTTON (R-GEM-TACTILE-01). The button renders, in this order:
 *
 *   <span class="gemhouse" ref={house}>      jolts as the gem lands
 *     <span class="gemlight"/>             light standing round it, behind the bronze (CSS, by the button's state)
 *     <img base/>                            the bronze, with an empty socket
 *     <span gembox><canvas ref={canvas}/>    the gem itself
 *     <span class="gemride" ref={ride}>      light that lies ON the gem (the sheen, the fast forward arrows): follows it up and down
 *
 * The button keeps its own `onClick`: a press acts on the click, as before, and the gem only shows it. The frame loop runs while the
 * gem moves and stops at rest; layout is read once as a movement starts, never per frame.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { PHONE_GPU } from '../phoneDiag';
import { publicArt } from '../phoneArt';
import { sfx } from '../sfx';
import { drawGem, GEM_CANVAS, GEM_LOOKS, gemPose, skinOf, skinSize } from './gemDraw';
import { type GemLook, GemSpring } from './gemSpring';
import { type Piece, setEnabled, stillMotion, wirePiece } from './wirePiece';

const art = new Map<GemLook, HTMLImageElement>();
/** A look's picture, asked for the first time a gem needs it (or is about to), and `then` once it is in. */
function artOf(look: GemLook, then: () => void): HTMLImageElement {
  let img = art.get(look);
  if (!img) { img = new Image(); img.src = publicArt(GEM_LOOKS[look].art); art.set(look, img); }
  if (!img.complete || !img.naturalWidth) img.addEventListener('load', then, { once: true });
  return img;
}

export interface GemFeel {
  house: RefObject<HTMLSpanElement>;
  canvas: RefObject<HTMLCanvasElement>;
  ride: RefObject<HTMLSpanElement>;
  /** Push it in and let it go: a press that came without a pointer (a key, a press cue). Skipped when the pointer just did it. */
  tap: () => void;
}

export function useGemFeel(button: RefObject<HTMLButtonElement>, { look, next, enabled, refused }: {
  /** What it says now (`GemLook`). */
  look: GemLook;
  /** The looks it can change to soon: their pictures are loaded ahead. */
  next: readonly GemLook[];
  /** It can be pressed: it answers the pointer. */
  enabled: boolean;
  /** Asked as a press starts: the game will refuse it, so the gem does not go in (R-SHOP-REFUSED-FX-01). */
  refused: () => boolean;
}): GemFeel {
  const refusedRef = useRef(refused);
  refusedRef.current = refused;
  const house = useRef<HTMLSpanElement>(null), canvas = useRef<HTMLCanvasElement>(null), ride = useRef<HTMLSpanElement>(null);
  const live = useRef<{ spring: GemSpring; piece: Piece } | null>(null);

  useLayoutEffect(() => {
    const btn = button.current, cv = canvas.current;
    const g = cv?.getContext('2d');
    if (!btn || !cv || !g) return; // (no 2D canvas: a test page)
    const spring = new GemSpring((c) => (c === 'hover' ? sfx.gemHover() : c === 'hit' ? sfx.gemPress() : sfx.gemRelease()));
    let gw = 0, gh = 0, d = 1;

    /** Read the gem's drawn size, and make its pictures again if that changed. One layout read, as a movement starts. */
    const measure = (): boolean => {
      const box = cv.parentElement!;
      const w = box.offsetWidth, h = box.offsetHeight;
      if (!w || !h) return false;
      const scale = (btn.getBoundingClientRect().width / btn.offsetWidth) * (window.devicePixelRatio || 1);
      // Twice the screen's pixels on an ordinary screen keeps the edges smooth; a fine one does not need it, and a phone never gets it.
      const want = clampD(scale * (PHONE_GPU || window.devicePixelRatio >= 1.5 ? 1 : 2));
      if (w === gw && h === gh && Math.abs(want - d) < 0.02) return true;
      gw = w; gh = h; d = want;
      cv.width = Math.round(gw * GEM_CANVAS * d); cv.height = Math.round(gh * GEM_CANVAS * d);
      return true;
    };
    const draw = (): void => {
      const px = skinSize(gw * d), now = skinOf(spring.look, artOf(spring.look, () => piece.settle()), px);
      const was = spring.turn < 0.99 ? skinOf(spring.was, art.get(spring.was), px) : now;
      if (!now) return; // its picture is still on its way: what is drawn stands until then
      drawGem(g, spring, now, was ?? now, gw, gh, d);
      const at = gemPose(spring.z), r = ride.current, b = house.current;
      if (r) r.style.transform = `translateY(${(at.y * gw).toFixed(2)}px) scale(${at.scale.toFixed(4)})`;
      if (b) b.style.transform = Math.abs(spring.k) > 1e-4 ? `translateY(${(spring.k * gw * 0.6).toFixed(2)}px) scale(${(1 - Math.max(-0.02, spring.k) * 0.55).toFixed(4)})` : '';
    };
    const piece = wirePiece(btn, cv, spring, { measure, draw, refused: () => refusedRef.current() });
    live.current = { spring, piece };
    sfx.warmGem();
    return () => { piece.end(); live.current = null; };
  }, [button]);

  const first = useRef(true);
  useLayoutEffect(() => {
    const me = live.current;
    if (!me) return;
    me.spring.still = stillMotion();
    me.spring.setLook(look);
    for (const l of next) artOf(l, () => undefined);
    setEnabled(me.piece, me.spring, button.current, enabled);
    if (first.current) { first.current = false; me.spring.rest(); }
    me.piece.wake();
    // (`next` is a constant of the button)
  }, [look, enabled, button]);

  const tap = useCallback((): void => live.current?.piece.tap(), []);
  useEffect(() => () => { first.current = true; }, []); // (StrictMode mounts twice)
  return { house, canvas, ride, tap };
}
const clampD = (v: number): number => Math.min(3, Math.max(1, v));
