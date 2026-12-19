import { Container, Sprite, type Texture } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { combatHeld } from '../combatHold';
import { playFxSound } from '../sfx';
import { holdStat } from '../fx/statHold';
import { clamp01, easeInOutSine, easeOutBack, easeOutCubic, seededRng } from '../heroAttack/easing';
import { prefersReducedMotion } from '../heroAttack/easing';
import { questFxTextures, type QuestFxTextures } from '../questFx/questFxTextures';
import { getRosslerHealConfig, rosslerHealLandAt, rosslerHealLengthMs, type RosslerHealConfig } from './rosslerHealConfig';

/**
 * ROSSLER — HANDSOME's restoration (owner 2026-12-03: "a one-of-a-kind effect ... a charming, handsome restoration on
 * each healed ally"; the bar: "look at the griff summon, look at the quest complete and evolve animations").
 *
 * Built the way those are (and the Arcana / Frost hero attacks they learned from): the quest scene's small set of soft
 * painted textures (`questFxTextures`), tinted his gold; white-hot cores with an amber falloff; eased motion everywhere;
 * births staggered with their life, speed and size varied; anticipation, one impact frame, follow-through, a clean exit.
 *   SOURCE   his power gathers itself (a warm glow swells, a star glint turns on the button)
 *   LINK     a comet of gold light leaves the button for each healed ally, left to right, on one eased bowed path; its
 *            trail is TIME (the head's own path sampled back), so it is smooth at any frame rate
 *   RESTORE  per ally, on its own landing frame: a hot flash of a few frames over the card, a warm glow UNDER the card
 *            that holds while the number rolls back up (the Health badge's roll is held to this frame), a ring at its
 *            feet, sparks off the badge, motes off its edges, and a star WINKS at its top corner
 * ONE CLOCK: the FX clock (`pixiFx.addUpdater`), scaled by the fight's live speed; a Skip races it, and a hard stop ends
 * it. Nothing loops; every sprite is the scene's own and is destroyed at the end (textures are the shared cache).
 * Rule kept from the quest scene: light that LINGERS is drawn under the cards; over a card only a flash of a few frames,
 * the comet and small sparks, and nothing covers the stat badges for long.
 */

export interface HealTarget { uid: string; cx: number; cy: number; w: number; h: number; amount: number; /** The card element, for its one-shot lift on the landing (transform only). */ el?: HTMLElement | null }
export interface HealPlay { from: { x: number; y: number }; targets: HealTarget[]; speed?: number | (() => number) }

const HOT = 0xfff4d2, GOLD = 0xffc23a, AMBER = 0xff9a1a;
const TAU = Math.PI * 2;
const easeInCubic = (t: number): number => { const x = clamp01(t); return x * x * x; };
const span = (t: number, a: number, b: number): number => clamp01((t - a) / Math.max(1, b - a));
const rate = (s: number | (() => number) | undefined): number => { const v = typeof s === 'function' ? s() : s; return v !== undefined && Number.isFinite(v) && v > 0 ? v : 1; };

/** The comet's position at progress `p` (0..1) on its bowed path from `a` to `b` (the bow is toward the top of the screen). */
function pathAt(a: { x: number; y: number }, b: { x: number; y: number }, p: number, bow: number): { x: number; y: number } {
  const e = easeInOutSine(p);
  const x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e;
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len, ny = dx / len;
  if (ny > 0) { nx = -nx; ny = -ny; } // always bow upward
  const k = Math.sin(Math.PI * e) * bow;
  return { x: x + nx * k, y: y + ny * k };
}

function sprite(t: Texture, tint: number, parent: Container, add = true): Sprite {
  const s = new Sprite(t);
  s.anchor.set(0.5);
  s.tint = tint;
  if (add) s.blendMode = 'add';
  s.alpha = 0;
  s.visible = false;
  parent.addChild(s);
  return s;
}

