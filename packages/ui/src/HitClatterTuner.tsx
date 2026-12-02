import type { CombatEvent } from '@game/core';
import {
  HIT_CLATTER_DEFAULTS, HIT_CLATTER_RANGES, getHitClatterConfig, resetHitClatterConfig, setHitClatterValue, type HitClatterConfig,
} from './hitClatter/hitClatterConfig';
import { planClatter, type SlotRect } from './hitClatter/clatterPlan';
import { playMomentClatter } from './hitClatter/playMoment';
import { liveCombatSpeed } from './floatConfig';
import { addTrauma, hitTrauma } from './hitClatter/traumaShake';
import { flashStruckCard } from './hitClatter/hitFlash';
import { toStage } from './stage';
import { TunerPanel } from './TunerPanel';
import type { TunerAction, TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/**
 * DEV-only tuner for the HIT CLATTER (R-HIT-CLATTER-01): how a struck card tumbles, how far a large or massive hit's
 * aftershock runs, how long a big kill rings out before it dies, and how the hit effects grow with damage. Every dial
 * is read when a hit plays, so an edit applies to the next one. The four buttons hit the middle card of the board on
 * screen (in a fight or in the Shop) through the same path a real hit takes.
 */
const SPECS: Record<keyof HitClatterConfig, [string, TunerUnit | undefined, string, string]> = {
  tiltMin: ['Tilt, smallest hit', '°', 'How far the card tips over on the weakest hit.', 'Tumble'],
  tiltMax: ['Tilt, biggest hit', '°', 'How far it tips at 5,000 damage. Hits in between fall between the two.', 'Tumble'],
  spinMin: ['Spin, smallest hit', '°', 'How far the card twists flat on the table on the weakest hit.', 'Tumble'],
  spinMax: ['Spin, biggest hit', '°', 'How far it twists at 5,000 damage.', 'Tumble'],
  bounce: ['Pop toward you', '×', 'How much BIGGER the card gets at the top of each rock, as if it jumped up off the table toward you. 0.2 is a small hop; 0.8 nearly doubles the card on a big hit. 0 keeps it the same size.', 'Tumble'],
  perspective: ['Depth', 'px', 'Smaller makes the tilt look deeper.', 'Tumble'],

  ringMin: ['Ring-out, smallest hit', 'ms', 'How long the weakest hit keeps rattling.', 'Ring-out'],
  ringMax: ['Ring-out, biggest hit', 'ms', 'How long a 5,000 damage hit keeps rattling.', 'Ring-out'],
  rockFirst: ['First landing', undefined, 'When the thrown card first comes down flat, as a share of the ring-out. Lower lands sooner.', 'Ring-out'],
  rockGap: ['Rock length', undefined, 'How long the first rock after that landing lasts, as a share of the ring-out.', 'Ring-out'],
  rockQuicken: ['Rocks get quicker', undefined, 'How much shorter each rock is than the one before. Lower rattles to a stop faster, like a coin; 1 is an even rocking.', 'Ring-out'],
  rockFade: ['Rocks get smaller', undefined, 'How much smaller each rock is than the one before. Higher keeps the piece rocking visibly for longer.', 'Ring-out'],
  skitter: ['Skitter', undefined, 'How far each rock slides the card back and forth along the blow, as a share of its height. 0 rocks in place.', 'Ring-out'],
  rockMinMs: ['Stop rocking below', 'ms', 'A rock shorter than this is not played, so the piece just comes to rest. Raise it to cut the fast wiggle at the very end.', 'Ring-out'],
  throwTilt: ['First tip', '×', 'How far the card tips over on the very first throw, compared with the smaller rocks after it. 1 = the same as the Tilt dials; 1.5 = half as far again. It also multiplies Pop toward you on that first throw.', 'Tumble'],
  counterShare: ["Attacker's counter-blow", undefined, "How much the ATTACKER's own card reacts to the damage it takes back. The size of a swing (aftershock, shake, sounds) always comes from what the attacker dealt, never from this. 0 = the attacker does not react to it at all; 1 = it tumbles by the full damage it took.", 'Tumble'],
  blockedStrength: ['Ward-blocked hit', undefined, 'How hard a card rattles when its Ward takes the hit (0 to 1).', 'Ring-out'],

  adjacentShare: ['Large: neighbours', undefined, 'Share of a large hit (150 to 499) its two neighbours feel.', 'Aftershock'],
  waveShare: ['Massive: nearest card', undefined, 'Share of a massive hit (500+) the nearest card feels. It fades to nothing at the reach.', 'Aftershock'],
  waveReach: ['Massive: reach', undefined, 'How far a massive hit\'s aftershock runs, in card widths.', 'Aftershock'],
  waveDelayMs: ['Massive: travel time', 'ms', 'How long the wave takes to cross one card width.', 'Aftershock'],

  waitLarge: ['Death wait at 150', 'ms', 'How long a kill of 150 damage rings out before the death plays.', 'Death wait'],
  waitMassive: ['Death wait at 500', 'ms', 'The same, at 500 damage.', 'Death wait'],
  waitMax: ['Death wait at 5,000', 'ms', 'The same, at 5,000 damage and above.', 'Death wait'],

  powerSmall: ['Spark burst, small', '×', 'Size of the spark burst on the smallest hit.', 'Hit effects'],
  powerMedium: ['Spark burst at 50', '×', 'Size of the spark burst at 50 damage.', 'Hit effects'],
  powerLarge: ['Spark burst at 150', '×', 'Size at 150 damage. From here up the hit also throws its energy ring.', 'Hit effects'],
  powerMassive: ['Spark burst at 500', '×', 'Size at 500 damage.', 'Hit effects'],
  powerMax: ['Spark burst at 5,000', '×', 'Size at 5,000 damage and above. Hits in between fall between the steps.', 'Hit effects'],
  dustMedium: ['Dust, medium', '×', 'Dust on a hit of 50 to 149.', 'Hit effects'],
  dustLarge: ['Dust, large', '×', 'Dust on a hit of 150 to 499.', 'Hit effects'],
  dustMassive: ['Dust, massive', '×', 'Dust on a hit of 500 and up.', 'Hit effects'],
  thudGain: ['Massive thud', undefined, 'Loudness of the low thud under a massive hit. 0 turns it off.', 'Sound'],
  shakeOn: ['Massive shake', undefined, 'Whether a massive hit shakes the board.', 'Hit effects'],

  knockMin: ['Knock-back, smallest hit', undefined, 'How far the card is thrown back along the blow on the weakest hit, as a share of its height.', 'Impact'],
  knockMax: ['Knock-back, biggest hit', undefined, 'How far it is thrown back at 5,000 damage.', 'Impact'],
  knockMs: ['Knock-back recovery', 'ms', 'How quickly the card comes home. Lower is snappier.', 'Impact'],
  smear: ['Impact smear', undefined, 'How far the card stretches along the blow for the first instant, at full strength.', 'Impact'],
  squash: ['Impact squash', undefined, 'How flat the card is pressed at the instant of the hit, at full strength. Keep it small: a solid piece does not shrink.', 'Impact'],
  flashAlpha: ['Impact flash', 'opacity', 'The short white flash on the struck card (hits of 150 and up). 0 turns it off.', 'Impact'],
  kickPx: ['Board kick', 'px', 'How far the rows jolt along the blow on a hit of 150 or more (a massive hit kicks half as far again). 0 turns it off.', 'Board'],
  kickMs: ['Board kick length', 'ms', 'How long the jolt takes to spring back.', 'Board'],
  slamScale: ['Chips and ground slam', '×', 'Size of the stone chips a large hit throws and the ground slam under a massive one. 0 turns them off.', 'Board'],
  massiveRestMs: ['Massive rest', 'ms', 'A massive hit\'s shake, heavy impact and ground slam play at most once in this long, so a fight of nothing but massive hits still breathes. In between, a massive hit sounds like a large one. The aftershock always plays. 0 = every time.', 'Board'],
  clackGain: ['Slap loudness', undefined, 'The knock each time the struck card slaps flat again. 0 turns it off.', 'Sound'],
  clackMax: ['Slaps per hit', undefined, 'The most slaps one hit can make (a small hit always makes one, a massive one up to four).', 'Sound'],
  knockGain: ['Topple and thump', undefined, 'The piece toppling under a medium hit and the body thump under a large one.', 'Sound'],
  crashGain: ['Crash and rumble', undefined, 'The crash of pieces under a large hit, and the bigger crash and low rumble under a massive one.', 'Sound'],
  curve: ['Big-hit emphasis', undefined, 'How much harder big hits move than small ones. 1 is even; higher keeps small hits quiet and makes massive ones violent.', 'Impact'],
  puffScale: ['Slam-down dust', '×', 'The puff of dust as a card hit for 50 or more slams back onto the table. 0 turns it off.', 'Board'],

  lethalSmall: ['Death wait, small kill', 'ms', 'A kill under 50 holds this long before the death plays, so the killing blow reads first.', 'Death wait'],
  lethalMedium: ['Death wait at 50', 'ms', 'The same at 50 damage. It climbs to the 150 wait from here.', 'Death wait'],
  ringSmall: ['Energy ring, small', '×', 'The energy ring on a hit under 50, against the large ring. 0 turns it off.', 'Hit effects'],
  ringMedium: ['Energy ring, medium', '×', 'The energy ring on a hit of 50 to 149. 0 turns it off.', 'Hit effects'],
  hitFlashMin: ['Contact flash, smallest hit', 'opacity', 'The white flash on the struck card the instant it is hit, on the weakest hit. 0 turns it off.', 'Contact'],
  hitFlashMax: ['Contact flash, big hit', 'opacity', 'The same on a hit of 500 and up.', 'Contact'],
  hitFlashMs: ['Contact flash length', 'ms', 'How long the flash lasts. Keep it to a frame or two.', 'Contact'],
  traumaSmall: ['Shake, small hit', undefined, 'How much shake a hit under 50 adds (0 to 1). The board moves by the shake squared, so small values barely move it.', 'Shake'],
  traumaMedium: ['Shake at 50', undefined, 'Shake a 50 damage hit adds.', 'Shake'],
  traumaLarge: ['Shake at 150', undefined, 'Shake a 150 damage hit adds.', 'Shake'],
  traumaMassive: ['Shake at 500', undefined, 'Shake a hit of 500 and up adds.', 'Shake'],
  traumaKill: ['Shake, kill', undefined, 'Extra shake when a hit kills (more for a bigger killing blow).', 'Shake'],
  traumaSlam: ['Shake, massive slam', undefined, "Extra shake from a massive hit's ground slam (follows Massive shake and Massive rest).", 'Shake'],
  shakeMaxPx: ['Shake distance', 'px', 'How far the board moves at full shake. Hits stack, up to this.', 'Shake'],
  shakeMaxDeg: ['Shake turn', '°', 'How far the board turns at full shake.', 'Shake'],
  shakeDecay: ['Shake fade', undefined, 'How fast the shake dies away (per second). Higher is a shorter shake.', 'Shake'],
  shakeFreq: ['Shake speed', undefined, 'How fast the board jitters while it shakes (times a second).', 'Shake'],
  smackGainMin: ['Smack, small hit', '×', 'Loudness of the hit sound on the weakest hit.', 'Sound'],
  smackGainMax: ['Smack, big hit', '×', 'Loudness of the hit sound on a hit of 500 and up.', 'Sound'],
  smackRateMin: ['Smack pitch, small hit', '×', 'Pitch of the hit sound on the weakest hit. Above 1 is higher.', 'Sound'],
  smackRateMax: ['Smack pitch, big hit', '×', 'Pitch on a hit of 500 and up. Below 1 is deeper.', 'Sound'],
  smackLowGain: ['Smack low layer', '×', 'A deep second smack under a hit of 150 and up, at its loudest from 500. 0 turns it off.', 'Sound'],
  smackLowRate: ['Smack low pitch', '×', 'How deep that low layer is.', 'Sound'],
};

const ORDER = Object.keys(SPECS) as (keyof HitClatterConfig)[];

const controls: TunerControl<Extract<keyof HitClatterConfig, string>>[] = ORDER.map((key) => {
  const [label, unit, hint, group] = SPECS[key];
  const [min, max, step] = HIT_CLATTER_RANGES[key];
  if (key === 'shakeOn') {
    return { key, label, hint, group, kind: 'toggle' as const, min, max, step, onValue: 1, offValue: 0, onOffLabels: ['on', 'off'] as [string, string] };
  }
  return { key, label, unit, hint, group, min, max, step };
});

/** Every card on the board on screen: a fight's units, or the Shop's two rows. */
function boardOnScreen(): { slots: SlotRect[]; els: Map<string, Element>; slotH: number } {
  const slots: SlotRect[] = [];
  const els = new Map<string, Element>();
  let slotH = 0;
  for (const [zone, side] of [['tavern', 'enemy'], ['warband', 'player']] as const) {
    const cards = [...document.querySelectorAll(`[data-zone="${zone}"] .card[data-uid], [data-zone="${zone}"] .unit[data-uid] .card`)];
    cards.forEach((card, index) => {
      const uid = card.getAttribute('data-uid') ?? card.closest('[data-uid]')?.getAttribute('data-uid');
      if (!uid || els.has(uid)) return;
      const r = card.getBoundingClientRect();
      if (r.width < 1) return;
      slots.push({ uid, side, index, cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width });
      // The player wants the `.unit` wrapper; in the Shop there is none, so hand it the card itself.
      els.set(uid, card.closest('.unit') ?? ({ querySelector: () => card } as unknown as Element));
      slotH = Math.max(slotH, toStage(r.height));
    });
  }
  return { slots, els, slotH };
}

function testHit(amount: number): void {
  const { slots, els, slotH } = boardOnScreen();
  const row = (side: SlotRect['side']): SlotRect[] => slots.filter((s) => s.side === side);
  const targets = row('enemy').length ? row('enemy') : row('player');
  const target = targets[Math.floor(targets.length / 2)];
  if (!target) return;
  const from = row(target.side === 'enemy' ? 'player' : 'enemy');
  const source = from[Math.floor(from.length / 2)];
  const events: CombatEvent[] = [{ type: 'dmg', target: target.uid, amount, remainingHp: 1, ...(source ? { source: source.uid } : {}) }];
  // The hit's own shake and contact flash, as a real hit adds them (the clatter below adds the massive slam's).
  addTrauma(hitTrauma(amount), liveCombatSpeed());
  const struck = els.get(target.uid)?.querySelector('.card') ?? null;
  if (struck) flashStruckCard(struck.getBoundingClientRect(), amount, liveCombatSpeed());
  playMomentClatter(planClatter(events, 0, 1, slots), {
    findEl: (uid) => els.get(uid) ?? null,
    slotH, speed: liveCombatSpeed, baseDelayMs: 0, extras: true,
    rows: () => [...document.querySelectorAll('[data-zone="tavern"] .card, [data-zone="warband"] .card')],
    slotOf: (uid) => slots.find((x) => x.uid === uid) ?? null,
    onShake: () => addTrauma(getHitClatterConfig().traumaSlam, liveCombatSpeed()),
  });
}

const actions: TunerAction[] = ([['Small', 20], ['Medium', 100], ['Large', 300], ['Massive', 2000]] as const).map(([name, amount]) => ({
  label: `▶ ${name} (${amount})`,
  hint: `Hits the middle card on the board for ${amount}.`,
  run: () => testHit(amount),
}));

actions.push({ label: 'Clatter Lab', hint: 'Shows or hides a practice board of 14 cards to hit, so you can tune without being in a fight.', run: () => { void import('./hitClatter/clatterLab').then((m) => m.toggleClatterLab()); } });

export const SPEC: TunerSpec<HitClatterConfig> = {
  id: 'hitclatter',                 // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Hit Clatter',
  note: 'dev · next hit · drag',
  read: getHitClatterConfig,
  write: (key, value) => setHitClatterValue(key, value),
  reset: resetHitClatterConfig,
  defaults: HIT_CLATTER_DEFAULTS,
  controls,
  actions,
};

export function HitClatterTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
