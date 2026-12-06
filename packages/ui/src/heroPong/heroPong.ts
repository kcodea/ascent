/**
 * THE PING PONG RUNNER (a meme attack; rarity not decided yet, four looks): plays one Ping Pong attack (the beats are in
 * `heroPongConfig.ts`) and lands the consequence on its impact beat (the ball in the target's face). Presentation only:
 * the total and the blow are the engine's; this file only decides WHEN on screen they happen.
 *
 * It runs on the SHARED hero-attack core (`../heroAttack/`): one clock (it never pauses or slows), the damage formation,
 * the `#stage` camera (applied ONCE: `stageCamera.ts`), the voices, the dim, reduced motion, finish / cancel and the
 * safety timer.
 *
 * THE PORTRAIT MOVES (the Soccer's plumbing): the striker shuffles round the board between its hits. Its pose is solved
 * in screen px and written as a transform in the portrait's own units (its ancestors' scale measured ONCE at the start).
 * The foe's portrait is a <body> portal outside the `#stage` camera, so when it is the striker the camera's zoom and
 * shake are folded into its own transform. The striker is raised over the target for the whole attack (Classic's
 * `.duel-attacker-*` z-order). EVERY exit path (the end, `finish()`, `cancel()`, the safety timer, and an unmount, which
 * cancels) restores its transform, its opacity and the z-order class exactly, and hides the ball, the paddles, the net,
 * the shadows, the scoreboard, the stamp and every word.
 *
 * THE CONTRACT: the consequence (`onImpact`) lands exactly ONCE: when the ball hits the target (Tier 1 the serve's BONK,
 * Tier 2 the drop shot's boop, Tiers 3-4 the smash). Nothing before it (the rally, the returns, the lunge, the lob) lands
 * it or makes the target's portrait react.
 *
 * Perf: DOM writes are `transform` from the clock; layout is read once at the start; pooled sprites under a hard cap
 * plus a fixed set of own sprites and word sprites; textures painted once per session and pre-warmed during the
 * formation; the updater unhooks the moment the scene drains.
 */
import type { Container } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { stageScale } from '../stage';
import { AttackVoices } from '../heroAttack/attackSound';
import { DamageFormation, planFormation } from '../heroAttack/damageFormation';
import { withFormation, type FormationCue } from '../heroAttack/formationConfig';
import { clamp01, hexToNum, prefersReducedMotion, spring, type Pt } from '../heroAttack/easing';
import type { HeroAttackHandle, HeroAttackOptions } from '../heroAttack/options';
import { Sequence } from '../heroAttack/sequence';
import { heroFxCanvas, PortraitMover, StageCamera } from '../heroAttack/stageCamera';
import {
  blowDirOf, gameStampAt, getHeroPongConfig, heroContact, heroGround, heroPaddle, makePongCtx, netAt, pongBall, pongCameraAt, pongCues, pongGeo,
  pongPlan, pongPose, scoreAt, smashFrom, targetContact, targetPaddle,
  type BallState, type HeroPongConfig, type PaddleState, type PongCue, type PongGeo, type PongPlan, type PongPose,
} from './heroPongConfig';
import { HeroPongScene, type HeroPongTextures, type PongWord } from './heroPongScene';
import { heroPongTextures } from './heroPongTextures';

export interface HeroPongOptions extends HeroAttackOptions {
  cfg?: HeroPongConfig;
  textures?: HeroPongTextures | null;
}

export interface HeroPongHandle extends HeroAttackHandle {
  readonly plan: PongPlan;
  readonly geo: PongGeo;
  readonly scene: HeroPongScene | null;
  readonly mirrorsCamera: boolean;
  /** The striking portrait's pose, the ball and the paddles at a sequence time (pure). */
  pose(t: number): PongPose;
  ball(t: number): BallState;
  paddle(who: 'A' | 'T', t: number): PaddleState;
}

export function pongSeed(total: number, distance: number, side: 'player' | 'opp' | undefined): number {
  return (Math.round(total) * 2719 + Math.round(distance) * 47 + (side === 'opp' ? 211 : 29)) >>> 0;
}

/** One measure of a portrait: its screen size, and `inv` = its own transform px per screen px. */
function rectOf(el: HTMLElement | null | undefined, r: number): { width: number; height: number; inv: number } {
  try {
    const b = el?.getBoundingClientRect();
    if (!el || !b || !(b.width > 0)) return { width: r * 2, height: r * 2, inv: 1 };
    return { width: b.width, height: b.height, inv: el.offsetWidth > 0 ? el.offsetWidth / b.width : 1 };
  } catch { return { width: r * 2, height: r * 2, inv: 1 }; }
}

