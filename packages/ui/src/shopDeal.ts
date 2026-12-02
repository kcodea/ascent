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

/**
 * Clones each `.card[data-uid]` child of `row` (not `.dragsrc` placeholders) as a non-interactive ghost,
 * positioned at the source's offset box inside its offsetParent, that removes itself after `fadeOutMs`.
 * Returns an immediate remover. Reads only offsetLeft/Top/Width/Height/offsetParent (no layout reads).
 */
export function snapshotOutgoing(row: HTMLElement, fadeOutMs: number): () => void {
  const ghosts: HTMLElement[] = [];
  for (const child of Array.from(row.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (!child.classList.contains('card') || child.classList.contains('dragsrc')) continue;
    if (!child.hasAttribute('data-uid')) continue;
    const host = child.offsetParent;
    if (!host) continue;
    const g = child.cloneNode(true) as HTMLElement;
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
    s.left = `${child.offsetLeft}px`;
    s.top = `${child.offsetTop}px`;
    s.width = `${child.offsetWidth}px`;
    s.height = `${child.offsetHeight}px`;
    s.margin = '0';
    s.pointerEvents = 'none';
    host.appendChild(g);
    ghosts.push(g);
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  const remove = (): void => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    for (const g of ghosts) g.remove();
    ghosts.length = 0;
  };
  timer = setTimeout(remove, fadeOutMs);
  return remove;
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
  /** Idempotent: removes the outgoing copies and cancels pending thud ticks. */
  finish(): void;
}

/**
 * Starts a deal. Null when disabled. `row` is the OLD offers row (null = nothing to fade out). `outgoing`, when given,
 * removes copies the caller already took with `snapshotOutgoing` (before dispatching the roll, while the DOM still
 * showed the old cards): `row` is then not snapshotted again, and `finish` calls it.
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
  const removeGhosts = args.outgoing ?? (args.row ? snapshotOutgoing(args.row, cfg.fadeOutMs) : () => {});
  const cancel = scheduleDealTicks(order.size, cfg, args.tick);
  let done = false;
  return {
    order,
    totalMs: dealTotalMs(order.size, cfg),
    finish() {
      if (done) return;
      done = true;
      removeGhosts();
      cancel();
    },
  };
}
