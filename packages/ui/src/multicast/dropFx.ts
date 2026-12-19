/**
 * MULTICAST DROP IN, the play (R-FX-MULTICAST-DROP-01, owner 2026-12-18). The picture is `dropDraw.ts`; this file
 * owns WHEN it plays, what it is drawn with, and everything that has to be given back.
 *
 * One play is one spot (a minion, a Shop offer, or the middle of the row for a spell with no target) and every extra
 * cast that landed there this action. The sim tells it once per extra cast (`RunState.recastFx`), so nothing here counts.
 *
 * PERF: plays are POOLED (`warmMulticastDrop` builds one at boot, its sprites grown to a full play's need); a frame moves
 * sprites that already exist and allocates nothing. The small textures are painted once. A spell's art is cut to its
 * soft oval once per spell and kept (the last few). Rects are read ONCE, when a play starts. The FX clock drives it; a
 * wall-clock end means a hidden tab cannot strand it. The minion's flinch is a `scale` Web Animation, always cancelled
 * at the end.
 *
 * The Pixi layer sits over the whole card, so the copy and its glow are cut (an inverse mask) around the Attack and
 * Health badges: the numbers read on top, as the concept drew them.
 */
import { Container, Graphics, RenderTexture, Sprite, Texture, type Renderer } from 'pixi.js';
import type { RecastFx } from '@game/sim';
import { artFor } from '../art';
import { pixiFx } from '../pixiFx';
import { sfx } from '../sfx';
import {
  CARD_W, COPY_WASH, DROP, KICK_MS, LAYER, MAX_LAND_DELAY, PIC, RINGS, drawDrop, dropHitAt, dropLength, dropStartAt,
  glassColor, glassRgb, kickFrames, ringPixel, type DropLand, type DropSink, type DropSpot,
} from './dropDraw';

// ───────────────────────────────────────────── the painted textures ───────────────────────────────────────────────
const sst = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
/** A round texture painted pixel by pixel: `at(d, angle)` gives alpha and colour. */
function paint(size: number, at: (d: number, an: number) => { a: number; rgb: readonly [number, number, number] }): Texture {
  const [c, g] = canvas(size, size);
  if (!g) return Texture.WHITE;
  const img = g.createImageData(size, size), px = img.data, h = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + 0.5 - h) / h, v = (y + 0.5 - h) / h, p = at(Math.hypot(u, v), Math.atan2(v, u)), o = (y * size + x) * 4;
    px[o] = p.rgb[0]; px[o + 1] = p.rgb[1]; px[o + 2] = p.rgb[2];
    px[o + 3] = Math.round(255 * Math.min(1, Math.max(0, p.a)));
  }
  g.putImageData(img, 0, 0);
  return Texture.from(c);
}

/** The concept's 390 x 465 copy canvas: the art's oval (its `oval`) cut soft by its radial fade (`body(art, 'none')`).
 *  `fill` paints the oval with the art, or white for the silhouette. */
const CW = 390, CH = 465;
function cutCopy(fill: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement | null {
  const [c, g] = canvas(CW, CH);
  if (!g) return null;
  g.scale(0.75, 0.75);
  g.translate(52, 40);
  g.save();
  g.beginPath(); g.ellipse(413 * 0.5, 500 * 0.527, 413 * 0.395, 500 * 0.427, 0, 0, Math.PI * 2); g.clip();
  fill(g);
  g.restore();
  g.globalCompositeOperation = 'destination-in';
  g.translate(206, 248); g.scale(1, 1.2);
  const gr = g.createRadialGradient(0, 0, 96, 0, 0, 168);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.72, 'rgba(0,0,0,.92)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(-300, -300, 600, 600);
  return c;
}
const drawArt = (img: CanvasImageSource) => (g: CanvasRenderingContext2D): void => { const s = 500 * 0.9; g.drawImage(img, 413 / 2 - s / 2, 500 * 0.08, s, s); };

interface Painted { glow: Texture; dark: Texture; rings: Texture[]; shape: Texture }
let painted: Painted | null = null;
function textures(): Painted {
  if (painted) return painted;
  const white = [255, 255, 255] as const;
  const rings: Texture[] = [];
  for (const kind of Object.keys(RINGS).map(Number)) {
    rings[kind] = paint(256, (d, an) => { const p = ringPixel(kind, d, an); return { a: p.a, rgb: glassRgb(p.heat) }; });
  }
  const shape = cutCopy((g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 413, 500); });
  painted = {
    glow: paint(128, (d) => ({ a: Math.exp(-d * d * 4.2) * sst(1, 0.7, d), rgb: white })),
    dark: paint(128, (d) => ({ a: Math.exp(-d * d * 3.4) * sst(1, 0.7, d), rgb: [13, 6, 8] })),
    rings,
    shape: shape ? Texture.from(shape) : Texture.WHITE,
  };
  return painted;
}

