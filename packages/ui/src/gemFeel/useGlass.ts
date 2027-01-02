/**
 * A GLASS PIECE, WIRED TO A BUTTON (R-GLASS-TACTILE-01): Refresh, and every hero power that can be pressed. The button keeps its own
 * handlers and its own art `<img>` (other effects read it, and it stands in until the glass is baked); once the piece is drawn the
 * button wears `data-glass` and the stylesheet hides the plain art.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { PHONE_GPU } from '../phoneDiag';
import { sfx } from '../sfx';
import { bakeGlass, drawGlass, type Glass, GLASS_MAX_PX, GLASS_PAD, glassPose } from './glassDraw';
import { type GlassKind, GLASS_PITCH, GlassSpring } from './glassSpring';
import { type Piece, setEnabled, stillMotion, wirePiece } from './wirePiece';

const pics = new Map<string, HTMLImageElement>();
function picOf(src: string, then: () => void): HTMLImageElement | null {
  let img = pics.get(src);
  if (!img) {
    img = new Image(); img.src = src;
    if (pics.size > 7) pics.delete(pics.keys().next().value!);
    pics.set(src, img);
  }
  if (img.complete && img.naturalWidth) return img;
  img.addEventListener('load', then, { once: true });
  return null;
}
/** The last few pieces baked: both powers, Refresh, and the size before a resize. Null: its art can't be read. */
const baked = new Map<string, Glass | null>();
const baking = new Map<string, (() => void)[]>();
/** A piece's pictures, or undefined while they are being made (a few ms at a time, between frames); `then` runs once they are in. */
function glassOf(kind: GlassKind, src: string, img: HTMLImageElement, w: number, h: number, plain: boolean, then: () => void): Glass | null | undefined {
  const key = `${src}|${w}x${h}|${plain}`, had = baked.get(key);
  if (had !== undefined) return had;
  const wait = baking.get(key);
  if (wait) { wait.push(then); return undefined; }
  baking.set(key, [then]);
  const work = bakeGlass(kind, img, w, h, plain);
  const step = (): void => {
    const s = work.next();
    if (!s.done) { setTimeout(step, 0); return; }
    if (baked.size > 5) baked.delete(baked.keys().next().value!);
    baked.set(key, s.value);
    const run = baking.get(key) ?? [];
    baking.delete(key);
    for (const f of run) f();
  };
  setTimeout(step, 0);
  return undefined;
}

