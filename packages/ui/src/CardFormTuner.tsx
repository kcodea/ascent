import { BUILDS, formPace, type Moment, setFormPace } from './cardForm/formConfig';
import { burnEndMs, burnHeld, formCard, holdCard } from './cardForm/formFx';
import { copyFlat, type Flat, flatOf, listBuilds, MOMENTS, PARTS, resetFlat, setFlat, shipped } from './cardForm/formTune';
import { replayLastFall } from './freeFall';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec } from './tunerSchema';

/**
 * DEV-only builder for how cards form and burn away (R-FX-COALESCE-01), Mike 2026-12-30: "whats the quickest way to test and edit in a dev
 * server? can you write the tuner there?" The same moments, parts, words and units as his "Card in, card out" page. Live on the next card, or
 * on "Play it again".
 */
interface Shown { moment: string; pace: number; from: string; [k: string]: string | number }
type Control = TunerControl<Extract<keyof Shown, string>>;
const NAMES = Object.fromEntries(MOMENTS), IDS = MOMENTS.map(([m]) => m), PICK = 'Pick one';
let moment: Moment = 'drop';

function controls(): Control[] {
  const f = flatOf(moment), out: Control[] = [
    { key: 'moment', label: 'Moment', kind: 'select', options: IDS, optionLabels: NAMES, hint: 'Which moment you are changing. Everything below is only for this one.', min: 0, max: 0, step: 1 },
    { key: 'from', label: 'Copy a build from', kind: 'select', options: [PICK, ...IDS.filter((m) => m !== moment)], optionLabels: NAMES, hint: 'Gives this moment the build of another one. Reset brings back what ships.', min: 0, max: 0, step: 1 },
    { key: 'pace', label: 'Slow motion', unit: '%', hint: 'Slows every card effect and the drop, to look closely. It goes back to 100 when the page reloads.', min: 10, max: 100, step: 5 },
    { key: 'way', label: 'Center outward', kind: 'toggle', onValue: 1, offValue: 0, group: 'Picture', hint: 'On, the middle of the card comes or goes first. Off, the edges do.', min: 0, max: 1, step: 1 },
    { key: 'edge', label: 'Edge light', unit: '%', group: 'Picture', hint: 'How bright the burning edge is. At 0 there is no lit edge.', min: 0, max: 200, step: 5 },
    { key: 'body', label: 'Effect size', unit: '%', group: 'Picture', hint: 'How big a card the glow, smoke and specks come off. 100 is the real card.', min: 40, max: 150, step: 5 },
    { key: 'art', label: 'Art starts', unit: 'ms', group: 'Picture', hint: 'When the picture starts to come or go.', min: 0, max: 600, step: 5 },
    { key: 'artMs', label: 'Art fade', unit: 'ms', group: 'Picture', hint: 'How long the picture takes to come or go.', min: 10, max: 800, step: 5 },
    { key: 'speed', label: 'Overall speed', unit: '%', group: 'Picture', hint: 'How fast all of it plays.', min: 40, max: 250, step: 5 },
  ];
  for (const p of PARTS) {
    out.push({ key: p.key, label: `${p.name} on`, kind: 'toggle', onValue: 1, offValue: 0, group: p.name, hint: p.what, min: 0, max: 1, step: 1 });
    if (f[p.key]) for (const [k, label, min, max, unit] of p.dials) out.push({ key: `${p.key}.${k}`, label, unit, group: p.name, min, max, step: 5, hint: k === 'end' ? 'When it is completely gone. At 0 it ends by itself.' : k === 'fade' ? 'How long it dims before its end.' : p.what });
  }
  return out;
}

/** Show the moment on a card of the hand (a drop: the last one again). */
function play(): void {
  if (moment === 'drop' && replayLastFall()) return;
  const cards = document.querySelectorAll<HTMLElement>('[data-zone="hand"] .card[data-uid]'), el = cards[cards.length >> 1];
  if (!el) return;
  if (['hand', 'reward', 'turn'].includes(moment)) { formCard(el, moment); return; }
  const held = holdCard(el);
  if (!held) return;
  // The card itself steps aside while its copy burns. A pass then comes in where it left.
  el.style.setProperty('opacity', '0', 'important');
  burnHeld(held, moment);
  window.setTimeout(() => { el.style.removeProperty('opacity'); if (moment === 'pass') formCard(el, 'pass'); }, burnEndMs(moment) + 150);
}

export const SPEC: TunerSpec<Shown> = {
  id: 'cardform', // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Card Effects',
  note: 'dev · next card',
  read: () => ({ ...flatOf(moment), moment, from: PICK, pace: Math.round(formPace() * 100) }),
  write: (key, value) => { if (key === 'pace') setFormPace(value / 100); else setFlat(moment, key, value); },
  writeColor: (key, value) => { if (!(value in BUILDS)) return; if (key === 'moment') moment = value as Moment; else if (key === 'from') copyFlat(value as Moment, moment); },
  reset: () => { resetFlat(moment); },
  get defaults(): Shown { return { ...(shipped[moment] as Flat), moment, from: PICK, pace: 100 }; },
  get controls(): Control[] { return controls(); },
  buttonsSticky: true,
  copy: listBuilds,
  copyLabel: 'Copy my builds',
  actions: [{ label: 'Play it again', hint: 'A minion drop: your last one again, so play a minion first. Any other moment plays on the middle card of your hand.', run: play }],
};
/** For "Reset all tuners": every moment, not only the one on show. */
export const ALL_MOMENTS: TunerSpec<Shown> = { ...SPEC, reset: () => { for (const m of IDS) resetFlat(m); setFormPace(1); } };

export function CardFormTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
