/**
 * THE SOUND BARRIER RUNNER (a Rare hero attack): plays one Sound Barrier (the beats are in `heroSonicConfig.ts`) and
 * lands the consequence on its impact beat (Tier 1: the last ring; Tier 2: the thump a beat after the light).
 * Presentation only: the total it shows and the blow it lands are handed in, already decided by the engine; this file
 * only decides WHEN on screen they happen.
 *
 * It runs on the SHARED hero-attack core (`../heroAttack/`), as every style does: one clock (it never pauses), the
 * damage formation, the `#stage` camera (applied ONCE: `stageCamera.ts`), the portraits (transform only, restored after),
 * the voices, the dim, reduced motion, finish / cancel and the safety timer.
 *
 * THE RING CONTRACT: every ring that lands before the impact is a tick (FX and sound only), and Tier 2's light is FX
 * only. The consequence (`onImpact`) lands exactly ONCE, on the impact beat.
 *
 * THE SOUND carries this one: the breath is a riser that ends exactly on the release; each ring leaves on a whoomp;
 * Tier 2 cracks the boom on the cone, lets the LIGHT land in near silence, and drops the thump a beat later with the
 * blow. The air "ripples" on the DOM board are a transform-only jelly wobble of the struck portrait plus the camera's
 * shudder along the blow; the visible ripples are Pixi refraction rings on the overlay.
 *
 * Perf: DOM moves are `transform` / `opacity` written from the clock; nothing reads layout after the opening measure;
 * the Pixi sprites and band meshes are pooled (hard caps), the textures painted once per session and pre-warmed during
 * the formation, and the updater unhooks the moment the scene drains.
 */
import type { Container } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { stageScale } from '../stage';
import { AttackVoices } from '../heroAttack/attackSound';
import { DamageFormation, planFormation } from '../heroAttack/damageFormation';
import { withFormation, type FormationCue } from '../heroAttack/formationConfig';
import { easeInOutSine, hexToNum, prefersReducedMotion, spring } from '../heroAttack/easing';
import type { HeroAttackHandle, HeroAttackOptions } from '../heroAttack/options';
import { Sequence } from '../heroAttack/sequence';
import { heroFxCanvas, PortraitMover, StageCamera } from '../heroAttack/stageCamera';
import {
  getHeroSonicConfig, sonicCameraAt, sonicCameraFocus, sonicCues, sonicPlan, wobbleAt,
  type HeroSonicConfig, type SonicCue, type SonicPlan,
} from './heroSonicConfig';
import { HeroSonicScene, type HeroSonicTextures } from './heroSonicScene';
import { heroSonicTextures } from './heroSonicTextures';

export interface HeroSonicOptions extends HeroAttackOptions {
  cfg?: HeroSonicConfig;
  textures?: HeroSonicTextures | null;
}

export interface HeroSonicHandle extends HeroAttackHandle {
  readonly plan: SonicPlan;
  /** The Pixi scene (null under reduced motion or with no 2D canvas). */
  readonly scene: HeroSonicScene | null;
  /** Whether the camera is mirrored onto the Pixi root (false when the canvas already rides the camera). */
  readonly mirrorsCamera: boolean;
}

/** The seed a fight's sparks are scattered from: the same fight (same blow, same geometry) scatters the same way. */
export function sonicSeed(total: number, distance: number, side: 'player' | 'opp' | undefined): number {
  return (Math.round(total) * 6151 + Math.round(distance) * 37 + (side === 'opp' ? 211 : 17)) >>> 0;
}

