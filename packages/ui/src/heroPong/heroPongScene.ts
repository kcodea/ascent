/**
 * THE PING PONG SCENE: what the attack draws in Pixi, on the shared pooled scene (`../heroAttack/fxPool.ts`), so it runs
 * (and is tested) headless. The PORTRAIT is the player (the runner moves it); this draws the ball, the paddles, the net,
 * the shadows, the comic sound words, Tier 4's scoreboard and GAME! stamp, and the hits. `heroPong.ts` mounts `root` on
 * the above-portrait overlay.
 *
 * OWN OBJECTS (one each, positioned by the runner every frame from the pure path, hidden the moment they are not needed
 * and on every exit): the BALL, its SHADOW and its lob GLOW, the PORTRAIT'S SHADOW (only while it hops between spots),
 * the NET, the two PADDLES, the SCOREBOARD (its plate and the striker's number) and the GAME! STAMP.
 *
 * THE WORDS (POK!, tik, BONK!, drop shot..., boop., SMASH!, ...) are a small fixed set of sprites on a TOP layer (above
 * the ball and the paddles), each popping in with an overshoot, drifting up and fading. Capped at `MAX_WORDS`.
 *
 * FIRE-AND-FORGET (pooled, under a hard cap): the ball's trail (fire on Tier 4's MEGA SMASH), a paddle's hit flash, a
 * bounce ring on the board, the impact (a flash, rings, stars; Tier 4 a fire burst), the snapped paddle's two halves.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import type { HeroArcanaTextures } from '../heroArcana/heroArcanaScene';
import { clamp01, whiten, type Pt } from '../heroAttack/easing';
import { FxPool } from '../heroAttack/fxPool';
import { RING_DELAY_MS, RING_MS, RING_STEP_MS, type BallState, type PaddleState } from './heroPongConfig';

export type PongWord = 'pok' | 'pik' | 'tok' | 'tik' | 'bonk' | 'tap' | 'drop' | 'plink' | 'plk' | 'boop' | 'smash' | 'mega';

export interface HeroPongTextures extends HeroArcanaTextures {
  ball: Texture;
  shadow: Texture;
  net: Texture;
  heroPaddle: Texture;
  foePaddle: Texture;
  halfL: Texture;
  halfR: Texture;
  stamp: Texture;
  score: Texture;
  ten: Texture;
  eleven: Texture;
  words: Record<PongWord, Texture>;
}

export interface PongColors { ball: number; flash: number; fire: number; game: number; side: number }

export interface PongLook {
  /** The ball's diameter in striker radii. */
  ballSize: number;
  /** The paddle head's diameter in striker radii. */
  paddleSize: number;
  wordSize: number;
  scoreSize: number;
  fireSize: number;
}

/** Hard cap on pooled sprites alive at once (a Tier 4 peaks near 120). The own objects and words are outside the pool. */
export const MAX_PONG_SPRITES = 260;
export const MAX_WORDS = 14;
const RING_PX = 160;
const GLOW_PX = 128;
const SHADOW_PX = 64;
const BALL_PX = 96;
const PADDLE_HEAD = 128;
const PADDLE_ANCHOR_Y = (10 + 128 / 2) / 236;
const NET_W = 512;
const NET_H = 96;
const WORD_H = 128;
const SCORE_W = 320;
const SCORE_H = 112;
const STAMP_H = 160;

interface WordFx { s: Sprite; age: number; dur: number; k: number; rise: number; y: number; on: boolean }

const backOut = (u: number): number => { const x = clamp01(u) - 1, k = 1.9; return 1 + (k + 1) * x * x * x + k * x * x; };

export class HeroPongScene extends FxPool {
  private readonly ball: Sprite;
  private readonly ballShadow: Sprite;
  private readonly ballGlow: Sprite;
  private readonly heroShadow: Sprite;
  private readonly net: Sprite;
  private readonly heroPaddle: Sprite;
  private readonly foePaddle: Sprite;
  private readonly top = new Container();
  private readonly plate: Sprite;
  private readonly digit: Sprite;
  private readonly stamp: Sprite;
  private readonly words: WordFx[] = [];
  private own = false;

