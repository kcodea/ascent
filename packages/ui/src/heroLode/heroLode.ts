/**
 * THE LODESTONE RUNNER (an Epic hero attack): plays one Lodestone (the beats are in `heroLodeConfig.ts`, the field in
 * `heroLodeField.ts`, the look in `heroLodeScene.ts`) and lands the consequence on its impact beat. Presentation only:
 * the total it shows and the blow it lands are handed in, already decided by the engine; this file only decides WHEN on
 * screen they happen.
 *
 * It runs on the SHARED hero-attack core (`../heroAttack/`), as every style does: one clock (it never pauses), the
 * damage formation, the `#stage` camera (applied ONCE: `stageCamera.ts`), the portraits (transform only, restored
 * after), the voices, the dim, reduced motion, finish / cancel and the safety timer.
 *
 * THE PULSE CONTRACT: the pulses, the stream, the flip and the pour are FX and sound only. The consequence (`onImpact`)
 * lands exactly ONCE, on the impact beat (the pulses' and the flow's arrival).
 *
 * The field is built from the real portrait positions once, while the damage formation plays, so it is the true field
 * between the two heroes whichever way the blow goes and on any screen.
 *
 * Perf: DOM moves are `transform` / `opacity` written from the clock; nothing reads layout after the opening measure
 * (the viewport size, read once); the filings are one batched draw; sprites and strips are pooled with hard caps, the
 * textures painted once per session, and the updater unhooks the moment the scene drains.
 */
import type { Container } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { stageScale } from '../stage';
import { AttackVoices } from '../heroAttack/attackSound';
import { DamageFormation, planFormation } from '../heroAttack/damageFormation';
import { withFormation, type FormationCue } from '../heroAttack/formationConfig';
import { clamp01, easeInOutSine, hexToNum, prefersReducedMotion, spring } from '../heroAttack/easing';
import type { HeroAttackHandle, HeroAttackOptions } from '../heroAttack/options';
import { Sequence } from '../heroAttack/sequence';
import { heroFxCanvas, PortraitMover, StageCamera } from '../heroAttack/stageCamera';
import {
  flowAt, getHeroLodeConfig, lodeCameraAt, lodeCameraFocus, lodeCues, lodePlan,
  type HeroLodeConfig, type LodeCue, type LodePlan,
} from './heroLodeConfig';
import { fieldBox, fieldGeo } from './heroLodeField';
import { HeroLodeScene, type HeroLodeTextures } from './heroLodeScene';
import { heroLodeTextures } from './heroLodeTextures';

export interface HeroLodeOptions extends HeroAttackOptions {
  cfg?: HeroLodeConfig;
  textures?: HeroLodeTextures | null;
  /** The board the filings cover (screen or host px). Default: the viewport, or the host box in a local sandbox. */
  view?: { w: number; h: number } | null;
}

export interface HeroLodeHandle extends HeroAttackHandle {
  readonly plan: LodePlan;
  /** The Pixi scene (null under reduced motion or with no 2D canvas). */
  readonly scene: HeroLodeScene | null;
  /** Whether the camera is mirrored onto the Pixi root (false when the canvas already rides the camera). */
  readonly mirrorsCamera: boolean;
}

/** The seed a fight's filings are scattered from: the same fight (same blow, same geometry) scatters the same way. */
export function lodeSeed(total: number, distance: number, side: 'player' | 'opp' | undefined): number {
  return (Math.round(total) * 6151 + Math.round(distance) * 37 + (side === 'opp' ? 211 : 23)) >>> 0;
}

/** The board's size, read ONCE at the start (never per frame). */
function boardView(o: HeroLodeOptions, local: boolean): { w: number; h: number } | null {
  if (o.view !== undefined) return o.view;
  try {
    if (local) {
      const el = o.host ?? o.camera ?? null;
      return el && el.clientWidth > 0 ? { w: el.clientWidth, h: el.clientHeight } : null;
    }
    return typeof window !== 'undefined' ? { w: window.innerWidth, h: window.innerHeight } : null;
  } catch { return null; }
}

