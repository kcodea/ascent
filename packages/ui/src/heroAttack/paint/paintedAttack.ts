/**
 * THE PAINTED ATTACK RUNNER (2026-12-30): plays one attack of the painted family (Banana Cannon, Grave Call, Venom Volley, Top
 * Rope) and lands the consequence on its blow. An attack is DATA plus one `draw(list, t)` that is a pure function of time, ported
 * from the concept page the owner picked from; this file does everything else, once, on the shared hero-attack core
 * (`../sequence.ts`, `../damageFormation.ts`, `../stageCamera.ts`, `../attackSound.ts`).
 *
 * THE CONTRACT: the consequence (`onImpact`) lands exactly ONCE, on the blow. Every earlier hit is a tick. The clock never
 * pauses (no hit-stop). Reduced motion: the numbers fade, the blow lands, nothing moves and nothing is drawn.
 *
 * BOTH PORTRAITS ARE THE REAL ONES. `draw` says where each goes; the runner writes one matrix on it (about the middle of its round
 * picture, measured once), and the painter cuts a hole in the light where it should be seen through. Every way out (the end,
 * `finish()`, `cancel()`, the safety timer) puts both portraits, the layer order, the sockets and the camera back exactly.
 *
 * Perf: one list written per frame into reused arrays, one Pixi object, no layout read after the start.
 */
import { Container, RenderContainer, type Renderer } from 'pixi.js';
import { pixiFx } from '../../pixiFx';
import { stageScale } from '../../stage';
import { restingRect } from '../../heroBlast/portraits';
import { AttackVoices } from '../attackSound';
import type { ConfigStore } from '../configStore';
import { DamageFormation, planFormation } from '../damageFormation';
import { prefersReducedMotion, type Pt } from '../easing';
import { withFormation, type FormationCue } from '../formationConfig';
import type { HeroAttackHandle, HeroAttackOptions } from '../options';
import { Sequence, type SequenceCue } from '../sequence';
import { SocketShade } from '../socketShade';
import { heroFxCanvas, PortraitMover, StageCamera } from '../stageCamera';
import { takeFace, warmPictures } from './paintArt';
import { actTime, paintPlan, seqTime, tierBase, type PaintConfig, type PaintPlan, type PaintTiming } from './paintConfig';
import { PaintList, squashed, type PictureId, type PortraitPose } from './paintList';
import { io, lerp, type Vec } from './paintMath';
import { worldOf, type TierBase, type World } from './paintPieces';
import { paint } from './paintRenderer';

/** One sound: when (the attack's clock), the clip, how loud, its pitch, how many seconds of it, and the first tier it plays at. */
export type PaintSound = readonly [at: number, clip: string, gain: number, rate?: number, seconds?: number, fromTier?: number];

export interface PaintedAttackDef<T extends PaintTiming = PaintTiming> {
  /** The style id (also the layer's class). */
  style: string;
  /** Tier 1 to 4, on the attack's own clock. */
  tiers: readonly [T, T, T, T];
  /** How long it runs on after the blow, on the attack's own clock. */
  after: number;
  pictures: readonly PictureId[];
  sounds: (q: T & TierBase) => PaintSound[];
  draw: (e: PaintList, t: number, d: World, q: T & TierBase) => void;
  /** Where the blow lands, when it is not the struck hero's seat. */
  blowAt?: (d: World, q: T & TierBase) => Vec;
  /** The struck hero is thrown across the table, so their portrait is raised over the board's rails too. */
  throws?: boolean;
}

/** Louder as the hit gets bigger. */
const TIER_GAIN = [0.7, 0.82, 0.92, 1] as const;
/** How much of the push in each tier takes. */
const TIER_PUSH = [0.25, 0.5, 0.8, 1] as const;

export interface PaintedAttackOptions extends HeroAttackOptions {
  cfg?: PaintConfig;
  /** `null` draws nothing (tests); leave it out otherwise. */
  textures?: unknown;
}

export interface PaintedAttackHandle extends HeroAttackHandle {
  readonly plan: PaintPlan;
  readonly scene: PaintScene | null;
  readonly mirrorsCamera: boolean;
  /** This frame's draws and portrait poses. */
  readonly list: PaintList;
}

