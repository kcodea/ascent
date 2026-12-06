/**
 * THE INKSTROKE RUNNER (a Rare hero attack): plays one Inkstroke (the beats are in `heroInkConfig.ts`) and lands the
 * consequence on its impact beat (Look 1: the second stroke; Look 2: the shatter). Presentation only: the total it
 * shows and the blow it lands are handed in, already decided by the engine; this file only decides WHEN on screen they
 * happen.
 *
 * It runs on the SHARED hero-attack core (`../heroAttack/`), as every style does: one clock (it never pauses), the
 * damage formation, the `#stage` camera (applied ONCE: `stageCamera.ts`), the portraits (transform only, restored
 * after), the voices, the dim, reduced motion, finish / cancel and the safety timer.
 *
 * THE STROKE CONTRACT: every stroke that lands before the impact is a tick (ink spatter, a ring and a splat; FX and
 * sound only). The consequence (`onImpact`) lands exactly ONCE, on the impact beat.
 *
 * Perf: DOM moves are `transform` / `opacity` written from the clock; nothing reads layout after the opening measure;
 * the Pixi sprites are pooled (a hard cap), the six stroke meshes made once per attack, the textures painted once per
 * session and pre-warmed during the formation, and the updater unhooks the moment the scene drains.
 */
import type { Container } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { stageScale } from '../stage';
import { AttackVoices } from '../heroAttack/attackSound';
import { DamageFormation, planFormation } from '../heroAttack/damageFormation';
import { withFormation, type FormationCue } from '../heroAttack/formationConfig';
import { clamp01, easeInOutSine, hexToNum, prefersReducedMotion, spring, type Pt } from '../heroAttack/easing';
import type { HeroAttackHandle, HeroAttackOptions } from '../heroAttack/options';
import { Sequence } from '../heroAttack/sequence';
import { heroFxCanvas, PortraitMover, StageCamera } from '../heroAttack/stageCamera';
import {
  beadPath, blowDir, getHeroInkConfig, inkCameraAt, inkCameraFocus, inkCues, inkPlan, inkStrokes, strokePoint,
  type BeadPath, type HeroInkConfig, type InkCue, type InkPlan, type InkStrokeGeo,
} from './heroInkConfig';
import { HeroInkScene, type HeroInkTextures } from './heroInkScene';
import { heroInkTextures } from './heroInkTextures';

export interface HeroInkOptions extends HeroAttackOptions {
  cfg?: HeroInkConfig;
  textures?: HeroInkTextures | null;
}

export interface HeroInkHandle extends HeroAttackHandle {
  readonly plan: InkPlan;
  /** The two ink strokes laid over the struck portrait (empty under reduced motion). */
  readonly strokes: readonly InkStrokeGeo[];
  /** Look 2's white cut (null on Look 1 and under reduced motion). */
  readonly cut: InkStrokeGeo | null;
  /** The bead's flight (null under reduced motion). */
  readonly bead: BeadPath | null;
  /** The Pixi scene (null under reduced motion or with no 2D canvas). */
  readonly scene: HeroInkScene | null;
  /** Whether the camera is mirrored onto the Pixi root (false when the canvas already rides the camera). */
  readonly mirrorsCamera: boolean;
}

/** The seed a fight's spatter is scattered from: the same fight throws the same ink. */
export function inkSeed(total: number, distance: number, side: 'player' | 'opp' | undefined): number {
  return (Math.round(total) * 6151 + Math.round(distance) * 37 + (side === 'opp' ? 211 : 17)) >>> 0;
}

