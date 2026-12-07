import {
  HORIZON_TIER_SUFFIXES, HERO_HORIZON_DEFAULTS, HERO_HORIZON_RANGES, TIERS, horizonPlan, getHeroHorizonConfig,
  heroHorizonConfigJson, resetHeroHorizonConfig, setHeroHorizonValue,
  type HorizonTierSuffix, type HeroHorizonConfig, type HeroHorizonNumKey, type HeroHorizonStrKey, type TierNum,
} from './heroHorizon/heroHorizonConfig';
import { clipNames } from './sfx';
import { DEV_HERO_ATTACK_CHOICES, DEV_HERO_ATTACK_LABELS, devHeroAttackChoice, setDevHeroAttackChoice } from './heroBlast/heroAttackStyle';
import { playHeroHorizon, type HeroHorizonHandle, type HeroHorizonOptions } from './heroHorizon/heroHorizon';
import { boardOfDamage, playAttackDemo, previewLeadIn, previewParts } from './heroAttack/attackDemo';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/**
 * DEV tuner for EVENT HORIZON (style `horizon`, a Legendary; the attack_horizon cosmetic): a tiny black hole opens over
 * the struck hero and bends light round it. The Play buttons run the REAL runner between the two real hero portraits
 * (works from the shop), in either direction, at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40). A preview never
 * touches the run. The "Attack style" row is the same dev override as the other attack tuners' (Auto = what a player
 * would see). Production plays the baked defaults.
 */
type HorizonTunerValues = HeroHorizonConfig & { attackStyle: string };

type Spec = [string, TunerUnit | undefined, string, string];
type GlobalNumKey = Exclude<HeroHorizonNumKey, `t${number}${string}`>;

