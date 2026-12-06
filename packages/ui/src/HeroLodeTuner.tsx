import {
  LODE_LEVELS, LODE_LEVEL_SUFFIXES, HERO_LODE_DEFAULTS, HERO_LODE_RANGES, lodePlan, getHeroLodeConfig, heroLodeStore,
  type LodeLevelSuffix,
} from './heroLode/heroLodeConfig';
import { playHeroLode } from './heroLode/heroLode';
import { previewLeadIn } from './heroAttack/attackDemo';
import { rareTunerSpec, type RareGlobalSpec, type RareLevelSpec } from './heroAttack/rareTuner';
import { TunerPanel } from './TunerPanel';

/**
 * DEV tuner for the LODESTONE hero attack (an Epic, in progress, no cosmetic yet; the approved sketch: the two heroes
 * become the poles of a magnet and the iron filings on the board snap into its field lines). Four groups of per-tier
 * dials, one per look. The Play buttons run the real runner between the two real portraits, in either direction.
 */
const GLOBALS: Record<string, RareGlobalSpec> = {
  previewDamage: ['Preview damage', undefined, 'The blow the You / Foe buttons use (preview only, never shipped).', 'Preview'],
  previewParts: ['Preview numbers', undefined, 'How many numbers combine in the preview (the tier plus survivors).', 'Preview'],
  tier2At: ['Tier 2 from', undefined, 'Shared damage tier 2 (6): the whole board aligns, three pulses.', 'Damage tiers'],
  tier3At: ['Tier 3 from', undefined, 'Shared damage tier 3 (12): the filings stream into the target.', 'Damage tiers'],
  tier4At: ['Tier 4 from', undefined, 'Shared damage tier 4 (20): the polarity flip (a knockout always plays it).', 'Damage tiers'],
  absorbMs: ['Absorb', 'ms', 'The total sinking into the striker.', 'Poles'],
  poleMs: ['Poles light', 'ms', 'How long the two pole rings take to light up.', 'Poles'],
  swellPx: ['Striker swell', '×', 'How much the striker swells as its field builds.', 'Poles'],
  alignAt: ['Wave starts', 'ms', 'When the wave of filings leaves the striker, after the charge starts.', 'Filings'],
  swingMs: ['Swing', 'ms', 'How long one filing takes to swing onto its field line.', 'Filings'],
  maxFilings: ['Most filings', undefined, 'The cap on filings on the board (one batched draw).', 'Filings'],
  density: ['Density', '×', 'How close the filings sit (the cap still holds).', 'Filings'],
  filingLen: ['Filing length', '×', 'How long each filing is.', 'Filings'],
  filingShade: ['Filing shadow', 'opacity', 'The dark steel under each filing, so they read on a light board (0 = light only).', 'Filings'],
  chains: ['Chains', '×', 'How strongly the filings clump into chains along the field lines (0 = an even scatter).', 'Filings'],
  chainGap: ['Chain spacing', '°', 'How far apart the chains are, as the angle between them where they leave the striker.', 'Filings'],
  filingWidth: ['Filing width', '×', 'How thick each filing line is.', 'Filings'],
  bandFeather: ['Band edge', '×', 'Tier 1: how softly the band of filings fades out at its edges, in portrait radii.', 'Filings'],
  pulseTail: ['Pulse tail', 'px', 'How long a pulse of force trails behind it (sketch px, scaled to the portrait).', 'Pulses and streams'],
  pulseWidth: ['Pulse width', '×', 'How thick a pulse is.', 'Pulses and streams'],
  riverTail: ['Stream tail', 'px', 'How long each streak of light in the stream trails (sketch px).', 'Pulses and streams'],
  riverWidth: ['Stream width', '×', 'How thick each streak of light in the stream is.', 'Pulses and streams'],
  streamSpread: ['Lift-off wave', 'ms', 'How long the lift-off takes to cross from the striker to the target.', 'Pulses and streams'],
  liftReach: ['Lift reach', '×', 'Tier 3: how far either side of the heroes the filings lift, in portrait radii.', 'Pulses and streams'],
  trembleAt: ['Tremble from', 'ms', 'Tier 4: when the filings start to tremble as the field charges.', 'Polarity flip (Tier 4)'],
  flipAt: ['Flip at', 'ms', 'Tier 4: when the polarity flips.', 'Polarity flip (Tier 4)'],
  flipSpread: ['Flip wave', 'ms', 'Tier 4: how long the flip takes to cross from the striker to the target.', 'Polarity flip (Tier 4)'],
  flipSwing: ['Flip swing', 'ms', 'Tier 4: how long one filing takes to swing round.', 'Polarity flip (Tier 4)'],
  pourAt: ['Pour at', 'ms', 'Tier 4: when the whole board pours into the target.', 'Polarity flip (Tier 4)'],
  shockReach: ['Shock reach', '×', 'Tier 4: how far the shock ring crosses the board, in portrait radii.', 'Polarity flip (Tier 4)'],
  fadeMs: ['Field fade', 'ms', 'How long the filings take to fade after the hit.', 'Impact'],
  flashAlpha: ['Flash', 'opacity', 'How bright the impact flashes are.', 'Impact'],
  leanPx: ['Pull', 'px', 'How far the struck portrait is drawn toward the striker while the filings stream.', 'Camera and portraits'],
  knockPx: ['Knockback', 'px', 'How far the struck portrait is pushed along the blow on the impact.', 'Camera and portraits'],
  squash: ['Squash', '×', 'How much the struck portrait squashes on the impact.', 'Camera and portraits'],
  shakeMs: ['Shake length', 'ms', 'How long the impact shake takes to die away.', 'Camera and portraits'],
  zoomOutMs: ['Settle back', 'ms', 'The view easing back to rest after the impact.', 'Camera and portraits'],
  reducedFadeMs: ['Reduced motion fade', 'ms', 'With reduced motion on, the numbers and total just fade over this.', 'Camera and portraits'],
  sfxHumGain: ['hum: gain', undefined, 'The magnetic hum that swells as the field builds.', 'Sound: hum'],
  sfxHumRate: ['hum: pitch', '×', 'Pitch of the hum.', 'Sound: hum'],
  sfxSweepGain: ['sweep: gain', undefined, 'The hiss of filings swinging into line (and lifting, and pouring).', 'Sound: sweep'],
  sfxSweepRate: ['sweep: pitch', '×', 'Pitch of the sweep.', 'Sound: sweep'],
  sfxFlipGain: ['flip: gain', undefined, 'Tier 4: the polarity flip.', 'Sound: flip'],
  sfxFlipRate: ['flip: pitch', '×', 'Pitch of the flip.', 'Sound: flip'],
  sfxClangGain: ['clang: gain', undefined, 'The magnetic clang on the blow.', 'Sound: clang'],
  sfxClangRate: ['clang: pitch', '×', 'Pitch of the clang (lower = heavier).', 'Sound: clang'],
  sfxHitGain: ['hit: gain', undefined, 'A soft punch under the blow, and a tick as each pulse leaves.', 'Sound: hit'],
  sfxHitRate: ['hit: pitch', '×', 'Pitch of the hit.', 'Sound: hit'],
  sfxDuck: ['duck others', '×', 'Other sound buses dip to this while the attack plays (1 = no duck).', 'Sound: mix'],
};