/** The one Pixi object: it hands the frame's list to the painter. */
export class PaintScene {
  readonly root = new Container();
  private readonly canvas: RenderContainer;
  private gone = false;

  constructor(label: string, list: PaintList, unit: number) {
    this.root.eventMode = 'none';
    this.root.label = label;
    this.canvas = new RenderContainer((r: Renderer) => { if (!this.gone) paint(r, list, unit, this.canvas.worldTransform); });
    this.canvas.label = `${label}-paint`;
    this.root.addChild(this.canvas);
  }

  setCamera(ax: number, ay: number, z: number): void { if (this.gone) return; this.root.position.set(ax, ay); this.root.scale.set(z); }
  /** Nothing outlives the clock: every shape is a function of time, over by the end. */
  update(): boolean { return false; }
  destroy(): void { if (this.gone) return; this.gone = true; this.root.removeChildren(); this.canvas.destroy(); this.root.destroy(); }
}

/** A portrait's own px per screen px, and its round picture's centre relative to its box's centre (screen px). */
function measure(el: HTMLElement | null | undefined, at: Pt, local: boolean): { inv: number; off: Pt } {
  const flat = { inv: 1, off: { x: 0, y: 0 } };
  if (!el || local) return flat;
  try {
    const b = restingRect(el, el.closest('.combatopp') ?? el);
    if (!(b.width > 0) || !(el.offsetWidth > 0)) return flat;
    return { inv: el.offsetWidth / b.width, off: { x: at.x - (b.left + b.width / 2), y: at.y - (b.top + b.height / 2) } };
  } catch { return flat; }
}

/** A pose as one CSS matrix about the round picture's middle. `to` is where that middle goes, relative to its seat (screen px). */
export function poseMatrix(p: Pick<PortraitPose, 's' | 'rot' | 'sq' | 'sa'>, to: Pt, m: { inv: number; off: Pt }, zoom = 1): string | null {
  const s = p.s * zoom, c = Math.cos(p.rot) * s, n = Math.sin(p.rot) * s;
  const [a, b, cc, dd] = squashed([c, n, -n, c], p.sq, p.sa);
  const still = Math.abs(to.x) < 0.05 && Math.abs(to.y) < 0.05 && Math.abs(a - 1) < 1e-4 && Math.abs(dd - 1) < 1e-4 && Math.abs(b) < 1e-4 && Math.abs(cc) < 1e-4;
  if (still) return null;
  const { off, inv } = m, tx = to.x + off.x - (a * off.x + cc * off.y), ty = to.y + off.y - (b * off.x + dd * off.y);
  return `matrix(${a.toFixed(4)}, ${b.toFixed(4)}, ${cc.toFixed(4)}, ${dd.toFixed(4)}, ${(tx * inv).toFixed(2)}, ${(ty * inv).toFixed(2)})`;
}

/** Overlay px per concept-page px (1600 across a 1920 px stage). */
const PAGE_UNIT = 1.2;
/** The portrait rings, on the page: yours, and the foe's (a little smaller). A sandbox box's portraits have no ring. */
const RING = { player: 122, opp: 111.5 } as const;