const SPECS: Record<GlobalNumKey, Spec> = {
  previewDamage: ['Preview damage', undefined, 'The blow the Play buttons use (preview only, never shipped).', 'Preview'],
  previewParts: ['Preview numbers', undefined, 'How many numbers combine in the preview (the tier plus survivors).', 'Preview'],
  tier2At: ['Tier 2 from', undefined, 'Damage at which the Horizon steps up to Tier 2. Shared with every attack (6).', 'Damage tiers'],
  tier3At: ['Tier 3 from', undefined, 'Damage at which the disc of light joins in. Shared (12).', 'Damage tiers'],
  tier4At: ['Tier 4 from', undefined, 'Damage at which the whole view bends in and goes dark. Shared (20).', 'Damage tiers'],
  absorbMs: ['Absorb', 'ms', 'The total diving into the striker.', 'Charge'],
  heroSwell: ['Hero swell', '×', 'How much the striker swells as its light is focused.', 'Charge'],
  holeOffset: ['Hole offset', '×', 'How far the hole sits off the struck portrait, toward the striker (portrait radii).', 'The hole'],
  openMs: ['Open', 'ms', 'How long the hole takes to open.', 'The hole'],
  photonGlow: ['Photon glow', 'opacity', 'The soft glow hugging the edge of the hole.', 'The hole'],
  ringAlpha: ['Einstein ring', 'opacity', 'The thin ring of bent light round the hole.', 'The hole'],
  starDrift: ['Star drift', undefined, 'How fast the lensed stars drift round the hole (their arcs slide along the ring).', 'Starlight'],
  starSize: ['Star size', '×', 'The size of each lensed star.', 'Starlight'],
  arcStretch: ['Arc stretch', '×', 'How long a star near the ring may smear into an arc.', 'Starlight'],
  secondImage: ['Second image', 'opacity', 'The faint second image of each star, on the far side of the ring.', 'Starlight'],
  rayMs: ['Streak life', 'ms', 'How long a streak of light takes to pass the hole (or fall in).', 'Streaks'],
  rayTrailMs: ['Streak trail', 'ms', 'How much of its path a streak trails behind it.', 'Streaks'],
  rayWidth: ['Streak width', 'px', 'The width of a streak of light.', 'Streaks'],
  rayCapture: ['Capture', '×', 'Streaks passing closer than this (in hole radii) fall in; just outside it they whip round.', 'Streaks'],
  lensRingGrow: ['Lens ring reach', '×', 'How far each shimmering lens ring travels out (x the Einstein ring).', 'Lens rings'],
  lensRingMs: ['Lens ring time', 'ms', 'How long each lens ring takes to shimmer out.', 'Lens rings'],
  discSize: ['Disc size', '×', 'Tier 3 and 4: the disc of light, in hole radii.', 'Disc (Tier 3+)'],
  discFlat: ['Disc flatness', '×', 'How edge-on the disc is (1 = face on).', 'Disc (Tier 3+)'],
  discTilt: ['Disc tilt', undefined, 'The angle of the disc on screen, in radians.', 'Disc (Tier 3+)'],
  discSpin: ['Disc spin', undefined, 'Turns a second as it spins up (it spins faster as it implodes).', 'Disc (Tier 3+)'],
  pullPx: ['Stretch slide', 'px', 'How far the struck portrait slides toward the hole at full stretch.', 'Portraits'],
  knockPx: ['Knockback', 'px', 'How far the struck portrait is knocked away from the hole on the blow-out.', 'Portraits'],
  squash: ['Squash', '×', 'How much the struck portrait squashes on the blow-out.', 'Portraits'],
  blowRing: ['Blow-out ring', '×', 'How far the ring of light travels on the blow-out.', 'Blow-out'],
  flashAlpha: ['Flash', 'opacity', 'How bright the blow-out flare is.', 'Blow-out'],
  shakeMs: ['Shake length', 'ms', 'How long the blow-out shake takes to die away.', 'Camera'],
  zoomOutMs: ['Settle back', 'ms', 'The view easing back to rest after the blow-out.', 'Camera'],
  reducedFadeMs: ['Reduced motion fade', 'ms', 'With reduced motion on, the numbers and total just fade over this.', 'Camera'],
  sfxChargeGain: ['charge: gain', undefined, 'A soft riser as the striker focuses its light.', 'Sound: charge'],
  sfxChargeRate: ['charge: pitch', '×', 'Pitch of the riser.', 'Sound: charge'],
  sfxOpenGain: ['open: gain', undefined, 'The hole opening: a deep warped thrum.', 'Sound: open'],
  sfxOpenRate: ['open: pitch', '×', 'Pitch of the open.', 'Sound: open'],
  sfxRingGain: ['lens ring: gain', undefined, 'A soft glassy note as each lens ring shimmers out.', 'Sound: lens ring'],
  sfxRingRate: ['lens ring: pitch', '×', 'Pitch of the first lens ring (each one a little higher).', 'Sound: lens ring'],
  sfxCollapseGain: ['collapse: gain', undefined, 'The hole collapsing to a dot.', 'Sound: collapse'],
  sfxCollapseRate: ['collapse: pitch', '×', 'Pitch of the collapse.', 'Sound: collapse'],
  sfxBlowGain: ['blow-out: gain', undefined, 'THE impact: light blowing outward.', 'Sound: blow-out'],
  sfxBlowRate: ['blow-out: pitch', '×', 'Pitch of the blow-out.', 'Sound: blow-out'],
  sfxThumpGain: ['thump: gain', undefined, 'A low punch under the blow-out.', 'Sound: thump'],
  sfxThumpRate: ['thump: pitch', '×', 'Pitch of the thump (lower = heavier).', 'Sound: thump'],
  sfxBigGain: ['big hit: gain', undefined, 'Tiers 3 and 4: an extra hit layered on the blow-out.', 'Sound: big hit'],
  sfxBigRate: ['big hit: pitch', '×', 'Pitch of the big hit.', 'Sound: big hit'],
  sfxDroneGain: ['drone: gain', undefined, 'Tier 2+: a low tone bending upward while the hole holds (peaks on the collapse).', 'Sound: drone'],
  sfxDroneLowHz: ['drone: from', undefined, 'Hz. Where the drone starts.', 'Sound: drone'],
  sfxDroneHighHz: ['drone: to', undefined, 'Hz. Where it has risen to at the collapse.', 'Sound: drone'],
  sfxImpactLenMs: ['blow-out length', 'ms', 'The blow-out clip is cut to this long (with a fade).', 'Sound: mix'],
  sfxTailMix: ['blow-out tail', undefined, 'A short reverb tail on the blow-out. 0 = dry.', 'Sound: mix'],
  sfxDuck: ['duck others', '×', 'Other sound buses dip to this while the Horizon plays (1 = no duck).', 'Sound: mix'],
};