  /** `aR` / `dR`: the striking and struck portraits' radii (screen px). */
  constructor(
    private readonly tex: HeroPongTextures, private readonly colors: PongColors, private readonly look: PongLook,
    private readonly aR: number, private readonly dR: number, scale = 1, seed = 1,
  ) {
    super('heroPong', [tex.glow, tex.ring, tex.star, tex.spark, tex.ball, tex.halfL, tex.halfR], scale, seed, MAX_PONG_SPRITES);
    const mk = (parent: Container, t: Texture, tint: number, ax = 0.5, ay = 0.5, blend: 'normal' | 'add' = 'normal'): Sprite => {
      const s = new Sprite(t);
      s.anchor.set(ax, ay); s.tint = tint; s.visible = false; s.eventMode = 'none'; s.blendMode = blend;
      parent.addChild(s);
      return s;
    };
    this.heroShadow = mk(this.layers.under, tex.shadow, 0x000000);
    this.ballShadow = mk(this.layers.under, tex.shadow, 0x000000);
    this.ballGlow = mk(this.layers.glow, tex.glow, colors.flash);
    // The net's anchor is the middle of its base (the board line it stands on).
    this.net = mk(this.layers.body, tex.net, 0xffffff, 0.5, 1);
    this.foePaddle = mk(this.layers.body, tex.foePaddle, 0xffffff, 0.5, PADDLE_ANCHOR_Y);
    this.heroPaddle = mk(this.layers.body, tex.heroPaddle, 0xffffff, 0.5, PADDLE_ANCHOR_Y);
    this.ball = mk(this.layers.body, tex.ball, colors.ball);
    this.top.label = 'heroPong-top';
    this.top.eventMode = 'none';
    this.root.addChild(this.top);
    this.plate = mk(this.top, tex.score, 0xffffff);
    this.digit = mk(this.top, tex.ten, 0xffffff);
    this.stamp = mk(this.top, tex.stamp, colors.game);
    for (let i = 0; i < MAX_WORDS; i++) this.words.push({ s: mk(this.top, tex.words.pok, 0xffffff), age: 0, dur: 1, k: 1, rise: 0, y: 0, on: false });
  }

  /** Whether any own object (or a word) still draws. */
  get ownVisible(): boolean { return this.own || this.words.some((w) => w.on); }
  /** Words alive. */
  get liveWords(): number { return this.words.filter((w) => w.on).length; }

  // ── own objects (the runner writes them every frame) ──────────────────────────────────────────────────────────

  /** The ball, its shadow on the board, and (`glow` 0..1) the lob's soft halo. */
  setBall(b: BallState, glow = 0): void {
    if (this.destroyed) return;
    const s = this.ball, sh = this.ballShadow, gl = this.ballGlow;
    if (!b.visible || b.alpha <= 0.002) { s.visible = false; sh.visible = false; gl.visible = false; this.refresh(); return; }
    const px = this.aR * this.look.ballSize * b.scale;
    const k = px / BALL_PX;
    s.visible = true;
    s.position.set(b.x, b.y);
    s.rotation = b.rot;
    s.scale.set(k * (1 + b.squash * 0.6), k * (1 - b.squash));
    s.alpha = b.alpha;
    // The shadow on the board: under the ball's ground point, smaller and fainter the higher it is.
    const air = clamp01(b.h / (this.aR * 3));
    const sk = (px * (1.1 - 0.5 * air)) / SHADOW_PX;
    sh.visible = !b.stuck;
    sh.position.set(b.gx, b.gy + px * 0.2);
    sh.scale.set(sk, sk * 0.42);
    sh.alpha = 0.34 * (1 - 0.6 * air) * b.alpha;
    gl.visible = glow > 0.01;
    if (gl.visible) { gl.position.set(b.x, b.y); gl.scale.set((px * 4.2) / GLOW_PX); gl.alpha = 0.55 * glow * b.alpha; }
    this.refresh();
  }

