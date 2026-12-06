import {
  SONIC_LEVELS, SONIC_LEVEL_SUFFIXES, HERO_SONIC_DEFAULTS, HERO_SONIC_RANGES, sonicPlan, getHeroSonicConfig, heroSonicStore,
  type SonicLevelSuffix,
} from './heroSonic/heroSonicConfig';
import { playHeroSonic } from './heroSonic/heroSonic';
import { previewLeadIn } from './heroAttack/attackDemo';
import { rareTunerSpec, type RareGlobalSpec, type RareLevelSpec } from './heroAttack/rareTuner';
import { TunerPanel } from './TunerPanel';

/**
 * DEV tuner for the SOUND BARRIER hero attack (a Rare, in progress, no cosmetic yet; the approved sketch: "the strike is
 * visible sound"). Two groups of per-tier dials: Tier 1 (shared tiers 1-2: two pressure rings) and Tier 2 (Tiers 3-4,
 * and every knockout: the sonic boom). The Play buttons run the real runner between the two real portraits.
 */
const GLOBALS: Record<string, RareGlobalSpec> = {
  previewDamage: ['Preview damage', undefined, 'The blow the You / Foe buttons use (preview only, never shipped).', 'Preview'],
  previewParts: ['Preview numbers', undefined, 'How many numbers combine in the preview (the tier plus survivors).', 'Preview'],
  tier2At: ['Tier 2 from', undefined, 'Shared damage tier 2 (6). The Tier 1 look still plays here.', 'Damage tiers'],
  tier3At: ['Tier 3 from', undefined, 'Shared damage tier 3 (12): from here the sonic boom plays.', 'Damage tiers'],
  tier4At: ['Tier 4 from', undefined, 'Shared damage tier 4 (20). The sonic boom (a knockout always plays it).', 'Damage tiers'],
  absorbMs: ['Absorb', 'ms', 'The total sinking into the hero.', 'Breath'],
  breathMotes: ['Breath motes', undefined, 'Specks of air drawn into the hero on the breath (0 = none).', 'Breath'],
  recoilPx: ['Recoil', 'px', 'How far the hero is kicked back as each ring leaves.', 'Breath'],
  echoes: ['Echo fronts', undefined, 'Fainter wavefronts trailing each ring (0 to 3).', 'Rings'],
  shade: ['Refraction shade', 'opacity', 'The dark band of bent air trailing each ring and inside each ripple.', 'Rings'],
  rippleMs: ['Ripple time', 'ms', 'How long the rings of rippling air take to spread off the struck face.', 'Rings'],
  rippleReach: ['Ripple reach', '×', 'How far the ripples spread, in portrait radii.', 'Rings'],
  coneLeadMs: ['Cone lead', 'ms', 'Tier 2: how long before the shock ring the vapour cone bursts.', 'Sonic boom (Tier 2)'],
  coneMs: ['Cone life', 'ms', 'Tier 2: how long the vapour cone takes to burst out and thin away.', 'Sonic boom (Tier 2)'],
  coneReach: ['Cone reach', '×', 'Tier 2: how far the cone reaches, in hero radii.', 'Sonic boom (Tier 2)'],
  coneSpread: ['Cone spread', '×', 'Tier 2: half the cone\'s angle, in radians.', 'Sonic boom (Tier 2)'],
  coneStreaks: ['Cone streaks', undefined, 'Tier 2: fine streaks of vapour across the cone.', 'Sonic boom (Tier 2)'],
  lagMs: ['Light to thump', 'ms', 'Tier 2: the beat between the light landing and the thump (THE blow).', 'Sonic boom (Tier 2)'],
  flashAlpha: ['Flash', 'opacity', 'How bright the light and the impact flashes are.', 'Sonic boom (Tier 2)'],
  knockPx: ['Knockback', 'px', 'How far the struck portrait is pushed along the blow on the impact.', 'Camera and portraits'],
  squash: ['Squash', '×', 'How much the struck portrait squashes on the impact.', 'Camera and portraits'],
  wobbleHz: ['Wobble speed', undefined, 'Hz. How fast the struck portrait ripples after a ring lands.', 'Camera and portraits'],
  wobbleMs: ['Wobble length', 'ms', 'How long the ripple in the portrait takes to settle.', 'Camera and portraits'],
  shakeMs: ['Shudder length', 'ms', 'How long the impact shudder takes to die away.', 'Camera and portraits'],
  zoomOutMs: ['Settle back', 'ms', 'The view easing back to rest after the impact.', 'Camera and portraits'],
  reducedFadeMs: ['Reduced motion fade', 'ms', 'With reduced motion on, the numbers and total just fade over this.', 'Camera and portraits'],
  sfxBreathGain: ['breath: gain', undefined, 'The hero drawing breath (it ends on the release).', 'Sound: breath'],
  sfxBreathRate: ['breath: pitch', '×', 'Pitch of the breath.', 'Sound: breath'],
  sfxWhoompGain: ['whoomp: gain', undefined, 'The whoomp of displaced air as each ring leaves and lands.', 'Sound: whoomp'],
  sfxWhoompRate: ['whoomp: pitch', '×', 'Pitch of the whoomp.', 'Sound: whoomp'],
  sfxBoomGain: ['boom: gain', undefined, 'Tier 2: the sonic boom crack as the cone bursts.', 'Sound: boom'],
  sfxBoomRate: ['boom: pitch', '×', 'Pitch of the boom.', 'Sound: boom'],
  sfxThumpGain: ['thump: gain', undefined, 'The deep thump on the blow (Tier 2 at full weight).', 'Sound: thump'],
  sfxThumpRate: ['thump: pitch', '×', 'Pitch of the thump (lower = heavier).', 'Sound: thump'],
  sfxSmackGain: ['smack: gain', undefined, 'A soft smack on the face under the blow.', 'Sound: smack'],
  sfxSmackRate: ['smack: pitch', '×', 'Pitch of the smack.', 'Sound: smack'],
  sfxDuck: ['duck others', '×', 'Other sound buses dip to this while the attack plays (1 = no duck).', 'Sound: mix'],
};