const TIER_SPECS: Record<HorizonTierSuffix, [string, TunerUnit | undefined, string]> = {
  ChargeMs: ['Charge', 'ms', 'The striker focusing its light before the hole opens. The view pushes in over this.'],
  HoldMs: ['Hold', 'ms', 'How long the hole stays open bending light, before it collapses.'],
  CollapseMs: ['Collapse', 'ms', 'The hole shrinking to a dot.'],
  DarkMs: ['Dark beat', 'ms', 'The screen goes dark for this long between the collapse and the blow-out (0 = none).'],
  Hole: ['Hole size', '×', 'The dark disc, in portrait radii.'],
  Ring: ['Einstein ring', '×', 'The radius of the ring of bent light, in hole radii.'],
  Rays: ['Streaks', undefined, 'Streaks of light that curve round the hole or fall in.'],
  Stars: ['Stars', undefined, 'Background stars lensed into arcs round the hole.'],
  Field: ['Star field', '×', 'How far out the lensed stars reach, in portrait radii.'],
  LensRings: ['Lens rings', undefined, 'Thin rings that shimmer outward while the hole holds.'],
  Disc: ['Disc of light', undefined, 'A thin glowing disc spins up edge-on round the hole.'],
  Sparks: ['Sparks', undefined, 'Sparks pulled off the board along curved paths into the disc.'],
  EdgeRays: ['Edge streaks', undefined, 'Streaks from every edge of the view, bending in.'],
  Stretch: ['Portrait stretch', '×', 'How far the struck portrait stretches toward the hole.'],
  Veil: ['Shade', 'opacity', 'A soft shade over the board round the hole, so the light reads on any board.'],
  Shake: ['Shake', 'px', 'How hard the view shakes on the blow-out.'],
  Zoom: ['Push in', '×', 'How far the view pushes in through the charge and the hold.'],
  Punch: ['Impact punch', '×', 'Extra push on the collapse and the blow-out.'],
  Burst: ['Flare size', '×', 'Scale of the blow-out flare.'],
  Glitter: ['Glitter', undefined, 'Glitter thrown by the blow-out.'],
  SettleMs: ['Settle', 'ms', 'Hold after the last beat before the sequence ends.'],
  Dim: ['Dim', 'opacity', 'How far everything but the two heroes dims.'],
};

const TOGGLES = new Set<HorizonTierSuffix>(['Disc']);

const TIER_NAMES: Record<TierNum, string> = { 1: 'Tier 1', 2: 'Tier 2', 3: 'Tier 3', 4: 'Tier 4' };

const CLIP_OF: Partial<Record<string, HeroHorizonStrKey>> = {
  'Sound: charge': 'sfxChargeClip', 'Sound: open': 'sfxOpenClip', 'Sound: lens ring': 'sfxRingClip', 'Sound: collapse': 'sfxCollapseClip',
  'Sound: blow-out': 'sfxBlowClip', 'Sound: thump': 'sfxThumpClip', 'Sound: big hit': 'sfxBigClip',
};

const COLORS: [HeroHorizonStrKey, string, string][] = [
  ['colorLight', 'Starlight', 'The bent light: stars, streaks and the photon glow.'],
  ['colorRing', 'Ring', 'The Einstein ring, the lens rings and the blow-out ring.'],
  ['colorDisc', 'Disc', 'Tier 3 and 4: the disc of light and the sparks pulled into it.'],
  ['colorPlayer', 'Your tint', 'A touch of colour in the light when YOU strike (and the total).'],
  ['colorFoe', 'Foe tint', 'A touch of colour in the light when THEY strike (and the total).'],
  ['colorShadow', 'Shadow', 'The hole itself, the shade round it and the dark beat.'],
];

type Ctl = TunerControl<Extract<keyof HorizonTunerValues, string>>;

function clipOptions(): string[] {
  let names: string[] = [];
  try { names = clipNames(); } catch { /* no audio here */ }
  return ['', ...names];
}

function buildControls(): Ctl[] {
  const out: Ctl[] = [{
    key: 'attackStyle', label: 'Attack style', kind: 'select', options: DEV_HERO_ATTACK_CHOICES, group: 'Style',
    optionLabels: DEV_HERO_ATTACK_LABELS,
    hint: 'Which hero attack real fights play in this dev build, for both sides. Auto = what a player sees.', min: 0, max: 0, step: 0,
  }];
  const clips = clipOptions();
  const push = (key: HeroHorizonNumKey, [label, unit, hint, group]: Spec): void => {
    const [min, max, step] = HERO_HORIZON_RANGES[key];
    out.push({ key, label, unit, hint, group, min, max, step });
  };
  const globals = Object.entries(SPECS) as [GlobalNumKey, Spec][];
  for (const [key, spec] of globals) if (!spec[3].startsWith('Sound')) push(key, spec);
  for (const t of TIERS) {
    for (const s of HORIZON_TIER_SUFFIXES) {
      const [label, unit, hint] = TIER_SPECS[s];
      const key = `t${t}${s}` as HeroHorizonNumKey;
      const [min, max, step] = HERO_HORIZON_RANGES[key];
      const group = TIER_NAMES[t];
      out.push(TOGGLES.has(s)
        ? { key, label, hint, group, min, max, step, kind: 'toggle', onValue: 1, offValue: 0 }
        : { key, label, unit, hint, group, min, max, step });
    }
  }
  for (const [ck, cl, ch] of COLORS) out.push({ key: ck, label: cl, hint: ch, group: 'Colours', kind: 'color', min: 0, max: 0, step: 0 });
  let lastGroup = '';
  for (const [key, spec] of globals) {
    const group = spec[3];
    if (!group.startsWith('Sound')) continue;
    const clipKey = CLIP_OF[group];
    if (clipKey && group !== lastGroup) {
      out.push({ key: clipKey, label: `${group.replace('Sound: ', '')}: clip`, hint: 'Which clip this cue plays. (none) = silent.', group, kind: 'select', options: clips, optionLabels: { '': '(none)' }, min: 0, max: 0, step: 0 });
    }
    lastGroup = group;
    push(key, spec);
  }
  return out;
}