export interface GlassFeel {
  canvas: RefObject<HTMLCanvasElement>;
  /** What stands on the art and moves with it (the Ancient's half), and the glass over that. */
  ride: RefObject<HTMLSpanElement>;
  gloss: RefObject<HTMLCanvasElement>;
  tap: () => void;
  /** Turn the Refresh arrows once. */
  turn: () => void;
}
export function useGlass(button: RefObject<HTMLButtonElement>, { kind, art, arrows, enabled, held = false, quiet = false, dull = 0, split = false, refused }: {
  kind: GlassKind;
  art: string;
  /** The Refresh arrows' picture. */
  arrows?: string;
  enabled: boolean;
  /** Being aimed: it stays pushed in. */
  held?: boolean;
  /** No light of its own (the Refresh cooldown). */
  quiet?: boolean;
  /** How far the art is turned down, 0 to 1. */
  dull?: number;
  /** An Ancient's half stands on the art. */
  split?: boolean;
  /** Asked as a press starts: the game will refuse it (R-SHOP-REFUSED-FX-01). */
  refused?: () => boolean;
}): GlassFeel {
  const canvas = useRef<HTMLCanvasElement>(null), ride = useRef<HTMLSpanElement>(null), gloss = useRef<HTMLCanvasElement>(null);
  const now = useRef({ art, arrows, split, refused });
  now.current = { art, arrows, split, refused };
  const live = useRef<{ spring: GlassSpring; piece: Piece } | null>(null);

  useLayoutEffect(() => {
    const btn = button.current, cv = canvas.current, g = cv?.getContext('2d');
    if (!btn || !cv || !g) return; // (no 2D canvas: a test page)
    const spring = new GlassSpring(kind, (c) => (c === 'hover' ? sfx.glassHover(kind) : c === 'hit' ? sfx.glassPress(GLASS_PITCH[kind]) : sfx.glassRelease(GLASS_PITCH[kind])));
    let w = 0, h = 0, d = 1, glossOf: Glass | null = null, shown: Glass | null = null;
    let face: HTMLElement[] = [], box: DOMRect | null = null;
    const measure = (): boolean => {
      const nw = cv.parentElement!.offsetWidth, nh = cv.parentElement!.offsetHeight;
      if (!nw || !nh) return false;
      box = btn.getBoundingClientRect();
      // What is printed on the art (a count, the Gambler's die) stands outside the button, and goes up and down with it.
      face = kind === 'hero' ? [...(btn.parentElement?.querySelectorAll<HTMLElement>(':scope > :is(.hpb-face, .hpb-center, .hpb-dice)') ?? [])] : [];
      const scale = (box.width / btn.offsetWidth) * (window.devicePixelRatio || 1);
      const fine = Math.min(3, Math.max(1, scale * (PHONE_GPU || window.devicePixelRatio >= 1.5 ? 1 : 2)));
      const want = Math.min(fine, Math.sqrt(GLASS_MAX_PX / (nw * nh)));
      if (nw === w && nh === h && Math.abs(want - d) < 0.02) return true;
      w = nw; h = nh; d = want;
      cv.width = Math.round((w + h * GLASS_PAD * 2) * d); cv.height = Math.round(h * (1 + GLASS_PAD * 2) * d);
      return true;
    };
    const again = (): void => piece.settle();
    const draw = (): void => {
      const N = now.current, img = picOf(N.art, again), bars = N.arrows ? picOf(N.arrows, again) : null;
      if (!img || (N.arrows && !bars)) return; // its picture is still on its way
      const made = glassOf(kind, N.art, img, Math.round(w * d), Math.round(h * d), N.split, again);
      if (made) shown = made;
      const B = shown; // (the one before stands in while a new one is made)
      if (!B) return; // not made yet, or its art can't be read: the plain art stands
      drawGlass(g, spring, B, w, h, d, bars);
      if (!('glass' in btn.dataset)) btn.dataset.glass = '';
      const at = glassPose(spring, h, kind), r = ride.current;
      if (r) {
        const top = gloss.current, tg = B.gloss && glossOf !== B ? top?.getContext('2d') : null;
        if (top && tg && B.gloss) {
          top.width = B.gloss.width; top.height = B.gloss.height;
          tg.drawImage(B.gloss, 0, 0);
          tg.globalAlpha = spring.glass.shine; tg.drawImage(B.shine, 0, 0);
          glossOf = B;
        }
        const still = spring.z === 0 && spring.k === 0;
        r.style.transform = still ? '' : `translateY(${(at.y + at.jolt).toFixed(2)}px) scale(${(1 + at.grow / h).toFixed(4)})`;
        r.parentElement!.style.clipPath = spring.z < -0.002 ? 'circle(50.4%)' : '';
        const dim = (1 - spring.dull * 0.5) * (1 + Math.min(0, spring.z) * 3);
        r.style.filter = dim < 0.995 ? `saturate(${(1 - spring.dull * 0.75).toFixed(3)}) brightness(${dim.toFixed(3)})` : '';
      }
      for (const el of face) el.style.translate = spring.z === 0 ? '' : `0 ${at.y.toFixed(2)}px`;
    };
    const piece = wirePiece(btn, cv, spring, { measure, draw, refused: () => now.current.refused?.() ?? false });
    live.current = { spring, piece };
    // The light on the glass follows the pointer. The button's place is the one read as the movement started.
    const move = (e: PointerEvent): void => {
      if (e.pointerType === 'touch' || !piece.enabled || !box) return;
      spring.px = Math.max(-1, Math.min(1, ((e.clientX - box.left) / box.width) * 2 - 1));
      spring.py = Math.max(-1, Math.min(1, ((e.clientY - box.top) / box.height) * 2 - 1));
      piece.wake();
    };
    btn.addEventListener('pointermove', move);
    sfx.warmGem();
    return () => { btn.removeEventListener('pointermove', move); piece.end(); delete btn.dataset.glass; live.current = null; };
  }, [button, kind]);

  const first = useRef(true);
  useLayoutEffect(() => {
    const me = live.current;
    if (!me) return;
    me.spring.still = stillMotion();
    me.spring.quiet = quiet;
    me.spring.dullTo = dull;
    me.spring.latch(held);
    setEnabled(me.piece, me.spring, button.current, enabled);
    if (first.current) { first.current = false; me.spring.rest(); me.piece.settle(); }
    me.piece.wake();
  }, [art, split, enabled, held, quiet, dull, button]);
  useEffect(() => () => { first.current = true; }, []); // (StrictMode mounts twice)

  const tap = useCallback((): void => live.current?.piece.tap(), []);
  const turn = useCallback((): void => { live.current?.spring.turnArrows(); live.current?.piece.wake(); }, []);
  return { canvas, ride, gloss, tap, turn };
}
