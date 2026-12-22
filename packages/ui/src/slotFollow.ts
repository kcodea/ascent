import { stageScale } from './stage';

/**
 * WHERE A UNIT'S SLOT HAS SLID TO (R-FX-ECHO-FOLLOW-01, Mike 2026-12-17: "have the echo effect follow the unit as it
 * travels"). A row reflows by CSS: a dying slot closes (`dyingcollapse`) and a summoned one opens (`summonexpand`), each
 * an eased width between nothing and one full slot, in a centred flex row. So a slot's place follows from how open each
 * slot is, and that is read from the running animations' own clocks. Nothing here reads layout after the first call.
 */

/** CSS `ease`, the easing both slot animations use: cubic-bezier(0.25, 0.1, 0.25, 1). */
export function cssEase(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let t = x;
  for (let i = 0; i < 5; i++) {
    const fx = 0.75 * t * (1 - t) + t * t * t - x; // x(t) for x1 = x2 = 0.25, and its slope
    const d = 0.75 - 1.5 * t + 3 * t * t;
    if (Math.abs(fx) < 1e-4 || d < 1e-4) break;
    t = Math.min(1, Math.max(0, t - fx / d));
  }
  const u = 1 - t;
  return 3 * u * u * t * 0.1 + 3 * u * t * t + t * t * t;
}

/** The centre of slot `i` from the row's own centre, when slot `j` is `open[j]` open (1 = full, 0 = closed). A closed slot
 *  swallows its gap too, which is what the keyframes' `margin-right` does. */
export function slotOffset(open: readonly number[], i: number, width: number, gap: number): number {
  let total = -gap;
  let before = 0;
  for (let j = 0; j < open.length; j++) {
    const pitch = open[j]! * (width + gap);
    total += pitch;
    if (j < i) before += pitch;
  }
  return before + (open[i] ?? 1) * width / 2 - total / 2;
}

interface Slot { cls: string; anim: Animation | null; closing: boolean }

/** A slot's animation, looked up once per class change (the class is what starts and ends it). */
function slotOf(el: Element, cache: Map<Element, Slot>): Slot {
  const cls = el.className;
  const had = cache.get(el);
  if (had && had.cls === cls) return had;
  const slot: Slot = { cls, anim: null, closing: false };
  for (const a of el.getAnimations?.() ?? []) {
    const name = (a as CSSAnimation).animationName;
    if (name !== 'dyingcollapse' && name !== 'summonexpand') continue;
    slot.anim = a;
    slot.closing = name === 'dyingcollapse';
  }
  cache.set(el, slot);
  return slot;
}

function openness(s: Slot): number {
  if (!s.anim) return 1;
  const now = s.anim.currentTime;
  // Its timing is asked for each time: the fight's speed ramps up, and that retimes a slot already on its way.
  const t = s.anim.effect?.getComputedTiming(), delay = Number(t?.delay) || 0, dur = Math.max(1, Number(t?.duration) || 1);
  // A finished summon has no fill: its slot is simply full. A finished death stays closed.
  const p = now === null ? 1 : cssEase((Number(now) - delay) / dur);
  return s.closing ? 1 - p : p;
}

/**
 * Follow `unit`'s slot from where it stands now: each call returns how far it has slid since, in screen px. Once the unit
 * leaves the board it holds the last known place. Null when the unit is not in a combat row (a Shop card, a test).
 */
export function followSlot(unit: Element | null | undefined): (() => number) | null {
  const el = unit?.closest<HTMLElement>('.unit');
  const row = el?.parentElement;
  if (!el || !row?.classList.contains('row')) return null;
  // The one layout read. A body whose own slot is already closing has no full width left: any full slot will do.
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  let width = 0;
  for (const c of row.children) width = Math.max(width, (c as HTMLElement).offsetWidth || 0);
  if (!(width > 0)) return null;
  const k = stageScale();
  const cache = new Map<Element, Slot>();
  const open: number[] = [];
  const at = (): number | null => {
    if (el.parentElement !== row || !row.isConnected) return null;
    const kids = row.children;
    open.length = 0;
    let mine = -1;
    for (let j = 0; j < kids.length; j++) {
      const c = kids[j]!;
      if (c === el) mine = open.length;
      if (c.classList.contains('unit')) open.push(openness(slotOf(c, cache)));
    }
    return mine < 0 ? null : slotOffset(open, mine, width, gap);
  };
  const from = at();
  if (from === null) return null;
  let last = 0;
  let gone = false;
  return () => {
    if (gone) return last;
    const now = at();
    if (now === null) gone = true;
    else last = (now - from) * k;
    return last;
  };
}
