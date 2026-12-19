/**
 * THE EVENT HORIZON RUNNER: plays one Event Horizon hero attack (the beats are in `heroHorizonConfig.ts`, the light in
 * `heroHorizonScene.ts`) and lands the consequence on its impact beat, the blow-out. Presentation only: the total it
 * shows and the blow it lands are handed in, already decided by the engine; this file only decides WHEN on screen
 * they happen.
 *
 * It runs on the SHARED hero-attack core (`../heroAttack/`): one clock (it never pauses), the damage formation, the
 * `#stage` camera (applied once), the portraits (transform only, restored after), the voices, the dim, reduced motion,
 * finish / cancel and the safety timer. What is the Horizon's own on the DOM: the struck portrait STRETCHES toward the
 * hole (a transform-only tidal stretch along the line to it, from Tier 2), trembles in Tier 4's dark beat, and is
 * knocked away from the hole on the blow-out. Nothing is dragged across the board, and the striker only swells.
 *
 * THE CONTRACT: the consequence (`onImpact`: the damage, Armor, Resolve) lands exactly ONCE, on the blow-out.
 *
 * Perf (docs/performance.md): DOM moves are `transform` only, written from the clock; nothing reads layout (the
 * portraits are measured by the caller); Pixi sprites and streak meshes are pooled, textures painted once per session
 * and pre-warmed during the formation, and the updater unhooks the moment the scene drains.
 */
import type { Container } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { playSwirlTone } from '../sfx';
import { stageScale } from '../stage';
import { AttackVoices } from '../heroAttack/attackSound';
import { DamageFormation, planFormation } from '../heroAttack/damageFormation';
import { withFormation, type FormationCue } from '../heroAttack/formationConfig';
import { easeInOutSine, hexToNum, prefersReducedMotion, spring } from '../heroAttack/easing';
import type { HeroAttackHandle, HeroAttackOptions } from '../heroAttack/options';
import { Sequence } from '../heroAttack/sequence';
import { heroFxCanvas, PortraitMover, StageCamera } from '../heroAttack/stageCamera';
import {
  getHeroHorizonConfig, horizonCameraAt, horizonCameraFocus, horizonCues, horizonHole, horizonPlan, pullAmount,
  type HeroHorizonConfig, type HorizonCue, type HorizonPlan,
} from './heroHorizonConfig';
import { HeroHorizonScene, type HeroHorizonTextures } from './heroHorizonScene';
import { heroHorizonTextures } from './heroHorizonTextures';

export interface HeroHorizonOptions extends HeroAttackOptions {
  cfg?: HeroHorizonConfig;
  textures?: HeroHorizonTextures | null;
}

export interface HeroHorizonHandle extends HeroAttackHandle {
  readonly plan: HorizonPlan;
  /** Where the hole opens (the attack's points' space). */
  readonly hole: { x: number; y: number };
  /** The Pixi scene (null under reduced motion or with no 2D canvas). Exposed for tests and the capture rig. */
  readonly scene: HeroHorizonScene | null;
}

/** The seed the bent light is scattered from: the same fight (same blow, same geometry) bends the same streaks. */
export function horizonSeed(total: number, distance: number, side: 'player' | 'opp' | undefined, rollSeed?: number): number {
  const own = (Math.round(total) * 7919 + Math.round(distance) * 41 + (side === 'opp' ? 307 : 13)) >>> 0;
  return typeof rollSeed === 'number' && Number.isFinite(rollSeed) ? ((Math.imul(rollSeed >>> 0, 2654435761) ^ own) >>> 0) : own;
}

/**
 * The struck portrait's transform for a stretch `k` (0..1) toward the hole along the unit `u` (striker-ward): a slide
 * toward it and a tidal stretch along the line (long toward the hole, thin across it). Transform only.
 */
