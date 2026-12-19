import {
  PRISM_TIER_SUFFIXES, HERO_PRISM_DEFAULTS, HERO_PRISM_RANGES, TIERS, prismPlan, getHeroPrismConfig,
  heroPrismConfigJson, resetHeroPrismConfig, setHeroPrismValue,
  type PrismTierSuffix, type HeroPrismConfig, type HeroPrismNumKey, type HeroPrismStrKey, type TierNum,
} from './heroPrism/heroPrismConfig';
import { clipNames } from './sfx';
import { DEV_HERO_ATTACK_CHOICES, DEV_HERO_ATTACK_LABELS, devHeroAttackChoice, setDevHeroAttackChoice } from './heroBlast/heroAttackStyle';
import { playHeroPrism, type HeroPrismHandle, type HeroPrismOptions } from './heroPrism/heroPrism';
import { boardOfDamage, playAttackDemo, previewLeadIn, previewParts } from './heroAttack/attackDemo';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/**
 * DEV tuner for the PRISM hero attack (an Epic: white light split by a crystal of light into colours that meet on the
 * target). The Play buttons run the REAL runner between the two real hero portraits (works from the shop), in either
 * direction, at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40). A preview never touches the run. The "Attack
 * style" row is the same dev override as the other attack tuners' (Auto = what a player would see). Production plays
 * the baked defaults.
 */
type PrismTunerValues = HeroPrismConfig & { attackStyle: string };

type Spec = [string, TunerUnit | undefined, string, string];
type GlobalNumKey = Exclude<HeroPrismNumKey, `t${number}${string}`>;

