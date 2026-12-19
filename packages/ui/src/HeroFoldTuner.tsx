import {
  FOLD_LEVELS, FOLD_TIER_SUFFIXES, HERO_FOLD_DEFAULTS, HERO_FOLD_RANGES, foldPlan, foldSlowExtraMs, getHeroFoldConfig, heroFoldStore,
  type FoldTierSuffix,
} from './heroFold/heroFoldConfig';
import { playHeroFold } from './heroFold/heroFold';
import { previewLeadIn } from './heroAttack/attackDemo';
import { rareTunerSpec, type RareGlobalSpec, type RareLevelSpec } from './heroAttack/rareTuner';
import { TunerPanel } from './TunerPanel';

/**
 * DEV tuner for the FOLD hero attack (style `fold`, an Ancient; the attack_fold cosmetic): space creases like paper, as
 * light. Four groups of per-tier dials (Tier 1 the crease snap; Tier 2 two creases; Tier 3 the crumple; Tier 4 the
 * origami), the panes, the dark, the creases, the colours and one clip / gain / pitch row per sound cue. The Play
 * buttons at the top play all four looks and the Knockout variant, in either direction, between the two real portraits.
 */
const GLOBALS: Record<string, RareGlobalSpec> = {
  previewDamage: ['Preview damage', undefined, 'The blow the You / Foe buttons use (preview only, never shipped).', 'Preview'],
  previewParts: ['Preview numbers', undefined, 'How many numbers combine in the preview (the tier plus survivors).', 'Preview'],
  tier2At: ['Tier 2 from', undefined, 'Shared damage Tier 2 (6): two creases.', 'Damage tiers'],
  tier3At: ['Tier 3 from', undefined, 'Shared damage Tier 3 (12): the crumple.', 'Damage tiers'],
  tier4At: ['Tier 4 from', undefined, 'Shared damage Tier 4 (20): the origami (a knockout always plays it).', 'Damage tiers'],
  absorbMs: ['Absorb', 'ms', 'The total sinking into the hero.', 'Ready'],
  heroPinch: ['Pinch squeeze', '×', 'How much the striker squeezes as it pinches space.', 'Ready'],
  creaseMs: ['Crease draw', 'ms', 'How long a crease takes to draw across the view.', 'Creases'],
  lineWidth: ['Line weight', '×', 'How heavy every crease line is.', 'Creases'],
  crossDeg: ['II crease angle', '°', 'Tier 2: how far each crease turns off the line of the blow.', 'Creases'],
  foldMs: ['Fold over', 'ms', 'Tiers 1 and 2: how long a pane takes to fold over the target.', 'Panes'],
  hangMs: ['Hang', 'ms', 'Tiers 1 and 2: how long it hangs folded over before it snaps back.', 'Panes'],
  snapMs: ['Snap back', 'ms', 'Tiers 1 and 2: how fast it slams flat again (the blow).', 'Panes'],
  foldOver: ['Fold depth', '×', 'How far over a pane turns (1 = flat on the other side).', 'Panes'],
  paneAlpha: ['Pane light', 'opacity', 'How bright a pane of light is.', 'Panes'],
  paneDepth: ['Pane depth', '×', 'How far a pane reaches off its crease, in portrait radii.', 'Panes'],
  paneSpan: ['Pane span', '×', 'How far a pane reaches along its crease each way, in portrait radii.', 'Panes'],
  perspective: ['Perspective', '×', 'The eye distance in pane depths (lower = the fold comes harder at you).', 'Panes'],
  voidAlpha: ['Dark', 'opacity', 'How dark the space a pane leaves goes.', 'Dark'],
  stars: ['Stars', undefined, 'How many stars show in the dark.', 'Dark'],
  crumpleMs: ['III crumple', 'ms', 'Tier 3: the space crumpling in.', 'Crumple'],
  crumpleHoldMs: ['III hold', 'ms', 'Tier 3: how long it stays crushed before the burst.', 'Crumple'],
  springMs: ['III spring back', 'ms', 'Tier 3: the facets springing back out.', 'Crumple'],
  burstLines: ['III burst lines', undefined, 'Tier 3: how many creases the starburst throws.', 'Crumple'],
  pullIn: ['Pull in', '×', 'Tiers 3 and 4: how far the struck portrait is drawn in by the crumple and the crush.', 'Crumple'],
  sheetMs: ['IV sheet appears', 'ms', 'Tier 4: the view lighting up as a sheet.', 'Origami'],
  fold1Ms: ['IV first fold', 'ms', 'Tier 4: how long the first fold takes.', 'Origami'],
  foldQuicken: ['IV quicken', '×', 'Tier 4: each next fold takes this times as long as the last.', 'Origami'],
  sheetAlpha: ['IV sheet light', 'opacity', 'Tier 4: how bright the unfolded sheet is (it brightens as it stacks).', 'Origami'],
  packetMs: ['IV packet hold', 'ms', 'Tier 4: the folded packet holding before it crushes.', 'Origami'],
  crushMs: ['IV crush', 'ms', 'Tier 4: the packet crushing to a point.', 'Origami'],
  crushTo: ['IV crush size', '×', 'Tier 4: how small the packet crushes.', 'Origami'],
  unfoldMs: ['IV snap open step', 'ms', 'Tier 4: each of the four steps of the snap open.', 'Origami'],
  gridMs: ['IV crease grid', 'ms', 'Tier 4: how long the crease grid glows after the snap open.', 'Origami'],
  slowMo: ['IV slow mo', '×', 'Tier 4: how slow the clock dips on the snap open (1 = none). A smooth ramp, never a freeze.', 'Origami'],
  slowMoMs: ['IV slow mo length', 'ms', 'Tier 4: how long the clock takes to ease back after the snap open.', 'Origami'],
  impactSize: ['Impact size', '×', 'The flashes and rings of the blow.', 'Impact'],
  knockPx: ['Knockback', 'px', 'How far the struck portrait is knocked on the impact.', 'Camera and portraits'],
  squash: ['Squash', '×', 'How much the struck portrait squashes on the impact.', 'Camera and portraits'],
  shakeMs: ['Shake length', 'ms', 'How long the impact shake takes to die away.', 'Camera and portraits'],
  zoomOutMs: ['Settle back', 'ms', 'The view easing back to rest after the impact.', 'Camera and portraits'],
  reducedFadeMs: ['Reduced motion fade', 'ms', 'With reduced motion on, the numbers and total just fade over this.', 'Camera and portraits'],
  sfxPinchGain: ['pinch: gain', undefined, 'The striker pinching space.', 'Sound: pinch'],
  sfxPinchRate: ['pinch: pitch', '×', 'Pitch of the pinch.', 'Sound: pinch'],
  sfxCreaseGain: ['crease: gain', undefined, 'A crease drawing across the view.', 'Sound: crease'],
  sfxCreaseRate: ['crease: pitch', '×', 'Pitch of the crease.', 'Sound: crease'],
  sfxFoldGain: ['fold: gain', undefined, 'A pane folding over, each fold of the origami.', 'Sound: fold'],
  sfxFoldRate: ['fold: pitch', '×', 'Pitch of the fold.', 'Sound: fold'],
  sfxWhooshGain: ['whoosh: gain', undefined, 'The air under a folding pane.', 'Sound: whoosh'],
  sfxWhooshRate: ['whoosh: pitch', '×', 'Pitch of the whoosh.', 'Sound: whoosh'],
  sfxSnapGain: ['snap: gain', undefined, 'A pane slamming flat.', 'Sound: snap'],
  sfxSnapRate: ['snap: pitch', '×', 'Pitch of the snap.', 'Sound: snap'],
  sfxThudGain: ['thud: gain', undefined, 'The weight under every snap and the snap open.', 'Sound: thud'],
  sfxThudRate: ['thud: pitch', '×', 'Pitch of the thud.', 'Sound: thud'],
  sfxImpactGain: ['impact: gain', undefined, 'The bright hit of the blow.', 'Sound: impact'],
  sfxImpactRate: ['impact: pitch', '×', 'Pitch of the impact.', 'Sound: impact'],
  sfxCrumpleGain: ['crumple: gain', undefined, 'Tier 3: space crumpling; Tier 4: the crush.', 'Sound: crumple'],
  sfxCrumpleRate: ['crumple: pitch', '×', 'Pitch of the crumple.', 'Sound: crumple'],
  sfxPullGain: ['pull: gain', undefined, 'A riser pulling in to the burst and the snap open.', 'Sound: pull'],
  sfxPullRate: ['pull: pitch', '×', 'Pitch of the pull.', 'Sound: pull'],
  sfxBurstGain: ['burst: gain', undefined, 'Tier 3: the starburst; Tier 4: under the snap open.', 'Sound: burst'],
  sfxBurstRate: ['burst: pitch', '×', 'Pitch of the burst.', 'Sound: burst'],
  sfxShimmerGain: ['shimmer: gain', undefined, 'The sheet lighting up, the crossing flare, the crease grid.', 'Sound: shimmer'],
  sfxShimmerRate: ['shimmer: pitch', '×', 'Pitch of the shimmer.', 'Sound: shimmer'],
  sfxOpenGain: ['open: gain', undefined, 'Tier 4: the sheet snapping open.', 'Sound: open'],
  sfxOpenRate: ['open: pitch', '×', 'Pitch of the snap open.', 'Sound: open'],
  sfxTailMix: ['reverb tail', undefined, 'How much reverb rings after the big hits.', 'Sound: mix'],
  sfxDuck: ['duck others', '×', 'Other sound buses dip to this while the attack plays (1 = no duck).', 'Sound: mix'],
};

