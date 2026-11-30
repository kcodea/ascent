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
  ['ackMs', 'Lift time', 'ms', 'How long the hand card takes to lift.', 'The hand card'],
  ['ackBackMs', 'Settle time', 'ms', 'How long it takes to settle back into the hand.', 'The hand card'],
  ['ackLift', 'Lift height', '×', 'How far it lifts toward the board, as a share of the card height.', 'The hand card'],
  ['ackScale', 'Lift swell', '×', 'How much larger it swells at the top of the lift.', 'The hand card'],
  ['departAt', 'Light leaves at', 'ms', 'When the streak of light leaves the hand card, after the lift starts.', 'The light'],
  ['travelMs', 'Travel time', 'ms', 'How long the light takes to reach the board slot. The minion starts to form as it arrives.', 'The light'],
  ['arc', 'Path bow', '×', 'How far the path bows sideways, as a share of the distance. 0 is a straight line.', 'The light'],
  ['streakSize', 'Light size', '×', 'The size of the streak, against the board card width.', 'The light'],
  ['settleMs', 'Form time', 'ms', 'How long the minion takes to form and settle. It is solid early, as it comes out of the landing flash.', 'The minion forms'],
  ['formFrom', 'Starts at size', '×', 'How small the minion is as it starts to form.', 'The minion forms'],
  ['overshoot', 'Overshoot', '×', 'The one slight overshoot it eases back from. 1 = none.', 'The minion forms'],
  ['landGlow', 'Light behind the card', 'opacity', 'The light behind the minion as it lands. 0 hides it.', 'Landing'],
  ['landWave', 'Ground wave', 'opacity', 'The low wave under the minion as it lands. 0 hides it.', 'Landing'],
  ['landSparks', 'Sparks', undefined, 'Sparks off the landing. Always 0 on phones.', 'Landing'],
  ['landDust', 'Dust puffs', undefined, 'Pale dust pushed out along the ground. Always 0 on phones.', 'Landing'],
  ['sound', 'Summon sound', undefined, 'The summon sound on the landing.', 'Landing', 'toggle'],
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