const SPECS: Record<GlobalNumKey, Spec> = {
  previewDamage: ['Preview damage', undefined, 'The blow the Play buttons use (preview only, never shipped).', 'Preview'],
  previewParts: ['Preview numbers', undefined, 'How many numbers combine in the preview (the tier plus survivors).', 'Preview'],
  tier2At: ['Tier 2 from', undefined, 'Damage at which Prism steps up to Tier 2 (two crystals). Shared with every style (6).', 'Damage tiers'],
  tier3At: ['Tier 3 from', undefined, 'Damage at which the lights sweep like stage lights. Shared (12).', 'Damage tiers'],
  tier4At: ['Tier 4 from', undefined, 'Damage at which the colours fold into the white lance. Shared (20).', 'Damage tiers'],
  absorbMs: ['Absorb', 'ms', 'The total diving into the hero.', 'Charge'],
  heroSwell: ['Hero swell', '×', 'How much the hero swells as the light gathers.', 'Charge'],
  recoilPx: ['Recoil', 'px', 'How far the hero is kicked back along its own beam as it fires.', 'Charge'],
  crystalSize: ['Crystal size', '×', 'The crystal of light, in portrait radii (its height).', 'Crystal'],
  crystalAlong: ['Crystal place', '×', 'Where the crystal sits between the heroes (0 = at the striker, 1 = at the target).', 'Crystal'],
  crystalOffset: ['Crystal offset', '×', 'Tier 2: how far the two crystals sit off the line, as a fraction of the distance.', 'Crystal'],
  crystalSpin: ['Crystal spin', undefined, 'Turns a second the crystal spins (it kicks faster as the light hits it).', 'Crystal'],
  beamGlow: ['Beam glow', '×', 'The soft halo round each beam, as a multiple of its width.', 'Beams'],
  beamCore: ['Beam core', '×', 'The white-hot core of each beam, as a fraction of its width.', 'Beams'],
  fringe: ['Fringe', 'opacity', 'The red and blue fringe either side of the white beam (0 = none).', 'Beams'],
  photons: ['Photons', undefined, 'Bright points of light running down each beam (0 = none).', 'Beams'],
  poolAlpha: ['Light pools', 'opacity', 'The coloured pool of light where each beam lands.', 'Beams'],
  beamFadeMs: ['Beam fade', 'ms', 'How long the beams and the crystal take to fade after the impact.', 'Beams'],
  sweepReach: ['Sweep reach', '×', 'Tier 3: how far the stage lights sweep, in portrait radii.', 'Stage lights (Tier 3)'],
  lockMs: ['Lock on', 'ms', 'Tier 3: the lights snapping onto the target before the impact.', 'Stage lights (Tier 3)'],
  lanceWidth: ['Lance width', 'px', 'Tier 4: the width of the white lance the colours fold into.', 'Lance (Tier 4)'],
  tremblePx: ['Target tremble', 'px', 'Tier 4: how hard the struck portrait trembles as the lance swells.', 'Lance (Tier 4)'],
  ringReach: ['Rainbow rings', '×', 'Tier 4: how far the rainbow rings travel off the portrait, in portrait radii.', 'Lance (Tier 4)'],
  flashAlpha: ['Flash', 'opacity', 'How bright the impact flashes are.', 'Lance (Tier 4)'],
  knockPx: ['Knockback', 'px', 'How far the struck portrait is knocked back.', 'Camera and portraits'],
  squash: ['Squash', '×', 'How much the struck portrait squashes.', 'Camera and portraits'],
  shakeMs: ['Shake length', 'ms', 'How long the impact shake takes to die away.', 'Camera and portraits'],
  zoomOutMs: ['Settle back', 'ms', 'The view easing back to rest after the impact.', 'Camera and portraits'],
  reducedFadeMs: ['Reduced motion fade', 'ms', 'With reduced motion on, the numbers and total just fade over this.', 'Camera and portraits'],
  sfxFormGain: ['form: gain', undefined, 'The crystal forming out of the air.', 'Sound: form'],
  sfxFormRate: ['form: pitch', '×', 'Pitch of the forming shimmer.', 'Sound: form'],
  sfxChargeGain: ['charge: gain', undefined, 'The riser climbing to the white beam.', 'Sound: charge'],
  sfxChargeRate: ['charge: pitch', '×', 'Pitch of the riser.', 'Sound: charge'],
  sfxBeamGain: ['beam: gain', undefined, 'The white beam firing.', 'Sound: beam'],
  sfxBeamRate: ['beam: pitch', '×', 'Pitch of the beam.', 'Sound: beam'],
  sfxSplitGain: ['split: gain', undefined, 'The crystal splitting the light (and the Tier 3 lock).', 'Sound: split'],
  sfxSplitRate: ['split: pitch', '×', 'Pitch of the split.', 'Sound: split'],
  sfxArriveGain: ['landing: gain', undefined, 'Each colour landing, on its own note up the scale.', 'Sound: landing'],
  sfxArriveRate: ['landing: pitch', '×', 'Pitch of the red (lowest) note.', 'Sound: landing'],
  sfxSweepGain: ['sweep: gain', undefined, 'Tier 3: the stage lights swinging.', 'Sound: sweep'],
  sfxSweepRate: ['sweep: pitch', '×', 'Pitch of the sweep.', 'Sound: sweep'],
  sfxLanceGain: ['lance: gain', undefined, 'Tier 4: the lance discharging on the impact (softer under the Tier 3 lock).', 'Sound: lance'],
  sfxLanceRate: ['lance: pitch', '×', 'Pitch of the lance.', 'Sound: lance'],
  sfxImpactGain: ['impact: gain', undefined, 'THE impact.', 'Sound: impact'],
  sfxImpactRate: ['impact: pitch', '×', 'Pitch of the impact.', 'Sound: impact'],
  sfxChimeGain: ['chime: gain', undefined, 'A bright chime on the impact.', 'Sound: chime'],
  sfxChimeRate: ['chime: pitch', '×', 'Pitch of the chime.', 'Sound: chime'],
  sfxThumpGain: ['thump: gain', undefined, 'A low punch under the impact.', 'Sound: thump'],
  sfxThumpRate: ['thump: pitch', '×', 'Pitch of the thump (lower = heavier).', 'Sound: thump'],
  sfxBigGain: ['big hit: gain', undefined, 'Tiers 3 and 4: an extra crack layered on the impact.', 'Sound: big hit'],
  sfxBigRate: ['big hit: pitch', '×', 'Pitch of the big hit.', 'Sound: big hit'],
  sfxRiseGain: ['rise: gain', undefined, 'Tier 4: the tone climbing through the fold (peaks on the impact).', 'Sound: rise'],
  sfxRiseLowHz: ['rise: from', undefined, 'Hz. Where the rising tone starts.', 'Sound: rise'],
  sfxRiseHighHz: ['rise: to', undefined, 'Hz. Where it has climbed to at the impact.', 'Sound: rise'],
  sfxImpactLenMs: ['impact length', 'ms', 'The impact and lance clips are cut to this long (with a fade).', 'Sound: mix'],
  sfxTailMix: ['impact tail', undefined, 'A short reverb tail on the impact. 0 = dry.', 'Sound: mix'],
  sfxDuck: ['duck others', '×', 'Other sound buses dip to this while Prism plays (1 = no duck).', 'Sound: mix'],
};

