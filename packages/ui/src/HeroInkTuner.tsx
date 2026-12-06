import {
  INK_LOOKS, INK_LOOK_SUFFIXES, HERO_INK_DEFAULTS, HERO_INK_RANGES, getHeroInkConfig, heroInkStore, inkPlan,
  type InkLookSuffix,
} from './heroInk/heroInkConfig';
import { playHeroInk } from './heroInk/heroInk';
import { previewLeadIn } from './heroAttack/attackDemo';
import { rareTunerSpec, type RareGlobalSpec, type RareLevelSpec } from './heroAttack/rareTuner';
import { TunerPanel } from './TunerPanel';

/**
 * DEV tuner for the INKSTROKE hero attack (a Rare, built 2026-12-06 from the approved motion sketch). Two groups of
 * per-look dials: Look 1 (shared tiers 1-2, two strokes cross in an X) and Look 2 (Tiers 3-4 and every knockout: the
 * strokes, the ink flood, the white cut and the shatter). The Play buttons run the real runner between the two real
 * portraits, in either direction.
 */
const GLOBALS: Record<string, RareGlobalSpec> = {
  previewDamage: ['Preview damage', undefined, 'The blow the You / Foe buttons use (preview only, never shipped).', 'Preview'],
  previewParts: ['Preview numbers', undefined, 'How many numbers combine in the preview (the tier plus survivors).', 'Preview'],
  tier2At: ['Tier 2 from', undefined, 'Shared damage tier 2 (6). Look 1 still plays here.', 'Damage tiers'],
  tier3At: ['Tier 3 from', undefined, 'Shared damage tier 3 (12): from here Look 2 plays (the flood and the shatter).', 'Damage tiers'],
  tier4At: ['Tier 4 from', undefined, 'Shared damage tier 4 (20). Look 2 (a knockout always plays it).', 'Damage tiers'],
  absorbMs: ['Absorb', 'ms', 'The total sinking into the striker.', 'Gather'],
  heroSwell: ['Hero swell', '×', 'How much the striker swells as the ink gathers.', 'Gather'],
  recoilPx: ['Recoil', 'px', 'How far the striker kicks back as the bead leaves.', 'Gather'],
  gatherDrops: ['Gather drops', undefined, 'Ink drops that spiral into the bead (0 = none).', 'Gather'],
  beadPx: ['Bead size', 'px', 'The ink bead that gathers and streaks to the target.', 'Gather'],
  beadBow: ['Bead arc', '×', 'How much the bead bows on its way (a fraction of the distance).', 'Gather'],
  bleed: ['Violet bleed', 'opacity', 'The violet light bleeding round the ink strokes.', 'Strokes'],
  inkFadeMs: ['Ink fade', 'ms', 'How long the black ink takes to fade away.', 'Strokes'],
  floodDelayMs: ['Flood delay', 'ms', 'Look 2: the gap between the second stroke and the ink starting to bloom.', 'Flood (Look 2)'],
  floodMs: ['Flood', 'ms', 'Look 2: from the first bloom to the portrait soaked black.', 'Flood (Look 2)'],
  blooms: ['Blooms', undefined, 'Look 2: ink blooms that seep in from the strokes and between them.', 'Flood (Look 2)'],
  soakHoldMs: ['Soak hold', 'ms', 'Look 2: how long the black portrait holds before the white cut.', 'Flood (Look 2)'],
  tremblePx: ['Tremble', 'px', 'Look 2: how hard the soaked portrait trembles before the cut.', 'Flood (Look 2)'],
  cutMs: ['Cut', 'ms', 'Look 2: the white stroke cutting through the ink.', 'Cut and shatter (Look 2)'],
  cutLen: ['Cut length', '×', 'Look 2: the white stroke\'s length, in portrait radii.', 'Cut and shatter (Look 2)'],
  cutWidth: ['Cut width', '×', 'Look 2: the white needle\'s band, as a fraction of an ink stroke (its hot core is a thin line inside it).', 'Cut and shatter (Look 2)'],
  shatterGapMs: ['Shatter gap', 'ms', 'Look 2: the beat between the cut and the shatter (the blow lands on the shatter).', 'Cut and shatter (Look 2)'],
  slivers: ['Slivers', undefined, 'Look 2: glassy ink slivers the soaked skin breaks into.', 'Cut and shatter (Look 2)'],
  sliverSpeed: ['Sliver speed', undefined, 'px/s. Look 2: how hard the slivers fly apart.', 'Cut and shatter (Look 2)'],
  smoke: ['Ink smoke', undefined, 'Look 2: puffs of ink smoke where the skin breaks.', 'Cut and shatter (Look 2)'],
  knockPx: ['Knockback', 'px', 'How far the struck portrait is knocked back on the impact.', 'Camera and portraits'],
  squash: ['Squash', '×', 'How much the struck portrait squashes on the impact.', 'Camera and portraits'],
  shakeMs: ['Shake length', 'ms', 'How long the impact shake takes to die away.', 'Camera and portraits'],
  zoomOutMs: ['Settle back', 'ms', 'The view easing back to rest after the impact.', 'Camera and portraits'],
  reducedFadeMs: ['Reduced motion fade', 'ms', 'With reduced motion on, the numbers and total just fade over this.', 'Camera and portraits'],
  sfxGatherGain: ['gather: gain', undefined, 'A reversed wet swell as the ink gathers (it ends on the bead\'s launch).', 'Sound: gather'],
  sfxGatherRate: ['gather: pitch', '×', 'Pitch of the gather.', 'Sound: gather'],
  sfxBeadGain: ['bead: gain', undefined, 'The whoosh of the bead leaving.', 'Sound: bead'],
  sfxBeadRate: ['bead: pitch', '×', 'Pitch of the whoosh.', 'Sound: bead'],
  sfxBrushGain: ['brush: gain', undefined, 'The wet papery swish of each brushstroke.', 'Sound: brush'],
  sfxBrushRate: ['brush: pitch', '×', 'Pitch of the first stroke (the second is a step higher).', 'Sound: brush'],
  sfxSplatGain: ['splat: gain', undefined, 'The ink splat as a stroke lands.', 'Sound: splat'],
  sfxSplatRate: ['splat: pitch', '×', 'Pitch of the splat.', 'Sound: splat'],
  sfxFloodGain: ['flood: gain', undefined, 'Look 2: the ink blooming into the portrait.', 'Sound: flood'],
  sfxFloodRate: ['flood: pitch', '×', 'Pitch of the flood.', 'Sound: flood'],
  sfxCutGain: ['cut: gain', undefined, 'Look 2: the white stroke cutting through.', 'Sound: cut'],
  sfxCutRate: ['cut: pitch', '×', 'Pitch of the cut.', 'Sound: cut'],
  sfxShatterGain: ['shatter: gain', undefined, 'Look 2: the ink skin shattering (the blow).', 'Sound: shatter'],
  sfxShatterRate: ['shatter: pitch', '×', 'Pitch of the shatter.', 'Sound: shatter'],
  sfxImpactGain: ['impact: gain', undefined, 'A punch under the impact.', 'Sound: impact'],
  sfxImpactRate: ['impact: pitch', '×', 'Pitch of the punch.', 'Sound: impact'],
  sfxDuck: ['duck others', '×', 'Other sound buses dip to this while the attack plays (1 = no duck).', 'Sound: mix'],
};