  /** The portrait's shadow while it hops (`at` = its spot on the board; `air` 0..1). Hidden when it stands. */
  setHeroShadow(at: Pt | null, air: number): void {
    if (this.destroyed) return;
    const s = this.heroShadow;
    if (!at || air <= 0.02) { s.visible = false; this.refresh(); return; }
    const px = this.aR * 1.8 * (1 - 0.15 * air);
    s.visible = true;
    s.position.set(at.x, at.y + this.aR * 0.92);
    s.scale.set(px / SHADOW_PX, (px * 0.3) / SHADOW_PX);
    s.alpha = 0.35 * Math.min(1, air * 3);
    this.refresh();
  }

  /** The net, standing on the board line through `at` at `angle`; `rise` 0..1 (it pops up with an overshoot). */
  setNet(at: Pt, half: number, height: number, angle: number, rise: number, alpha: number): void {
    if (this.destroyed) return;
    const s = this.net;
    s.visible = alpha > 0.004 && rise > 0.004;
    if (s.visible) {
      s.position.set(at.x, at.y);
      // The base follows the board line (skew.y turns the x axis), the panel stays upright.
      s.rotation = 0; s.skew.set(0, angle);
      s.scale.set((half * 2) / NET_W, (height * rise) / (NET_H - 4));
      s.alpha = alpha;
    }
    this.refresh();
  }

  /** A paddle ('A' the striker's, 'T' the target's). */
  setPaddle(who: 'A' | 'T', p: PaddleState): void {
    if (this.destroyed) return;
    const s = who === 'A' ? this.heroPaddle : this.foePaddle;
    s.visible = p.visible && p.alpha > 0.004 && p.scale > 0.004;
    if (s.visible) {
      const R = who === 'A' ? this.aR : this.dR;
      const k = (R * this.look.paddleSize * p.scale) / PADDLE_HEAD;
      s.position.set(p.x, p.y); s.rotation = p.rot; s.scale.set(k); s.alpha = p.alpha;
    }
    this.refresh();
  }

  /** Tier 4's scoreboard at `at`: the plate, and the striker's number (10, then 11) folding shut and open (`flip`). */
  setScore(at: Pt, alpha: number, scale: number, eleven: boolean, flip: number, bump: number): void {
    if (this.destroyed) return;
    const show = alpha > 0.004 && scale > 0.004 && this.look.scoreSize > 0;
    this.plate.visible = show; this.digit.visible = show;
    if (show) {
      const k = (this.aR * 2.3 * this.look.scoreSize * scale) / SCORE_W;
      this.plate.position.set(at.x, at.y); this.plate.scale.set(k); this.plate.alpha = alpha;
      this.digit.texture = eleven ? this.tex.eleven : this.tex.ten;
      // The striker's window: left of centre on the plate (22 + 56 px in from the left edge of a 320 px plate).
      this.digit.position.set(at.x - (SCORE_W / 2 - 78) * k, at.y);
      this.digit.scale.set(k * bump, k * bump * Math.max(0.02, flip));
      this.digit.alpha = alpha;
    }
    this.refresh();
  }

  /** Tier 4's GAME! stamp. */
  setStamp(at: Pt, alpha: number, scale: number): void {
    if (this.destroyed) return;
    const s = this.stamp;
    s.visible = alpha > 0.004 && scale > 0.004 && this.look.wordSize > 0;
    if (s.visible) {
      const k = (this.dR * 1.5 * this.look.wordSize * scale) / STAMP_H;
      s.position.set(at.x, at.y); s.rotation = -0.18; s.scale.set(k); s.alpha = alpha;
    }
    this.refresh();
  }

  /** Hide every own object and word (the end, a cancel). */
  hideOwn(): void {
    for (const s of [this.ball, this.ballShadow, this.ballGlow, this.heroShadow, this.net, this.heroPaddle, this.foePaddle, this.plate, this.digit, this.stamp]) s.visible = false;
    for (const w of this.words) { w.on = false; w.s.visible = false; }
    this.own = false;
  }

