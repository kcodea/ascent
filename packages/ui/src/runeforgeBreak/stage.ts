import { loseContextSoon } from '../locationReveal/glRelease';
import { canRun, PHONE_SCENE } from '../locationReveal/rippleSupport';
import { playFxSound, type FxSoundHandle } from '../sfx';
import { onStageChange, rectToStage, stageHost, stageTheaterScale, toStage } from '../stage';
import { artOf, paintCard } from './cardPaint';
import { BreakGL } from './gl';
import { clamp } from './math';
import { BreakScene, nothingToDraw, outOfFocus, rowSlide, rowsAway, turnBy, wordsAlpha, type SceneState } from './scene';
import { H, W } from './shaders';
import { BOARD_BACK_MS, MINIONS_BACK_MS, OPEN_END, PEEK_FADE_MS, PEEK_MS, PEEK_TAIL, PICK_END, READY_MS, REROLL_READY_MS, RETURN_MS, realOf, warp } from './timing';

/**
 * THE BREAKING RUNEFORGE, ON THE LIVE BOARD. Owns the canvas, the clocks and the few live elements that move with the scene (the two
 * minion rows, the camera). One at a time, module-level: it outlives the forge dialog, because the rune flies and the board rebuilds
 * after the buy has already gone through. React talks to it through the calls below and `subscribe` (RuneforgeBreak.tsx).
 *
 * The run never waits for it: the buy resolves on the press, exactly as before. Any trouble (no WebGL 2, a lost context, a machine
 * too slow for it) ends it and the plain forge takes over.
 */
export type BreakPhase = 'idle' | 'opening' | 'choosing' | 'picking';
/** `target`: where the rune's new badge is on screen, once the buy has put it there. `onSlam`: the mote has hit it. */
export interface PickInfo { target: () => { x: number; y: number } | null; onSlam: () => void }
const ROWS: readonly number[] = PHONE_SCENE ? [640, 540, 450] : [1440, 1260, 1080, 900, 720];
/** Most rows of real pixels the canvas has. */
const MAX_OUT = 2160;
/** Picture px a card is painted with for each real pixel it covers: enough to stay sharp leaning, floating and under the pointer. */
const CARD_OVER = 1.6;
/** Longest one heavy frame may take before the canvas gets fewer rows, and before the machine gets the plain forge (ms). */
const STEP_MS = 3.2, SLOW_MS = 14;
/** The most a pick moves on in one frame (ms at full speed). */
const PICK_STEP_MS = 24;
/** How long the dialog waits for the scene to load before the plain forge opens instead. */
const LOAD_MS = 2500;
const SOUND = { open: 'fx/runeforge-break-open', pick: 'fx/runeforge-break-pick', peek: 'fx/runeforge-break-peek', back: 'fx/runeforge-break-back', reroll: 'fx/runeforge-break-reroll' } as const;
const GAIN = 0.85;
/** Where the board's picture (3840 x 2143) lies in the scene (1600 x 900). */
const ART = { x: -258.34, y: -137.51, w: 2116.68 };
/** Scene places the page's own pieces are laid out on. */
const SPOT = { cards: [805, 392], cardW: 214, pitch: 236, title: [806, 684] } as const;
/** ...and on a phone, whose cards stand a little higher, clear of the Gold. */
const SMALL_SPOT = { cards: [805, 384] } as const;
/** The clock's bar, when the page has none to measure: left, right, middle. */
const CLOCK = [627, 973, 68] as const;
/** Room between the bar and a pill (scene px): the pill's gold stud stands 9 out of its end. */
const PILL_GAP = 20;
/** The two pills under the title's small line: their middle, and the room between them (scene px). */
const PILLS = { y: 808, gap: 44 } as const;
const SLOT_R = 0.3525;

let failed = false;
/** Can this machine and player have it? (Reduced motion, no WebGL 2, tests: no.) */
export const breakSupported = (): boolean => !failed && canRun();