export function stretchTransform(u: { x: number; y: number }, k: number, stretch: number, slidePx: number, jx = 0, jy = 0): string | null {
  if (k <= 0.0005 && Math.abs(jx) < 0.05 && Math.abs(jy) < 0.05) return null;
  const ang = Math.atan2(u.y, u.x);
  const s = stretch * k;
  const tx = u.x * slidePx * k + jx, ty = u.y * slidePx * k + jy;
  return `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${ang.toFixed(4)}rad) scale(${(1 + s).toFixed(4)}, ${(1 - s * 0.55).toFixed(4)}) rotate(${(-ang).toFixed(4)}rad)`;
}

/** Play Event Horizon. Returns a handle; the blow lands via `onImpact` on the blow-out. */
export function playHeroHorizon(o: HeroHorizonOptions): HeroHorizonHandle {
  const c = o.cfg ?? getHeroHorizonConfig();
  const reduced = o.reduced ?? prefersReducedMotion();
  const speed = o.speed && o.speed > 0 ? Math.min(4, Math.max(0.05, o.speed)) : 1;
  const sound = o.sound !== false;
  const local = o.space === 'local';
  const sideHex = o.side === 'opp' ? c.colorFoe : c.colorPlayer;
  const dist = Math.hypot(o.defender.x - o.attacker.x, o.defender.y - o.attacker.y);
  const seed = horizonSeed(o.total, dist, o.side, o.rollSeed);
  // THE DAMAGE FORMATION plays first (shared by every style); this style's own attack starts where it ends.
  const { fcfg, fplan } = planFormation(o.formation, o.formationCfg, reduced);
  const plan = horizonPlan({ total: o.total, knockout: o.knockout, knockoutVariant: o.knockoutVariant, distance: dist, reduced, leadIn: fplan.endAt, seed }, c);
  const cues = withFormation(fplan, horizonCues(plan));
  const s = o.pixiScale ?? (typeof window === 'undefined' ? 1 : stageScale());
  const doc = typeof document !== 'undefined' ? document : null;
  const radius = o.defenderRadius ?? 120 * s;
  const aRadius = o.attackerRadius ?? radius;
  const hole = horizonHole(o.attacker, o.defender, radius, c);
  // The unit from the struck hero toward the hole (the striker's side): the stretch reaches along it; the blow-out
  // knocks the portrait the other way.
  const toHole = dist > 1e-6 ? { x: (o.attacker.x - o.defender.x) / dist, y: (o.attacker.y - o.defender.y) / dist } : { x: 0, y: -1 };
  const dir = { x: -toHole.x, y: -toHole.y };
  const spin: 1 | -1 = o.attacker.x <= o.defender.x ? 1 : -1;

  // ── DOM: the numbers (shared) ──
  const host = o.host !== undefined ? o.host : (doc ? doc.body : null);
  const voices = new AttackVoices(sound);
  const nums = new DamageFormation({
    data: o.formation, plan: fplan, beats: plan, cfg: fcfg, attacker: o.attacker, attackerRadius: o.attackerRadius,
    defender: o.defender, defenderRadius: o.defenderRadius, side: o.side, sideHex, local, host, scale: s, voices, className: 'hhorizon',
  });

  // ── Pixi (the above-portrait slot, warmed now so it is up well before the hole opens) ──
  const textures = o.textures !== undefined ? o.textures : heroHorizonTextures();
  const scene = textures && !reduced
    ? new HeroHorizonScene(textures, {
      light: hexToNum(c.colorLight), ring: hexToNum(c.colorRing), disc: hexToNum(c.colorDisc), side: hexToNum(sideHex), shadow: hexToNum(c.colorShadow),
    }, {
      openMs: c.openMs, photonGlow: c.photonGlow, ringAlpha: c.ringAlpha, starDrift: c.starDrift, starSize: c.starSize,
      arcStretch: c.arcStretch, secondImage: c.secondImage, rayTrailMs: c.rayTrailMs, rayWidth: c.rayWidth, rayCapture: c.rayCapture,
      lensRingGrow: c.lensRingGrow, lensRingMs: c.lensRingMs, discSize: c.discSize, discFlat: c.discFlat, discTilt: c.discTilt,
      discSpin: c.discSpin, blowRing: c.blowRing, flashAlpha: c.flashAlpha,
    }, plan, {
      a: o.attacker, d: o.defender, hole, r: radius, ar: aRadius, spin,
      // How far the light reaches: the whole view between the two heroes and a margin past it.
      reach: Math.max(radius * 5, dist * 0.9),
    }, s, seed)
    : null;
  if (scene && !o.mount) void pixiFx.ensureAboveSlot();
  const unmount = scene ? (o.mount ?? ((ct: Container) => pixiFx.mountLayer(ct, 'above')))(scene.root) : null;

  // ── camera + the portraits ──
  const cameraEl = reduced ? null : (o.camera !== undefined ? o.camera : (doc?.getElementById('stage') ?? null));
  const cam = new StageCamera(cameraEl, scene, heroFxCanvas(o)); // the FX get the camera ONCE (stageCamera.ts)
  const hero = new PortraitMover(reduced ? null : (o.attackerEl ?? null));
  const foe = new PortraitMover(reduced ? null : (o.defenderEl ?? null));

  const cue = voices.cue.bind(voices);
  voices.warm([c.sfxChargeClip, c.sfxOpenClip, c.sfxRingClip, c.sfxCollapseClip, c.sfxBlowClip, c.sfxThumpClip, c.sfxBigClip]);
  const real = (ms: number): number => ms / speed;

  const fire = (q: HorizonCue | FormationCue): void => {
    if (q.kind === 'form') { nums.fire(fplan.beats[q.i]!); return; }
    switch (q.kind) {
      case 'charge':
        // Light is focused on the striker: a soft riser under a lens ring tightening over the portrait.
        voices.riser(c.sfxChargeClip, c.sfxChargeGain, c.sfxChargeRate, real(plan.openAt - plan.chargeAt));
        if (c.sfxDuck < 1) voices.duck(c.sfxDuck);
        scene?.charge(plan.openAt - plan.chargeAt);
        cam.start();
        break;
      case 'open':
        // The hole opens: a deep warped thrum, and (Tier 2+) a low drone bending upward until the collapse.
        cue(c.sfxOpenClip, c.sfxOpenGain * (0.8 + 0.2 * plan.k), c.sfxOpenRate * (1.06 - 0.08 * plan.k), { lenMs: 1600, fadeMs: 400 });
        if (plan.tier >= 2) voices.keep(playSwirlTone('attack', { gain: c.sfxDroneGain * (0.6 + 0.4 * plan.k), buildMs: real(plan.collapseAt - plan.openAt), lowHz: c.sfxDroneLowHz, highHz: c.sfxDroneHighHz * (0.8 + 0.3 * plan.k) }));
        scene?.open();
        break;
      case 'ring':
        cue(c.sfxRingClip, c.sfxRingGain, c.sfxRingRate + 0.05 * q.i, { lenMs: 700, fadeMs: 300 });
        scene?.lensRing(q.i);
        break;
      case 'collapse':
        cue(c.sfxCollapseClip, c.sfxCollapseGain * (0.75 + 0.25 * plan.k), c.sfxCollapseRate, { lenMs: 1400, fadeMs: 200 });
        scene?.collapse(plan.collapseEnd - plan.collapseAt);
        break;
      case 'dark':
        // Tier 4's dark beat: everything else drops away (the silence is the sound).
        voices.duck(Math.min(c.sfxDuck, 0.2));
        break;
      case 'impact':
        // THE BLOW-OUT: the light blows outward; a low punch under it (bigger per tier).
        cue(c.sfxBlowClip, c.sfxBlowGain * (0.75 + 0.25 * plan.k), c.sfxBlowRate * (1.08 - 0.1 * plan.k), { tail: c.sfxTailMix, lenMs: c.sfxImpactLenMs, fadeMs: 450 });
        cue(c.sfxThumpClip, c.sfxThumpGain * (0.8 + 0.3 * plan.k), c.sfxThumpRate - 0.05 * plan.k, { lenMs: 500, fadeMs: 180 });
        if (plan.tier >= 3) cue(c.sfxBigClip, c.sfxBigGain, c.sfxBigRate, { lenMs: 900, fadeMs: 300 });
        if (plan.blackout && c.sfxDuck < 1) voices.duck(c.sfxDuck);
        scene?.impact(dir);
        seq.land();
        break;
      default:
        break;
    }
  };

  const paintStage = (t: number): void => {
    if (plan.reduced) return;
    nums.paintDim(t, plan.chargeAt, plan.openAt, plan.impactAt + 300);
    const cm = horizonCameraAt(plan, c, t, dir);
    cam.apply(horizonCameraFocus(plan, t, o.attacker, hole), cm.zoom, cm.x, cm.y, local ? 1 : s);
    const px = local ? 0.45 : 1;
    if (hero.el && t >= plan.chargeAt) {
      // The striker swells as its light is focused, and settles as the hole opens. Nothing more: it is not dragged.
      let sc = 1;
      if (t < plan.openAt) sc = 1 + c.heroSwell * easeInOutSine((t - plan.chargeAt) / Math.max(1, plan.openAt - plan.chargeAt));
      else sc = 1 + c.heroSwell * Math.max(0, spring(t - plan.openAt, 3, 90));
      hero.set(Math.abs(sc - 1) < 1e-4 ? null : `scale(${sc.toFixed(4)})`);
    }
    if (foe.el) {
      let css: string | null = null;
      if (t < plan.impactAt) {
        // Tidal stretch toward the hole (Tier 2+); Tier 1 only shivers. Tier 4's dark beat: held taut and trembling.
        const k = pullAmount(plan, t);
        const shiver = t >= plan.openAt ? (0.4 + 1.6 * plan.k * k) * px : 0;
        const jx = shiver * Math.sin(t * 0.23), jy = shiver * Math.sin(t * 0.31);
        css = stretchTransform(toHole, k, plan.stretch, c.pullPx * px, jx, jy);
      } else {
        // Knocked away from the hole and squashed, springing home.
        const k = spring(t - plan.impactAt, 4.5, 90);
        const knock = c.knockPx * (0.7 + 0.4 * plan.k) * k * px;
        const sq = c.squash * (0.8 + 0.4 * plan.k) * k;
        css = Math.abs(k) < 0.004 ? null
          : `translate(${(dir.x * knock).toFixed(2)}px, ${(dir.y * knock).toFixed(2)}px) scale(${(1 - sq).toFixed(4)}, ${(1 + sq * 0.6).toFixed(4)})`;
      }
      foe.set(css);
    }
  };

  const seq: Sequence<HorizonCue | FormationCue> = new Sequence<HorizonCue | FormationCue>({
    cues, speed, fire,
    paint: (t) => { nums.paint(t); paintStage(t); },
    scene, unmount,
    frames: o.frames ?? ((fn: (dt: number) => void) => pixiFx.addUpdater(fn)),
    safetyMs: o.safety !== false ? plan.endAt / speed + 2500 : null,
    onImpact: o.onImpact, onDone: o.onDone,
    teardownDom: () => { nums.remove(); cam.reset(); hero.reset(); foe.reset(); voices.unduck(); },
    stopVoices: () => voices.stopAll(),
  });

  return {
    plan,
    hole,
    scene,
    elapsed: () => seq.t,
    get impacted() { return seq.impacted; },
    get done() { return seq.done; },
    finish: () => seq.finish(),
    cancel: () => seq.cancel(),
  };
}
