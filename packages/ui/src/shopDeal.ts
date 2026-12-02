/**
 * Shop REFRESH "deal" core (pure DOM/timer helpers, no React): the right-to-left delay order, the landing
 * tick scheduler, and the fading copies of the outgoing offers. Wired into the Recruit screen separately.
 */
import { getShopDealConfig, type ShopDealConfig } from './shopDealConfig';

/** uid -> delay index; the rightmost card is 0 (deals first). Empty and duplicate uids are skipped. */
export function dealOrder(uids: readonly string[]): Map<string, number> {
  const seen: string[] = [];
  for (const u of uids) if (u && !seen.includes(u)) seen.push(u);
  const out = new Map<string, number>();
  seen.forEach((u, i) => out.set(u, seen.length - 1 - i));
  return out;
}

/** Total time of a deal of `n` cards: the last card starts at (n-1)*stagger and drops for dropMs. */
export function dealTotalMs(n: number, cfg: ShopDealConfig): number {
  return n <= 0 ? 0 : (n - 1) * cfg.staggerMs + cfg.dropMs;
}

/** Fires `play(i)` at each card's landing frame (i*stagger + 60% of the drop). Returns a canceller. */
export function scheduleDealTicks(n: number, cfg: ShopDealConfig, play: (i: number) => void): () => void {
  const timers: ReturnType<typeof setTimeout>[] = [];
  for (let i = 0; i < n; i++) {
    timers.push(setTimeout(() => play(i), i * cfg.staggerMs + cfg.dropMs * 0.6));
  }
  return () => {
    for (const t of timers) clearTimeout(t);
    timers.length = 0;
  };
}

/** The fading copies taken by `snapshotOutgoing`. */
export interface OutgoingCopies {
  /** Removes every copy now (idempotent) and cancels the self-removal timer. */
  remove(): void;
  /** Removes the copies of these source uids now: an offer that SURVIVED the roll (a Starform, a Layaway `kept`
   *  offer, an unchanged spell) stays in its slot, so a copy fading over it would only read as a flicker. */
  removeFor(uids: Iterable<string>): void;
}

/**
 * Clones each `.card[data-uid]` child of `row` (not `.dragsrc` placeholders) as a non-interactive ghost,
 * positioned at the source's offset box inside its offsetParent, that removes itself after `fadeOutMs`.
 * offsetParent/offsetLeft/Top/Width/Height ARE layout reads, so they are taken in ONE batched pass over every card
 * before any copy is appended: at most one forced layout per press, never one per card (writes interleaved with
 * reads would re-flush layout on each read).
 */
export function snapshotOutgoing(row: HTMLElement, fadeOutMs: number): OutgoingCopies {
  // Pass 1: read every box (no DOM writes yet).
  const boxes: { child: HTMLElement; uid: string; host: Element; left: number; top: number; width: number; height: number }[] = [];
  for (const child of Array.from(row.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (!child.classList.contains('card') || child.classList.contains('dragsrc')) continue;
    const uid = child.getAttribute('data-uid');
    if (!uid) continue;
    const host = child.offsetParent;
    if (!host) continue;
    boxes.push({ child, uid, host, left: child.offsetLeft, top: child.offsetTop, width: child.offsetWidth, height: child.offsetHeight });
  }
  // Pass 2: clone, style and append.
  const ghosts = new Map<string, HTMLElement>();
  for (const b of boxes) {
    const g = b.child.cloneNode(true) as HTMLElement;
    g.removeAttribute('data-uid');
    g.removeAttribute('id');
    g.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    g.querySelectorAll('[data-uid]').forEach((n) => n.removeAttribute('data-uid'));
    // A copy of a still-dropping card must not replay the drop (`.card.deal` outranks `.shopdeal-ghost`).
    g.classList.remove('deal', 'popin', 'popdelay');
    g.style.removeProperty('animation');
    g.style.removeProperty('animation-delay');
    g.style.removeProperty('--deal-i');
    g.classList.add('shopdeal-ghost');
    g.setAttribute('aria-hidden', 'true');
    const s = g.style;
    s.position = 'absolute';
    s.left = `${b.left}px`;
    s.top = `${b.top}px`;
    s.width = `${b.width}px`;
    s.height = `${b.height}px`;
    s.margin = '0';
    s.pointerEvents = 'none';
    b.host.appendChild(g);
    ghosts.set(b.uid, g);
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  const remove = (): void => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    for (const g of ghosts.values()) g.remove();
    ghosts.clear();
  };
  timer = setTimeout(remove, fadeOutMs);
  return {
    remove,
    removeFor(uids) {
      for (const u of uids) {
        const g = ghosts.get(u);
        if (!g) continue;
        g.remove();
        ghosts.delete(u);
      }
    },
  };
}

/** The uids a roll brought in: `after` minus everything in `before`, in `after`'s left-to-right order. Survivors
 *  (present before and after) are excluded, so the delay indices count over the dealt cards only. */
export function dealtUids(before: readonly string[], after: readonly string[]): string[] {
  const old = new Set(before);
  return after.filter((u) => u && !old.has(u));
}

/** One landing tick's random feel: pitch (whole semitones within +/-pitchSemis) and gain multiplier (+/-volJitter). */
export function shopDealVariation(cfg: ShopDealConfig, rand: () => number = Math.random): { rate: number; gain: number } {
  const span = Math.max(0, Math.round(cfg.pitchSemis));
  const semis = Math.min(span, Math.floor(rand() * (2 * span + 1)) - span);
  return { rate: 2 ** (semis / 12), gain: 1 + (rand() * 2 - 1) * cfg.volJitter };
}

export interface ShopDealHandle {
  order: Map<string, number>;
  totalMs: number;
  /** Starts the landing thuds. Call once the dealt cards are COMMITTED (their drop animations begin), so a thud never
   *  leads its visual landing by the render time. Idempotent; a no-op after `finish`. */
  start(): void;
  /** Idempotent: removes the outgoing copies and cancels pending thud ticks (or a schedule not yet started). */
  finish(): void;
}

/**
 * Starts a deal. Null when disabled. `row` is the OLD offers row (null = nothing to fade out). `outgoing`, when given,
 * removes copies the caller already took with `snapshotOutgoing` (before dispatching the roll, while the DOM still
 * showed the old cards): `row` is then not snapshotted again, and `finish` calls it. The thuds wait for `start()`.
 */
export function startDeal(args: {
  row: HTMLElement | null;
  outgoing?: () => void;
  newUids: readonly string[];
  cfg?: ShopDealConfig;
  tick: (i: number) => void;
}): ShopDealHandle | null {
  const cfg = args.cfg ?? getShopDealConfig();
  if (!cfg.enabled) return null;
  const order = dealOrder(args.newUids);
  const removeGhosts = args.outgoing ?? (args.row ? snapshotOutgoing(args.row, cfg.fadeOutMs).remove : () => {});
  let cancel: (() => void) | null = null;
  let done = false;
  return {
    order,
    totalMs: dealTotalMs(order.size, cfg),
    start() {
      if (done || cancel) return;
      cancel = scheduleDealTicks(order.size, cfg, args.tick);
    },
    finish() {
      if (done) return;
      done = true;
      removeGhosts();
      cancel?.();
    },
  };
}