// ───────────────────────────────────────────── a spell's art, as its copy ─────────────────────────────────────────
/** The spells whose copy is cut, newest last. A handful: a turn rarely casts more than a few different spells. */
const ART_KEEP = 8;
const arts = new Map<string, Texture | null>();
/** Upload a texture to the GPU now (its own task), so its first draw does not pay for it inside a frame. */
function upload(t: Texture): void {
  const system = (pixiFx.renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
  try { system?.initSource?.(t.source); } catch { /* a lost context: the first draw uploads it as before */ }
}
/** The spell's copy if it is ready; starts cutting it if not. `null` while loading, or when the spell has no art.
 *  OFF THE FRAME: the picture is decoded (`img.decode`), cut, and uploaded in three separate tasks, so neither a play's
 *  first frame nor a frame of a drag pays for it (measured: done inline it made one 4.4 to 5.5 ms frame). */
function artOf(spellId: string): Texture | null {
  const have = arts.get(spellId);
  if (have !== undefined) return have;
  arts.set(spellId, null);
  const url = artFor(spellId);
  if (!url || typeof Image === 'undefined') return null;
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  const ready = typeof img.decode === 'function' ? img.decode() : new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = rej; });
  ready.then(() => {
    setTimeout(() => {
      if (!arts.has(spellId) || arts.get(spellId)) return;
      const c = img.naturalWidth > 0 ? cutCopy(drawArt(img)) : null;
      if (!c) return;
      // An ImageBitmap (made off the main thread) uploads without reading the canvas back from the GPU.
      const bitmap = typeof createImageBitmap === 'function' ? createImageBitmap(c) : Promise.resolve<HTMLCanvasElement>(c);
      void bitmap.then((src) => {
        setTimeout(() => {
          if (!arts.has(spellId)) { if ('close' in src) src.close(); return; }
          const tex = Texture.from(src);
          upload(tex);
          arts.set(spellId, tex);
          while (arts.size > ART_KEEP) {
            const old = arts.keys().next().value as string;
            arts.get(old)?.destroy(true);
            arts.delete(old);
          }
        }, 0);
      }).catch(() => { /* no copy: the play shows the halo and rings */ });
    }, 0);
  }).catch(() => { /* no art: the play shows the halo and rings without a copy */ });
  return null;
}

// ───────────────────────────────────────────── one play's sprites ─────────────────────────────────────────────────
/** A run of sprites of one picture in one blend: `next()` hands out the next one, `end()` hides the rest. */
class Run {
  private readonly list: Sprite[] = [];
  private at = 0;
  private shown = 0;
  most = 0;
  constructor(private readonly box: Container, private readonly tex: () => Texture, private readonly add: boolean) {}
  grow(): Sprite {
    const s = new Sprite(this.tex());
    s.anchor.set(0.5);
    s.visible = false;
    if (this.add) s.blendMode = 'add';
    this.box.addChild(s);
    this.list.push(s);
    return s;
  }
  next(): Sprite {
    const s = this.list[this.at] ?? this.grow();
    this.at += 1;
    s.visible = true;
    return s;
  }
  /** Count one without drawing it (the warm-up's dry run). */
  tick(): void { this.at += 1; }
  end(): void {
    if (this.at > this.most) this.most = this.at;
    for (let i = this.at; i < this.shown; i++) this.list[i]!.visible = false;
    this.shown = Math.min(this.at, this.list.length); // the warm-up's dry run counts sprites that are not made yet
    this.at = 0;
  }
  /** Grow to `n` sprites now, so a play never grows mid-flight. */
  reserve(n: number): void { while (this.list.length < n) this.grow(); }
  setTexture(t: Texture): void { for (const s of this.list) s.texture = t; }
  get size(): number { return this.list.length; }
  get used(): number { return this.at; }
}