const LEVEL_SPECS: Record<InkLookSuffix, RareLevelSpec> = {
  ReadyMs: ['Gather', 'ms', 'The ink gathering at the striker. The view pushes in over this.'],
  BeadMs: ['Bead flight', 'ms', 'The bead crossing the board (at 1600 px; lower = faster).'],
  StrokeMs: ['Stroke', 'ms', 'How long the brush takes to draw one stroke.'],
  StrokeGap: ['Stroke gap', 'ms', 'From the first stroke starting to the second starting.'],
  StrokeLen: ['Stroke length', '×', 'A stroke\'s length, in portrait radii.'],
  StrokeWidth: ['Stroke width', '×', 'A stroke\'s width (1 = about a third of a portrait radius at the swell).'],
  Drops: ['Spatter', undefined, 'Ink drops flung off the end of each stroke.'],
  LingerMs: ['Ink linger', 'ms', 'How long the ink sits after the blow before it fades (Look 2: after the soak).'],
  Shake: ['Shake', 'px', 'How hard the view shakes on the impact.'],
  Zoom: ['Push in', '×', 'How far the view pushes in through the gather.'],
  Punch: ['Impact punch', '×', 'Extra push on the impact before the view settles.'],
  SettleMs: ['Settle', 'ms', 'Hold after the impact before the sequence ends.'],
  Dim: ['Dim', 'opacity', 'How far everything but the two heroes dims.'],
};

const built = rareTunerSpec({
  id: 'heroink', // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Hero Attack: Inkstroke (Rare)',
  store: heroInkStore,
  defaults: HERO_INK_DEFAULTS,
  ranges: HERO_INK_RANGES,
  globals: GLOBALS,
  levels: INK_LOOKS,
  levelNames: { cross: 'Look 1 (shared tiers 1-2)', flood: 'Look 2 (shared tiers 3-4, knockouts)' },
  suffixes: INK_LOOK_SUFFIXES,
  levelSpecs: LEVEL_SPECS,
  colors: [
    ['colorInk', 'Ink', 'The bead\'s dark trail.'],
    ['colorViolet', 'Violet', 'The light bleeding round the ink, the blooms\' edges and the flashes.'],
    ['colorLight', 'Light', 'The rings and the soaked portrait\'s rim.'],
    ['colorCut', 'Cut', 'Look 2: the white stroke and the shatter\'s flash.'],
    ['colorPlayer', 'Your side', 'Your total colour when YOU strike.'],
    ['colorFoe', 'Foe side', 'Their total colour when THEY strike.'],
  ],
  clipOf: {
    'Sound: gather': 'sfxGatherClip', 'Sound: bead': 'sfxBeadClip', 'Sound: brush': 'sfxBrushClip', 'Sound: splat': 'sfxSplatClip',
    'Sound: flood': 'sfxFloodClip', 'Sound: cut': 'sfxCutClip', 'Sound: shatter': 'sfxShatterClip', 'Sound: impact': 'sfxImpactClip',
  },
  note: () => {
    const c = getHeroInkConfig();
    const p = inkPlan({ leadIn: previewLeadIn(c.previewDamage, c.previewParts), total: c.previewDamage, distance: 1600 }, c);
    return `dev · ${p.look === 'flood' ? 'Look 2 (flood)' : 'Look 1 (cross)'} · impact ${Math.round(p.impactAt - p.chargeAt)} · end ${Math.round(p.endAt - p.chargeAt)} ms after the formation`;
  },
  play: (o) => playHeroInk(o),
  verb: 'slashes ink across',
  smallHint: 'Look 1, two brushstrokes cross in an X.',
  bigHint: 'Look 2, the ink floods the portrait black, a white stroke cuts it and it shatters.',
});

export const SPEC = built.spec;

// DEV: a console / capture-rig handle on the same player the buttons use.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __heroInk?: unknown }).__heroInk = { demo: built.demo };
}

export function HeroInkTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