const TIER_SPECS: Record<PrismTierSuffix, [string, TunerUnit | undefined, string]> = {
  ChargeMs: ['Charge', 'ms', 'The crystal forming before the white beam fires. The view pushes in over this.'],
  Crystals: ['Crystals', undefined, 'How many crystals split the light (Tier 2 has two).'],
  Beams: ['Colours', undefined, 'How many coloured beams the light splits into (Tier 1 three, the rest six).'],
  BeamMs: ['White beam', 'ms', 'The white beam crossing to the crystal (at 1600 px; scales gently with distance).'],
  SplitMs: ['Colour beams', 'ms', 'A coloured beam crossing from the crystal to the target.'],
  ColorStaggerMs: ['Colour stagger', 'ms', 'Gap between each colour leaving the crystal.'],
  HoldMs: ['Hold', 'ms', 'The colours resting on the target before the impact (Tier 4: before the fold).'],
  SweepMs: ['Sweep', 'ms', 'The stage lights sweeping across the target before they lock on (0 = none).'],
  FoldMs: ['Fold', 'ms', 'The colours folding into the white lance (0 = no lance).'],
  BeamWidth: ['Beam width', 'px', 'The width of each beam.'],
  Spread: ['Spread', '×', 'How far apart the colours land across the portrait, in portrait radii.'],
  Shake: ['Shake', 'px', 'How hard the view shakes on the impact.'],
  Zoom: ['Push in', '×', 'How far the view pushes in through the charge (and the fold).'],
  Punch: ['Impact punch', '×', 'Extra push on the impact before the view settles.'],
  Sparks: ['Sparks', undefined, 'Spectral sparks thrown by the impact.'],
  Burst: ['Burst size', '×', 'Scale of the impact flash and bloom.'],
  SettleMs: ['Settle', 'ms', 'Hold after the last beat before the sequence ends.'],
  Dim: ['Dim', 'opacity', 'How far everything but the two heroes dims.'],
};

const TIER_NAMES: Record<TierNum, string> = { 1: 'Tier 1', 2: 'Tier 2', 3: 'Tier 3', 4: 'Tier 4' };

const CLIP_OF: Partial<Record<string, HeroPrismStrKey>> = {
  'Sound: form': 'sfxFormClip', 'Sound: charge': 'sfxChargeClip', 'Sound: beam': 'sfxBeamClip', 'Sound: split': 'sfxSplitClip',
  'Sound: landing': 'sfxArriveClip', 'Sound: sweep': 'sfxSweepClip', 'Sound: lance': 'sfxLanceClip', 'Sound: impact': 'sfxImpactClip',
  'Sound: chime': 'sfxChimeClip', 'Sound: thump': 'sfxThumpClip', 'Sound: big hit': 'sfxBigClip',
};

const COLORS: [HeroPrismStrKey, string, string][] = [
  ['colorPlayer', 'Your light', 'The glow gathering on the striker and the total colour when YOU strike.'],
  ['colorFoe', 'Foe light', 'The glow gathering on the striker and the total colour when THEY strike.'],
  ['colorAccent', 'Crystal', 'The pale glow inside the crystal, its rings and glints.'],
  ['colorCore', 'Core', 'The white of the beams, the lance and the flashes.'],
];