export function playPaintedAttack<T extends PaintTiming>(def: PaintedAttackDef<T>, store: ConfigStore<PaintConfig>, o: PaintedAttackOptions): PaintedAttackHandle {
  const c = o.cfg ?? store.get();
  const reduced = o.reduced ?? prefersReducedMotion();
  const speed = o.speed && o.speed > 0 ? Math.min(4, Math.max(0.05, o.speed)) : 1;
  const local = o.space === 'local';
  const doc = typeof document !== 'undefined' ? document : null;
  const s = o.pixiScale ?? (typeof window === 'undefined' ? 1 : stageScale());
  const sideHex = o.side === 'opp' ? c.colorFoe : c.colorPlayer;
  const dR = o.defenderRadius ?? 130 * s, aR = o.attackerRadius ?? dR;
  const vw = local ? (o.host?.clientWidth || 300) : (typeof window !== 'undefined' ? window.innerWidth : 1920);
  const vh = local ? (o.host?.clientHeight || 176) : (typeof window !== 'undefined' ? window.innerHeight : 1080);

  const { fcfg, fplan } = planFormation(o.formation, o.formationCfg, reduced);
  const plan = paintPlan({ total: o.total, knockout: o.knockout, reduced, leadIn: fplan.endAt }, def.tiers, def.after, c);
  const q: T & TierBase = { ...def.tiers[plan.tier - 1]!, ...tierBase(plan.tier) };

  // ── the world: page units, so every size is the one that was approved ──
  const strikerSide: 'player' | 'opp' = o.side === 'opp' ? 'opp' : 'player', struckSide: 'player' | 'opp' = strikerSide === 'player' ? 'opp' : 'player';
  const unit = local ? aR / 112 : s * PAGE_UNIT;
  const seat = (p: Pt, r: number, who: 'player' | 'opp'): World['A'] => ({ x: p.x / unit, y: p.y / unit, r: local ? r / unit : RING[who], art: r / unit });
  const world = worldOf(seat(o.attacker, aR, strikerSide), seat(o.defender, dR, struckSide), vw / unit, vh / unit);
  const list = new PaintList();
  const px = (v: Vec): Pt => ({ x: v.x * unit, y: v.y * unit });

  const host = o.host !== undefined ? o.host : (doc ? doc.body : null);
  const voices = new AttackVoices(o.sound !== false);
  const blow = def.blowAt && !reduced ? px(def.blowAt(world, q)) : undefined;
  const nums = new DamageFormation({
    data: o.formation, plan: fplan, beats: plan, cfg: fcfg, attacker: o.attacker, attackerRadius: o.attackerRadius,
    defender: o.defender, defenderRadius: o.defenderRadius, side: o.side, sideHex, local, host, scale: s, voices, className: `h${def.style}`, hitAt: blow,
  });

  const scene = o.textures !== null && !reduced ? new PaintScene(`hero-${def.style}`, list, unit) : null;
  if (scene) {
    warmPictures(['disc', 'shade', ...def.pictures]);
    takeFace('me', o.attackerEl); takeFace('foe', o.defenderEl);
    if (!o.mount) void pixiFx.ensureAboveSlot();
  }
  const unmount = scene ? (o.mount ?? ((ct: Container) => pixiFx.mountLayer(ct, 'above')))(scene.root) : null;

  const cameraEl = reduced ? null : (o.camera !== undefined ? o.camera : (doc?.getElementById('stage') ?? null));
  const cam = new StageCamera(cameraEl, scene, heroFxCanvas(o));
  const me = new PortraitMover(reduced ? null : (o.attackerEl ?? null)), foe = new PortraitMover(reduced ? null : (o.defenderEl ?? null));
  const mine = measure(me.el, o.attacker, local), theirs = measure(foe.el, o.defender, local);
  const meInCam = !!(cameraEl && me.el && cameraEl.contains(me.el)), foeInCam = !!(cameraEl && foe.el && cameraEl.contains(foe.el));
  const zClasses = [`duel-attacker-${strikerSide}`, ...(def.throws ? [`duel-thrown-${struckSide}`] : [])];
  const lifts = !reduced && !local && !!me.el && !!doc;
  let lifted = false;
  const shade = new SocketShade(reduced || local ? null : doc);

  // ── sound: the attack's own list, each cue on the shared clock ──
  const sounds = reduced ? [] : def.sounds(q).filter((x) => (x[5] ?? 1) <= q.n && x[2] > 0);
  voices.warm([...new Set(sounds.map((x) => x[1]))]);
  const cues: SequenceCue[] = [
    { at: plan.chargeAt, kind: 'charge', i: 0 },
    ...sounds.map((x, i) => ({ at: seqTime(plan, x[0]), kind: 'sound', i })),
    { at: plan.impactAt, kind: 'impact', i: 0 },
    { at: plan.endAt, kind: 'end', i: 0 },
  ].sort((a, b) => a.at - b.at || Number(a.kind === 'end') - Number(b.kind === 'end'));

  const fire = (cue: SequenceCue | FormationCue): void => {
    if (cue.kind === 'form') { nums.fire(fplan.beats[cue.i]!); return; }
    if (cue.kind === 'charge') {
      if (reduced) return;
      if (c.sfxDuck < 1) voices.duck(c.sfxDuck);
      cam.start();
      if (lifts && !lifted) { doc!.body.classList.add(...zClasses); lifted = true; }
    } else if (cue.kind === 'sound') {
      const [, clip, gain, rate = 1, seconds] = sounds[cue.i]!;
      voices.cue(clip, gain * TIER_GAIN[plan.tier - 1]! * c.sfxGain, rate, seconds ? { lenMs: seconds * 1000, fadeMs: seconds * 400 } : {});
    } else if (cue.kind === 'impact') seq.land();
  };

  /** One gentle push toward the hit and back, never a shake. The point it holds still is near the struck hero, so no edge shows. */
  const focus: Pt = { x: lerp(vw / 2, o.defender.x, 0.8), y: lerp(vh / 2, o.defender.y, 0.8) };
  const zoomAt = (t: number): number => {
    const b = t - plan.impactAt, lead = Math.max(1, 700 * plan.ts);
    return 1 + c.pushIn * io((b + lead) / lead) * (1 - io((b - 260) / 700)) * TIER_PUSH[plan.tier - 1]!;
  };

  const place = (mover: PortraitMover, pose: PortraitPose | null, at: Pt, m: { inv: number; off: Pt }, inCam: boolean, zoom: number): void => {
    if (!mover.el) return;
    const p = pose ?? { x: at.x / unit, y: at.y / unit, s: 1, rot: 0, sq: 0, sa: 0 };
    const to = { x: p.x * unit - at.x, y: p.y * unit - at.y };
    // A portrait outside the camera's element takes the camera by hand, so it stays with the picture.
    const z = inCam || !cam.active ? 1 : zoom;
    if (z !== 1) { to.x = (p.x * unit) * z + focus.x * (1 - z) - at.x; to.y = (p.y * unit) * z + focus.y * (1 - z) - at.y; }
    mover.set(poseMatrix(p, to, m, z));
  };
  const away = (p: PortraitPose | null, w: World['A']): boolean => !!p && Math.hypot(p.x - w.x, p.y - w.y) > w.r * 0.45;

  const paintStage = (t: number): void => {
    if (reduced) return;
    list.begin();
    if (t >= plan.chargeAt) def.draw(list, actTime(plan, t), world, q);
    const zoom = zoomAt(t);
    if (cam.active) cam.apply(focus, zoom, 0, 0, 1);
    place(me, list.poses.me, o.attacker, mine, meInCam, zoom);
    place(foe, list.poses.foe, o.defender, theirs, foeInCam, zoom);
    shade.set(strikerSide, away(list.poses.me, world.A));
    shade.set(struckSide, away(list.poses.foe, world.B));
  };

  const seq: Sequence<SequenceCue | FormationCue> = new Sequence<SequenceCue | FormationCue>({
    cues: withFormation(fplan, cues), speed, fire,
    paint: (t) => { nums.paint(t); paintStage(t); },
    scene, unmount,
    frames: o.frames ?? ((f: (dt: number) => void) => pixiFx.addUpdater(f)),
    safetyMs: o.safety !== false ? plan.endAt / speed + 2500 : null,
    onImpact: o.onImpact, onDone: o.onDone,
    teardownDom: () => {
      nums.remove(); cam.reset(); me.reset(); foe.reset(); voices.unduck(); shade.restore(); list.begin();
      if (lifted) { doc!.body.classList.remove(...zClasses); lifted = false; }
    },
    stopVoices: () => voices.stopAll(),
  });

  return {
    plan, scene, list,
    get mirrorsCamera() { return cam.mirrorsCamera; },
    elapsed: () => seq.t,
    get impacted() { return seq.impacted; },
    get done() { return seq.done; },
    finish: () => seq.finish(),
    cancel: () => seq.cancel(),
  };
}