interface Mote { s: Sprite; x: number; y: number; born: number; life: number; rise: number; drift: number; size: number }
interface PerTarget {
  t: HealTarget; land: number; launch: number;
  head: Sprite; trail: Sprite[]; flash: Sprite; glow: Sprite; ring: Sprite; wink: Sprite; winkV: Sprite; winkCore: Sprite; halo: Sprite;
  motes: Mote[]; sparks: Mote[];
}

/** The scene: built per fire (a fire is at most twice a combat), drawn in screen px. */
class HealScene {
  readonly over = new Container();
  readonly under = new Container();
  private src: { glow: Sprite; star: Sprite; ring: Sprite; gather: { s: Sprite; a: number; r: number; born: number }[] };
  private per: PerTarget[] = [];
  constructor(private tx: QuestFxTextures, private p: HealPlay, private c: RosslerHealConfig, seed: number) {
    const rng = seededRng(seed);
    this.src = {
      glow: sprite(tx.glow, GOLD, this.over), star: sprite(tx.flare, HOT, this.over), ring: sprite(tx.shock[1]!, GOLD, this.over),
      // ANTICIPATION: a few sparks drawn IN to the power before it lets go (the quest complete's gather).
      gather: Array.from({ length: 9 }, (_, i) => ({ s: sprite(tx.spark, i % 2 ? HOT : GOLD, this.over), a: (i / 9) * TAU + rng() * 0.4, r: 70 + rng() * 40, born: rng() * 50 })),
    };
    this.src.ring.position.set(p.from.x, p.from.y);
    this.src.glow.position.set(p.from.x, p.from.y);
    this.src.star.position.set(p.from.x, p.from.y);
    p.targets.forEach((t, k) => {
      const land = rosslerHealLandAt(k, c), launch = land - c.travelMs;
      const motes: Mote[] = [];
      for (let i = 0; i < c.motes; i++) {
        const side = i % 2 ? 1 : -1;
        motes.push({
          s: sprite(tx.star, i % 3 ? GOLD : HOT, this.over),
          x: t.cx + side * t.w * (0.42 + rng() * 0.12), y: t.cy + t.h * (0.1 + rng() * 0.35),
          born: land + 30 + rng() * 260, life: 420 + rng() * 300, rise: c.moteRisePx * (0.6 + rng() * 0.6), drift: side * (6 + rng() * 14), size: 0.28 + rng() * 0.26,
        });
      }
      const sparks: Mote[] = [];
      const bx = t.cx + t.w * 0.36, by = t.cy + t.h * 0.38; // the Health badge's corner
      for (let i = 0; i < c.badgeSparks; i++) {
        const a = -Math.PI / 2 + (rng() - 0.5) * Math.PI * 1.4;
        sparks.push({ s: sprite(tx.spark, i % 2 ? HOT : GOLD, this.over), x: bx, y: by, born: land + 20 + rng() * 60, life: 300 + rng() * 160, rise: 34 + rng() * 34, drift: a, size: 0.14 + rng() * 0.1 });
      }
      this.per.push({
        t, land, launch,
        head: sprite(tx.flare, HOT, this.over),
        trail: Array.from({ length: c.trailCount }, (_, i) => sprite(tx.lens, i < 2 ? HOT : i < 5 ? GOLD : AMBER, this.over)),
        flash: sprite(tx.glow, HOT, this.over),
        glow: sprite(tx.glow, AMBER, this.under),
        ring: sprite(tx.shock[0]!, GOLD, this.under),
        wink: sprite(tx.lens, GOLD, this.over),
        winkV: sprite(tx.lens, GOLD, this.over),
        halo: sprite(tx.glow, GOLD, this.over),
        winkCore: sprite(tx.star, HOT, this.over),
        motes, sparks,
      });
    });
  }