/** The picture kinds that are not the copy, and the sprite size their texture is painted at. */
const SIZE: Record<number, number> = { [PIC.GLOW]: 128, [PIC.DARK]: 128, [PIC.RING_AURA]: 256, [PIC.RING_PULSE]: 256, [PIC.RING_STAT]: 256, [PIC.RING_THIN]: 256 };

/** A play's layers: behind the minions, and in front of them (the halo, then the copy, then the number rings). Each
 *  layer draws its laid-over light first and its added light after: the concept's part-additive blend, split in two. */
class DropStage implements DropSink {
  private readonly underBox = new Container();
  private readonly overBox = new Container();
  /** [layer][pic][0 = laid over, 1 = added] */
  private readonly runs: Array<Array<[Run, Run] | undefined>> = [[], [], [], []];
  private readonly art: Run;
  private readonly wash: Run;
  private artTex: Texture = Texture.EMPTY;
  private offs: Array<() => void> = [];
  private dry = false;
  constructor() {
    const t = textures();
    const boxes = [this.underBox, new Container(), new Container(), new Container()];
    // The halo over the minion and the copy sit BENEATH its numbers in the concept. The Pixi layer is over the whole
    // card, so the two are cut round the Attack and Health badges instead (`holes`, an inverse mask set per play).
    this.beneath.addChild(boxes[LAYER.MID]!, boxes[LAYER.ART]!);
    this.overBox.addChild(this.beneath, boxes[LAYER.TOP]!, this.holes);
    for (const layer of [LAYER.UNDER, LAYER.MID, LAYER.TOP]) {
      const lay = new Container(), add = new Container();
      boxes[layer]!.addChild(lay, add);
      for (const pic of [PIC.GLOW, PIC.DARK, PIC.RING_AURA, PIC.RING_PULSE, PIC.RING_STAT, PIC.RING_THIN, PIC.FLASH]) {
        const tex = pic === PIC.GLOW ? (): Texture => t.glow : pic === PIC.DARK ? (): Texture => t.dark : pic === PIC.FLASH ? (): Texture => t.shape : (): Texture => t.rings[pic]!;
        this.runs[layer]![pic] = [new Run(lay, tex, false), new Run(add, tex, true)];
      }
    }
    // The copy and its pale-blue wash, drawn as pairs in one container so each wash sits right over its own copy
    // (`reserveArt` grows them two at a time).
    this.artBox = boxes[LAYER.ART]!;
    this.art = new Run(this.artBox, () => this.artTex, false);
    this.wash = new Run(this.artBox, () => t.shape, false);
  }
  private readonly artBox: Container;
  private readonly beneath = new Container();
  private readonly holes = new Graphics();
  /** Cut the halo and the copy round each landing minion's numbers, so they read on top as in the concept. */
  private cutHoles(lands: readonly DropLand[]): void {
    this.holes.clear();
    let any = false;
    for (const l of lands) {
      if (!(l.r > 0)) continue;
      const r = (l.r * 31) / 30;
      this.holes.circle(l.ax, l.ay, r).circle(l.hx, l.hy, r);
      any = true;
    }
    if (any) { this.holes.fill(0xffffff); this.beneath.setMask({ mask: this.holes, inverse: true }); }
    else this.beneath.mask = null;
  }
  /** Run the whole of a big play once without drawing, then grow every run to what it needed. */
  prewarm(spot: DropSpot, n: number): void {
    this.dry = true;
    for (let t = 0; t < dropLength(n); t += 8) { drawDrop(this, t, n, spot); this.end(); }
    this.dry = false;
    for (const layer of this.runs) for (const pair of layer) if (pair) for (const r of pair) r.reserve(r.most);
    this.reserveArt(this.art.most);
  }
  /** The copy's sprites are pairs (copy, then its wash) in ONE container, so the order is copy, wash, copy, wash. */
  private reserveArt(n: number): void {
    while (this.art.size < n) {
      this.art.grow();
      this.wash.grow().tint = COPY_WASH; // added right after its copy, so it draws over it
    }
  }
  mount(scale: number, art: Texture | null, lands: readonly DropLand[] = []): void {
    this.cutHoles(lands);
    this.overBox.scale.set(scale);
    this.underBox.scale.set(scale);
    this.setArt(art);
    this.offs = [pixiFx.mountLayer(this.overBox), pixiFx.mountLayer(this.underBox, 'under')];
  }
  /** Give the copy its picture (it may arrive a frame or two after the play starts). */
  setArt(art: Texture | null): void {
    const t = art ?? Texture.EMPTY;
    if (t === this.artTex) return;
    this.artTex = t;
    this.art.setTexture(t);
  }
  get hasArt(): boolean { return this.artTex !== Texture.EMPTY; }
  q(layer: number, pic: number, x: number, y: number, w: number, h: number, rot: number, heat: number, alpha: number, add: number): void {
    if (alpha <= 0.003 || w <= 0 || h <= 0) return;
    if (pic === PIC.ART) {
      if (this.dry) { this.art.tick(); return; }
      if (this.artTex === Texture.EMPTY) return;
      if (this.art.used >= this.art.size) this.reserveArt(this.art.size + 1);
      const s = this.art.next(), m = this.wash.next();
      // mirrored: it is the spell given back. Laid at alpha * (1 - wash) with the wash over it at alpha * wash: the
      // concept's mix toward pale blue, in two normal sprites.
      for (const sp of [s, m]) { sp.position.set(x, y); sp.scale.set((-2 * w) / 390, (2 * h) / 465); sp.rotation = rot; }
      s.alpha = Math.min(1, alpha * (1 - heat));
      m.alpha = Math.min(1, alpha * heat);
      return;
    }
    const pair = this.runs[layer]?.[pic];
    if (!pair) return;
    for (let i = 0; i < 2; i++) {
      const part = i === 0 ? 1 - add : add;
      if (part <= 0.001) continue;
      const r = pair[i]!;
      if (this.dry) { r.tick(); continue; }
      const s = r.next(), size = pic === PIC.FLASH ? 0 : SIZE[pic]!;
      s.position.set(x, y);
      if (pic === PIC.FLASH) s.scale.set((2 * w) / 390, (2 * h) / 465); else s.scale.set((2 * w) / size, (2 * h) / size);
      s.rotation = rot;
      s.alpha = Math.min(1, alpha * part);
      if (pic === PIC.GLOW) s.tint = glassColor(heat);
    }
  }
  /** Close the frame: hide whatever this frame did not use. */
  end(): void {
    for (const layer of this.runs) for (const pair of layer) if (pair) { pair[0].end(); pair[1].end(); }
    this.art.end();
    this.wash.end();
  }
  /** WARM-UP: draw a landing frame and a falling frame once into a tiny texture on this GL context (`slot`), so the
   *  blends, the inverse mask and every texture are compiled and uploaded at boot, not in a play's first frame
   *  (measured: the first play of a session otherwise had a 17 ms and a 12 ms frame as the copy first drew). */
  warmRender(renderer: Renderer, slot: 'over' | 'under'): void {
    const spot = warmSpot(), rt = RenderTexture.create({ width: 16, height: 16 });
    const box = slot === 'under' ? this.underBox : this.overBox;
    try {
      this.setArt(textures().shape);
      this.cutHoles(spot.lands);
      for (const t of [dropStartAt(0) + 60, dropHitAt(0) + 5]) {
        drawDrop(this, t, 1, spot);
        this.end();
        renderer.render({ container: box, target: rt, clear: true });
      }
    } catch { /* a lost context: the first play compiles it as before */ }
    this.end(); this.end();
    this.cutHoles([]);
    this.setArt(null);
    rt.destroy(true);
  }
  unmount(): void {
    for (const off of this.offs) off();
    this.offs = [];
    this.end(); this.end(); // nothing drawn twice: every sprite hidden
    this.setArt(null);
  }
  destroy(): void { this.overBox.destroy({ children: true }); this.underBox.destroy({ children: true }); }
  /** How many sprites this stage holds (tests and the bench: a play must not grow it frame after frame). */
  get sprites(): number {
    let n = this.art.size + this.wash.size;
    for (const layer of this.runs) for (const pair of layer) if (pair) n += pair[0].size + pair[1].size;
    return n;
  }
}

