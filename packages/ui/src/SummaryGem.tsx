import { memo } from 'react';
import { publicArt } from './phoneArt';
import { sfx } from './sfx';

/** THE MOTES (owner 2026-12-02: "constantly streaming", "billow out to the left and right ... and then travel upwards",
 *  "motes that stream from the top"). Starts are spread evenly through each cycle by a NEGATIVE delay, so one is always
 *  rising. Fixed, not random. Cards wore them too until their glow went static (R-TIER-AURA-01, 2026-12-16); the gem is one
 *  element on a finished fight, so it keeps them. */
interface Mote { x: number; d: number; t: number; s: number; o: number; up?: boolean }
/** Start lanes across the middle of the gem, alternating sides, each pushing out its own distance `o` before it rises. */
const LANES = [44, 56, 40, 60, 48, 52, 36, 64, 46, 54, 42, 58];
const REACH = [0.12, 0.15, 0.1, 0.17, 0.13, 0.11, 0.16, 0.12, 0.14, 0.1, 0.15, 0.13];
/** The top stream: straight up from the crest with a sway. */
const TOP_LANES = [34, 62, 46, 26, 74, 54];
const paced = (i: number, n: number, t: number): { d: number; t: number } => {
  const pace = Math.round(t * 100) / 100;
  return { d: -Math.round((i / n) * pace * 100) / 100, t: pace };
};
const MOTES: readonly Mote[] = [
  ...LANES.map((x, i): Mote => ({ x, ...paced(i, LANES.length, 3 + 0.4 * Math.sin(i * 2.4)), s: i % 2 ? 1 : -1, o: REACH[i]! })),
  ...TOP_LANES.map((x, i): Mote => ({ x, ...paced(i, TOP_LANES.length, 3 + 0.35 * Math.sin(i * 1.9 + 1)), s: 0, o: 0, up: true })),
];

/** The light behind a live gem: the Tier 6 medallion's breathing glow and its rising motes (`.tieraura`). The Summary gem
 *  wears it in yellow, the End Combat diamond in blue (R-GEM-STATES-01); the colours are CSS. Mount it only while the gem is
 *  live, so its loops (opacity + transform only) never run during the fight. */
export function GemAura({ className, glow = true }: { className: string; /** False: the motes alone. */ glow?: boolean }): JSX.Element {
  return (
    <span className={`tieraura ${className}`} aria-hidden="true">
      {glow && <i className="ta-glow" />}
      {glow && <i className="ta-boost" />}
      {MOTES.map((m, i) => (
        <i key={i} className={`ta-mote${m.up ? ' up' : ''}`} style={{ '--x': `${m.x}%`, '--d': `${m.d}s`, '--t': `${m.t}s`, '--s': m.s, '--o': m.o } as React.CSSProperties} />
      ))}
    </span>
  );
}

/**
 * THE SUMMARY GEM (owner 2026-12-02, R-SUMMARY-GEM-01): the diamond painted on the combat board's top rail is the
 * fight's Summary button. It replaces the old Summary pill. During the replay it is plain board art (inert, no tip);
 * once the fight is over it fades into the same bright YELLOW glow as the Skip diamond (`.etb-skipglow`), with the Tier 6
 * medallion's light behind it in yellow (a breathing glow and the motes billowing out and rising, `.tieraura`), shows a
 * standing "Summary" label ABOVE it styled like the End Combat one, and a click opens the recap (owner 2026-12-02: "move
 * summary to above and have it glow with yellow motes floating out (like the glow behind the new tier medallions)").
 *
 * The button box covers the painted housing exactly (positioned from the board art's own size, see `.sumgem` in
 * styles.css), and the glow is a cut-out of the painted gem (`frames/summary_gem.webp`, cropped from
 * playingboard-combat.webp) laid over it with a static tint: only its opacity moves, nothing loops.
 */
export const SummaryGem = memo(function SummaryGem({ ready, onSummary }: {
  /** The fight is over: glow, show the label, take the click. */
  ready: boolean;
  onSummary: () => void;
}) {
  return (
    <button
      type="button"
      className={`sumgem${ready ? ' ready' : ''}`}
      disabled={!ready}
      // The End Combat gem's press sound (owner 2026-12-02: "at the same sound that the return to shop gem makes").
      onClick={() => { sfx.pulse(); onSummary(); }}
      aria-label="Combat summary"
    >
      {ready && <GemAura className="sumgem-aura" />}
      <img decoding="sync" className="sumgem-glow" src={publicArt('frames/summary_gem.webp')} alt="" draggable={false} aria-hidden="true" />
      <span className="sumgem-tip" aria-hidden="true">Summary</span>
    </button>
  );
});
