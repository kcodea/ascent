import { FALL_RANGES, FREE_FALL, getFallConfig, resetFallConfig, setFallValue, type FallConfig } from './freeFallMotion';
import { freeFallOn, replayLastFall, setFreeFallOn } from './freeFall';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/**
 * DEV-only tuner for the FREE FALL of a minion played from the hand (R-PLAY-FREE-FALL-01). Every value applies to the
 * next drop, or to "Drop it again", which repeats the last one from the same spot with the same throw.
 *
 * Shares show as percentages, as they did in the "Free fall drop" preview the owner tuned it in; the config itself
 * keeps them as fractions. The defaults are what ships.
 */
type Key = Extract<keyof FallConfig, string>;
const PERCENT = new Set<Key>(['height', 'tiltStart', 'throw', 'pull', 'brake', 'press', 'speed']);
const shown = (c: FallConfig): FallConfig => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, PERCENT.has(k as Key) ? Math.round(v * 1000) / 10 : v])) as unknown as FallConfig;

/** `[label, unit, hint, group]` per key. Declaration order is render order. */
const SPECS: Record<Key, [string, TunerUnit, string, string]> = {
  hangMs:     ['Hang', 'ms', 'How long it hangs in the air after you let go. The card burns off just after this ends.', 'Timing'],
  fallMs:     ['Fall time', 'ms', 'From the end of the hang to touchdown. The thump and the dust start on touchdown.', 'Timing'],
  playMs:     ['On-play effect', 'ms', 'How long after you let go its Shout and everything else the play sets off starts. The landing is Hang plus Fall time.', 'Timing'],
  grabMs:     ['Sell window opens', 'ms', 'How long after you let go you can grab it again, to sell or move it. Below the landing (Hang plus Fall time) you can grab it in the air.', 'Timing'],
  rapidMs:    ['Fast play drop', 'ms', 'Switched off for now (FAST_DROP_ON): the whole drop when you play cards quickly, with no hang and no Coalesce.', 'Timing'],
  height:     ['Height', '%', 'How much it swells toward you while it hangs.', 'Look'],
  shadow:     ['Shadow distance', 'px', 'How far off its shadow sits while it hangs. Further reads as higher.', 'Look'],
  tilt:       ['Tilt', '°', 'Above 0 the top lifts toward you. Below 0 the top dips away.', 'Look'],
  tiltStart:  ['Tilt start', '%', 'When the tilt starts, as a share of the hang.', 'Look'],
  sideLift:   ['Side lift', '°', 'How far the side it moves toward lifts while it hangs.', 'Look'],
  throw:      ['Throw', '%', 'How much of your hand speed it keeps. 0 is off.', 'Movement'],
  pull:       ['Slot pull', '%', 'How strongly the slot draws it in while it hangs. Higher ends closer to straight above the slot.', 'Movement'],
  brakePast:  ['Brake point', 'px', 'Thrown up from below the slot: how far past the slot it goes before it brakes.', 'Movement'],
  brake:      ['Brake strength', '%', 'How hard it slows past that point.', 'Movement'],
  press:      ['Landing press', '%', 'The small squash as it hits.', 'Landing'],
  pressMs:    ['Press length', 'ms', 'How long the squash takes.', 'Landing'],
  speed:      ['Playback speed', '%', 'Slow motion for judging the motion. It always ships at 100.', 'Preview'],
};

const controls: TunerControl<Key>[] = (Object.keys(SPECS) as Key[]).map((key) => {
  const [label, unit, hint, group] = SPECS[key], k = PERCENT.has(key) ? 100 : 1, [min, max, step] = FALL_RANGES[key];
  return { key, label, unit, hint, group, min: min * k, max: max * k, step: step * k };
});

export const SPEC: TunerSpec<FallConfig> = {
  id: 'freefall', // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Free Fall',
  note: 'dev · next drop',
  read: () => shown(getFallConfig()),
  write: (key, value) => setFallValue(key, PERCENT.has(key) ? value / 100 : value),
  reset: resetFallConfig,
  defaults: shown(FREE_FALL),
  controls,
  buttonsSticky: true,
  actions: [{ label: 'Drop on / off', hint: 'This turns the drop off or on until you reload, to compare it with the old slide.', run: () => { setFreeFallOn(!freeFallOn()); } }, { label: 'Drop it again', hint: 'Repeats your last drop from the same spot, with the same throw, its Shout effect included. Play a minion first.', run: () => { replayLastFall(); } }],
};

export function FreeFallTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