const RALLY_WORDS: readonly PongWord[] = ['pok', 'pik', 'pok', 'tok'];

/** Play the Ping Pong attack. Returns a handle; the blow lands via `onImpact` when the ball hits the target. */
export function playHeroPong(o: HeroPongOptions): HeroPongHandle {
  const c = o.cfg ?? getHeroPongConfig();
  const reduced = o.reduced ?? prefersReducedMotion();
  const speed = o.speed && o.speed > 0 ? Math.min(4, Math.max(0.05, o.speed)) : 1;
  const sound = o.sound !== false;
  const local = o.space === 'local';
  const sideHex = o.side === 'opp' ? c.colorFoe : c.colorPlayer;
  const dist = Math.hypot(o.defender.x - o.attacker.x, o.defender.y - o.attacker.y);
  const s = o.pixiScale ?? (typeof window === 'undefined' ? 1 : stageScale());
  const doc = typeof document !== 'undefined' ? document : null;
  const radius = o.defenderRadius ?? 120 * s;
  const aRadius = o.attackerRadius ?? radius;
  const aRect = local ? { inv: 1 } : rectOf(o.attackerEl, aRadius);
  const dRect = local ? { inv: 1 } : rectOf(o.defenderEl, radius);
  const { fcfg, fplan } = planFormation(o.formation, o.formationCfg, reduced);
  const plan = pongPlan({ total: o.total, knockout: o.knockout, reduced, leadIn: fplan.endAt }, c);
  const cues = withFormation(fplan, pongCues(plan));
  // The frame everything must stay inside (the screen, or the sandbox box).
  const vw = local ? (o.host?.clientWidth || 400) : (typeof window !== 'undefined' ? window.innerWidth : 1920);
  const vh = local ? (o.host?.clientHeight || 300) : (typeof window !== 'undefined' ? window.innerHeight : 1080);
  const frame = { x0: 0, y0: 0, x1: vw, y1: vh };
  const geo = pongGeo(o.attacker, o.defender, aRadius, radius, frame, c);
  const ctx = makePongCtx(plan, geo, c, o.attacker, o.defender, aRadius, radius, frame);
  const pose = (t: number): PongPose => pongPose(plan, ctx.keys, c, aRadius, t);
  const ball = (t: number): BallState => pongBall(ctx, t);
  const blowDir = blowDirOf(ctx);
  const hold = c.hold * aRadius;

  const host = o.host !== undefined ? o.host : (doc ? doc.body : null);
  const voices = new AttackVoices(sound);
  const nums = new DamageFormation({
    data: o.formation, plan: fplan, beats: plan, cfg: fcfg, attacker: o.attacker, attackerRadius: o.attackerRadius,
    defender: o.defender, defenderRadius: o.defenderRadius, side: o.side, sideHex, local, host, scale: s, voices, className: 'hpong',
  });

  const textures = o.textures !== undefined ? o.textures : heroPongTextures();
  const scene = textures && !reduced
    ? new HeroPongScene(textures, {
      ball: hexToNum(c.colorBall), flash: hexToNum(c.colorFlash), fire: hexToNum(c.colorFire), game: hexToNum(c.colorGame), side: hexToNum(sideHex),
    }, { ballSize: c.ballSize, paddleSize: c.paddleSize, wordSize: c.wordSize, scoreSize: c.scoreSize, fireSize: c.fireSize }, aRadius, radius, s, pongSeed(o.total, dist, o.side))
    : null;
  if (scene && !o.mount) void pixiFx.ensureAboveSlot();
  const unmount = scene ? (o.mount ?? ((ct: Container) => pixiFx.mountLayer(ct, 'above')))(scene.root) : null;

  const cameraEl = reduced ? null : (o.camera !== undefined ? o.camera : (doc?.getElementById('stage') ?? null));
  const cam = new StageCamera(cameraEl, scene, heroFxCanvas(o)); // the FX get the camera ONCE (stageCamera.ts)
  const hero = new PortraitMover(reduced ? null : (o.attackerEl ?? null));
  const foe = new PortraitMover(reduced ? null : (o.defenderEl ?? null));
  // The striker's opacity is saved and restored too (it never changes here, but every exit path puts it back exactly).
  const heroOpacity0 = hero.el ? hero.el.style.opacity : '';
  const heroUnit = 1 / (aRect.inv || 1);
  const foeUnit = 1 / (dRect.inv || 1);
  const heroInCam = !!(cameraEl && hero.el && cameraEl.contains(hero.el));
  const foeInCam = !!(cameraEl && foe.el && cameraEl.contains(foe.el));
  // Raised over the struck portrait for the whole attack (Classic's own duel z-order classes).
  const zClass = o.side === 'opp' ? 'duel-attacker-opp' : 'duel-attacker-player';
  const lift = !reduced && !local && !!hero.el && !!doc;
  let lifted = false;

  const cue = (clip: string, gain: number, rate: number, opts?: Parameters<AttackVoices['cue']>[3]): void => voices.cue(clip, gain, rate, opts);
  voices.warm([c.sfxPaddleClip, c.sfxTableClip, c.sfxSmashClip, c.sfxWhooshClip, c.sfxBoomClip, c.sfxSnapClip, c.sfxOohClip, c.sfxRoarClip]);
  const big = plan.kind === 'match';
  const wordH = (k: number, r = aRadius): number => r * k;
  const tint = { word: hexToNum(c.colorWord), tik: hexToNum(c.colorTik), big: hexToNum(c.colorBig) };
  /** Where the ball is met at a contact point (it is held `hold` above the board). */
  const up = (p: Pt, h = hold): Pt => ({ x: p.x, y: p.y - h });
  // The struck portrait's knockback this frame (screen px), so the stuck ball rides it.
  let knock: Pt = { x: 0, y: 0 };

  const fire = (q: PongCue | FormationCue): void => {
    if (q.kind === 'form') { nums.fire(fplan.beats[q.i]!); return; }
    const t = seq.t;
    switch (q.kind) {
      case 'charge':
        if (c.sfxDuck < 1) voices.duck(c.sfxDuck);
        cam.start();
        if (lift && !lifted) { doc!.body.classList.add(zClass); lifted = true; }
        break;
      case 'net':
        // The net pops up (a quick soft swish).
        cue(c.sfxWhooshClip, c.sfxWhooshGain * 0.45, c.sfxWhooshRate * 1.5, { lenMs: 260, fadeMs: 120 });
        break;
      case 'toss':
        cue(c.sfxTableClip, c.sfxTableGain * 0.35, c.sfxTableRate * 1.25);
        break;
      case 'hit': {
        // A rally shot struck: the paddle's pok, a flash, the word.
        const sh = plan.shots[q.i]!;
        const fast = sh.t1 - sh.t0 < 220;
        const mine = sh.from === 'A';
        const at = up(mine ? heroContact(ctx, t) : targetContact(ctx, t));
        cue(c.sfxPaddleClip, c.sfxPaddleGain * (mine ? 1 : 0.85), c.sfxPaddleRate * (1 + 0.06 * ((q.i % 3) - 1) + (fast ? 0.06 : 0)));
        scene?.paddleHit(at, fast ? 0.9 : 1);
        const w = plan.kind === 'serve' ? 'pok' : RALLY_WORDS[q.i % RALLY_WORDS.length]!;
        scene?.word(w, { x: at.x + (mine ? -0.15 : 0.15) * aRadius, y: at.y - aRadius * 0.95 }, wordH(fast ? 0.42 : 0.52), tint.word, mine ? -0.15 : 0.15, 500, frame);
        break;
      }
      case 'bounce': {
        const b = ball(t);
        const at = { x: b.gx, y: b.gy };
        const dribble = plan.drop !== null && t >= plan.drop.land - 1;
        if (dribble) {
          // The drop shot's landing and its shrinking dribble: plink, plink, plink, plk.
          const j = plan.bounces.filter((x) => x >= plan.drop!.land - 1 && x <= t + 0.5).length - 1;
          const k = Math.max(0.35, 1 - 0.22 * j);
          cue(c.sfxTableClip, c.sfxTableGain * k, c.sfxTableRate * (1.05 + 0.08 * j));
          scene?.bounce(at, k);
          scene?.word(j >= 3 ? 'plk' : 'plink', { x: at.x, y: at.y - aRadius * 0.5 }, wordH(0.34 - 0.04 * j), tint.word, 0, 450, frame);
        } else {
          const sh = plan.shots.find((x) => t >= x.t0 - 0.5 && t <= x.t1 + 0.5);
          const fast = !!sh && sh.t1 - sh.t0 < 220;
          cue(c.sfxTableClip, c.sfxTableGain * (fast ? 0.8 : 1), c.sfxTableRate * (fast ? 1.08 : 1));
          scene?.bounce(at, plan.kind === 'serve' ? 1.2 : 1);
          // The tik word only on the slower shots (a fast rally would bury the board in words).
          if (!fast) scene?.word('tik', { x: at.x, y: at.y - aRadius * 0.45 }, wordH(plan.kind === 'serve' ? 0.36 : 0.3), tint.tik, 0, 350, frame);
        }
        break;
      }
      case 'drop': {
        // Tier 2: the soft tap over the net.
        const at = up(heroContact(ctx, t));
        cue(c.sfxPaddleClip, c.sfxPaddleGain * 0.5, c.sfxPaddleRate * 1.25);
        scene?.paddleHit(at, 0.6);
        scene?.word('tap', { x: at.x + aRadius * 0.15, y: at.y - aRadius * 0.9 }, wordH(0.38), tint.word, -0.1, 600, frame);
        const mid = geo.net.at;
        scene?.word('drop', { x: mid.x, y: mid.y - geo.net.height - aRadius * 1.6 }, wordH(0.56), tint.tik, -0.06, 1200, frame);
        break;
      }
      case 'lunge':
        cue(c.sfxWhooshClip, c.sfxWhooshGain * 0.7, c.sfxWhooshRate * 1.25, { lenMs: 340, fadeMs: 140 });
        break;
      case 'lob': {
        // Tier 4: the target lobs it high; the crowd's "ooh" rises as it hangs.
        const at = up(targetContact(ctx, t));
        cue(c.sfxPaddleClip, c.sfxPaddleGain * 0.8, c.sfxPaddleRate * 0.9);
        cue(c.sfxWhooshClip, c.sfxWhooshGain * 0.8, c.sfxWhooshRate * 0.7, { lenMs: 700, fadeMs: 300 });
        cue(c.sfxOohClip, c.sfxOohGain, c.sfxOohRate, { fadeMs: 400 });
        scene?.paddleHit(at, 1);
        break;
      }
      case 'grow':
        // The hero's paddle grows huge.
        cue(c.sfxWhooshClip, c.sfxWhooshGain * 1.1, c.sfxWhooshRate * 0.55, { lenMs: 600, fadeMs: 260 });
        break;
      case 'smash': {
        const f = smashFrom(ctx);
        const at = up(f.g, f.h);
        const dir = { x: geo.hit.x - at.x, y: geo.hit.y - at.y };
        const l = Math.hypot(dir.x, dir.y) || 1;
        cue(c.sfxSmashClip, c.sfxSmashGain * (big ? 1.25 : 1), c.sfxSmashRate * (big ? 0.85 : 1), { tail: big ? 0.12 : 0 });
        cue(c.sfxWhooshClip, c.sfxWhooshGain * (big ? 1.4 : 1), c.sfxWhooshRate * (big ? 0.9 : 1.2), { lenMs: 380, fadeMs: 160 });
        scene?.paddleHit(at, big ? 2.2 : 1.4);
        scene?.whoosh(at, { x: dir.x / l, y: dir.y / l }, big ? 1.4 : 1);
        // The word, over the middle of the smash's path (above it).
        // Toward the board's middle (a third of the way along), well clear of the struck portrait and its number.
        const mid = { x: at.x + (geo.hit.x - at.x) * 0.36, y: at.y + (geo.hit.y - at.y) * 0.36 - aRadius * (big ? 1.4 : 1.1) };
        scene?.word(big ? 'mega' : 'smash', mid, wordH(big ? 1.0 : 0.74), tint.big, -0.1, 800, frame);
        break;
      }
      case 'impact': {
        if (plan.kind === 'serve') {
          cue(c.sfxPaddleClip, c.sfxPaddleGain * 1.1, c.sfxPaddleRate * 0.72);
          cue(c.sfxOohClip, c.sfxOohGain * 0.35, c.sfxOohRate * 1.1, { lenMs: 1100, fadeMs: 500 });
          scene?.word('bonk', { x: geo.hit.x - radius * 0.3, y: geo.hit.y - radius * 1.3 }, wordH(0.74, radius), tint.big, -0.1, 800, frame);
        } else if (plan.kind === 'drop') {
          cue(c.sfxTableClip, c.sfxTableGain * 0.6, c.sfxTableRate * 0.8);
          cue(c.sfxOohClip, c.sfxOohGain * 0.55, c.sfxOohRate * 1.15, { lenMs: 1300, fadeMs: 600 });
          scene?.word('boop', { x: geo.hit.x - radius * 0.2, y: geo.hit.y - radius * 1.35 }, wordH(0.6, radius), tint.big, -0.1, 900, frame);
        } else if (plan.kind === 'smash') {
          cue(c.sfxBoomClip, c.sfxBoomGain * 0.45, c.sfxBoomRate * 1.3, { lenMs: 500, fadeMs: 200 });
          cue(c.sfxOohClip, c.sfxOohGain * 0.8, c.sfxOohRate, { fadeMs: 500 });
        } else {
          cue(c.sfxBoomClip, c.sfxBoomGain * 1.2, c.sfxBoomRate, { lenMs: 900, fadeMs: 300, tail: 0.12 });
          cue(c.sfxSnapClip, c.sfxSnapGain, c.sfxSnapRate);
          cue(c.sfxRoarClip, c.sfxRoarGain * 1.2, c.sfxRoarRate, { fadeMs: 700 });
          // Their paddle snaps in half (taken where it was a moment before the hit).
          scene?.snap(targetPaddle(ctx, t - 1), blowDir);
        }
        scene?.impact(geo.hit, blowDir, { burst: plan.burst, rings: plan.rings, fire: big, soft: plan.kind === 'drop' || plan.kind === 'serve' });
        seq.land();
        break;
      }
      case 'pop':
        cue(c.sfxPaddleClip, c.sfxPaddleGain * 0.45, c.sfxPaddleRate * 1.35);
        scene?.pop({ x: geo.hit.x + knock.x, y: geo.hit.y + knock.y });
        break;
      case 'game':
        // The stamp slams down.
        cue(c.sfxBoomClip, c.sfxBoomGain * 0.4, c.sfxBoomRate * 1.6, { lenMs: 260, fadeMs: 120 });
        break;
      default:
        break;
    }
  };

  let lastTrail = -Infinity;
  let lastBall: BallState | null = null;

  const paintStage = (t: number): void => {
    if (plan.reduced) return;
    if (plan.lob) nums.paintDim(t, plan.lob.t0, plan.lob.t0 + 260, plan.impactAt + 160);
    else nums.paintDim(t, plan.chargeAt, plan.startAt, plan.impactAt + 300);
    const cm = pongCameraAt(plan, c, t, blowDir);
    const unitS = local ? 1 : s;
    const focus = o.defender;
    cam.apply(focus, cm.zoom, cm.x, cm.y, unitS);
    // The camera's screen offset: a portrait OUTSIDE `#stage` folds it in by hand (so it stays glued to the scene).
    const ax = focus.x * (1 - cm.zoom) + cm.x * unitS, ay = focus.y * (1 - cm.zoom) + cm.y * unitS;
    const place = (at: Pt, off: Pt, inCam: boolean): Pt => (inCam || !cam.active
      ? off
      : { x: off.x * cm.zoom + at.x * (cm.zoom - 1) + ax, y: off.y * cm.zoom + at.y * (cm.zoom - 1) + ay });
    const p = pose(t);
    if (hero.el) {
      const off = place(o.attacker, p, heroInCam);
      const sc = p.scale * (heroInCam || !cam.active ? 1 : cm.zoom);
      const moved = Math.abs(off.x) > 0.05 || Math.abs(off.y) > 0.05 || Math.abs(sc - 1) > 1e-4 || Math.abs(p.rot) > 0.01;
      const sq = Math.abs(p.squash) > 0.002 ? ` scale(${(1 + p.squash * 0.6).toFixed(4)}, ${(1 - p.squash).toFixed(4)})` : '';
      hero.set(!moved && !sq ? null
        : `translate(${(off.x / heroUnit).toFixed(2)}px, ${(off.y / heroUnit).toFixed(2)}px) rotate(${p.rot.toFixed(2)}deg) scale(${sc.toFixed(4)})${sq}`);
    }
    // The target takes the blow: knocked back along the shot and squashed. Nothing before it.
    let kx = 0, ky = 0, sq = 0;
    if (t >= plan.impactAt) {
      const px = local ? 0.45 : 1;
      const k = spring(t - plan.impactAt, big ? 4 : 5, big ? 95 : 70);
      const w = plan.kind === 'drop' ? 0.25 : big ? 0.8 + 0.5 * plan.k : 0.35 + 0.35 * plan.k;
      kx = blowDir.x * c.knockPx * w * k * px; ky = blowDir.y * c.knockPx * w * k * px;
      sq = c.squash * (big ? 1.3 : plan.kind === 'drop' ? 0.3 : 0.5) * k;
    }
    knock = { x: kx, y: ky };
    if (scene) {
      const b = ball(t);
      const shown = b.stuck ? { ...b, x: b.x + kx, y: b.y + ky } : b;
      const glow = plan.lob ? clamp01((t - plan.lob.t0) / 200) * (1 - clamp01((t - plan.lob.t1) / 120)) : 0;
      scene.setBall(shown, glow);
      if ((b.fast || b.fire > 0) && b.visible && t - lastTrail >= (b.fire > 0 ? c.trailMs * 0.6 : c.trailMs)) {
        // A fast ball covers a lot of board per frame: fill the gap since the last ghost so the trail reads as one streak.
        const prev = lastBall && lastBall.visible && t - lastTrail < 60 ? lastBall : null;
        const gap = prev ? Math.hypot(b.x - prev.x, b.y - prev.y) : 0;
        const step = aRadius * c.ballSize * (b.fire > 0 ? 0.45 : 0.7);
        const n = prev ? Math.min(b.fire > 0 ? 8 : 4, Math.max(1, Math.ceil(gap / Math.max(1, step)))) : 1;
        for (let i = n; i >= 1; i--) {
          const u = prev ? 1 - (i - 1) / n : 1;
          scene.trail(prev ? { ...b, x: prev.x + (b.x - prev.x) * u, y: prev.y + (b.y - prev.y) * u } : b);
        }
        lastTrail = t; lastBall = b;
      }
      if (!b.visible || !(b.fast || b.fire > 0)) lastBall = null;
      scene.setHeroShadow(p.air > 0.02 ? heroGround(ctx, t) : null, p.air);
      const n = netAt(plan, t);
      scene.setNet(geo.net.at, geo.net.half, geo.net.height, geo.net.angle, n.rise, n.alpha);
      scene.setPaddle('A', heroPaddle(ctx, p, t));
      scene.setPaddle('T', targetPaddle(ctx, t));
      const sc = scoreAt(plan, t);
      scene.setScore(geo.score, sc.alpha, sc.scale, sc.eleven, sc.flip, sc.bump);
      const gs = gameStampAt(plan, t);
      scene.setStamp(geo.game, gs.alpha, gs.scale);
      scene.setFoeOffset(kx, ky);
    }
    if (foe.el) {
      const off = place(o.defender, { x: kx, y: ky }, foeInCam);
      const z = foeInCam || !cam.active ? 1 : cm.zoom;
      const still = Math.abs(kx) < 0.05 && Math.abs(ky) < 0.05 && Math.abs(sq) < 0.002;
      foe.set(still && (foeInCam || !cam.active || Math.abs(z - 1) < 1e-4) ? null
        : `translate(${(off.x / foeUnit).toFixed(2)}px, ${(off.y / foeUnit).toFixed(2)}px) scale(${((1 + sq * 0.55) * z).toFixed(4)}, ${((1 - sq) * z).toFixed(4)})`);
    }
  };

  const seq: Sequence<PongCue | FormationCue> = new Sequence<PongCue | FormationCue>({
    cues, speed, fire,
    paint: (t) => { nums.paint(t); paintStage(t); },
    scene, unmount,
    frames: o.frames ?? ((fn: (dt: number) => void) => pixiFx.addUpdater(fn)),
    safetyMs: o.safety !== false ? plan.endAt / speed + 2500 : null,
    onImpact: o.onImpact, onDone: o.onDone,
    teardownDom: () => {
      nums.remove(); cam.reset(); hero.reset(); foe.reset(); voices.unduck();
      if (hero.el) hero.el.style.opacity = heroOpacity0;
      scene?.hideOwn();
      if (lifted) { doc!.body.classList.remove(zClass); lifted = false; }
    },
    stopVoices: () => voices.stopAll(),
  });

  return {
    plan,
    geo,
    scene,
    pose,
    ball,
    paddle: (who, t) => (who === 'A' ? heroPaddle(ctx, pose(t), t) : targetPaddle(ctx, t)),
    get mirrorsCamera() { return cam.mirrorsCamera; },
    elapsed: () => seq.t,
    get impacted() { return seq.impacted; },
    get done() { return seq.done; },
    finish: () => seq.finish(),
    cancel: () => seq.cancel(),
  };
}