// ───────────────────────────────────────────── the pool ───────────────────────────────────────────────────────────
const POOL_MAX = 3;
const pool: DropStage[] = [];
const live = new Set<() => void>();
export const multicastDropLive = (): number => live.size;
export const multicastDropPooled = (): number => pool.length;
/** Above this playback speed (a Skip) nothing is drawn. */
export const MULTICAST_DROP_MAX_SPEED = 8;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A big play, in concept pixels, for the warm-up's dry run: three copies onto the middle of a full row. */
function warmSpot(): DropSpot {
  const lands: DropLand[] = Array.from({ length: 7 }, (_, i) => ({ x: 400 + i * 200, y: 500, ax: 334 + i * 200, ay: 582, hx: 466 + i * 200, hy: 582, r: 30, delay: Math.abs(i - 3) * 20 }));
  return { x: 1000, y: 500, up: -1, self: true, wave: true, lands };
}

/** One spot's play. `spot` is in concept pixels at scale `k` (screen px per concept px), read once by the caller;
 *  `cards` flinch at each landing. */
export interface DropPlay {
  spellId: string;
  spot: DropSpot;
  k: number;
  cards?: readonly Element[];
  /** How many EXTRA casts landed here. */
  casts: number;
  /** Does this play carry the sound? One spot per action does. */
  sound?: boolean;
  speed?: number;
}