  private refresh(): void {
    this.own = this.ball.visible || this.ballShadow.visible || this.heroShadow.visible || this.net.visible || this.heroPaddle.visible || this.foePaddle.visible
      || this.plate.visible || this.stamp.visible;
  }

  protected override tick(dt: number): boolean {
    let any = false;
    for (const w of this.words) {
      if (!w.on) continue;
      w.age += dt;
      const u = w.age / w.dur;
      if (u >= 1) { w.on = false; w.s.visible = false; continue; }
      any = true;
      // The comic pop: in with an overshoot over the first 18%, a drift up, out over the last 30%.
      const sc = u < 0.18 ? 0.3 + 0.7 * backOut(u / 0.18) : 1;
      w.s.scale.set(w.k * sc);
      w.s.alpha = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
      w.s.position.y = w.y - w.rise * u;
    }
    return this.own || any;
  }

  protected override clearOwn(): void { this.hideOwn(); }

  // ── words ─────────────────────────────────────────────────────────────────────────────────────────────────────

  /**
   * A comic word at `at` (screen px), its letters `h` px tall, tinted, turned `rot`; it lives `dur` ms. Kept on screen:
   * when the frame is known (`frame`), the word is nudged inside it.
   */
  word(w: PongWord, at: Pt, h: number, tint: number, rot: number, dur: number, frame?: { x0: number; y0: number; x1: number; y1: number } | null): void {
    if (this.destroyed || this.look.wordSize <= 0) return;
    let slot = this.words.find((x) => !x.on);
    if (!slot) slot = this.words.reduce((a, b) => (a.age / a.dur > b.age / b.dur ? a : b));
    const t = this.tex.words[w];
    if (!t) return; // no word art (a texture stub, or the canvas could not draw it): skip the word, never the attack
    const k = (h * this.look.wordSize) / WORD_H;
    let x = at.x, y = at.y;
    if (frame) {
      const hw = (t.width * k) / 2 + 6, hh = (WORD_H * k) / 2 + 6;
      x = Math.min(Math.max(x, frame.x0 + hw), frame.x1 - hw);
      y = Math.min(Math.max(y, frame.y0 + hh + h * 0.4), frame.y1 - hh);
    }
    const s = slot.s;
    s.texture = t; s.tint = tint; s.rotation = rot; s.position.set(x, y); s.scale.set(k * 0.3); s.alpha = 1; s.visible = true;
    // The newest word on top.
    this.top.setChildIndex(s, this.top.children.length - 1);
    Object.assign(slot, { age: 0, dur: Math.max(120, dur), k, rise: h * 0.45, y, on: true });
  }

  // ── fire-and-forget ───────────────────────────────────────────────────────────────────────────────────────────

  /** A ghost of the ball left behind in flight (a light streak); Tier 4's MEGA SMASH leaves FIRE. */
  trail(b: BallState): void {
    if (!b.visible) return;
    const S = this.scale;
    const px = this.aR * this.look.ballSize * b.scale;
    if (b.fire > 0 && this.look.fireSize > 0) {
      const f = this.look.fireSize, c = this.colors;
      this.spawn('glow', this.tex.glow, c.fire, b.x, b.y, { dur: 300, from: (px * 3.2 * f) / GLOW_PX / S, to: (px * 1.2 * f) / GLOW_PX / S, a0: 0.85, ease: 'linear', vy: -40 });
      this.spawn('core', this.tex.glow, whiten(c.fire, 0.65), b.x, b.y, { dur: 180, from: (px * 1.9 * f) / GLOW_PX / S, to: (px * 0.7) / GLOW_PX / S, a0: 0.8, ease: 'linear' });
      this.spawn('core', this.tex.spark, whiten(c.fire, 0.4), b.x + (this.rnd() - 0.5) * px, b.y + (this.rnd() - 0.5) * px, {
        dur: 320, from: 0.45 * f, to: 0.1, a0: 0.9, vx: (this.rnd() - 0.5) * 160, vy: -60 - this.rnd() * 120, drag: 0.3, align: true,
      });
      return;
    }
    this.spawn('glow', this.tex.ball, whiten(this.colors.ball, 0.2), b.x, b.y, { dur: 150, from: (px * 0.95) / BALL_PX / S, to: (px * 0.55) / BALL_PX / S, a0: 0.42, ease: 'linear' });
  }

