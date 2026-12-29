import {
  DUOS_PASS_DEFAULTS, DUOS_PASS_RANGES, getDuosPassConfig, resetDuosPassConfig, setDuosPassValue,
  type DuosPassConfig,
} from './duosPassConfig';
import { previewArrival, previewDrop } from './passLob';
import { TunerPanel } from '../TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from '../tunerSchema';

/**
 * DEV ✈ DUOS PASS tuner (owner 2026-10-26: "can you make it look more like magic/pixi stream and then a coalesce in
 * hand?"): the pass's timings, the stream's speed, the coin and the portrait pop, on both screens
 * (`duosPassConfig.ts`). Live: the runtime reads the config at every pass. The stream itself is `duos-pass-send` /
 * `duos-pass-arrive` in `moveFx/handLooks.ts`; the card's dissolve and coalesce are their own tuners. ▶ Send plays the
 * send from your first hand card (a copy dissolves; nothing is passed); ▶ Arrive plays the arrival onto your first hand
 * card. Copy values, paste into `duosPassConfig.ts` DEFAULTS to bake. R-DUOS-PASS-05.
 */
type Key = keyof DuosPassConfig;
const ROWS: [Key, string, TunerUnit | undefined, string, string][] = [
  ['sendFadeMs', 'Card fade', 'ms', 'How long the card you let go of takes to fade while its plate dissolves.', 'Sending'],
  ['sendFadeScale', 'Card shrink', '×', 'How small it gets as it fades.', 'Sending'],
  ['streamDelay', 'Stream leaves at', 'ms', 'When the stream leaves the dissolving card, after you let go.', 'Sending'],
  ['streamFromY', 'Stream starts above', '×', 'How far above the card centre the stream starts, as a share of the plate height.', 'Sending'],
  ['sendSpeed', 'Stream speed', '×', "The send stream's speed (1 = as approved).", 'Sending'],
  ['coinDelay', 'Coin delay', 'ms', 'How long after you let go the coin leaves your Gold.', 'The coin'],
  ['coinMs', 'Coin flight', 'ms', "The coin's own flight time.", 'The coin'],
  ['coinArc', 'Coin arc', '×', 'Its arc height, as a share of the distance.', 'The coin'],
  ['coinEnd', 'Coin size at the end', '×', 'How small it is as it goes in.', 'The coin'],
  ['catchScale', 'Pop size', '×', 'How much the portrait swells as the stream lands in it (or leaves it).', 'The portrait'],
  ['catchMs', 'Pop time', 'ms', "How long the portrait's pop lasts.", 'The portrait'],
  ['recvSpeed', 'Stream speed', '×', "The arrival stream's speed (1 = as approved).", 'Arriving'],
  ['coalesceLead', 'Coalesce lead', 'ms', 'How long before the stream lands the card starts to coalesce in your hand.', 'Arriving'],
];

const controls: TunerControl<Key>[] = ROWS.map(([key, label, unit, hint, group]): TunerControl<Key> => {
  const [min, max, step] = DUOS_PASS_RANGES[key];
  return { key, label, unit, hint, group, min, max, step };
});

export const SPEC: TunerSpec<DuosPassConfig> = {
  id: 'duospass', // FROZEN
  title: 'Duos Pass',
  note: 'dev · live',
  read: getDuosPassConfig,
  write: (key, value) => setDuosPassValue(key, value),
  reset: resetDuosPassConfig,
  defaults: DUOS_PASS_DEFAULTS,
  controls,
  buttonsOnTop: true,
  actions: [
    { label: '▶ Send', hint: "Plays the send from your first hand card into your teammate's portrait (a copy dissolves; nothing is passed). Needs a Duos match and a card in hand.", run: () => { previewDrop(); } },
    { label: '▶ Arrive', hint: "Plays the arrival from your teammate's portrait onto your first hand card.", run: () => { previewArrival(); } },
  ],
};

export function DuosPassTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