  /** Draw the scene at `t` ms (1x). Returns whether anything is still drawn. */
  draw(t: number): boolean {
    const c = this.c, tx = this.tx;
    let any = false;
    // SOURCE: the glow swells (ease out) and lets go as the comets leave; the glint turns once.
    {
      const g = this.src.glow, s = this.src.star;
      const up = easeOutCubic(span(t, 0, c.chargeMs)), down = 1 - easeInOutSine(span(t, c.departAt, c.departAt + 260));
      const a = Math.min(1, c.chargeGlow * up * down * 1.1);
      g.visible = a > 0.01; g.alpha = a; g.scale.set((0.6 + 0.7 * up * c.chargeScale));
      const st = span(t, c.chargeMs * 0.5, c.departAt + 200);
      const sa = st <= 0 || st >= 1 ? 0 : Math.sin(Math.PI * st);
      s.visible = sa > 0.01; s.alpha = sa; s.scale.set(0.28 + 0.3 * sa); s.rotation = st * Math.PI * 0.35;
      for (const m of this.src.gather) {
        const k = span(t, m.born, c.chargeMs);
        const on = t >= m.born && t < c.chargeMs;
        m.s.visible = on;
        if (!on) continue;
        const r = m.r * (1 - easeInCubic(k));
        m.s.position.set(this.p.from.x + Math.cos(m.a) * r, this.p.from.y + Math.sin(m.a) * r);
        m.s.rotation = m.a + Math.PI; m.s.alpha = Math.min(1, k * 3) * 0.95; m.s.scale.set(0.45 * (1 - 0.4 * k), 0.8);
        any = true;
      }
      // The release: one thin ring off the button as the comets leave.
      const rr = span(t, c.departAt - 20, c.departAt + 320), ring = this.src.ring;
      ring.visible = rr > 0 && rr < 1; ring.alpha = 0.9 * (1 - easeInOutSine(rr)); ring.scale.set(0.25 + 0.5 * easeOutCubic(rr));
      any ||= g.visible || s.visible || ring.visible;
    }
    for (const q of this.per) {
      const { t: tg, land, launch } = q;
      // LINK: the comet (head + time-sampled trail).
      const fly = span(t, launch, land);
      const flying = t >= launch && t < land + 40;
      const tail = (dt: number) => pathAt(this.p.from, { x: tg.cx, y: tg.cy }, clamp01((t - dt - launch) / c.travelMs), c.bowPx);
      if (flying) {
        const h = tail(0);
        q.head.visible = true; q.head.position.set(h.x, h.y);
        q.head.alpha = t < land ? 0.95 : 1 - (t - land) / 40;
        q.head.scale.set(c.headSize * (0.75 + 0.25 * Math.sin(Math.PI * fly)));
        q.head.rotation = fly * TAU * 0.5;
        any = true;
      } else q.head.visible = false;
      q.trail.forEach((s, i) => {
        // The trail is TIME: lens streaks laid along the head's own path, each pointing down it, fading and thinning.
        const dt = ((i + 1) / Math.max(1, q.trail.length)) * c.trailMs;
        const tt = t - dt;
        if (tt < launch || tt > land) { s.visible = false; return; }
        const p = tail(dt), p2 = tail(dt + 8);
        const fade = 1 - (i + 1) / (q.trail.length + 1);
        s.visible = true; s.position.set(p.x, p.y); s.alpha = 0.9 * fade;
        s.rotation = Math.atan2(p.y - p2.y, p.x - p2.x);
        s.scale.set(0.16 + 0.16 * fade, 0.55 + 0.6 * fade);
        any = true;
      });
      if (t < land) { q.flash.visible = q.glow.visible = q.ring.visible = q.wink.visible = q.winkV.visible = q.winkCore.visible = q.halo.visible = false; for (const m of [...q.motes, ...q.sparks]) m.s.visible = false; continue; }
      const u = t - land;
      // RESTORE: the flash (a few frames, over the card), the warm glow (under, holds), the ring (under, at its feet).
      const fa = c.flash * (u < 34 ? 1 : 1 - easeOutCubic(clamp01((u - 34) / c.flashMs)));
      q.flash.visible = fa > 0.01; q.flash.position.set(tg.cx, tg.cy); q.flash.alpha = fa; q.flash.scale.set((tg.w / 128) * (0.8 + 0.35 * easeOutCubic(clamp01(u / (c.flashMs + 34)))));
      const ga = c.glow * easeOutCubic(clamp01(u / 90)) * (1 - easeInCubic(span(u, c.restoreMs * 0.45, c.restoreMs)));
      q.glow.visible = ga > 0.01; q.glow.position.set(tg.cx, tg.cy); q.glow.alpha = ga; q.glow.scale.set((tg.w / 128) * c.glowSize * (0.85 + 0.15 * easeOutCubic(clamp01(u / 300))));
      const ha = 0.32 * c.glow * easeOutCubic(clamp01(u / 60)) * (1 - easeInCubic(span(u, 120, 420)));
      q.halo.visible = ha > 0.01; q.halo.position.set(tg.cx, tg.cy); q.halo.alpha = ha; q.halo.scale.set((tg.w / 128) * 1.25, (tg.h / 128) * 1.2);
      const rp = clamp01(u / 420), ra = c.ring * (1 - easeInOutSine(rp));
      q.ring.visible = ra > 0.01; q.ring.position.set(tg.cx, tg.cy + tg.h * 0.46); q.ring.alpha = ra;
      const rs = (tg.w / 256) * c.ringSize * (0.35 + 0.95 * easeOutCubic(rp));
      q.ring.scale.set(rs, rs * 0.42);
      // The WINK: pops (overshoot), holds a breath, closes; turns a little as it goes.
      const wu = u - c.winkAt, wl = 380;
      const wp = wu < 0 ? 0 : wu > wl ? 0 : wu < wl * 0.35 ? easeOutBack(wu / (wl * 0.35)) : 1 - easeInCubic((wu - wl * 0.35) / (wl * 0.65));
      const wx = tg.cx + tg.w * 0.34, wy = tg.cy - tg.h * 0.4;
      q.wink.visible = q.winkV.visible = q.winkCore.visible = wp > 0.01;
      q.wink.position.set(wx, wy); q.winkV.position.set(wx, wy); q.winkCore.position.set(wx, wy);
      const wa = c.wink * clamp01(wp), turn = 0.35 * clamp01(wu / wl);
      q.wink.alpha = wa; q.winkV.alpha = wa; q.winkCore.alpha = wa;
      // A four-point twinkle: two lens streaks crossed (the long one level), a hot star at the heart. Turns a little.
      const L = (tg.w * c.winkSize * 1.5) / 256 * Math.max(0, wp);
      q.wink.scale.set(L, L * 1.4); q.wink.rotation = turn;
      q.winkV.scale.set(L * 0.62, L * 1.2); q.winkV.rotation = turn + Math.PI / 2;
      q.winkCore.scale.set((tg.w / 48) * c.winkSize * 0.42 * Math.max(0, wp)); q.winkCore.rotation = turn;
      // Motes off the edges and sparks off the badge: staggered births, eased rise, faded out.
      for (const m of q.motes) {
        const k = (t - m.born) / m.life;
        if (k <= 0 || k >= 1) { m.s.visible = false; continue; }
        const e = easeOutCubic(k);
        m.s.visible = true; m.s.position.set(m.x + m.drift * e, m.y - m.rise * e);
        m.s.alpha = Math.sin(Math.PI * Math.min(1, k * 1.4)) * 0.95; m.s.scale.set(m.size * (1 - 0.55 * k)); m.s.rotation = k * 1.2;
      }
      for (const m of q.sparks) {
        const k = (t - m.born) / m.life;
        if (k <= 0 || k >= 1) { m.s.visible = false; continue; }
        const e = easeOutCubic(k);
        m.s.visible = true; m.s.position.set(m.x + Math.cos(m.drift) * m.rise * e, m.y + Math.sin(m.drift) * m.rise * e);
        m.s.alpha = 1 - k; m.s.rotation = m.drift; m.s.scale.set((0.5 + m.size) * (1 - 0.6 * k), 0.7 * (1 - 0.5 * k));
      }
      any ||= u < c.restoreMs;
    }
    void tx;
    return any;
  }

