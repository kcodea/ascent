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
  ['ackMs', 'Rise time', 'ms', 'How long the hand card takes to rise into its fire pose. Its glow flares at the top.', 'The hand card'],
  ['ackBackMs', 'Drop time', 'ms', 'How long it takes to drop back after the minion lands. It holds the pose until then.', 'The hand card'],
  ['ackLiftPx', 'Rise height', 'px', 'How far it rises toward the board (at 1080p).', 'The hand card'],
  ['ackScale', 'Swell', '×', 'How much larger your hand card swells in the pose.', 'The hand card'],
  ['foeScale', 'Foe card swell', '×', 'How much the face-down card of the foe swells at first.', 'The hand card'],
  ['foeHold', 'Foe card hold', '×', 'The size it settles to and holds until the impact.', 'The hand card'],
  ['rimFlash', 'Glow', 'opacity', 'The glow hugging the hand card at the top of its pose. 0 hides it.', 'The hand card'],
  ['peelMs', 'Peel time', 'ms', 'How long the card-shaped light takes to lift off the hand card.', 'The throw'],
  ['departAt', 'Throw at', 'ms', 'When the throw starts, after the hand card starts to rise.', 'The throw'],
  ['travelMs', 'Throw time', 'ms', 'How long the throw takes. The minion lands as it arrives.', 'The throw'],
  ['arcPx', 'Bow', 'px', 'How far the throw bows sideways.', 'The throw'],
  ['carrierSize', 'Light size', '×', 'The travelling light against the card and token shapes it morphs between.', 'The throw'],
  ['slideMs', 'Room made in', 'ms', 'How long the neighbours take to make room. The slide ends on the impact.', 'The landing'],
  ['settleMs', 'Pop time', 'ms', 'How long the landing pop takes to settle.', 'The landing'],
  ['popFrom', 'Cut in at', '×', 'The size the minion is cut in at, under the flash.', 'The landing'],
  ['popScale', 'Pop peak', '×', 'The size it springs up to, two frames later.', 'The landing'],
  ['popDip', 'Pop dip', '×', 'The size it dips to on the way back.', 'The landing'],
  ['dropPx', 'Drop', 'px', 'How far it drops onto the board as it lands.', 'The landing'],
  ['nudgePx', 'Nudge', 'px', 'How far the impact nudges the neighbours away.', 'The landing'],
  ['landGlow', 'Flash', 'opacity', 'The impact flash and its rays. 0 hides them.', 'The landing'],
  ['landWave', 'Ground rings', 'opacity', 'The two rings at its feet. 0 hides them.', 'The landing'],
  ['landSparks', 'Sparks', undefined, 'Sparks thrown out round it. Always 0 on phones.', 'The landing'],
  ['landDust', 'Dust puffs', undefined, 'Dust kicked out at its feet. Always 0 on phones.', 'The landing'],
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