/** Play the Lodestone. Returns a handle; the blow lands via `onImpact` on the impact beat. */
export function playHeroLode(o: HeroLodeOptions): HeroLodeHandle {
  const c = o.cfg ?? getHeroLodeConfig();
  const reduced = o.reduced ?? prefersReducedMotion();
  const speed = o.speed && o.speed > 0 ? Math.min(4, Math.max(0.05, o.speed)) : 1;
  const sound = o.sound !== false;
  const local = o.space === 'local';
  const sideHex = o.side === 'opp' ? c.colorFoe : c.colorPlayer;
  const dist = Math.hypot(o.defender.x - o.attacker.x, o.defender.y - o.attacker.y);
  const { fcfg, fplan } = planFormation(o.formation, o.formationCfg, reduced);
  const plan = lodePlan({ total: o.total, knockout: o.knockout, distance: dist, reduced, leadIn: fplan.endAt }, c);
  const cues = withFormation(fplan, lodeCues(plan));
  const s = o.pixiScale ?? (typeof window === 'undefined' ? 1 : stageScale());
  const doc = typeof document !== 'undefined' ? document : null;
  const radius = o.defenderRadius ?? 120 * s;
  const aRadius = o.attackerRadius ?? radius;
  const host = o.host !== undefined ? o.host : (doc ? doc.body : null);
  const voices = new AttackVoices(sound);
  const nums = new DamageFormation({
    data: o.formation, plan: fplan, beats: plan, cfg: fcfg, attacker: o.attacker, attackerRadius: o.attackerRadius,
    defender: o.defender, defenderRadius: o.defenderRadius, side: o.side, sideHex, local, host, scale: s, voices, className: 'hlode',
  });
  const big = plan.tier === 4;
  // The blow travels from the striker to the struck hero: the shake, the knockback and the lean follow it.
  const toFoe = dist > 1e-6 ? { x: (o.defender.x - o.attacker.x) / dist, y: (o.defender.y - o.attacker.y) / dist } : { x: 1, y: 0 };

  const textures = o.textures !== undefined ? o.textures : heroLodeTextures();
  const scene = textures && !reduced
    ? new HeroLodeScene(textures, {
      filing: hexToNum(c.colorFiling), pulse: hexToNum(c.colorPulse), north: hexToNum(c.colorNorth), south: hexToNum(c.colorSouth), shade: hexToNum(c.colorShade),
    }, {
      filingLen: c.filingLen, filingWidth: c.filingWidth, bandFeather: c.bandFeather, pulseTail: c.pulseTail, pulseWidth: c.pulseWidth,
      riverTail: c.riverTail, riverWidth: c.riverWidth, streamSpread: c.streamSpread, liftReach: c.liftReach, swingMs: c.swingMs,
      flipSpread: c.flipSpread, flipSwing: c.flipSwing, fadeMs: c.fadeMs, flash: c.flashAlpha, shockReach: c.shockReach, poleMs: c.poleMs, shade: c.filingShade, chains: c.chains, chainGap: (c.chainGap * Math.PI) / 180,
    }, s, lodeSeed(o.total, dist, o.side), c.maxFilings)
    : null;
  if (scene) {
    // THE FIELD, built once from the real portraits (both directions, any screen), while the formation still plays.
    const geo = fieldGeo(o.attacker, o.defender, aRadius, radius);
    scene.start(geo, fieldBox(o.attacker, o.defender, radius, boardView(o, local)), {
      tier: plan.tier, chargeAt: plan.chargeAt, alignAt: plan.alignAt, alignMs: plan.alignMs, band: plan.band, pulses: plan.pulses,
      streamAt: plan.streamAt, trembleAt: plan.trembleAt, flipAt: plan.flipAt, pourAt: plan.pourAt, rivers: plan.rivers, glow: plan.glow,
      impactAt: plan.impactAt,
    }, c.density);
  }
  if (scene && !o.mount) void pixiFx.ensureAboveSlot();
  const unmount = scene ? (o.mount ?? ((ct: Container) => pixiFx.mountLayer(ct, 'above')))(scene.root) : null;

  const cameraEl = reduced ? null : (o.camera !== undefined ? o.camera : (doc?.getElementById('stage') ?? null));
  const cam = new StageCamera(cameraEl, scene, heroFxCanvas(o)); // the FX get the camera ONCE (stageCamera.ts)
  const hero = new PortraitMover(reduced ? null : (o.attackerEl ?? null));
  const foe = new PortraitMover(reduced ? null : (o.defenderEl ?? null));

  const cue = voices.cue.bind(voices);
  voices.warm([c.sfxHumClip, c.sfxSweepClip, c.sfxFlipClip, c.sfxClangClip, c.sfxHitClip]);
  const real = (ms: number): number => ms / speed;
  const flow = flowAt(plan);

  const fire = (q: LodeCue | FormationCue): void => {
    if (q.kind === 'form') { nums.fire(fplan.beats[q.i]!); return; }
    switch (q.kind) {
      case 'charge':
        // The poles light: a magnetic hum that swells until the impact (Tier 4 lets the flip ride on top of it).
        voices.riser(c.sfxHumClip, c.sfxHumGain * (0.75 + 0.1 * plan.tier), c.sfxHumRate * (1.06 - 0.03 * plan.tier), real((plan.flipAt ?? plan.impactAt) - plan.chargeAt));
        if (c.sfxDuck < 1) voices.duck(c.sfxDuck);
        cam.start();
        break;
      case 'align':
        // The filings swing into line: a dry metallic hiss across the board (fuller when the whole board moves).
        cue(c.sfxSweepClip, c.sfxSweepGain * (plan.band > 0 ? 0.6 : 0.9), c.sfxSweepRate * (plan.band > 0 ? 1.1 : 1), { lenMs: 900, fadeMs: 320 });
        break;
      case 'pulse':
        cue(c.sfxHitClip, c.sfxHitGain * 0.45, c.sfxHitRate * (1.5 + 0.1 * q.i), { lenMs: 260, fadeMs: 140 });
        scene?.launchPop(q.i);
        break;
      case 'stream':
        // Tier 3: the filings lift off the board: the hiss again, higher and quicker.
        cue(c.sfxSweepClip, c.sfxSweepGain * 0.85, c.sfxSweepRate * 1.2, { lenMs: 700, fadeMs: 260 });
        break;
      case 'tremble':
        cue(c.sfxSweepClip, c.sfxSweepGain * 0.5, c.sfxSweepRate * 0.8, { lenMs: 500, fadeMs: 260 });
        break;
      case 'flip':
        // THE POLARITY FLIPS: a reversing electric whoosh as the wave of filings swings round.
        cue(c.sfxFlipClip, c.sfxFlipGain, c.sfxFlipRate, { lenMs: 900, fadeMs: 320, tail: 0.12 });
        scene?.flip();
        break;
      case 'pour':
        // The whole board pours: the hiss, low and long, under a second hum riser that lands on the impact.
        cue(c.sfxSweepClip, c.sfxSweepGain * 1.1, c.sfxSweepRate * 0.9, { lenMs: 900, fadeMs: 300 });
        voices.riser(c.sfxHumClip, c.sfxHumGain * 0.8, c.sfxHumRate * 1.2, real(plan.impactAt - plan.pourAt!));
        scene?.pour();
        break;
      case 'impact':
        // THE CLANG of the poles meeting: a resonant metallic hit (heavier and lower per tier) with a soft punch under it.
        cue(c.sfxClangClip, c.sfxClangGain * (0.8 + 0.07 * plan.tier), c.sfxClangRate * (1.12 - 0.06 * plan.tier), { lenMs: 900 + 100 * plan.tier, fadeMs: 400, tail: 0.1 + 0.04 * plan.tier });
        cue(c.sfxHitClip, c.sfxHitGain * (0.8 + 0.1 * plan.tier), c.sfxHitRate * (1.05 - 0.05 * plan.tier), { lenMs: 500, fadeMs: 200 });
        scene?.impact({ tier: plan.tier, needles: plan.needles, needleLen: plan.needleLen });
        seq.land();
        break;
      default:
        break;
    }
  };

  const paintStage = (t: number): void => {
    if (plan.reduced) return;
    nums.paintDim(t, plan.chargeAt, plan.alignAt + 200, plan.impactAt + 300);
    const cm = lodeCameraAt(plan, c, t, toFoe);
    const unit = local ? 1 : s;
    cam.apply(lodeCameraFocus(plan, t, o.attacker, o.defender), cm.zoom, cm.x, cm.y, unit);
    const px = local ? 0.45 : 1;
    if (hero.el && t >= plan.chargeAt) {
      // The striker becomes a pole: it swells as its field builds, kicks once on each pulse, and (Tier 4) jolts on the flip.
      let sc = 1;
      if (t < plan.impactAt) sc = 1 + c.swellPx * easeInOutSine((t - plan.chargeAt) / Math.max(1, (flow ?? plan.impactAt) - plan.chargeAt));
      else sc = 1 + c.swellPx * Math.max(0, spring(t - plan.impactAt, 3, 80));
      if (plan.flipAt !== null) sc += 0.05 * Math.max(0, spring(t - plan.flipAt, 3.5, 70));
      let back = 0;
      for (const at of plan.pulses) back += at <= t ? Math.max(0, spring(t - at, 4, 50)) : 0;
      const bx = -toFoe.x * 4 * px * back, by = -toFoe.y * 4 * px * back;
      hero.set(Math.abs(sc - 1) < 1e-4 && Math.abs(bx) + Math.abs(by) < 0.05 ? null : `translate(${bx.toFixed(2)}px, ${by.toFixed(2)}px) scale(${sc.toFixed(4)})`);
    }
    // The struck hero: pulled toward the striker while the flow runs (it trembles in the field), knocked back on the hit.
    let fx = 0, fy = 0, sq = 0, sc = 1;
    if (flow !== null && t >= flow && t < plan.impactAt) {
      const u = clamp01((t - flow) / Math.max(1, plan.impactAt - flow));
      const lean = -c.leanPx * px * u * u;
      const tr = (big ? 2.2 : 1.2) * px * u;
      fx += toFoe.x * lean + tr * Math.sin(t * 0.23); fy += toFoe.y * lean + tr * Math.sin(t * 0.29 + 1);
    }
    if (plan.flipAt !== null) sc += 0.05 * Math.max(0, spring(t - (plan.flipAt + c.flipSpread), 3.5, 70));
    if (t >= plan.impactAt) {
      const k = spring(t - plan.impactAt, 4.5, 90);
      const knock = c.knockPx * (0.8 + 0.3 * plan.k) * k * px;
      fx += toFoe.x * knock; fy += toFoe.y * knock;
      sq = c.squash * (0.8 + 0.4 * plan.k) * k;
    }
    const still = Math.abs(fx) + Math.abs(fy) < 0.05 && Math.abs(sq) < 1e-4 && Math.abs(sc - 1) < 1e-4;
    foe.set(still ? null : `translate(${fx.toFixed(2)}px, ${fy.toFixed(2)}px) scale(${(sc * (1 - sq)).toFixed(4)}, ${(sc * (1 + sq * 0.6)).toFixed(4)})`);
    scene?.setFoeOffset(fx * unit, fy * unit);
  };

  const seq: Sequence<LodeCue | FormationCue> = new Sequence<LodeCue | FormationCue>({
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
    scene,
    get mirrorsCamera() { return cam.mirrorsCamera; },
    elapsed: () => seq.t,
    get impacted() { return seq.impacted; },
    get done() { return seq.done; },
    finish: () => seq.finish(),
    cancel: () => seq.cancel(),
  };
}
