/**
 * THE FOLD RUNNER (style `fold`, an Ancient; the attack_fold cosmetic): plays one Fold hero attack (the beats are in
 * `heroFoldConfig.ts`) and lands the consequence on its impact beat. Presentation only: the total and the blow are the
 * engine's; this file only decides WHEN on screen they happen.
 *
 * SPACE CREASES LIKE PAPER, AS LIGHT. The board is DOM under the Pixi canvas and is never captured or warped (owner
 * ruling "Fold as light"): panes of light fold in real 3D over a glowing crease through the target, and the space they
 * leave goes dark with stars. Tier 1 one pane folds over and snaps back; Tier 2 two creases cross and two panes fold in
 * turn; Tier 3 the space round the target crumples in and springs back as a starburst of creases; Tier 4 the whole view
 * folds onto the target four times, crushes, and snaps open into a glowing crease grid.
 *
 * It runs on the SHARED hero-attack core (`../heroAttack/`): one clock (it never pauses; Tier 4's snap open gets a slow-mo
 * DIP through the frame source, never a freeze), the damage formation, the `#stage` camera (applied ONCE; the scene rides
 * it like every pooled scene), the portraits (transform only, restored after), the voices, the dim, reduced motion,
 * finish / cancel and the safety timer.
 *
 * THE CONTRACT: every beat before the blow is FX and sound only (Tier 2's first snap, Tier 4's crush flash). The
 * consequence (`onImpact`) lands exactly ONCE, on the impact beat: the last snap, the burst, the snap open.
 *
 * Perf (docs/performance.md): DOM moves are `transform` only, written from the clock, with no layout reads; every pane,
 * crease, star and facet is built during the damage formation and only moved after; a pane is a 35-vertex mesh written in
 * place; no Graphics, no filters; the updater unhooks when the scene drains.
 */
import type { Container } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { stageScale } from '../stage';
import { AttackVoices, type CueOpts } from '../heroAttack/attackSound';
import { playKoSting } from '../heroAttack/knockout';
import { DamageFormation, planFormation } from '../heroAttack/damageFormation';
import { withFormation, type FormationCue } from '../heroAttack/formationConfig';
import { clamp01, easeInOutSine, easeOutCubic, hexToNum, prefersReducedMotion, spring, type Pt } from '../heroAttack/easing';
import type { HeroAttackHandle, HeroAttackOptions } from '../heroAttack/options';
import { Sequence } from '../heroAttack/sequence';
import { heroFxCanvas, PortraitMover, StageCamera } from '../heroAttack/stageCamera';
import {
  foldCameraAt, foldCameraFocus, foldCues, foldGeo, foldPlan, foldScale, foldSeed, foldSlowExtraMs, getHeroFoldConfig,
  type FoldCue, type FoldGeo, type FoldPlan, type HeroFoldConfig,
} from './heroFoldConfig';
import { HeroFoldScene, type HeroFoldTextures } from './heroFoldScene';
import { heroFoldTextures } from './heroFoldTextures';

export interface HeroFoldOptions extends HeroAttackOptions {
  cfg?: HeroFoldConfig;
  textures?: HeroFoldTextures | null;
}

export interface HeroFoldHandle extends HeroAttackHandle {
  readonly plan: FoldPlan;
  readonly geo: FoldGeo;
  readonly scene: HeroFoldScene | null;
}