const LEVEL_SPECS: Record<FoldTierSuffix, RareLevelSpec> = {
  ReadyMs: ['Ready', 'ms', 'The pinch before the first crease. The view pushes in over this.'],
  Reach: ['Reach', '×', 'The size of the panes (Tiers 1 and 2) or the crumple (Tier 3). Tier 4 folds the whole view.'],
  Shake: ['Shake', 'px', 'How hard the view shakes on the impact.'],
  Zoom: ['Push in', '×', 'How far the view pushes in through the ready.'],
  Push: ['Travel push', '×', 'How far the view keeps pushing in until the impact.'],
  Punch: ['Impact punch', '×', 'Extra push on the impact.'],
  SettleMs: ['Settle', 'ms', 'After the impact before the sequence ends.'],
  Dim: ['Dim', 'opacity', 'How far everything but the two heroes dims.'],
};

const built = rareTunerSpec({
  id: 'herofold', // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Hero Attack: Fold (Ancient)',
  store: heroFoldStore,
  defaults: HERO_FOLD_DEFAULTS,
  ranges: HERO_FOLD_RANGES,
  globals: GLOBALS,
  levels: FOLD_LEVELS,
  levelNames: { t1: 'Tier 1 (crease snap)', t2: 'Tier 2 (two creases)', t3: 'Tier 3 (crumple)', t4: 'Tier 4 (origami)' },
  suffixes: FOLD_TIER_SUFFIXES,
  levelSpecs: LEVEL_SPECS,
  colors: [
    ['colorCrease', 'Crease', 'The warm glow of every crease and the front of a pane.'],
    ['colorCore', 'Crease core', 'The bright thread down the middle of a crease.'],
    ['colorEdge', 'Lit edge', 'The free edge of a folding pane, the crease heads, the cool facets.'],
    ['colorBack', 'Back face', 'The tone of a pane seen from behind, and the crush glow.'],
    ['colorVoid', 'Dark', 'The space a pane leaves.'],
    ['colorStar', 'Stars', 'The stars in the dark.'],
    ['colorPlayer', 'Your side', 'Your total colour when YOU strike.'],
    ['colorFoe', 'Foe side', 'Their total colour when THEY strike.'],
  ],
  clipOf: {
    'Sound: pinch': 'sfxPinchClip', 'Sound: crease': 'sfxCreaseClip', 'Sound: fold': 'sfxFoldClip', 'Sound: whoosh': 'sfxWhooshClip',
    'Sound: snap': 'sfxSnapClip', 'Sound: thud': 'sfxThudClip', 'Sound: impact': 'sfxImpactClip', 'Sound: crumple': 'sfxCrumpleClip',
    'Sound: pull': 'sfxPullClip', 'Sound: burst': 'sfxBurstClip', 'Sound: shimmer': 'sfxShimmerClip', 'Sound: open': 'sfxOpenClip',
  },
  note: () => {
    const c = getHeroFoldConfig();
    const p = foldPlan({ leadIn: previewLeadIn(c.previewDamage, c.previewParts), total: c.previewDamage, distance: 1600 }, c);
    return `dev · tier ${p.tier} · ${p.kind} · impact ${Math.round(p.impactAt - p.chargeAt)} · end ${Math.round(p.endAt - p.chargeAt + foldSlowExtraMs(p))} ms after the formation`;
  },
  play: (o) => playHeroFold(o),
  verb: 'folds space over',
  smallHint: 'a crease snaps across the target.',
  bigHint: 'the whole view folds onto the target and snaps open.',
  tierHints: [
    'Tier 1: a crease draws across the target; a pane of light folds over it and snaps back.',
    'Tier 2: two creases cross over the target; a pane folds over each in turn; the blow lands where they meet.',
    'Tier 3: the space round the target crumples in over a dark starry hole, then springs back as a starburst of creases.',
    'Tier 4: the whole view folds onto the target four times, crushes into a packet, then snaps open and leaves a glowing crease grid.',
  ],
  knockoutHint: 'Tier 4 with the Ancient prism on the snap open and the crease grid, a bigger shake, a deeper slow-mo dip and the KO sting.',
});

export const SPEC = built.spec;

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __heroFold?: unknown }).__heroFold = { demo: built.demo };
}

export function HeroFoldTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