/** Play the Inkstroke. Returns a handle; the blow lands via `onImpact` on the impact beat. */
export function playHeroInk(o: HeroInkOptions): HeroInkHandle {
  const c = o.cfg ?? getHeroInkConfig();
  const reduced = o.reduced ?? prefersReducedMotion();
  const speed = o.speed && o.speed > 0 ? Math.min(4, Math.max(0.05, o.speed)) : 1;
  const sound = o.sound !== false;
  const local = o.space === 'local';
  const sideHex = o.side === 'opp' ? c.colorFoe : c.colorPlayer;
  const dist = Math.hypot(o.defender.x - o.attacker.x, o.defender.y - o.attacker.y);
  // THE DAMAGE FORMATION plays first (shared by every style); this style's own attack starts where it ends.
  const { fcfg, fplan } = planFormation(o.formation, o.formationCfg, reduced);
  const plan = inkPlan({ total: o.total, knockout: o.knockout, distance: dist, reduced, leadIn: fplan.endAt }, c);
  const cues = withFormation(fplan, inkCues(plan));
  const s = o.pixiScale ?? (typeof window === 'undefined' ? 1 : stageScale());
  const doc = typeof document !== 'undefined' ? document : null;
  const radius = o.defenderRadius ?? 120 * s;
  const aRadius = o.attackerRadius ?? radius;
  const host = o.host !== undefined ? o.host : (doc ? doc.body : null);
  const voices = new AttackVoices(sound);
  const nums = new DamageFormation({
    data: o.formation, plan: fplan, beats: plan, cfg: fcfg, attacker: o.attacker, attackerRadius: o.attackerRadius,
    defender: o.defender, defenderRadius: o.defenderRadius, side: o.side, sideHex, local, host, scale: s, voices, className: 'hink',
  });

  // ── the pure geometry: the strokes over the struck portrait, Look 2's cut, the bead's flight ──
  const geo = inkStrokes(plan, o.attacker, o.defender, radius, { len: c.cutLen, width: c.cutWidth });
  const first = geo.strokes[0];
  const bead = first && !plan.reduced ? beadPath(o.attacker, aRadius, strokePoint(first, 0), c.beadBow, (local ? 8 : 36) * s) : null;
  const toFoe = blowDir(o.attacker, o.defender);
  const strokeDirs: Pt[] = geo.strokes.map((g) => ({ x: Math.cos(g.ang), y: Math.sin(g.ang) }));
  const flood = plan.look === 'flood';
  // The knock: Look 1 along the last stroke's slash; Look 2 the shatter throws it straight back along the blow.
  const knockDir = flood ? toFoe : (strokeDirs[strokeDirs.length - 1] ?? toFoe);

  const textures = o.textures !== undefined ? o.textures : heroInkTextures();
  const scene = textures && !reduced
    ? new HeroInkScene(textures, {
      ink: hexToNum(c.colorInk), violet: hexToNum(c.colorViolet), light: hexToNum(c.colorLight), cut: hexToNum(c.colorCut), side: hexToNum(sideHex),
    }, {
      bleed: c.bleed, beadPx: c.beadPx, gatherDrops: c.gatherDrops, inkFadeMs: c.inkFadeMs, sliverSpeed: c.sliverSpeed,
    }, s, inkSeed(o.total, dist, o.side))
    : null;
  if (scene && !o.mount) void pixiFx.ensureAboveSlot();
  const unmount = scene ? (o.mount ?? ((ct: Container) => pixiFx.mountLayer(ct, 'above')))(scene.root) : null;

  const cameraEl = reduced ? null : (o.camera !== undefined ? o.camera : (doc?.getElementById('stage') ?? null));
  const cam = new StageCamera(cameraEl, scene, heroFxCanvas(o)); // the FX get the camera ONCE (stageCamera.ts)
  const hero = new PortraitMover(reduced ? null : (o.attackerEl ?? null));
  const foe = new PortraitMover(reduced ? null : (o.defenderEl ?? null));

  const cue = voices.cue.bind(voices);
  voices.warm([c.sfxGatherClip, c.sfxBeadClip, c.sfxBrushClip, c.sfxSplatClip, c.sfxFloodClip, c.sfxCutClip, c.sfxShatterClip, c.sfxImpactClip]);
  const real = (ms: number): number => ms / speed;

  const fire = (q: InkCue | FormationCue): void => {
    if (q.kind === 'form') { nums.fire(fplan.beats[q.i]!); return; }
    const t = seq.t;
    switch (q.kind) {
      case 'charge':
        // The ink gathers: a reversed wet swell whose end lands on the bead's launch.
        if (c.sfxDuck < 1) voices.duck(c.sfxDuck);
        voices.riser(c.sfxGatherClip, c.sfxGatherGain, c.sfxGatherRate, real(plan.beadAt - plan.chargeAt), true);
        scene?.startGather(o.attacker, aRadius, plan.beadAt - plan.chargeAt);
        cam.start();
        break;
      case 'bead':
        cue(c.sfxBeadClip, c.sfxBeadGain, c.sfxBeadRate, { lenMs: 420, fadeMs: 160 });
        if (bead) scene?.launchBead(bead, plan.beadMs, t - q.at);
        break;
      case 'stroke': {
        // A brushstroke: a papery wet swish, a step higher on the second.
        const g = geo.strokes[q.i];
        const beat = plan.strokes[q.i];
        cue(c.sfxBrushClip, c.sfxBrushGain, c.sfxBrushRate + 0.07 * q.i, { lenMs: 480, fadeMs: 160 });
        if (g && beat) scene?.stroke(q.i === 0 ? 0 : 1, g, beat.end - beat.at, plan.fadeAt - beat.at, c.inkFadeMs, t - q.at);
        break;
      }
      case 'hit': {
        // A stroke lands before the impact: ink spatters off its end and a splat. FX only; the blow waits.
        const g = geo.strokes[q.i];
        cue(c.sfxSplatClip, c.sfxSplatGain * 0.75, c.sfxSplatRate + 0.06 * q.i, { lenMs: 360, fadeMs: 140 });
        if (g) scene?.strike(g, o.defender, radius, { drops: Math.round(plan.drops * 0.75), big: false, flash: 1 });
        break;
      }
      case 'flood':
        // Look 2: the ink blooms in and soaks the portrait black.
        cue(c.sfxFloodClip, c.sfxFloodGain, c.sfxFloodRate, { lenMs: 900, fadeMs: 280 });
        scene?.startFlood(o.defender, radius, geo.strokes, c.blooms, plan.soakAt - plan.floodAt);
        break;
      case 'cut':
        // Look 2: one white stroke cuts through the ink. It fades just after the shatter.
        cue(c.sfxCutClip, c.sfxCutGain, c.sfxCutRate, { lenMs: 500, fadeMs: 180 });
        if (geo.cut) scene?.stroke(2, geo.cut, c.cutMs, plan.impactAt - plan.cutAt + 90, 320, t - q.at);
        break;
      case 'impact': {
        if (flood) {
          // THE SHATTER: a brittle crack and a burst of glassy ink, under a punch.
          cue(c.sfxShatterClip, c.sfxShatterGain, c.sfxShatterRate, { lenMs: 780, fadeMs: 260, tail: 0.12 });
          cue(c.sfxImpactClip, c.sfxImpactGain, c.sfxImpactRate, { lenMs: 500, fadeMs: 200 });
          scene?.shatter(o.defender, radius, geo.cut, { slivers: c.slivers, smoke: c.smoke, flash: 1 });
        } else {
          // THE SECOND STROKE: a full splat and a punch under it.
          const g = geo.strokes[geo.strokes.length - 1];
          cue(c.sfxSplatClip, c.sfxSplatGain, c.sfxSplatRate + 0.06, { lenMs: 360, fadeMs: 140, tail: 0.1 });
          cue(c.sfxImpactClip, c.sfxImpactGain, c.sfxImpactRate + 0.1, { lenMs: 450, fadeMs: 180 });
          if (g) scene?.strike(g, o.defender, radius, { drops: plan.drops, big: true, flash: 1 });
        }
        seq.land();
        break;
      }
      default:
        break;
    }
  };

  const paintStage = (t: number): void => {
    if (plan.reduced) return;
    nums.paintDim(t, plan.chargeAt, plan.beadAt, plan.impactAt + (flood ? 380 : 200));
    const cm = inkCameraAt(plan, c, t, knockDir, strokeDirs);
    const unit = local ? 1 : s;
    cam.apply(inkCameraFocus(plan, t, o.attacker, o.defender), cm.zoom, cm.x, cm.y, unit);
    const px = local ? 0.45 : 1;
    if (hero.el && t >= plan.chargeAt) {
      // The gather swells the striker; the bead's launch kicks it back a touch, and it springs home.
      let sc = 1, bx = 0, by = 0;
      if (t < plan.beadAt) sc = 1 + c.heroSwell * easeInOutSine((t - plan.chargeAt) / Math.max(1, plan.beadAt - plan.chargeAt));
      else {
        sc = 1 + c.heroSwell * Math.max(0, spring(t - plan.beadAt, 4, 70));
        const back = c.recoilPx * px * Math.max(0, spring(t - plan.beadAt, 3.5, 60));
        bx = -toFoe.x * back; by = -toFoe.y * back;
      }
      hero.set(Math.abs(sc - 1) < 1e-4 && Math.abs(bx) + Math.abs(by) < 0.05 ? null : `translate(${bx.toFixed(2)}px, ${by.toFixed(2)}px) scale(${sc.toFixed(4)})`);
    }
    let fx = 0, fy = 0;
    let css: string | null = null;
    if (t >= plan.impactAt) {
      const k = spring(t - plan.impactAt, 4.5, 85);
      const knock = c.knockPx * (flood ? 1.2 : 0.9) * k * px;
      const sq = c.squash * (flood ? 1.2 : 0.9) * k;
      fx = knockDir.x * knock; fy = knockDir.y * knock;
      css = Math.abs(k) < 0.004 ? null : `translate(${fx.toFixed(2)}px, ${fy.toFixed(2)}px) scale(${(1 - sq).toFixed(4)}, ${(1 + sq * 0.6).toFixed(4)})`;
    } else {
      // Each stroke that lands nudges the face along its slash; Look 2's soaked portrait trembles harder toward the cut.
      for (let i = 0; i < plan.hits.length; i++) {
        const k = Math.max(0, spring(t - plan.hits[i]!, 6, 45)) * (t >= plan.hits[i]! ? 1 : 0);
        const d = strokeDirs[i] ?? toFoe;
        fx += d.x * k * 7 * px; fy += d.y * k * 7 * px;
      }
      if (flood && t >= plan.floodAt) {
        const u = clamp01((t - plan.floodAt) / Math.max(1, plan.impactAt - plan.floodAt));
        const a = c.tremblePx * px * (0.25 + 0.75 * u * u);
        fx += a * Math.sin(t * 0.23); fy += a * Math.sin(t * 0.31);
      }
      css = Math.abs(fx) + Math.abs(fy) < 0.05 ? null : `translate(${fx.toFixed(2)}px, ${fy.toFixed(2)}px)`;
    }
    foe.set(css);
    scene?.setFoeOffset(fx * unit, fy * unit);
  };

  const seq: Sequence<InkCue | FormationCue> = new Sequence<InkCue | FormationCue>({
    cues, speed, fire,
    paint: (t) => { nums.paint(t); paintStage(t); },
    scene, unmount,
    frames: o.frames ?? ((fn: (dt: number) => void) => pixiFx.addUpdater(fn)),
    safetyMs: o.safety !== false ? plan.endAt / speed + 2500 : null,
    onImpact: o.onImpact, onDone: o.onDone,
    teardownDom: () => { nums.remove(); cam.reset(); hero.reset(); foe.reset(); voices.unduck(); scene?.setFoeOffset(0, 0); },
    stopVoices: () => voices.stopAll(),
  });

  return {
    plan,
    strokes: geo.strokes,
    cut: geo.cut,
    bead,
    scene,
    get mirrorsCamera() { return cam.mirrorsCamera; },
    elapsed: () => seq.t,
    get impacted() { return seq.impacted; },
    get done() { return seq.done; },
    finish: () => seq.finish(),
    cancel: () => seq.cancel(),
  };
}