/** Play the Fold. Returns a handle; the blow lands via `onImpact` on the impact beat. */
export function playHeroFold(o: HeroFoldOptions): HeroFoldHandle {
  const c = o.cfg ?? getHeroFoldConfig();
  const reduced = o.reduced ?? prefersReducedMotion();
  const speed = o.speed && o.speed > 0 ? Math.min(4, Math.max(0.05, o.speed)) : 1;
  const sound = o.sound !== false;
  const local = o.space === 'local';
  const sideHex = o.side === 'opp' ? c.colorFoe : c.colorPlayer;
  const dist = Math.hypot(o.defender.x - o.attacker.x, o.defender.y - o.attacker.y);
  const { fcfg, fplan } = planFormation(o.formation, o.formationCfg, reduced);
  const plan = foldPlan({ total: o.total, knockout: o.knockout, knockoutVariant: o.knockoutVariant, distance: dist, reduced, leadIn: fplan.endAt }, c);
  const cues = withFormation(fplan, foldCues(plan));
  const s = o.pixiScale ?? (typeof window === 'undefined' ? 1 : stageScale());
  const doc = typeof document !== 'undefined' ? document : null;
  const radius = o.defenderRadius ?? 120 * s;
  const host = o.host !== undefined ? o.host : (doc ? doc.body : null);
  const voices = new AttackVoices(sound);
  const nums = new DamageFormation({
    data: o.formation, plan: fplan, beats: plan, cfg: fcfg, attacker: o.attacker, attackerRadius: o.attackerRadius,
    defender: o.defender, defenderRadius: o.defenderRadius, side: o.side, sideHex, local, host, scale: s, voices, className: 'hfold',
  });

  // The view (a sandbox box: the box round the two portraits). Read once, never per frame.
  const vw = typeof window === 'undefined' ? 1920 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 1080 : window.innerHeight;
  const box = local
    ? { x: Math.min(o.attacker.x, o.defender.x) - dist * 0.3, y: Math.min(o.attacker.y, o.defender.y) - dist * 0.3, w: Math.abs(o.attacker.x - o.defender.x) + dist * 0.6, h: Math.abs(o.attacker.y - o.defender.y) + dist * 0.6 }
    : { x: 0, y: 0, w: vw, h: vh };
  const seed = foldSeed(o.total, dist, o.side, o.rollSeed);
  const geo = foldGeo(plan, o.attacker, o.defender, radius, c, box, seed, s);
  const toFoe = (() => { const L = dist || 1; return { x: (o.defender.x - o.attacker.x) / L, y: (o.defender.y - o.attacker.y) / L }; })();

  const textures = o.textures !== undefined ? o.textures : heroFoldTextures();
  const scene = textures && !reduced
    ? new HeroFoldScene(textures, {
      crease: hexToNum(c.colorCrease), core: hexToNum(c.colorCore), edge: hexToNum(c.colorEdge), back: hexToNum(c.colorBack),
      void: hexToNum(c.colorVoid), star: hexToNum(c.colorStar), side: hexToNum(sideHex),
    }, {
      paneAlpha: c.paneAlpha, sheetAlpha: c.sheetAlpha, voidAlpha: c.voidAlpha, perspective: c.perspective, lineWidth: c.lineWidth, impactSize: c.impactSize,
      foldOver: c.foldOver, crushTo: c.crushTo, gridMs: c.gridMs, springMs: c.springMs,
    }, plan, geo, { ...o.defender }, radius, s, seed ^ 0x51ed)
    : null;
  if (scene && !o.mount) void pixiFx.ensureAboveSlot();
  const unmount = scene ? (o.mount ?? ((ct: Container) => pixiFx.mountLayer(ct, 'above')))(scene.root) : null;

  const cameraEl = reduced ? null : (o.camera !== undefined ? o.camera : (doc?.getElementById('stage') ?? null));
  const cam = new StageCamera(cameraEl, scene, heroFxCanvas(o)); // the FX get the camera ONCE (stageCamera.ts)
  const hero = new PortraitMover(reduced ? null : (o.attackerEl ?? null));
  const foe = new PortraitMover(reduced ? null : (o.defenderEl ?? null));
  const real = (ms: number): number => ms / speed;
  const cue = (clip: string, gain: number, rate: number, opts?: CueOpts): void => voices.cue(clip, gain, rate, opts);
  voices.warm([
    c.sfxPinchClip, c.sfxCreaseClip, c.sfxFoldClip, c.sfxWhooshClip, c.sfxSnapClip, c.sfxThudClip, c.sfxImpactClip, c.sfxCrumpleClip,
    c.sfxPullClip, c.sfxBurstClip, c.sfxShimmerClip, c.sfxOpenClip,
  ]);
  /** The direction the blow lands along (the camera's shake): across the pane's crease for Tiers 1 and 2, else the line of the blow. */
  const shakeDir: Pt = plan.kind === 'snap' || plan.kind === 'cross' ? (geo.panes[geo.panes.length - 1]?.n ?? toFoe) : toFoe;
  const weight = 0.8 + 0.25 * plan.tier;

  /** A pane snaps flat on its crease. `last`: the blow. */
  const snapSound = (last: boolean): void => {
    cue(c.sfxSnapClip, c.sfxSnapGain * (last ? 1 : 0.7), c.sfxSnapRate * (last ? 0.9 : 1.1), { lenMs: 500, fadeMs: 200 });
    cue(c.sfxThudClip, c.sfxThudGain * (last ? 0.9 : 0.45), c.sfxThudRate * (last ? 1 : 1.25), { lenMs: 520, fadeMs: 220 });
    if (last) cue(c.sfxImpactClip, c.sfxImpactGain * weight, c.sfxImpactRate, { tail: c.sfxTailMix, lenMs: 900, fadeMs: 400 });
  };

  const fire = (q: FoldCue | FormationCue): void => {
    if (q.kind === 'form') { nums.fire(fplan.beats[q.i]!); return; }
    switch (q.kind) {
      case 'charge':
        if (c.sfxDuck < 1) voices.duck(c.sfxDuck);
        cam.start();
        cue(c.sfxPinchClip, c.sfxPinchGain, c.sfxPinchRate, { fadeMs: 160 });
        break;
      case 'fire':
        scene?.pinchPop();
        break;
      case 'crease':
        // A bright zip as the crease draws across.
        cue(c.sfxCreaseClip, c.sfxCreaseGain * (plan.kind === 'origami' ? 0.8 : 1), c.sfxCreaseRate * (1 + 0.12 * q.i), { lenMs: 520, fadeMs: 240 });
        break;
      case 'fold': {
        // A pane lifts and folds over: a papery flip and an airy whoosh under it.
        const b = plan.panes[q.i]!;
        cue(c.sfxFoldClip, c.sfxFoldGain, c.sfxFoldRate * (1 + 0.1 * q.i), { fadeMs: 160 });
        voices.riser(c.sfxWhooshClip, c.sfxWhooshGain, c.sfxWhooshRate, real(b.end - b.at));
        break;
      }
      case 'snap':
        // Tier 2's first pane: a tick, not the blow.
        scene?.snap(q.i, 0.55);
        snapSound(false);
        break;
      case 'crumple': {
        const ms = plan.impactAt - plan.crumpleAt;
        scene?.pull(plan.crumpleEnd - plan.crumpleAt);
        cue(c.sfxCrumpleClip, c.sfxCrumpleGain, c.sfxCrumpleRate, { fadeMs: 200 });
        voices.riser(c.sfxPullClip, c.sfxPullGain, c.sfxPullRate, real(ms));
        break;
      }
      case 'sheet':
        cue(c.sfxShimmerClip, c.sfxShimmerGain, c.sfxShimmerRate * 0.85, { lenMs: 900, fadeMs: 400 });
        break;
      case 'step':
        // Each fold of the origami: a flip a little higher and quicker than the last.
        cue(c.sfxFoldClip, c.sfxFoldGain * (0.8 + 0.1 * q.i), c.sfxFoldRate * (0.85 + 0.14 * q.i), { fadeMs: 140 });
        cue(c.sfxWhooshClip, c.sfxWhooshGain * 0.6, c.sfxWhooshRate * (0.9 + 0.15 * q.i), { lenMs: 360, fadeMs: 160 });
        if (q.i > 0) scene?.stepFx(q.i - 1);
        break;
      case 'crush':
        scene?.stepFx(3);
        cue(c.sfxCrumpleClip, c.sfxCrumpleGain * 0.9, c.sfxCrumpleRate * 1.2, { lenMs: 400, fadeMs: 160 });
        voices.riser(c.sfxPullClip, c.sfxPullGain * 1.1, c.sfxPullRate * 1.2, real(plan.impactAt - plan.crushAt));
        break;
      case 'flash':
        scene?.crushFlash();
        cue(c.sfxThudClip, c.sfxThudGain * 0.5, c.sfxThudRate * 1.4, { lenMs: 300, fadeMs: 140 });
        break;
      case 'unfold':
        if (q.i === 0) cue(c.sfxFoldClip, c.sfxFoldGain, c.sfxFoldRate * 1.5, { fadeMs: 120 });
        break;
      case 'impact':
        if (plan.kind === 'snap' || plan.kind === 'cross') {
          scene?.snap(plan.panes.length - 1, 1);
          if (plan.kind === 'cross') scene?.crossFlare();
          snapSound(true);
          if (plan.kind === 'cross') cue(c.sfxShimmerClip, c.sfxShimmerGain * 0.8, c.sfxShimmerRate * 1.2, { lenMs: 700, fadeMs: 300 });
        } else if (plan.kind === 'crumple') {
          scene?.burstFx();
          cue(c.sfxBurstClip, c.sfxBurstGain, c.sfxBurstRate, { tail: c.sfxTailMix, fadeMs: 300 });
          cue(c.sfxImpactClip, c.sfxImpactGain * weight, c.sfxImpactRate * 0.95, { tail: c.sfxTailMix, lenMs: 900, fadeMs: 400 });
          cue(c.sfxShimmerClip, c.sfxShimmerGain, c.sfxShimmerRate, { lenMs: 900, fadeMs: 400 });
        } else if (plan.kind === 'origami') {
          scene?.openFx(plan.ko);
          cue(c.sfxOpenClip, c.sfxOpenGain, c.sfxOpenRate * (plan.ko ? 0.94 : 1), { tail: c.sfxTailMix, fadeMs: 500 });
          cue(c.sfxBurstClip, c.sfxBurstGain, c.sfxBurstRate * 0.9, { tail: c.sfxTailMix, fadeMs: 400 });
          cue(c.sfxThudClip, c.sfxThudGain * 1.2, c.sfxThudRate * 0.75, { lenMs: 1200, fadeMs: 500 });
          cue(c.sfxShimmerClip, c.sfxShimmerGain * 1.2, c.sfxShimmerRate, { lenMs: 1300, fadeMs: 500 });
          if (plan.ko) playKoSting(voices, sound, real);
        }
        seq.land();
        break;
      default:
        break;
    }
  };

  /** The striker: it pinches space in front of it (a lean in and a squeeze), then settles. */
  const paintHero = (t: number, px: number): void => {
    if (!hero.el || t < plan.chargeAt) return;
    const u = clamp01((t - plan.chargeAt) / Math.max(1, plan.fireAt - plan.chargeAt));
    const lean = t < plan.fireAt ? easeInOutSine(u) : Math.max(0, spring(t - plan.fireAt, 3, 90));
    const pinch = c.heroPinch * (t < plan.fireAt ? easeInOutSine(u) : Math.max(0, spring(t - plan.fireAt, 4, 70)));
    const bx = toFoe.x * 8 * px * lean, by = toFoe.y * 8 * px * lean;
    if (Math.abs(lean) < 0.004 && Math.abs(pinch) < 1e-4) { hero.set(null); return; }
    hero.set(`translate(${bx.toFixed(2)}px, ${by.toFixed(2)}px) scale(${(1 - pinch).toFixed(4)}, ${(1 + pinch * 0.4).toFixed(4)})`);
  };

  /** The struck portrait: drawn in by the crumple / crush, knocked across the crease on the snap, springing home. */
  const paintFoe = (t: number, px: number): void => {
    if (!foe.el) return;
    let sc = 1, fx = 0, fy = 0, sq = 0;
    if (plan.kind === 'crumple' && t >= plan.crumpleAt && t < plan.impactAt) sc = 1 - c.pullIn * easeOutCubic(clamp01((t - plan.crumpleAt) / Math.max(1, plan.crumpleEnd - plan.crumpleAt)));
    if (plan.kind === 'origami' && plan.crushAt >= 0 && t >= plan.crushAt && t < plan.impactAt) sc = 1 - c.pullIn * 1.4 * clamp01((t - plan.crushAt) / Math.max(1, plan.crushEnd - plan.crushAt)) ** 2;
    // Tier 2's tick snap nudges it.
    for (const at of plan.hits) if (plan.kind === 'cross') { const k = Math.max(0, spring(t - at, 6, 45)); fx += shakeDir.x * 7 * px * k; fy += shakeDir.y * 7 * px * k; }
    if (t >= plan.impactAt) {
      const k = spring(t - plan.impactAt, 4.5, plan.kind === 'origami' ? 130 : 90);
      const knock = c.knockPx * (0.6 + 0.5 * plan.k) * k * px;
      fx += shakeDir.x * knock; fy += shakeDir.y * knock;
      sq = c.squash * (0.7 + 0.5 * plan.k) * k;
      // Sprung back out of the crumple / crush with an overshoot.
      if (plan.kind === 'crumple' || plan.kind === 'origami') sc = 1 + (plan.kind === 'origami' ? 0.12 : 0.08) * spring(t - plan.impactAt, 3, 160);
    }
    if (Math.abs(sc - 1) < 1e-4 && Math.abs(fx) + Math.abs(fy) < 0.05 && Math.abs(sq) < 1e-4) { foe.set(null); return; }
    foe.set(`translate(${fx.toFixed(2)}px, ${fy.toFixed(2)}px) scale(${((1 - sq) * sc).toFixed(4)}, ${((1 + sq * 0.6) * sc).toFixed(4)})`);
  };

  const paintStage = (t: number): void => {
    if (plan.reduced) return;
    nums.paintDim(t, plan.chargeAt, plan.fireAt, plan.impactAt + (plan.tier >= 4 ? 600 : 200));
    const cm = foldCameraAt(plan, c, t, shakeDir);
    cam.apply(foldCameraFocus(plan, t, o.attacker, o.defender), cm.zoom, cm.x, cm.y, local ? 1 : s);
    scene?.render(t);
    const px = local ? 0.45 : 1;
    paintHero(t, px);
    paintFoe(t, px);
  };

  const seq: Sequence<FoldCue | FormationCue> = new Sequence<FoldCue | FormationCue>({
    cues, speed, fire,
    paint: (t) => { nums.paint(t); paintStage(t); },
    scene, unmount,
    // Tier 4's slow-mo dip on the snap open: the frame source hands the ONE clock a scaled step (a smooth ramp, never 0).
    frames: (fn: (dt: number) => void) => (o.frames ?? ((f: (dt: number) => void) => pixiFx.addUpdater(f)))((dt) => fn(dt * (seq && !seq.done ? foldScale(plan, seq.t) : 1))),
    safetyMs: o.safety !== false ? (plan.endAt + foldSlowExtraMs(plan)) / speed + 2500 : null,
    onImpact: o.onImpact, onDone: o.onDone,
    teardownDom: () => {
      nums.remove(); cam.reset(); hero.reset(); foe.reset(); voices.unduck();
      // Nothing persistent stays on screen while the last motes drain.
      scene?.lightsOut();
    },
    stopVoices: () => voices.stopAll(),
  });

  return {
    plan,
    geo,
    scene,
    elapsed: () => seq.t,
    get impacted() { return seq.impacted; },
    get done() { return seq.done; },
    finish: () => seq.finish(),
    cancel: () => seq.cancel(),
  };
}
