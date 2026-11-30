import {
  HAND_SUMMON_DEFAULTS, HAND_SUMMON_RANGES, getHandSummonConfig, resetHandSummonConfig, setHandSummonValue,
  type HandSummonConfig,
} from './handSummonConfig';
import { previewHandSummon } from './handSummonFx';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/**
 * DEV 🃏 HAND SUMMON tuner (owner ask 2026-10-23: "put the hand summon options in a tuner for me"; the effect itself was
 * reworked 2026-11-30): every timing and size of what a minion summoned from the hand plays: the hand card's lift, the
 * light's travel, the minion forming and its landing. Live: the runtime reads the config at every launch. ▶ Preview plays it on
 * the screen as it is (the first hand card to the right-most board minion); ▶ Preview ×3 checks the stagger. Copy
 * values → paste into `handSummonConfig.ts` DEFAULTS to bake.
 */
type Key = keyof HandSummonConfig;
const ROWS: [Key, string, TunerUnit | undefined, string, string, 'toggle'?][] = [
  ['ackMs', 'Rise time', 'ms', 'How long the hand card takes to rise into its fire pose.', 'The hand card'],
  ['ackBackMs', 'Settle time', 'ms', 'How long it takes to settle back, once the light has left it.', 'The hand card'],
  ['ackLiftPx', 'Rise height', 'px', 'How far it rises toward the board (at 1080p).', 'The hand card'],
  ['ackScale', 'Swell', '×', 'How much larger it swells in the pose.', 'The hand card'],
  ['foeScale', 'Foe card swell', '×', 'How much the face-down card of the foe swells, so the source reads at its size.', 'The hand card'],
  ['rimFlash', 'Rim flash', 'opacity', 'The bright rim round the card at the top of its pose. 0 hides it.', 'The hand card'],
  ['departAt', 'Light leaves at', 'ms', 'When the card-shaped light peels off the hand card.', 'The light'],
  ['travelMs', 'Travel time', 'ms', 'How long it takes to reach the slot. The minion lands as it arrives.', 'The light'],
  ['arc', 'Path bow', '×', 'How far the path bows sideways. 0 drops straight into the slot.', 'The light'],
  ['carrierSize', 'Light size', '×', 'The travelling light against the card and token shapes it morphs between.', 'The light'],
  ['slideMs', 'Room made in', 'ms', 'How long the neighbours take to make room. The slide ends as the light arrives.', 'The landing'],
  ['settleMs', 'Pop time', 'ms', 'How long the landing pop takes to settle.', 'The landing'],
  ['popScale', 'Pop size', '×', 'The size the minion lands at before it settles.', 'The landing'],
  ['popDip', 'Pop dip', '×', 'The size it dips to on the way back.', 'The landing'],
  ['dropPx', 'Drop', 'px', 'How far it drops onto the board as it lands.', 'The landing'],
  ['landGlow', 'Impact bloom', 'opacity', 'The token-sized bloom it lands in, and the glow round it. 0 hides it.', 'The landing'],
  ['landWave', 'Ground ring', 'opacity', 'The ring at its feet. 0 hides it.', 'The landing'],
  ['landSparks', 'Sparks', undefined, 'Sparks thrown up and out. Always 0 on phones.', 'The landing'],
  ['landDust', 'Dust puffs', undefined, 'Pale dust kicked out at its feet. Always 0 on phones.', 'The landing'],
  ['sound', 'Summon sound', undefined, 'The summon sound on the landing.', 'The landing', 'toggle'],
  ['staggerMs', 'Stagger', 'ms', 'Between several minions summoned on one frame (the Shop). In combat each one is its own beat.', 'Several at once'],
];

const controls: TunerControl<Key>[] = ROWS.map(([key, label, unit, hint, group, kind]): TunerControl<Key> => {
  const [min, max, step] = HAND_SUMMON_RANGES[key];
  return kind === 'toggle'
    ? { key, label, hint, group, kind, min, max, step, onValue: 1, offValue: 0, onOffLabels: ['on', 'off'] }
    : { key, label, unit, hint, group, min, max, step };
});

export const SPEC: TunerSpec<HandSummonConfig> = {
  id: 'handsummon', // FROZEN
  title: 'Hand Summon',
  note: 'dev · live',
  read: getHandSummonConfig,
  write: (key, value) => setHandSummonValue(key, value),
  reset: resetHandSummonConfig,
  defaults: HAND_SUMMON_DEFAULTS,
  controls,
  buttonsOnTop: true,
  actions: [
    {
      label: '▶ Preview',
      hint: 'Plays it now: the first hand card to the right-most minion on the board (it re-forms in place). Needs a card in hand and a minion on the board.',
      run: () => { previewHandSummon(1); },
    },
    {
      label: '▶ Preview ×3',
      hint: 'Three at once, to judge the stagger: the first three hand cards to the three right-most minions.',
      run: () => { previewHandSummon(3); },
    },
  ],
};

export function HandSummonTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