let live: HeroHorizonHandle | null = null;

/** Play the real Event Horizon between the two portraits, from the shop or a fight, without touching the run. */
export function demo(
  side: 'player' | 'opp',
  opts: { damage?: number; parts?: number; knockout?: boolean; reduced?: boolean; frames?: HeroHorizonOptions['frames']; sound?: boolean; safety?: boolean } = {},
): Promise<HeroHorizonHandle | null> {
  live?.cancel();
  const cfg = getHeroHorizonConfig();
  return playAttackDemo(side, (o) => playHeroHorizon(o), {
    board: boardOfDamage(opts.damage ?? cfg.previewDamage, opts.parts ?? cfg.previewParts),
    speed: 1, knockout: opts.knockout, reduced: opts.reduced, frames: opts.frames, sound: opts.sound, safety: opts.safety,
  }, () => { live = null; }).then((h) => { live = h; return h; });
}

// DEV: a console / capture-rig handle on the same player the buttons use.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __heroHorizon?: unknown }).__heroHorizon = { demo, previewParts };
}

export const SPEC: TunerSpec<HorizonTunerValues> = {
  id: 'herohorizon',                  // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Hero Attack: Event Horizon (Legendary)',
  note: () => {
    const c = getHeroHorizonConfig();
    const p = horizonPlan({ leadIn: previewLeadIn(c.previewDamage, c.previewParts), total: c.previewDamage, distance: 1600 }, c);
    const look = p.blackout ? 'the dark beat' : p.disc ? 'the disc' : `${p.rays.length} streak${p.rays.length === 1 ? '' : 's'}`;
    return `dev · tier ${p.tier} · ${look} · open ${Math.round(p.openAt)} · collapse ${Math.round(p.collapseAt)} · impact ${Math.round(p.impactAt)} · end ${Math.round(p.endAt)} ms`;
  },
  read: () => ({ ...getHeroHorizonConfig(), attackStyle: devHeroAttackChoice() }),
  write: (key, value) => setHeroHorizonValue(key as keyof HeroHorizonConfig, value),
  writeColor: (key, value) => { if (key === 'attackStyle') setDevHeroAttackChoice(value); else setHeroHorizonValue(key as keyof HeroHorizonConfig, value); },
  reset: () => { resetHeroHorizonConfig(); setDevHeroAttackChoice('auto'); },
  defaults: { ...HERO_HORIZON_DEFAULTS, attackStyle: 'auto' },
  controls: buildControls(),
  copy: () => heroHorizonConfigJson(),
  copyLabel: 'Copy JSON',
  buttonsOnTop: true,
  actions: [
    { label: '▶ You cast', hint: 'Your hero opens the Event Horizon over the foe for the preview damage.', run: () => { void demo('player'); } },
    { label: '▶ Foe casts', hint: 'The foe opens the Event Horizon over your hero for the preview damage.', run: () => { void demo('opp'); } },
    { label: '▶ Tier 1 (3)', hint: 'Your hero casts for 3: Tier 1, a pinpoint hole and a few bent streaks.', run: () => { void demo('player', { damage: 3, parts: 2 }); } },
    { label: '▶ Tier 2 (8)', hint: 'Your hero casts for 8: Tier 2, it holds longer and the portrait stretches toward it.', run: () => { void demo('player', { damage: 8, parts: 3 }); } },
    { label: '▶ Tier 3 (12)', hint: 'Your hero casts for 12: Tier 3, the disc of light spins up and implodes.', run: () => { void demo('player', { damage: 12, parts: 4 }); } },
    { label: '▶ Tier 4 (40)', hint: 'Your hero casts for 40: Tier 4, the whole view bends in, goes dark, then blows out.', run: () => { void demo('player', { damage: 40, parts: 7 }); } },
    { label: '▶ Foe tier 1 (3)', hint: 'The foe casts at your hero for 3.', run: () => { void demo('opp', { damage: 3, parts: 2 }); } },
    { label: '▶ Foe tier 2 (8)', hint: 'The foe casts at your hero for 8.', run: () => { void demo('opp', { damage: 8, parts: 3 }); } },
    { label: '▶ Foe tier 3 (12)', hint: 'The foe casts at your hero for 12.', run: () => { void demo('opp', { damage: 12, parts: 4 }); } },
    { label: '▶ Foe tier 4 (40)', hint: 'The foe casts at your hero for 40.', run: () => { void demo('opp', { damage: 40, parts: 7 }); } },
  ],
};

export function HeroHorizonTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