/** Play the copies coming down on one spot. False if nothing could be shown. */
export function playMulticastDrop(o: DropPlay): boolean {
  const speed = o.speed ?? 1, n = Math.min(DROP.max, Math.floor(o.casts));
  if (typeof document === 'undefined' || pixiFx.renderer === null || speed > MULTICAST_DROP_MAX_SPEED) return false;
  if (n < 1 || !(o.k > 0)) return false;
  const stage = pool.pop() ?? new DropStage();
  stage.mount(o.k, artOf(o.spellId), o.spot.lands);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()), length = dropLength(n);
  const moves: Animation[] = [];
  let t = 0, done = false, started = 0, landed = 0;
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall);
    stop();
    for (const a of moves) { try { a.cancel(); } catch { /* gone with its card */ } }
    stage.unmount();
    if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    live.delete(finish);
  };
  const stop = pixiFx.addUpdater((dtMs) => {
    if (done) return;
    t += dtMs * rate;
    if (t >= length) { finish(); return; }
    if (!stage.hasArt) stage.setArt(artOf(o.spellId));
    while (started < n && t >= dropStartAt(started)) { if (o.sound) sfx.multicastDrop(); started += 1; }
    while (landed < n && t >= dropHitAt(landed)) {
      if (o.sound) sfx.multicastHit(landed);
      if (!prefersReducedMotion()) {
        for (const el of o.cards ?? []) {
          const card = el as HTMLElement;
          if (!card.isConnected || typeof card.animate !== 'function') continue;
          try { moves.push(card.animate(kickFrames(), { duration: KICK_MS / speed, easing: 'linear' })); } catch { /* no flinch */ }
        }
      }
      landed += 1;
    }
    drawDrop(stage, t, n, o.spot);
    stage.end();
  });
  const wall = setTimeout(finish, length / speed + 800); // a hidden tab stops the frame clock
  live.add(finish);
  return true;
}