type Ctl = TunerControl<Extract<keyof PrismTunerValues, string>>;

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
  const push = (key: HeroPrismNumKey, [label, unit, hint, group]: Spec): void => {
    const [min, max, step] = HERO_PRISM_RANGES[key];
    out.push({ key, label, unit, hint, group, min, max, step });
  };
  const globals = Object.entries(SPECS) as [GlobalNumKey, Spec][];
  for (const [key, spec] of globals) if (!spec[3].startsWith('Sound')) push(key, spec);
  for (const t of TIERS) {
    for (const s of PRISM_TIER_SUFFIXES) {
      const [label, unit, hint] = TIER_SPECS[s];
      const key = `t${t}${s}` as HeroPrismNumKey;
      const [min, max, step] = HERO_PRISM_RANGES[key];
      const group = TIER_NAMES[t];
      out.push({ key, label, unit, hint, group, min, max, step });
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

let live: HeroPrismHandle | null = null;

/** Play the real Prism between the two portraits, from the shop or a fight, without touching the run. */
export function demo(
  side: 'player' | 'opp',
  opts: { damage?: number; parts?: number; knockout?: boolean; reduced?: boolean; frames?: HeroPrismOptions['frames']; sound?: boolean; safety?: boolean } = {},
): Promise<HeroPrismHandle | null> {
  live?.cancel();
  const cfg = getHeroPrismConfig();
  return playAttackDemo(side, (o) => playHeroPrism(o), {
    board: boardOfDamage(opts.damage ?? cfg.previewDamage, opts.parts ?? cfg.previewParts),
    speed: 1, knockout: opts.knockout, reduced: opts.reduced, frames: opts.frames, sound: opts.sound, safety: opts.safety,
  }, () => { live = null; }).then((h) => { live = h; return h; });
}

// DEV: a console / capture-rig handle on the same player the buttons use.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __heroPrism?: unknown }).__heroPrism = { demo, previewParts };
}

export const SPEC: TunerSpec<PrismTunerValues> = {
  id: 'heroprism',                  // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Hero Attack: Prism (Epic)',
  note: () => {
    const c = getHeroPrismConfig();
    const p = prismPlan({ leadIn: previewLeadIn(c.previewDamage, c.previewParts), total: c.previewDamage, distance: 1600 }, c);
    const look = p.fold ? 'lance' : p.sweep ? 'stage lights' : `${p.crystals.length} crystal${p.crystals.length === 1 ? '' : 's'}, ${p.beams.length} colours`;
    return `dev · tier ${p.tier} · ${look} · fire ${Math.round(p.fireAt)} · impact ${Math.round(p.impactAt)} · end ${Math.round(p.endAt)} ms`;
  },
  read: () => ({ ...getHeroPrismConfig(), attackStyle: devHeroAttackChoice() }),
  write: (key, value) => setHeroPrismValue(key as keyof HeroPrismConfig, value),
  writeColor: (key, value) => { if (key === 'attackStyle') setDevHeroAttackChoice(value); else setHeroPrismValue(key as keyof HeroPrismConfig, value); },
  reset: () => { resetHeroPrismConfig(); setDevHeroAttackChoice('auto'); },
  defaults: { ...HERO_PRISM_DEFAULTS, attackStyle: 'auto' },
  controls: buildControls(),
  copy: () => heroPrismConfigJson(),
  copyLabel: 'Copy JSON',
  buttonsOnTop: true,
  actions: [
    { label: '▶ You cast', hint: 'Your hero casts Prism at the foe for the preview damage.', run: () => { void demo('player'); } },
    { label: '▶ Foe casts', hint: 'The foe casts Prism at your hero for the preview damage.', run: () => { void demo('opp'); } },
    { label: '▶ Tier 1 (3)', hint: 'Your hero casts for 3: Tier 1, one crystal and three colours.', run: () => { void demo('player', { damage: 3, parts: 2 }); } },
    { label: '▶ Tier 2 (8)', hint: 'Your hero casts for 8: Tier 2, two crystals and six criss-crossing colours.', run: () => { void demo('player', { damage: 8, parts: 3 }); } },
    { label: '▶ Tier 3 (12)', hint: 'Your hero casts for 12 from four numbers: Tier 3, the stage lights.', run: () => { void demo('player', { damage: 12, parts: 4 }); } },
    { label: '▶ Tier 4 (40)', hint: 'Your hero casts for 40 from seven numbers: Tier 4, the white lance.', run: () => { void demo('player', { damage: 40, parts: 7 }); } },
    { label: '▶ Foe tier 1 (3)', hint: 'The foe casts at your hero for 3.', run: () => { void demo('opp', { damage: 3, parts: 2 }); } },
    { label: '▶ Foe tier 2 (8)', hint: 'The foe casts at your hero for 8.', run: () => { void demo('opp', { damage: 8, parts: 3 }); } },
    { label: '▶ Foe tier 3 (12)', hint: 'The foe casts at your hero for 12.', run: () => { void demo('opp', { damage: 12, parts: 4 }); } },
    { label: '▶ Foe tier 4 (40)', hint: 'The foe casts at your hero for 40.', run: () => { void demo('opp', { damage: 40, parts: 7 }); } },
  ],
};

export function HeroPrismTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