const LEVEL_SPECS: Record<SonicLevelSuffix, RareLevelSpec> = {
  ReadyMs: ['Breath', 'ms', 'The hero drawing breath before the release. The view pushes in over this.'],
  FlightMs: ['Flight', 'ms', 'A ring crossing the board (at 1600 px; lower = faster).'],
  Rings: ['Rings', undefined, 'Pressure rings fired (the last is the blow, the rest are ticks). Tier 2 always fires one shock ring.'],
  GapMs: ['Ring gap', 'ms', 'Time between rings.'],
  Thick: ['Ring weight', '×', 'How thick and bright each ring is.'],
  Span: ['Front width', '×', 'How wide the wavefront is when it lands, in portrait radii.'],
  Swell: ['Breath swell', '×', 'How much the hero swells drawing breath.'],
  Wobble: ['Face ripple', '×', 'How hard the struck portrait ripples when a ring lands (its skew, in radians).'],
  Ripples: ['Ripples', undefined, 'Rings of rippling air off the face on the blow.'],
  Shake: ['Shudder', 'px', 'How hard the view shudders along the blow on the impact.'],
  Zoom: ['Push in', '×', 'How far the view pushes in through the breath.'],
  Punch: ['Impact punch', '×', 'Extra push on the impact before the view settles.'],
  SettleMs: ['Settle', 'ms', 'Hold after the last beat before the sequence ends.'],
  Dim: ['Dim', 'opacity', 'How far everything but the two heroes dims.'],
};

const built = rareTunerSpec({
  id: 'herosonic', // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Hero Attack: Sound Barrier (Rare)',
  store: heroSonicStore,
  defaults: HERO_SONIC_DEFAULTS,
  ranges: HERO_SONIC_RANGES,
  globals: GLOBALS,
  levels: SONIC_LEVELS,
  levelNames: { small: 'Tier 1 (shared tiers 1-2)', big: 'Tier 2 (shared tiers 3-4, knockouts)' },
  suffixes: SONIC_LEVEL_SUFFIXES,
  levelSpecs: LEVEL_SPECS,
  colors: [
    ['colorWave', 'Wave', 'The blue halo of every ring, ripple and breath.'],
    ['colorCore', 'Edge', 'The thin bright leading edge of every ring, and the flashes.'],
    ['colorShade', 'Refraction', 'The dark bent air behind each ring and inside each ripple.'],
    ['colorVapour', 'Vapour', 'Tier 2: the vapour cone.'],
    ['colorPlayer', 'Your side', 'Your total colour when YOU strike.'],
    ['colorFoe', 'Foe side', 'Their total colour when THEY strike.'],
  ],
  clipOf: {
    'Sound: breath': 'sfxBreathClip', 'Sound: whoomp': 'sfxWhoompClip', 'Sound: boom': 'sfxBoomClip', 'Sound: thump': 'sfxThumpClip',
    'Sound: smack': 'sfxSmackClip',
  },
  note: () => {
    const c = getHeroSonicConfig();
    const p = sonicPlan({ leadIn: previewLeadIn(c.previewDamage, c.previewParts), total: c.previewDamage, distance: 1600 }, c);
    return `dev · ${p.level === 'big' ? 'sonic boom' : `${p.launches.length} ring${p.launches.length === 1 ? '' : 's'}`} · impact ${Math.round(p.impactAt - p.chargeAt)} · end ${Math.round(p.endAt - p.chargeAt)} ms after the formation`;
  },
  play: (o) => playHeroSonic(o),
  verb: 'fires a ring of sound at',
  smallHint: 'its Tier 1 look, a breath and two pressure rings.',
  bigHint: 'its Tier 2 look, a sonic boom: the vapour cone, the light, then the thump.',
});

export const SPEC = built.spec;

// DEV: a console / capture-rig handle on the same player the buttons use.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __heroSonic?: unknown }).__heroSonic = { demo: built.demo };
}

export function HeroSonicTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
