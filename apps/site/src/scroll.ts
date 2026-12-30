/** The patch notes' depth. Every `[data-shift]` element inside a `[data-scene]` lags (or leads) the page as it scrolls and
 *  slides a little against the mouse, and a `[data-seq]` section is pinned while its pieces fly in. Where the browser has
 *  scroll timelines the stylesheet runs the scroll part off the main thread, which is what keeps a phone smooth; there
 *  this loop only does the mouse and the pinned section. It writes `transform` and `translate`, never reads layout, and
 *  stops when nothing is moving. */

interface Layer { el: HTMLElement; shift: number; depth: number }
interface Scene { el: HTMLElement; top: number; height: number; layers: Layer[] }
interface Seq { el: HTMLElement; top: number; height: number; stage: number; step: number; pieces: HTMLElement[] }

/** How much of the gap to the target is closed per 60th of a second. */
const EASE = 0.16;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/** How far a scene's middle is from the middle of the screen, in screens: 0 centred, 1 one screen above it. */
export const sceneOffset = (scroll: number, vh: number, top: number, height: number): number =>
  Math.max(-1.6, Math.min(1.6, (scroll + vh / 2 - (top + height / 2)) / vh));

/** How far through a pinned section the page is, 0 to 1. */
export const seqProgress = (scroll: number, vh: number, top: number, height: number): number => clamp((scroll - top) / Math.max(1, height - vh));

/** How far piece `i` of `n` has flown at progress `q`, eased. They go one after another and are all in by 0.86. */
export function pieceAt(q: number, i: number, n: number): number {
  const each = 0.8 / n;
  const t = clamp((q - 0.06 - i * each) / (each * 0.9));
  return t * t * (3 - 2 * t);
}

/** Where piece `i` of `n` waits: a wide ring round the middle, in stage widths. */
export function restOf(i: number, n: number): { x: number; y: number } {
  const angle = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.cos(angle) * 0.6, y: Math.sin(angle) * 0.4 - 0.02 };
}

export function initScroll(doc: Document, opts: { reducedMotion: boolean; finePointer: boolean }): void {
  const win = doc.defaultView!;
  const seqs: Seq[] = [...doc.querySelectorAll<HTMLElement>('[data-seq]')].map((el) => ({
    el, top: 0, height: 0, stage: 0, step: -2, pieces: [...el.querySelectorAll<HTMLElement>('[data-piece]')],
  }));
  if (opts.reducedMotion) return; // the stylesheet shows the finished picture
  const native = win.CSS?.supports?.('animation-timeline: view()') ?? false;

  const scenes: Scene[] = [...doc.querySelectorAll<HTMLElement>('[data-scene]')].map((el) => ({
    el, top: 0, height: 0,
    layers: [...el.querySelectorAll<HTMLElement>('[data-shift]')]
      .filter((l) => l.closest('[data-scene]') === el)
      .map((l) => ({ el: l, shift: Number(l.dataset.shift) || 0, depth: opts.finePointer ? Number(l.dataset.depth) || 0 : 0 })),
  }));
  // Every moving piece is a layer the graphics chip holds on to, and the whole page of them at once is more than a phone
  // gives a tab. So a scene more than a screen away stands still and its painting is let go.
  if (typeof IntersectionObserver !== 'undefined') {
    const near = new IntersectionObserver((entries) => {
      for (const e of entries) e.target.classList.toggle('is-far', !e.isIntersecting);
    }, { rootMargin: '75% 0px' });
    for (const s of scenes) near.observe(s.el);
  }
  let vh = win.innerHeight;
  let vw = win.innerWidth;
  let want = win.scrollY;
  let at = want;
  let mx = 0, my = 0, x = 0, y = 0;
  let running = false;
  let last = 0;

  const measure = (): void => {
    vh = win.innerHeight;
    vw = win.innerWidth;
    for (const s of [...scenes, ...seqs]) {
      const r = s.el.getBoundingClientRect();
      s.top = r.top + win.scrollY;
      s.height = r.height;
    }
    for (const s of seqs) s.stage = s.el.querySelector<HTMLElement>('.core__stage')!.offsetWidth;
    want = win.scrollY;
    go();
  };

  const paint = (): void => {
    for (const s of scenes) {
      if (s.top > at + vh * 1.2 || s.top + s.height < at - vh * 0.2) continue;
      const p = sceneOffset(at, vh, s.top, s.height);
      for (const l of s.layers) {
        if (l.depth) l.el.style.transform = `translate3d(${(-x * l.depth).toFixed(1)}px, ${(-y * l.depth * 0.5).toFixed(1)}px, 0)`;
        if (!native) l.el.style.translate = `0 ${(p * l.shift * vh).toFixed(1)}px`;
      }
    }
    for (const s of seqs) {
      if (s.top > at + vh * 1.2 || s.top + s.height < at - vh * 0.2) continue;
      const q = seqProgress(at, vh, s.top, s.height);
      const n = s.pieces.length;
      let landed = 0;
      s.pieces.forEach((el, i) => {
        const t = pieceAt(q, i, n);
        if (t > 0.97) landed = i + 1;
        const from = restOf(i, n);
        const to = { x: (i - (n - 1) / 2) * 0.1, y: 0.41 };
        // On the way in a piece swings towards the middle before it drops into its socket.
        const pull = Math.sin(t * Math.PI) * 0.16;
        const reach = Math.min(1, (vw * 0.5 - s.stage * 0.1) / (s.stage * 0.6)); // on a phone the ring stays on screen
        const px = (from.x * reach * (1 - t) + to.x * t) * s.stage;
        const py = (from.y + (to.y - from.y) * t - pull) * s.stage;
        el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) rotate(${((1 - t) * (i % 2 ? 24 : -24)).toFixed(1)}deg) scale(${(1 - t * 0.6).toFixed(3)})`;
      });
      if (landed !== s.step) {
        s.step = landed;
        const now = Math.min(landed, n - 1);
        s.el.querySelectorAll('.core__sockets li').forEach((el, i) => el.classList.toggle('is-lit', i < landed));
        s.el.querySelectorAll('[data-step]').forEach((el, i) => el.classList.toggle('is-now', i === now));
        s.el.classList.toggle('is-awake', landed === n);
      }
    }
  };

  const frame = (t: number): void => {
    // The same feel at 60 and 240 frames a second.
    const k = 1 - (1 - EASE) ** Math.min(4, last ? (t - last) / (1000 / 60) : 1);
    last = t;
    at += (want - at) * k;
    x += (mx - x) * k;
    y += (my - y) * k;
    const still = Math.abs(want - at) < 0.3 && Math.abs(mx - x) < 0.002 && Math.abs(my - y) < 0.002;
    if (still) { at = want; x = mx; y = my; }
    paint();
    running = !still;
    if (running) win.requestAnimationFrame(frame);
    else last = 0;
  };
  function go(): void {
    if (running) return;
    running = true;
    win.requestAnimationFrame(frame);
  }

  win.addEventListener('scroll', () => { want = win.scrollY; go(); }, { passive: true });
  win.addEventListener('resize', () => {
    // A phone's address bar sliding away changes the height alone; that is not a new layout.
    if (win.innerWidth !== vw || opts.finePointer) measure();
  });
  win.addEventListener('load', measure);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(measure).observe(doc.body);
  if (opts.finePointer) {
    win.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      mx = (e.clientX / vw) * 2 - 1;
      my = (e.clientY / vh) * 2 - 1;
      go();
    }, { passive: true });
  }
  measure();
  at = want;
}
