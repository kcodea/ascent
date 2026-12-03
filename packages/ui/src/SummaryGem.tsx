import { memo } from 'react';
import { publicArt } from './phoneArt';
import { TIER_MOTES } from './Card';
import { sfx } from './sfx';

/** The Tier 6 medallion's motes (the side billow and the top stream), in yellow. */
const MOTES = TIER_MOTES[6] ?? [];

/**
 * THE SUMMARY GEM (owner 2026-12-02, R-SUMMARY-GEM-01): the diamond painted on the combat board's top rail is the
 * fight's Summary button. It replaces the old Summary pill. During the replay it is plain board art (inert, no tip);
 * once the fight is over it fades into the same bright YELLOW glow as the Skip diamond (`.etb-skipglow`), with the Tier 6
 * medallion's aura behind it in yellow (the breathing glow and the motes billowing out and rising, `.tieraura`), shows a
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
      {/* Mounted only while lit, so its loops (opacity + transform only) never run during the fight. */}
      {ready && (
        <span className="tieraura sumgem-aura" aria-hidden="true">
          <i className="ta-glow" />
          <i className="ta-boost" />
          {MOTES.map((m, i) => (
            <i key={i} className={`ta-mote${m.up ? ' up' : ''}`} style={{ '--x': `${m.x}%`, '--d': `${m.d}s`, '--t': `${m.t}s`, '--s': m.s, '--o': m.o } as React.CSSProperties} />
          ))}
        </span>
      )}
      <img decoding="sync" className="sumgem-glow" src={publicArt('frames/summary_gem.webp')} alt="" draggable={false} aria-hidden="true" />
      <span className="sumgem-tip" aria-hidden="true">Summary</span>
    </button>
  );
});