const LEVEL_SPECS: Record<LodeLevelSuffix, RareLevelSpec> = {
  ImpactMs: ['Impact at', 'ms', 'When the blow lands, after the charge starts.'],
  AlignMs: ['Wave across', 'ms', 'How long the wave of filings takes to cross from the striker to the target.'],
  Band: ['Band', '×', 'Only a band of filings this many portrait radii either side of the heroes aligns (0 = the whole board).'],
  Pulses: ['Pulses', undefined, 'Pulses of force down the field lines (they all land on the impact).'],
  PulseAt: ['Pulse leaves', 'ms', 'When the first pulse leaves the striker.'],
  PulseGap: ['Pulse gap', 'ms', 'Time between pulses leaving.'],
  StreamAt: ['Stream at', 'ms', 'When the filings lift off and stream into the target (0 = no stream; Tier 4 pours instead).'],
  Rivers: ['Streaks per line', undefined, 'Streaks of light per field line while the filings stream or pour.'],
  Needles: ['Needles', undefined, 'Steel needles that bristle up round the struck portrait on the hit.'],
  NeedleLen: ['Needle length', '×', 'How long the needles stand.'],
  Glow: ['Field brightness', '×', 'How bright the filings are.'],
  Shake: ['Shake', 'px', 'How hard the view shakes along the blow on the impact.'],
  Zoom: ['Push in', '×', 'How far the view pushes in as the field builds.'],
  Punch: ['Impact punch', '×', 'Extra push on the impact before the view settles.'],
  SettleMs: ['Settle', 'ms', 'Hold after the impact before the sequence ends.'],
  Dim: ['Dim', 'opacity', 'How far everything but the two heroes dims.'],
};

