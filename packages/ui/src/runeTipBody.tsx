import { RUNE_INDEX } from '@game/content';
import { runeLiveStateOfRun, runeTurnCountdown, type RunState, type RuneLiveState, type TurnCountdown } from '@game/sim';
import { mdBold } from './Card';
import { PowerTipFoot } from './PowerTipFoot';
import { NextSpellLine } from './NextSpellLine';
import { questRewardLiveCardId, questRewardLiveText, type QuestRewardLive } from './questText';
import { runeLiveTally, runeTally } from './runeTally';
import { liveRuneText } from './runeText';

/**
 * THE RUNE TOOLTIP'S CONTENTS, one copy for every surface that shows a rune's badge tip (owner ask 2026-11-01:
 * "mouseover on runes here is important, and it should show any relevant values if the player has value shown on
 * their runes etc"; R-RAIL-SCOUT-RUNE-TIP-02).
 *
 * The player's own rune rack (QuestBadges) and the lobby rail's scout card print the SAME tip: the rune's name, its
 * text with the CURRENT value folded in (`liveRuneText`), the live reward line where the reward names something only
 * the run knows (Rune of Recollection's spell), and the state pill with the rune's live meter (`runeTally`).
 *
 * What each surface knows decides how live it is:
 *  - `run`: a whole run (your own rack; your own seat on the rail, or the watched player's when spectating). Every
 *    value is live, the meters included.
 *  - `live` / `firstSpellId` only: a captured board (every other seat on the rail). The snapshot carries the grown
 *    combat values (Wild Hunt, Packcraft, Beastial Swarm, Borrowed Flame) and the turn's first spell, but not the
 *    Shop meters, so those print their base and the pill shows no meter.
 */
export interface RuneTipSource {
  /** The run itself, when the surface holds it: every value and meter is read off it. */
  run?: RunState;
  /** The grown value of self-improving runes. Defaults to the run's own when `run` is given. */
  live?: RuneLiveState | null;
  /** The first spell cast this turn, for a captured board (`run` answers this itself). Absent = unknown: no line. */
  firstSpellId?: string;
  /** A meter the surface already computed (QuestBadges folds the combat delta in). Defaults to `runeTally(run)`. */
  tally?: string | null;
}

export interface RuneTipLines {
  name: string;
  /** Rune text with the live value in place (markdown bold, for `mdBold`). */
  text: string;
  /** "Now: a copy of X", or null when the reward has nothing live to say (or the surface cannot know it). */
  liveLine: string | null;
  /** The card `liveLine` names (the spell it will cast or copy), pictured beside it. */
  liveCardId?: string;
  /** The footer's left label: "Rune" or "Epic rune". */
  kind: string;
  /** The live meter ("0/5"), or null when the rune has none: then the tip has no footer at all. */
  counter: string | null;
  /**
   * A TURN cadence (Muckbroker, Clockwork Promotion, Rare Goods, the Deep, the Gifts, the Summit): the footer draws it
   * as the pips plus "Next turn" / "In 2 turns" instead of an x/N meter (owner ask 2026-12-04, R-RUNE-CADENCE-ARMED-01).
   */
  countdown: TurnCountdown | null;
}

/** The tip's lines for one rune from one source. Pure; the scout card's test reads it directly. */
export function runeTipLines(runeId: string, src: RuneTipSource): RuneTipLines | null {
  const rune = RUNE_INDEX[runeId];
  if (!rune) return null;
  const { run } = src;
  const live = src.live !== undefined ? src.live : run ? runeLiveStateOfRun(run) : null;
  const liveTally = src.tally !== undefined ? src.tally : runeLiveTally(runeId, live);
  // A turn cadence reads as a countdown, the same one the badge's pips draw (a live meter still wins, as on the badge).
  const countdown = liveTally == null && run ? runeTurnCountdown(run, runeId) : null;
  const tally = liveTally ?? (run && !countdown ? runeTally(run, runeId) : null);
  // A whole run always knows its first spell (none cast yet is an answer); a captured board only when it recorded it.
  // Sequencing's sequence travels in the live state (a run, a captured board, or a fight in progress).
  const sequence = live?.sequence ? { sequence: live.sequence } : {};
  const rewardLive: QuestRewardLive | null = run
    ? { firstSpellId: run.firstSpellThisTurnId, ...(run.eldersVoiceShout ? { eldersVoiceShout: run.eldersVoiceShout } : {}), ...sequence }
    : src.firstSpellId || live?.sequence ? { ...(src.firstSpellId ? { firstSpellId: src.firstSpellId } : {}), ...sequence } : null;
  // A captured board that never recorded a first spell says nothing about it, rather than claiming none was cast.
  const unknownFirst = !run && !src.firstSpellId && rune.reward.kind === 'recurringEndOfTurn';
  const liveLine = rewardLive && !unknownFirst ? questRewardLiveText(rune.reward, rewardLive) : null;
  const liveCardId = liveLine && rewardLive ? questRewardLiveCardId(rune.reward, rewardLive) : undefined;
  return {
    name: rune.name,
    text: liveRuneText(rune.id, rune.text, live),
    liveLine,
    ...(liveCardId ? { liveCardId } : {}),
    kind: rune.epic ? 'Epic rune' : 'Rune',
    counter: tally ?? null,
    countdown,
  };
}

/**
 * The tip's inner markup (the host supplies the `.questbadge-tip` wrapper and its placement).
 *
 * THE FOOTER (owner ask 2026-12-04, R-TEXT-RUNE-TIP-FOOT-01: "give rune mouseovers the same makeover that hero power
 * tooltip got. rune active doesnt need to be shown, that's redundant information. but counters or w/e could be shown in
 * the bottom panel"): the hero power tip's title band across the top, and no "Rune · active" pill. A rune with a live meter gets the hero power tip's footer strip
 * (`PowerTipFoot`): the kind on the left, the meter on the right. A rune with no meter has no footer.
 */
export function RuneTipBody({ runeId, src }: { runeId: string; src: RuneTipSource }): JSX.Element | null {
  const l = runeTipLines(runeId, src);
  if (!l) return null;
  return (
    <>
      {/* The hero power tip's title band (`.herotip-head`): the name on a darker strip edge to edge. */}
      <div className="herotip-head"><b>{l.name}</b></div>
      <span className="questbadge-tip-reward" dangerouslySetInnerHTML={{ __html: mdBold(l.text) }} />
      {l.liveLine ? <NextSpellLine note={{ text: l.liveLine, ...(l.liveCardId ? { cardId: l.liveCardId } : {}) }} /> : null}
      {l.countdown ? <PowerTipFoot kind={l.kind} countdown={l.countdown} name={l.name} />
        : l.counter ? <PowerTipFoot kind={l.kind} state={l.counter} name={l.name} /> : null}
    </>
  );
}
