import { memo, type CSSProperties } from 'react';

/**
 * HAND METER (owner ask 2026-12-02): a segmented strip under the board frame's bottom edge, one segment per hand slot,
 * filling left to right as cards enter the hand. It warms as room runs out so a player sees "almost full" before a
 * grant fizzles: calm blue, then yellow (3 slots left), orange (2 and 1), red only when full, the glow getting brighter each step.
 *
 * Drawn INSIDE the shop `.boardbg` so it reads the board art's own geometry vars (`--_board-*`) and sits on the
 * painted frame at any zoom / grow / window size (see `.handmeter` in styles.css). Board furniture: no pointer events,
 * aria-hidden with the board. Pure props, memoized, so a Recruit render that leaves the count alone costs nothing.
 */
export type HandMeterLevel = 'calm' | 'warn' | 'high' | 'crit' | 'full';

/** The warning level for `count` cards held against a cap of `cap` slots, by slots LEFT (so the 20-slot rune turn
 *  warms at the same distance from its limit as the normal 10). */
export function handMeterLevel(count: number, cap: number): HandMeterLevel {
  const room = cap - count;
  if (room <= 0) return 'full';
  if (room === 1) return 'crit';
  if (room === 2) return 'high';
  if (room === 3) return 'warn';
  return 'calm';
}

export const HandMeter = memo(function HandMeter({ count, cap }: { count: number; cap: number }) {
  const slots = Math.max(1, cap);
  const filled = Math.max(0, Math.min(slots, count));
  return (
    <div className="handmeter" data-level={handMeterLevel(filled, slots)} style={{ '--hm-n': slots } as CSSProperties}>
      {Array.from({ length: slots }, (_, i) => (
        <span key={i} className={i < filled ? 'hm-seg on' : 'hm-seg'} />
      ))}
      {/* The halfway mark: two small notches pinching the line at its centre (after slot cap/2). */}
      <span className="hm-half"><span className="hm-tri down" /><span className="hm-tri up" /></span>
    </div>
  );
});