  /** A paddle meets the ball: a crisp white star and a small ring (`k` scales it). */
  paddleHit(at: Pt, k = 1): void {
    const S = this.scale, r = this.aR * this.look.ballSize * k;
    this.spawn('core', this.tex.star, this.colors.flash, at.x, at.y, { dur: 200, from: 0.25 * k, to: 0.95 * k, a0: 0.95, mode: 'punch', peakAt: 0.15, rot: this.rnd() * 0.8 });
    this.spawn('glow', this.tex.ring, 0xffffff, at.x, at.y, { dur: 220, from: (r * 0.8) / RING_PX / S, to: (r * 2.6) / RING_PX / S, a0: 0.5, ease: 'cubic' });
  }

  /** The ball bounces on the board: a flat ring and a tiny glint (`k` scales it). */
  bounce(at: Pt, k = 1): void {
    const S = this.scale, r = this.aR * this.look.ballSize * k;
    this.spawn('glow', this.tex.ring, 0xffffff, at.x, at.y, { dur: 260, from: (r * 0.5) / RING_PX / S, to: (r * 2.4) / RING_PX / S, a0: 0.45 * k, sy: 0.42, ease: 'cubic' });
    this.spawn('core', this.tex.glow, this.colors.flash, at.x, at.y, { dur: 160, from: (r * 0.6) / GLOW_PX / S, to: (r * 1.6) / GLOW_PX / S, a0: 0.35 * k, sy: 0.5, mode: 'punch', peakAt: 0.2 });
  }

  /** The ball is swung at hard (the smash, the lob): a streak burst behind it along `dir`. */
  whoosh(at: Pt, dir: Pt, k = 1): void {
    const S = this.scale;
    const head = Math.atan2(dir.y, dir.x);
    for (const off of [-0.5, 0, 0.5]) {
      const x = at.x - Math.sin(head) * this.aR * 0.25 * off, y = at.y + Math.cos(head) * this.aR * 0.25 * off;
      this.spawn('glow', this.tex.streak, 0xffffff, x, y, { dur: 220, from: (this.aR * 2.2 * k) / 128 / S, to: (this.aR * 0.8) / 128 / S, a0: 0.4, sy: 0.16, rot: head, ease: 'linear', vx: dir.x * 500 * k, vy: dir.y * 500 * k, drag: 0.2 });
    }
  }

  /** The ball pops out of the portrait (a small puff and a ring). */
  pop(at: Pt): void {
    const S = this.scale, r = this.aR * this.look.ballSize;
    this.spawn('glow', this.tex.ring, 0xffffff, at.x, at.y, { dur: 260, from: (r * 0.8) / RING_PX / S, to: (r * 3) / RING_PX / S, a0: 0.55, ease: 'cubic' });
    this.burst('core', this.tex.spark, [0xffffff, this.colors.flash], at.x, at.y, 5, { speed: 320, life: 260, size: 0.35, drag: 0.2, align: true });
  }

  /** The target's paddle snaps in half: the two halves fly apart and fall, spinning. */
  snap(p: PaddleState, dir: Pt): void {
    if (!p.visible) return;
    const S = this.scale;
    const k = (this.dR * this.look.paddleSize * p.scale) / PADDLE_HEAD / S;
    for (const side of [-1, 1] as const) {
      const vx = (Math.cos(p.rot) * side * 260 + dir.x * 160), vy = (Math.sin(p.rot) * side * 260 + dir.y * 160 - 380);
      this.spawn('body', side < 0 ? this.tex.halfL : this.tex.halfR, 0xffffff, p.x, p.y, {
        dur: 900, from: k, to: k, a0: 1, mode: 'hold', ease: 'linear', rot: p.rot, spin: side * 0.012, vx, vy, grav: 1500, drag: 0.6,
      });
    }
    this.burst('core', this.tex.spark, [0xffffff, 0xffd49a], p.x, p.y, 8, { speed: 420, life: 300, size: 0.4, drag: 0.2, align: true });
  }

