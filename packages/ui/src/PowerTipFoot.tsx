/**
 * THE HERO POWER TIP FOOTER (owner ask 2026-12-03, R-TEXT-POWER-TIP-FOOT-01: "improve the 'passive.' 'once per turn'
 * pill. can we bake it into the bottom of the panel?"). The usage tag that used to float as a pill under the rule (and
 * repeat as a "PASSIVE" tag beside the title) is one strip across the bottom of the panel: what KIND of power it is on
 * the left, its live STATE on the right (the turn pips for a countdown, "Used", "3 Gold", ...).
 *
 * Every hero power hover wears it: the player's main power and Void's second power (StatusBar), the foe's power in
 * combat (CombatOpponent) and the match details seat (SeatPower). Those last two know only the static power, so they
 * pass the kind alone. Static paint; the pips' own ready glow is the only thing that breathes (opacity only).
 */
import { memo } from 'react';
import type { TurnCountdown } from '@game/sim';
import { TurnPips, turnPipModel } from './TurnPips';

/** "twice per game" reads better than "2 per game" at the counts we actually use. */
const perGame = (n: number): string => `${n === 1 ? 'Once' : n === 2 ? 'Twice' : `${n} times`} per game`;

/** What kind of power this is, in a few words: the footer's left label. Never the live state. */
export function powerKindLabel(power: { passive?: boolean; oncePerGame?: boolean; maxUses?: number; usesPerTurn?: number }): string {
  if (power.passive) return 'Passive';
  if (power.oncePerGame) return 'Once per game';
  if (power.maxUses) return perGame(power.maxUses);
  if ((power.usesPerTurn ?? 1) > 1) return `${power.usesPerTurn} times per turn`;
  return 'Once per turn';
}

/** A countdown in words for the footer, beside its pips: "This turn", "Next turn", "In 3 turns", or "Unlocks ..." for a lock. */
export function countdownWords(c: TurnCountdown, lock = false): string {
  const m = turnPipModel(c);
  if (lock) return m.turnsLeft <= 1 ? 'Unlocks next turn' : `Unlocks in ${m.turnsLeft} turns`;
  return m.words; // the pips' own words: one helper, so the two can never disagree
}

export interface PowerTipFootProps {
  /** `powerKindLabel(power)`. Empty = the kind is printed in the tip's head (the two-section tip), so the footer holds
   *  live state only and is not drawn at all when there is none. */
  kind: string;
  /** A turn countdown: drawn as pips plus a few words, and it wins the right side. */
  countdown?: TurnCountdown | null;
  /** The countdown is a recharge LOCK (Gambler, Aster): the words say when it unlocks. */
  lock?: boolean;
  /** The live state when there is no countdown ("Used", "3 Gold", "+4/+4 · 3/10"). Omit when it would only repeat `kind`. */
  state?: string | null;
  /** The power's name, for the pips' aria-label. */
  name?: string;
  /** The picked Ancient's live state, AFTER the power's, in the Ancient's colour (R-HUD-POWER-COUNTERS-01). */
  ancient?: { texts: string[]; color: string } | null;
}

export const PowerTipFoot = memo(function PowerTipFoot({ kind, countdown, lock, state, name, ancient }: PowerTipFootProps) {
  const ready = !!countdown && !lock && turnPipModel(countdown).ready;
  if (!kind && !countdown && !state && !(ancient && ancient.texts.length > 0)) return null;
  return (
    <span className={`hptip-foot${ready ? ' ready' : ''}`}>
      {kind && <span className="hptip-kind">{kind}</span>}
      {/* The right side: the power's state, then the Ancient's, as one group (it wraps right-aligned). */}
      <span className="hptip-right">
        {countdown ? (
          <span className="hptip-state hptip-count">
            <TurnPips countdown={countdown} name={name} verb={lock ? 'unlocks' : 'fires'} className="hptip-pips" />
            <span className="hptip-when" aria-hidden="true">{countdownWords(countdown, lock)}</span>
          </span>
        ) : state ? <span className="hptip-state">{state}</span> : null}
        {ancient && ancient.texts.map((t) => (
          <span key={t} className="hptip-state hptip-anc" style={{ color: ancient.color }}>{t}</span>
        ))}
      </span>
    </span>
  );
});
