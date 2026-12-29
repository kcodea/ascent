/** THE GOLD COUNTER JUMPS: one move at a time, whoever pays it (Golden Ale's coins, a sale's fountain). */

/** The counter's box, and the number in it. */
export const goldCounter = (): HTMLElement | null => document.querySelector<HTMLElement>('.goldpill');

let kick: Animation | null = null, seat = { s: 1, x: 0, y: 0, w: 0, h: 0 };
/** `sizeAt(ms)`: how big the counter is, 1 = its own size. It hangs from its corner on a wide screen and from its middle on a phone, where
 *  it also has a shift of its own: whichever it is, it grows from its middle and keeps its place. */
export function jumpCounter(el: HTMLElement, sizeAt: (ms: number) => number, ms: number, rate = 1): void {
  try {
    if (!kick) {
      const css = getComputedStyle(el), m = new DOMMatrixReadOnly(css.transform), [ox = 0, oy = 0] = css.transformOrigin.split(' ').map(parseFloat);
      seat = { s: Math.hypot(m.a, m.b) || 1, x: m.e, y: m.f, w: ox - el.offsetWidth / 2, h: oy - el.offsetHeight / 2 };
    }
    const { s, x, y, w, h } = seat;
    const frames = Array.from({ length: 27 }, (_, i): Keyframe => { const k = i === 26 ? 1 : sizeAt((ms * i) / 26), d = s * (k - 1); return { transform: `translate(${(x + d * w).toFixed(2)}px, ${(y + d * h).toFixed(2)}px) scale(${(s * k).toFixed(4)})` }; });
    kick?.cancel();
    const a = el.animate(frames, { duration: ms / rate, easing: 'linear' });
    kick = a;
    a.onfinish = () => { if (kick === a) kick = null; };
  } catch { /* no Web Animations: the light still lands */ }
}
