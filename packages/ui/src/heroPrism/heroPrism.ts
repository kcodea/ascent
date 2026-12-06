/**
 * THE PRISM RUNNER: plays one Prism hero attack (the beats are in `heroPrismConfig.ts`) and lands the consequence on
 * its impact beat (Tiers 1-2: a beat after the last colour lands; Tier 3: as the lights lock on; Tier 4: when the
 * lance completes). Presentation only: the total it shows and the blow it lands are handed in, already decided by the
 * engine; this file only decides WHEN on screen they happen.
 *
 * It runs on the SHARED hero-attack core (`../heroAttack/`): one clock (it never pauses), the damage formation, the
 * `#stage` camera, the portraits (transform only, restored after), the voices, the dim, reduced motion, finish /
 * cancel and the safety timer. What is the Prism's own: the light (`heroPrismScene.ts`), the striker kicked back by its
 * own beam, and Tier 4's struck portrait trembling under the folding light before the lance knocks it back.
 *
 * THE CONTRACT: every colour that lands before the impact is a tick (FX and a note only). The consequence (`onImpact`:
 * the damage, Armor, Resolve) lands exactly ONCE, on the impact beat.
 *
 * Perf (docs/performance.md): DOM moves are `transform` written from the clock; nothing reads layout after the opening
 * measure; Pixi sprites are pooled (the persistent beams and crystals are taken once and moved, never rebuilt),
 * textures are painted once per session, and the updater unhooks the moment the scene drains.
 */
import type { Container } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { playSwirlTone } from '../sfx';
import { stageScale } from '../stage';
import { AttackVoices } from '../heroAttack/attackSound';
import { DamageFormation, planFormation } from '../heroAttack/damageFormation';
import { withFormation, type FormationCue } from '../heroAttack/formationConfig';
import { clamp01, easeInOutSine, hexToNum, prefersReducedMotion, spring } from '../heroAttack/easing';
import type { HeroAttackHandle, HeroAttackOptions } from '../heroAttack/options';
import { Sequence } from '../heroAttack/sequence';
import { koDipExtraMs, koTimeScale, playKoSting, scaledFrames } from '../heroAttack/knockout';
import { heroFxCanvas, PortraitMover, StageCamera } from '../heroAttack/stageCamera';
import {
  prismCameraAt, prismCameraFocus, prismCues, prismGeometry, prismPlan, getHeroPrismConfig,
  type HeroPrismConfig, type PrismCue, type PrismGeometry, type PrismPlan,
} from './heroPrismConfig';
import { HeroPrismScene, type HeroPrismTextures } from './heroPrismScene';
import { heroPrismTextures } from './heroPrismTextures';

export interface HeroPrismOptions extends HeroAttackOptions {
  cfg?: HeroPrismConfig;
  textures?: HeroPrismTextures | null;
}

export interface HeroPrismHandle extends HeroAttackHandle {
  readonly plan: PrismPlan;
  /** Where the crystals and the landings sit (empty under reduced motion). Exposed for tests and the capture rig. */
  readonly geo: PrismGeometry;
  /** The Pixi scene (null under reduced motion or with no 2D canvas). Exposed for tests and the capture rig. */
  readonly scene: HeroPrismScene | null;
}

/** The seed a fight's sparks are scattered from: the same fight (same blow, same geometry) throws the same sparks. */
export function prismSeed(total: number, distance: number, side: 'player' | 'opp' | undefined): number {
  return (Math.round(total) * 7919 + Math.round(distance) * 41 + (side === 'opp' ? 173 : 7)) >>> 0;
}

/** The notes the landing colours climb (a major scale from the root: red low, violet high). */
const STEPS = [1, 1.122, 1.26, 1.335, 1.498, 1.682];