const built = rareTunerSpec({
  id: 'herolode', // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Hero Attack: Lodestone (Epic)',
  store: heroLodeStore,
  defaults: HERO_LODE_DEFAULTS,
  ranges: HERO_LODE_RANGES,
  globals: GLOBALS,
  levels: LODE_LEVELS,
  levelNames: { t1: 'Tier 1', t2: 'Tier 2', t3: 'Tier 3', t4: 'Tier 4 (and knockouts)' },
  suffixes: LODE_LEVEL_SUFFIXES,
  levelSpecs: LEVEL_SPECS,
  colors: [
    ['colorFiling', 'Filings', 'The steel filings.'],
    ['colorPulse', 'Force', 'The pulses, the streams, the flashes and the shock rings.'],
    ['colorNorth', 'Striker pole', 'The pole on the striking hero (Tier 4 swaps the two).'],
    ['colorSouth', 'Target pole', 'The pole on the struck hero.'],
    ['colorShade', 'Filing shadow', 'The dark steel under each filing.'],
    ['colorPlayer', 'Your side', 'Your total colour when YOU strike.'],
    ['colorFoe', 'Foe side', 'Their total colour when THEY strike.'],
  ],
  clipOf: {
    'Sound: hum': 'sfxHumClip', 'Sound: sweep': 'sfxSweepClip', 'Sound: flip': 'sfxFlipClip', 'Sound: clang': 'sfxClangClip',
    'Sound: hit': 'sfxHitClip',
  },
  note: () => {
    const c = getHeroLodeConfig();
    const p = lodePlan({ leadIn: previewLeadIn(c.previewDamage, c.previewParts), total: c.previewDamage, distance: 1600 }, c);
    return `dev · Tier ${p.tier} · impact ${Math.round(p.impactAt - p.chargeAt)} · end ${Math.round(p.endAt - p.chargeAt)} ms after the formation`;
  },
  play: (o) => playHeroLode(o),
  verb: 'turns into a magnet against',
  smallHint: 'the poles light and the filings align.',
  bigHint: 'the polarity flip.',
  tierHints: [
    'the poles light, a band of filings aligns, one pulse runs down the field.',
    'the whole board aligns, three pulses run down the field.',
    'the filings lift off and stream into the target; needles bristle up.',
    'the field charges, the polarity flips, and the whole board pours into the target.',
  ],
});

export const SPEC = built.spec;

// DEV: a console / capture-rig handle on the same player the buttons use.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __heroLode?: unknown }).__heroLode = { demo: built.demo };
}

export function HeroLodeTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