const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
async function bitmap(url: string, o?: { crop?: readonly [number, number, number, number]; w: number; h: number }): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  const full = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  if (!o) return full;
  const [x, y, w, h] = o.crop ?? [0, 0, 1, 1];
  const cut = await createImageBitmap(full, Math.round(x * full.width), Math.round(y * full.height), Math.round(w * full.width), Math.round(h * full.height), { resizeWidth: o.w, resizeHeight: o.h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  full.close();
  return cut;
}
/** A scene rect as a share of the board's picture. */
const share = (x: number, y: number, w: number, h: number): [number, number, number, number] => { const k = ART.w, kh = (ART.w * 2143) / 3840; return [(x - ART.x) / k, (y - ART.y) / kh, w / k, h / kh]; };

const base = (): SceneState => ({ epic: false, T: 0, o: -1e6, r: 1e9, p: -1, k: 0, kb: false, ka: 1e9, sel: 0, h: [], m: [800, 450], now: [], old: [], px: [], py: 392, slot: [59.2, 567.6], slotR: 27, cam: [0, 0, 1] });

class Stage {
  private subs = new Set<() => void>();
  phase: BreakPhase = 'idle';
  /** A rune was taken and the minions are not back yet. */
  busy = false;
  private G: BreakGL | null = null;
  private scene: BreakScene | null = null;
  private loading: Promise<boolean> | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private shield: HTMLElement | null = null;
  private root: HTMLElement | null = null;
  private s = base();
  private real = { o: 0, r: -1, p: -1, k: 0 };
  private dir: 0 | 1 | -1 = 0;
  private speed = 1;
  private raf = 0;
  private last = 0;
  private map = { x: 0, y: 0, k: 1 };
  private toPaint: number[] = [];
  private gen = 0;
  private offer: readonly string[] = [];
  private hover = -1;
  private pickInfo: PickInfo | null = null;
  private aimed = false;
  private rows: { zone: HTMLElement; top: boolean }[] = [];
  private lifted = false;
  /** Pick time not played yet (ms), see `paced`. */
  private owed = 0;
  private rowsAt = 0;
  private sounds: FxSoundHandle[] = [];
  private dropT = 0;
  private lateT = 0;
  private words = false;
  private epoch = 0;

  subscribe = (f: () => void): (() => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  /** For React: changes only when what React shows must change. */
  snapshot = (): string => `${this.phase}|${failed ? 1 : 0}|${this.busy ? 1 : 0}`;
  private tell(phase: BreakPhase): void { if (phase !== this.phase) { this.phase = phase; } for (const f of [...this.subs]) f(); }

  /** Build the renderer and load the pictures, ahead of the forge (safe to call often). */
  prepare(): Promise<boolean> {
    if (!breakSupported()) return Promise.resolve(false);
    return (this.loading ??= this.load().catch((e: unknown) => { console.warn('[runeforge] plain forge:', e instanceof Error ? e.message : e); failed = true; this.end(); this.tell('idle'); return false; }));
  }
  private async load(): Promise<boolean> {
    const epoch = this.epoch, gone = (): boolean => epoch !== this.epoch, cv = document.createElement('canvas');
    cv.className = 'rfb-canvas pixi-screen'; // drawn in window px: in the spectate / replay frame the class undoes the smaller game's scale (stage.ts)
    cv.setAttribute('aria-hidden', 'true');
    this.canvas = cv;
    const G = new BreakGL(cv);
    this.G = G;
    cv.addEventListener('webglcontextlost', () => { if (this.G === G) { failed = true; this.end(); this.tell('idle'); } });
    const board = getComputedStyle(document.documentElement).getPropertyValue('--board').match(/url\(["']?([^"')]+)/)?.[1] ?? '/playingboard.webp', small = PHONE_SCENE ? 0.5 : 1;
    const pics = Promise.all([
      bitmap('/runeforge/edge.webp'), bitmap('/runeforge/shaft-basic.webp'), bitmap('/runeforge/shaft-epic.webp'),
      bitmap(board, { crop: share(260, 140, 1093.333, 500), w: Math.round(1640 * small), h: Math.round(750 * small) }),
      bitmap(board, { crop: share(0, 0, W, H), w: 1024 * small, h: 576 * small }),
    ]);
    pics.catch(() => {}); // awaited below; never unhandled if the shaders fail first
    while (!G.ready()) { await frame(); if (gone()) return false; }
    const [edge, sb, se, stone, all] = await pics;
    for (const [k, b] of [['edge', edge], ['shaftB', sb], ['shaftE', se], ['stone', stone], ['board', all]] as const) { if (gone()) return false; G.picture(k, b); b.close(); await frame(); }
    if (gone()) return false;
    this.scene = new BreakScene();
    // draw the heaviest moments once unseen, and settle how many rows this machine can afford
    const px = Math.min(window.devicePixelRatio || 1, 2), need = Math.min(ROWS[0]!, window.innerHeight * px);
    let step = Math.max(0, ROWS.filter((n) => n >= need).length - 1), ms = 0;
    for (;;) {
      this.fit(ROWS[step]!);
      // A graphics card asleep at its slow clock answers late, so the best of several draws is the honest number.
      ms = 1e9;
      for (let n = 0; n < 6 && (n < 3 || ms > STEP_MS); n++) {
        await frame(); if (gone()) return false;
        for (let i = 0; i < 3; i++) {
          const t = performance.now(), s = base();
          s.o = i ? 900 : 1500; this.scene.draw(G, s); G.end(0); G.gl.readPixels(0, 0, 1, 1, G.gl.RGBA, G.gl.UNSIGNED_BYTE, new Uint8Array(4));
          if (i) ms = Math.min(ms, performance.now() - t);
        }
      }
      if (ms <= STEP_MS || step >= ROWS.length - 1) break;
      step++;
    }
    if (ms > SLOW_MS) throw new Error(`a heavy frame took ${ms.toFixed(0)} ms`);
    if (import.meta.env.DEV) console.info(`[runeforge] ${ROWS[step]} rows, a heavy frame ${ms.toFixed(1)} ms`);
    this.rowsCap = ROWS[step]!;
    return true;
  }
  private rowsCap = 1080;
  private fit(rows: number): void {
    const w = window.innerWidth, h = window.innerHeight, r = Math.min(rows, Math.round(h * Math.min(window.devicePixelRatio || 1, 2)));
    // the canvas itself is always the screen's own pixels, so the words on the runes stay sharp however few rows the scene can afford
    const ch = Math.max(2, r, Math.min(MAX_OUT, Math.round(h * Math.min(window.devicePixelRatio || 1, 2))));
    this.G!.size(Math.max(2, Math.round((w / h) * r)), Math.max(2, r), PHONE_SCENE ? 0 : 4, Math.max(2, Math.round((w / h) * ch)), ch);
  }

  /** Measure the live board: where the scene lies on it, where the cards, the pills and the slot are. */
  private measure(): void {
    const bg = document.querySelector<HTMLElement>('.boardbg:not(.boardbg--combat)'), G = this.G;
    document.body.style.transform = '';
    if (bg && G) {
      const st = getComputedStyle(bg, '::after'), box = bg.getBoundingClientRect(), z = box.width / (bg.offsetWidth || 1);
      const w = Number.parseFloat(st.backgroundSize.split(',').pop()!) || bg.offsetWidth, h = (w * 2143) / 3840, pos = st.backgroundPosition.split(/,(?![^(]*\))/).pop()!;
      const off = [...pos.matchAll(/([-+]?)\s*([\d.]+)px/g)].map((m) => (m[1] === '-' ? -1 : 1) * Number(m[2]));
      const k = (w * z) / ART.w;
      this.map = { k, x: box.left + ((bg.offsetWidth - w) / 2 + (off[0] ?? 0)) * z - ART.x * k, y: box.top + ((bg.offsetHeight - h) / 2 + (off[1] ?? 0)) * z - ART.y * k };
    }
    this.view();
    const { x, y, k } = this.map, s = this.s, n = Math.max(1, this.offer.length), root = this.root;
    if (root?.isConnected) {
      // the page's own pieces (cards, title, pills), laid on the scene in stage px
      const at = (sx: number, sy: number): [number, number] => { const r = rectToStage({ left: x + sx * k, top: y + sy * k, width: 0, height: 0 }); return [r.left, r.top]; };
      const row = root.querySelector<HTMLElement>('.forge-cards'), card = root.querySelector<HTMLElement>('.runecard');
      const put = (e: HTMLElement | null, name: string, v: readonly [number, number]): void => { const [l, t] = at(v[0], v[1]); e?.style.setProperty(`--rfb-${name}-x`, `${l.toFixed(2)}px`); e?.style.setProperty(`--rfb-${name}-y`, `${t.toFixed(2)}px`); };
      const toggle = document.querySelector<HTMLElement>('.rfb-toggle');
      for (const e of [root, toggle]) e?.style.setProperty('--rfb-k', toStage(k).toFixed(4));
      const small = document.documentElement.hasAttribute('data-touch-small'), spot = small ? { ...SPOT, ...SMALL_SPOT } : SPOT;
      put(root, 'cards', spot.cards); put(root, 'title', SPOT.title);
      this.placePills();
      if (row && card?.offsetWidth) {
        const cw = card.offsetWidth, ch = card.offsetHeight;
        // on a phone the cards grow past the hole: their words must read
        const want = small ? Math.min((window.innerHeight * 0.6) / ch, (window.innerWidth * 0.8) / (n * cw * 1.06)) : Math.min((SPOT.cardW * k) / cw, (380 * k) / ch), pitch = small ? cw * 1.06 : (cw * SPOT.pitch) / SPOT.cardW;
        row.style.setProperty('--rfb-card', toStage(want).toFixed(4)); row.style.gap = `${(pitch - cw).toFixed(2)}px`;
      }
      const slots = [...root.querySelectorAll<HTMLElement>('.rfe-slot .runecard')];
      s.px = slots.map((e) => { const r = e.getBoundingClientRect(); return (r.left + r.width / 2 - x) / k; });
      const r0 = slots[0]?.getBoundingClientRect();
      if (r0) s.py = (r0.top + r0.height / 2 - y) / k;
    }
    this.aimSlot();
    this.findRows();
  }
  /** Re-roll is spent, so Inspect stands alone. Read only while Inspect is faded out: it never slides under the pointer. */
  private lone = false;
  /**
   * The pills sit under "Choose one rune to keep", centred as a pair (a lone Inspect takes the middle). While you look at the board your
   * hand is there, so Back to the runes stands beside the clock's bar instead, clear of its end wherever the page has it. A window that
   * ends under the title (a phone) has no room below: there both pills stand either side of the clock.
   */
  private placePills(): void {
    const root = this.root, toggle = document.querySelector<HTMLElement>('.rfb-toggle'), pill = root?.querySelector<HTMLElement>('.forge-reroll');
    if (!root?.isConnected || this.dir !== 0) return; // on its way to or from the board: Inspect is still fading where it was
    const { x, y, k } = this.map, put = (e: HTMLElement | null, name: string, sx: number, sy: number): void => {
      const r = rectToStage({ left: x + sx * k, top: y + sy * k, width: 0, height: 0 });
      e?.style.setProperty(`--rfb-${name}-x`, `${r.left.toFixed(2)}px`); e?.style.setProperty(`--rfb-${name}-y`, `${r.top.toFixed(2)}px`);
    };
    if (!this.up) this.lone = !!pill?.classList.contains('forge-reroll-spent');
    const u = toStage(k), a = (pill?.offsetWidth ?? 0) / u, b = (toggle?.offsetWidth ?? 0) / u, left = SPOT.title[0] - (a + PILLS.gap + b) / 2;
    const below = y + (PILLS.y + (toggle?.offsetHeight ?? 0) / u / 2 + 8) * k <= window.innerHeight * stageTheaterScale(); // the game's own foot, above the frame's bar
    const bar = document.querySelector('.statcell.time')?.getBoundingClientRect(), [bl, br, bm] = bar?.width ? [(bar.left - x) / k, (bar.right - x) / k, (bar.top + bar.height / 2 - y) / k] : CLOCK;
    if (below) put(root, 'reroll', left, PILLS.y); else put(root, 'reroll', bl - PILL_GAP - a, bm);
    if (!below || this.real.k >= 1) put(toggle, 'look', br + PILL_GAP, bm);
    else put(toggle, 'look', this.lone ? SPOT.title[0] - b / 2 : left + a + PILLS.gap, PILLS.y);
  }
  /** The free rune socket the pick will land in (its own hero-power slot for a hero's forge). */
  private aimSlot(): void {
    const { x, y, k } = this.map;
    let slot: Element | null = null;
    {
      const rack = document.querySelector('.questbadges'), used = rack?.querySelectorAll('.questbadge').length ?? 0;
      slot = rack?.querySelector(`.quest-slot-${Math.min(3, used + 1)}`) ?? null;
    }
    const r = slot?.getBoundingClientRect();
    if (r && r.width > 0) { this.s.slot = [(r.left + r.width / 2 - x) / k, (r.top + r.height / 2 - y) / k]; this.s.slotR = (Math.max(r.width, r.height) * SLOT_R) / k; }
  }
  /** The camera is a transform on the whole page, canvas and all, so the board and the hole in it stay one thing. */
  private view(): void {
    const G = this.G, { x, y, k } = this.map, w = window.innerWidth, h = window.innerHeight;
    if (!G) return;
    G.vw[0] = (2 * k) / w; G.vw[1] = (2 * k) / h; G.vw[2] = (2 * (x + 800 * k)) / w - 1; G.vw[3] = 1 - (2 * (y + 450 * k)) / h;
  }
  private findRows(): void {
    const { y, k } = this.map;
    this.rows = (['tavern', 'warband'] as const).flatMap((z) => {
      const zone = document.querySelector<HTMLElement>(`.zone[data-zone="${z}"]`);
      return zone ? [{ zone, top: z === 'tavern' }] : [];
    });
    for (const r of this.rows) {
      const b = r.zone.getBoundingClientRect(), z = b.height / (r.zone.offsetHeight || 1);
      const top = ((y + 166 * k) - b.top) / z, bottom = (b.bottom - (y + 616 * k)) / z;
      r.zone.style.setProperty('--rfb-clip', `inset(${top.toFixed(1)}px -200px ${bottom.toFixed(1)}px -200px)`);
    }
  }
  /** While any of the scene is on screen the minions stand OVER it: under it, its painted table would hide them for as long as it fades. */
  private lift(on: boolean): void {
    if (on === this.lifted) return;
    this.lifted = on;
    for (const r of this.rows) r.zone.classList.toggle('rfb-row', on);
  }
  /** Slide the two minion rows out under the rim (1) and back (0). */
  private slide(u: number): void {
    if (u === this.rowsAt) return;
    const e = rowSlide(u), k = this.map.k;
    this.rowsAt = u;
    for (const r of this.rows) {
      const d = toStage((r.top ? -262 : 258) * e * k);
      // read live: a rune can put a new minion on the board while the row is away
      for (const c of r.zone.children) if (c instanceof HTMLElement) c.style.translate = u ? `0 ${d.toFixed(2)}px` : '';
      r.zone.classList.toggle('rfb-cut', u > 0); r.zone.classList.toggle('rfb-out', u >= 1);
    }
  }

  /** The forge's dialog is up (or back after a remount). `seen`: this opening has already played, so it stands ready. */
  open(root: HTMLElement, offer: readonly string[], o: { epic: boolean; speed?: number; seen: boolean; away: boolean }): void {
    window.clearTimeout(this.dropT);
    this.root = root; this.speed = o.speed ?? 1;
    if (this.phase === 'opening' || this.phase === 'choosing') { this.listen(root); this.measure(); this.repaint(offer); return; } // a remount
    if (this.phase === 'picking') this.end();
    this.offer = offer; this.s = base(); this.s.epic = o.epic; this.s.h = offer.map(() => 0);
    this.real = { o: o.seen ? realOf('open', OPEN_END) : 0, r: -1, p: -1, k: o.away ? 1 : 0 };
    this.s.k = o.away ? 1 : 0; this.dir = 0;
    document.body.classList.add('rfbreak');
    this.tell('opening');
    this.listen(root);
    this.cover(!o.away);
    const epoch = this.epoch, late = window.setTimeout(() => { if (epoch === this.epoch && !this.raf) { failed = true; this.end(); this.tell('idle'); } }, LOAD_MS);
    void this.prepare().then((ok) => {
      window.clearTimeout(late);
      if (!ok || epoch !== this.epoch || this.phase === 'idle' || !this.canvas) return;
      stageHost().appendChild(this.canvas); this.soften();
      this.fit(this.rowsCap); this.measure(); this.repaint(offer);
      window.addEventListener('resize', this.onResize); this.unstage?.(); this.unstage = onStageChange(this.onResize); // the frame opened or closed (heard again once it has settled)
      if (!o.seen) this.sound('open');
      this.last = performance.now(); this.raf = requestAnimationFrame(this.tick);
    });
  }
  private unstage: (() => void) | null = null;
  private onResize = (): void => { if (this.G && this.canvas?.isConnected) { this.fit(this.rowsCap); this.measure(); if (this.phase !== 'picking') this.repaint(this.offer); } };
  private heard: HTMLElement | null = null;
  private listen(root: HTMLElement): void {
    if (this.heard === root) return;
    this.heard = root;
    const at = (e: Event): number => { const el = (e.target as Element | null)?.closest?.('.rfe-slot'); return el ? Number((el as HTMLElement).dataset.rfeIndex) : -1; };
    root.addEventListener('pointermove', (e) => { this.hover = e.pointerType === 'touch' ? -1 : at(e); this.mouse = [(e.clientX - this.map.x) / this.map.k, (e.clientY - this.map.y) / this.map.k]; });
    root.addEventListener('pointerleave', () => { this.hover = -1; });
    root.addEventListener('focusin', (e) => { if ((e.target as Element).matches?.(':focus-visible')) { this.hover = at(e); this.mouse = [this.s.px[this.hover] ?? 800, this.s.py]; } });
    root.addEventListener('focusout', () => { this.hover = -1; });
  }
  private mouse: [number, number] = [800, 450];
  /** The cards changed (Gold, text, size): paint them again, a card a frame. */
  repaint(offer: readonly string[]): void { this.offer = offer; this.toPaint = offer.map((_, i) => i); }
  /** New runes: the old ones start to turn on the press, and each new face is painted before its card is edge on (`turnBy`). */
  reroll(offer: readonly string[]): void {
    this.dropOld();
    this.upload = []; this.s.old = this.s.now; this.s.now = [...this.s.old]; this.gen++; this.offer = offer; this.s.h = offer.map((_, i) => this.s.h[i] ?? 0);
    this.toPaint = offer.map((_, i) => i); this.unturned = new Set(this.toPaint); this.real.r = 0;
    if (this.raf) this.measure();
    // every picture is decoded at once, off the thread
    const root = this.root, epoch = this.epoch;
    if (root) offer.forEach((id, i) => {
      const el = root.querySelector<HTMLElement>(`.rfe-slot[data-rfe-index="${i}"] .runecard`);
      if (el && !this.arts.has(id)) void artOf(el).catch(() => null).then((a) => { if (epoch !== this.epoch || this.arts.has(id)) a?.close(); else if (a !== undefined) this.arts.set(id, a); });
    });
    this.sound('reroll');
  }
  /** Cards whose new face is not painted yet. The flip never passes the moment the first of them would show it. */
  private unturned = new Set<number>();
  private dropOld(): void { const used = new Set(this.s.now.flatMap((f) => (f ? [f.key, f.art] : []))); for (const f of this.s.old) if (f && !used.has(f.key)) { this.G?.drop(f.key); this.G?.drop(f.art); } this.s.old = []; }
  private arts = new Map<string, ImageBitmap | null>();
  private waiting = false;
  private upload: (() => void)[] = [];
  /** One small step of painting a frame: a card is decoded off the thread, painted, then sent up in two goes. */
  private paintOne(): void {
    const send = this.upload.shift(), G = this.G, root = this.root;
    if (send) { send(); return; }
    const i = this.toPaint[0];
    if (i === undefined || this.waiting || !G || !root?.isConnected) return;
    const el = root.querySelector<HTMLElement>(`.rfe-slot[data-rfe-index="${i}"] .runecard`), id = this.offer[i];
    if (!el || !id) { this.toPaint.shift(); return; }
    const pic = this.arts.get(id), epoch = this.epoch;
    if (pic === undefined) {
      this.waiting = true;
      void artOf(el).catch(() => null).then((a) => { this.waiting = false; if (epoch !== this.epoch || this.arts.has(id)) { a?.close(); return; } if (a !== undefined) this.arts.set(id, a); });
      return;
    }
    const k = this.map.k, box = el.getBoundingClientRect(), res = Math.min(3, ((box.width / (el.offsetWidth || 1)) * G.canvas.height * CARD_OVER) / window.innerHeight);
    const out = paintCard(el, id, 1 / k, res, !el.classList.contains('cantafford'), pic);
    if (!out) return;
    this.toPaint.shift();
    const key = `card${this.gen}:${i}`, art = `art${this.gen}:${i}`;
    this.upload.push(() => G.picture(key, out.card, true));
    this.upload.push(() => {
      if (out.round) G.picture(art, out.round, true);
      this.s.now[i] = { ...out.face, key, art };
      this.unturned.delete(i);
    });
  }
  /** Look at the board (true) or come back to the runes. */
  look(away: boolean): void {
    if (this.phase !== 'choosing' && this.phase !== 'opening') return;
    if (away === (this.dir === 1 || (this.dir === 0 && this.real.k >= 1))) return;
    if (away && this.s.o < OPEN_END) this.real.o = realOf('open', OPEN_END);
    this.dir = away ? 1 : -1; this.s.r = 1e9; this.real.r = -1; this.hover = -1;
    if (!away) this.measure();
    this.cover(true);
    this.sound(away ? 'peek' : 'back');
  }
  /** The runes can be taken. */
  ready(): boolean { return this.raf !== 0 && this.phase === 'choosing' && this.real.k === 0 && this.dir === 0; }
  /** Rune `i` was taken. Call before the buy goes through (the cards are still up). False: the scene cannot play it. */
  pick(i: number, info: PickInfo): boolean {
    if (!this.raf || this.phase === 'idle' || this.phase === 'picking' || !this.s.now[i] || this.unturned.has(i)) return false;
    if (this.real.k > 0) { this.real.k = 0; this.s.k = 0; this.dir = 0; }
    this.ghost();
    if (this.real.o < realOf('open', OPEN_END)) this.real.o = realOf('open', OPEN_END);
    this.s.sel = i; this.real.p = 0; this.owed = 0; this.real.r = -1; this.s.r = 1e9; this.hover = -1; this.pickInfo = info; this.aimed = false;
    this.toPaint = []; this.upload = [];
    this.cover(true);
    this.sound('pick');
    this.busy = true;
    this.tell('picking');
    return true;
  }
  /** The words and pills fade on their own as the dialog leaves. */
  private ghost(): void {
    const app = this.root?.parentElement, toggle = document.querySelector<HTMLElement>('.rfb-toggle');
    if (!this.root || !app) return;
    const g = this.root.cloneNode(true) as HTMLElement, all = [g, ...(toggle ? [toggle.cloneNode(true) as HTMLElement] : [])];
    g.querySelector('.forge-cards')?.remove();
    for (const e of all) { e.classList.add('rfb-ghost'); e.setAttribute('aria-hidden', 'true'); e.removeAttribute('role'); e.inert = true; app.appendChild(e); window.setTimeout(() => e.remove(), 220); }
  }
  /** The dialog has gone. Unless a rune was taken, the scene goes with it (a moment later: a remount in the same task keeps it). */
  close(root: HTMLElement): void {
    if (this.root !== root) return;
    this.root = null; this.heard = null;
    if (this.phase === 'picking') return;
    window.clearTimeout(this.dropT);
    this.dropT = window.setTimeout(() => { if (!this.root && this.phase !== 'picking') { this.end(true); this.tell('idle'); } }, 30);
  }
  /** Nothing to show after all: give the memory back. */
  release(): void { if (this.phase === 'idle' && this.loading) this.end(); }
  /** Leave at once (the turn ended, the run changed). */
  leave(): void { if (this.phase === 'idle') return; this.pickInfo?.onSlam(); this.end(true); this.tell('idle'); }
  private end(fade = false): void {
    this.epoch++; window.clearTimeout(this.dropT); cancelAnimationFrame(this.raf); this.raf = 0;
    window.removeEventListener('resize', this.onResize); this.unstage?.(); this.unstage = null;
    this.slide(0); this.lift(false); this.rows = []; this.rowsAt = 0; this.unturned.clear(); this.cover(false); this.clear(false); this.blur(false); this.say(false);
    { const soft = this.soft; this.soft = null; if (soft) window.setTimeout(() => soft.remove(), 320); }
    window.clearTimeout(this.lateT); this.hush(180);
    document.body.classList.remove('rfbreak'); document.body.style.transform = ''; document.body.style.willChange = '';
    const cv = this.canvas, gl = this.G?.gl;
    this.canvas = null; this.G = null; this.scene = null; this.loading = null; this.pickInfo = null; this.root = null; this.heard = null; this.toPaint = []; this.upload = []; this.waiting = false; this.dir = 0;
    for (const a of this.arts.values()) a?.close();
    this.arts.clear();
    this.phase = 'idle'; this.busy = false;
    const gone = (): void => { cv?.remove(); loseContextSoon(gl); };
    if (fade && cv?.isConnected) { cv.classList.add('rfb-fade'); window.setTimeout(gone, 170); } else gone();
  }
  private cover(on: boolean): void {
    if (on && !this.shield) { this.shield = document.createElement('div'); this.shield.className = 'rfb-shield'; stageHost().appendChild(this.shield); }
    else if (!on) { this.shield?.remove(); this.shield = null; }
  }
  private cleared = false;
  /** While the hole is open, what hangs over its edge and has no use now (the Tier up price) fades out: the light would cut it in half. */
  private clear(on: boolean): void { if (on !== this.cleared) { this.cleared = on; document.body.classList.toggle('rfb-open', on); } }
  private blurred = false;
  private soft: HTMLElement | null = null;
  private blur(on: boolean): void { if (on !== this.blurred) { this.blurred = on; document.body.classList.toggle('rfb-blur', on); } }
  /** A second copy of the backdrop, already blurred, that only fades in and out over the sharp one: the blur is painted once, never a frame. */
  private soften(): void {
    if (this.soft?.isConnected) return;
    const tex = document.querySelector<HTMLElement>('.boardbg:not(.boardbg--combat) > .boardbg-tex');
    if (!tex) return;
    this.soft = document.createElement('div'); this.soft.className = 'rfb-soft'; this.soft.setAttribute('aria-hidden', 'true');
    this.soft.appendChild(tex.cloneNode(false)); tex.after(this.soft);
  }
  private up = false;
  private say(on: boolean, up = false): void {
    if (on !== this.words) { this.words = on; document.body.classList.toggle('rfb-words', on); }
    if (up !== this.up) { if (up) this.placePills(); this.up = up; document.body.classList.toggle('rfb-up', up); }
  }
  private hush(ms: number): void { for (const h of this.sounds) h.stop(ms); this.sounds = []; }
  private sound(k: keyof typeof SOUND): void {
    this.hush(1100);
    if (this.speed > 1.5) return; // a fast replay: the clips would trail the picture
    window.clearTimeout(this.lateT);
    const t0 = performance.now(), go = (): void => { // a clip still being decoded comes in late, at the right place
      const late = performance.now() - t0, h = playFxSound(SOUND[k], { bus: 'ui', gain: GAIN, ...(late > 8 ? { startOffsetMs: late, fadeInMs: 40 } : {}) });
      if (h) this.sounds.push(h); else if (late < 700) this.lateT = window.setTimeout(go, 40);
    };
    go();
  }

  /** The buy makes one long frame just after the press. The pick's clock does not leap over it: it takes a frame's worth, and catches up with
   *  its sound a little at a time while the rune is on its way. */
  private paced(dt: number): number {
    const take = Math.min(dt, PICK_STEP_MS * this.speed), back = Math.min(this.owed, take * 0.25);
    this.owed += dt - take - back;
    return take + back;
  }
  private tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = clamp(now - this.last, 0, 100) * this.speed, { s, real, G, scene } = this;
    this.last = now;
    if (!G || !scene) return;
    s.T += dt; real.o += dt; s.o = warp('open', real.o);
    if (this.toPaint.length || this.upload.length) this.paintOne();
    if (real.r >= 0) { real.r = Math.min(real.r + dt, this.unturned.size ? realOf('reroll', turnBy(Math.min(...this.unturned))) : Infinity); s.r = warp('reroll', real.r); if (s.r > 1100) { real.r = -1; s.r = 1e9; this.dropOld(); } }
    if (real.p >= 0) {
      if (!this.aimed && real.p > 0) { // the buy has gone through: aim at the badge itself (measured with the camera still)
        this.aimed = true; document.body.style.transform = '';
        const at = this.pickInfo?.target();
        if (at) s.slot = [(at.x - this.map.x) / this.map.k, (at.y - this.map.y) / this.map.k];
      }
      real.p += this.paced(dt); s.p = warp('pick', real.p);
    }
    if (this.dir) {
      real.k = clamp(real.k + (this.dir * dt) / (this.dir > 0 ? PEEK_MS : RETURN_MS));
      s.kb = this.dir < 0; s.ka = 1e9;
      if (this.dir > 0 ? real.k >= 1 : real.k <= 0) { window.clearTimeout(this.lateT); this.hush(PEEK_FADE_MS); }
      if (real.k >= 1 && this.dir > 0) { this.dir = 0; s.ka = 0; s.kb = false; this.cover(false); }
      if (real.k <= 0 && this.dir < 0) { this.dir = 0; s.kb = false; }
      s.k = real.k;
    } else if (s.k >= 1) s.ka += dt * PEEK_TAIL;
    const e = 1 - Math.exp(-dt * 0.014), live = this.ready();
    for (let i = 0; i < s.h.length; i++) s.h[i] = s.h[i]! + ((live && this.hover === i ? 1 : 0) - s.h[i]!) * e;
    s.m[0] += (this.mouse[0] - s.m[0]) * e; s.m[1] += (this.mouse[1] - s.m[1]) * e;
    if (this.phase === 'opening' && real.o >= READY_MS && this.s.now.length >= this.offer.length && !this.toPaint.length && !this.upload.length) this.tell('choosing');
    const held = this.phase === 'choosing' && real.k === 0 && this.dir === 0 && (real.r < 0 || real.r >= REROLL_READY_MS) && !this.unturned.size;
    if (this.phase !== 'picking' && !(real.k >= 1 && !this.dir)) this.cover(!held);
    this.say(s.p < 0 && wordsAlpha(s) > 0.02 && this.dir !== 1, s.p < 0 && s.o >= 1760 && this.dir === 0 && (real.r < 0 || real.r >= REROLL_READY_MS)); // Inspect fades out before it moves
    if (this.pickInfo && s.p >= 690) { const f = this.pickInfo; this.pickInfo = null; f.onSlam(); }
    if (this.busy && real.p >= BOARD_BACK_MS) this.cover(false);
    if (this.busy && real.p >= MINIONS_BACK_MS) { this.busy = false; this.tell('picking'); }
    const none = nothingToDraw(s);
    this.clear(rowsAway(s) > 0); this.blur(outOfFocus(s, this.dir === 1));
    this.lift(!none);
    this.slide(rowsAway(s));
    this.canvas!.style.visibility = none ? 'hidden' : '';
    if (!none) {
      scene.draw(G, s); G.end();
      const [cx, cy, cz] = s.cam, moved = cz !== 1 || cx !== 0 || cy !== 0, st = document.body.style, k = this.map.k;
      const move = moved ? `translate(${toStage(cx * k).toFixed(2)}px, ${toStage(cy * k).toFixed(2)}px) scale(${cz.toFixed(5)})` : '';
      if (st.transform !== move) { st.transform = move; st.willChange = moved ? 'transform' : ''; }
    }
    if (s.p >= PICK_END + 20) { this.end(); this.tell('idle'); }
  };
  /** Test and tuning: put the scene at one moment. */
  debug(): { s: SceneState; real: { o: number; r: number; p: number; k: number }; draw: () => void } {
    return { s: this.s, real: this.real, draw: () => { if (this.G && this.scene) { this.scene.draw(this.G, this.s); this.G.end(); } } };
  }
}
export const forgeStage = new Stage();
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __runeforge?: Stage }).__runeforge = forgeStage;