/** Play Prism. Returns a handle; the blow lands via `onImpact` on the impact beat. */
export function playHeroPrism(o: HeroPrismOptions): HeroPrismHandle {
  const c = o.cfg ?? getHeroPrismConfig();
  const reduced = o.reduced ?? prefersReducedMotion();
  const speed = o.speed && o.speed > 0 ? Math.min(4, Math.max(0.05, o.speed)) : 1;
  const sound = o.sound !== false;
  const local = o.space === 'local';
  const sideHex = o.side === 'opp' ? c.colorFoe : c.colorPlayer;
  const dist = Math.hypot(o.defender.x - o.attacker.x, o.defender.y - o.attacker.y);
  // THE DAMAGE FORMATION plays first (shared by every style); this style's own attack starts where it ends.
  const { fcfg, fplan } = planFormation(o.formation, o.formationCfg, reduced);
  const plan = prismPlan({ total: o.total, knockout: o.knockout, knockoutVariant: o.knockoutVariant, distance: dist, reduced, leadIn: fplan.endAt }, c);
  const cues = withFormation(fplan, prismCues(plan));
  const s = o.pixiScale ?? (typeof window === 'undefined' ? 1 : stageScale());
  const doc = typeof document !== 'undefined' ? document : null;
  const radius = o.defenderRadius ?? 120 * s;
  const aRadius = o.attackerRadius ?? radius;
  // A crystal never sits above the top of the screen (or the sandbox box).
  const geo = prismGeometry(plan, o.attacker, o.defender, radius, c, (local ? 8 : 36) * s);
  const dir = geo.dir;
  // The striker is kicked back along its own white beam (away from the first crystal).
  const c0 = geo.crystals[0] ?? o.defender;
  const kl = Math.hypot(c0.x - o.attacker.x, c0.y - o.attacker.y) || 1;
  const kickDir = { x: -(c0.x - o.attacker.x) / kl, y: -(c0.y - o.attacker.y) / kl };

  // ── DOM: the numbers (shared) ──
  const host = o.host !== undefined ? o.host : (doc ? doc.body : null);
  const voices = new AttackVoices(sound);
  const nums = new DamageFormation({
    data: o.formation, plan: fplan, beats: plan, cfg: fcfg, attacker: o.attacker, attackerRadius: o.attackerRadius,
    defender: o.defender, defenderRadius: o.defenderRadius, side: o.side, sideHex, local, host, scale: s, voices, className: 'hprism',
  });

  // ── Pixi (the above-portrait slot, warmed now so it is up well before the first beam) ──
  const textures = o.textures !== undefined ? o.textures : heroPrismTextures();
  const scene = textures && !reduced
    ? new HeroPrismScene(textures, { core: hexToNum(c.colorCore), accent: hexToNum(c.colorAccent), side: hexToNum(sideHex) }, plan, geo, c, s, prismSeed(o.total, dist, o.side))
    : null;
  if (scene && !o.mount) void pixiFx.ensureAboveSlot();
  const unmount = scene ? (o.mount ?? ((ct: Container) => pixiFx.mountLayer(ct, 'above')))(scene.root) : null;

  // ── camera + the portraits ──
  const cameraEl = reduced ? null : (o.camera !== undefined ? o.camera : (doc?.getElementById('stage') ?? null));
  const cam = new StageCamera(cameraEl, scene, heroFxCanvas(o)); // the FX get the camera ONCE (stageCamera.ts)
  const hero = new PortraitMover(reduced ? null : (o.attackerEl ?? null));
  const foe = new PortraitMover(reduced ? null : (o.defenderEl ?? null));

  const cue = voices.cue.bind(voices);
  voices.warm([
    c.sfxFormClip, c.sfxChargeClip, c.sfxBeamClip, c.sfxSplitClip, c.sfxArriveClip, c.sfxSweepClip, c.sfxLanceClip,
    c.sfxImpactClip, c.sfxChimeClip, c.sfxThumpClip, c.sfxBigClip,
  ]);
  const real = (ms: number): number => ms / speed;

  const fire = (q: PrismCue | FormationCue): void => {
    if (q.kind === 'form') { nums.fire(fplan.beats[q.i]!); return; }
    switch (q.kind) {
      case 'charge':
        // The crystal forms out of the air (a glassy shimmer swelling), and a soft riser climbs to the first beam.
        cue(c.sfxFormClip, c.sfxFormGain, c.sfxFormRate, { lenMs: 1200, fadeMs: 300 });
        voices.riser(c.sfxChargeClip, c.sfxChargeGain, c.sfxChargeRate, real(plan.fireAt - plan.chargeAt));
        if (c.sfxDuck < 1) voices.duck(c.sfxDuck);
        scene?.startCharge(o.attacker.x, o.attacker.y, aRadius, plan.fireAt - plan.chargeAt);
        cam.start();
        break;
      case 'fire':
        // The white beam: a bright searing zap (the second crystal's a touch higher).
        cue(c.sfxBeamClip, c.sfxBeamGain * (q.i ? 0.8 : 1), c.sfxBeamRate + 0.08 * q.i, { lenMs: 900, fadeMs: 280 });
        scene?.fire(q.i);
        break;
      case 'split':
        // The crystal splits the light: a bright refracting chime.
        cue(c.sfxSplitClip, c.sfxSplitGain, c.sfxSplitRate + 0.1 * q.i, { lenMs: 700, fadeMs: 260 });
        scene?.split(q.i);
        break;
      case 'arrive': {
        // Each colour lands on its own note, climbing the scale red to violet: the spectrum, heard.
        const b = plan.beams[q.i]!;
        cue(c.sfxArriveClip, c.sfxArriveGain, c.sfxArriveRate * STEPS[b.hue % STEPS.length]!, { lenMs: 450, fadeMs: 200 });
        scene?.arrive(q.i);
        break;
      }
      case 'sweep':
        // Tier 3: the stage lights swing: a long shimmering sweep.
        cue(c.sfxSweepClip, c.sfxSweepGain, c.sfxSweepRate, { lenMs: real(plan.lockAt - plan.sweepAt) + 300, fadeMs: 300 });
        break;
      case 'lock':
        cue(c.sfxSplitClip, c.sfxSplitGain * 0.9, c.sfxSplitRate * 1.5, { lenMs: 500, fadeMs: 200 });
        scene?.lock();
        break;
      case 'fold':
        // Tier 4: the colours fold into the lance: a tone climbing to peak exactly on the impact.
        voices.keep(playSwirlTone('attack', { gain: c.sfxRiseGain, buildMs: real(plan.impactAt - plan.foldAt), lowHz: c.sfxRiseLowHz, highHz: c.sfxRiseHighHz }));
        scene?.fold();
        break;
      case 'impact':
        cue(c.sfxImpactClip, c.sfxImpactGain * (0.85 + 0.05 * plan.tier), c.sfxImpactRate, { tail: c.sfxTailMix, lenMs: c.sfxImpactLenMs, fadeMs: 450 });
        cue(c.sfxChimeClip, c.sfxChimeGain, c.sfxChimeRate + 0.04 * (plan.tier - 1), { lenMs: 900, fadeMs: 300 });
        cue(c.sfxThumpClip, c.sfxThumpGain, c.sfxThumpRate - 0.03 * (plan.tier - 1), { lenMs: 500, fadeMs: 180 });
        if (plan.tier >= 3) cue(c.sfxBigClip, c.sfxBigGain, c.sfxBigRate, { lenMs: 700, fadeMs: 250 });
        // The lance discharging (Tier 4 full, Tier 3 softer under the lock).
        if (plan.fold) cue(c.sfxLanceClip, c.sfxLanceGain, c.sfxLanceRate, { tail: c.sfxTailMix, lenMs: c.sfxImpactLenMs, fadeMs: 400 });
        else if (plan.sweep) cue(c.sfxLanceClip, c.sfxLanceGain * 0.45, c.sfxLanceRate * 1.15, { lenMs: 700, fadeMs: 300 });
        scene?.impact(o.defender.x, o.defender.y, dir, radius, { tier: plan.tier, k: plan.k, burst: plan.burst, flashAlpha: c.flashAlpha, sparks: plan.sparks, lance: plan.fold });
        if (plan.ko) playKoSting(voices, sound, real);
        seq.land();
        break;
      default:
        break;
    }
  };

  const paintStage = (t: number): void => {
    if (plan.reduced) return;
    nums.paintDim(t, plan.chargeAt, plan.fireAt, plan.impactAt + (plan.fold ? 420 : 200));
    const cm = prismCameraAt(plan, c, t, dir);
    cam.apply(prismCameraFocus(plan, t, o.attacker, o.defender), cm.zoom, cm.x, cm.y, local ? 1 : s);
    const px = local ? 0.45 : 1;
    if (hero.el && t >= plan.chargeAt) {
      // Swell as the light gathers; kicked back along its own beam as each white beam leaves; settle.
      let sc = 1, kx = 0, ky = 0;
      if (t < plan.fireAt) sc = 1 + c.heroSwell * easeInOutSine((t - plan.chargeAt) / Math.max(1, plan.fireAt - plan.chargeAt));
      else {
        sc = 1 + c.heroSwell * Math.max(0, spring(t - plan.fireAt, 4, 70));
        for (const cr of plan.crystals) {
          const k = c.recoilPx * px * Math.max(0, spring(t - cr.fireAt, 3.5, 55)) * (cr.fireAt <= t ? 1 : 0);
          kx += kickDir.x * k; ky += kickDir.y * k;
        }
      }
      hero.set(Math.abs(sc - 1) < 1e-4 && Math.abs(kx) < 0.05 && Math.abs(ky) < 0.05 ? null : `translate(${kx.toFixed(2)}px, ${ky.toFixed(2)}px) scale(${sc.toFixed(4)})`);
    }
    if (foe.el) {
      let css: string | null = null;
      if (plan.fold && t >= plan.foldAt && t < plan.impactAt) {
        // Tier 4: pinned in the folding light, trembling harder as the lance swells.
        const u = clamp01((t - plan.foldAt) / Math.max(1, plan.impactAt - plan.foldAt));
        const a = (0.4 + c.tremblePx * u * u) * px;
        css = `translate(${(a * Math.sin(t * 0.23)).toFixed(2)}px, ${(a * Math.sin(t * 0.31)).toFixed(2)}px) scale(${(1 - 0.04 * u * u).toFixed(4)})`;
      } else if (t >= plan.impactAt) {
        // Knocked back along the light and squashed, springing home.
        const k = spring(t - plan.impactAt, 4.5, 90);
        const knock = c.knockPx * (0.7 + 0.4 * plan.k) * k * px;
        const sq = c.squash * (0.8 + 0.4 * plan.k) * k;
        css = Math.abs(k) < 0.004 ? null
          : `translate(${(dir.x * knock).toFixed(2)}px, ${(dir.y * knock).toFixed(2)}px) scale(${(1 - sq).toFixed(4)}, ${(1 + sq * 0.6).toFixed(4)})`;
      } else if (plan.arrivals.length && t >= plan.arrivals[0]!) {
        // Each colour landing nudges the target along the light.
        let k = 0;
        for (const at of plan.arrivals) k += Math.max(0, spring(t - at, 6, 45)) * (at <= t ? 1 : 0);
        css = k < 0.004 ? null : `translate(${(dir.x * k * 3 * px).toFixed(2)}px, ${(dir.y * k * 3 * px).toFixed(2)}px)`;
      }
      foe.set(css);
    }
  };

  const seq: Sequence<PrismCue | FormationCue> = new Sequence<PrismCue | FormationCue>({
    cues, speed, fire,
    paint: (t) => { nums.paint(t); paintStage(t); },
    scene, unmount,
    // A knockout's slow-mo dip on the impact: the frame source hands the ONE clock a scaled step (never 0, never a freeze).
    frames: scaledFrames(o.frames ?? ((fn: (dt: number) => void) => pixiFx.addUpdater(fn)), () => (seq && !seq.done ? koTimeScale(plan.dip, seq.t) : 1)),
    safetyMs: o.safety !== false ? (plan.endAt + koDipExtraMs(plan.dip)) / speed + 2500 : null,
    onImpact: o.onImpact, onDone: o.onDone,
    teardownDom: () => { nums.remove(); cam.reset(); hero.reset(); foe.reset(); voices.unduck(); },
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