  destroy(): void {
    this.over.destroy({ children: true });
    this.under.destroy({ children: true });
  }
}

let seed = 1;
const live = new Set<() => void>();

/**
 * Play one Handsome fire: the source at `from` (his power button), each target restored on its own landing frame, left
 * to right in the order given. Holds each healed card's Health number until its landing, then rolls it up. Returns a
 * finisher (idempotent). Reduced motion: no comet, just the number on the landing frame.
 */
export function playRosslerHealFx(play: HealPlay): () => void {
  const c = getRosslerHealConfig();
  const speed = (): number => rate(play.speed);
  const s0 = speed();
  // The NUMBER follows the picture: each healed card's Health is withheld until its comet lands, then rolls up.
  play.targets.forEach((t, k) => {
    if (t.amount > 0) holdStat(t.uid, { health: t.amount }, { origin: 'cue', startAt: rosslerHealLandAt(k, c) / s0, rollMs: 260 / s0 });
  });
  // THE CARD ANSWERS: on its landing frame each healed card lifts a touch and settles (a one-shot Web Animation on
  // transform only, composited additively, so cancelling it IS the restore; the quest's recoil technique).
  const anims: Animation[] = [];
  if (!prefersReducedMotion()) {
    play.targets.forEach((t, k) => {
      const el = t.el;
      if (!el || typeof el.animate !== 'function') return;
      try {
        anims.push(el.animate([
          { transform: 'translateY(0) scale(1)' },
          { transform: 'translateY(-6px) scale(1.06)', offset: 0.32 },
          { transform: 'translateY(1px) scale(0.99)', offset: 0.7 },
          { transform: 'translateY(0) scale(1)' },
        ], { duration: 320 / s0, delay: rosslerHealLandAt(k, c) / s0, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', composite: 'add' }));
      } catch { /* an element without layout */ }
    });
  }
  const tx = questFxTextures();
  if (!tx || prefersReducedMotion() || combatHeld() || play.targets.length === 0) return () => {};
  const scene = new HealScene(tx, play, c, seed++);
  const unOver = pixiFx.mountLayer(scene.over);
  const unUnder = pixiFx.mountLayer(scene.under, 'under');
  const length = rosslerHealLengthMs(play.targets.length, c);
  const cues = c.sound ? [
    { at: 0, fn: () => { playFxSound('fx/quest-shimmer', { gain: 0.42, bus: 'combat' }); } },
    { at: rosslerHealLandAt(0, c), fn: () => { playFxSound('fx/quest-arrive', { gain: 0.34, bus: 'combat' }); } },
  ] : [];
  let t = 0, next = 0, done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    stop(); clearTimeout(wall);
    unOver(); unUnder();
    scene.destroy();
    for (const a of anims) { try { a.cancel(); } catch { /* gone */ } }
    live.delete(finish);
  };
  const stop = pixiFx.addUpdater((dtMs) => {
    if (done) return;
    if (combatHeld()) { finish(); return; }
    t += dtMs * speed();
    while (next < cues.length && cues[next]!.at <= t) cues[next++]!.fn();
    const drawing = scene.draw(t);
    if (t >= length || (!drawing && t > rosslerHealLandAt(play.targets.length - 1, c))) finish();
  });
  const wall = setTimeout(finish, length / Math.min(1, s0) + 600);
  live.add(finish);
  scene.draw(0);
  return finish;
}

/** End every live play now (a hard stop, a test). */
export function finishRosslerHealFx(): void { for (const f of [...live]) f(); }
/** How many plays are live (tests, the perf probe). */
export const rosslerHealLive = (): number => live.size;