  /**
   * THE IMPACT on the target (`at` its centre, `dir` the way the ball came): a flash on the portrait, rings, stars.
   * `o.fire` (Tier 4): a fire burst and a big shock ring. The ring's widest reach is `ringReach()` radii (the GAME! stamp
   * stands clear of it).
   */
  impact(at: Pt, dir: Pt, o: { burst: number; rings: number; fire: boolean; soft: boolean }): void {
    const S = this.scale, c = this.colors, R = this.dR;
    const b = Math.max(0.3, o.burst);
    this.spawn('core', this.tex.glow, c.flash, at.x, at.y, { dur: 240, from: (R * 0.8 * b) / GLOW_PX / S, to: (R * 1.9 * b) / GLOW_PX / S, a0: o.soft ? 0.45 : 0.8, mode: 'punch', peakAt: 0.1 });
    this.spawn('glow', this.tex.glow, c.side, at.x, at.y, { dur: 380, from: (R * 1 * b) / GLOW_PX / S, to: (R * 2.4 * b) / GLOW_PX / S, a0: o.soft ? 0.25 : 0.4, mode: 'punch', peakAt: 0.12 });
    const n = Math.max(1, Math.min(6, o.rings));
    for (let i = 0; i < n; i++) {
      this.spawn('glow', this.tex.ring, i % 2 ? c.side : 0xffffff, at.x, at.y, {
        dur: RING_MS + RING_STEP_MS * i, from: (R * 1.05) / RING_PX / S, to: (R * Math.min(HeroPongScene.ringReach(o.burst), 1.5 + 0.35 * i * b)) / RING_PX / S, a0: (o.soft ? 0.5 : 0.85) - 0.1 * i, ease: 'cubic', delay: RING_DELAY_MS * i,
      });
    }
    if (!o.soft) this.burst('core', this.tex.star, [c.flash, c.side, 0xffffff], at.x, at.y, Math.round(6 * b), { speed: 330 * b, life: 380, size: 0.32, drag: 0.15, spin: 0.01, lift: 100, grav: 360 });
    if (o.fire && this.look.fireSize > 0) {
      const f = this.look.fireSize;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + this.rnd() * 0.5;
        const d = R * (0.2 + this.rnd() * 0.3);
        this.spawn('glow', this.tex.glow, i % 2 ? c.fire : whiten(c.fire, 0.4), at.x + Math.cos(a) * d - dir.x * R * 0.2, at.y + Math.sin(a) * d - dir.y * R * 0.2, {
          dur: 460 + this.rnd() * 180, from: (R * 0.6 * f) / GLOW_PX / S, to: (R * 1.5 * f) / GLOW_PX / S, a0: 0.7, mode: 'punch', peakAt: 0.12, ease: 'cubic',
          vx: Math.cos(a) * 140, vy: Math.sin(a) * 100 - 110, drag: 0.2,
        });
      }
      this.spawn('glow', this.tex.ring, c.fire, at.x, at.y, { dur: 480, from: (R * 0.6) / RING_PX / S, to: (R * HeroPongScene.ringReach(o.burst)) / RING_PX / S, a0: 0.8, ease: 'cubic', delay: 30 });
      this.burst('core', this.tex.spark, [c.fire, c.flash, whiten(c.fire, 0.5)], at.x, at.y, Math.round(16 * f), { speed: 820, life: 480, size: 0.55, drag: 0.15, align: true, grav: 360 });
    }
  }

  /** How far (target radii) the impact's rings reach at most. Every ring is gone by `ringsLifeMs` (the config). */
  static ringReach(burst: number): number { return Math.min(2.6, 1.6 + 0.5 * Math.max(0.3, burst)); }
}
