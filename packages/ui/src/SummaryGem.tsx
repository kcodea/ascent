import { memo } from 'react';
import { publicArt } from './phoneArt';

/**
 * THE SUMMARY GEM (owner 2026-12-02, R-SUMMARY-GEM-01): the diamond painted on the combat board's top rail is the
 * fight's Summary button. It replaces the old Summary pill. During the replay it is plain board art (inert, no tip);
 * once the fight is over it fades into the same bright YELLOW glow as the Skip diamond (`.etb-skipglow`), shows a
 * standing "Summary" label styled like the End Combat one, and a click opens the recap.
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
      onClick={onSummary}
      aria-label="Combat summary"
    >
      <img decoding="sync" className="sumgem-glow" src={publicArt('frames/summary_gem.webp')} alt="" draggable={false} aria-hidden="true" />
      <span className="sumgem-tip" aria-hidden="true">Summary</span>
    </button>
  );
});