/** Play the Sound Barrier. Returns a handle; the blow lands via `onImpact` on the impact beat. */
export function playHeroSonic(o: HeroSonicOptions): HeroSonicHandle {
  const c = o.cfg ?? getHeroSonicConfig();
  const reduced = o.reduced ?? prefersReducedMotion();
  const speed = o.speed && o.speed > 0 ? Math.min(4, Math.max(0.05, o.speed)) : 1;
  const sound = o.sound !== false;
  const local = o.space === 'local';
  const sideHex = o.side === 'opp' ? c.colorFoe : c.colorPlayer;
  const dist = Math.hypot(o.defender.x - o.attacker.x, o.defender.y - o.attacker.y);
  const { fcfg, fplan } = planFormation(o.formation, o.formationCfg, reduced);
  const plan = sonicPlan({ total: o.total, knockout: o.knockout, distance: dist, reduced, leadIn: fplan.endAt }, c);
  const cues = withFormation(fplan, sonicCues(plan));
  const s = o.pixiScale ?? (typeof window === 'undefined' ? 1 : stageScale());
  const doc = typeof document !== 'undefined' ? document : null;
  const radius = o.defenderRadius ?? 120 * s;
  const aRadius = o.attackerRadius ?? radius;
  const host = o.host !== undefined ? o.host : (doc ? doc.body : null);
  const voices = new AttackVoices(sound);
  const nums = new DamageFormation({
    data: o.formation, plan: fplan, beats: plan, cfg: fcfg, attacker: o.attacker, attackerRadius: o.attackerRadius,
    defender: o.defender, defenderRadius: o.defenderRadius, side: o.side, sideHex, local, host, scale: s, voices, className: 'hsonic',
  });
  const big = plan.level === 'big';
  // The blow travels straight from the striker to the struck hero: the shudder, the wobble and the spray follow it.
  const toFoe = dist > 1e-6 ? { x: (o.defender.x - o.attacker.x) / dist, y: (o.defender.y - o.attacker.y) / dist } : { x: 1, y: 0 };
  const head = Math.atan2(toFoe.y, toFoe.x);

  const textures = o.textures !== undefined ? o.textures : heroSonicTextures();
  const scene = textures && !reduced
    ? new HeroSonicScene(textures, {
      wave: hexToNum(c.colorWave), core: hexToNum(c.colorCore), shade: hexToNum(c.colorShade), vapour: hexToNum(c.colorVapour), side: hexToNum(sideHex),
    }, {
      echoes: c.echoes, shade: c.shade, motes: c.breathMotes, rippleMs: c.rippleMs, rippleReach: c.rippleReach, flash: c.flashAlpha,
    }, s, sonicSeed(o.total, dist, o.side))
    : null;
  if (scene && !o.mount) void pixiFx.ensureAboveSlot();
  const unmount = scene ? (o.mount ?? ((ct: Container) => pixiFx.mountLayer(ct, 'above')))(scene.root) : null;

  const cameraEl = reduced ? null : (o.camera !== undefined ? o.camera : (doc?.getElementById('stage') ?? null));
  const cam = new StageCamera(cameraEl, scene, heroFxCanvas(o)); // the FX get the camera ONCE (stageCamera.ts)
  const hero = new PortraitMover(reduced ? null : (o.attackerEl ?? null));
  const foe = new PortraitMover(reduced ? null : (o.defenderEl ?? null));

  const cue = voices.cue.bind(voices);
  voices.warm([c.sfxBreathClip, c.sfxWhoompClip, c.sfxBoomClip, c.sfxThumpClip, c.sfxSmackClip]);
  const real = (ms: number): number => ms / speed;
  const first = plan.launches[0] ?? plan.impactAt;
  // Every moment a ring of air reaches the face (the ticks, Tier 2's light, the impact): each sets the portrait wobbling.
  const shocks = big ? [plan.lightAt ?? plan.impactAt, plan.impactAt] : [...plan.hits, plan.impactAt];

  const fire = (q: SonicCue | FormationCue): void => {
    if (q.kind === 'form') { nums.fire(fplan.beats[q.i]!); return; }
    const t = seq.t;
    switch (q.kind) {
      case 'charge':
        // THE BREATH: a riser whose last instant is the release (the first ring, or Tier 2's cone).
        voices.riser(c.sfxBreathClip, c.sfxBreathGain * (big ? 1 : 0.7), c.sfxBreathRate * (big ? 0.94 : 1.08), real((plan.coneAt ?? first) - plan.chargeAt));
        if (c.sfxDuck < 1) voices.duck(c.sfxDuck);
        scene?.startBreath(o.attacker, aRadius, (plan.coneAt ?? first) - plan.chargeAt, big ? 1 : 0);
        cam.start();
        break;
      case 'cone':
        // THE SONIC BOOM: the crack goes off AT the hero, with the vapour cone; the far side hears it later (the thump).
        cue(c.sfxBoomClip, c.sfxBoomGain, c.sfxBoomRate, { lenMs: 750, fadeMs: 300, tail: 0.15 });
        scene?.burstCone(o.attacker, o.defender, aRadius, { durMs: c.coneMs, reach: c.coneReach, spread: c.coneSpread, streaks: c.coneStreaks });
        break;
      case 'launch':
        // Each ring leaves on a whoomp of displaced air (the second a touch higher, so the pair reads as two).
        cue(c.sfxWhoompClip, c.sfxWhoompGain * (big ? 0.8 : 0.85), c.sfxWhoompRate * (big ? 0.82 : 1 + 0.1 * q.i), { lenMs: 600, fadeMs: 220 });
        scene?.launch(o.attacker, o.defender, { ar: aRadius, radius, flightMs: plan.flightMs, span: plan.span, thick: plan.thick, big, age0: t - q.at });
        break;
      case 'hit':
        // A ring lands before the last: a lighter, higher whoomp; the air ripples. FX only, the blow waits.
        cue(c.sfxWhoompClip, c.sfxWhoompGain * 0.6, c.sfxWhoompRate * 1.3, { lenMs: 420, fadeMs: 180 });
        scene?.hit(o.defender, radius, head, { strength: 0.8, ripples: Math.max(1, plan.ripples - 1) });
        break;
      case 'light':
        // THE LIGHT lands first. No sound of its own: the silence before the thump IS the effect.
        scene?.light(o.defender, radius);
        break;
      case 'impact':
        if (big) {
          // THE THUMP, a beat after the light: the deep pressure hit, a low whoomp under it, a soft smack on the face.
          cue(c.sfxThumpClip, c.sfxThumpGain, c.sfxThumpRate, { lenMs: 820, fadeMs: 350, tail: 0.12 });
          cue(c.sfxWhoompClip, c.sfxWhoompGain, c.sfxWhoompRate * 0.7, { lenMs: 600, fadeMs: 260 });
          cue(c.sfxSmackClip, c.sfxSmackGain, c.sfxSmackRate * 0.9, { lenMs: 400, fadeMs: 150 });
        } else {
          // The second ring: a full whoomp, a lighter thump and the smack.
          cue(c.sfxWhoompClip, c.sfxWhoompGain, c.sfxWhoompRate * 1.12, { lenMs: 560, fadeMs: 220 });
          cue(c.sfxThumpClip, c.sfxThumpGain * 0.55, c.sfxThumpRate * 1.35, { lenMs: 500, fadeMs: 220 });
          cue(c.sfxSmackClip, c.sfxSmackGain, c.sfxSmackRate, { lenMs: 400, fadeMs: 150 });
        }
        scene?.impact(o.defender, radius, head, { big, ripples: plan.ripples });
        seq.land();
        break;
      default:
        break;
    }
  };

  const paintStage = (t: number): void => {
    if (plan.reduced) return;
    nums.paintDim(t, plan.chargeAt, first, plan.impactAt + 240);
    const cm = sonicCameraAt(plan, c, t, toFoe);
    const unit = local ? 1 : s;
    cam.apply(sonicCameraFocus(plan, t, o.attacker, o.defender), cm.zoom, cm.x, cm.y, unit);
    const px = local ? 0.45 : 1;
    if (hero.el && t >= plan.chargeAt) {
      // The breath swells the chest (the portrait); the release kicks it back off the blow and it settles.
      const rel = plan.coneAt ?? first;
      let sc = 1, bx = 0, by = 0;
      if (t < rel) sc = 1 + plan.swell * easeInOutSine((t - plan.chargeAt) / Math.max(1, rel - plan.chargeAt));
      else {
        sc = 1 + plan.swell * Math.max(0, spring(t - rel, 3, 70));
        let back = 0;
        for (const at of plan.launches) back += at <= t ? Math.max(0, spring(t - at, 3.5, 70)) : 0;
        if (plan.coneAt !== null) back += 0.8 * Math.max(0, spring(t - plan.coneAt, 3, 90));
        bx = -toFoe.x * c.recoilPx * px * back; by = -toFoe.y * c.recoilPx * px * back;
      }
      hero.set(Math.abs(sc - 1) < 1e-4 && Math.abs(bx) + Math.abs(by) < 0.05 ? null : `translate(${bx.toFixed(2)}px, ${by.toFixed(2)}px) scale(${sc.toFixed(4)})`);
    }
    // The struck portrait: knocked along the blow on the impact, and a JELLY WOBBLE (skew + squash) after every ring of air.
    let fx = 0, fy = 0, skew = 0, sq = 0;
    for (let i = 0; i < shocks.length; i++) {
      const at = shocks[i]!;
      if (t < at) continue;
      const last = i === shocks.length - 1;
      const w = wobbleAt(t - at, plan.wobble * (last ? 1 : 0.6), c.wobbleHz, c.wobbleMs * (last ? 1 : 0.7));
      skew += w.skew; sq += w.squash;
      const k = Math.max(0, spring(t - at, last ? 4.5 : 6, last ? 85 : 45));
      const knock = (last ? c.knockPx * (big ? 1.25 : 0.9) : 5) * k * px;
      fx += toFoe.x * knock; fy += toFoe.y * knock;
      if (last) sq += c.squash * (big ? 1.2 : 0.9) * spring(t - at, 4.5, 80);
    }
    const still = Math.abs(fx) + Math.abs(fy) < 0.05 && Math.abs(skew) < 1e-4 && Math.abs(sq) < 1e-4;
    foe.set(still ? null
      : `translate(${fx.toFixed(2)}px, ${fy.toFixed(2)}px) skewX(${(skew * 57.2958).toFixed(3)}deg) scale(${(1 - sq).toFixed(4)}, ${(1 + sq * 0.7).toFixed(4)})`);
    scene?.setFoeOffset(fx * unit, fy * unit);
  };

  const seq: Sequence<SonicCue | FormationCue> = new Sequence<SonicCue | FormationCue>({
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