// ───────────────────────────────────────────── from the sim's records, in the Shop ────────────────────────────────
/** The minion's frame on screen: the frame picture itself, or (no frame picture) its square art box grown to the
 *  frame's size (measured: the frame is 1.235 times the box wide and its centre 4% of that higher). */
function frameOf(card: Element): { cx: number; cy: number; w: number } | null {
  const f = card.querySelector('.cinner')?.getBoundingClientRect();
  if (f && f.width > 0) return { cx: f.left + f.width / 2, cy: f.top + f.height / 2, w: f.width };
  const b = (card.querySelector('.archbox') ?? card).getBoundingClientRect();
  if (b.width <= 0) return null;
  return { cx: b.left + b.width / 2, cy: b.top + b.height / 2 - 0.0396 * b.width, w: b.width * 1.2347 };
}
const mid = (r: DOMRect): [number, number] => [r.left + r.width / 2, r.top + r.height / 2];
/** One minion as a landing, in concept pixels at scale `k`. The concept's minion point sits 1.3 px left of and 2.2 px
 *  below its frame's centre; its numbers ring where they really are. */
function landOf(card: Element, k: number, delay = 0): DropLand | null {
  const f = frameOf(card);
  if (!f) return null;
  const x = f.cx / k - 1.3, y = f.cy / k + 2.2;
  const atk = card.querySelector('.badge.atk')?.getBoundingClientRect(), hp = card.querySelector('.badge.hp')?.getBoundingClientRect();
  const [ax, ay] = atk && atk.width > 0 ? mid(atk).map((v) => v / k) as [number, number] : [x - 66, y + 82];
  const [hx, hy] = hp && hp.width > 0 ? mid(hp).map((v) => v / k) as [number, number] : [x + 66, y + 82];
  const r = atk && atk.width > 0 ? ((atk.width / 2) / k) * (30 / 31) : 30;
  return { x, y, ax, ay, hx, hy, r, delay };
}
/** A board minion or a Shop offer, by uid. */
function shopCard(uid: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-zone="warband"] .row .card[data-uid="${uid}"]`)
    ?? document.querySelector<HTMLElement>(`[data-zone="tavern"] .row .card[data-uid="${uid}"]`);
}
const boardCards = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-zone="warband"] .row .card[data-uid]')];

/** One play per spot: the extra casts of this action, grouped by where they landed, in the order they were told. */
export function groupRecasts(records: readonly RecastFx[]): Array<{ spellId: string; targetUid: string | null; casts: number; self: boolean }> {
  const out: Array<{ spellId: string; targetUid: string | null; casts: number; self: boolean }> = [];
  for (const r of records) {
    const uid = r.targetUid ?? null, at = out.find((g) => g.targetUid === uid && g.spellId === r.spellId);
    if (at) { at.casts += 1; at.self ||= !!r.self; } else out.push({ spellId: r.spellId, targetUid: uid, casts: 1, self: !!r.self });
  }
  return out;
}

/** A spell with no target lands on the whole row: its copy comes down in the middle of your minions and lands again on
 *  each one it changed (`changed`: board uids whose numbers moved this action; none = the middle alone), the far ones a
 *  little later (the concept's `0.1 ms` per px). */
function rowSpot(changed: ReadonlySet<string>): { spot: DropSpot; k: number; cards: HTMLElement[] } | null {
  const all = boardCards();
  const first = all[0] ? frameOf(all[0]) : null;
  if (!first) return null;
  const k = first.w / CARD_W;
  const pts = all.map((c) => landOf(c, k)).filter((p): p is DropLand => !!p);
  if (!pts.length) return null;
  const x = (pts[0]!.x + pts[pts.length - 1]!.x) / 2, y = pts[0]!.y;
  const hit = all.filter((c) => changed.has(c.dataset.uid ?? ''));
  const lands = hit.map((c) => landOf(c, k)).filter((p): p is DropLand => !!p);
  for (const l of lands) l.delay = Math.min(MAX_LAND_DELAY, Math.abs(l.x - x) * 0.1);
  if (!lands.length) lands.push({ x, y, ax: x, ay: y, hx: x, hy: y, r: 0, delay: 0 });
  return { spot: { x, y, up: -1, self: false, wave: true, lands }, k, cards: hit };
}

/** Play this action's extra casts in the Shop. Reads each spot's boxes once. Returns how many spots played. */
export function playShopRecasts(records: readonly RecastFx[], changed: ReadonlySet<string> = new Set()): number {
  if (typeof document === 'undefined') return 0;
  let played = 0;
  for (const g of groupRecasts(records.filter((r) => r.phase === 'recruit'))) {
    let play: { spot: DropSpot; k: number; cards: HTMLElement[] } | null = null;
    if (g.targetUid) {
      const card = shopCard(g.targetUid), f = card ? frameOf(card) : null;
      if (!card || !f) continue; // the minion has left (sold, tripled): nothing to land on
      const k = f.w / CARD_W, land = landOf(card, k);
      if (!land) continue;
      play = { spot: { x: land.x, y: land.y, up: -1, self: g.self, wave: false, lands: [land] }, k, cards: [card] };
    } else play = rowSpot(changed);
    if (!play) continue;
    if (playMulticastDrop({ spellId: g.spellId, ...play, casts: g.casts, sound: played === 0 })) played += 1;
  }
  return played;
}

/** Get a spell's copy ready ahead of its play (a spell in hand that will cast again), in IDLE time: starting a cold
 *  picture costs one ~5 ms frame (measured), so it never rides a play's or a commit's frame. */
export function primeMulticastArt(spellId: string): void {
  if (typeof document === 'undefined' || arts.has(spellId)) return;
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(() => { artOf(spellId); }, { timeout: 1500 });
  else setTimeout(() => { artOf(spellId); }, 200);
}

// ───────────────────────────────────────────── boot and teardown ──────────────────────────────────────────────────
/** End every play now and give everything back. */
export function clearMulticastDrop(): void {
  for (const end of [...live]) end();
  live.clear();
}

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): paint the textures, build one stage grown to a big play's need, and decode the
 *  two sounds, each in its own task. */
export function warmMulticastDrop(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmClips(['fx/multicast-shimmer', 'fx/glass-pop']);
  setTimeout(() => {
    textures();
    setTimeout(() => {
      if (pool.length === 0) {
        const s = new DropStage();
        s.prewarm(warmSpot(), 3);
        pool.push(s);
      }
      // Each GL context the stage draws in (the layer over the cards, the one under them) compiles and uploads
      // once, in its own task.
      pixiFx.onRendererReady((renderer, slot) => {
        if (slot === 'above') return;
        setTimeout(() => { const s = pool[0]; if (s && !live.size) s.warmRender(renderer, slot); }, 0);
      });
    }, 0);
  }, 0);
  void pixiFx.ensureUnderSlot(); // the halo's layer under the cards: its canvas made at boot, not in the first play
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearMulticastDrop); });
}

// DEV / perf bench: how many plays are on screen, and a way to fire one. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  const w = window as unknown as {
    __mcLive?: () => number; __mcSprites?: () => number;
    __mcPlay?: (uid: string | null, spellId: string, casts: number, self?: boolean, changed?: string[]) => number;
  };
  w.__mcLive = multicastDropLive;
  w.__mcSprites = () => pool.reduce((n, s) => n + s.sprites, 0);
  w.__mcPlay = (uid, spellId, casts, self, changed) => playShopRecasts(
    Array.from({ length: casts }, () => ({ spellId, ...(uid ? { targetUid: uid } : {}), ...(self ? { self: true as const } : {}), phase: 'recruit' as const })),
    new Set(changed ?? []),
  );
}
